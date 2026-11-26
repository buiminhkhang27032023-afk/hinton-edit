"""Học phong cách dựng từ video mẫu — đo bằng máy, 0đ, chạy offline.

Đo được:
- Nhịp hình: số lần đổi cảnh mạnh (cắt cảnh / B-roll) và đổi nhẹ (jump cut / zoom) mỗi phút.
- Nhịp nói: tỷ lệ có tiếng nói, độ dài khoảng nghỉ giữa các câu (cắt lặng gắt hay thoáng).
- Nhạc nền: có/không, to hay nhỏ so với giọng.
- Chữ trên màn hình: tỷ lệ khung có chữ, vị trí (trên/giữa/dưới), cỡ chữ, màu nhấn.
- Màu hình: độ rực, độ sáng, ấm/lạnh -> chọn bộ màu.
- Khung mặt: mặt to (cận) hay nhỏ (trung/toàn).
- Ảnh tổng hợp 12 khung (contact sheet) để AI agent xem và viết tay nghề.
"""
from __future__ import annotations

import json
import re
import subprocess
import wave
from pathlib import Path

import numpy as np

from .config import ffmpeg_bin


def _ff(args: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run([ffmpeg_bin(), "-hide_banner", "-nostdin", *args], capture_output=True, text=True,
                          encoding="utf-8", errors="replace")


def _duration(video: Path) -> tuple[float, int, int]:
    from .pipeline.probe import probe
    info = probe(str(video))
    return info.duration, info.width, info.height


# ---------------------------------------------------------------- nhịp hình
def scene_changes(video: Path) -> list[tuple[float, float]]:
    """(thời điểm, điểm thay đổi 0..1) cho mọi khung đổi > 0,08."""
    r = _ff(["-i", str(video), "-an", "-vf", "fps=10,scale=160:-2,select='gt(scene,0.08)',metadata=print:file=-",
             "-f", "null", "-"])
    out, t = [], None
    for line in (r.stdout or "").splitlines():
        m = re.search(r"pts_time:([\d.]+)", line)
        if m:
            t = float(m.group(1))
        m = re.search(r"lavfi\.scene_score=([\d.]+)", line)
        if m and t is not None:
            out.append((t, float(m.group(1))))
    return out


# ---------------------------------------------------------------- âm thanh
def _wav(video: Path, wav: Path) -> bool:
    r = _ff(["-y", "-v", "error", "-i", str(video), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(wav)])
    return r.returncode == 0 and wav.exists() and wav.stat().st_size > 1000


def _load(wav: Path) -> np.ndarray:
    with wave.open(str(wav), "rb") as w:
        a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    return a


def audio_metrics(video: Path, work: Path) -> dict:
    wav = work / "ref16k.wav"
    if not _wav(video, wav):
        return {"has_audio": False}
    from .pipeline.transcribe import speech_regions
    a = _load(wav)
    dur = len(a) / 16000
    regs = speech_regions(wav) or []
    speech = sum(e - s for s, e in regs)
    gaps = [regs[i + 1][0] - regs[i][1] for i in range(len(regs) - 1)]
    gaps = [g for g in gaps if g > 0.02]

    def rms(seg: np.ndarray) -> float:
        return float(np.sqrt(np.mean(seg ** 2))) if len(seg) else 0.0

    mask = np.zeros(len(a), bool)
    for s, e in regs:
        mask[int(s * 16000):int(e * 16000)] = True
    sp, bg = a[mask], a[~mask]
    db = lambda x: 20 * np.log10(max(x, 1e-6))  # noqa: E731
    sp_db, bg_db = db(rms(sp)), db(rms(bg))
    # nhạc nền: phần không nói vẫn có năng lượng đều (không phải im lặng)
    has_music = bool(len(bg) > 16000 * 0.5 and bg_db > -42 and (bg_db - sp_db) > -26)
    return {
        "has_audio": True,
        "speech_ratio": round(speech / dur, 3) if dur else 0,
        "pause_median": round(float(np.median(gaps)), 3) if gaps else 0.0,
        "pause_p90": round(float(np.percentile(gaps, 90)), 3) if gaps else 0.0,
        "pauses_per_min": round(len(gaps) / dur * 60, 1) if dur else 0,
        "speech_db": round(sp_db, 1), "background_db": round(bg_db, 1),
        "music": has_music, "music_rel_db": round(bg_db - sp_db, 1),
    }


# ---------------------------------------------------------------- hình: chữ, màu, mặt
def _frames(video: Path, work: Path, dur: float, n: int = 40) -> list[Path]:
    fdir = work / "frames"
    fdir.mkdir(exist_ok=True)
    for f in fdir.glob("*.jpg"):
        f.unlink()
    step = max(dur / n, 0.25)
    _ff(["-y", "-v", "error", "-i", str(video), "-vf", f"fps=1/{step:.3f},scale=360:-2", "-q:v", "4",
         str(fdir / "f%03d.jpg")])
    return sorted(fdir.glob("*.jpg"))


def _text_boxes(img) -> list[tuple[int, int, int, int]]:
    """Tìm chữ in trên video: chữ sáng (trắng hoặc màu rực) có viền/bóng tối bao quanh, xếp thành dòng ngang."""
    import cv2
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    S, V = hsv[..., 1], hsv[..., 2]
    bright = (((V > 215) & (S < 60)) | ((V > 190) & (S > 140))).astype(np.uint8)
    dark = cv2.dilate((V < 70).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1)
    edge = (bright & dark) * 255  # nét sáng sát viền tối = nét chữ
    H, W = V.shape
    line = cv2.morphologyEx(edge, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (max(9, W // 30), max(3, H // 120))))
    cnts, _ = cv2.findContours(line, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    for c in cnts:
        x, y, w, h = cv2.boundingRect(c)
        if w < W * 0.12 or h < H * 0.015 or h > H * 0.14 or w / max(h, 1) < 1.8:
            continue
        dens = cv2.countNonZero(edge[y:y + h, x:x + w]) / float(w * h)
        if dens > 0.06:
            out.append((x, y, w, h))
    return out


def visual_metrics(video: Path, work: Path, dur: float) -> dict:
    import cv2
    frames = _frames(video, work, dur)
    if not frames:
        return {}
    casc = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    with_text, ys, hs, sats, vals, warm, faces, accents = 0, [], [], [], [], [], [], []
    for f in frames:
        img = cv2.imread(str(f))
        if img is None:
            continue
        H, W = img.shape[:2]
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
        sats.append(float(hsv[..., 1].mean()) / 255)
        vals.append(float(hsv[..., 2].mean()) / 255)
        b, g, r = [float(img[..., i].mean()) for i in range(3)]
        warm.append((r - b) / 255)
        boxes = _text_boxes(img)
        if boxes:
            with_text += 1
            for x, y, w, h in boxes:
                ys.append((y + h / 2) / H)
                hs.append(h / H)
                roi = hsv[y:y + h, x:x + w]
                # điểm ảnh chữ sáng + rực -> màu nhấn
                m = (roi[..., 2] > 170) & (roi[..., 1] > 120)
                if m.sum() > 30:
                    accents.append(roi[..., 0][m])
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        fs = casc.detectMultiScale(gray, 1.15, 5, minSize=(int(W * 0.08), int(W * 0.08)))
        if len(fs):
            faces.append(max(h for (_, _, _, h) in fs) / H)

    n = len(frames)
    accent = None
    if accents:
        hue = np.concatenate(accents)
        hist = np.bincount((hue // 6).astype(int), minlength=31)
        h0 = int(hist.argmax()) * 6 + 3
        accent = _hue_hex(h0)
    band = None
    if ys:
        y_med = float(np.median(ys))
        band = "tren" if y_med < 0.38 else ("giua" if y_med < 0.62 else "duoi")
    return {
        "frames": n, "text_ratio": round(with_text / n, 2),
        "text_y": round(float(np.median(ys)), 2) if ys else None, "text_band": band,
        "text_size": round(float(np.median(hs)), 3) if hs else None, "accent": accent,
        "saturation": round(float(np.mean(sats)), 2), "brightness": round(float(np.mean(vals)), 2),
        "warmth": round(float(np.mean(warm)), 3),
        "face_ratio": round(len(faces) / n, 2), "face_size": round(float(np.median(faces)), 2) if faces else None,
    }


def _hue_hex(h: int) -> str:
    import colorsys
    r, g, b = colorsys.hsv_to_rgb(h / 180.0, 0.9, 1.0)
    return "#{:02X}{:02X}{:02X}".format(int(r * 255), int(g * 255), int(b * 255))


def contact_sheet(work: Path, out: Path) -> bool:
    import cv2
    fr = sorted((work / "frames").glob("*.jpg"))
    if not fr:
        return False
    pick = [fr[int(i * (len(fr) - 1) / 11)] for i in range(12)] if len(fr) >= 12 else fr
    imgs = [cv2.imread(str(p)) for p in pick]
    imgs = [i for i in imgs if i is not None]
    h0, w0 = imgs[0].shape[:2]
    cols = 6 if h0 > w0 else 4
    th = 320 if h0 > w0 else 200
    tw = int(w0 * th / h0)
    imgs = [cv2.resize(i, (tw, th)) for i in imgs]
    while len(imgs) % cols:
        imgs.append(np.zeros_like(imgs[0]))
    rows = [np.hstack(imgs[i:i + cols]) for i in range(0, len(imgs), cols)]
    cv2.imwrite(str(out), np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 82])
    return True


# ---------------------------------------------------------------- tổng hợp
def analyze(video: Path, work: Path) -> dict:
    work.mkdir(parents=True, exist_ok=True)
    dur, W, H = _duration(video)
    sc = scene_changes(video)
    # gộp các khung liên tiếp (1 lần đổi cảnh có thể kéo 2-3 khung)
    hard, soft, last = [], [], -9.0
    for t, s in sc:
        if t - last < 0.35:
            continue
        last = t
        (hard if s >= 0.32 else soft).append(t)
    shots = sorted(hard + soft)
    gaps = np.diff([0.0, *shots, dur]) if dur else np.array([])
    m = {
        "duration": round(dur, 2), "width": W, "height": H,
        "aspect": "doc" if H > W else ("vuong" if abs(H - W) < 10 else "ngang"),
        "hard_cuts_per_min": round(len(hard) / dur * 60, 1) if dur else 0,
        "jump_cuts_per_min": round(len(soft) / dur * 60, 1) if dur else 0,
        "avg_shot": round(float(np.mean(gaps)), 2) if len(gaps) else dur,
    }
    m["changes_per_min"] = round(m["hard_cuts_per_min"] + m["jump_cuts_per_min"], 1)
    m.update(audio_metrics(video, work))
    m.update(visual_metrics(video, work, dur))
    contact_sheet(work, work.parent / "sheet.jpg")
    (work.parent / "metrics.json").write_text(json.dumps(m, ensure_ascii=False, indent=1), encoding="utf-8")
    return m
