#!/bin/bash
cd "$(dirname "$0")"
[ -d .venv ] || { echo "Chưa cài đặt. Hãy chạy setup_mac.command trước."; exit 1; }
.venv/bin/python run.py
