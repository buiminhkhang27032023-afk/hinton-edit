"""Phong cách của tôi — mỗi phong cách là 1 "dự án" riêng học từ video mẫu (link hoặc file).

styles/<id>/
  style.json        tên, mô tả, video mẫu, kết quả đo, thông số áp dụng, ghi chú tay nghề
  refs/<rid>/       video.mp4 + metrics.json + sheet.jpg (12 khung) cho từng video mẫu
  SKILL.md          tay nghề của phong cách (dùng cho Claude Project / AI agent)

Phong cách đã học xuất hiện như 1 template mới (mã st_<id>) ở màn hình chính, Dựng lại và MCP.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path

from . import catalog as C
from .config import STYLES_DIR, TOOLS_DIR, ffmpeg_bin

_lock = threading.Lock()
_running: set[str] = set()
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi"}


# ---------------------------------------------------------------- lưu trữ
def sdir(sid: str) -> Path:
    if not re.fullmatch(r"[a-z0-9_]{3,40}", sid or ""):
        raise KeyError(sid)
    d = STYLES_DIR / sid
    if not (d / "style.json").exists():
        raise KeyError(sid)
    return d


def load(sid: str) -> dict:
    return json.loads((sdir(sid) / "style.json").read_text(encoding="utf-8"))


def save(st: dict) -> dict:
    st["updated"] = time.time()
    d = STYLES_DIR / st["id"]
    d.mkdir(parents=True, exist_ok=True)
    tmp = d / "style.json.tmp"
    tmp.write_text(json.dumps(st, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(d / "style.json")
    if st.get("params"):
        (d / "SKILL.md").write_text(skill_md(st), encoding="utf-8")
    return st


def list_styles() -> list[dict]:
    out = []
    if STYLES_DIR.exists():
        for f in sorted(STYLES_DIR.glob("*/style.json"), key=lambda f: f.stat().st_mtime, reverse=True):
            try:
                st = json.loads(f.read_text(encoding="utf-8"))
            except Exception:
                continue
            out.append(public(st, brief=True))
    return out


def public(st: dict, brief: bool = False) -> dict:
    d = {k: st.get(k) for k in ("id", "name", "desc", "base_template", "learn", "updated", "created")}
    d["template_id"] = f"st_{st['id']}"
    d["ready"] = bool(st.get("params"))
    d["refs"] = [{k: r.get(k) for k in ("id", "url", "title", "status", "message", "uploader")} |
                 {"sheet": f"/style-media/{st['id']}/refs/{r['id']}/sheet.jpg" if r.get("status") == "xong" else None,
                  "metrics": None if brief else r.get("metrics")} for r in st.get("refs", [])]
    if not brief:
        d.update({k: st.get(k) for k in ("metrics", "params", "auto_params", "notes")})
    return d


def create(name: str, desc: str = "", base_template: str = "dao_tao_nang_dong") -> dict:
    base = re.sub(r"[^a-z0-9]+", "_", _ascii(name).lower()).strip("_")[:24] or "phong_cach"
    sid = f"{base}_{uuid.uuid4().hex[:4]}"
    auto = not name.strip() or name.strip() == DEFAULT_NAME   # chưa đặt tên -> học xong tự đặt (auto_name)
    st = {"id": sid, "name": name.strip() or DEFAULT_NAME, "desc": desc, "created": time.time(), "name_auto": auto,
          "base_template": base_template if base_template in C.TEMPLATES else "dao_tao_nang_dong",
          "refs": [], "learn": {"status": "chua", "message": "Thêm link hoặc video mẫu rồi bấm Học phong cách.", "progress": 0},
          "metrics": None, "params": None, "auto_params": None, "notes": ""}
    return save(st)


def update(sid: str, fields: dict) -> dict:
    with _lock:
        st = load(sid)
        for k in ("name", "desc", "notes", "base_template"):
            if k in fields and fields[k] is not None:
                st[k] = fields[k]
        if fields.get("name"):
            st["name_auto"] = False   # người dùng tự đặt tên -> không tự đổi nữa
        if isinstance(fields.get("params"), dict) and st.get("params"):
            st["params"] = _clean_params({**st["params"], **fields["params"]})
        if fields.get("reset_params") and st.get("auto_params"):
            st["params"] = dict(st["auto_params"])
        return save(st)


def delete(sid: str) -> None:
    d = sdir(sid)
    trash = STYLES_DIR / "_da_xoa"
    trash.mkdir(exist_ok=True)
    shutil.move(str(d), str(trash / f"{sid}_{int(time.time())}"))  # chuyển vào thùng rác, không xóa hẳn


def add_ref(sid: str, url: str | None = None, upload: tuple[str, bytes] | None = None) -> dict:
    with _lock:
        st = load(sid)
        rid = uuid.uuid4().hex[:8]
        rdir = sdir(sid) / "refs" / rid
        rdir.mkdir(parents=True)
        ref = {"id": rid, "url": None, "title": None, "status": "cho", "message": "Chờ học"}
        if upload:
            name, data = upload
            ext = Path(name).suffix.lower()
            if ext not in VIDEO_EXT:
                shutil.rmtree(rdir)
                raise ValueError("Chỉ nhận file video (mp4, mov, webm…).")
            (rdir / f"video{ext}").write_bytes(data)
            ref["title"] = Path(name).stem
        else:
            url = (url or "").strip()
            if not re.match(r"https?://", url):
                shutil.rmtree(rdir)
                raise ValueError("Link không hợp lệ (cần bắt đầu bằng http/https).")
            ref["url"] = url
            ref["title"] = url
        st["refs"].append(ref)
        save(st)
        return ref


def remove_ref(sid: str, rid: str) -> dict:
    with _lock:
        st = load(sid)
        st["refs"] = [r for r in st["refs"] if r["id"] != rid]
        shutil.rmtree(sdir(sid) / "refs" / rid, ignore_errors=True)
        return save(st)


# ---------------------------------------------------------------- học
def start_learn(sid: str) -> dict:
    st = load(sid)
    if not st["refs"]:
        raise ValueError("Chưa có video mẫu nào.")
    with _lock:
        if sid in _running:
            return public(st)
        _running.add(sid)
    _set_learn(sid, "dang_chay", "Bắt đầu học…", 0.01)
    threading.Thread(target=_learn, args=(sid,), daemon=True).start()
    return public(load(sid))


def _set_learn(sid: str, status: str, message: str, progress: float) -> None:
    with _lock:
        st = load(sid)
        st["learn"] = {"status": status, "message": message, "progress": round(progress, 3)}
        save(st)


def _set_ref(sid: str, rid: str, **kw) -> None:
    with _lock:
        st = load(sid)
        for r in st["refs"]:
            if r["id"] == rid:
                r.update(kw)
        save(st)


def _learn(sid: str) -> None:
    from . import stylelearn as SL
    try:
        refs = load(sid)["refs"]
        n = len(refs)
        for i, r in enumerate(refs):
            if r.get("status") == "xong" and r.get("metrics"):
                continue
            rdir = sdir(sid) / "refs" / r["id"]
            base = i / n
            try:
                video = _video_in(rdir)
                if not video:
                    if not r.get("url"):
                        raise RuntimeError("Không tìm thấy file video.")
                    _set_learn(sid, "dang_chay", f"Đang tải video mẫu {i + 1}/{n}…", base + 0.05 / n)
                    _set_ref(sid, r["id"], status="dang_tai", message="Đang tải video từ link…")
                    meta = download(r["url"], rdir)
                    _set_ref(sid, r["id"], title=meta.get("title") or r["url"], uploader=meta.get("uploader"))
                    video = _video_in(rdir)
                _set_learn(sid, "dang_chay", f"Đang xem & đo video mẫu {i + 1}/{n}…", base + 0.3 / n)
                _set_ref(sid, r["id"], status="dang_phan_tich", message="Đang đo nhịp cắt, nhịp nói, nhạc, chữ, màu…")
                m = SL.analyze(video, rdir / "work")
                shutil.rmtree(rdir / "work" / "frames", ignore_errors=True)
                _set_ref(sid, r["id"], status="xong", message=_ref_summary(m), metrics=m)
            except Exception as e:  # noqa: BLE001
                _set_ref(sid, r["id"], status="loi", message=str(e)[:300])
        with _lock:
            st = load(sid)
            ms = [r["metrics"] for r in st["refs"] if r.get("status") == "xong" and r.get("metrics")]
            if not ms:
                st["learn"] = {"status": "loi", "message": "Không học được video mẫu nào — xem lỗi từng video bên dưới.", "progress": 1}
                save(st)
                return
            agg = aggregate(ms)
            st["metrics"] = agg
            st["auto_params"] = derive(agg, st.get("base_template"))
            st["params"] = dict(st["auto_params"])
            st["learn"] = {"status": "xong", "message": f"Đã học từ {len(ms)} video mẫu.", "progress": 1}
            apply_auto_name(st)
            save(st)
    except Exception as e:  # noqa: BLE001
        _set_learn(sid, "loi", f"Lỗi: {str(e)[-300:]}", 1)
    finally:
        _running.discard(sid)


def _video_in(rdir: Path) -> Path | None:
    for f in sorted(rdir.glob("video.*")):
        if f.suffix.lower() in VIDEO_EXT and f.stat().st_size > 10_000:
            return f
    return None


def download(url: str, rdir: Path) -> dict:
    """Tải video mẫu bằng yt-dlp (TikTok, YouTube, Facebook, Instagram…). Chỉ dùng để phân tích phong cách."""
    tool = TOOLS_DIR / "yt-dlp.pyz"
    if not tool.exists():
        raise RuntimeError("Thiếu công cụ tải link (tools/yt-dlp.pyz) — hãy tải file video lên thay cho link.")
    cmd = [sys.executable, str(tool), "--no-playlist", "--no-progress", "--no-warnings",
           "-f", "bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b", "--merge-output-format", "mp4",
           "--write-info-json", "-o", str(rdir / "video.%(ext)s")]
    ff = ffmpeg_bin()
    if ff and Path(ff).exists():
        cmd += ["--ffmpeg-location", str(Path(ff).parent)]
    r = subprocess.run([*cmd, url], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900)
    if r.returncode != 0 or not _video_in(rdir):
        lines = [l for l in (r.stderr or r.stdout or "").strip().splitlines() if "ERROR" in l] or (r.stderr or "").strip().splitlines()
        why = lines[-1].replace("ERROR:", "").strip()[:160] if lines else "lỗi không rõ"
        raise RuntimeError("Không tải được link (" + why + ")" +
                           " — thử link khác hoặc tải file video lên.")
    meta = {}
    for f in rdir.glob("*.info.json"):
        try:
            j = json.loads(f.read_text(encoding="utf-8"))
            meta = {"title": j.get("title") or j.get("description", "")[:80], "uploader": j.get("uploader") or j.get("channel")}
        except Exception:
            pass
        f.unlink(missing_ok=True)
    return meta


# ---------------------------------------------------------------- suy ra thông số
def aggregate(ms: list[dict]) -> dict:
    out: dict = {"so_video": len(ms)}
    keys = set().union(*[m.keys() for m in ms])
    for k in keys:
        vals = [m[k] for m in ms if m.get(k) is not None]
        if not vals:
            out[k] = None
        elif all(isinstance(v, bool) for v in vals):
            out[k] = sum(vals) * 2 >= len(vals)
        elif all(isinstance(v, (int, float)) for v in vals):
            out[k] = round(sum(vals) / len(vals), 3)
        else:
            out[k] = max(set(vals), key=vals.count)
    return out


def _clamp(x: float, a: float, b: float) -> float:
    return max(a, min(b, x))


def derive(m: dict, base_template: str | None) -> dict:
    cpm = float(m.get("changes_per_min") or 0)
    hard = float(m.get("hard_cuts_per_min") or 0)
    pm = float(m.get("pause_median") or 0.35)
    sat, warm, bri = float(m.get("saturation") or 0.25), float(m.get("warmth") or 0), float(m.get("brightness") or 0.5)
    tr = float(m.get("text_ratio") or 0)
    p = {
        "cut_zoom": 1.14 if cpm >= 20 else 1.10 if cpm >= 10 else 1.06 if cpm >= 4 else 1.0,
        "accent_gap": round(_clamp(6 - cpm * 0.12, 2.5, 6), 1),
        "pace": "gat" if pm < 0.3 else ("vua" if pm < 0.6 else "thoang"),
        "music": bool(m.get("music")),
        "music_volume": round(_clamp(0.3 + ((m.get("music_rel_db") or -30) + 30) / 40, 0.25, 0.6), 2) if m.get("music") else 0.0,
        "sub_enabled": tr >= 0.15,
        "sub_y": (round(_clamp(float(m.get("text_y") or 0.76), 0.15, 0.85), 2) if (tr >= 0.15 and not (0.22 <= float(m.get("text_y") or 0.76) <= 0.68)) else 0.76),
        "sub_size": round(_clamp(float(m.get("text_size") or 0.035) / 0.035, 0.7, 1.6), 2) if tr >= 0.15 else 1.0,
        "sub_color": "#FFFFFF",
        "sub_accent": m.get("accent") or "#FFD400",
        "sub_style": "highlight_word" if m.get("accent") else "plain",
        "sub_box": False,
        "text_effect": "pop_big" if cpm >= 12 else "slide_in",
        "sfx": cpm >= 10,
        "transition": "whoosh_slide" if hard >= 3 else None,
        "lut": ("nang_dong" if sat > 0.35 else "sang" if warm > 0.06 else "dien_anh" if bri < 0.38
                else "toi_gian" if sat < 0.18 else "none"),
        "layouts": ["broll_full", "pip_card", "ken_burns"] if hard >= 3 else ["pip_card", "cutout_sticker"],
        "music_mood": ("toi_gian" if not m.get("music") else "nang_dong" if cpm >= 10
                       else "sang_trong" if warm > 0.05 else "truyen_cam_hung"),
    }
    p["sfx_on_transition"] = bool(p["sfx"] and p["transition"])
    return _clean_params(p)


PACE = {"gat": {"merge_gap": 0.22, "pad_before": 0.06, "pad_after": 0.09},
        "vua": {"merge_gap": 0.35, "pad_before": 0.10, "pad_after": 0.14},
        "thoang": {"merge_gap": 0.6, "pad_before": 0.15, "pad_after": 0.25}}


def _clean_params(p: dict) -> dict:
    p = dict(p)
    p["pace"] = p.get("pace") if p.get("pace") in PACE else "vua"
    p["cut_zoom"] = round(_clamp(float(p.get("cut_zoom", 1.08)), 1.0, 1.25), 2)
    p["accent_gap"] = round(_clamp(float(p.get("accent_gap", 4)), 2.0, 8.0), 1)
    p["music_volume"] = round(_clamp(float(p.get("music_volume", 0.4)), 0.0, 1.0), 2)
    sub_y_val = round(_clamp(float(p.get("sub_y", 0.76)), 0.1, 0.9), 2)
    if 0.22 <= sub_y_val <= 0.68:
        sub_y_val = 0.76
    p["sub_y"] = sub_y_val
    p["sub_size"] = round(_clamp(float(p.get("sub_size", 1.0)), 0.6, 1.8), 2)
    if p.get("text_effect") not in C.TEXT_EFFECTS:
        p["text_effect"] = "pop_big"
    if p.get("sub_style") not in C.SUBTITLE_STYLES:
        p["sub_style"] = "highlight_word"
    if p.get("transition") not in C.TRANSITIONS:
        p["transition"] = None
    if p.get("lut") not in C.LUTS:
        p["lut"] = "none"
    if p.get("music_mood") not in ("sang_trong", "nang_dong", "truyen_cam_hung", "toi_gian", "cang_thang", "vui_tuoi"):
        p["music_mood"] = "nang_dong"
    p["layouts"] = [l for l in (p.get("layouts") or []) if l in C.IMAGE_LAYOUTS] or ["pip_card"]
    for k in ("music", "sfx", "sfx_on_transition", "sub_enabled", "sub_box"):
        p[k] = bool(p.get(k))
    return p


# ---------------------------------------------------------------- mô tả + SKILL.md
DEFAULT_NAME = "Phong cách mới"
COLOR_NAMES = [(0, "đỏ"), (15, "cam"), (38, "vàng"), (72, "xanh lá"), (165, "xanh ngọc"), (195, "xanh dương"),
               (260, "tím"), (300, "hồng"), (345, "đỏ")]


def _color_name(hexc: str | None) -> str:
    import colorsys
    try:
        r, g, b = (int(hexc.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4))
    except Exception:
        return ""
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    if s < 0.2 or l > 0.92:
        return "trắng" if l > 0.6 else "đen"
    deg = h * 360
    return [n for d, n in COLOR_NAMES if deg >= d][-1]


def auto_name(st: dict) -> tuple[str, str]:
    """Tên + mô tả tự đặt sau khi học: tên theo CHỦ KÊNH của video mẫu ("Kiểu Bùi Hữu Thắng"),
    mô tả = đặc trưng đo được ("Cắt gắt · ~45 lần đổi hình/phút · chữ vàng · có nhạc").
    Video tải lên (không có chủ kênh) -> tên theo đặc trưng."""
    from collections import Counter
    m, p = st.get("metrics") or {}, st.get("params") or {}
    cpm = float(m.get("changes_per_min") or 0)   # nhịp người xem cảm nhận = số lần đổi hình, không phải khoảng nghỉ
    pace = "Cắt rất nhanh" if cpm >= 30 else "Cắt nhanh" if cpm >= 15 else "Nhịp vừa" if cpm >= 6 else "Nhịp chậm"
    color = _color_name(p.get("sub_accent")) if p.get("sub_enabled", True) else ""
    bits = [pace]
    if cpm:
        bits.append(f"~{cpm:.0f} lần đổi hình/phút")
    bits.append(f"chữ {color}" if color else ("có phụ đề" if p.get("sub_enabled", True) else "ít chữ"))
    bits.append("có nhạc" if p.get("music") else "không nhạc")
    desc = " · ".join(bits)
    owners = Counter((r.get("uploader") or "").strip() for r in st.get("refs", []) if r.get("status") == "xong")
    owners.pop("", None)
    if owners:
        name = f"Kiểu {owners.most_common(1)[0][0]}"[:40]
    else:
        name = f"{pace}" + (f", chữ {color}" if color else "")
    taken = {s["name"] for s in list_styles() if s["id"] != st["id"]}
    base, k = name, 2
    while name in taken:          # trùng tên phong cách khác -> thêm số
        name, k = f"{base} {k}", k + 1
    return name, desc


def apply_auto_name(st: dict) -> None:
    """Đặt tên/mô tả tự động nếu người dùng chưa tự đặt (tên trống / mặc định)."""
    if not st.get("params"):
        return
    name, desc = auto_name(st)
    if st.get("name_auto", st.get("name", "").strip() in ("", DEFAULT_NAME)):
        st["name"] = name
    if not (st.get("desc") or "").strip() or st.get("name_auto", True):
        st["desc"] = desc


def _ref_summary(m: dict) -> str:
    bits = [f"{m.get('changes_per_min', 0)} lần đổi hình/phút"]
    if m.get("has_audio"):
        bits.append(f"nghỉ giữa câu ~{m.get('pause_median', 0):.2f}s")
        bits.append("có nhạc nền" if m.get("music") else "không nhạc nền")
    bits.append(f"chữ trên màn hình {int((m.get('text_ratio') or 0) * 100)}% thời lượng")
    return " · ".join(bits)


BAND = {"tren": "phía trên", "giua": "giữa khung", "duoi": "phía dưới"}
PACE_TXT = {"gat": "GẮT — cắt sát lời, gần như không chừa khoảng nghỉ",
            "vua": "VỪA — chừa khoảng nghỉ ngắn tự nhiên",
            "thoang": "THOÁNG — giữ khoảng nghỉ, nhịp chậm và chắc"}


def skill_md(st: dict) -> str:
    m, p = st.get("metrics") or {}, st.get("params") or {}
    tid = f"st_{st['id']}"
    refs = [r for r in st.get("refs", []) if r.get("status") == "xong"]
    L = [f"---\nname: hinton-style-{st['id'].replace('_', '-')}\ndescription: Phong cách dựng \"{st['name']}\" của Hinton Media — "
         f"dùng khi dựng/sửa video talking-head theo phong cách này trong Hinton Edit (template {tid}).\n---\n",
         f"# Phong cách: {st['name']}\n"]
    if st.get("desc"):
        L.append(st["desc"] + "\n")
    L.append("## Video mẫu đã học")
    for r in refs:
        L.append(f"- {r.get('title') or r.get('url') or 'video tải lên'}" + (f" — {r['url']}" if r.get("url") and r.get("title") != r["url"] else "") +
                 (f" ({r.get('uploader')})" if r.get("uploader") else ""))
    if m:
        L += ["", "## Đặc trưng đo được (trung bình)",
              f"- Đổi hình: **{m.get('changes_per_min')} lần/phút** (cắt cảnh/B-roll {m.get('hard_cuts_per_min')}/phút, jump cut/zoom {m.get('jump_cuts_per_min')}/phút), mỗi cảnh ~{m.get('avg_shot')}s",
              f"- Nhịp nói: tiếng nói chiếm {int((m.get('speech_ratio') or 0) * 100)}% thời lượng, khoảng nghỉ giữa câu ~{m.get('pause_median')}s",
              f"- Nhạc nền: {'có, thấp hơn giọng khoảng ' + str(abs(m.get('music_rel_db') or 0)) + ' dB' if m.get('music') else 'không / rất nhỏ'}",
              f"- Chữ trên màn hình: {int((m.get('text_ratio') or 0) * 100)}% thời lượng, vị trí {BAND.get(m.get('text_band'), 'không rõ')}"
              + (f", màu nhấn {m.get('accent')}" if m.get("accent") else ""),
              f"- Màu hình: độ rực {m.get('saturation')}, độ sáng {m.get('brightness')}, {'ấm' if (m.get('warmth') or 0) > 0.04 else 'trung tính/lạnh'}",
              f"- Khung mặt: mặt chiếm ~{int((m.get('face_size') or 0) * 100)}% chiều cao khung" if m.get("face_size") else "- Khung mặt: ít thấy mặt người"]
    if p:
        L += ["", "## Quy tắc dựng (bắt buộc khi dùng phong cách này)",
              f"1. Nhịp cắt: {PACE_TXT[p['pace']]}.",
              f"2. Zoom xen kẽ ở mỗi vết cắt: {'tắt' if p['cut_zoom'] <= 1.0 else '100% ↔ ' + str(int(p['cut_zoom'] * 100)) + '%'}.",
              f"3. Điểm nhấn (chữ nhấn / zoom / chuyển cảnh): tối đa 1 lần mỗi {p['accent_gap']} giây.",
              f"4. Phụ đề: {'bật' if p['sub_enabled'] else 'tắt (phong cách này gần như không có chữ)'}"
              + (f", kiểu `{p['sub_style']}`, chữ {p['sub_color']}, từ khóa {p['sub_accent']}, vị trí {int(p['sub_y'] * 100)}% chiều cao, cỡ x{p['sub_size']}" if p['sub_enabled'] else "") + ".",
              f"5. Chữ nhấn dùng hiệu ứng `{p['text_effect']}`; SFX {'bật' if p['sfx'] else 'tắt'}.",
              f"6. Chuyển cảnh: {('`' + p['transition'] + '`' + (' có SFX' if p['sfx_on_transition'] else '')) if p['transition'] else 'không dùng, chỉ cắt thẳng'}.",
              f"7. Nhạc nền: {'tâm trạng `' + p['music_mood'] + '`, âm lượng ' + str(p['music_volume']) + ', tự hạ khi nói' if p['music'] else 'không dùng'}.",
              f"8. Màu (LUT): `{p['lut']}`. Kiểu chèn ảnh ưu tiên: {', '.join('`' + l + '`' for l in p['layouts'])}.",
              "9. Luôn giữ luật chung Hinton: hook 0–3 giây có con số/xung đột, ảnh phải khớp bối cảnh lời nói, không che mặt quá 3 giây."]
    if (st.get("notes") or "").strip():
        L += ["", "## Ghi chú tay nghề (do Hinton viết)", st["notes"].strip()]
    L += ["", "## Cách dùng với Hinton Edit (MCP)",
          f"- Dựng video mới theo phong cách này: chọn template **{st['name']}** (mã `{tid}`) khi Dựng bản nháp, hoặc bấm Dựng lại trong trình sửa.",
          f"- Qua Claude: gọi `xem_phong_cach(\"{st['id']}\")` để xem số đo + ảnh khung mẫu, rồi `sua_doan` / `ap_dung_ke_hoach` theo các quy tắc trên.",
          "- Khi người dùng góp ý phong cách (vd: \"phụ đề to hơn\", \"cắt gắt hơn\"), cập nhật bằng `cap_nhat_phong_cach`."]
    return "\n".join(L) + "\n"


def _ascii(s: str) -> str:
    import unicodedata
    s = s.replace("đ", "d").replace("Đ", "D")
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
