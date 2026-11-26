"""Đường dẫn & cài đặt chung của Hinton Edit."""
from __future__ import annotations

import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ROOT_DIR = ROOT
ENGINE_DIR = ROOT / "engine"
ASSETS_DIR = ROOT / "assets"
FONTS_DIR = ASSETS_DIR / "fonts"
PROJECTS_DIR = ROOT / "projects"
STYLES_DIR = ROOT / "styles"      # phong cách tự học (mỗi phong cách 1 thư mục)
TOOLS_DIR = ROOT / "tools"        # yt-dlp.pyz (tải video mẫu từ link)
MODELS_DIR = ROOT / "models"
CONFIG_DIR = ROOT / "config"
SETTINGS_FILE = CONFIG_DIR / "settings.json"
UI_DIR = ENGINE_DIR / "ui"

BRAND = {
    "navy": "#1F3864",
    "orange": "#C55A11",
    "white": "#FFFFFF",
}

# Font dùng cho phụ đề: tên họ font bên trong file TTF (libass chọn theo tên này)
SUBTITLE_FONT = "Phudu Black"
SUBTITLE_FONT_FILES = ["Phudu_900Black.ttf", "Phudu_800ExtraBold.ttf"]

DEFAULT_SETTINGS = {
    # "auto": theo sức máy (engine/hardware.py) — card -> large-v3, CPU -> large-v3-turbo, RAM < 8 GB -> small
    "whisper_model": "auto",
    "transcribe_provider": "whisper",  # whisper (trên máy) | muse (đám mây qua Muse.ai)
    "language": "vi",
    "remove_fillers": True,
    "denoise": True,
    "subtitles": True,
    "subtitle_accent": BRAND["orange"],
    "subtitle_color": BRAND["white"],
    "fill_color": BRAND["navy"],
    "output_long_side": 1920,
    # Thả video thô là tự dựng theo phong cách mặc định (Home)
    "default_template": "st_hoat_anh_explainer",
    "default_font": "Phudu",   # bản mặc định của app; kiểu khác -> học video mẫu ở Phong cách của tôi
    "auto_build": False,
    # Cổng AI trả phí: mặc định tắt (CLAUDE.md mục 1b)
    "paid_providers_enabled": False,
    # Key ảnh / âm thanh miễn phí + bộ não Ollama (phải có ở đây thì mới lưu được)
    "pexels_key": "", "pixabay_key": "", "freesound_key": "",
    "ollama_model": "",
    # Liên kết AI: auto (Ollama trên máy nếu có) | ollama | gemini | openai | claude | none (chỉ dùng luật)
    "brain_provider": "auto", "cloud_model": "",
    "gemini_key": "", "openai_key": "", "anthropic_key": "",
    "muse_key": "",
}

for d in (PROJECTS_DIR, MODELS_DIR, CONFIG_DIR):
    d.mkdir(parents=True, exist_ok=True)


def load_settings() -> dict:
    data = dict(DEFAULT_SETTINGS)
    if SETTINGS_FILE.exists():
        try:
            data.update(json.loads(SETTINGS_FILE.read_text(encoding="utf-8")))
        except Exception:
            pass
    return data


def save_settings(new: dict) -> dict:
    data = load_settings()
    for k, v in new.items():
        if k in DEFAULT_SETTINGS:
            data[k] = v
    SETTINGS_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data


def ffmpeg_bin() -> str | None:
    return shutil.which("ffmpeg")


def ffprobe_bin() -> str | None:
    return shutil.which("ffprobe")
