"""Bộ não chạy trên máy qua Ollama (0đ, CLAUDE.md 1b). Không có Ollama -> trả None, engine dùng luật cố định."""
from __future__ import annotations

import copy
import json
import re
import urllib.error
import urllib.request

from engine import plan as P
from engine.config import load_settings

URL = "http://127.0.0.1:11434"


def _get(path: str, timeout: float = 0.6):
    with urllib.request.urlopen(URL + path, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


CLOUD = {  # nhà cung cấp AI qua mạng: (tên hiển thị, key trong cài đặt, model mặc định)
    "gemini": ("Google Gemini", "gemini_key", "gemini-2.5-flash"),  # chỉ là dự phòng khi không dò được bản mới nhất
    "openai": ("ChatGPT (OpenAI)", "openai_key", "gpt-4.1-mini"),
    "claude": ("Claude (Anthropic)", "anthropic_key", "claude-sonnet-5-5"),
    "muse": ("Muse AI", "muse_key", "muse-spark-1.3"),
}


def _local() -> str | None:
    s = load_settings()
    try:
        tags = [m["name"] for m in _get("/api/tags").get("models", [])]
    except Exception:
        return None
    if not tags:
        return None
    want = s.get("ollama_model")
    if want and want in tags:
        return want
    try:  # model vừa sức máy (engine/hardware.py) nếu đã cài
        from engine.hardware import info
        fit = info().get("ollama_model")
        if fit in tags:
            return fit
    except Exception:
        pass
    size = lambda t: float((re.search(r":(\d+(?:\.\d+)?)b", t) or [0, 0])[1])
    for pref in ("qwen", "gemma", "llama", "mistral"):
        cands = [t for t in tags if pref in t.lower()]
        if cands:
            return max(cands, key=size)   # cùng họ: lấy bản lớn nhất (7b đọc tốt hơn 3b)
    return tags[0]


def model() -> str | None:
    """Bộ não đang dùng theo Cài đặt › Liên kết AI: "cloud:<nhà cung cấp>:<model>" hoặc tên model Ollama trên máy."""
    s = load_settings()
    prov = s.get("brain_provider") or "auto"
    def dflt(k):  # Gemini: tự dùng bản Flash MỚI NHẤT tài khoản được dùng (dò 1 lần / lần chạy app), không ghi cứng
        if k != "gemini":
            return CLOUD[k][2]
        key = s.get(CLOUD[k][1], "")
        if key not in _GEMINI_PICK:
            _GEMINI_PICK[key] = _gemini_latest(key) or CLOUD[k][2]
        return _GEMINI_PICK[key]
    if prov in CLOUD and s.get(CLOUD[prov][1]):
        return f"cloud:{prov}:{(s.get('cloud_model') or '').strip() or dflt(prov)}"
    if prov == "none":
        return None
    if prov == "auto":  # Tự động: AI nào đã nhập key thì dùng (Claude > ChatGPT > Gemini), không có thì Ollama trên máy
        for k in ("claude", "openai", "gemini", "muse"):
            if s.get(CLOUD[k][1]):
                return f"cloud:{k}:{dflt(k)}"
    return _local()


def label(m: str | None = None) -> str:
    m = m or model()
    if not m:
        return "Luật có sẵn"
    while m.startswith("ollama:"):
        m = m[7:]
    if m.startswith("cloud:"):
        parts = m.split(":", 2)
        prov = parts[1] if len(parts) > 1 else "gemini"
        mm = parts[2] if len(parts) > 2 else ""
        prov_name = CLOUD.get(prov, [prov.capitalize()])[0]
        if prov == "gemini":
            short_m = mm.replace("gemini-", "").replace("-preview", "").replace("-latest", "")
            return f"Google Gemini ({short_m})" if short_m else "Google Gemini Flash"
        return f"{prov_name} · {mm}" if mm else prov_name
    return f"Ollama ({m})"


GEMINI_FALLBACK = "gemini-2.5-flash"   # bản dự phòng khi bản mới nhất hết lượt / treo
_GEMINI_PICK: dict[str, str] = {}
_GEMINI_ALL: dict[str, list[str]] = {}


def _gemini_latest(key: str) -> str | None:
    """Hỏi Google danh sách model -> ưu tiên bản mới nhất chạy tốt (Gemini 4 Hydrogen, sau đó các bản Flash & Flash-Lite)."""
    try:
        with urllib.request.urlopen(f"https://generativelanguage.googleapis.com/v1beta/models?key={key}&pageSize=200", timeout=8) as r:
            ms = json.loads(r.read().decode("utf-8")).get("models", [])
    except Exception:
        return None
    found = []
    lites = []
    for m in ms:
        name = m.get("name", "").split("/")[-1]
        if "generateContent" not in m.get("supportedGenerationMethods", []):
            continue
        if name == "gemini-4-hydrogen":
            found.append((4.9, name))
            continue
        if "flash" not in name or re.search(r"preview|exp|image|tts|live|audio|thinking|-\d{3}$", name):
            continue
        v = re.search(r"gemini-(\d+(?:\.\d+)?)", name)
        if not v:
            continue
        if "lite" in name:
            lites.append((float(v.group(1)), name))
        else:
            found.append((float(v.group(1)), name))
    found.sort(reverse=True)
    lites.sort(reverse=True)
    _GEMINI_ALL[key] = [n for _, n in found] + [n for _, n in lites]   # mới -> cũ, Flash trước Flash-Lite
    return _GEMINI_ALL[key][0] if _GEMINI_ALL[key] else None


def _post(url: str, body: dict, headers: dict, timeout: float) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def _chat(m: str, system: str, user: str, timeout: float = 90, local_ok: bool = True) -> str:
    """Gọi bộ não. AI trên mạng lỗi tạm thời (quá tải 503 / 429 / mất mạng / quá giờ) -> thử lại 1 lần,
    vẫn lỗi thì tự chuyển sang Ollama trên máy (nếu có) thay vì bỏ hẳn phần AI."""
    LAST["model"] = m
    if not m.startswith("cloud:"):
        return _chat_once(m, system, user, timeout)
    import time
    _, prov, mm = m.split(":", 2)
    tries = [mm]
    key = ""
    if prov == "gemini":
        # Gói miễn phí: 20 lượt / NGÀY cho MỖI bản Flash (Google báo GenerateRequestsPerDayPerProjectPerModel-FreeTier = 20,
        # đo 29/10) -> bản đang dùng hết lượt / quá tải / treo thì lùi LẦN LƯỢT qua mọi bản Flash còn lượt (3.8 -> 3.7 -> 3.6 ...).
        # gemini-2.5-flash (Thắng muốn dùng khi hết lượt) đứng cuối: Google đã đóng bản này với tài khoản mới (404) -> tự bỏ qua.
        key = load_settings().get(CLOUD["gemini"][1], "")
        if not _GEMINI_ALL.get(key):
            _gemini_latest(key)
        tries += [x for x in _GEMINI_ALL.get(key, []) + [GEMINI_FALLBACK] if x not in tries]
    else:
        tries.append(mm)   # nhà khác: thử lại chính model đó 1 lần
    err: Exception | None = None
    if prov == "gemini":
        # bản Gemini quá tải hay TREO (không báo lỗi) tới hết giờ chờ -> hỏi thử 12 s trước bài dài (đo 29/10: 3.8 treo, 249 s)
        now = time.time()
        tries = [x for x in tries if _GEMINI_BAD.get(x, 0) < now]
        for cur in list(tries):
            if _GEMINI_OK.get(cur, 0) > now - 600:
                break
            try:
                _chat_once(f"cloud:{prov}:{cur}", 'Trả JSON {"ok":true}', "ok", 12)
                _GEMINI_OK[cur] = now
                break
            except Exception as e:  # noqa: BLE001
                _gemini_mark(cur, e)
                tries.remove(cur)
                err = e
    for k, cur in enumerate(tries):
        try:
            out = _chat_once(f"cloud:{prov}:{cur}", system, user, timeout if k == 0 else min(timeout, 60))
            if prov == "gemini" and cur != mm:
                _GEMINI_PICK[key] = cur   # nhớ bản đang chạy được cho các lần gọi sau
            LAST["model"] = f"cloud:{prov}:{cur}"
            return out
        except urllib.error.HTTPError as e:
            if e.code not in (404, 408, 429, 500, 502, 503, 504) or (e.code == 404 and prov != "gemini"):
                raise
            err = e
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            err = e
        if prov == "gemini" and err is not None:
            _gemini_mark(cur, err)
        time.sleep(1.5)
    if prov == "gemini":
        # các bản Flash đều hết lượt / lỗi -> Gemini LIVE (không giới hạn số lượt, ~65K chữ/phút; đo 30/10: cả bài 6 s,
        # chất lượng ngang Flash) trước khi lùi về qwen trên máy
        for lm in GEMINI_LIVE:
            if _GEMINI_BAD.get(lm, 0) > time.time():
                continue
            try:
                out = _live_once(key, lm, system, user, min(timeout, 120))
                LAST["model"] = f"cloud:gemini:{lm}"
                return out
            except Exception as e:  # noqa: BLE001
                _gemini_mark(lm, e)
                err = e
    local = _local() if local_ok else None
    if not local:
        raise err or RuntimeError("Gemini: mọi bản Flash đều hết lượt / lỗi")
    LAST["model"] = local
    return _chat_once(local, system, user, max(timeout, 240))


LAST = {"model": ""}  # bộ não THỰC SỰ trả lời lần gọi gần nhất (Gemini lỗi -> có thể là Ollama)
_GEMINI_OK: dict[str, float] = {}    # bản Gemini vừa trả lời được (mốc giờ)
_GEMINI_BAD: dict[str, float] = {}   # bản Gemini treo / lỗi -> bỏ qua tới mốc giờ này


GEMINI_LIVE = ["gemini-3.8-live", "gemini-3.8-live-extended-thinking", "gemini-3.1-flash-live-preview"]


def _live_once(key: str, model: str, system: str, user: str, timeout: float = 120) -> str:
    """Gemini LIVE (Live API, WebSocket): các bản Live CHỈ trả lời bằng GIỌNG NÓI (chữ bị từ chối: "response modality TEXT
    is not supported") -> xin trả lời bằng giọng + bản CHÉP CHỮ câu trả lời (outputAudioTranscription), lấy phần JSON."""
    import time
    from websockets.sync.client import connect
    url = ("wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService."
           f"BidiGenerateContent?key={key}")
    end = time.time() + timeout
    with connect(url, max_size=None, open_timeout=15) as ws:
        ws.send(json.dumps({"setup": {"model": f"models/{model}", "generationConfig": {"responseModalities": ["AUDIO"]},
                                      "outputAudioTranscription": {},
                                      "systemInstruction": {"parts": [{"text": system + "\nCHỈ trả JSON, không nói gì thêm."}]}}}))
        first = json.loads(ws.recv(timeout=20))
        if "setupComplete" not in first:
            raise RuntimeError(f"Gemini Live: {str(first)[:200]}")
        ws.send(json.dumps({"clientContent": {"turns": [{"role": "user", "parts": [{"text": user}]}], "turnComplete": True}}))
        said = ""
        while True:
            left = end - time.time()
            if left <= 0:
                raise TimeoutError("Gemini Live quá giờ")
            msg = json.loads(ws.recv(timeout=left))
            sc = msg.get("serverContent", {})
            said += sc.get("outputTranscription", {}).get("text", "")
            if sc.get("turnComplete"):
                break
    # Hỗ trợ cả JSON array [...] lẫn JSON object {...} khi Gemini Live trả lời
    candidates = []
    ai, bi = said.find("["), said.rfind("]")
    ao, bo = said.find("{"), said.rfind("}")
    if ai >= 0 and bi > ai and (ao < 0 or ai < ao):
        candidates.append(said[ai:bi + 1])
    if ao >= 0 and bo > ao:
        candidates.append(said[ao:bo + 1])
    if ai >= 0 and bi > ai and said[ai:bi + 1] not in candidates:
        candidates.append(said[ai:bi + 1])
    for out in candidates:
        try:
            json.loads(out)
            return out
        except Exception:
            continue
    raise ValueError("Gemini Live không trả JSON hợp lệ")


def _gemini_mark(cur: str, e: Exception) -> None:
    """Nhớ bản Gemini lỗi để bỏ qua: đóng với tài khoản (404) 30 ngày; hết lượt ngày (429) 6 giờ; treo 15 phút; quá tải 2 phút."""
    import time
    now = time.time()
    if isinstance(e, urllib.error.HTTPError):
        wait = 30 * 86400 if e.code == 404 else 6 * 3600 if e.code == 429 else 120
    elif isinstance(e, (TimeoutError, urllib.error.URLError, OSError)):
        wait = 900
    else:
        wait = 120
    _GEMINI_BAD[cur] = now + wait


def _chat_once(m: str, system: str, user: str, timeout: float = 90) -> str:
    if m.startswith("cloud:"):
        _, prov, mm = m.split(":", 2)
        key = load_settings().get(CLOUD[prov][1], "")
        system += "\nChỉ trả về JSON hợp lệ, không giải thích."
        if prov == "gemini":
            body = {"systemInstruction": {"parts": [{"text": system}]}, "contents": [{"role": "user", "parts": [{"text": user}]}],
                    "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"}}
            try:
                r = _post(f"https://generativelanguage.googleapis.com/v1beta/models/{mm}:generateContent?key={key}", body, {}, timeout)
            except urllib.error.HTTPError as e:
                if e.code != 404:
                    raise
                # Google ngừng model cũ -> tự tìm model Flash mới nhất tài khoản được dùng, lần sau dùng luôn
                mm = _gemini_latest(key)
                if not mm:
                    raise
                _GEMINI_PICK[key] = mm
                r = _post(f"https://generativelanguage.googleapis.com/v1beta/models/{mm}:generateContent?key={key}", body, {}, timeout)
            parts = r["candidates"][0]["content"]["parts"]
            return next((p["text"] for p in parts if not p.get("thought") and "text" in p), parts[0]["text"])
        if prov == "openai":
            r = _post("https://api.openai.com/v1/chat/completions",
                      {"model": mm, "temperature": 0.2, "response_format": {"type": "json_object"},
                       "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]},
                      {"Authorization": f"Bearer {key}"}, timeout)
            return r["choices"][0]["message"]["content"]
        if prov == "claude":
            r = _post("https://api.anthropic.com/v1/messages",
                      {"model": mm, "max_tokens": 4000, "temperature": 0.2, "system": system,
                       "messages": [{"role": "user", "content": user}]},
                      {"x-api-key": key, "anthropic-version": "2023-06-01"}, timeout)
            t = "".join(b.get("text", "") for b in r.get("content", []))
            i, j = t.find("{"), t.rfind("}")
            return t[i:j + 1] if i >= 0 else t
        if prov == "muse":
            # Muse AI (Meta Model API / Muse Spark / OpenAI-compatible)
            headers = {"Authorization": f"Bearer {key}", "Key": key}
            body = {
                "model": mm or "muse-spark-1.3",
                "temperature": 0.2,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user}
                ]
            }
            try:
                r = _post("https://api.meta.ai/v1/chat/completions", body, headers, timeout)
                content = r["choices"][0]["message"]["content"]
                i, j = content.find("{"), content.rfind("}")
                return content[i:j + 1] if i >= 0 else content
            except Exception as e:
                raise RuntimeError(
                    f"Muse AI (Bộ não): Không kết nối được mô hình LLM ({str(e)[:80]}). "
                    "Lưu ý: Bộ não viết kịch bản Muse AI yêu cầu Meta Model API Key (muse-spark); "
                    "nếu bạn dùng API key từ muse.ai (video platform), hãy dùng cho lưu trữ video & bóc băng hoặc chọn Gemini miễn phí làm bộ não."
                )
    # Ollama mặc định chỉ đọc 4096 token và CẮT ÂM THẦM phần đầu bài dài (video > ~12 phút) -> nới theo độ dài
    # (tiếng Việt ~3 ký tự/token, chừa chỗ cho câu trả lời); 4096 vẫn vừa hẳn card 6 GB.
    ctx = 4096
    while ctx < 32768 and (len(system) + len(user)) / 2.5 + 1024 > ctx:
        ctx *= 2
    body = json.dumps({"model": m, "stream": False, "format": "json", "options": {"temperature": 0.2, "num_ctx": ctx},
                       "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}).encode()
    req = urllib.request.Request(URL + "/api/chat", data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))["message"]["content"]


def test() -> dict:
    """Nút "Kiểm tra" trong Cài đặt: gọi thử bộ não đang chọn."""
    m = model()
    if not m:
        return {"ok": False, "label": label(None), "error": "Chưa có bộ não nào sẵn sàng (chưa nhập key / chưa cài Ollama)."}
    try:
        out = json.loads(_chat(m, "Trả JSON {\"ok\": true}", "kiểm tra", timeout=60))
        return {"ok": bool(out), "label": label()}   # label() lấy model đã tự đổi (nếu Google ngừng model cũ)
    except Exception as e:
        msg = str(e)
        if hasattr(e, "read"):
            try:
                msg += " — " + e.read().decode("utf-8", "ignore")[:300]
            except Exception:
                pass
        return {"ok": False, "label": label(m), "error": msg}


def _transcript(plan: dict) -> str:
    return " ".join(f"[{w['s']:.1f}]{w['w']}" for w in plan["words"] if not w.get("del"))[:6000]


def review_restarts(items: list[dict], topic: str = "", full_story: str = "") -> list[bool | None] | None:
    """AI ĐỌC TOÀN BỘ NỘI DUNG VIDEO TRƯỚC 1 LẦN rồi duyệt từng chỗ nghi nói lại (code đề xuất, code cắt — AI chỉ chọn
    cắt/giữ trong danh sách): items = [{"before","text","after","rule": "cat"|"giu"}]. Trả [True=cắt, False=giữ, None=không rõ]
    hoặc None khi không có AI mạng. KHÔNG dùng Ollama nhỏ trên máy: qwen 7b phân biệt kém nói lại / liệt kê -> giữ luật."""
    m = model()
    if not m or not items or not m.startswith("cloud:"):
        return None
    res: list[bool | None] = [None] * len(items)
    ok = False
    # chia nhóm 12 chỗ: gửi kèm TỔNG THỂ lời thoại cả bài để AI đọc hiểu toàn cục trước khi duyệt từng chỗ
    import time
    t_end = time.time() + 60          # tổng tối đa ~60 s: Gemini quá tải thì đừng bắt người dùng chờ, phần còn lại theo luật
    for c0 in range(0, len(items), 12):
        if time.time() > t_end:
            break
        part = _review_chunk(m, items[c0:c0 + 12], topic, full_story)
        if part is None:
            break                     # cả chuỗi bản Gemini đều lỗi -> các nhóm sau cũng sẽ lỗi, khỏi thử
        ok = True
        res[c0:c0 + len(part)] = part
    return res if ok else None


def _review_chunk(m: str, items: list[dict], topic: str, full_story: str = "") -> list[bool | None] | None:
    lines = "\n".join(f'{i}. …{it["before"][-90:]} [[{it["text"]}]] {it["after"][:90]}… (luật đang chọn: {"CẮT" if it["rule"] == "cat" else "GIỮ"})'
                      + (f' — người nói đã NÓI LẠI câu này ở chỗ khác, cùng cảnh, cùng giọng: "{it["again"][:120]}"' if it.get("again") else "")
                      for i, it in enumerate(items))
    story_ctx = (f"\nTOÀN BỘ NỘI DUNG TỔNG THỂ VIDEO (đọc qua 1 lượt từ đầu đến cuối trước để nắm mạch chuyện chung):\n{full_story[:4500]}\n---\n"
                 if full_story else "")
    sys = ("Bạn là biên tập viên video nói tiếng Việt" + (f" (chủ đề: {topic[:120]})" if topic else "") + ". "
           "Hãy ĐỌC TRƯỚC nội dung tổng thể video 1 lần để nắm mạch ý toàn bài, sau đó duyệt các chỗ nghi nói lặp/nói lại." + story_ctx +
           "Mỗi dòng dưới đây có 1 đoạn trong [[ ]] mà máy nghi là NÓI HỎNG / NÓI LẠI. Quyết định cho từng dòng:\n"
           "- cat=true nếu đoạn [[ ]] là lần nói vấp, nói dở rồi nói lại, hoặc lặp y ý của phần ngay sau — bỏ đi câu vẫn đủ ý, "
           "nghe liền mạch (phần sau đã nói lại đầy đủ hơn).\n"
           "- cat=false nếu bỏ đi sẽ MẤT Ý: đó là một mục trong câu liệt kê (cấu trúc giống nhưng nội dung khác: "
           "'không biết hosting là gì, không biết tên miền là gì'), hoặc là thông tin mới, hoặc lặp có chủ đích để nhấn mạnh.\n"
           "Chú ý: bỏ [[ ]] thì 'before' nối thẳng vào 'after' — câu ghép lại phải đúng ngữ pháp, không cụt.\n"
           'Trả JSON: {"items":[{"i":0,"cat":true}]} cho TẤT CẢ các dòng.')
    try:
        out = json.loads(_chat(m, sys, lines, timeout=40, local_ok=False))   # qwen nhỏ không duyệt -> giữ luật
        if not LAST["model"].startswith("cloud:"):
            return None                       # AI mạng lỗi, đã lùi về Ollama -> không tin, giữ luật
        res: list[bool | None] = [None] * len(items)
        for it in out.get("items", []):
            i = int(it.get("i", -1))
            if 0 <= i < len(items) and isinstance(it.get("cat"), bool):
                res[i] = it["cat"]
        return res
    except Exception:
        return None


def image_queries(slots: list[dict], topic: str) -> list[dict] | None:
    """THẺ BỐI CẢNH (CLAUDE.md 4.3): AI đọc câu trước / câu đang nói / câu sau của từng chỗ chèn ảnh -> truy vấn ảnh stock
    tiếng Anh cụ thể + nhãn tiếng Việt; không có vật thể cụ thể để minh họa thì "bo" (chỉ giữ thẻ chữ, KHÔNG lấy ảnh
    stock — thà thiếu còn hơn sai). slots = [{"before","text","after"}]. Lỗi / không có AI -> None (giữ từ điển luật)."""
    m = model()
    if not m or not slots:
        return None
    lines = "\n".join(f'{i}. TRƯỚC: "{s["before"]}" | ĐANG NÓI: "{s["text"]}" | SAU: "{s["after"]}"' for i, s in enumerate(slots))
    sys = ("Bạn chọn ảnh minh họa cho video ngắn tiếng Việt. Chủ đề cả video: " + topic[:400] + "\n"
           "Với MỖI chỗ (đánh số), đọc cả câu trước/sau để hiểu đúng nghĩa, rồi trả về:\n"
           "- query: truy vấn ảnh stock TIẾNG ANH 3-6 từ, mô tả VẬT THỂ / CẢNH CỤ THỂ người xem cần thấy, lấy từ CHÍNH câu đang nói "
           "(nói về khách hàng -> ảnh khách hàng; nói về doanh thu -> ảnh biểu đồ doanh thu), KHÔNG chung chung kiểu 'business' / 'app interface'; các query phải KHÁC nhau;\n"
           "- tag: nhãn tiếng Việt IN HOA 1-3 chữ lấy từ câu đang nói, mỗi chỗ một nhãn khác nhau, không dùng từ vô nghĩa ('VIỆC', 'CẢ');\n"
           "- bo: true nếu câu trừu tượng, không có vật thể cụ thể để chụp, hoặc người nói đang chỉ vào màn hình/sản phẩm của "
           "chính họ ('đây là', 'mọi người nhìn', 'cái này') — ảnh stock sẽ sai bối cảnh.\n"
           'Trả JSON: {"items":[{"i":0,"query":"...","tag":"...","bo":false}]}')
    def clean(it: dict, s: dict) -> dict:
        q = str(it.get("query") or "").strip()[:80]
        ok_q = q.isascii() and "," not in q and 2 <= len(q.split()) <= 7   # tiếng Anh, gọn (AI nhỏ hay liệt kê dài / lẫn tiếng Việt)
        tag = " ".join(str(it.get("tag") or "").replace("_", " ").split())
        ok_t = tag and tag.lower() in (s["before"] + " " + s["text"]).lower()  # nhãn phải là chữ CÓ trong câu đang nói
        return {"query": q if ok_q else "", "tag": tag.upper()[:28] if ok_t else "", "bo": bool(it.get("bo"))}

    res: list[dict] = [{} for _ in slots]
    if m.startswith("cloud:"):  # AI mạnh trên mạng: đọc cả loạt 1 lần (ít lượt gọi, nhìn được cả bài)
        try:
            out = json.loads(_chat(m, sys, lines, timeout=60))
            if LAST["model"] == m:
                for it in out.get("items", []):
                    i = int(it.get("i", -1))
                    if 0 <= i < len(slots):
                        res[i] = clean(it, slots[i])
                return res
        except Exception:
            pass
        m = _local()
        if not m:
            return None
    # AI nhỏ trên máy (qwen): đọc cả loạt hay chép trùng cho mọi chỗ -> hỏi TỪNG chỗ, lời dặn ngắn (~1 s/chỗ trên card)
    one = ("Bạn chọn ẢNH STOCK minh họa cho 1 câu nói trong video tiếng Việt về: " + topic[:200] + ". "
           "Đọc câu, tìm VẬT/CẢNH CỤ THỂ được nhắc tới. Trả JSON {\"query\": \"<3-6 từ TIẾNG ANH tả ảnh cần tìm>\", "
           "\"tag\": \"<1-3 chữ tiếng Việt in hoa, lấy từ câu>\", \"bo\": <true nếu câu không có vật cụ thể để chụp, "
           "hoặc người nói đang chỉ vào màn hình của họ>}")
    for i, s in enumerate(slots):
        try:
            res[i] = clean(json.loads(_chat_once(m, one, f'Câu: {s["before"][-80:]} {s["text"]}', 120)), s)
        except Exception:
            continue
    return res


# Cảnh đồ hoạ toàn màn hình (kiểu Hinton Reels) — bộ não viết NỘI DUNG từ lời người nói, renderer vẽ (SceneFx)
SCENE_SPEC = ("4) scenes: khoảng {n} CẢNH ĐỒ HOẠ toàn màn hình (3-5 giây) minh họa ý quan trọng bằng chữ. Chỉ đặt ở ý: liệt kê, "
              "so sánh trước / bây giờ, con số, cái cũ không còn giá trị, các việc làm được, quy trình. MỌI CHỮ LẤY TỪ LỜI NGƯỜI NÓI "
              "(được rút gọn, KHÔNG bịa thêm ý). Mỗi cảnh: i, phrase (2-5 chữ CHÉP NGUYÊN VĂN trong ý — cảnh hiện đúng lúc nói chữ này), "
              "type và nội dung theo type:\n"
              "   - list: title, items (2-4 mục, mỗi mục 1-4 chữ), result (tùy chọn: cụm kết 2-4 chữ hiện to)\n"
              "   - check: title, items (2-4 việc làm được, có dấu ✓)\n"
              "   - progress: title, items (2-4 việc đã xong 100%)\n"
              "   - strike: title, items (1-3 cái cũ / cái không cần nữa — sẽ bị gạch ngang), result (tùy chọn)\n"
              "   - compare: before_label ('trước', 'ngày xưa'), old, after_label ('giờ'), new — vd old 'hàng chục triệu', new '120k'\n"
              "   - number: number (con số người nói nêu), caption (2-5 chữ)\n"
              "   - chart: title, caption (xu hướng đi lên)\n"
              "   - chat: lines (2-4 dòng chat minh họa xen kẽ người hỏi / AI đáp, mỗi dòng ≤ 7 chữ), verdict (kết luận 2-4 chữ), good (true/false)\n"
              "   - terminal: title, items (2-4 việc AI tự làm, dạng lệnh ngắn 1-4 chữ)\n"
              "   - focus: caption (2-6 chữ chú thích), number (tùy chọn) — thu nhỏ người nói vào khung, chữ bên dưới\n"
              "   - ring: number (phần trăm người nói nêu, vd '100%'), caption (2-5 chữ)\n"
              "   - flow: items (2-4 bước ngắn, theo thứ tự) — sơ đồ bước có mũi tên\n"
              "   - quote: caption (câu nói đáng nhớ 5-12 chữ, gần nguyên văn)\n"
              "   - highlight: caption (câu nhấn 3-7 chữ)\n"
              "   - grid: title, items (3-4 tính năng / năng lực, mỗi mục 1-2 chữ)\n"
              "   - vs: items (đúng 2 vế đối lập, mỗi vế 1-3 chữ)\n"
              "   - cta: caption (lời kêu gọi, vd 'Comment \"từ khóa\"'), sub (2-7 chữ: để nhận gì)\n"
              "   - chart có thể thêm down: true nếu nói về thứ GIẢM (chi phí, thời gian).\n"
              "   Mỗi cảnh thêm bg: truy vấn video stock TIẾNG ANH 2-5 từ làm nền mờ tối hợp ý (vd 'person typing laptop dark').\n"
              "   Các cảnh cách nhau ≥ 10 giây, không cảnh trong 3 giây đầu, dùng nhiều type khác nhau.\n")


def plan_visuals(ideas: list[dict], topic: str, n_img: int, n_hl: int, n_scene: int = 0, ai_note: str = "") -> dict | None:
    """ĐỌC HẾT LỜI THOẠI RỒI MỚI CHÈN: AI đọc toàn bộ bài (đánh số từng ý, có mốc giây + ý nào cấm ảnh) để hiểu câu chuyện,
    rồi chọn chỗ chèn ảnh (gắn với CỤM CHỮ CỤ THỂ đang nói) + câu nổi bật. ideas = [{"i","t","text","no_img"}].
    Trả {"images":[{"i","phrase","query","tag","kind"}], "highlights":[{"i","phrase","text"}]}; code tự dò mốc chữ + kiểm luật.
    Không có AI / lỗi -> None (engine dùng luật từ điển như cũ)."""
    m = model()
    if not m or not ideas:
        return None
    lines = "\n".join(f'{x["i"]}. [{x["t"]:.0f}s]{" (NÓI VỚI NGƯỜI XEM - KHÔNG ẢNH)" if x.get("no_img") else ""} {x["text"]}' for x in ideas)
    note_rule = (f"\nGHI CHÚ / YÊU CẦU RIÊNG CỦA NGƯỜI DÙNG (ƯU TIÊN TUÂN THỦ KHI CHỌN ẢNH, CHỮ NHẤN, CẢNH ĐỒ HOẠ): {ai_note.strip()[:500]}\n" if ai_note and ai_note.strip() else "")
    sys = ("Bạn là biên tập viên video ngắn tiếng Việt (talking-head). Chủ đề: " + topic[:300] + "\n" + note_rule +
           "Lời thoại do máy nghe chữ ghi lại (ít dấu câu), chia thành các ý đánh số. ĐỌC HẾT TOÀN BỘ trước để hiểu câu chuyện, "
           "rồi mới chọn:\n"
           f"1) images: khoảng {n_img} chỗ chèn ảnh minh họa. Chỉ chọn ý nhắc tới VẬT / NGƯỜI / NƠI / CẢNH CỤ THỂ người xem có thể "
           "THẤY (sản phẩm, công cụ, khách hàng, căn hộ, tiền, biểu đồ doanh thu, điện thoại…), hoặc kể chuyện, liệt kê, bằng chứng. "
           "KHÔNG chọn ý trừu tượng, ý ghi 'KHÔNG ẢNH', câu người nói chỉ vào màn hình của họ ('đây là', 'các bạn nhìn'). "
           "Rải đều cả bài, không chọn 2 ý liền nhau. Mỗi chỗ:\n"
           "   - i: số ý; phrase: CỤM 1-4 CHỮ CHÉP NGUYÊN VĂN trong ý đó, đúng chữ gọi tên vật cần thấy (ảnh hiện đúng lúc nói chữ này);\n"
           "   - query: truy vấn ảnh stock TIẾNG ANH 3-6 từ tả đúng cảnh cần thấy THEO NGHĨA CẢ CÂU (vd 'tin nhắn khách hàng' -> "
           "'customer chat messages on smartphone'), không chung chung ('business', 'success'); các query khác nhau;\n"
           "   - tag: nhãn tiếng Việt 1-3 chữ lấy từ ý đó; kind: 'photo' nếu ảnh chụp thật minh họa được, 'card' nếu chỉ nên hiện thẻ chữ + biểu tượng.\n"
           f"2) highlights: khoảng {n_hl} CÂU NỔI BẬT — thông điệp quan trọng nhất của bài (câu chốt, bí quyết, kết quả, số liệu, "
           "sửa hiểu lầm). Mỗi chỗ: i, phrase = 2-6 chữ CHÉP NGUYÊN VĂN trong ý (bắt đầu đúng chỗ hiện chữ), "
           "text = cụm 2-6 chữ IN HOA hiện to trên màn hình (gọn lại từ chính ý đó, giữ chữ của người nói).\n"
           "3) moods: tâm trạng của những ý NỔI BẬT (không cần ghi mọi ý) để app chọn hiệu ứng hình: "
           "chuyen_y_lon (sang phần mới của câu chuyện), cao_trao (đỉnh cảm xúc, kết quả lớn), vui (hài hước, chúc mừng), "
           "bat_ngo (tiết lộ, bất ngờ), dau (nỗi đau, sai lầm, khó khăn), gioi_thieu (giới thiệu sản phẩm / công cụ), "
           "ke_chuyen_cu (kể chuyện ngày xưa, trước đây).\n"
           + (SCENE_SPEC.format(n=n_scene) if n_scene else "") +
           "5) sections: số thứ tự các ý BẮT ĐẦU MỘT PHẦN NỘI DUNG MỚI (đã nói xong trọn 1 phần mới sang phần sau: mở bài -> vấn đề "
           "-> giải pháp -> ví dụ -> kết...). Thường 2-5 chỗ, mỗi phần dài ít nhất ~20 giây; KHÔNG tính ý số 0. App chỉ đặt "
           "chuyển cảnh ở đầu các phần này.\n"
           "6) outro: chữ cho khung KẾT video: text = lời kêu gọi ngắn 2-7 chữ lấy từ câu kêu gọi cuối của người nói "
           "(vd 'Comment \"CRM\"', 'Inbox để nhận tư vấn'), sub = 3-8 chữ nói rõ để nhận gì; không có lời kêu gọi thì text = "
           "câu chốt ý chính 3-7 chữ.\n"
           'Trả JSON: {"images":[{"i":0,"phrase":"...","query":"...","tag":"...","kind":"photo"}],"highlights":[{"i":0,"phrase":"...","text":"..."}],'
           '"moods":[{"i":0,"mood":"chuyen_y_lon"}]' + (',"scenes":[{"i":0,"phrase":"...","type":"list","title":"...","items":["..."],"bg":"..."}]'
           if n_scene else "") + ',"sections":[5,12],"outro":{"text":"...","sub":"..."}}')
    try:
        out = json.loads(_chat(m, sys, lines, timeout=150))
    except Exception:
        return None
    if not isinstance(out, dict):
        return None
    imgs = [x for x in out.get("images", []) if isinstance(x, dict)]
    hls = [x for x in out.get("highlights", []) if isinstance(x, dict)]
    moods = [x for x in out.get("moods", []) if isinstance(x, dict)]
    scenes = [x for x in out.get("scenes", []) if isinstance(x, dict)]
    secs = [int(x) for x in out.get("sections", []) if str(x).isdigit()]
    outro = out.get("outro") if isinstance(out.get("outro"), dict) else {}
    return ({"images": imgs, "highlights": hls, "moods": moods, "scenes": scenes, "sections": secs, "outro": outro,
             "model": LAST.get("model") or m}
            if (imgs or hls or scenes) else None)


SCENE_SHAPE = {   # mẫu JSON cho AI nhỏ viết 1 cảnh (code đã chọn kiểu theo chức năng câu)
    "list": '{"title":"<2-5 chữ>","items":["<1-4 chữ>","<1-4 chữ>","<1-4 chữ>"],"result":"<2-4 chữ hoặc rỗng>"}',
    "check": '{"title":"<2-5 chữ>","items":["<việc 1-4 chữ>","<việc 1-4 chữ>","<việc 1-4 chữ>"]}',
    "strike": '{"title":"<2-5 chữ>","items":["<cái cũ 1-4 chữ>","<cái cũ 1-4 chữ>"],"result":"<cái mới 2-4 chữ>"}',
    "number": '{"number":"<con số + đơn vị đúng như người nói>","caption":"<2-5 chữ giải thích con số>"}',
    "focus": '{"caption":"<3-6 chữ: thông điệp chính của câu>"}',
    "hud_agent": '{"title":"<2-4 chữ: công nghệ/AI>","caption":"<2-5 chữ: quét hệ thống>"}',
    "realtor_flow": '{"title":"QUY TRÌNH BẤT ĐỘNG SẢN","caption":"<2-5 chữ tóm tắt 4 bước>"}',
    "zalo_proof": '{"title":"<2-3 chữ: đất nền/nhà phố/dự án>","caption":"<3-6 chữ kết quả chốt deal>"}',
    "poster_workshop": '{"title":"<3-6 chữ tên workshop/hội thảo>","caption":"<2-4 chữ kêu gọi đăng ký>"}',
    "terminal": '{"title":"<2-5 chữ>","items":["<việc 1-4 chữ>","<việc 1-4 chữ>","<việc 1-4 chữ>"]}',
    "ring": '{"number":"<phần trăm đúng như người nói, vd 100%>","caption":"<2-5 chữ>"}',
    "quote": '{"caption":"<câu đáng nhớ 5-12 chữ, gần nguyên văn>"}',
    "highlight": '{"caption":"<câu nhấn 3-7 chữ>"}',
    "flow": '{"items":["<bước 1, 2-4 chữ>","<bước 2, 2-4 chữ>","<bước 3 hoặc bỏ>"]}',
    "cta": '{"caption":"<lời kêu gọi ngắn, vd Comment \\"từ khóa\\">","sub":"<để nhận gì, 2-7 chữ>"}',
}


def scene_one(text: str, kind: str, topic: str = "") -> dict | None:
    """AI NHỎ trên máy (qwen) viết NỘI DUNG 1 cảnh cho 1 câu — việc nhỏ, có mẫu sẵn (đọc cả bài 1 lần qwen viết sai:
    dịch sang tiếng Anh, chép 1 cảnh cho mọi ý). Kiểu cảnh do code chọn. Lỗi -> None."""
    m = _local()
    if not m or kind not in SCENE_SHAPE:
        return None
    sys = ("Bạn làm chữ cho 1 cảnh đồ hoạ trong video ngắn TIẾNG VIỆT" + (f" về {topic[:120]}" if topic else "") + ". "
           "CHỈ dùng chữ tiếng Việt lấy từ câu người nói (rút gọn, KHÔNG dịch sang tiếng Anh, KHÔNG bịa ý mới). "
           "Trả đúng JSON theo mẫu: " + SCENE_SHAPE[kind])
    try:
        out = json.loads(_chat_once(m, sys, f"Câu người nói: {text[:400]}", 60))
        return out if isinstance(out, dict) else None
    except Exception:
        return None


def punctuate(words: list[str]) -> set[int] | None:
    """Ý 1 (Thắng 30/10): Whisper tiếng Việt gần như không có dấu câu -> app không biết câu hết ở đâu, bỏ bớt thì bỏ cả
    NỬA câu. AI MẠNG đọc lời (mỗi chữ có số) và trả số thứ tự chữ CUỐI mỗi câu trọn vẹn. Không có AI mạng -> None."""
    m = model()
    if not m or not m.startswith("cloud:") or not words:
        return None
    sys = ("Đây là lời nói tiếng Việt do máy nghe ghi lại, KHÔNG có dấu câu, dạng 'số:chữ'. Chia thành các CÂU trọn vẹn theo "
           "nghĩa (một câu = một ý nói xong; câu dài nối bằng 'và', 'thì', 'nhưng' vẫn là một câu nếu chưa xong ý). "
           'Trả JSON {"ends":[số thứ tự chữ CUỐI của mỗi câu]} cho TẤT CẢ các câu, tăng dần.')
    import time
    t_end = time.time() + 60      # tối đa 60 s cho cả bài — quá thì đoán câu theo khoảng nghỉ như cũ
    ends: set[int] = set()
    ok = 0
    N = 200          # khúc 200 chữ: khúc 400 chữ bản Live hay làm ẩu nửa sau (đo 30/10: 370 chữ chỉ 5 câu)
    for c0 in range(0, len(words), N):
        n = min(N, len(words) - c0)
        part = " ".join(f"{i}:{w}" for i, w in enumerate(words[c0:c0 + n], c0))
        for _ in range(2):                      # khúc ẩu (quá ít câu / không đều) -> hỏi lại 1 lần
            if time.time() > t_end:
                return None
            try:
                out = json.loads(_chat(m, sys, part, timeout=40, local_ok=False))
            except Exception:
                out = {}
            if "live" in LAST.get("model", ""):
                # Flash hết lượt -> chỉ còn bản Live (trả lời bằng GIỌNG): đọc dãy số dài vừa chậm vừa bỏ dở
                # (đo 30/10: 154 s, 14 câu / 770 chữ) -> bỏ bước này, đoán câu theo khoảng nghỉ
                return None
            got = sorted({int(x) for x in out.get("ends", []) if str(x).isdigit() and c0 <= int(x) < c0 + n})
            gaps = [b - a for a, b in zip([c0 - 1] + got, got + [c0 + n - 1])]
            if len(got) >= max(1, n // 45) and max(gaps) <= 70:     # đủ câu và không bỏ trống đoạn dài
                ends |= set(got)
                ok += 1
                break
    return ends if ok == -(-len(words) // N) else None      # chỉ dùng khi MỌI khúc đều đạt (thiếu khúc -> câu lẫn lộn)


def final_read(text: str, pass_num: int = 1, ai_note: str = "") -> dict | None:
    """Ý 4 (Vòng lặp đọc lại bản cắt): AI đọc TOÀN BỘ LỜI ĐÃ CẮT như người xem nghe (dấu ‖ = chỗ vừa cắt) xem đã trôi chảy,
    mượt mà chưa -> chữ còn LẶP nên bỏ + chỗ nối bị CỤT + cờ smooth. Chỉ AI mạng (qwen phân biệt kém)."""
    m = model()
    if not m or not m.startswith("cloud:") or not text:
        return None
    note_rule = f" Ghi chú riêng của người dùng: {ai_note.strip()[:300]}." if ai_note and ai_note.strip() else ""
    sys = (f"Đây là vòng kiểm tra độ trôi chảy lần {pass_num} của lời nói tiếng Việt SAU KHI ĐÃ CẮT GHÉP, người xem sẽ nghe liền một mạch từ đầu đến cuối."
           + note_rule + " Mỗi chữ dạng 'số:chữ'; dấu ‖ là chỗ vừa cắt bỏ một đoạn. Hãy đọc lại toàn bộ từ đầu đến cuối xem mạch lời đã trôi chảy, mượt mà chưa rồi tìm:\n"
           "1) cut: số thứ tự các chữ NÊN BỎ vì còn LẶP LẠI chữ/cụm vừa nói ngay trước hoặc nói vấp ở mép cắt ‖, để câu liền mạch "
           "không lặp bất kỳ từ nào. Chỉ chọn chữ lặp/thừa thật (lần nói hỏng đứng trước), KHÔNG chọn chữ mang ý mới, không bỏ vế liệt kê.\n"
           "2) broken: số thứ tự chữ NGAY SAU dấu ‖ mà chỗ nối nghe bị cụt / mất chữ / đứt câu.\n"
           "3) smooth: true nếu toàn bộ bài đọc lên đã hoàn toàn mượt mà, trôi chảy (cut rỗng và broken rỗng), false nếu còn chỗ cần sửa.\n"
           'Trả JSON {"smooth":true,"cut":[...],"broken":[...]}')
    try:
        out = json.loads(_chat(m, sys, text, timeout=90, local_ok=False))
    except Exception:
        return None
    ints = lambda k: [int(x) for x in out.get(k, []) if str(x).isdigit()]
    c_list, b_list = ints("cut"), ints("broken")
    return {"smooth": bool(out.get("smooth", not c_list and not b_list)), "cut": c_list, "broken": b_list}


def improve_plan(plan: dict, ai_note: str = "") -> dict | None:
    """Viết lại hook/tiêu đề/caption bằng mô hình trên máy. Thất bại -> None."""
    m = model()
    if not m or not plan.get("words"):
        return None
    sys = ("Bạn là biên tập viên video ngắn tiếng Việt của Hinton Media. Trả về JSON đúng dạng "
           '{"hook":"<tối đa 9 chữ, vào thẳng vấn đề, có con số hoặc xung đột>","title":"...","caption":"...","hashtags":["#..."]}. '
           "Chỉ dùng thông tin có trong lời thoại." + (f" Ghi chú của người dùng (ưu tiên tuân thủ nếu có yêu cầu về hook/tiêu đề/caption): {(ai_note or plan.get('ai_note') or '').strip()[:500]}." if (ai_note or plan.get("ai_note")) else ""))
    try:
        out = json.loads(_chat(m, sys, _transcript(plan)))
    except Exception:
        return None
    p = copy.deepcopy(plan)
    if isinstance(out.get("hook"), str) and out["hook"].strip() and p.get("hook"):
        p["hook"]["text"] = out["hook"].strip().upper()[:80]
    for k in ("title", "caption"):
        if isinstance(out.get(k), str):
            p[k] = out[k].strip()[:300]
    if isinstance(out.get("hashtags"), list):
        p["hashtags"] = [str(h)[:40] for h in out["hashtags"][:8]]
    p["brain"], p["brain_model"] = ("cloud" if m.startswith("cloud:") else "ollama"), label(m)
    return p


def chat_changes(plan: dict, message: str, selected: str | None, playhead: float | None) -> dict | None:
    """Lệnh tiếng Việt -> danh sách thay đổi JSON Patch (đã kiểm tra áp được). Thất bại -> None."""
    m = model()
    if not m:
        return None
    slim = {k: plan.get(k) for k in ("hook", "emphasis_text", "video_effects", "images", "transitions", "sfx",
                                     "music", "subtitles", "cut_zoom", "lut", "preset")}
    sys = (
        "Bạn là trợ lý dựng video thông minh bằng tiếng Việt trong HintonEdit. "
        "Phân tích câu nói của người dùng và kế hoạch dựng video (EditPlan, thời gian giây video gốc).\n"
        "QUY TẮC PHẢN HỒI JSON:\n"
        '1. NẾU người dùng yêu cầu chỉnh sửa video cụ thể (đổi hiệu ứng, chữ nhấn, màu sắc, ảnh minh họa, cắt câu, âm thanh sfx): '
        'Trả về {"changes":[{"label":"mô tả ngắn thay đổi","ops":[JSON Patch RFC6902]}],"reply":"câu trả lời ngắn gọn giải thích việc đã làm"}.\n'
        '2. NẾU người dùng chỉ hỏi han, thắc mắc, trò chuyện hoặc câu nói KHÔNG PHẢI là yêu cầu chỉnh sửa video: '
        'Trả về {"changes":[], "reply":"câu trả lời lịch sự, rõ ràng giải đáp thắc mắc hoặc gợi ý lệnh dựng video"}. '
        'TUYỆT ĐỐI KHÔNG tự ý bịa ra thao tác chỉnh sửa video khi người dùng không yêu cầu!\n'
        "Chỉ dùng mã hiệu ứng: zoom_punch, slow_zoom, shake, blur_bg, bw_flash; chuyển cảnh: whoosh_slide, white_flash, glitch; "
        "chữ: pop_big, typewriter, slide_in; sfx: pop, whoosh, ting, boom, swoosh, click, cash, buzz, camera. "
        "Không sửa phần tử có locked=true trừ khi đó là phần tử đang chọn. Không sửa words trừ khi được yêu cầu cắt."
    )
    user = json.dumps({"lenh": message, "dang_chon": selected, "vi_tri_dau_doc": playhead, "plan": slim,
                       "loi_thoai": _transcript(plan)}, ensure_ascii=False)
    try:
        out = json.loads(_chat(m, sys, user))
    except Exception:
        return None
    changes, cur = [], plan
    for ch in out.get("changes", [])[:12]:
        ops = P.check_locks(cur, ch.get("ops") or [], force=True)
        try:
            nxt = P.apply_patch(cur, ops)
            P.validate(copy.deepcopy(nxt))
        except Exception:
            continue
        cur = nxt
        changes.append({"label": str(ch.get("label", "Thay đổi"))[:80], "ops": ops, "ids": []})
    reply = str(out.get("reply", "")).strip()[:400]
    if not changes and not reply:
        return None
    if not reply:
        reply = "Đã cập nhật thay đổi theo yêu cầu." if changes else "Tôi chưa hiểu rõ yêu cầu sửa đổi của bạn."
    return {"changes": changes, "reply": reply, "brain": label(m)}


def condense_ideas(ideas: list[str], durs: list[float], target: float, ai_note: str = "") -> list[int] | None:
    """AI ĐỌC TOÀN BỘ nội dung (đánh số từng ý) rồi chọn ý thừa trong câu chuyện để bỏ, giữ mạch logic.
    Trả về danh sách số thứ tự ý cần bỏ; không có Ollama / lỗi -> None (engine dùng luật)."""
    m = model()
    if not m or not ideas:
        return None
    total = sum(durs)
    lines = "\n".join(f"{i}. ({d:.0f}s) {t}" for i, (t, d) in enumerate(zip(ideas, durs)))
    sys = ("Bạn là biên tập viên video ngắn tiếng Việt. Đọc KỸ TOÀN BỘ lời thoại (đánh số từng ý) để hiểu câu chuyện, "
           "rồi chọn các ý THỪA cần cắt: lan man, lạc đề, lặp ý đã nói, đoạn thao tác/chờ đợi, nói vấp, ví dụ không cần thiết. "
           "GIỮ: câu mở đầu (hook), các ý chính, số liệu/kết quả, lời kêu gọi cuối; câu chuyện sau khi cắt phải liền mạch, dễ hiểu. "
           "KHÔNG bỏ ý có con số, chi phí, lợi ích, giải pháp, ví dụ cụ thể về sản phẩm. Thà cắt ít còn hơn mất ý chính. "
           "Ưu tiên bỏ CẢ ĐOẠN liền nhau cùng một chủ đề phụ, KHÔNG bỏ lốm đốm xen kẽ từng ý; không bỏ ý mà ý sau cần nó để hiểu. "
           + (f" GHI CHÚ RIÊNG CỦA NGƯỜI DÙNG (ƯU TIÊN TUÂN THỦ KHI GIỮ/CẮT ĐOẠN): {ai_note.strip()[:500]}. " if ai_note and ai_note.strip() else "") + f'Tổng hiện tại {total:.0f}s, mục tiêu còn khoảng {target:.0f}s. Trả về JSON: {{"bo": [số thứ tự ý cần cắt]}}')
    try:
        out = json.loads(_chat(m, sys, lines, timeout=240))
        ids = sorted({int(x) for x in out.get("bo", []) if 0 <= int(x) < len(ideas)})
        return ids
    except Exception:
        return None
