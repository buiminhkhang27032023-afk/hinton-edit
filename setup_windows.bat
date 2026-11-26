@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === CAI DAT HINTON EDIT (Windows) ===
where python >nul 2>nul || (echo [!] Chua co Python. Tai tai https://www.python.org/downloads/ ^(ban 3.11 hoac 3.12^), nho tick "Add python.exe to PATH". & pause & exit /b 1)
where ffmpeg >nul 2>nul || (
  echo [i] Chua co FFmpeg - dang cai bang winget...
  winget install -e --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements
  echo [i] Cai xong FFmpeg: DONG cua so nay va chay lai setup_windows.bat
  pause & exit /b 0
)
if not exist .venv python -m venv .venv
.venv\Scripts\python -m pip install --upgrade pip
.venv\Scripts\python -m pip install -r requirements.txt || (echo [!] Cai thu vien loi. & pause & exit /b 1)
where nvidia-smi >nul 2>&1 && .venv\Scripts\python -m pip install "nvidia-cublas-cu12" "nvidia-cudnn-cu12>=9,<10"
echo.
echo === XONG! Bam dup run_windows.bat de mo app ===
pause
