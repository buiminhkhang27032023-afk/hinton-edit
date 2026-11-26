"""Công cụ cắt video dài thành Shorts/Reels (Long-to-Shorts Clipper).
Tự động nghe transcript bằng Whisper, nhận diện các đoạn viral đắt giá (25-60s)
và cắt trích xuất thành các dự án video ngắn dọc 9:16."""
from __future__ import annotations

import json
import os
import re
import subprocess
import time
from pathlib import Path

from .config import PROJECTS_DIR, ffmpeg_bin
from .pipeline.probe import probe

CLIPPER_CACHE = PROJECTS_DIR / "_clipper_cache"
CLIPPER_CACHE.mkdir(parents=True, exist_ok=True)


def download_or_resolve(source_input: str) -> Path:
    """Nếu là link web (YouTube, FB, TikTok...) thì tải về bằng yt-dlp, nếu là file máy thì trả về Path."""
    s = source_input.strip()
    if s.startswith("http://") or s.startswith("https://"):
        ytdlp_candidates = [
            Path(r"E:\HintonEdit\.venv\Scripts\yt-dlp.exe"),
            Path(r"E:\HintonEdit\tools\yt-dlp.exe"),
        ]
        ytdlp_bin = None
        for c in ytdlp_candidates:
            if c.exists():
                ytdlp_bin = str(c)
                break
        if not ytdlp_bin:
            import shutil
            ytdlp_bin = shutil.which("yt-dlp") or "yt-dlp"

        out_template = str(CLIPPER_CACHE / f"clip_src_{int(time.time())}.%(ext)s")
        cmd = [
            ytdlp_bin,
            s,
            "-f", "bestvideo[height<=1080]+bestaudio/best[height<=1080]/best",
            "--merge-output-format", "mp4",
            "-o", out_template,
            "--no-playlist",
        ]
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0:
            raise RuntimeError(f"Lỗi tải video từ link: {r.stderr[:250] or r.stdout[:250]}")

        # Tìm file vừa tải
        files = sorted(CLIPPER_CACHE.glob("clip_src_*.*"), key=os.path.getmtime, reverse=True)
        if not files:
            raise RuntimeError("Không tìm thấy file video sau khi tải về.")
        return files[0]

    p = Path(s)
    if not p.is_file():
        raise FileNotFoundError(f"Không tìm thấy file video: {s}")
    return p


