# -*- coding: utf-8 -*-
"""Tạo giọng đọc thuyết minh (TTS): Tiếng Việt chuẩn tự nhiên (edge-tts + gTTS) & Tiếng Anh Kokoro ONNX offline."""
from __future__ import annotations

import logging
import subprocess
import tempfile
from pathlib import Path
from typing import Optional, List

from ..config import MODELS_DIR, ffmpeg_bin

logger = logging.getLogger("hinton.tts")

_KOKORO_INSTANCE = None


def get_kokoro():
    """Khởi tạo Kokoro TTS instance với model và voice binary offline."""
    global _KOKORO_INSTANCE
    if _KOKORO_INSTANCE is not None:
        return _KOKORO_INSTANCE

    from kokoro_onnx import Kokoro
    model_dir = MODELS_DIR / "kokoro"
    model_file = model_dir / "kokoro-v1.0.onnx"
    voices_file = model_dir / "voices-v1.0.bin"

    if not model_file.exists() or not voices_file.exists():
        raise FileNotFoundError(
            f"Thiếu file model Kokoro tại {model_dir}. Cần có kokoro-v1.0.onnx và voices-v1.0.bin."
        )

    logger.info("Nạp Kokoro ONNX model: %s", model_file)
    _KOKORO_INSTANCE = Kokoro(str(model_file), str(voices_file))
    return _KOKORO_INSTANCE


def list_voices() -> List[dict]:
    """Danh sách các giọng đọc hỗ trợ."""
    return [
        {"id": "vi_female", "name": "Hoài My (Nữ Việt Nam · Truyền cảm, tự nhiên)", "lang": "vi"},
        {"id": "vi_male", "name": "Nam Minh (Nam Việt Nam · Trầm ấm, chuyên nghiệp)", "lang": "vi"},
        {"id": "af_sarah", "name": "Sarah (Nữ Mỹ · Kokoro Offline)", "lang": "en"},
        {"id": "af_bella", "name": "Bella (Nữ Mỹ trẻ · Kokoro Offline)", "lang": "en"},
        {"id": "am_michael", "name": "Michael (Nam Mỹ · Kokoro Offline)", "lang": "en"},
        {"id": "am_adam", "name": "Adam (Nam Mỹ · Kokoro Offline)", "lang": "en"},
        {"id": "bf_alice", "name": "Alice (Nữ Anh · Kokoro Offline)", "lang": "en"},
    ]


def generate_speech(
    text: str,
    voice: str = "vi_female",
    speed: float = 1.0,
    lang: str = "vi",
    output_path: Optional[str | Path] = None,
) -> Path:
    """Tạo file âm thanh WAV từ văn bản kịch bản.
    
    Hỗ trợ:
    - Tiếng Việt: edge-tts (Hoài My, Nam Minh) + fallback gTTS cực kỳ chuẩn và tự nhiên.
    - Tiếng Anh: Kokoro ONNX offline (af_sarah, am_michael, v.v.).
    """
    if not text.strip():
        raise ValueError("Văn bản kịch bản trống.")

    if output_path is None:
        fd, path = tempfile.mkstemp(suffix=".wav", prefix="hinton_tts_")
        out_p = Path(path)
    else:
        out_p = Path(output_path)
        out_p.parent.mkdir(parents=True, exist_ok=True)

    is_vietnamese = (
        voice.startswith("vi")
        or "hoaimy" in voice.lower()
        or "namminh" in voice.lower()
        or lang.startswith("vi")
    )

    if is_vietnamese:
        is_male = "nam" in voice.lower() or voice.lower() == "vi_male"
        vn_voice = "vi-VN-NamMinhNeural" if is_male else "vi-VN-HoaiMyNeural"
        logger.info("Sinh giọng đọc tiếng Việt (%s): '%s...'", vn_voice, text[:40])

        temp_mp3 = out_p.with_suffix(".temp.mp3")
        success = False

        # 1. Thử edge-tts
        edge_bin = Path(r"E:\HintonEdit\.venv\Scripts\edge-tts.exe")
        if edge_bin.exists():
            rate_str = f"{int((speed - 1.0) * 100):+d}%"
            cmd = [str(edge_bin), "--text", text, "--voice", vn_voice, "--rate", rate_str, "--write-media", str(temp_mp3)]
            try:
                r = subprocess.run(cmd, capture_output=True, text=True, timeout=25)
                if r.returncode == 0 and temp_mp3.exists() and temp_mp3.stat().st_size > 500:
                    success = True
            except Exception as e:
                logger.warning("edge-tts lỗi: %s", e)

        # 2. Fallback sang gTTS nếu edge-tts không kết nối được
        if not success:
            logger.info("Dùng gTTS tiếng Việt làm fallback...")
            try:
                from gtts import gTTS
                g = gTTS(text=text, lang="vi", slow=False)
                g.save(str(temp_mp3))
                success = True
            except Exception as e:
                logger.error("gTTS lỗi: %s", e)

        if not success or not temp_mp3.exists() or temp_mp3.stat().st_size == 0:
            raise RuntimeError("Không thể tạo giọng đọc tiếng Việt (vui lòng kiểm tra kết nối mạng).")

        # Chuyển thành file WAV 24000Hz mono chuẩn cho pipeline và Whisper
        ff = ffmpeg_bin() or "ffmpeg"
        r = subprocess.run([ff, "-y", "-v", "error", "-i", str(temp_mp3), "-ar", "24000", "-ac", "1", str(out_p)], capture_output=True)
        if temp_mp3.exists():
            try:
                temp_mp3.unlink()
            except Exception:
                pass

        if not out_p.exists() or out_p.stat().st_size == 0:
            raise RuntimeError("Lỗi chuyển đổi file âm thanh giọng đọc.")

        logger.info("Đã tạo file giọng đọc tiếng Việt: %s (kích thước: %d bytes)", out_p, out_p.stat().st_size)
        return out_p

    else:
        # Tiếng Anh qua Kokoro ONNX offline
        import soundfile as sf
        kokoro = get_kokoro()
        available_voices = kokoro.get_voices()
        if voice not in available_voices:
            logger.warning("Giọng %s không tồn tại, đổi sang af_sarah", voice)
            voice = "af_sarah"

        logger.info("Đang sinh giọng TTS offline (Kokoro): '%s...' (giọng: %s, tốc độ: %.2f)", text[:40], voice, speed)
        samples, sample_rate = kokoro.create(text, voice=voice, speed=speed, lang=lang or "en-us")
        sf.write(str(out_p), samples, sample_rate)
        logger.info("Đã tạo file giọng đọc: %s (thời lượng: %.2f s)", out_p, len(samples) / sample_rate)
        return out_p
