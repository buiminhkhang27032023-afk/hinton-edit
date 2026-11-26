"""Đọc thông tin video: kích thước hiển thị (đã tính chiều xoay), thời lượng, fps, âm thanh."""
from __future__ import annotations

import json
import subprocess
from dataclasses import asdict, dataclass
from fractions import Fraction

from ..config import ffprobe_bin


@dataclass
class VideoInfo:
    width: int          # chiều rộng HIỂN THỊ (sau khi xoay)
    height: int         # chiều cao HIỂN THỊ
    rotation: int
    duration: float
    fps: float
    has_audio: bool

    @property
    def aspect(self) -> float:
        return self.width / self.height

    def aspect_label(self) -> str:
        r = Fraction(self.width, self.height).limit_denominator(20)
        known = {(9, 16): "9:16", (16, 9): "16:9", (1, 1): "1:1", (4, 5): "4:5", (3, 4): "3:4", (4, 3): "4:3"}
        for (a, b), label in known.items():
            if abs(self.aspect - a / b) < 0.02:
                return label
        return f"{r.numerator}:{r.denominator}"

    def to_dict(self) -> dict:
        d = asdict(self)
        d["aspect_label"] = self.aspect_label()
        d["orientation"] = "doc" if self.height > self.width else ("vuong" if self.height == self.width else "ngang")
        return d


def _rotation(stream: dict) -> int:
    rot = 0
    tags = stream.get("tags") or {}
    if "rotate" in tags:
        try:
            rot = int(float(tags["rotate"]))
        except ValueError:
            rot = 0
    for sd in stream.get("side_data_list") or []:
        if "rotation" in sd:
            try:
                rot = int(float(sd["rotation"]))
            except (TypeError, ValueError):
                pass
    return rot % 360


def probe(path: str) -> VideoInfo:
    exe = ffprobe_bin()
    if not exe:
        raise RuntimeError("Không tìm thấy ffprobe. Hãy cài FFmpeg (xem README).")
    out = subprocess.run(
        [exe, "-v", "error", "-print_format", "json", "-show_streams", "-show_format", path],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if out.returncode != 0:
        raise RuntimeError(f"Không đọc được video: {out.stderr.strip()[:300]}")
    data = json.loads(out.stdout)
    vstreams = [s for s in data.get("streams", []) if s.get("codec_type") == "video"
                and not (s.get("disposition") or {}).get("attached_pic")]
    if not vstreams:
        raise RuntimeError("File không có hình (video stream).")
    v = vstreams[0]
    w, h = int(v["width"]), int(v["height"])
    rot = _rotation(v)
    if rot in (90, 270):
        w, h = h, w
    fps = 30.0
    for key in ("avg_frame_rate", "r_frame_rate"):
        try:
            fr = Fraction(v.get(key, "0/1"))
            if fr > 0:
                fps = float(fr)
                break
        except (ZeroDivisionError, ValueError):
            continue
    duration = float(data.get("format", {}).get("duration") or v.get("duration") or 0)
    has_audio = any(s.get("codec_type") == "audio" for s in data.get("streams", []))
    return VideoInfo(w, h, rot, duration, fps, has_audio)
