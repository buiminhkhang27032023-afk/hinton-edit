"""Nghe chữ tiếng Việt bằng faster-whisper (chạy trên máy), lấy mốc thời gian từng chữ."""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path
from typing import Callable

from ..config import MODELS_DIR, ffmpeg_bin

ProgressFn = Callable[[float, str], None]


def extract_audio(video: Path, wav: Path) -> None:
    """Tách âm thanh 16 kHz mono cho Whisper/VAD."""
    cmd = [ffmpeg_bin(), "-y", "-v", "error", "-i", str(video), "-vn", "-ac", "1", "-ar", "16000",
           "-c:a", "pcm_s16le", str(wav)]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError(f"Không tách được âm thanh: {r.stderr.strip()[:300]}")


_CUDA_READY = False


def no_av() -> None:
    """faster-whisper nạp PyAV (av) ngay khi import, dù app luôn đưa sẵn mảng âm thanh (load_wav) nên KHÔNG cần av.
    Windows bật Smart App Control chặn file .pyd chưa ký của av ("An Application Control policy has blocked this file")
    -> nạp av lỗi thì thay bằng module rỗng để Whisper + VAD vẫn chạy (chỉ decode_audio(đường dẫn file) cần av)."""
    import sys
    if "av" in sys.modules:
        return
    try:
        import av  # noqa: F401
    except ImportError:
        import types
        stub = types.ModuleType("av")
        stub.__getattr__ = lambda name: (_ for _ in ()).throw(ImportError("PyAV bị Windows chặn — app không dùng tới"))
        sys.modules["av"] = stub


def add_cuda_dlls() -> None:
    """Windows: thư viện cuBLAS/cuDNN cài bằng pip (nvidia-cublas-cu12, nvidia-cudnn-cu12) nằm trong
    site-packages/nvidia/*/bin — phải đưa vào đường tìm DLL thì ctranslate2 mới chạy được GPU."""
    global _CUDA_READY
    if _CUDA_READY or os.name != "nt":
        return
    _CUDA_READY = True
    import sys
    for sp in sys.path:
        root = Path(sp) / "nvidia"
        if not root.is_dir():
            continue
        for b in root.glob("*/bin"):
            try:
                os.add_dll_directory(str(b))
            except OSError:
                pass
            os.environ["PATH"] = str(b) + os.pathsep + os.environ.get("PATH", "")


def pick_device() -> tuple[str, str]:
    """Theo sức máy (engine/hardware.py): card NVIDIA ≥ 5 GB -> cuda/float16; 3–5 GB -> cuda/int8_float16;
    card nhỏ hơn / không có card -> cpu/int8 (Mac Apple Silicon cũng chạy CPU int8)."""
    from ..hardware import info
    hw = info()
    if hw["whisper_device"] == "cuda":
        add_cuda_dlls()
        try:
            import ctranslate2
            if ctranslate2.get_cuda_device_count() > 0:
                return "cuda", hw["whisper_compute"]
        except Exception:
            pass
    return "cpu", "int8"


def pick_model(setting: str, device: str) -> str:
    """Không còn công tắc Chế độ Nhẹ: máy yếu (RAM < 8 GB) tự dùng bản small, còn lại theo sức máy."""
    from ..hardware import info
    hw = info()
    if hw["light_suggested"]:
        return "small"
    if setting and setting != "auto":
        return setting
    if device == hw["whisper_device"]:
        return hw["whisper_model"]
    return "large-v3-turbo"  # máy có card nhưng card lỗi -> chạy CPU; máy có card thường đủ RAM cho turbo


def load_wav(wav: Path):
    """Đọc WAV 16 kHz mono thành mảng float32 (không phụ thuộc PyAV)."""
    import wave

    import numpy as np
    with wave.open(str(wav), "rb") as wf:
        return np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0


