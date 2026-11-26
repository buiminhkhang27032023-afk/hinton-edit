"""Dựng file video bằng FFmpeg: cắt từng đoạn giữ lại -> nối -> in phụ đề + xử lý âm thanh -> MP4."""
from __future__ import annotations

import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from ..config import ffmpeg_bin
from .probe import VideoInfo
from .reframe import Crop

PRESETS = {
    "9:16": (1080, 1920),
    "16:9": (1920, 1080),
    "1:1": (1080, 1080),
    "4:5": (1080, 1350),
    "3:4": (1080, 1440),
}
FILL_MODES = ("crop", "fit_blur", "fit_color")


@dataclass
class OutputSpec:
    aspect: str          # "goc" | "9:16" | ... | "custom"
    fill: str            # crop | fit_blur | fit_color
    width: int
    height: int
    fps: int = 30

    @property
    def ar(self) -> float:
        return self.width / self.height

    @property
    def label(self) -> str:
        a = "goc" if self.aspect == "goc" else self.aspect.replace(":", "x")
        fps_str = f"_{self.fps}fps" if self.fps else ""
        return f"{a}_{self.width}x{self.height}{fps_str}_{self.fill}"


def _even(v: float) -> int:
    return max(2, int(round(v / 2)) * 2)


def resolve_output(info: VideoInfo, aspect: str, fill: str, long_side: int = 1920,
                   width: int | None = None, height: int | None = None,
                   res: int | None = None, fps: int = 30) -> OutputSpec:
    fill = fill if fill in FILL_MODES else "crop"
    if aspect == "goc":
        if res:
            short_side = min(info.width, info.height)
            scale = res / max(1, short_side)
            return OutputSpec("goc", "crop", _even(info.width * scale), _even(info.height * scale), fps=fps)
        scale = min(1.0, long_side / max(info.width, info.height))
        return OutputSpec("goc", "crop", _even(info.width * scale), _even(info.height * scale), fps=fps)
    if aspect == "custom":
        if not width or not height or width < 64 or height < 64:
            raise ValueError("Kích thước tùy chỉnh không hợp lệ (tối thiểu 64x64).")
        if res:
            short_side = min(width, height)
            scale = res / max(1, short_side)
            return OutputSpec("custom", fill, _even(min(width * scale, 4096)), _even(min(height * scale, 4096)), fps=fps)
        return OutputSpec("custom", fill, _even(min(width, 4096)), _even(min(height, 4096)), fps=fps)
    if aspect not in PRESETS:
        raise ValueError(f"Tỷ lệ không hỗ trợ: {aspect}")
    bw, bh = PRESETS[aspect]
    if width and height and width >= 64 and height >= 64:
        return OutputSpec(aspect, fill, _even(width), _even(height), fps=fps)
    if res:
        scale = res / 1080.0
        return OutputSpec(aspect, fill, _even(bw * scale), _even(bh * scale), fps=fps)
    return OutputSpec(aspect, fill, bw, bh, fps=fps)


class Cancelled(Exception):
    pass


def run_ff(args: list[str], cwd: Path | None = None, is_cancelled: Callable[[], bool] | None = None) -> None:
    proc = subprocess.Popen([ffmpeg_bin(), "-hide_banner", "-y", "-v", "error", *args], cwd=cwd,
                            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True,
                            encoding="utf-8", errors="replace")
    while True:
        try:
            _, err = proc.communicate(timeout=0.5)
            break
        except subprocess.TimeoutExpired:
            if is_cancelled and is_cancelled():
                proc.kill()
                proc.wait()
                raise Cancelled()
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg lỗi: {err.strip()[-600:]}")


def video_filter(spec: OutputSpec, crop: Crop | None, fps: float, fill_color: str) -> str:
    W, H = spec.width, spec.height
    tail = f"setsar=1,fps={fps:g},format=yuv420p"
    if spec.fill == "crop":
        c = crop
        pre = f"crop={c.w}:{c.h}:{c.x}:{c.y}," if c else ""
        return f"[0:v]{pre}scale={W}:{H}:flags=lanczos,{tail}[v]"
    if spec.fill == "fit_blur":
        r = max(10, min(W, H) // 36)
        return (f"[0:v]split[a][b];"
                f"[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
                f"boxblur=luma_radius={r}:luma_power=2,eq=brightness=-0.06[bg];"
                f"[b]scale={W}:{H}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos[fg];"
                f"[bg][fg]overlay=(W-w)/2:(H-h)/2,{tail}[v]")
    color = "0x" + fill_color.lstrip("#")
    return (f"[0:v]scale={W}:{H}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,"
            f"pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color={color},{tail}[v]")


def render_segment(src: Path, out: Path, seg: tuple[float, float], spec: OutputSpec, crop: Crop | None,
                   info: VideoInfo, fps: float, fill_color: str, is_cancelled) -> None:
    s, e = seg
    dur = max(0.05, e - s)
    fade = min(0.015, dur / 4)
    args = ["-ss", f"{s:.3f}", "-t", f"{dur:.3f}", "-i", str(src)]
    if not info.has_audio:
        args += ["-f", "lavfi", "-t", f"{dur:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
    vf = video_filter(spec, crop, fps, fill_color)
    a_in = "0:a:0" if info.has_audio else "1:a:0"
    af = f"[{a_in}]aresample=48000,afade=t=in:d={fade:.3f},afade=t=out:st={dur - fade:.3f}:d={fade:.3f}[a]"
    args += ["-filter_complex", f"{vf};{af}", "-map", "[v]", "-map", "[a]",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "16",
             "-c:a", "pcm_s16le", "-ac", "2", "-t", f"{dur:.3f}", str(out)]
    run_ff(args, is_cancelled=is_cancelled)


def concat(work: Path, parts: list[Path], out: Path, is_cancelled) -> None:
    lst = work / "concat.txt"
    lst.write_text("".join(f"file '{p.name}'\n" for p in parts), encoding="utf-8")
    run_ff(["-f", "concat", "-safe", "0", "-i", lst.name, "-c", "copy", out.name], cwd=work, is_cancelled=is_cancelled)


def finalize(work: Path, joined: Path, out: Path, ass_name: str | None, fonts_dir_name: str,
             denoise: bool, is_cancelled) -> None:
    """Chạy trong thư mục work để đường dẫn phụ đề tương đối (tránh lỗi ký tự ':' '\\' trên Windows)."""
    af = ("afftdn=nf=-25," if denoise else "") + "loudnorm=I=-14:TP=-1.5:LRA=11"
    args = ["-i", joined.name]
    if ass_name:
        args += ["-vf", f"subtitles={ass_name}:fontsdir={fonts_dir_name}",
                 "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-profile:v", "high", "-pix_fmt", "yuv420p"]
    else:
        args += ["-c:v", "copy"]
    args += ["-af", af, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", str(out.resolve())]
    run_ff(args, cwd=work, is_cancelled=is_cancelled)
