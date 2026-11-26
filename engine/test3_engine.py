# -*- coding: utf-8 -*-
"""
Module: test 3 — Editorial Clean Tech, Motion Aesthetics & AI Content Factory Engine
Chế độ chạy hoàn toàn độc lập, song song với pipeline chính của HintonEdit.
Hỗ trợ làm video hoàn chỉnh từ Ý tưởng / Kịch bản:
- Chấm điểm Hook 3s đầu (Amaiteam Scoring)
- Tự chia thành nhiều phân cảnh nối tiếp (Storyboard) xoay vòng 4 phong cách riêng của Test 3
- Tạo giọng đọc AI (edge-tts / gTTS / Kokoro) + khớp thời gian từng từ theo năng lượng giọng nói
- Trộn nhạc nền Auto-Ducking (tự hạ nhạc khi có tiếng nói)
- Render chuyển động thật từng khung hình 24-60 FPS qua Chromium CDP + FFmpeg MP4
"""
from __future__ import annotations

import base64
import hashlib
import html as _html
import json
import os
import random
import re
import shutil
import socket
import subprocess
import threading
import time
import urllib.request
import uuid
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
TEST3_DIR = ROOT / "test3_renders"
TEST3_CLIPS_DIR = TEST3_DIR / "clips"
TEST3_PROJECTS_DIR = TEST3_DIR / "projects"
TEST3_DRAFTS_DIR = TEST3_PROJECTS_DIR  # alias tương thích
TEST3_DIR.mkdir(parents=True, exist_ok=True)
TEST3_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
TEST3_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)

# Dọn các file cũ nằm ở gốc test3_renders hoặc thư mục drafts/ cũ vào đúng clips/ và projects/
for _legacy_mp4 in list(TEST3_DIR.glob("*.mp4")):
    try:
        _dst = TEST3_CLIPS_DIR / _legacy_mp4.name
        if not _dst.exists():
            shutil.move(str(_legacy_mp4), str(_dst))
    except Exception:
        pass
_legacy_drafts_dir = TEST3_DIR / "drafts"
for _legacy_json in (
    list(TEST3_DIR.glob("*.project.json"))
    + list(TEST3_DIR.glob("draft_*.json"))
    + (list(_legacy_drafts_dir.glob("*.json")) if _legacy_drafts_dir.exists() else [])
):
    try:
        _dst = TEST3_PROJECTS_DIR / _legacy_json.name
        if not _dst.exists():
            shutil.move(str(_legacy_json), str(_dst))
    except Exception:
        pass
if _legacy_drafts_dir.exists():
    try:
        if not any(_legacy_drafts_dir.iterdir()):
            _legacy_drafts_dir.rmdir()
    except Exception:
        pass

_JOBS_LOCK = threading.Lock()
_TEST3_JOBS: dict[str, dict[str, Any]] = {}


def _esc(s: str) -> str:
    return _html.escape(str(s or ""), quote=True)


def get_browser_bin() -> str | None:
    """Tìm trình duyệt Chromium (Chrome/Edge) độc lập cho chế độ test 3."""
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"),
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    return shutil.which("chrome") or shutil.which("msedge")


