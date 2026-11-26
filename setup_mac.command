#!/bin/bash
cd "$(dirname "$0")"
echo "=== CÀI ĐẶT HINTON EDIT (macOS) ==="
if ! command -v python3 >/dev/null; then echo "[!] Chưa có Python 3. Tải tại https://www.python.org/downloads/ (3.11 hoặc 3.12)"; exit 1; fi
if ! command -v ffmpeg >/dev/null; then
  if command -v brew >/dev/null; then brew install ffmpeg; else
    echo "[!] Chưa có FFmpeg. Cài Homebrew (https://brew.sh) rồi chạy: brew install ffmpeg"; exit 1; fi
fi
[ -d .venv ] || python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r requirements.txt || { echo "[!] Cài thư viện lỗi."; exit 1; }
echo "=== XONG! Bấm đúp run_mac.command để mở app ==="
