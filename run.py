"""Khởi động Hinton Edit: chạy engine trên máy và mở giao diện (cửa sổ dạng app nếu có Edge/Chrome)."""
import os
import shutil
import socket
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOST, PORT = "127.0.0.1", int(os.environ.get("HINTON_PORT", "8765"))
URL = f"http://{HOST}:{PORT}"


def add_ffmpeg_to_path() -> None:
    """Bộ cài ghi đường dẫn FFmpeg vào config/ffmpeg_dir.txt (tránh lỗi PATH chưa cập nhật sau khi cài)."""
    f = ROOT / "config" / "ffmpeg_dir.txt"
    if f.exists():
        d = f.read_text(encoding="utf-8-sig").strip()
        if d and Path(d).exists():
            os.environ["PATH"] = d + os.pathsep + os.environ.get("PATH", "")


def port_in_use() -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex((HOST, PORT)) == 0


def open_ui() -> None:
    """Mở giao diện như một cửa sổ app riêng (Edge/Chrome --app), không có thì mở trình duyệt thường."""
    if sys.platform == "win32":
        pf = [os.environ.get("ProgramFiles(x86)", ""), os.environ.get("ProgramFiles", ""),
              os.environ.get("LOCALAPPDATA", "")]
        cands = [Path(p) / "Microsoft/Edge/Application/msedge.exe" for p in pf if p] + \
                [Path(p) / "Google/Chrome/Application/chrome.exe" for p in pf if p]
        for exe in cands:
            if exe.exists():
                subprocess.Popen([str(exe), f"--app={URL}", "--window-size=1320,900"])
                return
    elif sys.platform == "darwin":
        chrome = Path("/Applications/Google Chrome.app")
        if chrome.exists():
            subprocess.Popen(["open", "-na", str(chrome), "--args", f"--app={URL}"])
            return
    webbrowser.open(URL)


def main() -> None:
    venv_py = ROOT / ".venv" / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    if venv_py.exists():
        try:
            if Path(sys.executable).resolve() != venv_py.resolve():
                ret = subprocess.call([str(venv_py), *sys.argv])
                sys.exit(ret)
        except Exception:
            pass
    add_ffmpeg_to_path()
    if "--wait-port" in sys.argv:  # khởi động lại sau cập nhật: chờ bản cũ tắt hẳn
        import time
        for _ in range(60):
            if not port_in_use():
                break
            time.sleep(0.25)
    if port_in_use():  # app đang chạy rồi -> chỉ mở lại cửa sổ
        open_ui()
        return
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        print("\n[!] Chưa cài FFmpeg. Chạy lại bộ cài (CAI_DAT_HINTON_EDIT.bat) hoặc xem README.md.\n")
        input("Nhấn Enter để đóng…")
        sys.exit(1)
    os.chdir(ROOT)
    import uvicorn

    print(f"\n  HINTON EDIT đang chạy tại {URL}\n  Thu nhỏ cửa sổ này khi dùng app. Đóng cửa sổ này = tắt app.\n")
    if "--no-browser" not in sys.argv:
        threading.Timer(1.5, open_ui).start()
    uvicorn.run("engine.api:app", host=HOST, port=PORT, log_level="warning")


if __name__ == "__main__":
    main()