def get_ffmpeg_bin() -> str:
    from .config import ffmpeg_bin
    return ffmpeg_bin()


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _probe_duration(path: Path) -> float:
    from .config import ffprobe_bin
    try:
        r = subprocess.run(
            [ffprobe_bin(), "-v", "error", "-show_entries", "format=duration",
             "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
            capture_output=True, text=True, timeout=10,
        )
        return max(0.5, float((r.stdout or "").strip() or 0))
    except Exception:
        return 0.0


def list_test3_music_moods() -> list[dict[str, Any]]:
    from .config import ASSETS_DIR
    music_dir = ASSETS_DIR / "music"
    labels = {
        "toi_gian": "🍃 Tối giản & Editorial",
        "truyen_cam_hung": "✨ Truyền cảm hứng",
        "sang_trong": "💎 Sang trọng & Tinh tế",
        "nang_dong": "🔥 Năng động & Bắt nhịp",
        "vlog_chill": "☕ Vlog Chill nhẹ nhàng",
    }
    moods = []
    if music_dir.exists():
        for d in sorted(music_dir.iterdir()):
            if d.is_dir() and any(d.glob("*.mp3")):
                moods.append({"id": d.name, "name": labels.get(d.name, d.name.replace("_", " ").title())})
    moods.append({"id": "none", "name": "🔇 Không nhạc nền"})
    return moods


def pick_test3_music_file(mood: str) -> Path | None:
    if not mood or mood == "none":
        return None
    from .config import ASSETS_DIR
    music_dir = ASSETS_DIR / "music" / mood
    if not music_dir.exists():
        music_dir = ASSETS_DIR / "music"
    tracks = list(music_dir.rglob("*.mp3")) + list(music_dir.rglob("*.wav")) + list(music_dir.rglob("*.m4a"))
    return random.choice(tracks) if tracks else None


TEST3_TEMPLATES: dict[str, dict[str, Any]] = {
    "editorial_clean_tech": {
        "id": "editorial_clean_tech",
        "name": "✨ Editorial Clean Tech (Warm Cream & Pastel Blue)",
        "skills": "Warm Paper Aesthetic + Serif Highlighter Pill",
        "desc": "Đồ họa biên tập cao cấp Stripe/Notion: Nền kem ấm, chữ Serif nhấn dạ quang quét ngang & đường kẻ mực vẽ tay",
        "badge": "EDITORIAL MOTION AESTHETIC",
        "default_title": "TƯƠNG LAI CỦA SÁNG TẠO NỘI DUNG",
        "default_sub": "Đồ họa tối giản cao cấp, kết hợp nhịp điệu biên tập chuẩn mực và màu sắc ấm áp",
        "default_items": [
            "Bảng màu kem ấm #F6F4EE tạo cảm giác tin cậy",
            "Chữ Serif nghiêng nhấn mạnh các từ khóa chính",
            "Dải highlight dạ quang Pastel Blue mềm mại",
            "Card nổi đổ bóng mịn tạo chiều sâu tinh tế"
        ],
        "default_accent": "#3EA7DA",
        "default_bg": "#F6F4EE",
        "default_text": "#1A1A1A",
    },
    "amaiteam_matrix_hook": {
        "id": "amaiteam_matrix_hook",
        "name": "🚀 AI Content Factory & Hook Retention Matrix",
        "skills": "Amaiteam Matrix + Viral Score Predictor",
        "desc": "Đồng hồ đo điểm Hook SVG tự chạy 0→96/100 & Ma trận biến thể A/B Test sáng đèn từng ô",
        "badge": "HOOK SCORE: 96/100 · VIRAL POTENTIAL",
        "default_title": "GIỮ CHÂN NGƯỜI XEM TRONG 3 GIÂY ĐẦU",
        "default_sub": "Công thức Hook chuyển đổi cao dành cho TikTok Shop, Ads chuyển đổi & Reels",
        "default_items": [
            "Tự động chấm điểm Hook Retention trước khi render",
            "Nhân bản 20+ biến thể ma trận Hooks x B-Roll x CTA",
            "Auto-ducking hạ nhạc nền thông minh theo giọng đọc",
            "Tối ưu MD5 hash lách kiểm duyệt spam thuật toán"
        ],
        "default_accent": "#2563EB",
        "default_bg": "#0B1120",
        "default_text": "#F8FAFC",
    },
    "warm_minimalist_bento": {
        "id": "warm_minimalist_bento",
        "name": "🍱 Warm Minimalist Bento & Metric Cards",
        "skills": "Minimalist Bento Grid + Floating Glassmorphism",
        "desc": "Lưới Bento bất đối xứng 2 cột trên nền kem ấm, số liệu KPI phóng to kèm thanh tiến trình tự chạy",
        "badge": "MINIMALIST PERFORMANCE BENTO",
        "default_title": "HIỆU SUẤT TĂNG TRƯỞNG VƯỢT TRỘI",
        "default_sub": "Minh họa số liệu thuyết phục với các khối thông tin chia tỉ lệ vàng",
        "default_items": [
            "Tăng 4.2x thời lượng xem trung bình (Watch Time)",
            "Tỉ lệ giữ chân qua mốc 3s đạt trên 78.5%",
            "Tiết kiệm 85% thời gian dựng video hàng ngày",
            "Đồng bộ phong cách đồ họa nhận diện thương hiệu"
        ],
        "default_accent": "#1E5A80",
        "default_bg": "#F4F0E8",
        "default_text": "#18181B",
    },
    "kinetic_serif_quote": {
        "id": "kinetic_serif_quote",
        "name": "📖 Kinetic Editorial Pull-Quote & Thought Leader",
        "skills": "Kinetic Typography + Thought Leadership Quote",
        "desc": "Chữ Serif lớn bung theo từng từ (word-by-word kinetic), đường gạch chân quét mượt & nhãn chip nổi",
        "badge": "INSIGHT & CORE VALUE",
        "default_title": "SỰ ĐƠN GIẢN CHÍNH LÀ ĐỈNH CAO",
        "default_sub": "Không phải thêm vào cho đến khi không thể thêm, mà là bỏ bớt cho đến khi không thể bớt",
        "default_items": [
            "Chắt lọc thông điệp cốt lõi",
            "Gạch chân mở rộng theo nhịp",
            "Khung hình thoáng tập trung",
            "Âm thanh tinh tế nhẹ nhàng"
        ],
        "default_accent": "#D97706",
        "default_bg": "#FAF8F5",
        "default_text": "#1C1917",
    }
}


DEFAULT_TEST3_SCENES: list[dict[str, Any]] = [
    {
        "id": "t3_sc_1",
        "style": "editorial_clean_tech",
        "badge": "01 · HOOK MỞ ĐẦU",
        "title": "SAI LẦM KHI LÀM VIDEO GIÁO DỤC",
        "subtitle": "90% người xem lướt qua chỉ vì hình ảnh quá rối mắt và thiếu điểm nhấn",
        "items": [
            "Chữ quá nhỏ, khó đọc trên màn hình điện thoại",
            "Màu sắc chói gắt khiến người xem mỏi mắt",
            "Thiếu nhịp ngắt nghỉ giữa các ý chính",
        ],
        "narration": "Sai lầm lớn nhất khiến video của bạn bị lướt qua trong ba giây đầu chính là hình ảnh quá rối mắt và thiếu điểm nhấn rõ ràng.",
        "duration": 6.5,
    },
    {
        "id": "t3_sc_2",
        "style": "amaiteam_matrix_hook",
        "badge": "02 · CHẤM ĐIỂM RETENTION",
        "title": "TỐI ƯU HOOK GIỮ CHÂN 96/100",
        "subtitle": "Áp dụng cấu trúc giữ chân đã được kiểm chứng trên hàng nghìn video chuyển đổi",
        "items": [
            "Đặt câu hỏi gây tò mò ngay giây đầu tiên",
            "Đưa con số cụ thể để tăng độ tin cậy",
            "Nhân bản nhiều biến thể Hook để thử nghiệm",
            "Kêu gọi hành động ngắn gọn, trực tiếp",
        ],
        "narration": "Bí quyết để đạt điểm giữ chân chín mươi sáu trên một trăm là mở đầu bằng con số cụ thể và chia thông điệp thành ma trận rõ ràng.",
        "duration": 7.0,
    },
    {
        "id": "t3_sc_3",
        "style": "warm_minimalist_bento",
        "badge": "03 · HIỆU QUẢ THỰC TẾ",
        "title": "TĂNG TRƯỞNG VƯỢT TRỘI VỚI EDITORIAL",
        "subtitle": "Phong cách tối giản ấm áp tạo cảm giác tin cậy ngay từ khung hình đầu tiên",
        "items": [
            "Tăng 4.2x thời lượng xem trung bình toàn bài",
            "Giữ chân 78.5% khán giả qua mốc 3 giây đầu",
            "Tiết kiệm 85% thời gian dựng đồ họa thủ công",
            "Đồng bộ nhận diện thương hiệu cao cấp 100%",
        ],
        "narration": "Phong cách đồ họa biên tập tối giản giúp tăng gấp bốn phẩy hai lần thời lượng xem trung bình và giữ chân gần tám mươi phần trăm người xem.",
        "duration": 7.5,
    },
    {
        "id": "t3_sc_4",
        "style": "kinetic_serif_quote",
        "badge": "04 · TƯ DUY CỐT LÕI",
        "title": "SỰ ĐƠN GIẢN LÀ ĐỈNH CAO MỚI",
        "subtitle": "Khán giả không cần hiệu ứng rối rắm, họ cần sự rõ ràng và cảm xúc chân thật",
        "items": [
            "Chắt lọc thông điệp cốt lõi",
            "Nhịp điệu thoáng đãng tinh tế",
            "Tập trung 100% vào giá trị",
        ],
        "narration": "Hãy nhớ rằng sự đơn giản chính là đỉnh cao. Khán giả không cần kỹ xảo cầu kỳ, họ chỉ cần hiểu rõ giá trị bạn mang lại.",
        "duration": 6.5,
    },
]


def _sanitize_scenes(scenes: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    valid_styles = tuple(TEST3_TEMPLATES.keys())
    clean: list[dict[str, Any]] = []
    for idx, s in enumerate(scenes or DEFAULT_TEST3_SCENES):
        sc = dict(s)
        st = sc.get("style")
        if st not in valid_styles:
            st = valid_styles[idx % len(valid_styles)]
        sc["style"] = st
        sc["id"] = str(sc.get("id") or f"t3_sc_{idx+1}")
        sc["badge"] = str(sc.get("badge") or f"0{idx+1} · PHÂN CẢNH {idx+1}").strip()
        sc["title"] = str(sc.get("title") or f"PHÂN CẢNH {idx+1}").strip()
        sc["subtitle"] = str(sc.get("subtitle") or "").strip()
        items_raw = sc.get("items") or []
        if isinstance(items_raw, str):
            items_raw = [x.strip() for x in items_raw.splitlines() if x.strip()]
        sc["items"] = [str(x).strip() for x in items_raw[:4] if str(x).strip()]
        sc["narration"] = str(sc.get("narration") or "").strip()
        sc["duration"] = max(2.5, min(30.0, float(sc.get("duration") or 6.0)))
        clean.append(sc)
    return clean


def score_hook_text(hook_text: str) -> dict[str, Any]:
    """Chấm điểm câu Hook 3s đầu (lấy cảm hứng từ hệ thống chấm điểm Amaiteam)."""
    text = hook_text.strip()
    if not text:
        return {"score": 50, "grade": "B", "word_count": 0, "matched_keywords": [], "feedback": "Vui lòng nhập câu Hook để AI phân tích."}

    words = text.split()
    word_count = len(words)
    score = 70

    if 6 <= word_count <= 18:
        score += 15
    elif word_count < 6:
        score -= 10
    else:
        score -= 8

    if re.search(r"\d+", text):
        score += 10

    power_keywords = [
        "sai lầm", "bí mật", "đừng", "cảnh báo", "tiết kiệm", "ngay lập tức",
        "lý do", "tại sao", "cách", "hướng dẫn", "chỉ cần", "mẹo", "thật ra",
        "không ngờ", "sự thật", "miễn phí", "công thức", "bí quyết", "ai ngờ"
    ]
    matched_kw = [kw for kw in power_keywords if kw in text.lower()]
    score += min(15, len(matched_kw) * 8)
    score = max(30, min(99, score))

    if score >= 85:
        grade = "A+"
        feedback = "Hook xuất sắc! Có tính gợi mở, kích hoạt tò mò và dễ giữ chân khán giả trong 3 giây đầu."
    elif score >= 75:
        grade = "A"
        feedback = "Hook tốt. Thêm 1 con số cụ thể hoặc từ hành động để đẩy điểm giữ chân cao hơn."
    else:
        grade = "B"
        feedback = "Hook hơi dài hoặc thiếu điểm nhấn. Hãy rút gọn còn dưới 15 từ và tập trung vào lợi ích lớn nhất."

    return {
        "score": score,
        "grade": grade,
        "word_count": word_count,
        "matched_keywords": matched_kw,
        "feedback": feedback
    }


def _extract_json_array(text: str) -> list[dict[str, Any]] | None:
    if not text:
        return None
    m = re.search(r"\[[\s\S]*\]", text)
    if not m:
        return None
    try:
        arr = json.loads(m.group(0))
        if isinstance(arr, list) and arr:
            return [x for x in arr if isinstance(x, dict)]
    except Exception:
        pass
    return None


def generate_test3_storyboard(idea: str, num_scenes: int = 4) -> dict[str, Any]:
    """
    Chuyển 1 ý tưởng / kịch bản dài thành danh sách nhiều phân cảnh nối tiếp cho Chế độ test 3,
    tự động xoay vòng 4 phong cách riêng của Test 3 và chấm điểm Hook mở đầu.
    """
    idea_clean = (idea or "").strip()
    num_scenes = max(3, min(8, int(num_scenes or 4)))
    if not idea_clean:
        scenes = [dict(s) for s in DEFAULT_TEST3_SCENES[:num_scenes]]
        hook_res = score_hook_text(scenes[0].get("narration") or scenes[0].get("title", ""))
        return {"scenes": scenes, "hook_score": hook_res}

    styles_cycle = [
        "editorial_clean_tech",
        "amaiteam_matrix_hook",
        "warm_minimalist_bento",
        "kinetic_serif_quote",
    ]

    # 1. Thử dùng AI Brain nếu có
    try:
        from gateway.brain import ollama
        m = ollama.model()
        if m:
            system = (
                "Bạn là biên kịch & đạo diễn video phong cách Editorial Clean chuyên nghiệp (phù hợp chia sẻ, thương hiệu, tuyển dụng, giáo dục).\n"
                f"Hãy chuyển nội dung người dùng thành ĐÚNG {num_scenes} phân cảnh nối tiếp nhau để làm 1 video ngắn hoàn chỉnh.\n"
                "NGUYÊN TẮC NỘI DUNG BẮT BUỘC:\n"
                "- Bám sát ĐÚNG ngữ cảnh chủ đề. TUYỆT ĐỐI KHÔNG bịa đặt ngành nghề hay con số ảo nếu người dùng không nêu (vd không tự bịa công ty tài chính/hoa hồng/phần trăm ảo); giữ văn phong chân thành, chuyên nghiệp, đúng chính tả ('THĂNG TIẾN').\n"
                "- Nếu người dùng nêu số lượng cụ thể (vd '5 điều', '3 bước', '7 bí quyết'), PHẢI đánh số rõ và trình bày ĐỦ tất cả các điểm đó xuyên suốt các phân cảnh.\n"
                "- Chọn style phù hợp ngữ cảnh: editorial_clean_tech=gọn gàng hiện đại, amaiteam_matrix_hook=bảng/ma trận liệt kê ý rõ ràng, warm_minimalist_bento=thẻ Bento giá trị nổi bật, kinetic_serif_quote=câu kết/trích dẫn tinh tế.\n"
                "Trả về DUY NHẤT một mảng JSON hợp lệ (không thêm chữ giải thích), mỗi phần tử gồm:\n"
                '- "style": chọn 1 trong ["editorial_clean_tech", "amaiteam_matrix_hook", "warm_minimalist_bento", "kinetic_serif_quote"]\n'
                '- "badge": nhãn ngắn viết hoa (vd: "01 · MỞ ĐẦU", "02 · ĐIỀU SỐ 1", ...)\n'
                '- "title": tiêu đề ngắn mạnh mẽ 4-9 từ\n'
                '- "subtitle": mô tả ngắn 8-16 từ\n'
                '- "items": mảng 3-4 ý phụ ngắn gọn thực tế sát chủ đề (KHÔNG ghi lặp "Điều 3:", "01." ở đầu mỗi item khi cả phân cảnh nói về đúng điều đó; chỉ ghi "Điều 1:", "Điều 2:" nếu gộp nhiều điều khác nhau trong 1 cảnh)\n'
                '- "narration": lời thoại tiếng Việt tự nhiên để giọng đọc AI đọc thành tiếng cho cảnh này (12-22 từ)\n'
            )
            prompt = f"Ý tưởng / Kịch bản gốc:\n{idea_clean}\n\nSố phân cảnh cần tạo: {num_scenes}"
            raw = ollama._chat(m, system, prompt, timeout=28.0, local_ok=True)
            parsed = _extract_json_array(raw)
            if parsed and len(parsed) >= 2:
                out: list[dict[str, Any]] = []
                for idx, sc in enumerate(parsed[:num_scenes]):
                    st = sc.get("style") if sc.get("style") in styles_cycle else styles_cycle[idx % len(styles_cycle)]
                    nar = str(sc.get("narration") or sc.get("subtitle") or sc.get("title") or "").strip()
                    word_cnt = max(6, len(nar.split()))
                    est_dur = round(max(4.0, min(14.0, word_cnt / 2.6 + 1.0)), 1)
                    items_raw = sc.get("items") or []
                    if not isinstance(items_raw, list):
                        items_raw = [str(items_raw)]
                    out.append({
                        "id": f"t3_sc_{idx+1}_{uuid.uuid4().hex[:4]}",
                        "style": st,
                        "badge": str(sc.get("badge") or f"0{idx+1} · PHÂN CẢNH {idx+1}").strip(),
                        "title": str(sc.get("title") or f"PHÂN CẢNH {idx+1}").strip(),
                        "subtitle": str(sc.get("subtitle") or "").strip(),
                        "items": [str(x).strip() for x in items_raw[:4] if str(x).strip()],
                        "narration": nar,
                        "duration": est_dur,
                    })
                hook_res = score_hook_text(out[0]["narration"] or out[0]["title"])
                return {"scenes": out, "hook_score": hook_res}
    except Exception:
        pass

    # 2. Fallback thông minh: tách theo câu / xuống dòng nếu chưa cấu hình AI Brain
    raw_chunks = [c.strip() for c in re.split(r"[\n\r]+|(?<=[.!?])\s+", idea_clean) if len(c.strip()) > 6]
    if len(raw_chunks) >= 2:
        scenes_out: list[dict[str, Any]] = []
        chunk_per_scene = max(1, (len(raw_chunks) + num_scenes - 1) // num_scenes)
        groups = [raw_chunks[i:i + chunk_per_scene] for i in range(0, len(raw_chunks), chunk_per_scene)]
        while len(groups) > num_scenes:
            groups[-2].extend(groups[-1])
            groups.pop()
        role_badges = ["01 · HOOK MỞ ĐẦU", "02 · CƠ CHẾ & MA TRẬN", "03 · HIỆU QUẢ THỰC TẾ", "04 · KẾT & HÀNH ĐỘNG"]
        for idx, grp in enumerate(groups):
            nar = " ".join(grp).strip()
            words = nar.split()
            title_txt = " ".join(words[:7]).upper()
            sub_txt = " ".join(words[:18]) + ("..." if len(words) > 18 else "")
            bullets = [g[:70] for g in grp[:4]]
            while len(bullets) < 3:
                bullets.append(f"Ý chính {len(bullets) + 1}: {title_txt[:40]}")
            est_dur = round(max(4.0, min(14.0, len(words) / 2.6 + 1.0)), 1)
            scenes_out.append({
                "id": f"t3_sc_{idx+1}_{uuid.uuid4().hex[:4]}",
                "style": styles_cycle[idx % len(styles_cycle)],
                "badge": role_badges[idx] if idx < len(role_badges) else f"0{idx+1} · PHÂN CẢNH {idx+1}",
                "title": title_txt,
                "subtitle": sub_txt,
                "items": bullets,
                "narration": nar,
                "duration": est_dur,
            })
        hook_res = score_hook_text(scenes_out[0]["narration"] or scenes_out[0]["title"])
        return {"scenes": scenes_out, "hook_score": hook_res}

    # 3. Nếu người dùng chỉ nhập 1 chủ đề ngắn -> mở rộng đúng ngữ cảnh (đủ số phân cảnh yêu cầu, không trùng lặp)
    topic_clean = idea_clean.rstrip(".!?")
    topic_short = " ".join(topic_clean.split()[:9]).upper()
    entity = re.sub(r"^(?:top\s*)?\d+\s*(?:điều|lý do|bước|cách|bí quyết|nguyên tắc|lợi ích|sai lầm|điểm)\s*(?:nên|cần|giúp|để|khi|về|vào|chọn|tại|của)?\s*", "", topic_clean, flags=re.IGNORECASE).strip() or topic_clean
    scenes_pool = [
        {
            "id": f"t3_sc_1_{uuid.uuid4().hex[:4]}",
            "style": "editorial_clean_tech",
            "badge": "01 · MỞ ĐẦU",
            "title": topic_short,
            "subtitle": f"Những điểm giá trị thực tế làm nên sức hút của {entity}",
            "items": [
                "Môi trường làm việc tôn trọng & minh bạch",
                "Cơ hội cọ xát thực tế để nâng trình nhanh",
                "Lộ trình phát triển rõ ràng theo năng lực",
            ],
            "narration": f"Nếu bạn đang tìm hiểu về {entity}, đây là những điểm cốt lõi giúp bạn đánh giá đúng và chọn nơi phù hợp.",
            "duration": 6.5,
        },
        {
            "id": f"t3_sc_2_{uuid.uuid4().hex[:4]}",
            "style": "amaiteam_matrix_hook",
            "badge": "02 · ĐIỀU 1 · VĂN HÓA",
            "title": "MÔI TRƯỜNG TÔN TRỌNG & CỞI MỞ",
            "subtitle": "Lắng nghe ý kiến mới và hỗ trợ đồng đội cùng phát triển",
            "items": [
                "Không bè phái, sẵn sàng chia sẻ kinh nghiệm",
                "Trao quyền chủ động cho người có năng lực",
                "Đánh giá công bằng dựa trên kết quả thực tế",
            ],
            "narration": "Điều đầu tiên là văn hóa tôn trọng và cởi mở, nơi mỗi cá nhân được lắng nghe và trao cơ hội thể hiện năng lực.",
            "duration": 6.5,
        },
        {
            "id": f"t3_sc_3_{uuid.uuid4().hex[:4]}",
            "style": "warm_minimalist_bento",
            "badge": "03 · ĐIỀU 2 · NĂNG LỰC",
            "title": "HỌC HỎI THỰC CHIẾN MỖI NGÀY",
            "subtitle": f"Rèn luyện kỹ năng chuyên môn qua những dự án thật tại {entity}",
            "items": [
                "Được dẫn dắt bài bản bởi người có kinh nghiệm",
                "Cọ xát quy trình chuẩn và bài toán thực tế",
                "Tăng tốc trưởng thành nghề nghiệp mỗi ngày",
            ],
            "narration": "Điều thứ hai là môi trường thực chiến giúp bạn vừa làm vừa học từ người đi trước để tiến bộ rõ rệt từng tháng.",
            "duration": 6.5,
        },
        {
            "id": f"t3_sc_4_{uuid.uuid4().hex[:4]}",
            "style": "editorial_clean_tech",
            "badge": "04 · ĐIỀU 3 · ĐÃI NGỘ",
            "title": "GHI NHẬN XỨNG ĐÁNG KẾT QUẢ",
            "subtitle": "Chế độ rõ ràng giúp người làm tốt nhận lại giá trị tương xứng",
            "items": [
                "Đánh giá minh bạch theo hiệu quả công việc",
                "Thưởng và phúc lợi gắn liền đóng góp thật",
                "Không phải chờ thâm niên mới được công nhận",
            ],
            "narration": "Điều thứ ba là sự minh bạch trong đãi ngộ, mọi nỗ lực tạo ra kết quả tốt đều được ghi nhận xứng đáng.",
            "duration": 6.0,
        },
        {
            "id": f"t3_sc_5_{uuid.uuid4().hex[:4]}",
            "style": "amaiteam_matrix_hook",
            "badge": "05 · ĐIỀU 4 · LỘ TRÌNH",
            "title": "LỘ TRÌNH THĂNG TIẾN RÕ RÀNG",
            "subtitle": "Chủ động hoạch định nấc thang phát triển dài hạn của bản thân",
            "items": [
                "Mục tiêu từng giai đoạn cụ thể, dễ theo dõi",
                "Cơ hội đảm nhận vị trí dẫn dắt khi đủ tầm",
                "Gắn bó đường dài không lo dậm chân tại chỗ",
            ],
            "narration": "Điều thứ tư là lộ trình thăng tiến rõ ràng để bạn nhìn thấy tương lai phát triển của mình trong một đến ba năm tới.",
            "duration": 6.5,
        },
        {
            "id": f"t3_sc_6_{uuid.uuid4().hex[:4]}",
            "style": "warm_minimalist_bento",
            "badge": "06 · ĐIỀU 5 · ĐỘI NGŨ",
            "title": "ĐỒNG ĐỘI TÍCH CỰC CÙNG TIẾN",
            "subtitle": f"Sát cánh cùng tập thể năng động và cùng chí hướng tại {entity}",
            "items": [
                "Đồng nghiệp nhiệt huyết, giữ năng lượng tích cực",
                "Quy trình phối hợp tinh gọn, ít rườm rà",
                "Phát huy tốt nhất thế mạnh của từng thành viên",
            ],
            "narration": "Và điều thứ năm là tập thể đồng đội tích cực cùng quy trình tinh gọn, giúp bạn giữ lửa làm việc mỗi ngày.",
            "duration": 6.5,
        },
        {
            "id": f"t3_sc_7_{uuid.uuid4().hex[:4]}",
            "style": "kinetic_serif_quote",
            "badge": "07 · KẾT & HÀNH ĐỘNG",
            "title": f"SẴN SÀNG TÌM HIỂU VỀ {entity.upper()}",
            "subtitle": "Chọn đúng môi trường phù hợp sẽ giúp bạn rút ngắn nhiều năm nỗ lực",
            "items": [
                "Tìm hiểu vị trí phù hợp với thế mạnh của bạn",
                "Chủ động gửi hồ sơ kết nối ngay hôm nay",
                "Lưu lại nội dung để tham khảo khi cần",
            ],
            "narration": f"Nếu bạn đang tìm một môi trường nghiêm túc để phát triển, đừng ngần ngại tìm hiểu cơ hội tại {entity} ngay hôm nay.",
            "duration": 6.0,
        },
    ]
    if num_scenes <= 4:
        scenes_out = [scenes_pool[0], scenes_pool[1], scenes_pool[2], scenes_pool[6]][:num_scenes]
    elif num_scenes == 5:
        scenes_out = [scenes_pool[0], scenes_pool[1], scenes_pool[2], scenes_pool[3], scenes_pool[6]]
    elif num_scenes == 7:
        scenes_out = scenes_pool[:7]
    else:
        extra = {
            "id": f"t3_sc_8_{uuid.uuid4().hex[:4]}",
            "style": "editorial_clean_tech",
            "badge": "08 · TỔNG KẾT",
            "title": "HÀNH TRÌNH SỰ NGHIỆP VỮNG CHẮC",
            "subtitle": f"Khởi đầu đúng đắn cùng tập thể phù hợp tại {entity}",
            "items": ["Vững chuyên môn mỗi ngày", "Rộng mở cơ hội đường dài", "Phát triển cùng đội ngũ chất lượng"],
            "narration": "Chọn đúng môi trường ngay từ đầu chính là lợi thế lớn nhất cho hành trình sự nghiệp của bạn.",
            "duration": 5.5,
        }
        scenes_out = scenes_pool[:7] + [extra]
    for si, sc in enumerate(scenes_out):
        suffix = str(sc.get("badge") or "").split("·", 1)[-1].strip() or f"PHÂN CẢNH {si+1}"
        sc["badge"] = f"0{si+1} · {suffix}"
    hook_res = score_hook_text(scenes_out[0]["narration"])
    return {"scenes": scenes_out, "hook_score": hook_res}


def _highlight_editorial_title(title_raw: str) -> str:
    """Tách 1-2 từ cuối thành <span class='test3-highlight'> để quét bút dạ quang."""
    words = title_raw.strip().split()
    if len(words) <= 2:
        return f'<span class="test3-highlight">{_esc(title_raw)}</span>'
    split_at = max(1, len(words) - 2)
    head = _esc(" ".join(words[:split_at]))
    tail = _esc(" ".join(words[split_at:]))
    return f'{head} <span class="test3-highlight">{tail}</span>'


def _render_single_test3_scene_body(
    sc: dict[str, Any],
    accent: str,
    compact: bool,
) -> str:
    """Sinh HTML bên trong 1 phân cảnh thuộc Test 3 theo 4 phong cách khác biệt."""
    template_id = sc.get("style", "editorial_clean_tech")
    raw_title = str(sc.get("title") or "")
    raw_sub = str(sc.get("subtitle") or "")
    badge = _esc(str(sc.get("badge") or ""))
    raw_items = [str(x).strip() for x in (sc.get("items") or []) if str(x).strip()][:4]
    meta = TEST3_TEMPLATES.get(template_id, TEST3_TEMPLATES["editorial_clean_tech"])
    while len(raw_items) < 2:
        raw_items.append(meta["default_items"][len(raw_items)])

    if template_id == "amaiteam_matrix_hook":
        tags = ["HOOK · 3S", "BODY · B-ROLL", "VOICE · AI", "CTA · ACTION"]
        matrix_cells = ""
        for i, item in enumerate(raw_items):
            delay = 0.55 + i * 0.22
            matrix_cells += f"""
            <div class="am-cell" style="animation-delay: {delay:.2f}s;">
                <div class="am-cell-top">
                    <span class="am-tag">{tags[i % len(tags)]}</span>
                    <span class="am-var">VAR #{i+1}</span>
                </div>
                <div class="am-cell-txt">{_esc(item)}</div>
            </div>"""

        return f"""
        <div class="am-header">
            <div class="am-gauge-wrap">
                <svg viewBox="0 0 120 120" class="am-gauge">
                    <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="10"/>
                    <circle cx="60" cy="60" r="50" fill="none" stroke="{accent}" stroke-width="10" stroke-linecap="round"
                        stroke-dasharray="314" stroke-dashoffset="314" transform="rotate(-90 60 60)" class="am-gauge-fill"/>
                </svg>
                <div class="am-gauge-val"><b>96</b><small>SCORE</small></div>
            </div>
            <div class="am-head-copy">
                <div class="test3-badge-pill am-pill"><span class="test3-badge-dot"></span><span>{badge}</span></div>
                <h1 class="am-title">{_esc(raw_title)}</h1>
                <p class="am-sub">{_esc(raw_sub)}</p>
            </div>
        </div>
        <div class="am-matrix-label">
            <span>A/B VARIATION MATRIX · 4×4 COMBINATION</span>
            <span class="am-pulse-pill">● AUTO-SCORING ACTIVE</span>
        </div>
        <div class="am-grid">{matrix_cells}</div>"""

    if template_id == "warm_minimalist_bento":
        bento_tiles = ""
        anims = ["bentoFromLeft", "bentoFromRight", "bentoFromUp", "bentoFromScale"]
        pcts = [92, 79, 85, 100]
        for i, item in enumerate(raw_items):
            delay = 0.50 + i * 0.22
            m = re.search(r"(\d+[.,]?\d*\s*[%xX+kK]?)", item)
            kpi = m.group(1).strip() if m else f"0{i+1}"
            w_pct: float = pcts[i % len(pcts)]
            if "%" in kpi:
                try:
                    w_pct = max(15.0, min(100.0, float(kpi.replace("%", "").replace(",", ".").strip())))
                except Exception:
                    pass
            bento_tiles += f"""
            <div class="wb-tile" style="animation-name: {anims[i % len(anims)]}; animation-delay: {delay:.2f}s;">
                <div class="wb-tile-top">
                    <span class="wb-kpi">{_esc(kpi)}</span>
                    <span class="wb-idx">0{i+1}</span>
                </div>
                <div class="wb-txt">{_esc(item)}</div>
                <div class="wb-bar-bg"><div class="wb-bar-fill" style="--target-w: {w_pct:.1f}%; animation-delay: {delay + 0.30:.2f}s;"></div></div>
            </div>"""

        return f"""
        <div class="wb-hero">
            <div class="test3-badge-pill"><span class="test3-badge-dot"></span><span>{badge}</span></div>
            <h1 class="wb-title">{_highlight_editorial_title(raw_title)}</h1>
            <p class="wb-sub">{_esc(raw_sub)}</p>
        </div>
        <div class="wb-grid">{bento_tiles}</div>"""

    if template_id == "kinetic_serif_quote":
        words_list = raw_title.split()
        words_html = ""
        for idx, wd in enumerate(words_list):
            d = 0.18 + idx * 0.12
            em_cls = " k-em" if idx >= max(1, len(words_list) - 2) else ""
            words_html += f'<span class="k-word{em_cls}" style="animation-delay: {d:.2f}s;">{_esc(wd)}</span> '

        chips_html = ""
        for i, item in enumerate(raw_items):
            delay = 0.95 + i * 0.18
            chips_html += f'<div class="kq-chip" style="animation-delay: {delay:.2f}s;"><span class="kq-dot"></span>{_esc(item)}</div>'

        return f"""
        <div class="kq-stage">
            <div class="test3-badge-pill"><span class="test3-badge-dot"></span><span>{badge}</span></div>
            <div class="kq-quote-mark">“</div>
            <h1 class="kq-title">{words_html}</h1>
            <div class="kq-rule"></div>
            <p class="kq-sub">{_esc(raw_sub)}</p>
            <div class="kq-chips">{chips_html}</div>
        </div>"""

    # Default: editorial_clean_tech
    items_html = ""
    for i, item in enumerate(raw_items):
        delay = 0.55 + i * 0.24
        items_html += f"""
        <div class="test3-feature-card" style="animation-delay: {delay:.2f}s;">
            <div class="test3-feature-dot">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="{accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
            </div>
            <div class="test3-feature-text">{_esc(item)}</div>
        </div>"""

    return f"""
    <div class="ed-masthead">
        <span>EDITORIAL · CLEAN TECH</span>
        <span class="ed-line"></span>
        <span>TEST 3</span>
    </div>
    <div class="test3-badge-pill"><span class="test3-badge-dot"></span><span>{badge}</span></div>
    <h1 class="test3-title">{_highlight_editorial_title(raw_title)}</h1>
    <div class="ed-divider"></div>
    <p class="test3-sub">{_esc(raw_sub)}</p>
    <div class="test3-cards-list">{items_html}</div>"""


def _estimate_weighted_word_times(words: list[str], span_ms: int, start_ms: int = 0) -> list[list[int]]:
    """Phân bổ thời gian từng từ theo độ dài âm tiết & dấu ngắt câu."""
    if not words:
        return []
    weights = []
    for w in words:
        base = max(2.2, len(re.sub(r"[^\w]", "", w)) * 0.85 + 1.4)
        if w.endswith((",", ";", ":")):
            base += 2.2
        elif w.endswith((".", "!", "?")):
            base += 3.2
        weights.append(base)
    tot_w = max(1.0, sum(weights))
    out: list[list[int]] = []
    cur = float(start_ms)
    for w, wt in zip(words, weights):
        dur = (wt / tot_w) * max(300, span_ms)
        out.append([int(round(cur)), int(round(cur + dur))])
        cur += dur
    return out


def build_test3_storyboard_html(
    scenes: list[dict[str, Any]],
    accent_color: str = "#3EA7DA",
    bg_color: str = "#F6F4EE",
    text_color: str = "#1A1A1A",
    aspect: str = "9:16",
    auto_play: bool = True,
) -> str:
    """Tạo trình phát HTML5/CSS3 đa phân cảnh hoàn chỉnh cho Chế độ test 3 (kèm phụ đề khớp từng từ & thanh tiến trình)."""
    clean_scenes = _sanitize_scenes(scenes)
    accent = accent_color.strip() or "#3EA7DA"
    bg = bg_color.strip() or "#F6F4EE"
    fg = text_color.strip() or "#1A1A1A"

    bg_low = bg.lower().lstrip("#")
    is_dark = bg_low in ("0b1120", "0c0a09", "060d1a", "120b04", "07130f", "0c071a", "0f172a", "1e1b4b") or (
        len(bg_low) == 6 and (int(bg_low[0:2], 16) * 0.299 + int(bg_low[2:4], 16) * 0.587 + int(bg_low[4:6], 16) * 0.114) < 128
    )

    if aspect == "16:9":
        w, h = 1920, 1080
    elif aspect == "1:1":
        w, h = 1080, 1080
    else:
        w, h = 1080, 1920
    compact = (aspect == "16:9")

    card_bg = "rgba(255, 255, 255, 0.80)" if not is_dark else "rgba(15, 23, 42, 0.80)"
    card_border = "rgba(30, 41, 59, 0.10)" if not is_dark else "rgba(255, 255, 255, 0.12)"
    card_shadow = "0 18px 38px -14px rgba(0, 0, 0, 0.08), 0 0 1px rgba(0,0,0,0.08)" if not is_dark else "0 24px 48px -14px rgba(0, 0, 0, 0.55)"
    highlighter_bg = f"{accent}38"
    sub_fg = "rgba(26, 26, 26, 0.68)" if not is_dark else "rgba(248, 250, 252, 0.72)"
    cap_bg = "rgba(255, 255, 255, 0.92)" if not is_dark else "rgba(10, 15, 28, 0.90)"
    cap_text = "#1E293B" if not is_dark else "#F8FAFC"
    cap_dim = "rgba(30, 41, 59, 0.45)" if not is_dark else "rgba(248, 250, 252, 0.48)"

    timeline: list[dict[str, Any]] = []
    cur_ms = 0.0
    scenes_html = ""
    seg_bars_html = ""

    for idx, sc in enumerate(clean_scenes):
        dur_ms = max(2000.0, float(sc.get("duration") or 6.0) * 1000.0)
        nar = str(sc.get("narration") or "").strip()
        words = nar.split() if nar else []
        raw_wt = sc.get("word_times")
        if isinstance(raw_wt, list) and len(raw_wt) == len(words):
            word_times = raw_wt
        else:
            word_times = _estimate_weighted_word_times(words, int(round(dur_ms * 0.90)), start_ms=60)

        t_info = {
            "idx": idx,
            "start_ms": round(cur_ms, 2),
            "end_ms": round(cur_ms + dur_ms, 2),
            "dur_ms": round(dur_ms, 2),
            "words": words,
            "word_times": word_times,
        }
        timeline.append(t_info)
        cur_ms += dur_ms

        seg_bars_html += f'<div class="seg-track" style="flex: {t_info["dur_ms"]};"><div class="seg-fill" id="segFill_{idx}"></div></div>'
        inner_html = _render_single_test3_scene_body(sc, accent, compact)
        scenes_html += f"""
        <section class="t3-scene" id="scene_{idx}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="test3-container">{inner_html}</div>
        </section>"""

    total_ms = max(1000.0, cur_ms)
    timeline_json = json.dumps(timeline, ensure_ascii=False)
    auto_play_js = "true" if auto_play else "false"
    pad_scene = "70px 80px 135px" if compact else "110px 64px 200px"
    cap_bottom = 42 if compact else 88
    cap_size = 28 if compact else 32

    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width={w}, height={h}">
<title>Chế độ test 3 · Multi-Scene Editorial Studio</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Playfair+Display:ital,wght@0,600;0,700;1,600;1,700&family=Lora:ital,wght@0,500;0,600;1,500&display=swap" rel="stylesheet">
<style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; -webkit-font-smoothing: antialiased; }}
    html, body {{
        width: 100%; height: 100%; background-color: {bg}; color: {fg};
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        overflow: hidden; display: flex; justify-content: center; align-items: center;
    }}
    .test3-canvas {{
        width: {w}px; height: {h}px; flex-shrink: 0;
        background-color: {bg}; color: {fg}; overflow: hidden; position: relative;
        font-variant-numeric: lining-nums tabular-nums;
        font-feature-settings: "lnum" 1, "tnum" 1;
    }}
    .test3-canvas::before {{
        content: ""; position: absolute; inset: 0;
        background-image: radial-gradient(rgba(0, 0, 0, {('0.035' if not is_dark else '0.14')}) 1px, transparent 0);
        background-size: 24px 24px; pointer-events: none; z-index: 1;
    }}
    .test3-ambient-glow {{
        position: absolute; width: 640px; height: 640px; border-radius: 50%;
        background: radial-gradient(circle, {accent}20 0%, transparent 70%);
        top: 12%; left: 50%; transform: translateX(-50%); pointer-events: none; z-index: 0; filter: blur(80px);
        animation: pulseGlow 6s ease-in-out infinite alternate;
    }}

    /* Segmented Editorial Progress Header */
    .story-header {{
        position: absolute; top: 26px; left: 56px; right: 56px; z-index: 30;
        display: flex; flex-direction: column; gap: 10px;
    }}
    .seg-row {{ display: flex; gap: 8px; width: 100%; }}
    .seg-track {{ height: 5px; border-radius: 99px; background: {card_border}; overflow: hidden; }}
    .seg-fill {{ height: 100%; width: 0%; background: {accent}; }}
    .story-meta {{
        display: flex; justify-content: space-between; align-items: center;
        font-size: 14px; font-weight: 700; color: {sub_fg}; letter-spacing: 0.08em;
    }}

    .t3-scene {{
        position: absolute; inset: 0; padding: {pad_scene};
        display: flex; flex-direction: column; justify-content: center; align-items: center;
        pointer-events: none;
    }}
    .test3-container {{
        width: 100%; max-width: {('1640px' if compact else '940px')};
        position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; text-align: center;
    }}
    .test3-badge-pill {{
        display: inline-flex; align-items: center; gap: 10px; padding: 8px 20px;
        background: {('rgba(255,255,255,0.88)' if not is_dark else 'rgba(30,41,59,0.88)')};
        border: 1px solid {accent}44; border-radius: 999px;
        font-size: 17px; font-weight: 700; letter-spacing: 1.4px; text-transform: uppercase; color: {accent};
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.05); margin-bottom: {('14px' if compact else '22px')};
        animation: floatInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) both;
    }}
    .test3-badge-dot {{ width: 9px; height: 9px; border-radius: 50%; background-color: {accent}; box-shadow: 0 0 10px {accent}; }}

    /* === 1. EDITORIAL CLEAN TECH === */
    .ed-masthead {{
        width: 100%; display: flex; align-items: center; gap: 16px; margin-bottom: 18px;
        font-size: 14px; font-weight: 700; letter-spacing: 0.2em; color: {sub_fg};
        animation: floatInUp 0.5s ease both;
    }}
    .ed-line {{ flex: 1; height: 1px; background: {card_border}; transform-origin: left center; animation: expandHighlighter 0.8s ease 0.15s both; }}
    .test3-title {{
        font-family: 'Playfair Display', 'Lora', Georgia, serif;
        font-size: {('50px' if compact else '60px')}; font-weight: 700; line-height: 1.15; letter-spacing: -0.5px;
        margin-bottom: 14px; color: {fg}; animation: floatInUp 0.7s cubic-bezier(0.16, 1, 0.3, 1) 0.1s both;
    }}
    .test3-highlight {{ position: relative; display: inline-block; font-style: italic; color: {accent}; padding: 0 10px; z-index: 1; }}
    .test3-highlight::after {{
        content: ""; position: absolute; left: 0; bottom: 6px; width: 100%; height: 16px;
        background: {highlighter_bg}; border-radius: 6px; z-index: -1; transform-origin: left center;
        animation: expandHighlighter 0.75s cubic-bezier(0.16, 1, 0.3, 1) 0.45s both;
    }}
    .ed-divider {{ width: 110px; height: 4px; border-radius: 99px; background: {accent}; margin-bottom: 14px; transform-origin: center; animation: expandHighlighter 0.6s ease 0.35s both; }}
    .test3-sub {{ font-size: {('20px' if compact else '23px')}; line-height: 1.45; color: {sub_fg}; max-width: 820px; margin-bottom: {('20px' if compact else '30px')}; animation: floatInUp 0.7s cubic-bezier(0.16, 1, 0.3, 1) 0.22s both; }}
    .test3-cards-list {{ width: 100%; display: flex; flex-direction: column; gap: 12px; }}
    .test3-feature-card {{
        background: {card_bg}; border: 1px solid {card_border}; border-radius: 18px; padding: {('14px 22px' if compact else '18px 24px')};
        display: flex; align-items: center; gap: 16px; text-align: left; backdrop-filter: blur(16px); box-shadow: {card_shadow};
        animation: cardSlideIn 0.65s cubic-bezier(0.16, 1, 0.3, 1) both;
    }}
    .test3-feature-dot {{ width: 40px; height: 40px; min-width: 40px; border-radius: 12px; background: {accent}1A; display: flex; align-items: center; justify-content: center; }}
    .test3-feature-text {{ font-size: {('19px' if compact else '21px')}; font-weight: 500; color: {fg}; line-height: 1.38; }}

    /* === 2. AMAITEAM CONTENT FACTORY & GAUGE === */
    .am-header {{ width: 100%; display: flex; align-items: center; gap: 26px; text-align: left; margin-bottom: 20px; }}
    .am-gauge-wrap {{ position: relative; width: 140px; height: 140px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; animation: popSpring 0.65s ease 0.15s both; }}
    .am-gauge {{ width: 100%; height: 100%; }}
    .am-gauge-fill {{ animation: gaugeSweep 1.1s cubic-bezier(0.16, 1, 0.3, 1) 0.3s forwards; }}
    .am-gauge-val {{ position: absolute; display: flex; flex-direction: column; align-items: center; line-height: 1; }}
    .am-gauge-val b {{ font-size: 38px; font-weight: 800; color: {accent}; }}
    .am-gauge-val small {{ font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: {sub_fg}; margin-top: 4px; }}
    .am-head-copy {{ flex: 1; display: flex; flex-direction: column; align-items: flex-start; }}
    .am-pill {{ margin-bottom: 10px; }}
    .am-title {{ font-size: {('38px' if compact else '45px')}; font-weight: 800; line-height: 1.15; color: {fg}; margin-bottom: 8px; animation: floatInUp 0.65s ease 0.15s both; }}
    .am-sub {{ font-size: 19px; line-height: 1.42; color: {sub_fg}; animation: floatInUp 0.65s ease 0.28s both; }}
    .am-matrix-label {{
        width: 100%; display: flex; justify-content: space-between; align-items: center;
        font-size: 13px; font-weight: 800; letter-spacing: 0.1em; color: {sub_fg};
        padding: 10px 0; border-top: 1px solid {card_border}; border-bottom: 1px solid {card_border}; margin-bottom: 16px;
    }}
    .am-pulse-pill {{ color: #10B981; }}
    .am-grid {{ width: 100%; display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; text-align: left; }}
    .am-cell {{
        background: {card_bg}; border: 1.5px solid {accent}44; border-radius: 18px; padding: 20px;
        box-shadow: {card_shadow}; animation: cellIlluminate 0.65s cubic-bezier(0.16, 1, 0.3, 1) both;
    }}
    .am-cell-top {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }}
    .am-tag {{ font-size: 12px; font-weight: 800; color: {accent}; background: {accent}22; padding: 4px 10px; border-radius: 6px; }}
    .am-var {{ font-size: 12px; font-weight: 700; color: {sub_fg}; }}
    .am-cell-txt {{ font-size: {('19px' if compact else '21px')}; font-weight: 600; color: {fg}; line-height: 1.38; }}

    /* === 3. WARM MINIMALIST BENTO === */
    .wb-hero {{
        width: 100%; background: {card_bg}; border: 1px solid {card_border}; border-radius: 22px;
        padding: {('20px 28px' if compact else '28px 32px')}; margin-bottom: 18px; box-shadow: {card_shadow};
        animation: popSpring 0.65s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both;
    }}
    .wb-title {{ font-family: 'Playfair Display', Georgia, serif; font-size: {('42px' if compact else '50px')}; font-weight: 700; line-height: 1.15; margin-bottom: 10px; color: {fg}; }}
    .wb-sub {{ font-size: 20px; color: {sub_fg}; line-height: 1.42; }}
    .wb-grid {{ width: 100%; display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; text-align: left; }}
    .wb-tile {{
        background: {card_bg}; border: 1px solid {card_border}; border-radius: 18px; padding: 20px; box-shadow: {card_shadow};
        display: flex; flex-direction: column; justify-content: space-between; gap: 12px;
        animation-duration: 0.65s; animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1); animation-fill-mode: both;
    }}
    .wb-tile-top {{ display: flex; justify-content: space-between; align-items: baseline; }}
    .wb-kpi {{
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 40px; font-weight: 800; color: {accent}; line-height: 1;
        letter-spacing: -0.02em; font-variant-numeric: lining-nums tabular-nums;
        font-feature-settings: "lnum" 1, "tnum" 1;
    }}
    .wb-idx {{ font-size: 13px; font-weight: 700; color: {sub_fg}; opacity: 0.65; }}
    .wb-txt {{ font-size: {('18px' if compact else '20px')}; font-weight: 600; color: {fg}; line-height: 1.35; }}
    .wb-bar-bg {{ width: 100%; height: 8px; border-radius: 99px; background: {accent}22; overflow: hidden; }}
    .wb-bar-fill {{ height: 100%; border-radius: 99px; background: {accent}; animation: wbBarGrow 0.8s cubic-bezier(0.16, 1, 0.3, 1) both; }}

    /* === 4. KINETIC SERIF QUOTE === */
    .kq-stage {{ width: 100%; display: flex; flex-direction: column; align-items: center; }}
    .kq-quote-mark {{
        font-family: 'Playfair Display', Georgia, serif; font-size: 100px; line-height: 0.7; color: {accent}; opacity: 0.35;
        margin-bottom: 10px; animation: popSpring 0.55s ease 0.08s both;
    }}
    .kq-title {{
        font-family: 'Playfair Display', Georgia, serif; font-size: {('54px' if compact else '66px')};
        font-weight: 700; line-height: 1.16; color: {fg}; margin-bottom: 20px; max-width: 920px;
    }}
    .k-word {{ display: inline-block; animation: wordKinetic 0.5s cubic-bezier(0.22, 1.35, 0.36, 1) both; }}
    .k-word.k-em {{ font-style: italic; color: {accent}; }}
    .kq-rule {{ width: 200px; height: 5px; border-radius: 99px; background: linear-gradient(90deg, transparent, {accent}, transparent); margin-bottom: 18px; animation: expandHighlighter 0.7s ease 0.65s both; }}
    .kq-sub {{ font-size: {('22px' if compact else '26px')}; font-style: italic; font-family: 'Lora', serif; color: {sub_fg}; max-width: 820px; line-height: 1.48; margin-bottom: 28px; animation: floatInUp 0.65s ease 0.75s both; }}
    .kq-chips {{ display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; max-width: 900px; }}
    .kq-chip {{
        display: inline-flex; align-items: center; gap: 10px; padding: 10px 20px; border-radius: 999px;
        background: {card_bg}; border: 1px solid {accent}44; box-shadow: {card_shadow};
        font-size: 18px; font-weight: 600; color: {fg}; animation: popSpring 0.55s cubic-bezier(0.22, 1.35, 0.36, 1) both;
    }}
    .kq-dot {{ width: 8px; height: 8px; border-radius: 50%; background: {accent}; }}

    /* Editorial Word-Synced Captions */
    .caption-bar {{
        position: absolute; left: 52px; right: 52px; bottom: {cap_bottom}px; z-index: 35;
        display: flex; justify-content: center; pointer-events: none;
    }}
    .caption-pill {{
        background: {cap_bg}; border: 1.5px solid {accent}44;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
        border-radius: 16px; padding: 14px 26px; max-width: 94%; text-align: center;
        font-size: {cap_size}px; font-weight: 700; line-height: 1.36; color: {cap_text};
        backdrop-filter: blur(12px);
    }}
    .cap-word {{ display: inline-block; margin: 0 4px; color: {cap_dim}; transition: color 0.1s ease, transform 0.1s ease; }}
    .cap-word.done {{ color: {cap_text}; }}
    .cap-word.now {{ color: {accent}; transform: scale(1.06); }}

    @keyframes pulseGlow {{ 0% {{ transform: translateX(-50%) scale(0.9); opacity: 0.6; }} 100% {{ transform: translateX(-50%) scale(1.15); opacity: 0.95; }} }}
    @keyframes expandHighlighter {{ from {{ transform: scaleX(0); }} to {{ transform: scaleX(1); }} }}
    @keyframes floatInUp {{ from {{ opacity: 0; transform: translateY(28px); }} to {{ opacity: 1; transform: translateY(0); }} }}
    @keyframes cardSlideIn {{ from {{ opacity: 0; transform: translateY(24px) scale(0.97); }} to {{ opacity: 1; transform: translateY(0) scale(1); }} }}
    @keyframes gaugeSweep {{ to {{ stroke-dashoffset: 14; }} }}
    @keyframes popSpring {{ from {{ opacity: 0; transform: scale(0.84) translateY(18px); }} to {{ opacity: 1; transform: scale(1) translateY(0); }} }}
    @keyframes cellIlluminate {{ from {{ opacity: 0; transform: perspective(900px) rotateX(14deg) translateY(22px); }} to {{ opacity: 1; transform: perspective(900px) rotateX(0deg) translateY(0); }} }}
    @keyframes bentoFromLeft {{ from {{ opacity: 0; transform: translateX(-48px); }} to {{ opacity: 1; transform: translateX(0); }} }}
    @keyframes bentoFromRight {{ from {{ opacity: 0; transform: translateX(48px); }} to {{ opacity: 1; transform: translateX(0); }} }}
    @keyframes bentoFromUp {{ from {{ opacity: 0; transform: translateY(44px); }} to {{ opacity: 1; transform: translateY(0); }} }}
    @keyframes bentoFromScale {{ from {{ opacity: 0; transform: scale(0.82); }} to {{ opacity: 1; transform: scale(1); }} }}
    @keyframes wbBarGrow {{ from {{ width: 0%; }} to {{ width: var(--target-w, 85%); }} }}
    @keyframes wordKinetic {{ from {{ opacity: 0; transform: translateY(28px) scale(1.18); filter: blur(6px); }} to {{ opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }} }}
