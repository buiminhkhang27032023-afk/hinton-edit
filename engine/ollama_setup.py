"""Cài 'AI đọc hiểu' chạy trên máy (Ollama + qwen2.5:7b) bằng 1 nút trong app — 0đ, không cần gõ lệnh.
Nguồn tải: winget (Ollama.Ollama) hoặc bộ cài chính thức https://ollama.com/download/OllamaSetup.exe."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.request
from pathlib import Path

try:  # vừa sức máy: card ≥ 6 GB / RAM lớn -> 7b (4,7 GB); máy 8–16 GB RAM -> 3b (1,9 GB)
    from .hardware import info as _hw
    MODEL = _hw()["ollama_model"] or "qwen2.5:3b"
except Exception:
    MODEL = "qwen2.5:3b"
SIZE = {"qwen2.5:7b": "4.7 GB", "qwen2.5:3b": "1.9 GB"}.get(MODEL, "")
URL = "http://127.0.0.1:11434"
STATE = {"status": "idle", "step": "", "progress": 0.0, "error": None}
_lock = threading.Lock()
NOWIN = 0x08000000 if os.name == "nt" else 0


def _exe() -> str | None:
    p = shutil.which("ollama")
    if p:
        return p
    for c in [Path(os.environ.get("LOCALAPPDATA", "")) / "Programs/Ollama/ollama.exe", Path("C:/Program Files/Ollama/ollama.exe")]:
        if c.is_file():
            return str(c)
    return None


def _tags() -> list[str] | None:
    try:
        with urllib.request.urlopen(URL + "/api/tags", timeout=1.5) as r:
            return [m["name"] for m in json.load(r).get("models", [])]
    except Exception:
        return None


def status() -> dict:
    tags = _tags()
    return {**STATE, "installed": bool(_exe()), "running": tags is not None,
            "models": tags or [], "ready": bool(tags), "model": MODEL, "size": SIZE, "hw": _hw_info()}


def _hw_info() -> dict:
    try:
        from .hardware import info
        return info()
    except Exception:
        return {}


def _set(**k):
    STATE.update(k)


def _install_app():
    if _exe():
        return
    _set(step="Đang cài Ollama (bộ chạy AI trên máy)…", progress=0.05)
    wg = shutil.which("winget")
    if wg:
        subprocess.run([wg, "install", "-e", "--id", "Ollama.Ollama", "--silent",
                        "--accept-package-agreements", "--accept-source-agreements"],
                       capture_output=True, creationflags=NOWIN, timeout=1800)
    if not _exe():
        dst = Path(os.environ.get("TEMP", ".")) / "OllamaSetup.exe"
        _set(step="Đang tải bộ cài Ollama từ ollama.com…")
        with urllib.request.urlopen("https://ollama.com/download/OllamaSetup.exe", timeout=60) as r, open(dst, "wb") as f:
            total = int(r.headers.get("Content-Length") or 0); got = 0
            while chunk := r.read(1 << 20):
                f.write(chunk); got += len(chunk)
                if total:
                    _set(progress=0.05 + 0.2 * got / total)
        _set(step="Đang cài Ollama…")
        subprocess.run([str(dst), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], creationflags=NOWIN, timeout=1800)
    if not _exe():
        raise RuntimeError("Không cài được Ollama tự động — tải tay tại ollama.com/download rồi bấm lại nút này.")


def _serve():
    if _tags() is not None:
        return
    _set(step="Đang bật Ollama…", progress=0.28)
    subprocess.Popen([_exe(), "serve"], creationflags=NOWIN | (0x00000008 if os.name == "nt" else 0),
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(40):
        time.sleep(0.5)
        if _tags() is not None:
            return
    raise RuntimeError("Ollama đã cài nhưng chưa chạy — mở Ollama từ menu Start rồi bấm lại.")


def _pull():
    if any(t.startswith(MODEL) for t in (_tags() or [])):
        return
    _set(step=f"Đang tải bộ não {MODEL} (~{SIZE}, chỉ tải 1 lần)…", progress=0.3)
    req = urllib.request.Request(URL + "/api/pull", data=json.dumps({"model": MODEL, "stream": True}).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=7200) as r:
        for line in r:
            try:
                d = json.loads(line)
            except Exception:
                continue
            if d.get("error"):
                raise RuntimeError(d["error"])
            if d.get("total") and d.get("completed"):
                _set(progress=0.3 + 0.68 * d["completed"] / d["total"],
                     step=f"Đang tải bộ não {MODEL}: {d['completed'] / 1e9:.1f}/{d['total'] / 1e9:.1f} GB")


def _run():
    try:
        _install_app(); _serve(); _pull()
        from .config import load_settings, save_settings
        if not load_settings().get("ollama_model"):
            save_settings({"ollama_model": MODEL})
        _set(status="xong", step="Đã cài xong — app dùng AI đọc hiểu khi rút gọn / viết hook.", progress=1.0)
    except Exception as e:
        _set(status="loi", error=str(e), step="Lỗi")


def start() -> dict:
    with _lock:
        if STATE["status"] != "dang_chay":
            _set(status="dang_chay", error=None, progress=0.0, step="Bắt đầu…")
            threading.Thread(target=_run, daemon=True).start()
    return status()
