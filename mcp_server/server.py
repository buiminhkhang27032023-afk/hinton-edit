"""Hinton Edit MCP server (CLAUDE.md 6.7) — cổng để Claude Desktop / Claude Code / Cursor… điều khiển app.

Chạy: <python> mcp_server/server.py   (stdio). Server gọi API cục bộ http://127.0.0.1:8765,
tự bật engine nếu app chưa mở. Chỉ đọc/ghi trong thư mục projects/ của app.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from mcp.server.fastmcp import FastMCP, Image

ROOT = Path(__file__).resolve().parent.parent
BASE = f"http://127.0.0.1:{os.environ.get('HINTON_PORT', '8765')}"
mcp = FastMCP("hinton-edit", instructions=(ROOT / "skill" / "SKILL.md").read_text(encoding="utf-8")
              if (ROOT / "skill" / "SKILL.md").exists() else None)


def _req(path: str, body=None, method: str | None = None, raw: bool = False, timeout: float = 60):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method or ("POST" if data is not None else "GET"),
                                 headers={"Content-Type": "application/json"} if data is not None else {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            b = r.read()
            return b if raw else json.loads(b.decode("utf-8") or "null")
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8")).get("detail")
        except Exception:
            msg = str(e)
        raise RuntimeError(msg)


def _ensure_engine() -> None:
    try:
        _req("/api/health", timeout=2)
        return
    except Exception:
        pass
    flags = 0x08000000 if sys.platform == "win32" else 0  # CREATE_NO_WINDOW
    subprocess.Popen([sys.executable, str(ROOT / "run.py"), "--no-browser"], cwd=str(ROOT), creationflags=flags,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(40):
        time.sleep(0.5)
        try:
            _req("/api/health", timeout=2)
            return
        except Exception:
            continue
    raise RuntimeError("Không bật được Hinton Edit. Hãy mở app bằng biểu tượng ngoài Desktop.")


def _wait(pid: str, kind: str, limit: float = 1800) -> dict:
    t0 = time.time()
    while time.time() - t0 < limit:
        s = _req(f"/api/projects/{pid}/job/{kind}")
        if s.get("status") in ("xong", "loi", "huy", "chua"):
            return s
        time.sleep(2)
    return {"status": "dang_chay", "message": "Vẫn đang xử lý, gọi lại sau."}


def _summary(plan: dict) -> dict:
    slim = {k: plan.get(k) for k in ("template", "preset", "hook", "emphasis_text", "video_effects", "images", "transitions",
                                     "sfx", "music", "subtitles", "cut_zoom", "lut", "outputs", "title", "caption", "hashtags", "ai_note", "rev")}
    slim["so_doan_cat"] = len(plan.get("cuts", []))
    slim["so_chu_da_xoa"] = sum(1 for w in plan.get("words", []) if w.get("del"))
    return slim


@mcp.tool()
def mo_du_an(video_path: str, template: str = "dao_tao_nang_dong", aspect: str = "9:16", fill: str = "crop", ghi_chu_ai: str = "") -> str:
    """Tạo dự án từ file video trên máy (đường dẫn đầy đủ) và dựng bản nháp ban đầu (nghe chữ, cắt lặng...).
    template: bds_sang_trong | dao_tao_nang_dong | review_ban_hang | ca_nhan_truyen_cam_hung | toi_gian.
    aspect: goc | 9:16 | 16:9 | 1:1 | 4:5 | 3:4. Có thể mất vài phút với video dài."""
    _ensure_engine()
    r = _req("/api/open-local", {"path": video_path})
    pid = r["project"]
    _req(f"/api/projects/{pid}/analyze", {"template": template, "outputs": [{"aspect": aspect, "fill": fill}], "mode": "agent", "options": {"ai_note": ghi_chu_ai.strip()} if ghi_chu_ai and ghi_chu_ai.strip() else {}})
    s = _wait(pid, "analyze")
    if s.get("status") != "xong":
        return f"Dự án {pid}: {s.get('message')} {s.get('error', '')}"
    return json.dumps({"project_id": pid, "ten": r.get("name"), "thong_tin": r.get("info"),
                       "ghi_chu": "Bản nháp đã sẵn sàng và đang hiện trong app. Gọi nghe_chu để đọc lời thoại."}, ensure_ascii=False)


@mcp.tool()
def danh_sach_du_an() -> str:
    """Liệt kê các dự án gần đây (id, tên, đã có bản nháp chưa)."""
    _ensure_engine()
    return json.dumps(_req("/api/projects"), ensure_ascii=False)


@mcp.tool()
def nghe_chu(project_id: str) -> str:
    """Trả lời thoại có mốc thời gian (giây theo video GỐC) và id từng chữ. Dòng: [giây] chữ (#id). Chữ bị cắt đánh dấu ✂."""
    _ensure_engine()
    st = _req(f"/api/projects/{project_id}/job/analyze")
    if st.get("status") == "dang_chay":
        _wait(project_id, "analyze")
    plan = _req(f"/api/projects/{project_id}/plan")
    lines, cur = [], []
    for w in plan["words"]:
        cur.append(f"{'✂' if w.get('del') else ''}{w['w']}#{w['id']}")
        if w["w"].rstrip().endswith((".", "!", "?", "…")) or len(cur) >= 14:
            first = plan["words"][int(cur[0].split("#")[-1])]
            lines.append(f"[{first['s']:.2f}] " + " ".join(cur))
            cur = []
    if cur:
        first = plan["words"][int(cur[0].split("#")[-1])]
        lines.append(f"[{first['s']:.2f}] " + " ".join(cur))
    d = plan["source"]
    head = f"Video {d['width']}x{d['height']}, dài {d['duration']:.1f}s. Đoạn cắt hiện tại: {json.dumps(plan['cuts'])}\n"
    return head + "\n".join(lines)


@mcp.tool()
def xem_khung_hinh(project_id: str, times: list[float]) -> list:
    """Xem ảnh thu nhỏ của video gốc tại các giây (tối đa 6) để hiểu bối cảnh khung hình."""
    _ensure_engine()
    out = []
    for t in times[:6]:
        b = _req(f"/api/projects/{project_id}/frame?t={t}&w=480", raw=True)
        out.append(Image(data=b, format="jpeg"))
    return out


@mcp.tool()
def lay_ke_hoach(project_id: str) -> str:
    """Đọc bản nháp hiện tại (EditPlan rút gọn: hook, chữ nhấn, ảnh, hiệu ứng, sfx, nhạc, phụ đề...)."""
    _ensure_engine()
    plan = _req(f"/api/projects/{project_id}/plan")
    plan["_pid"] = project_id
    return json.dumps(_summary(plan), ensure_ascii=False)


def _ideas(plan: dict) -> list:
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    from engine import illus
    return illus.segments(plan["words"])


@mcp.tool()
def doc_y(project_id: str) -> str:
    """ĐỌC BÀI THEO TỪNG Ý (đánh số) để rút gọn: mỗi dòng "số. (giây) nội dung". Đọc HẾT cả bài, hiểu câu chuyện,
    rồi gọi rut_gon với danh sách số ý cần bỏ. Chữ đã bị cắt (nói lại, ờ/ừm) không nằm trong danh sách."""
    _ensure_engine()
    plan = _req(f"/api/projects/{project_id}/plan")
    segs = _ideas(plan)
    total = sum(s[-1]["e"] - s[0]["s"] for s in segs)
    lines = [f"{i}. ({s[-1]['e'] - s[0]['s']:.0f}s) " + " ".join(w["w"] for w in s) for i, s in enumerate(segs)]
    return f"{len(segs)} ý, tổng lời ~{total:.0f}s. Giữ ý 0 (hook), ý cuối và lời kêu gọi.\n" + "\n".join(lines)


@mcp.tool()
def rut_gon(project_id: str, bo: list[int]) -> str:
    """Rút gọn: bỏ các Ý theo số thứ tự lấy từ doc_y (gọi doc_y ngay trước đó). App tự giữ hook, ý cuối, lời kêu gọi
    và bỏ luôn mẩu lẻ loi kẹp giữa 2 đoạn bị bỏ cho mạch liền. Người dùng bấm chữ gạch ngang trong app để lấy lại."""
    _ensure_engine()
    plan = _req(f"/api/projects/{project_id}/plan")
    segs = _ideas(plan)
    from engine import illus
    ids = illus.fix_drop(segs, [int(i) for i in bo if 0 <= int(i) < len(segs)])
    ops = [{"op": "replace", "path": f"/words/{w['id']}/del", "value": True} for i in ids for w in segs[i]]
    if not ops:
        return "Không có ý nào để bỏ."
    r = _req(f"/api/projects/{project_id}/patch", {"ops": ops, "label": f"AI rút gọn: bỏ {len(ids)} ý"})
    return f"Đã bỏ {len(ids)} ý {ids}. Thời lượng còn {r['duration']:.1f}s (rev={r['rev']})."


@mcp.tool()
def danh_sach_template() -> str:
    """Danh sách template và preset phong cách."""
    _ensure_engine()
    c = _req("/api/catalog")
    return json.dumps({"templates": c["templates"], "presets": c["presets"], "luts": c["luts"]}, ensure_ascii=False)


@mcp.tool()
def danh_sach_hieu_ung() -> str:
    """Mã hiệu ứng hợp lệ: video_effects, transitions, text_effects, image_layouts (12 kiểu), image_anims, subtitle_styles."""
    _ensure_engine()
    c = _req("/api/catalog")
    return json.dumps({k: c[k] for k in ("video_effects", "transitions", "text_effects", "image_layouts", "image_anims",
                                          "subtitle_styles", "default_sfx")}, ensure_ascii=False)


@mcp.tool()
def danh_sach_sound() -> str:
    """Mã SFX (kèm số biến thể) và danh sách nhạc nền (track, tâm trạng)."""
    _ensure_engine()
    c = _req("/api/catalog")
    return json.dumps({"sfx": {k: len(v) for k, v in c["sfx"].items()}, "music": c["music"]}, ensure_ascii=False)


@mcp.tool()
def tim_anh_stock(query: str, orientation: str | None = None) -> list:
    """Tìm ảnh miễn phí Pexels/Pixabay (từ khóa tiếng Anh). Trả ảnh thu nhỏ + url để bạn XEM và CHẤM khớp bối cảnh (≥8/10 mới dùng),
    rồi gọi chen_anh với url 'full'. orientation: landscape | portrait | square."""
    _ensure_engine()
    r = _req("/api/stock?" + urllib.parse.urlencode({"q": query, **({"orientation": orientation} if orientation else {})}))
    out: list = [json.dumps({"ket_qua": [{k: x[k] for k in ("id", "provider", "full", "alt", "w", "h")} for x in r["results"][:8]],
                             "loi": r["errors"]}, ensure_ascii=False)]
    for x in r["results"][:6]:
        try:
            with urllib.request.urlopen(urllib.request.Request(x["thumb"], headers={"User-Agent": "HintonEdit"}), timeout=15) as resp:
                out.append(Image(data=resp.read(), format="jpeg"))
        except Exception:
            continue
    return out


@mcp.tool()
def tao_anh_ai(prompt: str, template: str | None = None) -> str:
    """Hướng dẫn tạo ảnh AI theo chuỗi tiết kiệm (CLAUDE.md 4.2c). App KHÔNG tự gọi dịch vụ trả phí."""
    return ("Chuỗi tiết kiệm (chỉ dùng gói/credit SẴN CÓ của người dùng, không mua thêm): "
            "(1) Bạn là Antigravity / Gemini có gói Google AI Pro -> dùng công cụ tạo ảnh có sẵn (Nano Banana) với prompt này, "
            "lưu file PNG/JPG rồi gọi thay_anh (chỗ đã có thẻ chờ ảnh, xem cho_can_anh) hoặc chen_anh. "
            "(2) Có Canva connector -> Canva generate-image, tải ảnh về rồi thay_anh/chen_anh. "
            "(3) Vẽ đồ họa vector (SVG -> PNG) cho số liệu/sơ đồ. "
            "(4) Ảnh vẽ xong cũng phải TỰ XEM và chấm ≥ 8/10 theo bối cảnh; không đạt thì KHÔNG chèn. Prompt: " + prompt)


@mcp.tool()
def cho_can_anh(project_id: str, tat_ca: bool = False) -> str:
    """Các chỗ trong bản nháp đang CHỜ ẢNH (thẻ chữ tự vẽ / stock không hợp), kèm câu đang nói và PROMPT tiếng Anh viết sẵn
    theo bối cảnh. Dùng: vẽ ảnh bằng công cụ tạo ảnh của bạn (Antigravity: Nano Banana theo gói Google AI Pro) -> thay_anh.
    tat_ca=true: liệt kê cả chỗ đã có ảnh (để đổi ảnh)."""
    _ensure_engine()
    r = _req(f"/api/projects/{project_id}/image-prompts?all={'true' if tat_ca else 'false'}")
    return json.dumps(r["slots"], ensure_ascii=False)


@mcp.tool()
def thay_anh(project_id: str, image_id: str, file_or_url: str, source: str = "ai") -> str:
    """Thay ảnh vào ĐÚNG chỗ image_id (lấy từ cho_can_anh): giữ thời điểm, kiểu chèn, vị trí; bỏ thẻ chữ tự vẽ.
    file_or_url: đường dẫn file trên máy (ảnh bạn vừa vẽ) hoặc URL. source: ai | stock | user. Ảnh đã thay được khóa
    (dựng lại / AI khác không ghi đè)."""
    _ensure_engine()
    plan = _req(f"/api/projects/{project_id}/plan")
    idx = next((i for i, it in enumerate(plan.get("images", [])) if it.get("id") == image_id), None)
    if idx is None:
        return f"Không có chỗ ảnh {image_id} — gọi cho_can_anh để lấy id đúng."
    img = _req(f"/api/projects/{project_id}/images/from-url", {"url": file_or_url})
    it = {**plan["images"][idx], "url": img["url"], "source": source, "card": None, "video": False, "src_url": None,
          "no_stock": False, "locked": True}
    r = _req(f"/api/projects/{project_id}/patch", {"ops": [{"op": "replace", "path": f"/images/{idx}", "value": it}],
                                                  "label": "AI thay ảnh"})
    return f"Đã thay ảnh {img['name']} vào chỗ {image_id} ({it['start']:.1f}–{it['end']:.1f}s). rev={r['rev']}"


@mcp.tool()
def chen_anh(project_id: str, file_or_url: str, start: float, end: float, layout: str = "pip_card",
             anim: str = "pop", source: str = "stock", x: float = 0.5, y: float = 0.3, w: float = 0.62,
             motion_type: str = "none", zoom_start: float = 1.0, zoom_end: float = 1.2,
             focus_x: float = 0.5, focus_y: float = 0.5, easing: str = "cubic",
             auto_cutout: bool = False) -> str:
    """Chèn ảnh từ giây start đến end (giây video GỐC, đúng lúc chữ được nhắc).
    layout: 1 trong 12 kiểu (broll_full, pip_card, cutout_sticker, ken_burns, behind_head...).
    motion_type: zoom_in | zoom_out | pan_left | pan_right | pan_up | pan_down | diagonal | none.
    auto_cutout: Tự động bóc tách nền chủ thể bằng AI cục bộ (RMBG-1.4) trước khi chèn."""
    _ensure_engine()
    # Tự động tách nền nếu layout là cutout_sticker hoặc có cờ auto_cutout
    if auto_cutout or layout == "cutout_sticker":
        p = Path(file_or_url)
        if p.exists() and p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"):
            try:
                from engine.pipeline.matting import remove_background
                cutout_file = remove_background(p)
                file_or_url = str(cutout_file)
            except Exception as e:
                pass

    img = _req(f"/api/projects/{project_id}/images/from-url", {"url": file_or_url})
    item = {"start": start, "end": end, "source": source, "url": img["url"], "layout": layout, "anim": anim,
            "sfx": "swoosh", "x": x, "y": y, "w": w, "locked": False}
    if motion_type != "none":
        item["motion"] = {
            "type": motion_type,
            "zoom_start": zoom_start,
            "zoom_end": zoom_end,
            "focus": [focus_x, focus_y],
            "easing": easing,
        }
    r = _req(f"/api/projects/{project_id}/patch", {"ops": [{"op": "add", "path": "/images/-", "value": item}], "label": f"Chèn ảnh {layout}"})
    return f"Đã chèn ảnh {img['name']} ({layout}, motion={motion_type}) {start:.1f}–{end:.1f}s. rev={r['rev']}"

@mcp.tool()
def tach_nen_anh(image_path: str, output_path: str = "") -> str:
    """Tách nền chủ thể thông minh (Background Removal 100% Offline) bằng RMBG-1.4.
    image_path: đường dẫn file ảnh trên máy. Trả về đường dẫn ảnh PNG trong suốt."""
    from engine.pipeline.matting import remove_background
    p = Path(image_path)
    if not p.exists():
        return f"File ảnh không tồn tại: {image_path}"
    out_p = Path(output_path) if output_path else None
    res = remove_background(p, out_p)
    return str(res)


@mcp.tool()
def tao_giong_doc(text: str, voice: str = "af_sarah", speed: float = 1.0, lang: str = "en-us") -> str:
    """Tạo giọng đọc thuyết minh (TTS 100% Offline) bằng Kokoro ONNX.
    text: đoạn văn bản cần đọc. voice: af_sarah | af_bella | am_michael | bf_alice...
    Trả về đường dẫn file âm thanh WAV trên máy."""
    from engine.pipeline.tts import generate_speech
    out = generate_speech(text, voice=voice, speed=speed, lang=lang)
    return str(out)


@mcp.tool()
def chinh_keyframe(project_id: str, image_id: str, motion_type: str = "zoom_in",
                   zoom_start: float = 1.0, zoom_end: float = 1.2,
                   focus_x: float = 0.5, focus_y: float = 0.5,
                   easing: str = "cubic") -> str:
    """Điều chỉnh chuyển động Ken Burns & Keyframe (Pan & Zoom, Easing, Focus point) cho ảnh trên timeline.
    motion_type: zoom_in | zoom_out | pan_left | pan_right | pan_up | pan_down | diagonal.
    focus_x, focus_y: điểm lấy nét chú ý (0.0 đến 1.0). easing: cubic | quad | linear."""
    _ensure_engine()
    plan = _req(f"/api/projects/{project_id}/plan")
    idx = next((i for i, it in enumerate(plan.get("images", [])) if it.get("id") == image_id), None)
    if idx is None:
        return f"Không tìm thấy ảnh {image_id} trên timeline."
    motion = {
        "type": motion_type,
        "zoom_start": zoom_start,
        "zoom_end": zoom_end,
        "focus": [focus_x, focus_y],
        "easing": easing,
    }
    r = _req(f"/api/projects/{project_id}/patch", {
        "ops": [{"op": "add" if "motion" not in plan["images"][idx] else "replace",
                 "path": f"/images/{idx}/motion", "value": motion}],
        "label": f"Chỉnh keyframe {image_id}"
    })
    return f"Đã áp dụng chuyển động {motion_type} cho {image_id} (zoom {zoom_start} -> {zoom_end}, focus [{focus_x}, {focus_y}]). rev={r['rev']}"


@mcp.tool()
def doi_phu_de(project_id: str, style: str = "highlight_word", color: str = "#FFFFFF",
               accent: str = "#FFBA19", size: float = 0.83, y: float = 0.62) -> str:
    """Tùy chỉnh định dạng phụ đề trên timeline (màu sắc, vị trí, kiểu hiển thị).
    style: highlight_word | plain | box. accent: màu chữ được nhấn. y: vị trí dọc 0..1 (mặc định 0.62)."""
    _ensure_engine()
    sub_val = {"enabled": True, "style": style, "color": color, "accent": accent, "size": size, "y": y}
    r = _req(f"/api/projects/{project_id}/patch", {
        "ops": [{"op": "replace", "path": "/subtitles", "value": sub_val}],
        "label": "Đổi phụ đề qua MCP"
    })
    return f"Đã cập nhật phụ đề: style={style}, color={color}, accent={accent}, size={size}, y={y}. rev={r['rev']}"



@mcp.tool()
def ap_dung_ke_hoach(project_id: str, plan_json: str) -> str:
    """Ghi đè các trường của bản nháp bằng JSON (vd: {"hook":{...},"emphasis_text":[...],"video_effects":[...]}).
    Không cần gửi words/source. Phần tử người dùng đã khóa (locked) được giữ nguyên. Dùng mã trong danh_sach_hieu_ung."""
    _ensure_engine()
    new = json.loads(plan_json)
    cur = _req(f"/api/projects/{project_id}/plan")
    ops = []
    for k, v in new.items():
        if k in ("words", "source", "rev", "framing"):
            continue
        if k in ("emphasis_text", "images", "video_effects", "transitions", "sfx") and isinstance(v, list):
            locked = [it for it in cur.get(k, []) if it.get("locked")]
            locked_ids = {it["id"] for it in locked}
            v = [*locked, *[it for it in v if it.get("id") not in locked_ids]]
        if isinstance(cur.get(k), dict) and cur[k].get("locked"):
            continue
        ops.append({"op": "replace" if k in cur else "add", "path": f"/{k}", "value": v})
    r = _req(f"/api/projects/{project_id}/patch", {"ops": ops, "label": "Claude dựng lại bản nháp"})
    return f"Đã áp kế hoạch. rev={r['rev']}, thời lượng {r['duration']:.1f}s, bỏ qua {r['skipped_locked']} thao tác vào phần đã khóa."


@mcp.tool()
def sua_doan(project_id: str, instruction_json: str) -> str:
    """Sửa một phần bản nháp. instruction_json là MẢNG JSON Patch (RFC 6902), vd:
    [{"op":"replace","path":"/emphasis_text/0/color","value":"#FFD400"}, {"op":"add","path":"/sfx/-","value":{"at":4.2,"code":"ting"}}]
    Cắt chữ: {"op":"replace","path":"/words/<id>/del","value":true}. Hoặc truyền câu lệnh tiếng Việt thường (vd "bỏ ảnh thứ 2")."""
    _ensure_engine()
    try:
        ops = json.loads(instruction_json)
    except json.JSONDecodeError:
        ops = None
    if isinstance(ops, dict):
        ops = [ops]
    if not isinstance(ops, list):
        res = _req(f"/api/projects/{project_id}/ai", {"message": instruction_json})
        all_ops = [op for ch in res["changes"] for op in ch["ops"]]
        if not all_ops:
            return res["reply"]
        r = _req(f"/api/projects/{project_id}/patch", {"ops": all_ops, "label": "; ".join(c["label"] for c in res["changes"])[:120]})
        return res["reply"] + f" (rev={r['rev']})"
    r = _req(f"/api/projects/{project_id}/patch", {"ops": ops, "label": "Claude sửa"})
    return f"Đã sửa. rev={r['rev']}, thời lượng {r['duration']:.1f}s, bỏ qua {r['skipped_locked']} thao tác vào phần đã khóa."


@mcp.tool()
def dat_khung_hinh(project_id: str, aspect: str, fill: str = "crop", keyframes: list[dict] | None = None) -> str:
    """Đổi tỷ lệ xem/xuất mặc định (goc|9:16|16:9|1:1|4:5|3:4) và cách lấp khung (crop|fit_blur|fit_color).
    keyframes (tùy chọn): [{"s":giây_đầu,"e":giây_cuối,"x":0..1,"y":0..1,"zoom":1..2}] đặt tâm khung cho từng đoạn (giây gốc)."""
    _ensure_engine()
    ops = [{"op": "replace", "path": "/outputs", "value": [{"aspect": aspect, "fill": fill}]}]
    if keyframes:
        ops.append({"op": "replace", "path": "/framing/manual", "value": keyframes})
    r = _req(f"/api/projects/{project_id}/patch", {"ops": ops, "label": f"Khung {aspect}"})
    return f"Đã đặt khung {aspect} ({fill}). rev={r['rev']}"


def _open_app_window(url: str) -> None:
    """Mở giao diện như một cửa sổ app riêng độc lập (--app), không mở tab web thông thường."""
    import sys, os, subprocess
    from pathlib import Path
    if sys.platform == "win32":
        pf = [os.environ.get("ProgramFiles(x86)", ""), os.environ.get("ProgramFiles", ""),
              os.environ.get("LOCALAPPDATA", "")]
        cands = [Path(p) / "Microsoft/Edge/Application/msedge.exe" for p in pf if p] + \
                [Path(p) / "Google/Chrome/Application/chrome.exe" for p in pf if p]
        for exe in cands:
            if exe.exists():
                subprocess.Popen([str(exe), f"--app={url}", "--window-size=1320,900"])
                return
    elif sys.platform == "darwin":
        chrome = Path("/Applications/Google Chrome.app")
        if chrome.exists():
            subprocess.Popen(["open", "-na", str(chrome), "--args", f"--app={url}"])
            return
    import webbrowser
    webbrowser.open(url)


@mcp.tool()
def xem_truoc(project_id: str) -> str:
    """Mở bản nháp trong app Hinton Edit để người dùng xem ngay (xem trực tiếp, không cần render)."""
    _ensure_engine()
    _open_app_window(f"{BASE}/?p={project_id}")
    return "Đã mở bản nháp trong app. Người dùng có thể xem, sửa tay hoặc nhờ bạn sửa tiếp."


@mcp.tool()
def xuat_video(project_id: str, aspects: list[str] | None = None, fill: str = "crop") -> str:
    """Xin xuất video cuối. Người dùng PHẢI bấm 'Đồng ý' trong app (an toàn). aspects: ["9:16","1:1",...]."""
    _ensure_engine()
    outs = [{"aspect": a, "fill": fill} for a in (aspects or ["9:16"])]
    r = _req(f"/api/projects/{project_id}/export-request", {"outputs": outs})
    return r["message"]



# ---------------------------------------------------------------- phong cách tự học
@mcp.tool()
def danh_sach_phong_cach() -> str:
    """Các phong cách Hinton đã học từ video mẫu (mỗi phong cách dùng như 1 template, mã st_<id>)."""
    _ensure_engine()
    return json.dumps([{"style_id": s["id"], "template": s["template_id"], "ten": s["name"], "mo_ta": s.get("desc"),
                        "da_hoc": s["ready"], "so_video_mau": len(s["refs"])} for s in _req("/api/styles")], ensure_ascii=False)


@mcp.tool()
def xem_phong_cach(style_id: str) -> list:
    """Xem 1 phong cách: số đo (nhịp cắt, nhịp nói, nhạc, chữ, màu), thông số áp dụng, SKILL.md và ảnh 12 khung của từng video mẫu.
    Dùng để hiểu phong cách trước khi dựng/sửa, hoặc để tự viết thêm ghi chú tay nghề."""
    _ensure_engine()
    st = _req(f"/api/styles/{style_id}")
    out: list = [json.dumps({k: st.get(k) for k in ("id", "name", "desc", "template_id", "metrics", "params", "notes", "learn")},
                            ensure_ascii=False)]
    if st.get("ready"):
        out.append(_req(f"/api/styles/{style_id}/skill.md", raw=True).decode("utf-8"))
    for r in st.get("refs", [])[:3]:
        if r.get("sheet"):
            out.append(Image(data=_req(r["sheet"].replace("/style-media", "/style-media", 1), raw=True), format="jpeg"))
    return out


@mcp.tool()
def hoc_phong_cach(link_hoac_file: str, ten: str = "", style_id: str = "") -> str:
    """Học phong cách dựng từ 1 video mẫu: link TikTok/YouTube/Facebook/Instagram hoặc đường dẫn file trên máy.
    Không có style_id -> tạo phong cách mới tên `ten`. Học chạy nền ~1–3 phút; xem kết quả bằng xem_phong_cach."""
    _ensure_engine()
    if not style_id:
        style_id = _req("/api/styles", {"name": ten or "Phong cách mới"})["id"]
    src = link_hoac_file.strip()
    if src.lower().startswith(("http://", "https://")):
        _req(f"/api/styles/{style_id}/refs", {"url": src})
    else:
        p = Path(src).expanduser()
        if not p.is_file():
            raise RuntimeError(f"Không thấy file {p}")
        import uuid
        b = uuid.uuid4().hex
        body = (f"--{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{p.name}\"\r\n"
                f"Content-Type: application/octet-stream\r\n\r\n").encode() + p.read_bytes() + f"\r\n--{b}--\r\n".encode()
        req = urllib.request.Request(BASE + f"/api/styles/{style_id}/refs/upload", data=body, method="POST",
                                     headers={"Content-Type": f"multipart/form-data; boundary={b}"})
        urllib.request.urlopen(req, timeout=600).read()
    _req(f"/api/styles/{style_id}/learn", {})
    return json.dumps({"style_id": style_id, "template": f"st_{style_id}",
                       "trang_thai": "Đang học nền — gọi xem_phong_cach sau 1–3 phút."}, ensure_ascii=False)


@mcp.tool()
def cap_nhat_phong_cach(style_id: str, params_json: str = "", ghi_chu: str = "", ten: str = "") -> str:
    """Chỉnh phong cách: params_json là JSON 1 phần thông số (vd {"pace":"gat","cut_zoom":1.12,"sub_y":0.65,
    "sub_accent":"#FFD400","music":false,"accent_gap":3}); ghi_chu = tay nghề viết thêm (đưa vào SKILL.md)."""
    _ensure_engine()
    body: dict = {}
    if params_json.strip():
        body["params"] = json.loads(params_json)
    if ghi_chu.strip():
        body["notes"] = ghi_chu
    if ten.strip():
        body["name"] = ten
    st = _req(f"/api/styles/{style_id}", body, method="PUT")
    return json.dumps({"params": st.get("params"), "notes": st.get("notes")}, ensure_ascii=False)


if __name__ == "__main__":
    mcp.run()


@mcp.tool()
def tao_video_tu_kich_ban(kich_ban: str, tieu_de: str = "", giong_doc: str = "af_sarah",
                          template: str = "dao_tao_nang_dong", aspect: str = "9:16") -> str:
    """Tạo toàn bộ video từ kịch bản văn bản (chỉ cần chat yêu cầu):
    Hệ thống sẽ tự đọc TTS offline bằng Kokoro -> tạo video -> Whisper nghe chữ -> tự dựng timeline hoàn chỉnh.
    kich_ban: nội dung kịch bản văn bản cần làm video.
    giong_doc: af_sarah | af_bella | am_michael | am_adam | bf_alice...
    template: dao_tao_nang_dong | bds_sang_trong | review_ban_hang | ca_nhan_truyen_cam_hung | toi_gian | hinton_reels.
    aspect: 9:16 | 16:9 | 1:1 | 4:5."""
    _ensure_engine()
    r = _req("/api/projects/from-script", {
        "text": kich_ban,
        "title": tieu_de,
        "voice": giong_doc,
        "speed": 1.0,
    })
    pid = r["project"]
    _req(f"/api/projects/{pid}/analyze", {
        "template": template,
        "outputs": [{"aspect": aspect, "fill": "crop"}],
        "mode": "agent"
    })
    s = _wait(pid, "analyze")
    if s.get("status") != "xong":
        return f"Dự án {pid}: {s.get('message')} {s.get('error', '')}"
    return json.dumps({
        "project_id": pid,
        "ten": r.get("name"),
        "thong_tin": r.get("info"),
        "ghi_chu": "Video đã được dựng tự động hoàn tất từ kịch bản và đang mở trong app! Gọi xem_truoc để kiểm tra."
    }, ensure_ascii=False)