</style>
</head>
<body>
<div class="test3-canvas" id="test3Canvas">
    <div class="test3-ambient-glow"></div>
    <div class="story-header">
        <div class="seg-row">{seg_bars_html}</div>
        <div class="story-meta">
            <span id="sceneCounter">SCENE 1 / {len(clean_scenes)}</span>
            <span id="timeCounter">00:00 / 00:00</span>
        </div>
    </div>

    {scenes_html}

    <div class="caption-bar" id="captionBar" style="display: none;">
        <div class="caption-pill" id="captionPill"></div>
    </div>
</div>

<script>
(function() {{
    const W = {w}, H = {h};
    const TIMELINE = {timeline_json};
    const TOTAL_MS = {total_ms:.2f};
    const qsT = new URLSearchParams(window.location.search).get('t');
    let playing = qsT === null ? {auto_play_js} : false;
    let externalClock = false;
    let rafId = null;
    let playStartTs = null;
    let startOffsetMs = 0;
    let currentMs = 0;
    let lastActiveIdx = 0;
    let lastNotifyTs = 0;

    function fitCanvas() {{
        const c = document.getElementById('test3Canvas');
        if (!c) return;
        const s = Math.min(window.innerWidth / W, window.innerHeight / H);
        c.style.transform = 'scale(' + s + ')';
        c.style.transformOrigin = 'center center';
    }}
    window.addEventListener('resize', fitCanvas);
    fitCanvas();

    function fmtSec(ms) {{
        const sec = Math.max(0, Math.floor(ms / 1000));
        const m = Math.floor(sec / 60), s = sec % 60;
        return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }}

    let lastCaptionKey = '';
    function renderCaption(sceneInfo, localMs, localP) {{
        const bar = document.getElementById('captionBar');
        const pill = document.getElementById('captionPill');
        if (!sceneInfo.words || sceneInfo.words.length === 0) {{
            bar.style.display = 'none';
            return;
        }}
        bar.style.display = 'flex';
        const words = sceneInfo.words;
        let activeWord = 0;
        if (sceneInfo.word_times && sceneInfo.word_times.length === words.length) {{
            for (let i = 0; i < words.length; i++) {{
                if (localMs >= sceneInfo.word_times[i][0]) activeWord = i;
            }}
        }} else {{
            activeWord = Math.min(words.length - 1, Math.floor(Math.min(1, localP / 0.90) * words.length));
        }}

        const CHUNK = 6;
        const pageIdx = Math.floor(activeWord / CHUNK);
        const startWi = pageIdx * CHUNK;
        const pageWords = words.slice(startWi, startWi + CHUNK);
        const capKey = sceneInfo.idx + ':' + pageIdx;
        if (lastCaptionKey !== capKey) {{
            pill.innerHTML = pageWords.map((w, i) => '<span class="cap-word" data-wi="' + i + '">' + w.replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</span>').join(' ');
            lastCaptionKey = capKey;
        }}
        const localActive = activeWord - startWi;
        const spans = pill.children;
        for (let i = 0; i < spans.length; i++) {{
            if (i < localActive) spans[i].className = 'cap-word done';
            else if (i === localActive) spans[i].className = 'cap-word now';
            else spans[i].className = 'cap-word';
        }}
    }}

    function notifyParent(force) {{
        const now = performance.now();
        if (!force && now - lastNotifyTs < 80) return;
        lastNotifyTs = now;
        try {{
            if (window.parent && window.parent !== window) {{
                window.parent.postMessage({{
                    type: 'test3-player',
                    currentMs: currentMs,
                    totalMs: TOTAL_MS,
                    playing: playing,
                    sceneIdx: lastActiveIdx
                }}, '*');
            }}
        }} catch (e) {{}}
    }}

    window.__seekTo = function(globalMs) {{
        const t = Math.max(0, Math.min(TOTAL_MS - 1, Number(globalMs) || 0));
        let active = TIMELINE[TIMELINE.length - 1];
        for (let i = 0; i < TIMELINE.length; i++) {{
            const s = TIMELINE[i];
            const fill = document.getElementById('segFill_' + i);
            if (t >= s.end_ms) {{
                if (fill) fill.style.width = '100%';
            }} else if (t >= s.start_ms) {{
                active = s;
                if (fill) fill.style.width = (((t - s.start_ms) / s.dur_ms) * 100).toFixed(2) + '%';
            }} else {{
                if (fill) fill.style.width = '0%';
            }}
        }}

        const localMs = Math.max(0, t - active.start_ms);
        const localP = Math.max(0, Math.min(1, localMs / active.dur_ms));
        const transP = Math.min(1, localMs / 240);
        const ease = 1 - Math.pow(1 - transP, 3);

        for (let i = 0; i < TIMELINE.length; i++) {{
            const el = document.getElementById('scene_' + i);
            if (!el) continue;
            if (i === active.idx) {{
                el.style.opacity = String((0.35 + 0.65 * ease).toFixed(3));
                el.style.transform = 'translateY(' + ((1 - ease) * 18).toFixed(1) + 'px) scale(' + (0.985 + ease * 0.015).toFixed(4) + ')';
                el.style.zIndex = '10';
                if (el.getAnimations) {{
                    const anims = el.getAnimations({{ subtree: true }});
                    for (let k = 0; k < anims.length; k++) {{
                        try {{ anims[k].pause(); anims[k].currentTime = localMs; }} catch (e) {{}}
                    }}
                }}
            }} else {{
                el.style.opacity = '0';
                el.style.zIndex = '1';
            }}
        }}

        const globals = document.querySelectorAll('.test3-ambient-glow');
        for (let g = 0; g < globals.length; g++) {{
            if (globals[g].getAnimations) {{
                const ga = globals[g].getAnimations();
                for (let k = 0; k < ga.length; k++) {{
                    try {{ ga[k].pause(); ga[k].currentTime = t; }} catch (e) {{}}
                }}
            }}
        }}

        document.getElementById('sceneCounter').textContent = 'SCENE ' + (active.idx + 1) + ' / ' + TIMELINE.length;
        document.getElementById('timeCounter').textContent = fmtSec(t) + ' / ' + fmtSec(TOTAL_MS);
        renderCaption(active, localMs, localP);
        currentMs = t;
        lastActiveIdx = active.idx;
        notifyParent(false);
        return active.idx;
    }};

    window.__stopAutoPlay = function() {{
        playing = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
    }};

    window.__scrubTo = function(ms) {{
        const clamped = Math.max(0, Math.min(TOTAL_MS - 1, Number(ms) || 0));
        startOffsetMs = clamped;
        playStartTs = performance.now();
        window.__seekTo(clamped);
        notifyParent(true);
    }};

    window.__setExternalClock = function(on) {{
        externalClock = Boolean(on);
        if (externalClock && rafId) {{
            cancelAnimationFrame(rafId);
            rafId = null;
        }} else if (!externalClock && playing && !rafId) {{
            startOffsetMs = currentMs;
            playStartTs = performance.now();
            rafId = requestAnimationFrame(tick);
        }}
    }};

    window.__getCurrentMs = function() {{
        return currentMs;
    }};

    window.__togglePlay = function() {{
        if (playing) {{
            playing = false;
            startOffsetMs = currentMs;
            if (rafId) cancelAnimationFrame(rafId);
            rafId = null;
        }} else {{
            playing = true;
            startOffsetMs = currentMs;
            playStartTs = performance.now();
            if (!externalClock) rafId = requestAnimationFrame(tick);
        }}
        notifyParent(true);
        return playing;
    }};

    window.__setPlay = function(wantPlay) {{
        if (Boolean(wantPlay) !== playing) return window.__togglePlay();
        return playing;
    }};

    window.__jumpScene = function(idx) {{
        const s = TIMELINE[Math.max(0, Math.min(TIMELINE.length - 1, idx))];
        startOffsetMs = s.start_ms;
        playStartTs = performance.now();
        window.__seekTo(s.start_ms);
        notifyParent(true);
    }};

    function tick(now) {{
        if (!playing || externalClock) return;
        if (playStartTs === null) playStartTs = now;
        const elapsed = (startOffsetMs + (now - playStartTs)) % TOTAL_MS;
        window.__seekTo(elapsed);
        rafId = requestAnimationFrame(tick);
    }}

    if (qsT !== null) {{
        window.__seekTo(Number(qsT) || 2600);
    }} else {{
        window.__seekTo(0);
        notifyParent(true);
        if (playing) rafId = requestAnimationFrame(tick);
    }}

    window.addEventListener('keydown', function(e) {{
        if (e.code === 'Space' || e.key === ' ') {{
            e.preventDefault();
            e.stopPropagation();
            if (window.parent && window.parent !== window) {{
                window.parent.postMessage({{ type: 'test3-space' }}, '*');
            }} else {{
                window.__togglePlay();
            }}
        }}
    }}, true);
}})();
</script>
</body>
</html>"""


def build_test3_html(
    template_id: str,
    title: str = "",
    subtitle: str = "",
    items: list[str] | None = None,
    badge: str = "",
    accent_color: str = "",
    bg_color: str = "",
    text_color: str = "",
    aspect: str = "9:16",
    duration: float = 6.0,
) -> str:
    """Wrapper tương thích cho dựng 1 phân cảnh đơn lẻ bằng engine đa cảnh Test 3."""
    meta = TEST3_TEMPLATES.get(template_id, TEST3_TEMPLATES["editorial_clean_tech"])
    scene = {
        "id": "single",
        "style": template_id if template_id in TEST3_TEMPLATES else "editorial_clean_tech",
        "badge": badge.strip() or meta["badge"],
        "title": title.strip() or meta["default_title"],
        "subtitle": subtitle.strip() or meta["default_sub"],
        "items": items or meta["default_items"],
        "narration": "",
        "duration": float(duration or 6.0),
    }
    return build_test3_storyboard_html(
        [scene],
        accent_color=accent_color.strip() or meta["default_accent"],
        bg_color=bg_color.strip() or meta["default_bg"],
        text_color=text_color.strip() or meta["default_text"],
        aspect=aspect,
        auto_play=True,
    )


def _analyze_wav_word_timings(wav_path: Path, narration: str) -> list[list[int]]:
    """Phân tích RMS envelope trong WAV 24kHz để khớp từng từ với đúng nhịp phát âm thật."""
    words = narration.split()
    if not words or not wav_path.exists():
        return []
    try:
        import wave
        import numpy as np

        with wave.open(str(wav_path), "rb") as wf:
            sr = wf.getframerate()
            pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32)
        if len(pcm) == 0 or sr <= 0:
            return []

        win = max(1, int(sr * 0.02))
        n_win = len(pcm) // win
        if n_win < 2:
            return _estimate_weighted_word_times(words, int(len(pcm) / sr * 1000))
        rms = np.sqrt(np.mean(pcm[: n_win * win].reshape(n_win, win) ** 2, axis=1))
        peak = float(np.max(rms))
        if peak <= 1e-4:
            return _estimate_weighted_word_times(words, int(len(pcm) / sr * 1000))

        active = rms > (peak * 0.028)
        raw_islands: list[list[int]] = []
        in_seg = False
        s_idx = 0
        for i, v in enumerate(active):
            if v and not in_seg:
                in_seg = True
                s_idx = i
            elif not v and in_seg:
                in_seg = False
                raw_islands.append([s_idx * 20, i * 20])
        if in_seg:
            raw_islands.append([s_idx * 20, n_win * 20])

        islands: list[list[int]] = []
        for seg in raw_islands:
            if islands and seg[0] - islands[-1][1] < 130:
                islands[-1][1] = seg[1]
            else:
                islands.append(seg)
        islands = [seg for seg in islands if seg[1] - seg[0] >= 60]

        if not islands:
            return _estimate_weighted_word_times(words, int(len(pcm) / sr * 1000))

        clauses: list[list[str]] = [[]]
        for w in words:
            clauses[-1].append(w)
            if w.endswith((",", ".", ";", "!", "?", ":")):
                clauses.append([])
        clauses = [c for c in clauses if c]

        if len(islands) == len(clauses):
            out: list[list[int]] = []
            for cl, isl in zip(clauses, islands):
                out.extend(_estimate_weighted_word_times(cl, max(120, isl[1] - isl[0]), start_ms=isl[0]))
            return out

        total_voiced_ms = sum(seg[1] - seg[0] for seg in islands)
        raw_wts = []
        for w in words:
            base = max(2.0, len(re.sub(r"[^\w]", "", w)) * 0.85 + 1.4)
            if w.endswith((",", ";", ":")):
                base += 1.2
            elif w.endswith((".", "!", "?")):
                base += 1.6
            raw_wts.append(base)
        tot_w = max(1.0, sum(raw_wts))

        def voiced_to_wall(v_ms: float) -> int:
            rem = max(0.0, min(float(total_voiced_ms), v_ms))
            for seg in islands:
                seg_len = seg[1] - seg[0]
                if rem <= seg_len or seg is islands[-1]:
                    return int(round(seg[0] + rem))
                rem -= seg_len
            return islands[-1][1]

        out = []
        cur_v = 0.0
        for wt in raw_wts:
            dv = (wt / tot_w) * total_voiced_ms
            out.append([voiced_to_wall(cur_v), voiced_to_wall(cur_v + dv)])
            cur_v += dv
        return out
    except Exception:
        return []


def _synthesize_single_scene_vi(text: str, voice: str, speed: float, raw_wav: Path, ffmpeg: str, allow_edge: bool = True) -> str:
    """Sinh giọng đọc tiếng Việt đồng nhất (ưu tiên edge-tts, fallback gTTS)."""
    is_male = "nam" in voice.lower() or voice.lower() == "vi_male"
    vn_voice = "vi-VN-NamMinhNeural" if is_male else "vi-VN-HoaiMyNeural"
    edge_bin = Path(r"E:\HintonEdit\.venv\Scripts\edge-tts.exe")
    temp_mp3 = raw_wav.with_suffix(".tmp.mp3")
    engine_used = ""

    if allow_edge and edge_bin.exists():
        rate_str = f"{int((speed - 1.0) * 100):+d}%"
        for _ in range(3):
            try:
                r = subprocess.run(
                    [str(edge_bin), "--text", text, "--voice", vn_voice, "--rate", rate_str, "--write-media", str(temp_mp3)],
                    capture_output=True, text=True, timeout=25,
                )
                if r.returncode == 0 and temp_mp3.exists() and temp_mp3.stat().st_size > 500:
                    engine_used = "edge"
                    break
            except Exception:
                pass
            time.sleep(0.3)

    if not engine_used:
        from gtts import gTTS
        g = gTTS(text=text, lang="vi", slow=False)
        g.save(str(temp_mp3))
        engine_used = "gtts"

    subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-i", str(temp_mp3), "-ar", "24000", "-ac", "1", str(raw_wav)],
        check=True, capture_output=True, timeout=20,
    )
    try:
        temp_mp3.unlink(missing_ok=True)
    except Exception:
        pass
    return engine_used


def _synthesize_test3_scenes_audio(
    clean_scenes: list[dict[str, Any]],
    voice: str,
    speed: float,
    work_dir: Path,
    ffmpeg: str,
    on_step: Any = None,
) -> tuple[list[dict[str, Any]], Path | None, bool]:
    """Tạo giọng đọc AI từng cảnh cho Test 3, khóa 1 giọng đồng nhất và nối khớp timeline."""
    from .pipeline.tts import generate_speech

    is_vi = voice.startswith("vi") or "hoaimy" in voice.lower() or "namminh" in voice.lower()
    total_sc = len(clean_scenes)
    scene_engines: list[str] = []
    raw_wavs: list[Path | None] = []

    for idx, sc in enumerate(clean_scenes):
        if on_step:
            on_step(idx, total_sc)
        nar = str(sc.get("narration") or "").strip()
        raw_wav = work_dir / f"sc_{idx}_raw.wav"
        if not nar:
            raw_wavs.append(None)
            scene_engines.append("")
            continue
        try:
            if is_vi:
                eng = _synthesize_single_scene_vi(nar, voice, float(speed or 1.0), raw_wav, ffmpeg, allow_edge=True)
            else:
                generate_speech(nar, voice=voice, speed=float(speed or 1.0), output_path=raw_wav)
                eng = "kokoro"
            raw_wavs.append(raw_wav if raw_wav.exists() and raw_wav.stat().st_size > 200 else None)
            scene_engines.append(eng)
        except Exception:
            raw_wavs.append(None)
            scene_engines.append("")

    used_set = {e for e in scene_engines if e}
    if is_vi and len(used_set) > 1 and "gtts" in used_set:
        for idx, sc in enumerate(clean_scenes):
            nar = str(sc.get("narration") or "").strip()
            if nar and scene_engines[idx] != "gtts":
                raw_wav = work_dir / f"sc_{idx}_raw.wav"
                try:
                    _synthesize_single_scene_vi(nar, voice, float(speed or 1.0), raw_wav, ffmpeg, allow_edge=False)
                    raw_wavs[idx] = raw_wav
                    scene_engines[idx] = "gtts"
                except Exception:
                    pass

    pad_wavs: list[Path] = []
    synced_scenes: list[dict[str, Any]] = []
    has_voice_audio = False

    for idx, sc in enumerate(clean_scenes):
        nar = str(sc.get("narration") or "").strip()
        sc_copy = dict(sc)
        raw_wav = raw_wavs[idx]
        pad_wav = work_dir / f"sc_{idx}_pad.wav"

        if nar and raw_wav and raw_wav.exists():
            wav_dur = _probe_duration(raw_wav)
            sc_dur = round(max(2.6, wav_dur + 0.40), 2)
            sc_copy["word_times"] = _analyze_wav_word_timings(raw_wav, nar)
            subprocess.run(
                [ffmpeg, "-y", "-v", "error", "-i", str(raw_wav), "-af", f"apad=whole_dur={sc_dur},aresample=24000", "-ac", "1", "-t", str(sc_dur), str(pad_wav)],
                check=True, capture_output=True, timeout=20,
            )
            has_voice_audio = True
        else:
            sc_dur = max(2.5, float(sc.get("duration") or 5.0))
            subprocess.run(
                [ffmpeg, "-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", str(sc_dur), str(pad_wav)],
                check=True, capture_output=True, timeout=15,
            )
        sc_copy["duration"] = sc_dur
        synced_scenes.append(sc_copy)
        pad_wavs.append(pad_wav)

    concat_txt = work_dir / "voice_concat.txt"
    concat_txt.write_text("\n".join(f"file '{p.as_posix()}'" for p in pad_wavs), encoding="utf-8")
    voice_full = work_dir / "voice_full.wav"
    subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat_txt), "-c:a", "pcm_s16le", str(voice_full)],
        check=True, capture_output=True, timeout=30,
    )
    return synced_scenes, voice_full, has_voice_audio


def generate_test3_preview_audio(
    scenes: list[dict[str, Any]],
    voice: str = "vi_female",
    speed: float = 1.0,
) -> dict[str, Any]:
    """Sinh và cache file MP3 giọng đọc ghép chuẩn timeline để nghe thử ngay trong trình xem trước Test 3."""
    clean_scenes = _sanitize_scenes(scenes)
    if not voice or voice == "none":
        return {"audio_url": None, "durations": [max(2.0, float(s.get("duration") or 5.0)) for s in clean_scenes]}

    sig_src = json.dumps({"ver": 1, "v": voice, "sp": speed, "n": [s.get("narration", "") for s in clean_scenes]}, ensure_ascii=False)
    sig = hashlib.sha1(sig_src.encode("utf-8")).hexdigest()[:12]
    cache_dir = TEST3_DIR / "_preview_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    mp3_name = f"voice_{sig}.mp3"
    mp3_path = cache_dir / mp3_name
    meta_path = cache_dir / f"voice_{sig}.json"

    if mp3_path.exists() and meta_path.exists():
        try:
            meta_obj = json.loads(meta_path.read_text(encoding="utf-8"))
            if isinstance(meta_obj, dict) and "durations" in meta_obj:
                return {"audio_url": f"/api/test3/preview-cache/{mp3_name}", **meta_obj}
        except Exception:
            pass

    ffmpeg = get_ffmpeg_bin()
    tmp_dir = cache_dir / f"tmp_{uuid.uuid4().hex[:6]}"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    try:
        synced, voice_full, has_audio = _synthesize_test3_scenes_audio(clean_scenes, voice, speed, tmp_dir, ffmpeg)
        durs = [s["duration"] for s in synced]
        word_timings = [s.get("word_times") or [] for s in synced]
        if not has_audio or not voice_full or not voice_full.exists():
            return {"audio_url": None, "durations": durs, "word_timings": word_timings}
        subprocess.run(
            [ffmpeg, "-y", "-v", "error", "-i", str(voice_full), "-c:a", "libmp3lame", "-b:a", "128k", str(mp3_path)],
            check=True, capture_output=True, timeout=30,
        )
        meta_payload = {"durations": durs, "word_timings": word_timings}
        meta_path.write_text(json.dumps(meta_payload), encoding="utf-8")
        return {"audio_url": f"/api/test3/preview-cache/{mp3_name}", **meta_payload}
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _cdp_render_test3_frames_to_mp4(
    browser: str,
    ffmpeg: str,
    html_path: Path,
    output_path: Path,
    w: int,
    h: int,
    duration: float,
    fps: int,
    on_progress: Any = None,
) -> None:
    """Chụp từng frame chuyển động thực tế bằng Chromium CDP (__seekTo) và pipe thẳng sang FFmpeg MP4."""
    import websockets.sync.client

    port = _free_port()
    profile_dir = TEST3_DIR / f"cdp_prof_{uuid.uuid4().hex[:8]}"
    profile_dir.mkdir(parents=True, exist_ok=True)
    file_url = f"file:///{str(html_path).replace(os.sep, '/')}"

    b_cmd = [
        browser,
        "--headless=new",
        f"--remote-debugging-port={port}",
        f"--user-data-dir={str(profile_dir)}",
        f"--window-size={w},{h}",
        "--hide-scrollbars",
        "--no-first-run",
        "--no-default-browser-check",
        "--allow-file-access-from-files",
        file_url,
    ]
    browser_proc = subprocess.Popen(b_cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ffmpeg_proc: subprocess.Popen | None = None

    try:
        ws_url = None
        deadline = time.time() + 12.0
        while time.time() < deadline:
            if browser_proc.poll() is not None:
                raise RuntimeError("Trình duyệt headless thoát sớm khi khởi chạy CDP.")
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=1.0) as resp:
                    targets = json.loads(resp.read().decode("utf-8"))
                    for t in targets:
                        if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                            ws_url = t["webSocketDebuggerUrl"]
                            break
                    if ws_url:
                        break
            except Exception:
                pass
            time.sleep(0.15)

        if not ws_url:
            raise TimeoutError("Không kết nối được DevTools của trình duyệt headless.")

        total_frames = max(1, int(round(duration * fps)))
        ffmpeg_cmd = [
            ffmpeg, "-y", "-v", "error",
            "-f", "image2pipe",
            "-vcodec", "mjpeg",
            "-framerate", str(fps),
            "-i", "-",
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "19",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            str(output_path),
        ]
        ffmpeg_proc = subprocess.Popen(
            ffmpeg_cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )

        msg_id = 0

        def cdp_call(ws, method: str, params: dict | None = None) -> dict:
            nonlocal msg_id
            msg_id += 1
            cid = msg_id
            ws.send(json.dumps({"id": cid, "method": method, "params": params or {}}))
            while True:
                raw = ws.recv(timeout=20.0)
                data = json.loads(raw)
                if data.get("id") == cid:
                    if "error" in data:
                        raise RuntimeError(f"CDP {method} error: {data['error']}")
                    return data.get("result", {})

        with websockets.sync.client.connect(ws_url, max_size=32 * 1024 * 1024) as ws:
            cdp_call(ws, "Page.enable")
            cdp_call(ws, "Runtime.enable")
            cdp_call(ws, "Emulation.setDeviceMetricsOverride", {
                "width": w, "height": h, "deviceScaleFactor": 1, "mobile": False,
            })
            cdp_call(ws, "Runtime.evaluate", {
                "expression": "new Promise(r => { const ok = () => { window.__stopAutoPlay && window.__stopAutoPlay(); window.dispatchEvent(new Event('resize')); r(true); }; if (document.readyState === 'complete') setTimeout(ok, 80); else window.addEventListener('load', () => setTimeout(ok, 80)); })",
                "awaitPromise": True,
            })

            for i in range(total_frames):
                t_ms = (i / fps) * 1000.0
                cdp_call(ws, "Runtime.evaluate", {
                    "expression": f"window.__seekTo && window.__seekTo({t_ms:.2f})"
                })
                shot = cdp_call(ws, "Page.captureScreenshot", {
                    "format": "jpeg",
                    "quality": 90,
                })
                jpg_bytes = base64.b64decode(shot["data"])
                assert ffmpeg_proc.stdin is not None
                ffmpeg_proc.stdin.write(jpg_bytes)
                if on_progress and (i % 12 == 0 or i == total_frames - 1):
                    on_progress(i + 1, total_frames)

        if ffmpeg_proc.stdin:
            ffmpeg_proc.stdin.close()
        _, stderr_bytes = ffmpeg_proc.communicate(timeout=90)
        if ffmpeg_proc.returncode != 0:
            err = (stderr_bytes or b"").decode("utf-8", errors="replace")
            raise RuntimeError(f"FFmpeg trả mã lỗi {ffmpeg_proc.returncode}: {err}")

    finally:
        if ffmpeg_proc and ffmpeg_proc.poll() is None:
            try:
                ffmpeg_proc.kill()
            except Exception:
                pass
        try:
            browser_proc.terminate()
            browser_proc.wait(timeout=3)
        except Exception:
            try:
                browser_proc.kill()
            except Exception:
                pass
        shutil.rmtree(profile_dir, ignore_errors=True)


def _set_job(job_id: str, **fields: Any) -> None:
    with _JOBS_LOCK:
        if job_id in _TEST3_JOBS:
            _TEST3_JOBS[job_id].update(fields)


def get_test3_job_status(job_id: str) -> dict[str, Any] | None:
    with _JOBS_LOCK:
        j = _TEST3_JOBS.get(job_id)
        return dict(j) if j else None


def start_test3_clip_job(
    scenes: list[dict[str, Any]],
    accent_color: str = "#3EA7DA",
    bg_color: str = "#F6F4EE",
    text_color: str = "#1A1A1A",
    aspect: str = "9:16",
    voice: str = "vi_female",
    speed: float = 1.0,
    music_mood: str = "toi_gian",
    fps: int = 24,
) -> str:
    """Khởi chạy job nền xuất video hoàn chỉnh Chế độ test 3 (TTS + Multi-Scene + Auto-Ducking BGM + CDP MP4)."""
    job_id = f"t3_{uuid.uuid4().hex[:8]}"
    clean_scenes = _sanitize_scenes(scenes)
    with _JOBS_LOCK:
        _TEST3_JOBS[job_id] = {
            "job_id": job_id,
            "status": "running",
            "progress": 2,
            "message": "Đang chuẩn bị kịch bản đa phân cảnh Test 3...",
            "result": None,
            "error": None,
        }

    def _run():
        work_dir = TEST3_DIR / f"job_{job_id}"
        work_dir.mkdir(parents=True, exist_ok=True)
        try:
            ffmpeg = get_ffmpeg_bin()
            browser = get_browser_bin()
            if not browser:
                raise RuntimeError("Không tìm thấy trình duyệt Chrome hoặc Edge trên máy.")

            # 1. Tạo giọng đọc AI & căn chuẩn độ dài từng cảnh
            has_voice_audio = False
            voice_full = work_dir / "voice_full.wav"
            total_sc = len(clean_scenes)

            if voice and voice != "none":
                synced_scenes, voice_full, has_voice_audio = _synthesize_test3_scenes_audio(
                    clean_scenes, voice, float(speed or 1.0), work_dir, ffmpeg,
                    on_step=lambda i, n: _set_job(job_id, progress=5 + int((i / max(1, n)) * 20), message=f"Đang tạo giọng đọc AI cảnh {i+1}/{n}..."),
                )
            else:
                synced_scenes = clean_scenes

            total_dur = sum(float(s["duration"]) for s in synced_scenes)
            w, h = (1920, 1080) if aspect == "16:9" else (1080, 1080) if aspect == "1:1" else (1080, 1920)

            # 2. Sinh HTML đa phân cảnh hoàn chỉnh
            _set_job(job_id, progress=28, message="Đang dựng chuyển động Editorial & phụ đề từng từ...")
            html_content = build_test3_storyboard_html(
                synced_scenes,
                accent_color=accent_color,
                bg_color=bg_color,
                text_color=text_color,
                aspect=aspect,
                auto_play=False,
            )
            html_path = work_dir / "storyboard.html"
            html_path.write_text(html_content, encoding="utf-8")

            # 3. Render video chuyển động thật từng khung hình qua CDP
            fps_val = max(18, min(60, int(fps or 24)))
            video_only = work_dir / "video_only.mp4"

            def on_frame_progress(done_f: int, all_f: int):
                pct = 30 + int((done_f / max(1, all_f)) * 55)
                _set_job(job_id, progress=pct, message=f"Đang render khung hình chuyển động thật ({done_f}/{all_f})...")

            _cdp_render_test3_frames_to_mp4(
                browser, ffmpeg, html_path, video_only, w, h, total_dur, fps_val, on_progress=on_frame_progress
            )

            # 4. Mix giọng đọc + nhạc nền Auto-Ducking
            _set_job(job_id, progress=88, message="Đang trộn giọng đọc & nhạc nền Auto-Ducking...")
            music_file = pick_test3_music_file(music_mood)
            TEST3_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
            TEST3_DRAFTS_DIR.mkdir(parents=True, exist_ok=True)
            out_name = f"test3_clip_{int(time.time())}_{uuid.uuid4().hex[:5]}.mp4"
            out_path = TEST3_CLIPS_DIR / out_name

            if has_voice_audio and music_file:
                # Auto-ducking: dùng sidechaincompress hạ nhẹ nhạc nền khi có tiếng nói
                filter_complex = (
                    f"[1:a]volume=0.22,aresample=24000[bgm];"
                    f"[0:a]asplit=2[v1][v2];"
                    f"[bgm][v2]sidechaincompress=threshold=0.02:ratio=6:attack=25:release=350[bgm_ducked];"
                    f"[v1][bgm_ducked]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
                )
                subprocess.run(
                    [
                        ffmpeg, "-y", "-v", "error",
                        "-i", str(video_only),
                        "-i", str(voice_full),
                        "-stream_loop", "-1", "-t", str(total_dur), "-i", str(music_file),
                        "-filter_complex",
                        filter_complex.replace("[1:a]", "[2:a]").replace("[0:a]", "[1:a]"),
                        "-map", "0:v:0", "-map", "[aout]",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
                        "-movflags", "+faststart", str(out_path),
                    ],
                    check=True, capture_output=True, timeout=60,
                )
            elif has_voice_audio:
                subprocess.run(
                    [
                        ffmpeg, "-y", "-v", "error",
                        "-i", str(video_only), "-i", str(voice_full),
                        "-map", "0:v:0", "-map", "1:a:0",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
                        "-movflags", "+faststart", str(out_path),
                    ],
                    check=True, capture_output=True, timeout=45,
                )
            elif music_file:
                subprocess.run(
                    [
                        ffmpeg, "-y", "-v", "error",
                        "-i", str(video_only),
                        "-stream_loop", "-1", "-t", str(total_dur), "-i", str(music_file),
                        "-filter_complex", "[1:a]volume=0.28[aout]",
                        "-map", "0:v:0", "-map", "[aout]",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
                        "-movflags", "+faststart", str(out_path),
                    ],
                    check=True, capture_output=True, timeout=45,
                )
            else:
                shutil.copy2(video_only, out_path)

            # Lưu metadata dự án để nạp lại chỉnh sửa sau
            proj_meta = {
                "title": str((synced_scenes[0] or {}).get("title") or out_name).strip()[:60],
                "clip_name": out_name,
                "scenes": synced_scenes,
                "accent_color": accent_color,
                "bg_color": bg_color,
                "text_color": text_color,
                "aspect": aspect,
                "voice": voice,
                "speed": speed,
                "music_mood": music_mood,
                "fps": fps_val,
                "duration": round(total_dur, 2),
                "created_at": time.time(),
            }
            (TEST3_DRAFTS_DIR / f"{out_name}.project.json").write_text(
                json.dumps(proj_meta, ensure_ascii=False, indent=2), encoding="utf-8"
            )

            res = {
                "success": True,
                "filename": out_name,
                "path": str(out_path),
                "url": f"/api/test3/download/{out_name}",
                "size_mb": round(out_path.stat().st_size / (1024 * 1024), 2) if out_path.exists() else 0,
                "duration": round(total_dur, 1),
                "scenes_count": len(synced_scenes),
                "aspect": aspect,
            }
            _set_job(job_id, status="done", progress=100, message="Hoàn thành xuất video Test 3!", result=res)
        except Exception as e:
            _set_job(job_id, status="error", message=f"Lỗi render: {e}", error=str(e))
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)

    threading.Thread(target=_run, daemon=True).start()
    return job_id


def render_test3_to_mp4(
    html_content: str,
    output_filename: str | None = None,
    aspect: str = "9:16",
    duration: float = 6.0,
    fps: int = 24
) -> dict[str, Any]:
    """Render 1 HTML composition đơn lẻ sang MP4 bằng CDP frame-by-frame thực tế."""
    if not output_filename:
        output_filename = f"test3_{int(time.time())}_{uuid.uuid4().hex[:6]}.mp4"
    duration = max(1.0, min(180.0, float(duration or 6.0)))
    fps = max(15, min(60, int(fps or 24)))
    TEST3_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    output_path = TEST3_CLIPS_DIR / output_filename
    temp_html = TEST3_DIR / f"temp_{uuid.uuid4().hex[:8]}.html"
    temp_html.write_text(html_content, encoding="utf-8")

    w, h = (1920, 1080) if aspect == "16:9" else (1080, 1080) if aspect == "1:1" else (1080, 1920)
    browser = get_browser_bin()
    ffmpeg = get_ffmpeg_bin()
    try:
        if not browser:
            raise RuntimeError("Không tìm thấy trình duyệt Chrome hoặc Edge trên máy.")
        _cdp_render_test3_frames_to_mp4(browser, ffmpeg, temp_html, output_path, w, h, duration, fps)
        return {
            "success": True,
            "filename": output_filename,
            "path": str(output_path),
            "url": f"/api/test3/download/{output_filename}",
            "size_mb": round(output_path.stat().st_size / (1024 * 1024), 2) if output_path.exists() else 0,
            "duration": duration,
            "aspect": aspect,
        }
    except Exception as e:
        return {"success": False, "error": str(e)}
    finally:
        try:
            temp_html.unlink(missing_ok=True)
        except Exception:
            pass
