"""Đo sức máy (RAM, card NVIDIA, Apple Silicon) để tự chọn mô hình vừa sức — máy khách không mạnh như máy Hinton."""
from __future__ import annotations

import os
import platform
import shutil
import subprocess
from functools import lru_cache

NOWIN = 0x08000000 if os.name == "nt" else 0


def _ram_gb() -> float:
    try:
        if os.name == "nt":
            import ctypes

            class MS(ctypes.Structure):
                _fields_ = [("len", ctypes.c_ulong), ("load", ctypes.c_ulong), ("total", ctypes.c_ulonglong),
                            ("avail", ctypes.c_ulonglong), ("tp", ctypes.c_ulonglong), ("ap", ctypes.c_ulonglong),
                            ("tv", ctypes.c_ulonglong), ("av", ctypes.c_ulonglong), ("ae", ctypes.c_ulonglong)]
            m = MS(); m.len = ctypes.sizeof(MS)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
            return m.total / 2**30
        if platform.system() == "Darwin":
            return int(subprocess.check_output(["sysctl", "-n", "hw.memsize"])) / 2**30
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 2**30
    except Exception:
        return 8.0


def _vram_gb() -> float:
    """Bộ nhớ card NVIDIA lớn nhất (GB); không có card -> 0."""
    exe = shutil.which("nvidia-smi")
    if not exe:
        return 0.0
    try:
        out = subprocess.run([exe, "--query-gpu=memory.total", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=5, creationflags=NOWIN).stdout
        return max((float(x) for x in out.split() if x.strip()), default=0) / 1024
    except Exception:
        return 0.0


@lru_cache(maxsize=1)
def info() -> dict:
    ram, vram = _ram_gb(), _vram_gb()
    # Máy "8 GB" chỉ báo ~7,7 GB (phần cứng/đồ họa tích hợp giữ một ít) -> so với ngưỡng lùi 1 GB
    r = ram + 1
    apple = platform.system() == "Darwin" and platform.machine() == "arm64"
    cores = os.cpu_count() or 4
    # Whisper (faster-whisper): large-v3 fp16 cần ~4 GB card; turbo int8_float16 ~1,6 GB; CPU: turbo int8 ~2 GB RAM
    if vram >= 4.5:
        whisper = ("large-v3", "float16", "cuda")
    elif vram >= 2.8:
        whisper = ("large-v3-turbo", "int8_float16", "cuda")
    elif r >= 8 and cores >= 4:
        whisper = ("large-v3-turbo", "int8", "cpu")
    else:
        whisper = ("small", "int8", "cpu")
    # Bộ não Ollama: 7b (4,7 GB) cần card ≥ 6 GB hoặc RAM chung lớn; 3b (1,9 GB) cho máy 8 GB; dưới nữa -> luật / AI agent
    if vram >= 5.5 or (apple and r >= 16) or r >= 24:
        brain = "qwen2.5:7b"
    elif r >= 8:
        brain = "qwen2.5:3b"
    else:
        brain = None
    tier = "manh" if vram >= 5 or (apple and r >= 16) else ("vua" if r >= 8 else "yeu")
    return {"ram_gb": round(ram, 1), "vram_gb": round(vram, 1), "apple_silicon": apple, "cores": cores, "tier": tier,
            "whisper_model": whisper[0], "whisper_compute": whisper[1], "whisper_device": whisper[2],
            "ollama_model": brain, "light_suggested": tier == "yeu",
            "label": {"manh": "Máy mạnh", "vua": "Máy vừa", "yeu": "Máy yếu"}[tier]
            + f" · RAM {ram:.0f} GB" + (f" · card NVIDIA {vram:.0f} GB" if vram else (" · Apple Silicon" if apple else " · không có card NVIDIA"))}
