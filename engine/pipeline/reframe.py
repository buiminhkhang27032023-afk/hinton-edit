"""Phân tích khuôn mặt & tính khung cắt cho từng tỷ lệ xuất.

M1 dùng bộ dò mặt có sẵn trong OpenCV (chạy offline, không cần tải mô hình).
Khung cắt được tính cho TỪNG ĐOẠN GIỮ LẠI (ổn định trong đoạn, chỉ đổi ở vết cắt)
nên hình không bị rung. Keyframe chuyển động mượt trong đoạn: để Remotion làm ở M3/M5.
"""
from __future__ import annotations

import json
import statistics
import subprocess
from dataclasses import dataclass
from pathlib import Path

from ..config import ffmpeg_bin

ANALYSIS_FPS = 2.0
ANALYSIS_WIDTH = 480


@dataclass
class FacePoint:
    t: float
    cx: float  # 0..1 theo chiều ngang khung gốc
    cy: float  # 0..1 theo chiều dọc
    size: float  # chiều cao mặt / chiều cao khung


def detect_faces(video: Path, width: int, height: int, cache: Path) -> list[FacePoint]:
    if cache.exists():
        return [FacePoint(**d) for d in json.loads(cache.read_text(encoding="utf-8"))]
    import cv2
    import numpy as np

    aw = ANALYSIS_WIDTH if width >= height else int(ANALYSIS_WIDTH * width / height) // 2 * 2
    ah = int(round(aw * height / width / 2)) * 2
    cmd = [ffmpeg_bin(), "-v", "error", "-i", str(video), "-an",
           "-vf", f"fps={ANALYSIS_FPS},scale={aw}:{ah}", "-f", "rawvideo", "-pix_fmt", "gray", "-"]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    frame_bytes = aw * ah
    points: list[FacePoint] = []
    i = 0
    while True:
        buf = proc.stdout.read(frame_bytes)
        if len(buf) < frame_bytes:
            break
        img = np.frombuffer(buf, dtype=np.uint8).reshape(ah, aw)
        img = cv2.equalizeHist(img)
        faces = cascade.detectMultiScale(img, scaleFactor=1.1, minNeighbors=6,
                                         minSize=(max(24, ah // 12), max(24, ah // 12)))
        if len(faces):
            x, y, w, h = max(faces, key=lambda f: f[2] * f[3])  # lấy mặt to nhất = người nói
            points.append(FacePoint(i / ANALYSIS_FPS, (x + w / 2) / aw, (y + h / 2) / ah, h / ah))
        i += 1
    proc.wait()
    cache.write_text(json.dumps([p.__dict__ for p in points]), encoding="utf-8")
    return points


@dataclass
class Crop:
    x: int
    y: int
    w: int
    h: int


def even(v: float) -> int:
    return max(2, int(round(v / 2)) * 2)


def crop_for_segment(src_w: int, src_h: int, target_ar: float, faces: list[FacePoint],
                     seg: tuple[float, float], global_center: tuple[float, float]) -> Crop:
    """Khung cắt cố định cho 1 đoạn, đặt mặt vào vị trí đẹp (giữa ngang, ~38% chiều dọc)."""
    src_ar = src_w / src_h
    in_seg = [f for f in faces if seg[0] - 0.25 <= f.t <= seg[1] + 0.25]
    if in_seg:
        cx = statistics.median(f.cx for f in in_seg)
        cy = statistics.median(f.cy for f in in_seg)
    else:
        cx, cy = global_center

    max_w, max_h = src_w // 2 * 2, src_h // 2 * 2
    if abs(src_ar - target_ar) < 0.01:
        return Crop(0, 0, max_w, max_h)
    if src_ar > target_ar:   # nguồn rộng hơn -> cắt hai bên, bám mặt theo chiều ngang
        ch = max_h
        cw = min(even(ch * target_ar), max_w)
        x = min(max(0.0, cx * src_w - cw / 2), src_w - cw)
        return Crop(int(x) // 2 * 2, 0, cw, ch)
    # nguồn cao hơn -> cắt trên dưới, đặt mặt ở ~38% chiều cao khung
    cw = max_w
    ch = min(even(cw / target_ar), max_h)
    y = min(max(0.0, cy * src_h - 0.38 * ch), src_h - ch)
    return Crop(0, int(y) // 2 * 2, cw, ch)


def global_face_center(faces: list[FacePoint]) -> tuple[float, float]:
    if not faces:
        return 0.5, 0.42
    return statistics.median(f.cx for f in faces), statistics.median(f.cy for f in faces)
