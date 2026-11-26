"""Bản xem trước liền mạch cho trình sửa: hình + giọng ĐÃ CẮT trong 1 file nhẹ (540p, 30 hình/giây).

Trình phát chỉ cần phát 1 file liên tục -> không còn tua giữa các đoạn -> hết lặp tiếng, phụ đề khớp lời.
Tự dựng lại (chạy nền) mỗi khi đoạn cắt thay đổi; chỉ giữ vài bản gần nhất.
"""
from __future__ import annotations

import hashlib
import json
import os
import threading
from pathlib import Path

from . import plan as P
from .config import PROJECTS_DIR, ffmpeg_bin

_state: dict[str, dict] = {}       # pid -> {"want": sig, "building": sig|None}
_lock = threading.Lock()
_build_locks: dict[str, threading.Lock] = {}
BUSY: set[str] = set()  # dự án đang Dựng bản nháp (proxy đang được tạo lại) -> chưa dựng bản xem
CODEC = os.environ.get("HINTON_PROXY_CODEC", "vp9")  # VP9/WebM: cửa sổ app phát chắc chắn (H.264 có máy không giải mã được -> màn đen)


def signature(keeps: list[list[float]]) -> str:
    raw = ";".join(f"{s:.2f}-{e:.2f}" for s, e in keeps)
    return hashlib.sha1(raw.encode()).hexdigest()[:12]


def _ext() -> str:
    return "webm" if CODEC == "vp9" else "mp4"


def file_for(project: Path, sig: str) -> Path:
    return project / "previews" / f"preview_{sig}_v2.{_ext()}"  # v2: bỏ qua bản lỗi cũ


def info(pid: str, plan: dict) -> dict:
    keeps = P.keeps_of(plan)
    sig = signature(keeps)
    f = file_for(PROJECTS_DIR / pid, sig)
    ready = f.exists()
    st = _state.get(pid, {})
    return {"sig": sig, "keeps": keeps, "ready": ready, "url": f"/media/{pid}/previews/{f.name}" if ready else None,
            "building": bool(st.get("building")), "error": st.get("error")}


def request(pid: str, plan: dict) -> dict:
    """Gọi sau mỗi lần lưu bản nháp: nếu chưa có bản xem cho đoạn cắt hiện tại thì dựng nền."""
    i = info(pid, plan)
    if i["ready"] or pid in BUSY:
        i["building"] = not i["ready"]
        return i
    with _lock:
        st = _state.setdefault(pid, {})
        st["want"] = (i["sig"], i["keeps"])
        if not st.get("building"):
            st["building"] = i["sig"]
            threading.Thread(target=_worker, args=(pid,), daemon=True).start()
    i["building"] = True
    return i


def _worker(pid: str) -> None:
    while True:
        with _lock:
            st = _state[pid]
            want = st.get("want")
            st["want"] = None
            if not want:
                st["building"] = None
                return
            st["building"] = want[0]
        sig, keeps = want
        try:
            _build(PROJECTS_DIR / pid, sig, keeps)
            st["error"] = None
        except Exception as e:  # noqa: BLE001
            st["error"] = str(e)[-300:]


def _build(project: Path, sig: str, keeps: list[list[float]]) -> None:
    out = file_for(project, sig)
    with _lock:
        lk = _build_locks.setdefault(str(out), threading.Lock())
    with lk:  # 1 bản xem chỉ 1 tiến trình dựng — tránh 2 tiến trình ghi chồng làm hỏng file
        if out.exists() or not keeps:
            return
        _encode(project, out, sig, keeps)


def _encode(project: Path, out: Path, sig: str, keeps: list[list[float]]) -> None:
    out.parent.mkdir(exist_ok=True)
    proxy = next((project / n for n in ("proxy.mp4", "proxy.webm") if (project / n).exists()), None)
    voice = next((project / n for n in ("voice.webm", "voice.m4a") if (project / n).exists()), None)
    if not proxy or not voice:
        raise RuntimeError("Thiếu bản xem nhanh/giọng — hãy Dựng lại bản nháp.")
    parts, labels = [], []
    for i, (s, e) in enumerate(keeps):
        d = e - s
        f = min(0.035, d / 4)      # nối âm mềm 35 ms ở mọi vết cắt (Thắng 30/10: hết tiếng "tách", đỡ giật)
        # đoạn liền nhau (do ✂ tách) thì không làm mờ tiếng ở chỗ nối
        fin = f if i == 0 or keeps[i - 1][1] < s - 0.001 else 0.0005
        fout = f if i == len(keeps) - 1 or keeps[i + 1][0] > e + 0.001 else 0.0005
        parts.append(f"[0:v]trim=start={s:.3f}:end={e:.3f},setpts=PTS-STARTPTS,fps=30,"
                     f"scale='if(gt(iw,ih),-2,540)':'if(gt(iw,ih),540,-2)',setsar=1[v{i}]")
        parts.append(f"[1:a]atrim=start={s:.3f}:end={e:.3f},asetpts=PTS-STARTPTS,"
                     f"afade=t=in:d={fin:.4f},afade=t=out:st={d - fout:.4f}:d={fout:.4f}[a{i}]")
        labels.append(f"[v{i}][a{i}]")
    graph = ";".join(parts) + ";" + "".join(labels) + f"concat=n={len(keeps)}:v=1:a=1[v][a]"
    gfile = out.with_suffix(".filter.txt")
    if len(graph) < 24000:
        fargs = ["-filter_complex", graph]  # chạy được mọi bản FFmpeg (bản 8+ đã bỏ -filter_complex_script)
    else:
        gfile.write_text(graph, encoding="utf-8")
        fargs = ["-/filter_complex", str(gfile)]  # FFmpeg 7+: đọc đồ thị lọc từ file
    tmp = out.with_name(f"{out.stem}.tmp{threading.get_ident()}{out.suffix}")
    if CODEC == "vp9":
        venc = ["-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1", "-b:v", "0", "-crf", "34",
                "-g", "15", "-c:a", "libopus", "-b:a", "96k"]
    else:
        venc = ["-c:v", "libx264", "-preset", "ultrafast", "-tune", "fastdecode", "-crf", "28", "-g", "15", "-pix_fmt", "yuv420p",
                "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart"]
    import subprocess
    r = subprocess.run([ffmpeg_bin(), "-hide_banner", "-v", "error", "-y", "-i", str(proxy), "-i", str(voice),
                        *fargs, "-map", "[v]", "-map", "[a]", *venc, str(tmp)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    gfile.unlink(missing_ok=True)
    if r.returncode != 0:
        tmp.unlink(missing_ok=True)
        raise RuntimeError("Tạo bản xem lỗi: " + r.stderr.strip()[-300:])
    tmp.replace(out)
    # chỉ giữ 4 bản mới nhất
    olds = sorted(out.parent.glob("preview_*"), key=lambda f: f.stat().st_mtime, reverse=True)
    for f in olds[4:]:
        f.unlink(missing_ok=True)
    (out.parent / "latest.json").write_text(json.dumps({"sig": sig}), encoding="utf-8")