def analyze_video_for_shorts(video_path: Path, max_candidates: int = 4) -> dict:
    """Quét transcript của video dài và tìm ra 3-5 đoạn viral nhất (25s - 65s)."""
    info = probe(str(video_path))
    dur = info.duration

    # 1. Trích xuất âm thanh 16kHz
    wav_path = CLIPPER_CACHE / f"audio_{int(time.time())}.wav"
    cmd = [
        ffmpeg_bin(), "-y", "-v", "error", "-i", str(video_path),
        "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(wav_path)
    ]
    subprocess.run(cmd, check=True)

    # 2. Nghe chữ bằng Faster-Whisper
    import wave
    import numpy as np
    from faster_whisper import WhisperModel

    with wave.open(str(wav_path), "rb") as wf:
        raw_data = wf.readframes(wf.getnframes())
    audio_data = np.frombuffer(raw_data, dtype=np.int16).astype(np.float32) / 32768.0

    # Dùng model base để phân tích nhanh
    model = WhisperModel("base", device="cpu", compute_type="int8")
    segments_gen, _ = model.transcribe(audio_data, language="vi", vad_filter=True)
    segments = list(segments_gen)

    if not segments:
        try:
            wav_path.unlink(missing_ok=True)
        except Exception:
            pass
        raise RuntimeError("Không nhận diện được giọng nói trong video.")

    # 3. Thuật toán tìm các đoạn Viral (Sliding Window & Scoring)
    # Gom các câu liền kề thành các cụm dài 25s - 65s
    raw_windows = []
    n = len(segments)
    for i in range(n):
        s_start = segments[i].start
        current_text = []
        for j in range(i, n):
            s_end = segments[j].end
            duration = s_end - s_start
            current_text.append(segments[j].text.strip())

            if 25.0 <= duration <= 65.0:
                raw_windows.append({
                    "start_idx": i,
                    "end_idx": j,
                    "start": round(s_start, 2),
                    "end": round(s_end, 2),
                    "duration": round(duration, 1),
                    "text": " ".join(current_text)
                })
            elif duration > 65.0:
                break

    # Nếu video ngắn hoặc ít đoạn, lấy toàn bộ
    if not raw_windows:
        raw_windows.append({
            "start": 0.0,
            "end": min(dur, 60.0),
            "duration": round(min(dur, 60.0), 1),
            "text": " ".join(s.text.strip() for s in segments)
        })

    # 4. Tính điểm Viral cho từng đoạn
    HOOK_KEYWORDS = [
        "tại sao", "làm sao", "bí quyết", "sự thật", "mọi người", "đáng sợ",
        "khủng khiếp", "không tin", "bất ngờ", "quan trọng", "chú ý", "kinh nghiệm",
        "sai lầm", "thành công", "cách làm", "đột phá", "bật mí", "hóa ra", "ai ngờ",
        "cảnh báo", "tiết lộ", "lưu ý"
    ]
    TOPIC_KEYWORDS = [
        "tiền", "ai", "robot", "kinh doanh", "công nghệ", "triệu", "tỷ", "đầu tư",
        "tương lai", "phát triển", "tự động", "thời gian", "kết quả", "bí mật"
    ]

    scored = []
    for w in raw_windows:
        score = 65  # Điểm sàn
        txt = w["text"].lower()

        # Điểm thời lượng vàng (32s - 50s là đẹp nhất trên Reels)
        if 32.0 <= w["duration"] <= 50.0:
            score += 15
        elif 25.0 <= w["duration"] <= 60.0:
            score += 8

        # Điểm câu Hook mở đầu (ở 15 từ đầu tiên)
        first_words = " ".join(txt.split()[:15])
        for hk in HOOK_KEYWORDS:
            if hk in first_words:
                score += 12
                break

        # Điểm từ khóa chủ đề đắt giá
        topic_count = sum(1 for tk in TOPIC_KEYWORDS if tk in txt)
        score += min(18, topic_count * 4)

        # Trừ điểm nếu bị cụt câu
        if not re.search(r"[\.!\?]\s*$", w["text"]):
            score -= 5

        w["viral_score"] = min(98, max(75, score))
        scored.append(w)

    # 5. Lọc các đoạn không bị trùng lặp thời gian quá nhiều (Non-overlapping NMS)
    scored.sort(key=lambda x: x["viral_score"], reverse=True)
    selected = []
    for cand in scored:
        overlap = False
        for s in selected:
            ov_start = max(cand["start"], s["start"])
            ov_end = min(cand["end"], s["end"])
            if ov_end > ov_start and (ov_end - ov_start) > 12.0:
                overlap = True
                break
        if not overlap:
            selected.append(cand)
            if len(selected) >= max_candidates:
                break

    if len(selected) < max_candidates and scored:
        for cand in scored:
            if cand not in selected:
                selected.append(cand)
                if len(selected) >= max_candidates:
                    break

    # 6. Định dạng kết quả xuất bản
    candidates = []
    for idx, c in enumerate(selected):
        first_sent = c["text"].split(".")[0].strip() or c["text"][:50]
        hook_clean = re.sub(r"^[^\w]+", "", first_sent)
        c_title = f"{hook_clean[:45]}..."
        candidates.append({
            "id": f"clip_{idx + 1}",
            "title": c_title,
            "start": c["start"],
            "end": c["end"],
            "duration": c["duration"],
            "viral_score": c["viral_score"],
            "hook": first_sent[:80],
            "summary": f"Đoạn cao trào kéo dài {c['duration']}s, nhịp độ lời thoại liên tục, thích hợp kéo tương tác.",
            "text": c["text"]
        })

    try:
        wav_path.unlink(missing_ok=True)
    except Exception:
        pass

    return {
        "ok": True,
        "source_video": str(video_path),
        "duration": dur,
        "candidates": candidates
    }