def speech_regions(wav: Path) -> list[tuple[float, float]]:
    """Vùng có tiếng nói theo Silero VAD (bản ONNX đóng gói sẵn trong faster-whisper)."""
    no_av()
    try:
        from faster_whisper.vad import VadOptions, get_speech_timestamps
    except Exception:
        return []
    audio = load_wav(wav)
    opts = VadOptions(min_silence_duration_ms=250, speech_pad_ms=60, threshold=0.5)
    ts = get_speech_timestamps(audio, opts)
    return [(t["start"] / 16000.0, t["end"] / 16000.0) for t in ts]


def transcribe(wav: Path, cache: Path, duration: float, settings: dict,
               progress: ProgressFn | None = None) -> dict:
    """Trả về {"language", "model", "words": [{w,s,e,p}], "segments": [...]}. Có cache theo file."""
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))

    # Tùy chọn bóc băng đám mây bằng Muse.ai (nhẹ máy)
    trans_provider = settings.get("transcribe_provider", "whisper")
    muse_key = (settings.get("muse_key") or "").strip()
    if trans_provider == "muse" and muse_key:
        try:
            if progress:
                progress(0.02, "Khởi chạy bóc băng đám mây bằng Muse.ai…")
            from .. import muse
            res = muse.transcribe_audio_file(wav, duration, key=muse_key, progress=progress)
            if res and res.get("words"):
                cache.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
                return res
        except Exception as e:
            if progress:
                progress(0.05, f"Muse.ai gặp sự cố ({str(e)[:60]}), chuyển sang Whisper trên máy…")

    no_av()
    from faster_whisper import WhisperModel

    device, compute = pick_device()
    model_name = pick_model(settings.get("whisper_model", "auto"), device)
    if progress:
        progress(0.0, f"Nạp mô hình nghe chữ ({model_name}, {device}). Lần đầu sẽ tải mô hình về máy, có thể mất vài phút…")
    audio = load_wav(wav)
    try:
        model = WhisperModel(model_name, device=device, compute_type=compute, download_root=str(MODELS_DIR))
        segments_iter, info = _run(model, audio, settings)
        segments_iter = list(segments_iter)
    except Exception:
        if device != "cuda":
            raise
        # Máy có GPU nhưng thiếu thư viện CUDA/cuDNN -> tự chuyển sang CPU
        device, compute = "cpu", "int8"
        model_name = pick_model(settings.get("whisper_model", "auto"), device)
        if progress:
            progress(0.0, f"GPU chưa sẵn sàng, chuyển sang CPU ({model_name})…")
        model = WhisperModel(model_name, device=device, compute_type=compute, download_root=str(MODELS_DIR))
        segments_iter, info = _run(model, audio, settings)
    try:
        return _collect(segments_iter, info, model_name, device, cache, duration, progress)
    finally:
        # Trả bộ nhớ card (~3 GB large-v3) ngay cho Ollama — card 6 GB không chứa nổi cả hai
        del model, segments_iter
        import gc
        gc.collect()


def _run(model, audio, settings: dict):
    return model.transcribe(
        audio,
        language=settings.get("language", "vi"),
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 400},
        beam_size=5,
        condition_on_previous_text=False,
        # KHÔNG dùng initial_prompt: large-v3 (chạy card) chép nguyên câu mồi ra và nuốt mất ~30 s đầu video
        # (đo 28/10: "Giá chỉ 2,5 tỷ đồng" thay cho "Đi làm, đi chơi, đi du lịch…"; bỏ mồi -> đủ 350 chữ).
        initial_prompt=None,
    )


def _collect(segments_iter, info, model_name, device, cache: Path, duration: float, progress) -> dict:
    words, segments = [], []
    for seg in segments_iter:
        seg_words = []
        for w in seg.words or []:
            text = w.word.strip()
            if not text:
                continue
            item = {"w": text, "s": round(w.start, 3), "e": round(w.end, 3), "p": round(w.probability, 3)}
            words.append(item)
            seg_words.append(item)
        segments.append({"s": round(seg.start, 3), "e": round(seg.end, 3), "text": seg.text.strip()})
        if progress and duration > 0:
            progress(min(seg.end / duration, 1.0), "Đang nghe chữ…")

    result = {"language": info.language, "model": model_name, "device": device,
              "words": words, "segments": segments}
    cache.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    return result
