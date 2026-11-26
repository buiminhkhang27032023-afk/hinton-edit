# HINTON EDIT — Bản M1 (Lõi dựng)

App dựng video talking-head tự động, chạy **hoàn toàn trên máy**.
Bản M1 làm được: nghe chữ tiếng Việt → cắt khoảng lặng & từ đệm → phụ đề Phudu in hoa (chữ đang đọc màu cam) → lọc ồn, chuẩn âm lượng → xuất **mọi kích thước** (giữ gốc, 9:16, 16:9, 1:1, 4:5, tùy chỉnh; cắt bám mặt / nền mờ / nền màu). Xuất nhiều kích thước cùng lúc.

## Cài đặt (1 lần)

**Windows**
1. Cài **Python 3.11 hoặc 3.12** tại python.org (nhớ tick *Add python.exe to PATH*).
2. Bấm đúp `setup_windows.bat`. Nếu máy chưa có FFmpeg, script tự cài qua winget → đóng cửa sổ, chạy lại `setup_windows.bat`.

**macOS**
1. Cài **Python 3.11/3.12** (python.org) và **Homebrew** (brew.sh).
2. Bấm đúp `setup_mac.command` (lần đầu: chuột phải → Open).

## Sử dụng
- Bấm đúp `run_windows.bat` (Windows) hoặc `run_mac.command` (Mac) → trình duyệt tự mở `http://127.0.0.1:8765`.
- Giữ cửa sổ đen mở trong lúc dùng. Đóng cửa sổ = tắt app.
- **Lần dựng đầu tiên** app tải mô hình nghe chữ (~1,5 GB) vào thư mục `models/` — chờ vài phút, các lần sau dùng ngay, không cần mạng.
- File xuất nằm trong `projects/<mã dự án>/output/` (nút **Mở thư mục** trong app).

**Dòng lệnh (không cần giao diện):**
```
.venv\Scripts\python -m engine.cli video.mp4 --aspect goc --aspect 9:16 --fill crop      (Windows)
.venv/bin/python -m engine.cli video.mp4 --aspect 9:16 --aspect 1:1 --fill fit_blur       (Mac)
```

## Tốc độ
- Máy có card **NVIDIA**: nghe chữ bằng GPU (large-v3), nhanh nhất. Thiếu thư viện CUDA thì app tự chuyển sang CPU.
- Không có GPU / Mac: chạy CPU (large-v3-turbo). Video 2 phút mất khoảng vài phút.
- Máy yếu (RAM dưới 8 GB): app tự dùng bản nghe chữ nhẹ, không cần chỉnh gì.

## Làm tiếp bằng Claude Code
Mở thư mục này trong VS Code + Claude Code. File `CLAUDE.md` là bản đặc tả đầy đủ. Ra lệnh:
> "Làm Milestone M2 theo CLAUDE.md"
