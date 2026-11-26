"""Hai luồng chính (CLAUDE.md 6.5b):
  analyze() — bấm Dựng: đọc video, nghe chữ, cắt, dò mặt, tạo proxy + giọng sạch, lập BẢN NHÁP (plan.json).
  export()  — bấm Xuất: dựng file cuối bằng Remotion đúng như bản nháp, ở 1 hoặc nhiều tỷ lệ.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from pathlib import Path
from typing import Callable

from .. import catalog as C
from .. import plan as P
from ..config import ROOT, ffmpeg_bin
from . import reframe, render, transcribe
from .probe import probe

StepFn = Callable[[str, str, float], None]

ANALYZE_STEPS = [
    ("doc", "Đọc video"),
    ("nghe", "Nghe chữ"),
    ("cat", "Cắt khoảng lặng & từ đệm"),
    ("mat", "Phân tích khuôn mặt"),
    ("proxy", "Chuẩn bị bản xem nhanh & lọc giọng"),
    ("nao", "Đọc tổng thể, cắt lặp đến khi mượt & lập bản nháp"),
]
EXPORT_STEPS = [("chuan_bi", "Chuẩn bị"), ("dung", "Dựng video")]

RENDERER_DIR = ROOT / "renderer"


def _voice_only(project: Path) -> bool:
    """Dự án tạo từ FILE GHI ÂM (không có hình người nói) -> hình minh họa phủ kín toàn bộ video."""
    try:
        return bool(json.loads((project / "project.json").read_text(encoding="utf-8")).get("voice_only"))
    except Exception:
        return False


def source_file(project: Path) -> Path:
    for p in project.iterdir():
        if p.name.startswith("source."):
            return p
    raise FileNotFoundError("Không thấy video gốc trong dự án.")


def media_url(pid: str, name: str, base: str) -> str:
    return f"{base}/media/{pid}/{name}"


def make_proxy(src: Path, out: Path, is_cancelled) -> None:
    """Bản xem nhanh 540p 30 hình/giây, keyframe dày (nguồn để dựng bản xem trước liền mạch). Không tiếng."""
    vf = "fps=30,scale='if(gt(iw,ih),-2,540)':'if(gt(iw,ih),540,-2)':flags=bicubic,format=yuv420p"
    if out.suffix == ".webm":
        enc = ["-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1", "-b:v", "0", "-crf", "36"]
    else:
        enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-movflags", "+faststart",
               "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]
    # Keyframe siêu dày (5 frames = ~0.16s/I-frame) giúp kéo tua Timeline mượt như Native FilmCraft/Premiere
    render.run_ff(["-i", str(src), "-an", "-vf", vf, *enc, "-g", "5", "-keyint_min", "5", str(out)], is_cancelled=is_cancelled)


def make_voice(src: Path, out: Path, denoise: bool, has_audio: bool, duration: float, is_cancelled) -> None:
    """Giọng đã lọc ồn + chuẩn -14 LUFS, đúng độ dài video gốc."""
    if not has_audio:
        render.run_ff(["-f", "lavfi", "-t", f"{duration:.3f}", "-i", "anullsrc=r=48000:cl=mono",
                       "-c:a", "libopus", "-b:a", "64k", str(out)], is_cancelled=is_cancelled)
        return
    af = ("afftdn=nf=-25," if denoise else "") + "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000"
    render.run_ff(["-i", str(src), "-vn", "-af", af, "-ac", "1", "-c:a", "libopus", "-b:a", "128k", str(out)],
                  is_cancelled=is_cancelled)


def _user_media(project: Path, pid: str, plan: dict) -> None:
    """Ảnh / video người dùng gửi kèm được ƯU TIÊN: thay vào các chỗ minh họa theo thứ tự thời gian;
    còn dư thì chèn thêm vào chỗ đang trống (cách các ảnh khác >= 4 s)."""
    media = []
    imgs = project / "images"
    if imgs.exists():
        for f in sorted(imgs.iterdir(), key=lambda f: f.stat().st_mtime):
            if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp", ".gif") and not f.name.startswith(("stk_", "stv_")):
                media.append({"url": f"/media/{pid}/images/{f.name}"})
    br = project / "broll"
    if br.exists():
        for f in sorted(br.iterdir(), key=lambda f: f.stat().st_mtime):
            if f.is_file() and f.suffix.lower() in (".mp4", ".mov", ".mkv", ".webm", ".avi", ".mts") and not f.name.endswith((".view.webm", ".jpg", ".png")):
                view = br / f"{f.stem}.view.webm"
                v_url = f"/media/{pid}/broll/{view.name}" if view.exists() else f"/media/{pid}/broll/{f.name}"
                media.append({"url": v_url, "video": True, "src_url": f"/media/{pid}/broll/{f.name}"})
    if not media:
        return
    used = {it.get("url") for it in plan.get("images", [])}
    media = [m for m in media if m["url"] not in used]
    slots = sorted([it for it in plan.get("images", []) if it.get("source") == "card"], key=lambda it: it["start"])
    for it, m in zip(slots, media):
        it.update({"source": "user", "url": m["url"], "card": None, "label": False})
        if m.get("video"):
            it.update({"video": True, "src_url": m.get("src_url"), "layout": "broll_full", "anim": "fade"})
    extra = media[len(slots):]
    if not extra:
        return
    starts = [it["start"] for it in plan.get("images", [])]
    words = [w for w in plan.get("words", []) if not w.get("del")]
    screens = plan.get("screen_spans") or []   # không đè lên đoạn quay màn hình
    screens = screens + [(e["start"], e["end"]) for e in plan.get("emphasis_text", [])
                         if str(e.get("effect", "")).startswith("scene_")]   # ... và cảnh đồ hoạ toàn màn hình
    first = (plan.get("images") or [{}])[0]
    total_dur = float(plan.get("source", {}).get("duration") or 30.0)
    if total_dur < 5.0:
        total_dur = 15.0

    unplaced = []
    # 1. Thử xếp vào các mốc có lời thoại phù hợp
    for m in extra:
        spot = None
        if words:
            spot = next((w["s"] for w in words if w["s"] > 2.0 and all(abs(w["s"] - s0) >= 3.0 for s0 in starts)
                         and not any(a - 2.5 <= w["s"] <= b for a, b in screens)), None)
        if spot is not None:
            it = {"id": P.new_id("img"), "start": round(spot, 3), "end": round(min(total_dur, spot + 3.0), 3),
                  "source": "user", "url": m["url"],
                  "layout": "broll_full" if m.get("video") else (first.get("layout") or "pip_card"),
                  "anim": "fade" if m.get("video") else "pop", "x": first.get("x", 0.3), "y": first.get("y", 0.2),
                  "w": first.get("w", 0.38), "label": False, "locked": False, "sfx": None,
                  "motion": {"type": P.MOTIONS[len(starts) % len(P.MOTIONS)], "easing": "cubic"}}
            if m.get("video"):
                it.update({"video": True, "src_url": m.get("src_url")})
            plan["images"].append(it)
            starts.append(spot)
        else:
            unplaced.append(m)

    # 2. Nếu video không có lời thoại (words rỗng) hoặc còn tư liệu chưa xếp hết:
    # Chia đều dòng thời gian để ĐẢM BẢO TẤT CẢ TƯ LIỆU người dùng đã nạp ĐỀU ĐƯỢC DÙNG!
    if unplaced:
        avail_start = 1.5
        avail_end = max(avail_start + 3.0, total_dur - 0.5)
        step_dur = (avail_end - avail_start) / max(1, len(unplaced))
        clip_len = max(2.0, min(3.5, step_dur * 0.9))

        for idx, m in enumerate(unplaced):
            cur_start = round(avail_start + idx * step_dur, 2)
            cur_end = round(min(total_dur, cur_start + clip_len), 2)
            if cur_end <= cur_start:
                cur_end = round(cur_start + 2.0, 2)

            it = {"id": P.new_id("img"), "start": cur_start, "end": cur_end,
                  "source": "user", "url": m["url"],
                  "layout": "broll_full" if m.get("video") else (first.get("layout") or "pip_card"),
                  "anim": "fade" if m.get("video") else "pop", "x": first.get("x", 0.3), "y": first.get("y", 0.2),
                  "w": first.get("w", 0.38), "label": False, "locked": False, "sfx": None,
                  "motion": {"type": P.MOTIONS[len(starts) % len(P.MOTIONS)], "easing": "cubic"}}
            if m.get("video"):
                it.update({"video": True, "src_url": m.get("src_url")})
            plan["images"].append(it)
            starts.append(cur_start)

    plan["images"].sort(key=lambda it: it.get("start", 0))


def _image_context(plan: dict, step) -> None:
    """Bộ não viết truy vấn ảnh theo ngữ cảnh câu (thay từ điển cố định hay ra ảnh chung chung, trùng lặp)."""
    # chỗ do bộ não chọn khi đọc cả bài (plan._brain_visuals) đã có truy vấn theo ngữ cảnh -> không hỏi lại
    cards = sorted([it for it in plan.get("images", []) if it.get("source") == "card" and not it.get("brain")], key=lambda it: it["start"])
    if not cards:
        return
    ws = [w for w in plan.get("words", []) if not w.get("del")]
    span = lambda a, b: " ".join(w["w"] for w in ws if a <= w["s"] < b)
    slots = [{"before": span(it["start"] - 9, it["start"] - 2), "text": span(it["start"] - 2, it["end"] + 1),
              "after": span(it["end"] + 1, it["end"] + 8)} for it in cards]
    step("nao", "Bộ não đọc ngữ cảnh để chọn ảnh minh họa…", 0.44)
    try:
        from gateway.brain import ollama
        res = ollama.image_queries(slots, (plan.get("title") or "") + " — " + span(0, 40))
    except Exception:
        res = None
    if not res:
        return
    import re
    seen_q, seen_t = set(), set()
    for it, r in zip(cards, res):
        if not r:
            continue
        # AI nhỏ (qwen 7b) hay chép ví dụ / trả trùng cho mọi chỗ -> trùng thì bỏ, giữ truy vấn theo luật của chỗ đó
        q = re.sub(r"^[^\w]+|[^\w]+$", "", r.get("query") or "").lower()
        tag = " ".join(re.sub(r"[^\w\s]", "", r.get("tag") or "").split()[:3])
        r["query"] = q if q and q not in seen_q else ""
        r["tag"] = tag if tag and tag not in seen_t else ""
        seen_q.add(q); seen_t.add(tag)
        if r["tag"] and it.get("card"):
            it["card"]["text"] = r["tag"]
        if r.get("bo") and not plan.get("voice_only"):   # giọng đọc: cảnh nào cũng cần hình, chỉ lấy truy vấn
            it["no_stock"] = True            # chỉ giữ thẻ chữ tự vẽ, không lấy ảnh stock dễ sai bối cảnh
        elif r.get("query"):
            it["query_or_prompt"] = r["query"]


def _stock_photos(project: Path, pid: str, plan: dict, step) -> None:
    """Có key Pexels/Pixabay (miễn phí) -> thay thẻ minh họa tự vẽ bằng ảnh thật khớp chủ đề. Không có key/mạng -> giữ thẻ tự vẽ."""
    from ..config import load_settings
    st = load_settings()
    if not (st.get("pexels_key") or st.get("pixabay_key")):
        return
    try:
        from gateway.media import stock
    except Exception:
        return
    cards = sorted([it for it in plan.get("images", []) if it.get("source") == "card" and it.get("query_or_prompt")
                    and not it.get("no_stock")],
                   key=lambda it: it["start"])
    vo = bool(plan.get("voice_only"))      # giọng đọc + hình phủ kín: mọi cảnh đều cần hình, ưu tiên VIDEO bản lớn
    cards = cards if vo else cards[:24]
    max_vid = 80 if vo else 12
    vertical = plan["source"]["height"] > plan["source"]["width"]
    photos: dict[str, list] = {}
    videos: dict[str, list] = {}
    used: dict[str, int] = {}
    nvid = 0
    for n, it in enumerate(cards):
        q = it["query_or_prompt"]
        step("nao", f"Tìm ảnh / video minh họa {n + 1}/{len(cards)}: {q}", 0.45 + 0.2 * n / max(1, len(cards)))
        k = used.get(q, 0)
        used[q] = k + 1                      # cùng chủ đề lặp lại -> lấy kết quả khác, không trùng ảnh
        try:
            # xen kẽ VIDEO ĐỘNG (Pixabay Videos) và ảnh: ~1/2 số thẻ là video, tối đa 12 video / bài
            if (vo or it.get("scene_bg") or n % 2 == 0) and nvid < max_vid:   # nền cảnh Editorial: ưu tiên video
                if q not in videos:
                    videos[q] = stock.search_videos(q, per=12 if vo else 8, big=vo)
                vs = videos[q]
                if len(vs) > k:
                    name = stock.download(vs[k]["url"], project / "images", f"stv_{q.replace(' ', '_')}_{k}")
                    # bản xem nhẹ cho trình sửa (VP9 540p, ≤10 s, không tiếng) -> xem mượt, không giật; bản gốc dùng khi xuất
                    src_f = project / "images" / name
                    view = src_f.with_name(src_f.stem + ".view.webm")
                    import subprocess
                    r = subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-i", str(src_f), "-t", "10", "-an",
                                        "-vf", "fps=30,scale='if(gt(iw,ih),-2,540)':'if(gt(iw,ih),540,-2)'",
                                        "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1",
                                        "-b:v", "0", "-crf", "36", "-g", "30", str(view)], capture_output=True)
                    url = f"/media/{pid}/images/{view.name}" if r.returncode == 0 and view.exists() else f"/media/{pid}/images/{name}"
                    it.update({"source": "stock", "url": url, "src_url": f"/media/{pid}/images/{name}", "video": True, "label": False})
                    nvid += 1
                    continue
            if q not in photos:
                photos[q] = stock.search_stock(q, "portrait" if vertical else "landscape", per=10).get("results", [])
            res = photos[q]
            if len(res) > k:
                name = stock.download(res[k]["full"], project / "images", f"stk_{q.replace(' ', '_')}_{k}")
                it.update({"source": "stock", "url": f"/media/{pid}/images/{name}", "label": False,
                           **({"layout": "ken_burns"} if vo else {})})   # ảnh tĩnh phủ kín -> trượt/zoom chậm cho có chuyển động
        except Exception:
            continue


def analyze(project: Path, pid: str, options: dict, step: StepFn, is_cancelled: Callable[[], bool], base_url: str) -> dict:
    from .. import preview as PV
    PV.BUSY.add(pid)
    try:
        return _analyze(project, pid, options, step, is_cancelled, base_url)
    finally:
        PV.BUSY.discard(pid)


def _analyze(project: Path, pid: str, options: dict, step: StepFn, is_cancelled: Callable[[], bool], base_url: str) -> dict:
    src = source_file(project)
    work = project / "work"
    work.mkdir(exist_ok=True)

    step("doc", "Đang đọc thông tin video…", 0.0)
    info = probe(str(src))
    (project / "info.json").write_text(json.dumps(info.to_dict(), ensure_ascii=False), encoding="utf-8")
    step("doc", f"{info.width}x{info.height} · {info.aspect_label()} · {info.duration:.1f}s", 1.0)

    words, vad = [], []
    if info.has_audio:
        wav = work / "audio16k.wav"
        if not wav.exists():
            step("nghe", "Đang tách âm thanh…", 0.02)
            transcribe.extract_audio(src, wav)
        tr = transcribe.transcribe(wav, project / "transcript.json", info.duration, options,
                                   progress=lambda f, m: step("nghe", m, 0.05 + 0.95 * f))
        words = tr["words"]
        vad = transcribe.speech_regions(wav)
        step("nghe", f"Nghe được {len(words)} chữ ({tr.get('model', '')})", 1.0)
    else:
        step("nghe", "Video không có âm thanh.", 1.0)
    if is_cancelled():
        raise render.Cancelled()

    step("cat", "Đang tính đoạn cắt…", 0.5)
    step("cat", "Xong", 1.0)

    step("mat", "Đang tìm khuôn mặt người nói…", 0.1)
    faces = reframe.detect_faces(src, info.width, info.height, project / "faces.json")
    face_track = [{"t": round(f.t, 2), "x": round(f.cx, 3), "y": round(f.cy, 3)} for f in faces]
    step("mat", f"Tìm thấy mặt ở {len(faces)} khung", 1.0)
    if is_cancelled():
        raise render.Cancelled()

    from .. import preview as PV
    proxy = project / ("proxy.webm" if PV.CODEC == "vp9" else "proxy.mp4")
    voice = project / "voice.webm"
    for old in (project / "proxy.webm", project / "proxy.mp4"):
        if old != proxy and old.exists():
            old.unlink()  # bỏ proxy cũ (bản trước: 720p 60 hình/giây, nặng)
    if not proxy.exists():
        step("proxy", "Đang tạo bản xem nhanh…", 0.1)
        make_proxy(src, proxy, is_cancelled)
    step("proxy", "Đang lọc ồn, chuẩn âm lượng giọng…", 0.6)
    make_voice(src, voice, options.get("denoise", True), info.has_audio, info.duration, is_cancelled)
    step("proxy", "Xong", 1.0)

    step("nao", "Bộ não đang lập bản nháp…", 0.2)
    outputs = options.get("outputs") or [{"aspect": "goc", "fill": "crop"}]
    ai_note = str(options.get("ai_note") or "").strip()
    plan = P.build_auto_plan(
        info=info.to_dict(), words=words, vad=vad, faces_by_keep=face_track,
        template=options.get("template", "dao_tao_nang_dong"), preset=options.get("preset"),
        source_url=f"/media/{pid}/{src.name}", proxy_url=f"/media/{pid}/{proxy.name}", voice_url=f"/media/{pid}/voice.webm",
        outputs=outputs,
        condense=options.get("condense"), auto_images=options.get("auto_images", True),
        media={"proxy": proxy, "wav": work / "audio16k.wav"},
        voice_only=_voice_only(project),
        ai_note=ai_note,
        step=step,
    )
    if plan.get("condense_report"):
        step("nao", f"Rút gọn: bỏ {len(plan['condense_report'])} câu thừa/nói lại · còn {P.cut_duration(plan):.0f}s", 0.4)
    _user_media(project, pid, plan)
    _image_context(plan, step)
    _stock_photos(project, pid, plan, step)
    # Thắng 29/10: thẻ tự vẽ (biểu tượng + 1 chữ) XẤU -> không chèn nữa. Chỗ không tìm được ảnh/video thật thì bỏ;
    # hình minh họa do cảnh đồ hoạ lo. Chế độ giọng đọc giữ thẻ (không có người nói, bỏ thì màn hình đen).
    if not plan.get("voice_only"):
        plan["images"] = [it for it in plan.get("images", []) if it.get("source") != "card"]
    brain_note = "Luật cố định (0đ)"
    try:
        from gateway.brain import ollama
        improved = ollama.improve_plan(plan, ai_note=ai_note) if options.get("mode") != "agent" else None
        if improved:
            plan, brain_note = improved, f"{improved.get('brain_model', '')}"
    except Exception:
        pass
    if ai_note:
        try:
            from .. import aiedit
            res = aiedit.edit(plan, ai_note)
            for ch in (res or {}).get("changes", []):
                try:
                    plan = P.apply_patch(plan, ch.get("ops") or [])
                except Exception:
                    pass
            plan = P.validate(plan)
        except Exception:
            pass
    plan["mode"] = options.get("mode", "auto")
    plan["updated"] = time.time()
    versions = project / "versions"
    versions.mkdir(exist_ok=True)
    prev = None
    try:
        prev = P.load_plan(project)
    except Exception:
        prev = None
    if prev:  # dựng lại: giữ bản cũ thành 1 phiên bản để quay về được
        plan["rev"] = int(prev.get("rev", 0)) + 1  # trình sửa đang mở không ghi đè được bản mới
        n = len(list(versions.glob("*.json"))) + 1
        (versions / f"{n:03d}.json").write_text(json.dumps({"name": f"Trước khi dựng lại ({time.strftime('%H:%M %d/%m')})",
                                                            "time": time.time(), "plan": prev}, ensure_ascii=False), encoding="utf-8")
    P.save_plan(project, plan)
    step("nao", "Đang tạo bản xem trước liền mạch…", 0.7)
    try:
        PV._build(project, PV.signature(P.keeps_of(plan)), P.keeps_of(plan))
    except Exception:
        pass  # trình sửa sẽ tự dựng lại
    n = len(list(versions.glob("*.json"))) + 1
    tpl = options.get("template", "")
    (versions / f"{n:03d}.json").write_text(json.dumps({"name": f"Nháp {n} (tự động · {tpl})", "time": time.time(), "plan": plan},
                                                  ensure_ascii=False), encoding="utf-8")
    step("nao", f"Bản nháp sẵn sàng · bộ não: {brain_note} · còn {P.cut_duration(plan):.1f}s", 1.0)
    return {"plan_ready": True}


# ------------------------------------------------------------------ XUẤT
# Windows Smart App Control chặn remotion.exe (bộ trích khung của OffthreadVideo, file chưa ký) -> KHÔNG dùng
# OffthreadVideo khi xuất. FFmpeg (đã ký, không bị chặn) tạo bản trung gian H.264 mà trình duyệt dựng hình đọc được
# (video iPhone là HEVC 10-bit HDR — trình duyệt không đọc được), rồi Remotion dựng bằng <Video> từ bản đó.
_NVENC: list[bool] = []


def _has_nvenc() -> bool:
    if not _NVENC:
        r = subprocess.run([ffmpeg_bin(), "-hide_banner", "-v", "error", "-f", "lavfi", "-i", "color=s=256x256:d=0.2",
                            "-c:v", "h264_nvenc", "-f", "null", "-"], capture_output=True)
        _NVENC.append(r.returncode == 0)
    return _NVENC[0]


def _is_hdr(src: Path) -> bool:
    from ..config import ffprobe_bin
    try:
        r = subprocess.run([ffprobe_bin(), "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=color_transfer",
                            "-of", "csv=p=0", str(src)], capture_output=True, text=True, timeout=30)
        return r.stdout.strip() in ("arib-std-b67", "smpte2084")
    except Exception:
        return False


def _h264_copy(src: Path, out: Path, long_side: int, fps: int, is_cancelled) -> Path:
    """Bản H.264 (bt709, 8-bit, keyframe mỗi 0,5 s để tua chính xác) của src, cạnh dài long_side. Có rồi thì dùng lại."""
    if out.exists() and out.stat().st_size > 0 and out.stat().st_mtime >= src.stat().st_mtime:
        return out
    L = long_side // 2 * 2
    vf = [f"fps={fps}", f"scale='if(gt(iw,ih),{L},-2)':'if(gt(iw,ih),-2,{L})':flags=lanczos"]
    if _is_hdr(src):  # HDR (HLG/PQ của điện thoại) -> màu thường bt709, không thì bản xuất nhạt màu
        vf += ["zscale=t=linear:npl=100", "format=gbrpf32le", "zscale=p=bt709", "tonemap=tonemap=hable:desat=0",
               "zscale=t=bt709:m=bt709:r=tv"]
    vf.append("format=yuv420p")
    enc = (["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", "22", "-b:v", "0"] if _has_nvenc()
           else ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20"])
    tmp = out.with_name(out.stem + ".tmp.mp4")
    render.run_ff(["-hwaccel", "auto", "-i", str(src), "-an", "-vf", ",".join(vf), *enc, "-g", str(max(1, fps // 2)), "-bf", "0",
                   "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart",
                   str(tmp)], is_cancelled=is_cancelled)
    tmp.replace(out)
    if out.name.startswith("master_"):   # bản trung gian video gốc (4K rất nặng): chỉ giữ bản mới nhất
        for old in out.parent.glob("master_*p*.mp4"):
            if old != out:
                old.unlink(missing_ok=True)
    return out


def _master_long_side(vi, spec) -> int:
    """Cạnh dài bản trung gian đủ nét cho khung xuất (chừa 20% cho zoom xen kẽ / zoom nhấn / bám mặt), không vượt bản gốc."""
    sw, sh = vi.width, vi.height   # info.json đã là kích thước HIỂN THỊ (đã tính cờ xoay) — không đảo thêm
    if spec.fill == "crop":
        k = spec.width * 1.2 / min(sw, sh * spec.width / spec.height)
    else:
        k = min(spec.width / sw, spec.height / sh) * 1.05
    return int(min(max(sw, sh), max(sw, sh) * k + 15) // 16 * 16)


def node_bin() -> str | None:
    f = ROOT / "config" / "node_path.txt"
    if f.exists():
        p = f.read_text(encoding="utf-8-sig").strip()
        if p and Path(p).exists():
            return p
    return shutil.which("node")


def browser_bin() -> str | None:
    """Remotion cần chrome-headless-shell (bộ cài tải sẵn bằng ensureBrowser). Chỉ ghi đè khi có biến HINTON_BROWSER."""
    env = os.environ.get("HINTON_BROWSER")
    if env and Path(env).exists():
        return env
    return None


def export(project: Path, pid: str, outputs: list[dict], options: dict, step: StepFn,
           is_cancelled: Callable[[], bool], base_url: str) -> list[dict]:
    plan = P.load_plan(project)
    if not plan:
        raise RuntimeError("Chưa có bản nháp. Hãy bấm Dựng trước.")
    info = json.loads((project / "info.json").read_text(encoding="utf-8"))
    from .probe import VideoInfo
    vi = VideoInfo(info["width"], info["height"], info["rotation"], info["duration"], info["fps"], info["has_audio"])
    node = node_bin()
    if not node:
        raise RuntimeError("Chưa có Node.js để dựng video. Chạy lại bộ cài.")
    bundle = RENDERER_DIR / "bundle"
    if not (bundle / "index.html").exists():
        raise RuntimeError("Thiếu bộ dựng hình (renderer/bundle). Chạy lại bộ cài.")
    out_dir = project / "output"
    out_dir.mkdir(exist_ok=True)
    step("chuan_bi", "Đang chuẩn bị…", 0.5)
    default_fps = 30 if vi.fps < 40 else 60
    base_fps = int(options.get("fps") or default_fps)
    default_res = int(options.get("res") or 1080)
    results = []
    step("chuan_bi", "Xong", 1.0)
    for oi, o in enumerate(outputs):
        item_fps = int(o.get("fps") or base_fps)
        item_res = int(o.get("res") or default_res)
        spec = render.resolve_output(vi, o.get("aspect", "goc"), o.get("fill", "crop"),
                                     options.get("output_long_side", 1920), o.get("width"), o.get("height"),
                                     res=item_res, fps=item_fps)
        out = out_dir / f"hinton_{spec.label}.mp4"
        label = "Gốc" if spec.aspect == "goc" else spec.aspect
        L = _master_long_side(vi, spec)
        step("dung", f"[{label} {spec.width}x{spec.height} {item_fps}fps] Chuẩn bị video gốc {L}p…", oi / len(outputs))
        master = _h264_copy(source_file(project), project / "work" / f"master_{L}p{item_fps}.mp4", L, item_fps, is_cancelled)
        rplan = json.loads(json.dumps(plan))
        bdir = project / "work" / "broll"
        bdir.mkdir(parents=True, exist_ok=True)
        for it in rplan.get("images", []):  # video minh họa cũng chuyển sang H.264 (≤1080p) cho trình duyệt dựng hình
            if it.get("video") and (it.get("src_url") or it.get("url")):
                f = project / (it.get("src_url") or it["url"]).split(f"/media/{pid}/", 1)[-1]
                if f.exists():
                    rc = _h264_copy(f, bdir / f"{f.name.split('.')[0]}_{item_fps}.mp4", 1080, item_fps, is_cancelled)
                    it["render_url"] = f"/media/{pid}/work/broll/{rc.name}"
        props = {"plan": rplan, "width": spec.width, "height": spec.height, "fill": spec.fill, "fps": item_fps,
                 "base": base_url, "useSource": True, "editor": False, "renderSrc": f"/media/{pid}/work/{master.name}",
                 "sfxLib": C.sfx_library(), "sfxDur": C.sfx_durations()}  # thiếu cái này -> bản xuất mất hết SFX
        job = project / "work" / f"render_{oi}.json"
        job.parent.mkdir(exist_ok=True)
        job.write_text(json.dumps({"serveUrl": str(bundle), "props": props, "out": str(out),
                                   "browser": browser_bin(), "concurrency": options.get("concurrency")},
                                  ensure_ascii=False), encoding="utf-8")
        proc = subprocess.Popen([node, str(RENDERER_DIR / "render.mjs"), str(job)], cwd=str(RENDERER_DIR),
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
        tail: list[str] = []
        for line in proc.stdout:
            if is_cancelled():
                proc.kill()
                raise render.Cancelled()
            line = line.strip()
            if line.startswith("PROGRESS "):
                frac = float(line.split()[1])
                step("dung", f"[{label} {spec.width}x{spec.height} {item_fps}fps] Đang dựng {frac * 100:.0f}%", (oi + frac) / len(outputs))
            elif line:
                tail = (tail + [line])[-15:]
        proc.wait()
        if proc.returncode != 0 or not out.exists():
            raise RuntimeError("Dựng video lỗi: " + " | ".join(tail[-6:]))
        results.append({"file": out.name, "aspect": spec.aspect, "fill": spec.fill, "width": spec.width,
                        "height": spec.height, "fps": item_fps, "size_mb": round(out.stat().st_size / 1e6, 1),
                        "duration": P.cut_duration(plan)})
        step("dung", f"Xong {out.name}", (oi + 1) / len(outputs))
    return results
