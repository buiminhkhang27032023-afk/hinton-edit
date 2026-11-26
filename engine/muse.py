"""Tích hợp Muse.ai (Skiv.com) - Nền tảng lưu trữ, phát trực tuyến siêu tốc và nhúng video."""
from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any, Callable
import subprocess
import requests

from .config import ffmpeg_bin, load_settings

MUSE_API_BASE = "https://muse.ai/api"
SKIV_API_BASE = "https://skiv.com/api"


def get_muse_key() -> str:
    s = load_settings()
    return (s.get("muse_key") or "").strip()


def get_project_uploads(project_dir: Path) -> dict[str, dict]:
    """Đọc danh sách các video đã upload lên Muse.ai của dự án."""
    f = project_dir / "output" / "muse_uploads.json"
    if not f.exists():
        return {}
    try:
        return json.loads(f.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_project_upload(project_dir: Path, filename: str, info: dict) -> None:
    """Lưu metadata upload của một file video vào output/muse_uploads.json."""
    out_dir = project_dir / "output"
    out_dir.mkdir(parents=True, exist_ok=True)
    f = out_dir / "muse_uploads.json"
    data = get_project_uploads(project_dir)
    data[filename] = {
        **info,
        "filename": filename,
        "uploaded_at": int(time.time()),
    }
    f.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def test_connection(key: str | None = None) -> dict[str, Any]:
    """Kiểm tra tính hợp lệ của Muse.ai API Key."""
    api_key = (key or get_muse_key()).strip()
    if not api_key:
        return {"ok": False, "error": "Chưa nhập API key Muse.ai"}

    headers = {"Key": api_key, "User-Agent": "HintonEdit/0.8"}
    try:
        # Gọi thử endpoint files/list
        r = requests.get(f"{MUSE_API_BASE}/files/list", headers=headers, timeout=12)
        if r.status_code == 200:
            return {"ok": True, "message": "Kết nối Muse.ai thành công!"}

        # Nếu endpoint files/list cần domain skiv.com
        r2 = requests.get(f"{SKIV_API_BASE}/files/list", headers=headers, timeout=12)
        if r2.status_code == 200:
            return {"ok": True, "message": "Kết nối Muse.ai (Skiv) thành công!"}

        if r.status_code in (401, 403) or r2.status_code in (401, 403):
            return {"ok": False, "error": "API Key không đúng hoặc không có quyền truy cập."}

        # Thử endpoint user/account info nếu có
        r_user = requests.get(f"{MUSE_API_BASE}/user", headers=headers, timeout=12)
        if r_user.status_code == 200:
            return {"ok": True, "message": "Kết nối Muse.ai thành công!"}

        return {"ok": False, "error": f"Phản hồi từ Muse.ai ({r.status_code}): {r.text[:120]}"}
    except requests.RequestException as e:
        return {"ok": False, "error": f"Không thể kết nối đến máy chủ Muse.ai: {str(e)}"}


def upload_video(video_path: Path, title: str | None = None, key: str | None = None) -> dict[str, Any]:
    """Upload file video lên Muse.ai và trả về link xem, link nhúng và mã iframe."""
    api_key = (key or get_muse_key()).strip()
    if not api_key:
        raise ValueError("Chưa cấu hình Muse.ai API Key. Vui lòng mở Cài đặt để nhập key.")

    if not video_path.exists():
        raise FileNotFoundError(f"Không tìm thấy file video: {video_path}")

    headers = {"Key": api_key, "User-Agent": "HintonEdit/0.8"}

    with open(video_path, "rb") as f:
        files = {"file": (video_path.name, f, "video/mp4")}
        data: dict[str, Any] = {}
        if title:
            data["title"] = title

        try:
            r = requests.post(f"{MUSE_API_BASE}/files/upload", headers=headers, files=files, data=data, timeout=600)
            if r.status_code not in (200, 201):
                # Thử fallback skiv.com
                with open(video_path, "rb") as f2:
                    files2 = {"file": (video_path.name, f2, "video/mp4")}
                    r2 = requests.post(f"{SKIV_API_BASE}/files/upload", headers=headers, files=files2, data=data, timeout=600)
                    if r2.status_code in (200, 201):
                        r = r2
                    else:
                        raise RuntimeError(f"Muse.ai báo lỗi ({r.status_code}): {r.text[:200]}")
        except requests.RequestException as e:
            raise RuntimeError(f"Lỗi kết nối khi tải video lên Muse.ai: {str(e)}")

    try:
        res_json = r.json()
    except Exception:
        raise RuntimeError(f"Muse.ai trả dữ liệu không hợp lệ: {r.text[:200]}")

    vid = (
        res_json.get("id")
        or res_json.get("svid")
        or res_json.get("fid")
        or (res_json.get("file", {}).get("id") if isinstance(res_json.get("file"), dict) else None)
    )

    if not vid:
        if "url" in res_json:
            watch_url = res_json["url"]
            embed_url = res_json.get("embed_url") or watch_url.replace("/v/", "/embed/")
            return {
                "ok": True,
                "id": "",
                "url": watch_url,
                "embed_url": embed_url,
                "iframe": f'<iframe src="{embed_url}" width="100%" height="100%" frameborder="0" allowfullscreen></iframe>',
                "raw": res_json,
            }
        raise RuntimeError(f"Không tìm thấy ID video trong phản hồi của Muse.ai: {res_json}")

    watch_url = res_json.get("url") or f"https://muse.ai/v/{vid}"
    embed_url = res_json.get("embed_url") or f"https://muse.ai/embed/{vid}"
    iframe_code = f'<iframe src="{embed_url}" width="100%" height="100%" frameborder="0" allowfullscreen></iframe>'

    return {
        "ok": True,
        "id": vid,
        "url": watch_url,
        "embed_url": embed_url,
        "iframe": iframe_code,
        "raw": res_json,
    }



def _parse_muse_speech(raw: Any) -> tuple[list[dict], list[dict]]:
    """Phân tích dữ liệu trả về từ Muse.ai thành words: [{w,s,e,p}] và segments: [{s,e,text}]."""
    items = []
    if isinstance(raw, dict):
        if "words" in raw and isinstance(raw["words"], list):
            items = raw["words"]
        elif "speech" in raw and isinstance(raw["speech"], list):
            items = raw["speech"]
        elif "segments" in raw and isinstance(raw["segments"], list):
            items = raw["segments"]
        elif "data" in raw and isinstance(raw["data"], list):
            items = raw["data"]
    elif isinstance(raw, list):
        items = raw

    words: list[dict] = []
    segments: list[dict] = []

    for it in items:
        text, s, e, p = "", 0.0, 0.0, 0.95
        if isinstance(it, dict):
            text = str(it.get("text") or it.get("w") or it.get("word") or "").strip()
            s = float(it.get("start") or it.get("s") or 0.0)
            e = float(it.get("end") or it.get("e") or (s + 0.3))
            p = float(it.get("probability") or it.get("score") or it.get("confidence") or 0.95)
        elif isinstance(it, (list, tuple)) and len(it) >= 3:
            s = float(it[0])
            e = float(it[1])
            text = str(it[2]).strip()
        elif isinstance(it, (list, tuple)) and len(it) == 2:
            s = float(it[0])
            text = str(it[1]).strip()
            e = s + 0.35

        if not text:
            continue

        token_list = text.split()
        if len(token_list) == 1:
            words.append({"w": text, "s": round(s, 3), "e": round(e, 3), "p": round(p, 3)})
            segments.append({"s": round(s, 3), "e": round(e, 3), "text": text})
        else:
            # Nếu là một câu dài: chia đều thời lượng cho từng từ để chạy phụ đề karaoke
            dur_per_word = max(0.12, (e - s) / len(token_list))
            for wi, tw in enumerate(token_list):
                ws = round(s + wi * dur_per_word, 3)
                we = round(min(e, ws + dur_per_word), 3)
                words.append({"w": tw, "s": ws, "e": we, "p": round(p, 3)})
            segments.append({"s": round(s, 3), "e": round(e, 3), "text": text})

    return words, segments


def transcribe_audio_file(
    wav_path: Path,
    duration: float,
    key: str | None = None,
    progress: Callable[[float, str], None] | None = None,
) -> dict[str, Any]:
    """Upload âm thanh lên Muse.ai và đợi kết quả bóc băng lời thoại đám mây."""
    api_key = (key or get_muse_key()).strip()
    if not api_key:
        raise ValueError("Chưa cấu hình Muse.ai API Key.")

    if not wav_path.exists():
        raise FileNotFoundError(f"Không tìm thấy file: {wav_path}")

    # Bước 1: Nén sang MP3 64k mono để upload siêu nhanh (~500 KB / phút)
    temp_dir = wav_path.parent / ".temp_muse"
    temp_dir.mkdir(parents=True, exist_ok=True)
    mp3_path = temp_dir / f"{wav_path.stem}_speech.mp3"

    ff = ffmpeg_bin()
    if ff:
        cmd = [ff, "-y", "-v", "error", "-i", str(wav_path), "-b:a", "64k", "-ac", "1", str(mp3_path)]
        subprocess.run(cmd, capture_output=True)

    upload_target = mp3_path if mp3_path.exists() and mp3_path.stat().st_size > 0 else wav_path

    if progress:
        progress(0.05, "Đang tải âm thanh lên Muse.ai để bóc băng đám mây…")

    # Bước 2: Upload lên Muse.ai
    upload_res = upload_video(upload_target, title=f"HintonEdit_Trans_{wav_path.stem}", key=api_key)
    vid = upload_res.get("id")
    if not vid:
        raise RuntimeError("Không nhận được Video ID từ Muse.ai sau khi upload.")

    if progress:
        progress(0.2, "Đang chờ Muse.ai xử lý nhận diện giọng nói…")

    # Bước 3: Polling lấy speech data từ Muse.ai
    headers = {"Key": api_key, "User-Agent": "HintonEdit/0.8"}
    max_wait_sec = min(180, max(45, int(duration * 0.8) + 30))
    start_time = time.time()
    speech_data = None

    while time.time() - start_time < max_wait_sec:
        elapsed = int(time.time() - start_time)
        frac = min(0.9, 0.2 + 0.7 * (elapsed / max_wait_sec))
        if progress:
            progress(frac, f"Muse.ai đang bóc băng trên đám mây ({elapsed}s)…")

        try:
            r = requests.get(f"{MUSE_API_BASE}/files/i/speech/{vid}", headers=headers, timeout=10)
            if r.status_code == 200:
                data = r.json()
                if data and (isinstance(data, list) or (isinstance(data, dict) and (data.get("words") or data.get("segments") or data.get("speech")))):
                    speech_data = data
                    break
            else:
                r2 = requests.get(f"{SKIV_API_BASE}/files/i/speech/{vid}", headers=headers, timeout=10)
                if r2.status_code == 200:
                    data2 = r2.json()
                    if data2 and (isinstance(data2, list) or (isinstance(data2, dict) and (data2.get("words") or data2.get("segments") or data2.get("speech")))):
                        speech_data = data2
                        break
        except Exception:
            pass

        time.sleep(3)

    # Dọn dẹp file tạm
    try:
        if mp3_path.exists():
            mp3_path.unlink()
    except Exception:
        pass

    if not speech_data:
        raise TimeoutError(f"Muse.ai chưa hoàn thành bóc băng sau {max_wait_sec}s.")

    # Bước 4: Parse speech_data
    words, segments = _parse_muse_speech(speech_data)
    if not words:
        raise ValueError("Muse.ai không phát hiện được từ ngữ nào trong file âm thanh này.")

    if progress:
        progress(1.0, f"Đã bóc băng xong qua Muse.ai ({len(words)} từ)!")

    return {
        "language": "vi",
        "model": "muse.ai-cloud",
        "device": "cloud",
        "words": words,
        "segments": segments,
    }
