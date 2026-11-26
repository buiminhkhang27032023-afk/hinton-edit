# -*- coding: utf-8 -*-
"""
Module: test 1 — Full-Clip Storyboard Engine (HyperFrames + Remotion + Ghost-Editor + Skillry)
Chế độ chạy hoàn toàn độc lập, không ảnh hưởng đến pipeline dựng video của HintonEdit.
Hỗ trợ tạo clip dài đa phân cảnh (20s - 120s+) có:
- AI chia kịch bản thành nhiều phân cảnh chuyển tiếp mượt mà
- 4 phong cách đồ họa kết hợp (HyperFrames 3D, Ghost-Editor Kinetic, Skillry Bento, Remotion Cyber)
- Giọng đọc AI (TTS) khớp từng cảnh + Phụ đề Kinetic chạy theo chữ + Nhạc nền mix tự động
"""
from __future__ import annotations

import base64
import html as html_lib
import json
import os
import re
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import urllib.request
import uuid
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
TEST1_DIR = ROOT / "test1_renders"
TEST1_CLIPS_DIR = TEST1_DIR / "clips"
TEST1_PROJECTS_DIR = TEST1_DIR / "projects"
TEST1_DRAFTS_DIR = TEST1_PROJECTS_DIR  # alias tương thích
TEST1_CACHE_DIR = Path(tempfile.gettempdir()) / "hinton_test1_preview_cache"
for _d in (TEST1_DIR, TEST1_CLIPS_DIR, TEST1_PROJECTS_DIR, TEST1_CACHE_DIR):
    _d.mkdir(parents=True, exist_ok=True)
if (TEST1_DIR / "drafts").is_dir():
    for _old_jf in list((TEST1_DIR / "drafts").glob("*.json")):
        try:
            _dst = TEST1_PROJECTS_DIR / _old_jf.name
            if not _dst.exists():
                shutil.move(str(_old_jf), str(_dst))
        except Exception:
            pass
    try:
        if not any((TEST1_DIR / "drafts").iterdir()):
            (TEST1_DIR / "drafts").rmdir()
    except Exception:
        pass
ASSETS_MUSIC_DIR = ROOT / "assets" / "music"

# Quản lý job render nền riêng cho chế độ test 1
_TEST1_JOBS: dict[str, dict[str, Any]] = {}
_JOBS_LOCK = threading.Lock()


def get_browser_bin() -> str | None:
    """Tìm trình duyệt Chromium (Chrome / Edge) trên Windows."""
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


def get_ffprobe_bin() -> str:
    from .config import ffprobe_bin
    return ffprobe_bin()


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _probe_duration(path: Path) -> float:
    try:
        ffprobe = get_ffprobe_bin()
        r = subprocess.run(
            [ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
            capture_output=True, text=True, timeout=10,
        )
        return max(0.5, float((r.stdout or "0").strip() or 0))
    except Exception:
        return 4.0


def pick_music_file(mood: str) -> Path | None:
    if not mood or mood == "none":
        return None
    folder = ASSETS_MUSIC_DIR / mood
    if not folder.exists():
        return None
    files = sorted(
        [p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in {".mp3", ".wav", ".m4a"}],
        key=lambda p: p.name,
    )
    if not files:
        return None
    # Ưu tiên nhạc không lời (tránh lẫn giọng hát vocal/acapella với giọng đọc thuyết minh)
    instrumental = [p for p in files if not any(bad in p.name.lower() for bad in ("vocal", "acapella", "amy_winehouse", "wm.mp3"))]
    return instrumental[0] if instrumental else files[0]


_pick_music_file = pick_music_file


def list_music_moods() -> list[dict[str, str]]:
    labels = {
        "none": "🔇 Không nhạc nền (Chỉ giọng đọc)",
        "nang_dong": "⚡ Năng động / Công nghệ (Upbeat)",
        "quang_cao": "🚀 Quảng cáo / Ra mắt sản phẩm",
        "truyen_cam_hung": "✨ Truyền cảm hứng / Storytelling",
        "vlog_chill": "☕ Vlog Chill / Nhẹ nhàng",
        "sang_trong": "💎 Sang trọng / Cao cấp",
        "gay_can": "🔥 Kịch tính / Giật tít",
        "toi_gian": "🧊 Tối giản / Chuyên nghiệp",
        "cua_toi": "🎵 Nhạc tải lên của tôi",
    }
    out = [{"id": "none", "name": labels["none"]}]
    if ASSETS_MUSIC_DIR.exists():
        for d in sorted(ASSETS_MUSIC_DIR.iterdir()):
            if d.is_dir() and any(f.suffix.lower() in {".mp3", ".wav", ".m4a"} for f in d.iterdir() if f.is_file()):
                out.append({"id": d.name, "name": labels.get(d.name, f"🎶 {d.name}")})
    return out


TEST1_TEMPLATES: dict[str, dict[str, Any]] = {
    "hyperframes_3d": {
        "id": "hyperframes_3d",
        "name": "🎬 HyperFrames 3D Launch & Tech Reveal",
        "skills": "HeyGen HyperFrames + GSAP 3D",
        "desc": "Thẻ 3D nghiêng góc điện ảnh, hiệu ứng gương kính bóng bẩy, thẻ tính năng bay vào mượt mà",
        "badge": "HEYGEN HYPERFRAMES",
        "default_title": "THẾ HỆ AI VIDEO TIẾP THEO",
        "default_sub": "Biến mọi ý tưởng thành video chuẩn studio chỉ trong vài giây",
        "default_items": [
            "Đồ họa 3D xoay góc điện ảnh mượt mà",
            "Chuyển cảnh thông minh khớp theo giọng đọc",
            "Xuất bản đa nền tảng TikTok, Reels, YouTube",
        ],
        "default_accent": "#00E5FF",
        "default_bg": "#0B0E14",
    },
    "ghost_kinetic": {
        "id": "ghost_kinetic",
        "name": "⚡ Ghost-Editor Kinetic Typography",
        "skills": "Ghost-Editor + Remotion Word-Timed",
        "desc": "Chữ nhảy từng từ cực mạnh, glow đổi màu theo nhịp điệu, hiệu ứng zoom giật bắt mắt",
        "badge": "GHOST-EDITOR REELS",
        "default_title": "BÍ QUYẾT TRIỆU VIEW 2026",
        "default_sub": "Đừng làm video kiểu cũ nữa nếu không muốn bị lướt qua",
        "default_items": [
            "Giật tít mở đầu giữ chân 3 giây đầu tiên",
            "Mỗi phân cảnh là một nhịp visual khác biệt",
            "Phụ đề chạy theo từng chữ cực cuốn mắt",
        ],
        "default_accent": "#FFC400",
        "default_bg": "#0D0B12",
    },
    "bento_grid": {
        "id": "bento_grid",
        "name": "📊 Skillry Bento Grid & UI Showcase",
        "skills": "Skillry Blocks + Apple Style Motion",
        "desc": "Lưới Bento đa ngăn thông minh, hiển thị số liệu tăng trưởng, thẻ badge và icon công nghệ",
        "badge": "SKILLRY BENTO BLOCKS",
        "default_title": "TỐI ƯU HIỆU SUẤT X10",
        "default_sub": "Hệ thống tự động hóa toàn diện cho nhà sáng tạo nội dung",
        "default_items": [
            "Tăng trưởng 380% tương tác tự nhiên",
            "Tiết kiệm 8 giờ biên tập mỗi ngày",
            "Đồng bộ thời gian thực đa kênh",
        ],
        "default_accent": "#10B981",
        "default_bg": "#0A0D11",
    },
    "cyber_viral": {
        "id": "cyber_viral",
        "name": "🔮 Cyberpunk Neon Glow & Glitch",
        "skills": "Remotion WebGL + Cyber FX",
        "desc": "Ánh sáng neon rực rỡ, đường viền phát sáng, hiệu ứng scanline laser tốc độ cao",
        "badge": "REMOTION CYBER GLOW",
        "default_title": "ĐỘT PHÁ CÔNG NGHỆ MỚI",
        "default_sub": "Khám phá sức mạnh xử lý không giới hạn ngay hôm nay",
        "default_items": [
            "Engine đồ họa chuyển động thế hệ mới",
            "Âm thanh giọng đọc AI tự nhiên kèm nhạc nền",
            "Xuất file MP4 sắc nét sẵn sàng đăng ngay",
        ],
        "default_accent": "#EC4899",
        "default_bg": "#0F0717",
    },
    "versus_split": {
        "id": "versus_split",
        "name": "⚔️ So Sánh Đối Đầu (Trước ❌ vs Sau ✅)",
        "skills": "Split Screen Motion Clash",
        "desc": "Chia đôi màn hình đối lập trực diện, 2 thẻ trượt vào va chạm cùng huy hiệu VS",
        "badge": "SO SÁNH TRỰC DIỆN",
        "default_title": "CÁCH CŨ VS CÁCH MỚI",
        "default_sub": "Sự khác biệt một trời một vực khi áp dụng AI",
        "default_items": ["Mất 5 tiếng edit thủ công", "Tự động xong trong 30 giây"],
        "default_accent": "#00E5FF",
        "default_bg": "#080B12",
    },
    "big_stat_counter": {
        "id": "big_stat_counter",
        "name": "🎯 Vòng Tròn Số Liệu & Đồng Hồ Đếm",
        "skills": "Remotion Radial Gauge + Live Counter",
        "desc": "Vòng tròn tiến độ phát sáng vẽ theo thời gian kết hợp con số nhảy liên tục",
        "badge": "THỐNG KÊ ĐỘT PHÁ",
        "default_title": "HIỆU SUẤT TĂNG GẤP 10 LẦN",
        "default_sub": "Tiết kiệm 85% chi phí và công sức sản xuất nội dung",
        "default_items": ["85% Thời gian được giải phóng"],
        "default_accent": "#10B981",
        "default_bg": "#080D11",
    },
    "browser_mockup": {
        "id": "browser_mockup",
        "name": "💻 Khung Cửa Sổ App / Terminal 3D",
        "skills": "HyperFrames UI Showcase Window",
        "desc": "Cửa sổ trình duyệt / ứng dụng bo kính kèm hiệu ứng gõ chữ trực tiếp",
        "badge": "DEMO TRỰC QUAN",
        "default_title": "TỰ ĐỘNG HÓA CHỈ 1 CLICK",
        "default_sub": "Biến văn bản thành video hoàn chỉnh ngay trên màn hình",
        "default_items": ["Nhập chủ đề bất kỳ", "AI tự chia cảnh & dựng hình", "Xuất MP4 60 FPS"],
        "default_accent": "#38BDF8",
        "default_bg": "#070B14",
    },
    "quote_spotlight": {
        "id": "quote_spotlight",
        "name": "✨ Spotlight Trích Dẫn & Nút CTA Bấm Chuột",
        "skills": "Apple Spotlight + Animated Cursor CTA",
        "desc": "Ánh đèn sân khấu chiếu từ trên xuống, dấu ngoặc kép lớn và con trỏ chuột bấm nút CTA",
        "badge": "THÔNG ĐIỆP KẾT",
        "default_title": "BẮT ĐẦU NGAY HÔM NAY",
        "default_sub": "Đừng để đối thủ vượt mặt chỉ vì chậm một bước",
        "default_items": ["TRẢI NGHIỆM NGAY ➔"],
        "default_accent": "#FFC400",
        "default_bg": "#090B10",
    },
    "chapter_editorial": {
        "id": "chapter_editorial",
        "name": "📖 Chương Số Lớn Editorial & Thẻ Dọc",
        "skills": "Editorial Big Numeral + Vertical Strip",
        "desc": "Số chương khổng lồ phát sáng làm nền kết hợp thanh gạch chân và các dải ý trượt ngang",
        "badge": "CHƯƠNG TRỌNG TÂM",
        "default_title": "MÔI TRƯỜNG TÔN TRỌNG & CỞI MỞ",
        "default_sub": "Lắng nghe ý kiến mới, đánh giá công bằng theo năng lực",
        "default_items": ["Không bè phái, sẵn sàng hỗ trợ", "Trao quyền cho người làm được việc"],
        "default_accent": "#00E5FF",
        "default_bg": "#080D16",
    },
    "orbital_pillars": {
        "id": "orbital_pillars",
        "name": "🌐 Tâm Điểm Vòng Xoay & Thẻ Vệ Tinh",
        "skills": "Radial Orbit + Pillar Cards",
        "desc": "Vòng xoay phát sáng ở trung tâm kết hợp các thẻ trụ cột tỏa ra cân đối",
        "badge": "TRỤ CỘT GIÁ TRỊ",
        "default_title": "CƠ HỘI PHÁT TRIỂN TOÀN DIỆN",
        "default_sub": "Xây dựng nền tảng vững chắc ngay từ ngày đầu tiên",
        "default_items": ["Đào tạo thực chiến", "Đồng đội gắn kết", "Thu nhập xứng đáng"],
        "default_accent": "#38BDF8",
        "default_bg": "#070C14",
    },
    "split_showcase": {
        "id": "split_showcase",
        "name": "🎞️ Bảng Trưng Bày Editorial & Thanh Sáng Dọc",
        "skills": "Keynote Billboard + Staggered Pillars",
        "desc": "Thanh ánh sáng dọc nổi bật kết hợp khối trích dẫn và từng cột mốc trượt mượt mà",
        "badge": "ĐIỂM SÁNG NỔI BẬT",
        "default_title": "ĐỒNG HÀNH CÙNG TẬP THỂ CHẤT LƯỢNG",
        "default_sub": "Nơi mỗi cá nhân đều có không gian phát huy tối đa thế mạnh",
        "default_items": ["Mục tiêu rõ ràng", "Quy trình tinh gọn", "Văn hóa chia sẻ"],
        "default_accent": "#A78BFA",
        "default_bg": "#090B14",
    },
}


DEFAULT_STORYBOARD_SCENES: list[dict[str, Any]] = [
    {
        "id": "sc_1",
        "style": "ghost_kinetic",
        "badge": "01 · HOOK MỞ ĐẦU",
        "title": "ĐỪNG DỰNG VIDEO THEO CÁCH CŨ NỮA",
        "subtitle": "90% người xem lướt qua chỉ vì 3 giây đầu quá nhàm chán",
        "items": ["Thu hút ánh nhìn ngay lập tức", "Nhịp điệu nhanh, chuyển động liên tục"],
        "narration": "Đừng dựng video theo cách cũ nữa, vì chín mươi phần trăm người xem sẽ lướt qua nếu ba giây đầu quá nhàm chán.",
        "duration": 6.0,
    },
    {
        "id": "sc_2",
        "style": "versus_split",
        "badge": "02 · SO SÁNH KHÁC BIỆT",
        "title": "SỰ KHÁC BIỆT MỘT TRỜI MỘT VỰC",
        "subtitle": "Tạm biệt cảnh cắt ghép thủ công tốn hàng giờ đồng hồ",
        "items": [
            "Cách cũ: Tự cắt từng giây, tìm ảnh mất cả buổi",
            "Cách mới: AI tự chia cảnh, lồng tiếng trong 1 phút",
        ],
        "narration": "Thay vì tự cắt ghép thủ công cả buổi tối, quy trình mới giúp bạn tạo ra video hoàn chỉnh chỉ trong một phút.",
        "duration": 7.0,
    },
    {
        "id": "sc_3",
        "style": "big_stat_counter",
        "badge": "03 · CON SỐ BIẾT NÓI",
        "title": "HIỆU SUẤT TĂNG GẤP 10 LẦN",
        "subtitle": "85% thời gian biên tập được tự động hóa hoàn toàn",
        "items": ["380% Tương tác tự nhiên"],
        "narration": "Nhờ hiệu ứng chuyển động thông minh, video tăng ba trăm tám mươi phần trăm tương tác và tiết kiệm tám mươi lăm phần trăm thời gian.",
        "duration": 7.5,
    },
    {
        "id": "sc_4",
        "style": "browser_mockup",
        "badge": "04 · QUY TRÌNH THỰC TẾ",
        "title": "NHẬP Ý TƯỞNG LÀ CÓ VIDEO",
        "subtitle": "Giao diện trực quan tự động đồng bộ hình ảnh và giọng đọc",
        "items": [
            "Phân tích kịch bản thông minh",
            "Dựng chuyển động đa lớp 60 FPS",
            "Xuất MP4 sắc nét đa nền tảng",
        ],
        "narration": "Bạn chỉ cần nhập chủ đề vào màn hình, hệ thống tự động dựng chuyển động đa lớp và xuất ra thành phẩm sắc nét.",
        "duration": 7.0,
    },
    {
        "id": "sc_5",
        "style": "quote_spotlight",
        "badge": "05 · HÀNH ĐỘNG NGAY",
        "title": "BẮT ĐẦU TẠO CLIP CỦA BẠN NGAY",
        "subtitle": "Dẫn đầu xu hướng nội dung AI trước khi mọi người đều biết",
        "items": ["XUẤT VIDEO NGAY ➔"],
        "narration": "Hãy nhập ngay chủ đề của bạn và bấm xuất video để trải nghiệm sức mạnh sáng tạo không giới hạn ngay hôm nay.",
        "duration": 6.5,
    },
]


def _fix_mojibake(text: str) -> str:
    """Khôi phục chuỗi tiếng Việt UTF-8 bị mã hóa nhầm kiểu Latin-1/Windows-1252 (nếu có)."""
    if not text:
        return text
    if any(seq in text for seq in ("Ã", "Á»", "Ä", "Æ", "á»", "áº")):
        for enc in ("cp1252", "latin-1"):
            try:
                return text.encode(enc).decode("utf-8")
            except Exception:
                continue
    return text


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


def _classify_test1_topic(idea: str) -> tuple[str, int | None]:
    """Phân loại ngữ cảnh chủ đề ('tech_app' | 'company_hr' | 'general') và phát hiện số lượng liệt kê N (nếu có)."""
    low = idea.lower()
    m_cnt = re.search(r"\b([3-8])\s*(?:điều|lý do|bước|cách|bí quyết|nguyên tắc|lợi ích|sai lầm|điểm)\b", low)
    list_n = int(m_cnt.group(1)) if m_cnt else None

    hr_kws = (
        "công ty", "tuyển dụng", "gia nhập", "nên vào", "làm việc", "nhân sự",
        "môi trường", "văn hóa", "doanh nghiệp", "group", "tập đoàn", "sếp",
        "đồng nghiệp", "ứng tuyển", "phỏng vấn", "thực tập", "career", "hinton",
    )
    tech_kws = (
        "lập trình", "code", "api", "prompt", "phần mềm", "ứng dụng", "app ",
        "website", "server", "cloud", "chatgpt", "claude", "gemini", "github",
        "python", "javascript", "agent", "terminal", "công cụ ai",
    )
    hr_hits = sum(1 for k in hr_kws if k in low)
    tech_hits = sum(1 for k in tech_kws if k in low)
    if hr_hits >= 1 and hr_hits >= tech_hits:
        return "company_hr", list_n
    if tech_hits >= 1:
        return "tech_app", list_n
    return "general", list_n


def generate_storyboard_from_idea(idea: str, num_scenes: int = 5) -> list[dict[str, Any]]:
    """
    Dùng AI Brain (hoặc bộ chia phân cảnh thông minh dự phòng) biến ý tưởng / kịch bản dài
    thành nhiều phân cảnh nối tiếp nhau với nội dung và hoạt ảnh đúng ngữ cảnh.
    """
    idea_clean = (idea or "").strip()
    num_scenes = max(3, min(8, int(num_scenes or 5)))
    if not idea_clean:
        default_pool = [
            DEFAULT_STORYBOARD_SCENES[0],
            DEFAULT_STORYBOARD_SCENES[1],
            DEFAULT_STORYBOARD_SCENES[2],
            DEFAULT_STORYBOARD_SCENES[3],
            {
                "id": "sc_bento",
                "style": "bento_grid",
                "badge": "BENTO · HIỆU QUẢ ĐỒNG BỘ",
                "title": "TĂNG TỐC QUY TRÌNH X10",
                "subtitle": "Mọi chỉ số cốt lõi được trực quan hóa rõ ràng theo từng khung hình",
                "items": ["Tăng 300% hiệu quả truyền tải", "Giảm 70% công sức dựng tay", "Nhân bản hàng loạt siêu nhanh"],
                "narration": "Mọi chỉ số đều tăng trưởng rõ rệt giúp bạn nhân bản nội dung hàng loạt mà vẫn giữ chất lượng cao.",
                "duration": 6.5,
            },
            {
                "id": "sc_3d",
                "style": "hyperframes_3d",
                "badge": "3D GLASS · ĐẲNG CẤP STUDIO",
                "title": "CHIỀU SÂU 3D CHUYÊN NGHIỆP",
                "subtitle": "Ánh sáng quét nổi bật từng thẻ nội dung như video agency",
                "items": ["Hiệu ứng kính mờ 3D nổi bật", "Chuyển cảnh mượt mà 60 FPS"],
                "narration": "Hiệu ứng thẻ kính ba chiều kết hợp dải sáng quét giúp video có chiều sâu và thu hút mắt nhìn hơn hẳn.",
                "duration": 6.0,
            },
            {
                "id": "sc_cyber",
                "style": "cyber_viral",
                "badge": "LỘ TRÌNH · 3 BƯỚC TINH GỌN",
                "title": "TRIỂN KHAI CHỈ TRONG 3 BƯỚC",
                "subtitle": "Quy trình rõ ràng giúp ai cũng tạo được clip hoàn chỉnh",
                "items": ["Bước 1: Nhập ý tưởng hoặc kịch bản", "Bước 2: Chọn giọng đọc & kiểu hiệu ứng", "Bước 3: Xem trước và xuất MP4 ngay"],
                "narration": "Chỉ với ba bước đơn giản là nhập ý tưởng, chọn giọng đọc rồi xuất video, ai cũng có thể làm chủ dễ dàng.",
                "duration": 7.0,
            },
        ]
        cta_scene = DEFAULT_STORYBOARD_SCENES[4]
        core_need = max(2, num_scenes - 1)
        picked_defaults = default_pool[:core_need] + [cta_scene]
        out_defaults: list[dict[str, Any]] = []
        for idx, sc in enumerate(picked_defaults[:num_scenes]):
            sc_copy = dict(sc)
            sc_copy["id"] = f"sc_{idx+1}_{uuid.uuid4().hex[:4]}"
            suffix = str(sc_copy.get("badge") or f"PHÂN CẢNH {idx+1}").split("·", 1)[-1].strip()
            sc_copy["badge"] = f"0{idx+1} · {suffix}"
            out_defaults.append(sc_copy)
        return out_defaults

    topic_kind, list_n = _classify_test1_topic(idea_clean)
    if topic_kind == "tech_app":
        styles_cycle = [
            "ghost_kinetic", "browser_mockup", "big_stat_counter", "versus_split",
            "bento_grid", "hyperframes_3d", "cyber_viral", "quote_spotlight",
            "chapter_editorial", "orbital_pillars", "split_showcase",
        ]
        style_rule = (
            '- "style": MỖI PHÂN CẢNH CHỌN 1 KIỂU KHÁC NHAU (KHÔNG ĐƯỢC TRÙNG LẶP kiểu giữa các cảnh trong cùng 1 video) trong '
            '["ghost_kinetic", "browser_mockup", "big_stat_counter", "versus_split", "bento_grid", "hyperframes_3d", "cyber_viral", "quote_spotlight", "chapter_editorial", "orbital_pillars", "split_showcase"].\n'
        )
    else:
        styles_cycle = [
            "ghost_kinetic", "chapter_editorial", "versus_split", "orbital_pillars",
            "bento_grid", "hyperframes_3d", "split_showcase", "quote_spotlight",
        ]
        style_rule = (
            '- "style": MỖI PHÂN CẢNH BẮT BUỘC PHẢI LÀ 1 KIỂU KHÁC NHAU (TUYỆT ĐỐI KHÔNG TRÙNG LẶP KIỂU NÀO!) từ 8 kiểu sau:\n'
            '  ["ghost_kinetic", "chapter_editorial", "versus_split", "orbital_pillars", "bento_grid", "hyperframes_3d", "split_showcase", "quote_spotlight"].\n'
            '  TUYỆT ĐỐI KHÔNG dùng browser_mockup, cyber_viral hay big_stat_counter cho chủ đề công ty/tuyển dụng/đời sống/chia sẻ.\n'
            '  + ghost_kinetic: cảnh 1 Hook gây tò mò / đánh trúng tâm lý người xem.\n'
            '  + chapter_editorial / versus_split / orbital_pillars / bento_grid / hyperframes_3d / split_showcase: luân phiên KHÔNG TRÙNG cho các điều/lý do ở giữa (ưu tiên dùng versus_split cho điểm nào có sự đối lập giữa "đi làm chỗ khác" và "ở đây").\n'
            '  + quote_spotlight: cảnh kết & kêu gọi hành động (CTA) ngắn gọn.\n'
        )

    def _dedupe_styles(items_list: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Đảm bảo không có 2 cảnh nào dùng trùng hoạt ảnh trong cùng 1 clip (tối ưu giữ đầu=ghost_kinetic, cuối=quote_spotlight)."""
        used: set[str] = set()
        n_total = len(items_list)
        if n_total >= 2 and "quote_spotlight" in styles_cycle:
            items_list[-1]["style"] = "quote_spotlight"
            used.add("quote_spotlight")
        if n_total >= 1 and "ghost_kinetic" in styles_cycle:
            items_list[0]["style"] = "ghost_kinetic"
            used.add("ghost_kinetic")
        middle_pool = [s for s in styles_cycle if s not in used]
        for idx, sc in enumerate(items_list):
            if (idx == 0 and sc.get("style") == "ghost_kinetic") or (idx == n_total - 1 and n_total >= 2 and sc.get("style") == "quote_spotlight"):
                continue
            cur = sc.get("style")
            if cur in styles_cycle and cur not in used:
                used.add(cur)
            else:
                avail = [s for s in middle_pool if s not in used]
                if not avail:
                    avail = [s for s in styles_cycle if s != (items_list[idx - 1].get("style") if idx > 0 else "")]
                pick = avail[0] if avail else styles_cycle[idx % len(styles_cycle)]
                sc["style"] = pick
                used.add(pick)
        return items_list

    list_rule = ""
    if list_n:
        if num_scenes >= list_n + 2:
            list_rule = (
                f"- CẤU TRÚC {list_n} ĐIỂM BẮT BUỘC: Người dùng yêu cầu {list_n} điều/lý do và video có {num_scenes} cảnh -> "
                f"Cảnh 1 là Hook mở đầu, Cảnh 2 đến Cảnh {list_n + 1} MỖI CẢNH PHẢI LÀ ĐÚNG 1 ĐIỀU RIÊNG BIỆT (Điều 1 .. Điều {list_n}, KHÔNG gộp 2 điều, KHÔNG làm cảnh 'Tổng kết' thừa thãi), "
                "cảnh cuối là CTA kết nối ngắn gọn.\n"
            )
        else:
            list_rule = (
                f"- QUAN TRỌNG: Người dùng yêu cầu ĐÚNG {list_n} điểm/điều/lý do/bước. "
                f"Phải trình bày ĐẦY ĐỦ đủ cả {list_n} điểm xuyên suốt các phân cảnh, KHÔNG được bỏ sót điểm nào.\n"
            )

    # 1. Thử dùng AI Brain nếu đã cấu hình
    try:
        from gateway.brain import ollama
        m = ollama.model()
        if m:
            system = (
                "Bạn là biên kịch video ngắn (TikTok / Reels / Shorts) triệu view, chuyên viết câu chuyện thật sắc bén, gần gũi và cuốn hút.\n"
                f"Hãy viết kịch bản ĐÚNG {num_scenes} phân cảnh liên hoàn, mạch lạc.\n"
                "NGUYÊN TẮC NỘI DUNG BẮT BUỘC (VI PHẠM = THẤT BẠI):\n"
                "- CẤM VĂN MẪU HR SÁO RỖNG: Tuyệt đối KHÔNG dùng các cụm sáo rỗng kiểu 'bạn đang tìm kiếm môi trường lý tưởng', 'kiến tạo giá trị tuyệt vời', 'phát triển bền vững', 'đáng tin cậy', 'hãy cùng khám phá'.\n"
                "- CẤU TRÚC HOOK 3 GIÂY ĐẦU (Cảnh 1): Phải đánh trúng một nỗi đau đi làm rất thật, một nghịch lý hoặc câu hỏi gây tò mò khiến người xem muốn nghe tiếp ngay lập tức.\n"
                "- QUY TẮC 3 LỚP KHÔNG TRÙNG CHỮ: title là câu chốt ngắn cực sắc (3-6 từ mang tính tương phản hoặc lợi ích thật, vd 'LÀM THẬT, KHÔNG NỊNH NỌT'), subtitle giải thích bối cảnh đời thường (KHÔNG lặp chữ trong title), items nêu 2-3 chi tiết cụ thể sống động xảy ra hàng ngày (vd 'KPI chấm theo số, không theo cảm tính'), và narration kể tự nhiên như người trong cuộc chia sẻ thật lòng (KHÔNG đọc vẹt lại tiêu đề!).\n"
                "- TUYỆT ĐỐI KHÔNG BỊA ĐẶT ngành nghề, chức năng hay con số ảo mà người dùng không nói (ví dụ chỉ biết tên công ty 'Hinton Group' thì KHÔNG tự bịa lĩnh vực tài chính, hoa hồng hay % ảo).\n"
                "- Kiểm tra chính tả tiếng Việt chuẩn 100% (vd 'THĂNG TIẾN', không nhầm 'THẮNG TIẾN').\n"
                f"{list_rule}"
                "Trả về DUY NHẤT một mảng JSON hợp lệ (không thêm chữ giải thích), mỗi phần tử gồm:\n"
                f"{style_rule}"
                '- "badge": nhãn ngắn viết hoa rõ nghĩa (vd: "01 · SỰ THẬT", "02 · ĐIỀU SỐ 1", "03 · ĐIỀU SỐ 2", ...)\n'
                '- "title": câu chốt ngắn mạnh mẽ 3-7 từ, đúng chính tả, KHÔNG viết kiểu đề mục khô khan\n'
                '- "subtitle": 1 câu góc nhìn đời thường hoặc đối chiếu sắc nét (8-15 từ, KHÔNG lặp chữ với title)\n'
                '- "items": với quote_spotlight: [1 nút CTA tự nhiên]; với versus_split: đúng 2 vế đối chiếu trực diện ("Chỗ khác: ..." vs "Ở đây: ..."); với các kiểu khác: 2-3 chi tiết thực tế ngắn gọn. KHÔNG lặp lại "Điều 3:", "Bước 1:" hay "01." vào đầu mỗi item khi cả cảnh đang nói về đúng điều đó.\n'
                '- "narration": lời thoại tự nhiên có nhịp kể chuyện, đánh trúng cảm xúc để AI đọc thành tiếng (14-24 từ)\n'
            )
            prompt = f"Chủ đề / Kịch bản gốc:\n{idea_clean}\n\nSố phân cảnh cần tạo: {num_scenes}"
            raw = ollama._chat(m, system, prompt, timeout=28.0, local_ok=True)
            parsed = _extract_json_array(raw)
            if parsed and len(parsed) >= 2:
                out: list[dict[str, Any]] = []
                for idx, sc in enumerate(parsed[:num_scenes]):
                    st_raw = sc.get("style")
                    st = st_raw if st_raw in styles_cycle else styles_cycle[idx % len(styles_cycle)]
                    nar = str(sc.get("narration") or sc.get("subtitle") or sc.get("title") or "").strip()
                    word_cnt = max(6, len(nar.split()))
                    est_dur = round(max(4.0, min(14.0, word_cnt / 2.6 + 1.0)), 1)
                    items_raw = sc.get("items") or []
                    if not isinstance(items_raw, list):
                        items_raw = [str(items_raw)]
                    cleaned_items = _clean_scene_items([str(x).strip() for x in items_raw[:3] if str(x).strip()])
                    out.append({
                        "id": f"sc_{idx+1}_{uuid.uuid4().hex[:4]}",
                        "style": st,
                        "badge": str(sc.get("badge") or f"0{idx+1} · PHÂN CẢNH {idx+1}").strip(),
                        "title": str(sc.get("title") or f"PHÂN CẢNH {idx+1}").strip(),
                        "subtitle": str(sc.get("subtitle") or "").strip(),
                        "items": cleaned_items,
                        "narration": nar,
                        "duration": est_dur,
                    })
                return _dedupe_styles(out)
    except Exception:
        pass

    # 2. Bộ chia phân cảnh dự phòng thông minh (khi không có key AI hoặc người dùng dán kịch bản dài nhiều dòng)
    raw_chunks = [c.strip() for c in re.split(r"[\n\r]+|(?<=[.!?])\s+", idea_clean) if len(c.strip()) > 6]
    if len(raw_chunks) >= 3:
        scenes_out: list[dict[str, Any]] = []
        chunk_per_scene = max(1, (len(raw_chunks) + num_scenes - 1) // num_scenes)
        groups = [raw_chunks[i:i + chunk_per_scene] for i in range(0, len(raw_chunks), chunk_per_scene)]
        while len(groups) > num_scenes:
            groups[-2].extend(groups[-1])
            groups.pop()
        for idx, grp in enumerate(groups):
            nar = " ".join(grp)
            words = nar.split()
            title_txt = " ".join(words[:7]).upper()
            est_dur = round(max(4.5, min(15.0, len(words) / 2.6 + 1.0)), 1)
            scenes_out.append({
                "id": f"sc_{idx+1}_{uuid.uuid4().hex[:4]}",
                "style": styles_cycle[idx % len(styles_cycle)],
                "badge": f"0{idx+1} · PHÂN CẢNH {idx+1}",
                "title": title_txt,
                "subtitle": nar[:90] + ("..." if len(nar) > 90 else ""),
                "items": [g[:68] for g in grp[:3]],
                "narration": nar,
                "duration": est_dur,
            })
        return scenes_out

    # 3. Nếu là 1 câu chủ đề ngắn -> mở rộng đúng ngữ cảnh (Doanh nghiệp/HR vs Công nghệ vs Tổng quát)
    topic = idea_clean.rstrip(".!?")
    entity = re.sub(r"^(?:top\s*)?\d+\s*(?:điều|lý do|bước|cách|bí quyết|nguyên tắc|lợi ích|sai lầm|điểm)\s*(?:nên|cần|giúp|để|khi|về|vào|chọn|tại|của)?\s*", "", topic, flags=re.IGNORECASE).strip() or topic
    if topic_kind == "company_hr":
        templates_story = [
            ("ghost_kinetic", "01 · SỰ THẬT", f"ĐI LÀM SỢ NHẤT ĐIỀU GÌ?", f"Không phải việc khó — mà là cố mãi chẳng ai thấy ở {entity}", ["Làm thật, đánh giá thật", "Không đoán ý, không bè phái"], f"Đi làm sợ nhất không phải việc khó, mà là cố gắng mãi vẫn giậm chân tại chỗ. Đây là 5 lý do nhiều người chọn đi đường dài cùng {entity}."),
            ("chapter_editorial", "02 · ĐIỀU 1 · MÔI TRƯỜNG", "NÓI ĐƯỢC, LÀM ĐƯỢC, KHÔNG VÒNG VO", "Ý kiến của người mới vẫn được đặt lên bàn cân ngang hàng với sếp", ["Tranh luận thẳng trên công việc", "Lắng nghe trước, phán xét sau", "Không văn hóa nịnh nọt"], f"Điều đầu tiên ở {entity} là sự sòng phẳng trong giao tiếp: ý tưởng hay đến từ ai cũng được lắng nghe và thử nghiệm ngay."),
            ("versus_split", "03 · ĐIỀU 2 · LÊN TRÌNH", "CHẠY VIỆC VẶT HAY CỌ XÁT THẬT?", "Khác biệt lớn nhất sau 3 tháng đầu tiên bước chân vào đội ngũ", ["Chỗ khác: Làm việc lặp lại, tự bơi một mình", f"Tại {entity}: Kèm cặp 1-1 ngay trên dự án thật"], "Điều thứ hai là tốc độ trưởng thành: thay vì loay hoay làm việc vặt, bạn được va chạm bài toán thật có người đi trước gỡ rối."),
            ("orbital_pillars", "04 · ĐIỀU 3 · LỘ TRÌNH", "BIẾT RÕ MÌNH SẼ ĐI TỚI ĐÂU", "Không chờ đủ thâm niên mới được nhắc tên cho vị trí cao hơn", ["Mốc KPI từng quý rõ ràng", "Review năng lực minh bạch", "Đạt chuẩn là lên bậc ngay"], "Điều thứ ba là lộ trình thăng tiến đo bằng kết quả rõ ràng, để bạn luôn biết mình cần chinh phục cột mốc nào tiếp theo."),
            ("bento_grid", "05 · ĐIỀU 4 · ĐỒNG ĐỘI", "GẶP CA KHÓ KHÔNG BAO GIỜ BỊ BỎ RƠI", "Áp lực vẫn có, nhưng phía sau luôn có những người sẵn sàng chia lửa", ["Đồng nghiệp nhiệt tâm hỗ trợ", "Hỏi là chỉ, không giấu nghề", "Cùng chịu trách nhiệm đầu ra"], "Điều thứ tư là tinh thần đồng đội thật sự: lúc bế tắc luôn có người ngồi xuống cùng bạn tìm cách tháo gỡ thay vì đổ lỗi."),
            ("hyperframes_3d", "06 · ĐIỀU 5 · QUYỀN LỢI", "CÔNG SỨC ĐỔ RA ĐƯỢC GHI NHẬN ĐÚNG MỨC", "Minh bạch từ ngày đầu tiên để bạn toàn tâm tập trung vào chuyên môn", ["Thưởng theo đóng góp thực tế", "Ghi nhận công khai trước tập thể", "Chế độ rõ ràng ngay khi nhận việc"], "Và điều thứ năm là sự ghi nhận sòng phẳng: nỗ lực tạo ra giá trị thật luôn đi kèm thu nhập và đãi ngộ tương xứng."),
            ("quote_spotlight", "07 · CHỐT LẠI", f"CHỌN ĐÚNG ĐỘI ĐỂ ĐI XA CÙNG {entity.upper()}", "Một năm nữa bạn sẽ cảm ơn quyết định bắt đầu đúng chỗ ngày hôm nay", ["TÌM HIỂU & ỨNG TUYỂN ➔"], f"Nếu bạn cũng muốn một nơi làm thật, học nhanh và được ghi nhận xứng đáng, hãy tìm hiểu cơ hội tại {entity} ngay hôm nay."),
            ("split_showcase", "08 · NHÌN LẠI", "BẮT ĐẦU VỮNG CHẮC HƠN MỖI NGÀY", "Từ người mới làm quen đến người dẫn dắt đội ngũ", ["Hòa nhập nhanh tuần đầu", "Làm chủ việc tháng thứ 3", "Bứt phá vị trí mới"], "Chọn đúng môi trường làm việc tốt ngay từ đầu sẽ rút ngắn cho bạn rất nhiều năm thử sai."),
        ]
    elif topic_kind == "tech_app":
        templates_story = [
            ("ghost_kinetic", "01 · HOOK MỞ ĐẦU", f"SỰ THẬT VỀ {topic.upper()}", "Tại sao đa số mọi người vẫn đang bỏ lỡ công cụ này?", ["Tiết kiệm thời gian xử lý", "Tối ưu hiệu quả công việc"], f"Bạn đã thật sự khai thác hết sức mạnh của {topic} chưa? Rất nhiều người vẫn đang bỏ qua bước quan trọng nhất."),
            ("versus_split", "02 · SO SÁNH KHÁC BIỆT", "CÁCH CŨ VS CÁCH MỚI", f"Đừng làm {topic} theo lối mòn tốn công sức nữa", ["Làm thủ công: Mất nhiều giờ, dễ sai sót", "Ứng dụng thông minh: Gọn nhẹ, chính xác hơn"], f"Thay vì thao tác thủ công mất nhiều thời gian, quy trình tự động mới giúp công việc gọn nhẹ và đồng nhất hơn."),
            ("big_stat_counter", "03 · CHỈ SỐ THỰC TẾ", "HIỆU SUẤT TĂNG GẤP 3 LẦN", "Tiết kiệm đáng kể thời gian lặp lại mỗi tuần", ["Giảm 70% thao tác lặp lại"], f"Thực tế áp dụng giúp rút ngắn tới bảy mươi phần trăm thao tác lặp lại và nâng cao rõ rệt chất lượng đầu ra."),
            ("browser_mockup", "04 · MÔ PHỎNG THAO TÁC", f"TRIỂN KHAI {topic.upper()} CỰC NHANH", "Thiết lập đơn giản ngay trên giao diện trực quan", ["Chọn cấu hình phù hợp", "Tự động xử lý nhanh", "Xuất kết quả hoàn chỉnh"], f"Giao diện trực quan cho phép bạn thiết lập mọi thông số trên một màn hình duy nhất rồi nhận kết quả tức thì."),
            ("bento_grid", "05 · LỢI THẾ VƯỢT TRỘI", "HỆ THỐNG ĐỒNG BỘ", f"Làm chủ {topic} bài bản và bền vững", ["Tăng tốc độ hoàn thành", "Giảm sai sót thủ công", "Dễ dàng nhân rộng"], f"Mọi công đoạn đều được hệ thống hóa rõ ràng giúp bạn dễ dàng mở rộng khối lượng công việc mà không bị quá tải."),
            ("cyber_viral", "06 · LỘ TRÌNH 3 BƯỚC", "QUY TRÌNH TINH GỌN", "Từng bước cụ thể ai cũng áp dụng được ngay", ["Bước 1: Xác định mục tiêu", "Bước 2: Tự động hóa lặp lại", "Bước 3: Kiểm tra & tối ưu"], f"Chỉ với ba bước tinh gọn, bạn hoàn toàn có thể tự động hóa và tối ưu hiệu suất làm việc ngay hôm nay."),
            ("quote_spotlight", "07 · HÀNH ĐỘNG NGAY", f"BẮT ĐẦU {topic.upper()} HÔM NAY", "Trải nghiệm thực tế để thấy sự khác biệt rõ rệt", ["BẮT ĐẦU NGAY ➔"], f"Hãy lưu lại video này và bắt tay áp dụng {topic} ngay hôm nay để cảm nhận hiệu quả."),
            ("hyperframes_3d", "08 · TỔNG KẾT", "LÀM CHỦ CÔNG NGHỆ MỚI", "Sẵn sàng bứt phá giới hạn năng suất của bạn", ["Tạo lợi thế cạnh tranh", "Tiết kiệm thời gian mỗi ngày"], f"Chúc bạn áp dụng thành công và đạt được bước tiến mới trong công việc."),
        ]
    else:
        templates_story = [
            ("ghost_kinetic", "01 · MỞ ĐẦU", topic.upper(), "Những điểm cốt lõi quan trọng nhất bạn cần nắm rõ", ["Nhìn thẳng vào trọng tâm", "Ngắn gọn, dễ áp dụng"], f"Nếu bạn đang quan tâm đến {topic}, đừng bỏ qua những điểm quan trọng nhất được đúc kết ngay sau đây."),
            ("hyperframes_3d", "02 · ĐIỀU QUAN TRỌNG SỐ 1", "NỀN TẢNG VỮNG CHẮC", "Bắt đầu đúng hướng ngay từ những bước đầu tiên", ["Xác định đúng mục tiêu trọng tâm", "Tránh lan man mất thời gian"], f"Điều đầu tiên là cần xây dựng nền tảng rõ ràng để mọi bước đi phía sau đều đi đúng hướng và hiệu quả."),
            ("bento_grid", "03 · GIÁ TRỊ CỐT LÕI", "NHỮNG ĐIỂM KHÁC BIỆT", f"Lý do giúp {topic} mang lại kết quả bền vững", ["Tư duy thực tế, dễ triển khai", "Tập trung vào chất lượng lâu dài", "Tối ưu nguồn lực thông minh"], f"Điểm khác biệt nằm ở sự kết hợp giữa tư duy thực tế, chất lượng ổn định và cách tối ưu nguồn lực hợp lý."),
            ("versus_split", "04 · THAY ĐỔI TƯ DUY", "LỐI MÒN CŨ VS HƯỚNG ĐI MỚI", "Sự thay đổi nhỏ trong cách làm tạo khác biệt lớn", ["Làm theo thói quen cũ: Thiếu nhất quán, khó bứt phá", "Cách tiếp cận mới: Có hệ thống, đo lường được"], f"Thay vì lặp lại thói quen thiếu nhất quán, cách tiếp cận có hệ thống giúp bạn kiểm soát tốt hơn kết quả của mình."),
            ("hyperframes_3d", "05 · THỰC HÀNH HIỆU QUẢ", "BIẾN KIẾN THỨC THÀNH KẾT QUẢ", "Áp dụng từng bước nhỏ nhưng đều đặn mỗi ngày", ["Ưu tiên việc tạo giá trị thật", "Kiên trì cải tiến từng chi tiết"], f"Quan trọng nhất là đưa vào thực hành đều đặn từng ngày và liên tục điều chỉnh dựa trên phản hồi thực tế."),
            ("bento_grid", "06 · BÀI HỌC ĐÚC KẾT", "GIỮ VỮNG SỰ NHẤT QUÁN", "Thành quả lớn luôn đến từ kỷ luật và chất lượng", ["Đúng trọng tâm mỗi ngày", "Không ngừng nâng chuẩn bản thân"], f"Sự nhất quán và tinh thần cầu tiến sẽ giúp bạn tạo ra bước tiến rõ rệt theo thời gian."),
            ("quote_spotlight", "07 · HÀNH ĐỘNG NGAY", "BẮT ĐẦU NGAY HÔM NAY", "Thay đổi chỉ đến khi bạn thật sự bắt tay vào làm", ["KHÁM PHÁ NGAY ➔"], f"Hãy lưu lại nội dung này và bắt đầu hành động ngay hôm nay để tự mình kiểm chứng kết quả."),
            ("hyperframes_3d", "08 · TỔNG KẾT", "CHÚC BẠN THÀNH CÔNG", "Sẵn sàng cho chặng đường phát triển mới", ["Tự tin bứt phá", "Lan tỏa giá trị thật"], f"Cảm ơn bạn đã theo dõi, chúc bạn sớm đạt được mục tiêu mình đã đề ra."),
        ]

    if num_scenes <= 4:
        picked = [templates_story[0], templates_story[1], templates_story[2], templates_story[6]][:num_scenes]
    elif num_scenes == 5:
        picked = [templates_story[0], templates_story[1], templates_story[2], templates_story[3], templates_story[6]]
    elif num_scenes == 7:
        picked = templates_story[:7]
    else:
        picked = templates_story[:num_scenes]

    result = []
    for idx, (st, badge, ttl, sub, its, nar) in enumerate(picked):
        est_dur = round(max(4.5, len(nar.split()) / 2.6 + 1.0), 1)
        result.append({
            "id": f"sc_{idx+1}_{uuid.uuid4().hex[:4]}",
            "style": st,
            "badge": f"0{idx+1} · " + badge.split("·", 1)[-1].strip(),
            "title": ttl,
            "subtitle": sub,
            "items": its,
            "narration": nar,
            "duration": est_dur,
        })
    return _dedupe_styles(result)


def _extract_hero_stat(title: str, items: list[str]) -> str:
    """Rút con số thống kê thật (VD: 10X, 85%, 3.8X) — trả về rỗng nếu không có số liệu (không gắn chữ 'PRO' vô nghĩa)."""
    joined = " ".join([title] + items)
    m = re.search(r"(\d+(?:[.,]\d+)?\s*(?:%|x|X|lần|LẦN|s\b|S\b|phút|PHÚT|giờ|GIỜ|triệu|TRIỆU))", joined)
    if m:
        return m.group(1).upper().replace("LẦN", "X").strip()
    return ""


_SINGLE_ITEM_PREFIX_RE = re.compile(
    r"^(?:Điều|Lý\s*do|Điểm|Bước|Phần|Mục)\s*(?:số\s*)?(\d+)\s*[:.\-–]\s*(.+)$",
    flags=re.IGNORECASE,
)


def _clean_scene_items(items: list[str]) -> list[str]:
    """Loại bỏ tiền tố lặp vô lý kiểu 'Điều 3: ...' trong thẻ con 01/02/03 (giữ nguyên nếu 1 cảnh gộp >=2 điều khác nhau)."""
    if not items:
        return items
    matched_nums: set[str] = set()
    for it in items:
        m = _SINGLE_ITEM_PREFIX_RE.match(it.strip())
        if m:
            matched_nums.add(m.group(1))
    if len(matched_nums) != 1:
        return items
    cleaned: list[str] = []
    for it in items:
        s = it.strip()
        m = _SINGLE_ITEM_PREFIX_RE.match(s)
        if m:
            rest = m.group(2).strip()
            if rest:
                s = rest[0].upper() + rest[1:]
        cleaned.append(s)
    return cleaned


def _render_scene_markup(
    idx: int,
    style: str,
    badge: str,
    raw_title: str,
    subtitle: str,
    items: list[str],
    aspect: str,
) -> str:
    """Sinh cấu trúc HTML riêng biệt cho từng phong cách đồ họa (4 layout hoàn toàn khác nhau)."""
    items = _clean_scene_items(items)
    safe_sub = html_lib.escape(subtitle)
    safe_badge = html_lib.escape(badge)

    if style == "ghost_kinetic":
        # 1. GHOST-EDITOR KINETIC: Sân khấu giữa màn hình, vệt sáng quét sau từ khóa, sóng radar + vòng quỹ đạo chữ nổi
        t_words = raw_title.split()
        split_at = max(1, (len(t_words) * 3) // 5) if len(t_words) >= 3 else len(t_words)
        title_inner = " ".join(
            f'<span class="k-word {"k-accent-pill" if wi >= split_at else ""}" style="animation-delay: {0.06 + wi * 0.08:.2f}s;">{html_lib.escape(wd)}</span>'
            for wi, wd in enumerate(t_words)
        )
        chips_html = "".join(
            f'<div class="kinetic-chip" data-step="{ii}" style="animation-delay: {0.38 + ii * 0.16:.2f}s; --tilt: {(-2.4 if ii % 2 == 0 else 2.2)}deg;"><span class="chip-pulse"></span><span>{html_lib.escape(it)}</span></div>'
            for ii, it in enumerate(items[:3])
        )
        return f"""
        <section class="scene style-ghost_kinetic" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="scene-bg bg-kinetic-sweep"></div>
            <div class="sonar-ring r1"></div>
            <div class="sonar-ring r2"></div>
            <div class="sonar-ring r3"></div>
            <div class="scene-inner kinetic-stage">
                <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                <h1 class="main-title kinetic-huge">{title_inner}</h1>
                {f'<div class="kinetic-quote">{safe_sub}</div>' if safe_sub else ''}
                {f'<div class="kinetic-chips">{chips_html}</div>' if chips_html else ''}
            </div>
        </section>"""

    if style == "bento_grid":
        # 2. SKILLRY BENTO GRID: Dashboard có biểu đồ SVG động (cột số liệu HOẶC đường cong tăng trưởng có hạt sáng chạy) + lưới Bento bất đối xứng
        hero_stat = html_lib.escape(_extract_hero_stat(raw_title, items))
        grid_cols = "repeat(3, 1fr)" if aspect == "16:9" and len(items) >= 3 else "repeat(2, 1fr)"
        tags = ["TRỌNG TÂM", "THỰC TẾ", "GIÁ TRỊ", "NỔI BẬT"]
        glyphs = ["◆", "⚡", "★", "▲"]
        tiles_html = ""
        for ii, it in enumerate(items[:4]):
            span_cls = "bento-span2" if (len(items) == 3 and ii == 2 and aspect != "16:9") else ""
            tiles_html += f"""
            <div class="bento-tile {span_cls}" data-step="{ii}" style="animation-delay: {0.28 + ii * 0.16:.2f}s;">
                <div class="bento-tile-top">
                    <span class="bento-glyph">{glyphs[ii % len(glyphs)]}</span>
                    <span class="bento-chip">{tags[ii % len(tags)]}</span>
                </div>
                <div class="bento-tile-text">{html_lib.escape(it)}</div>
            </div>"""
        if hero_stat:
            hero_card_inner = f"""
                <div class="bento-hero-left">
                    <div class="bento-hero-stat">{hero_stat}</div>
                    {f'<div class="bento-hero-sub">{safe_sub}</div>' if safe_sub else ''}
                </div>
                <div class="bento-bars">
                    <span class="b-bar" style="--bh: 42%; animation-delay: 0.15s;"></span>
                    <span class="b-bar" style="--bh: 65%; animation-delay: 0.25s;"></span>
                    <span class="b-bar" style="--bh: 82%; animation-delay: 0.35s;"></span>
                    <span class="b-bar b-peak" style="--bh: 100%; animation-delay: 0.45s;"></span>
                </div>"""
        else:
            hero_card_inner = f"""
                <div class="bento-hero-left">
                    <div class="bento-editorial-kicker">✦ {safe_badge}</div>
                    {f'<div class="bento-hero-sub">{safe_sub}</div>' if safe_sub else ''}
                </div>
                <div class="bento-spark-box">
                    <svg class="bento-spark-svg" viewBox="0 0 180 86" fill="none">
                        <defs>
                            <linearGradient id="bgGrad_{idx}" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="currentColor" stop-opacity="0.42"/>
                                <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
                            </linearGradient>
                        </defs>
                        <line x1="12" y1="68" x2="168" y2="68" stroke="rgba(255,255,255,0.14)" stroke-width="1.5" stroke-dasharray="4 4"/>
                        <line x1="12" y1="40" x2="168" y2="40" stroke="rgba(255,255,255,0.10)" stroke-width="1.5" stroke-dasharray="4 4"/>
                        <path class="spark-area" d="M 14 70 C 48 68, 66 48, 96 42 C 122 36, 142 18, 166 12 L 166 78 L 14 78 Z" fill="url(#bgGrad_{idx})"/>
                        <path class="spark-line" d="M 14 70 C 48 68, 66 48, 96 42 C 122 36, 142 18, 166 12" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
                        <circle class="spark-node n1" cx="56" cy="56" r="5" fill="#FFFFFF"/>
                        <circle class="spark-node n2" cx="114" cy="34" r="5" fill="#FFFFFF"/>
                        <circle class="spark-node n3" cx="166" cy="12" r="7" fill="#FFFFFF"/>
                    </svg>
                </div>"""
        return f"""
        <section class="scene style-bento_grid" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="scene-bg bg-bento-dots"></div>
            <div class="scene-inner bento-stage">
                <div class="bento-head">
                    <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                    <h1 class="main-title bento-title">{html_lib.escape(raw_title)}</h1>
                </div>
                <div class="bento-hero-card">
                    {hero_card_inner}
                </div>
                <div class="bento-grid-wrap" style="grid-template-columns: {grid_cols};">
                    {tiles_html}
                </div>
            </div>
        </section>"""

    if style == "versus_split":
        # 5. SO SÁNH ĐỐI ĐẦU 50/50 (Chỗ khác ❌ vs Thực tế ✅ + biểu tượng VS xoay xung kích)
        left_txt = items[0] if len(items) >= 1 else "Đi làm kiểu cũ: Cố gắng âm thầm, thiếu minh bạch"
        right_txt = items[1] if len(items) >= 2 else (subtitle or "Ở đây: Trao quyền sớm, đo bằng kết quả thật")
        return f"""
        <section class="scene style-versus_split" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="scene-bg bg-versus-split"></div>
            <div class="scene-inner vs-stage">
                <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                <h1 class="main-title vs-title">{html_lib.escape(raw_title)}</h1>
                {f'<p class="sub-title">{safe_sub}</p>' if safe_sub else ''}
                <div class="vs-grid">
                    <div class="vs-card vs-bad" data-step="0">
                        <div class="vs-pill bad">✕ THỰC TẾ CŨ</div>
                        <div class="vs-card-txt">{html_lib.escape(left_txt)}</div>
                    </div>
                    <div class="vs-center-orb"><span class="vs-ring-pulse"></span><span>VS</span></div>
                    <div class="vs-card vs-good" data-step="1">
                        <div class="vs-pill good">✓ KHÁC BIỆT THẬT</div>
                        <div class="vs-card-txt">{html_lib.escape(right_txt)}</div>
                    </div>
                </div>
            </div>
        </section>"""

    if style == "big_stat_counter":
        # 6. VÒNG TRÒN SỐ LIỆU & ĐỒNG HỒ ĐẾM LIVE (SVG radial gauge + counting number)
        stat_str = _extract_hero_stat(raw_title, items)
        m_num = re.search(r"(\d+(?:[.,]\d+)?)\s*(.*)$", stat_str)
        target_num = float((m_num.group(1) if m_num else "100").replace(",", "."))
        suffix = (m_num.group(2) if m_num else "%").strip()
        is_float = "." in (m_num.group(1) if m_num else "")
        note_txt = items[0] if items else subtitle
        return f"""
        <section class="scene style-big_stat_counter" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="scene-inner stat-stage">
                <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                <div class="gauge-wrap">
                    <svg class="gauge-svg" viewBox="0 0 240 240">
                        <circle class="gauge-bg" cx="120" cy="120" r="100" />
                        <circle class="gauge-fg" id="gaugeRing_{idx}" cx="120" cy="120" r="100" stroke-dasharray="628.3" stroke-dashoffset="628.3" />
                    </svg>
                    <div class="gauge-center">
                        <div class="gauge-num" id="gaugeNum_{idx}" data-target="{target_num}" data-suffix="{html_lib.escape(suffix)}" data-float="{1 if is_float else 0}">0{html_lib.escape(suffix)}</div>
                        <div class="gauge-cap">CHỈ SỐ NỔI BẬT</div>
                    </div>
                </div>
                <h1 class="main-title stat-title">{html_lib.escape(raw_title)}</h1>
                {f'<div class="stat-pill">{html_lib.escape(note_txt)}</div>' if note_txt else ''}
            </div>
        </section>"""

    if style == "browser_mockup":
        # 7. KHUNG CỬA SỔ ỨNG DỤNG / TERMINAL 3D MOCKUP
        line1 = items[0] if len(items) >= 1 else raw_title
        line2 = items[1] if len(items) >= 2 else (subtitle or "Tự động phân tích & tạo motion")
        line3 = items[2] if len(items) >= 3 else "✓ Đã xuất video chuẩn 60 FPS"
        return f"""
        <section class="scene style-browser_mockup" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="scene-inner mock-stage">
                <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                <h1 class="main-title mock-title">{html_lib.escape(raw_title)}</h1>
                <div class="mock-window">
                    <div class="mock-bar">
                        <span class="dot d-r"></span><span class="dot d-y"></span><span class="dot d-g"></span>
                        <span class="mock-url">showcase://presentation</span>
                    </div>
                    <div class="mock-body">
                        <div class="mock-prompt-box">
                            <span class="mock-cursor-tag">ĐIỂM CHÍNH</span>
                            <div class="mock-typing">{html_lib.escape(line1)}</div>
                        </div>
                        <div class="mock-status-row">
                            <div class="mock-chip c1">⚡ {html_lib.escape(line2)}</div>
                            <div class="mock-chip c2">{html_lib.escape(line3)}</div>
                        </div>
                        <div class="mock-prog-bar"><div class="mock-prog-fill"></div></div>
                    </div>
                </div>
                {f'<p class="sub-title">{safe_sub}</p>' if safe_sub else ''}
            </div>
        </section>"""

    if style == "chapter_editorial":
        # 9. EDITORIAL TẠP CHÍ KHÔNG KHUNG: Đường ray dọc tự vẽ + các dòng mở có vệt sáng & dấu kiểm SVG (khác hoàn toàn kiểu thẻ hộp!)
        chap_num = f"0{idx + 1}"
        ribbons = "".join(
            f'<div class="chap-row" data-step="{ii}" style="animation-delay: {0.30 + ii * 0.22:.2f}s;"><div class="chap-node"><span class="chap-check">✓</span></div><div class="chap-txt">{html_lib.escape(it)}</div></div>'
            for ii, it in enumerate(items[:4])
        )
        return f"""
        <section class="scene style-chapter_editorial" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="scene-bg bg-editorial-warm"></div>
            <div class="chap-watermark">{chap_num}</div>
            <div class="scene-inner chap-stage">
                <div class="badge chap-badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                <h1 class="main-title chap-title">{html_lib.escape(raw_title)}</h1>
                <div class="chap-rule"></div>
                {f'<p class="sub-title chap-sub">{safe_sub}</p>' if safe_sub else ''}
                <div class="chap-timeline-wrap">
                    <div class="chap-spine-track"><div class="chap-spine-fill"></div></div>
                    <div class="chap-list">{ribbons}</div>
                </div>
            </div>
        </section>"""

    if style == "orbital_pillars":
        # 10. HỆ THỐNG VÒNG QUỸ ĐẠO TRÒN XOAY LIÊN TỤC (SVG Radar Rings + Chùm vệ tinh kết nối xung quanh — KHÔNG còn danh sách thẻ dọc!)
        sat_positions = ["sat-tl", "sat-tr", "sat-b", "sat-bl"]
        sats_html = "".join(
            f'<div class="orb-sat {sat_positions[ii % len(sat_positions)]}" data-step="{ii}" style="animation-delay: {0.28 + ii * 0.18:.2f}s;"><div class="orb-sat-badge">◆</div><div class="orb-sat-txt">{html_lib.escape(it)}</div></div>'
            for ii, it in enumerate(items[:4])
        )
        return f"""
        <section class="scene style-orbital_pillars" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="scene-bg bg-orbital-cosmos"></div>
            <div class="scene-inner orb-stage">
                <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                <div class="orb-arena">
                    <svg class="orb-svg-rings" viewBox="0 0 500 500" fill="none">
                        <circle class="orb-ring-cw" cx="250" cy="250" r="210" stroke="currentColor" stroke-width="2" stroke-dasharray="14 10" opacity="0.45"/>
                        <circle class="orb-ring-ccw" cx="250" cy="250" r="160" stroke="currentColor" stroke-width="2.5" stroke-dasharray="60 18 12 18" opacity="0.7"/>
                        <circle cx="250" cy="250" r="115" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
                        <line class="orb-beam" x1="250" y1="250" x2="100" y2="95" stroke="currentColor" stroke-width="2" stroke-dasharray="6 6" opacity="0.5"/>
                        <line class="orb-beam" x1="250" y1="250" x2="400" y2="95" stroke="currentColor" stroke-width="2" stroke-dasharray="6 6" opacity="0.5"/>
                        <line class="orb-beam" x1="250" y1="250" x2="250" y2="430" stroke="currentColor" stroke-width="2" stroke-dasharray="6 6" opacity="0.5"/>
                    </svg>
                    <div class="orb-core-circle">
                        <h1 class="main-title orb-title">{html_lib.escape(raw_title)}</h1>
                    </div>
                    {sats_html}
                </div>
                {f'<p class="sub-title orb-sub">{safe_sub}</p>' if safe_sub else ''}
            </div>
        </section>"""

    if style == "split_showcase":
        # 11. BẬC THANG LỘ TRÌNH LEO DẦN LÊN CAO + ĐƯỜNG KẺ SVG DẪN SÁNG
        steps_list = items[:3] if items else [raw_title]
        milestones = "".join(
            f'<div class="stair-step step-lvl-{ii}" data-step="{ii}" style="animation-delay: {0.26 + ii * 0.22:.2f}s;"><span class="stair-num">BƯỚC {ii+1}</span><span class="stair-txt">{html_lib.escape(it)}</span></div>'
            for ii, it in enumerate(steps_list)
        )
        return f"""
        <section class="scene style-split_showcase" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="scene-bg bg-split-amber"></div>
            <div class="scene-inner split-stage">
                <div class="split-hero">
                    <div class="split-beam"></div>
                    <div class="split-hero-body">
                        <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                        <h1 class="main-title split-title">{html_lib.escape(raw_title)}</h1>
                        {f'<p class="sub-title split-sub">{safe_sub}</p>' if safe_sub else ''}
                    </div>
                </div>
                <div class="staircase-wrap">
                    <svg class="stair-svg" viewBox="0 0 600 120" fill="none" preserveAspectRatio="none">
                        <path class="stair-path-bg" d="M 30 98 L 210 98 L 210 56 L 395 56 L 395 16 L 570 16" stroke="rgba(255,255,255,0.12)" stroke-width="4"/>
                        <path class="stair-path-glow" d="M 30 98 L 210 98 L 210 56 L 395 56 L 395 16 L 570 16" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
                    </svg>
                    <div class="stair-stack">{milestones}</div>
                </div>
            </div>
        </section>"""

    if style == "quote_spotlight":
        # 8. ÁNH ĐÈN SPOTLIGHT SÂN KHẤU ĐUNG ĐƯA + HẠT SÁNG BAY LÊN + CON TRỎ CHUỘT CLICK CTA
        cta_txt = items[0] if items else "TRẢI NGHIỆM NGAY ➔"
        return f"""
        <section class="scene style-quote_spotlight" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="scene-bg bg-spotlight-gold"></div>
            <div class="spot-cone"></div>
            <div class="spot-halo"></div>
            <div class="spot-mote m1"></div><div class="spot-mote m2"></div><div class="spot-mote m3"></div><div class="spot-mote m4"></div>
            <div class="scene-inner spot-stage">
                <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                <h1 class="main-title spot-title">{html_lib.escape(raw_title)}</h1>
                {f'<p class="sub-title spot-sub">{safe_sub}</p>' if safe_sub else ''}
                <div class="cta-wrap">
                    <div class="cta-btn">
                        <span>{html_lib.escape(cta_txt)}</span>
                        <div class="cta-ripple"></div>
                    </div>
                    <svg class="cta-cursor" viewBox="0 0 36 36"><path d="M7 4 L29 17 L18 20 L14 31 Z" fill="#FFFFFF" stroke="#061018" stroke-width="2.5"/></svg>
                </div>
            </div>
        </section>"""

    if style == "cyber_viral":
        # 3. REMOTION CYBER HUD: Khung HUD góc, tia laser quét, equalizer sóng âm, timeline dọc
        steps_html = ""
        for ii, it in enumerate(items[:4]):
            steps_html += f"""
            <div class="cyber-step" data-step="{ii}" style="animation-delay: {0.35 + ii * 0.18:.2f}s;">
                <div class="cyber-node"><span>0{ii+1}</span></div>
                <div class="cyber-step-box">
                    <div class="cyber-tag">ĐIỂM 0{ii+1}</div>
                    <div class="cyber-step-txt">{html_lib.escape(it)}</div>
                </div>
            </div>"""
        return f"""
        <section class="scene style-cyber_viral" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="hud-frame">
                <span class="hud-c tl"></span><span class="hud-c tr"></span>
                <span class="hud-c bl"></span><span class="hud-c br"></span>
            </div>
            <div class="scanline"></div>
            <div class="scene-inner cyber-stage">
                <div class="cyber-top-row">
                    <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                    <div class="eq-bars">
                        <i style="animation-delay:0s"></i><i style="animation-delay:0.12s"></i><i style="animation-delay:0.24s"></i><i style="animation-delay:0.08s"></i><i style="animation-delay:0.18s"></i>
                    </div>
                </div>
                <h1 class="main-title cyber-glitch">{html_lib.escape(raw_title)}</h1>
                {f'<p class="sub-title cyber-sub">{safe_sub}</p>' if safe_sub else ''}
                <div class="cyber-timeline">
                    <div class="cyber-rail"></div>
                    {steps_html}
                </div>
            </div>
        </section>"""

    # 4. HEYGEN HYPERFRAMES 3D: Lưới sàn 3D cuộn liên tục + Khối lăng trụ SVG xoay + Lớp kính parallax 3D sống động
    cards_html = ""
    for ii, it in enumerate(items[:4]):
        dir_cls = "hf-from-left" if ii % 2 == 0 else "hf-from-right"
        cards_html += f"""
        <div class="hf-card {dir_cls}" data-step="{ii}" style="animation-delay: {0.34 + ii * 0.18:.2f}s;">
            <div class="card-icon">◈</div>
            <div class="card-text">{html_lib.escape(it)}</div>
        </div>"""
    return f"""
    <section class="scene style-hyperframes_3d" id="scene_{idx}" data-style="{style}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
        <div class="scene-bg bg-hyper-horizon"></div>
        <div class="persp-floor"></div>
        <div class="hf-prism-float">
            <svg viewBox="0 0 120 120" fill="none">
                <polygon points="60,8 110,36 110,84 60,112 10,84 10,36" stroke="currentColor" stroke-width="2.5" fill="rgba(255,255,255,0.03)"/>
                <polyline points="10,36 60,64 110,36" stroke="currentColor" stroke-width="2"/>
                <line x1="60" y1="64" x2="60" y2="112" stroke="currentColor" stroke-width="2"/>
            </svg>
        </div>
        <div class="scene-inner hf-stage">
            <div class="hf-hero-glass">
                <div class="hf-sheen"></div>
                <div class="badge"><span class="badge-dot"></span><span>{safe_badge}</span></div>
                <h1 class="main-title">{html_lib.escape(raw_title)}</h1>
                {f'<p class="sub-title">{safe_sub}</p>' if safe_sub else ''}
            </div>
            <div class="hf-deck">
                {cards_html}
            </div>
        </div>
    </section>"""


def build_storyboard_html(
    scenes: list[dict[str, Any]],
    accent_color: str = "#00E5FF",
    aspect: str = "9:16",
    auto_play: bool = True,
) -> str:
    """
    Tạo HTML5 timeline đa phân cảnh liên hoàn (Full Clip Player & Renderer):
    - Hỗ trợ 4 style (HyperFrames 3D, Ghost-Editor Kinetic, Skillry Bento, Remotion Cyber)
    - Chuyển cảnh mượt mà giữa các scene
    - Phụ đề Kinetic chạy từng chữ khớp theo thời lượng từng cảnh
    - window.__seekTo(global_ms) đồng bộ chính xác 100% khi render MP4 qua CDP
    """
    if not scenes:
        scenes = [dict(s) for s in DEFAULT_STORYBOARD_SCENES]

    accent = (accent_color or "").strip() or "#00E5FF"
    if aspect == "16:9":
        w, h = 1920, 1080
        pad_css = "52px 84px 128px"
        title_size = 62
        sub_size = 25
        card_pad = "18px 24px"
        card_text_size = 21
        caption_size = 34
        caption_bottom = 44
    elif aspect == "1:1":
        w, h = 1080, 1080
        pad_css = "56px 56px 136px"
        title_size = 56
        sub_size = 23
        card_pad = "16px 22px"
        card_text_size = 20
        caption_size = 32
        caption_bottom = 44
    else:  # 9:16
        w, h = 1080, 1920
        pad_css = "92px 62px 230px"
        title_size = 74
        sub_size = 30
        card_pad = "24px 28px"
        card_text_size = 26
        caption_size = 42
        caption_bottom = 110

    # Chuẩn bị timeline từng scene (tự khử mojibake nếu có)
    timeline = []
    cursor_ms = 0.0
    for idx, sc in enumerate(scenes):
        dur_s = max(2.0, float(sc.get("duration") or 5.0))
        dur_ms = dur_s * 1000.0
        style = sc.get("style") if sc.get("style") in TEST1_TEMPLATES else "hyperframes_3d"
        narration = _fix_mojibake(str(sc.get("narration") or "").strip())
        words = narration.split() if narration else []
        word_times = sc.get("word_times") if isinstance(sc.get("word_times"), list) else None
        if not word_times and words:
            word_times = _estimate_weighted_word_times(words, int(dur_ms * 0.90))
        timeline.append({
            "idx": idx,
            "start_ms": cursor_ms,
            "end_ms": cursor_ms + dur_ms,
            "dur_ms": dur_ms,
            "style": style,
            "narration": narration,
            "words": words,
            "word_times": word_times or [],
        })
        cursor_ms += dur_ms

    total_ms = max(1000.0, cursor_ms)

    # Render HTML từng phân cảnh với 4 layout riêng biệt + thanh tiến trình segmented phía trên
    seg_bars_html = ""
    scenes_html = ""
    for idx, sc in enumerate(scenes):
        t_info = timeline[idx]
        style = t_info["style"]
        meta = TEST1_TEMPLATES.get(style, TEST1_TEMPLATES["hyperframes_3d"])
        badge = _fix_mojibake(str(sc.get("badge") or meta["badge"]))
        raw_title = _fix_mojibake(str(sc.get("title") or meta["default_title"]).strip())
        subtitle = _fix_mojibake(str(sc.get("subtitle") or "").strip())
        items = [_fix_mojibake(str(x).strip()) for x in (sc.get("items") or []) if str(x).strip()]

        seg_bars_html += f'<div class="seg-track" style="flex: {t_info["dur_ms"]};"><div class="seg-fill" id="segFill_{idx}"></div></div>'
        scenes_html += _render_scene_markup(idx, style, badge, raw_title, subtitle, items, aspect)

    timeline_json = json.dumps(timeline, ensure_ascii=False)
    auto_play_js = "true" if auto_play else "false"

    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>test 1 — Multi-Scene Clip Studio</title>
<style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body, html {{
        width: 100%; height: 100%;
        background: #070A11;
        color: #FFFFFF;
        font-family: 'Segoe UI', 'Be Vietnam Pro', system-ui, -apple-system, sans-serif;
        overflow: hidden;
        display: flex; justify-content: center; align-items: center;
    }}
    .canvas-container {{
        width: {w}px; height: {h}px;
        flex-shrink: 0;
        position: relative;
        background: radial-gradient(circle at 50% 18%, {accent}26 0%, #070A11 74%);
        overflow: hidden;
    }}
    .bg-grid {{
        position: absolute; inset: 0;
        background-size: 56px 56px;
        background-image:
            linear-gradient(to right, rgba(255,255,255,0.032) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.032) 1px, transparent 1px);
        z-index: 1; pointer-events: none;
    }}
    .orb {{
        position: absolute; border-radius: 50%; filter: blur(95px); opacity: 0.42; z-index: 2; pointer-events: none;
    }}
    .orb-1 {{ width: 540px; height: 540px; background: {accent}; top: -140px; right: -120px; animation: orbDrift 12s ease-in-out infinite alternate; }}
    .orb-2 {{ width: 460px; height: 460px; background: #8B5CF6; bottom: -120px; left: -120px; animation: orbDrift 15s ease-in-out infinite alternate-reverse; }}

    /* Story segmented header */
    .story-header {{
        position: absolute; top: 28px; left: 48px; right: 48px; z-index: 30;
        display: flex; flex-direction: column; gap: 12px;
    }}
    .seg-row {{ display: flex; gap: 8px; width: 100%; }}
    .seg-track {{ height: 6px; border-radius: 99px; background: rgba(255,255,255,0.16); overflow: hidden; }}
    .seg-fill {{ height: 100%; width: 0%; background: linear-gradient(90deg, {accent}, #FFFFFF); box-shadow: 0 0 12px {accent}; }}
    .story-meta {{
        display: flex; justify-content: space-between; align-items: center;
        font-size: 16px; font-weight: 800; color: rgba(255,255,255,0.65); letter-spacing: 0.06em;
    }}

    /* Scene Layer */
    .scene {{
        position: absolute; inset: 0;
        padding: {pad_css};
        display: flex; flex-direction: column; justify-content: center;
        pointer-events: none;
        perspective: 1200px;
    }}
    .scene-inner {{
        display: flex; flex-direction: column; gap: 26px; width: 100%;
    }}

    .badge {{
        align-self: flex-start; display: inline-flex; align-items: center; gap: 10px;
        padding: 9px 22px; border-radius: 999px;
        background: rgba(255,255,255,0.08); border: 1.5px solid {accent}99; color: {accent};
        font-size: 19px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
        box-shadow: 0 0 24px {accent}44;
        animation: animSlideDown 0.5s cubic-bezier(0.16, 1, 0.3, 1) both;
    }}
    .badge-dot {{ width: 10px; height: 10px; border-radius: 50%; background: {accent}; box-shadow: 0 0 10px {accent}; }}

    .main-title {{
        font-size: {title_size}px; font-weight: 900; line-height: 1.28; letter-spacing: -0.02em;
        padding: 4px 0 8px;
        background: linear-gradient(135deg, #FFFFFF 0%, #E5E7EB 55%, {accent} 100%);
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        text-transform: uppercase;
        animation: animScaleUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) both;
    }}
    .sub-title {{
        font-size: {sub_size}px; font-weight: 500; line-height: 1.42; color: #CBD5E1; max-width: 94%;
        animation: animFadeUp 0.65s ease 0.15s both;
    }}
    .features-list {{ display: grid; gap: 18px; margin-top: 6px; }}
    .card-icon {{
        width: 48px; height: 48px; border-radius: 12px; flex-shrink: 0;
        display: flex; align-items: center; justify-content: center;
        background: {accent}22; border: 1.5px solid {accent}88; color: {accent};
        font-size: 19px; font-weight: 900;
    }}
    .card-text {{ font-size: {card_text_size}px; font-weight: 700; line-height: 1.35; color: #F8FAFC; }}

    /* Scene Ambient Backdrops (mỗi style một bầu không khí màu riêng biệt) */
    .scene-bg {{ position: absolute; inset: 0; pointer-events: none; z-index: 1; }}
    .bg-kinetic-sweep {{ background: radial-gradient(circle at 50% 42%, {accent}28 0%, transparent 62%); animation: animPulseGlow 5s ease-in-out infinite alternate; }}
    .bg-editorial-warm {{ background: linear-gradient(155deg, rgba(245, 158, 11, 0.14) 0%, rgba(15, 23, 42, 0.92) 48%, rgba(6, 182, 212, 0.12) 100%); }}
    .bg-versus-split {{ background: linear-gradient(160deg, rgba(239, 68, 68, 0.18) 0%, rgba(10, 14, 24, 0.94) 48%, {accent}22 100%); }}
    .bg-orbital-cosmos {{ background: radial-gradient(circle at 50% 50%, rgba(139, 92, 246, 0.24) 0%, rgba(10, 16, 30, 0.92) 60%); }}
    .bg-bento-dots {{ background-image: radial-gradient(rgba(255,255,255,0.08) 1.5px, transparent 1.5px); background-size: 28px 28px; opacity: 0.7; }}
    .bg-hyper-horizon {{ background: linear-gradient(180deg, rgba(236, 72, 153, 0.16) 0%, rgba(7, 10, 17, 0.85) 55%, {accent}24 100%); }}
    .bg-split-amber {{ background: radial-gradient(circle at 85% 15%, rgba(251, 191, 36, 0.20) 0%, transparent 50%), radial-gradient(circle at 15% 85%, {accent}22 0%, transparent 55%); }}
    .bg-spotlight-gold {{ background: radial-gradient(circle at 50% 25%, rgba(251, 191, 36, 0.16) 0%, transparent 64%); }}

    /* Active Step Spotlight synced with Voiceover */
    [data-step] {{ transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease, opacity 0.25s ease; }}
    [data-step].is-now {{ transform: scale(1.035) translateY(-2px); box-shadow: 0 0 32px {accent}44 !important; border-color: {accent} !important; opacity: 1 !important; }}

    /* === STYLE 1: HYPERFRAMES 3D LAUNCH === */
    .persp-floor {{
        position: absolute; left: -24%; right: -24%; bottom: -8%; height: 46%;
        background-size: 64px 64px;
        background-image: linear-gradient(to right, {accent}2E 1.5px, transparent 1.5px), linear-gradient(to top, {accent}2E 1.5px, transparent 1.5px);
        transform: perspective(560px) rotateX(64deg);
        opacity: 0.65; pointer-events: none; z-index: 2;
        mask-image: linear-gradient(to top, rgba(0,0,0,0.95), transparent);
        animation: animFloorScroll 4.5s linear infinite;
    }}
    .hf-prism-float {{
        position: absolute; right: 44px; top: 108px; width: 105px; height: 105px;
        color: {accent}; opacity: 0.55; z-index: 3; pointer-events: none;
        filter: drop-shadow(0 0 18px {accent}66);
        animation: animPrismSpin 10s linear infinite;
    }}
    .hf-stage {{ gap: 24px; animation: stageTilt 6s ease-in-out infinite alternate; z-index: 5; }}
    .hf-hero-glass {{
        position: relative; overflow: hidden;
        padding: 30px 32px; border-radius: 26px;
        background: linear-gradient(145deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.025) 100%);
        border: 1.5px solid rgba(255,255,255,0.18);
        box-shadow: 0 28px 65px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.22);
        display: flex; flex-direction: column; gap: 16px;
        animation: animHeroGlass 0.65s cubic-bezier(0.16, 1, 0.3, 1) both;
    }}
    .hf-sheen {{
        position: absolute; top: -20%; bottom: -20%; width: 45%;
        background: linear-gradient(105deg, transparent 20%, rgba(255,255,255,0.18) 50%, transparent 80%);
        animation: animSheen 3.2s ease-in-out infinite;
        pointer-events: none;
    }}
    .hf-deck {{ display: flex; flex-direction: column; gap: 14px; }}
    .hf-card {{
        display: flex; align-items: center; gap: 18px; padding: {card_pad};
        background: rgba(15, 23, 42, 0.78); border: 1px solid rgba(255,255,255,0.14);
        border-left: 5px solid {accent}; border-radius: 18px;
        box-shadow: 0 16px 38px rgba(0,0,0,0.45);
    }}
    .hf-from-left {{ animation: animSlideLeft3d 0.58s cubic-bezier(0.16, 1, 0.3, 1) both; }}
    .hf-from-right {{ animation: animSlideRight3d 0.58s cubic-bezier(0.16, 1, 0.3, 1) both; }}

    /* === STYLE 2: GHOST-EDITOR KINETIC TYPOGRAPHY === */
    .sonar-ring {{
        position: absolute; left: 50%; top: 46%; width: 520px; height: 520px;
        margin-left: -260px; margin-top: -260px; border-radius: 50%;
        border: 2px solid {accent}48; pointer-events: none; z-index: 2;
    }}
    .sonar-ring.r1 {{ animation: animSonar 3.4s ease-out infinite; }}
    .sonar-ring.r2 {{ animation: animSonar 3.4s ease-out 1.1s infinite; }}
    .sonar-ring.r3 {{ animation: animSonar 3.4s ease-out 2.2s infinite; }}
    .kinetic-stage {{ align-items: center; text-align: center; gap: 26px; z-index: 5; animation: animGentleZoom 9s ease-in-out infinite alternate; }}
    .kinetic-stage .badge {{ align-self: center; }}
    .kinetic-huge {{
        font-size: {int(title_size * 1.12)}px; line-height: 1.24; padding: 4px 0 8px;
        background: none; -webkit-text-fill-color: #FFFFFF; animation: none;
        text-shadow: 0 10px 40px rgba(0,0,0,0.65);
    }}
    .k-word {{
        display: inline-block; margin: 3px 0.11em; padding: 0; background: none;
        animation: animWordSmash 0.42s cubic-bezier(0.22, 1.4, 0.36, 1) both;
    }}
    .k-word.k-accent-pill {{
        padding: 2px 14px; border-radius: 12px;
        background: linear-gradient(120deg, {accent}, #38BDF8);
        color: #051018; -webkit-text-fill-color: #051018;
        box-shadow: 0 0 28px {accent}77;
    }}
    .kinetic-quote {{
        font-size: {sub_size}px; font-weight: 700; color: #F1F5F9; line-height: 1.45;
        padding: 18px 28px; border-radius: 18px;
        background: rgba(255,255,255,0.06); border: 1px solid {accent}55;
        max-width: 92%;
        animation: animFadeUp 0.55s ease 0.25s both;
    }}
    .kinetic-chips {{ display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; margin-top: 6px; }}
    .kinetic-chip {{
        display: inline-flex; align-items: center; gap: 10px;
        padding: 12px 22px; border-radius: 999px;
        background: linear-gradient(135deg, {accent}28, rgba(255,255,255,0.06));
        border: 1.5px solid {accent}88; color: #FFFFFF;
        font-size: {max(18, card_text_size - 4)}px; font-weight: 800;
        animation: animBentoPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both, animChipFloat 3.6s ease-in-out 0.6s infinite alternate;
    }}
    .chip-pulse {{ width: 9px; height: 9px; border-radius: 50%; background: {accent}; box-shadow: 0 0 12px {accent}; }}

    /* === STYLE 3: SKILLRY BENTO GRID & ANIMATED SPARKLINE CHART === */
    .bento-stage {{ gap: 18px; z-index: 5; }}
    .bento-head {{ display: flex; flex-direction: column; gap: 12px; }}
    .bento-title {{ font-size: {int(title_size * 0.90)}px; }}
    .bento-hero-card {{
        display: flex; justify-content: space-between; align-items: center; gap: 20px;
        padding: 22px 26px; border-radius: 22px;
        background: linear-gradient(135deg, {accent}28 0%, rgba(15, 23, 42, 0.92) 70%);
        border: 1.5px solid {accent}66;
        box-shadow: 0 18px 45px rgba(0,0,0,0.45);
        animation: animBentoPop 0.55s cubic-bezier(0.34, 1.56, 0.64, 1) 0.1s both;
    }}
    .bento-hero-left {{ display: flex; flex-direction: column; gap: 8px; flex: 1; }}
    .bento-editorial-kicker {{ font-size: 13px; font-weight: 900; letter-spacing: 0.1em; color: {accent}; }}
    .bento-hero-stat {{ font-size: {int(title_size * 1.1)}px; font-weight: 900; line-height: 1; color: {accent}; text-shadow: 0 0 28px {accent}66; }}
    .bento-hero-sub {{ font-size: {max(18, sub_size - 4)}px; font-weight: 600; color: #E2E8F0; line-height: 1.35; }}
    .bento-spark-box {{
        width: 186px; height: 92px; padding: 6px 8px; border-radius: 14px;
        background: rgba(0,0,0,0.35); border: 1px solid {accent}44; color: {accent}; flex-shrink: 0;
    }}
    .bento-spark-svg {{ width: 100%; height: 100%; overflow: visible; }}
    .spark-line {{ stroke-dasharray: 240; stroke-dashoffset: 240; animation: animDrawLine 2.2s cubic-bezier(0.22, 1, 0.36, 1) 0.2s forwards; }}
    .spark-area {{ opacity: 0; animation: animFadeInOnly 1.4s ease 0.7s forwards; }}
    .spark-node {{ transform-origin: center; opacity: 0; animation: animFadeInOnly 0.4s ease forwards; }}
    .spark-node.n1 {{ animation-delay: 0.8s; }} .spark-node.n2 {{ animation-delay: 1.35s; }} .spark-node.n3 {{ animation-delay: 1.9s; filter: drop-shadow(0 0 8px {accent}); }}
    .bento-bars {{
        display: flex; align-items: flex-end; gap: 10px; height: 100px; padding: 10px 14px;
        background: rgba(0,0,0,0.35); border-radius: 14px; border: 1px solid rgba(255,255,255,0.08); flex-shrink: 0;
    }}
    .b-bar {{
        width: 18px; height: var(--bh); border-radius: 6px;
        background: rgba(255,255,255,0.28); transform-origin: bottom center;
        animation: animBarRise 0.65s cubic-bezier(0.22, 1.25, 0.36, 1) both;
    }}
    .b-bar.b-peak {{ background: linear-gradient(to top, {accent}, #FFFFFF); box-shadow: 0 0 18px {accent}; }}
    .bento-grid-wrap {{ display: grid; gap: 14px; }}
    .bento-tile {{
        padding: 20px 22px; border-radius: 20px;
        background: rgba(255,255,255,0.055); border: 1px solid rgba(255,255,255,0.12);
        border-top: 3px solid {accent};
        display: flex; flex-direction: column; gap: 12px; justify-content: space-between;
        animation: animBentoPop 0.55s cubic-bezier(0.34, 1.56, 0.64, 1) both;
    }}
    .bento-span2 {{ grid-column: span 2; }}
    .bento-tile-top {{ display: flex; justify-content: space-between; align-items: center; }}
    .bento-glyph {{ font-size: 24px; color: {accent}; text-shadow: 0 0 14px {accent}88; animation: animSpinSlow 8s linear infinite; }}
    .bento-chip {{
        font-size: 12px; font-weight: 800; letter-spacing: 0.08em;
        padding: 4px 10px; border-radius: 6px; background: {accent}22; color: {accent}; border: 1px solid {accent}55;
    }}
    .bento-tile-text {{ font-size: {max(18, card_text_size - 2)}px; font-weight: 700; line-height: 1.35; color: #F8FAFC; }}

    /* === STYLE 4: REMOTION CYBER HUD & TIMELINE === */
    .hud-frame {{ position: absolute; inset: 22px; pointer-events: none; z-index: 3; }}
    .hud-c {{ position: absolute; width: 42px; height: 42px; border: 4px solid {accent}; box-shadow: 0 0 16px {accent}; }}
    .hud-c.tl {{ top: 0; left: 0; border-right: none; border-bottom: none; border-radius: 10px 0 0 0; }}
    .hud-c.tr {{ top: 0; right: 0; border-left: none; border-bottom: none; border-radius: 0 10px 0 0; }}
    .hud-c.bl {{ bottom: 0; left: 0; border-right: none; border-top: none; border-radius: 0 0 0 10px; }}
    .hud-c.br {{ bottom: 0; right: 0; border-left: none; border-top: none; border-radius: 0 0 10px 0; }}
    .scanline {{
        position: absolute; left: 24px; right: 24px; height: 4px;
        background: linear-gradient(90deg, transparent, {accent}, #FFFFFF, {accent}, transparent);
        box-shadow: 0 0 22px {accent}; opacity: 0.7; z-index: 4; pointer-events: none;
        animation: animScan 3.4s linear infinite;
    }}
    .cyber-stage {{ gap: 20px; z-index: 5; }}
    .cyber-top-row {{ display: flex; justify-content: space-between; align-items: center; gap: 16px; }}
    .eq-bars {{ display: flex; align-items: flex-end; gap: 5px; height: 34px; padding: 4px 10px; border-radius: 8px; background: rgba(0,0,0,0.4); border: 1px solid {accent}44; }}
    .eq-bars i {{ display: block; width: 5px; height: 100%; background: {accent}; border-radius: 3px; animation: animEq 0.7s ease-in-out infinite alternate; }}
    .cyber-glitch {{ text-shadow: 3px 0 0 {accent}, -3px 0 0 #EC4899; animation: animGlitch 0.8s ease both; }}
    .cyber-sub {{ font-family: 'Consolas', 'Courier New', monospace; color: #94A3B8; border-left: 3px solid {accent}; padding-left: 14px; }}
    .cyber-timeline {{ position: relative; display: flex; flex-direction: column; gap: 16px; padding-left: 12px; margin-top: 8px; }}
    .cyber-rail {{
        position: absolute; left: 34px; top: 18px; bottom: 18px; width: 3px;
        background: linear-gradient(to bottom, {accent}, #8B5CF6);
        transform-origin: top center;
        animation: animRailDown 0.8s ease 0.2s both;
    }}
    .cyber-step {{ display: flex; align-items: center; gap: 18px; position: relative; z-index: 2; animation: animSlideRight3d 0.55s cubic-bezier(0.16, 1, 0.3, 1) both; }}
    .cyber-node {{
        width: 46px; height: 46px; border-radius: 50%; flex-shrink: 0;
        background: #070A11; border: 3px solid {accent}; color: {accent};
        display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 17px;
        box-shadow: 0 0 18px {accent}66;
    }}
    .cyber-step-box {{
        flex: 1; padding: 16px 20px; border-radius: 14px;
        background: rgba(12, 18, 32, 0.85); border: 1px solid {accent}44;
    }}
    .cyber-tag {{ font-family: monospace; font-size: 12px; font-weight: 800; color: {accent}; margin-bottom: 4px; letter-spacing: 0.1em; }}
    .cyber-step-txt {{ font-size: {max(18, card_text_size - 2)}px; font-weight: 700; color: #F8FAFC; line-height: 1.35; }}

    /* === STYLE 5: VERSUS SPLIT (Cũ ❌ vs Mới ✅) === */
    .vs-stage {{ gap: 22px; z-index: 5; }}
    .vs-grid {{ position: relative; display: grid; grid-template-columns: {'1fr 1fr' if aspect != '9:16' else '1fr'}; gap: 20px; align-items: stretch; margin-top: 8px; }}
    .vs-card {{
        padding: 28px 26px; border-radius: 22px; display: flex; flex-direction: column; gap: 14px;
        box-shadow: 0 20px 50px rgba(0,0,0,0.45);
    }}
    .vs-bad {{
        background: linear-gradient(145deg, rgba(239, 68, 68, 0.16), rgba(15, 18, 28, 0.85));
        border: 1.5px solid rgba(239, 68, 68, 0.45);
        animation: animSlideLeft3d 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.15s both;
    }}
    .vs-good {{
        background: linear-gradient(145deg, {accent}2A, rgba(10, 22, 34, 0.9));
        border: 2px solid {accent};
        box-shadow: 0 0 36px {accent}33;
        animation: animSlideRight3d 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.35s both;
    }}
    .vs-pill {{ align-self: flex-start; font-size: 14px; font-weight: 900; padding: 5px 12px; border-radius: 999px; letter-spacing: 0.08em; }}
    .vs-pill.bad {{ background: rgba(239, 68, 68, 0.25); color: #FCA5A5; }}
    .vs-pill.good {{ background: {accent}; color: #051018; }}
    .vs-card-txt {{ font-size: {card_text_size + 2}px; font-weight: 800; line-height: 1.38; color: #FFFFFF; }}
    .vs-center-orb {{
        position: relative; align-self: center; justify-self: center;
        width: 68px; height: 68px; border-radius: 50%;
        background: #0B101B; border: 2.5px solid {accent}; color: {accent};
        display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 900;
        box-shadow: 0 0 28px {accent}77;
        animation: animBentoPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) 0.25s both;
    }}
    .vs-ring-pulse {{
        position: absolute; inset: -10px; border-radius: 50%; border: 2px dashed {accent}88;
        animation: animSpinSlow 7s linear infinite;
    }}

    /* === STYLE 6: BIG STAT COUNTER & RADIAL GAUGE === */
    .stat-stage {{ align-items: center; text-align: center; gap: 22px; z-index: 5; }}
    .stat-stage .badge {{ align-self: center; }}
    .gauge-wrap {{ position: relative; width: {'260px' if aspect == '16:9' else '320px'}; height: {'260px' if aspect == '16:9' else '320px'}; display: flex; align-items: center; justify-content: center; }}
    .gauge-svg {{ width: 100%; height: 100%; transform: rotate(-90deg); filter: drop-shadow(0 0 22px {accent}66); }}
    .gauge-bg {{ fill: none; stroke: rgba(255,255,255,0.08); stroke-width: 16; }}
    .gauge-fg {{ fill: none; stroke: {accent}; stroke-width: 16; stroke-linecap: round; }}
    .gauge-center {{ position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; }}
    .gauge-num {{ font-size: {'58px' if aspect == '16:9' else '74px'}; font-weight: 900; color: #FFFFFF; text-shadow: 0 0 28px {accent}88; line-height: 1; }}
    .gauge-cap {{ font-size: 14px; font-weight: 800; letter-spacing: 0.14em; color: {accent}; }}
    .stat-title {{ font-size: {int(title_size * 0.85)}px; }}
    .stat-pill {{
        padding: 12px 24px; border-radius: 999px; background: {accent}22; border: 1.5px solid {accent}77;
        color: #F8FAFC; font-size: {max(18, card_text_size - 2)}px; font-weight: 800;
        animation: animFadeUp 0.55s ease 0.3s both;
    }}

    /* === STYLE 7: BROWSER / APP 3D MOCKUP === */
    .mock-stage {{ gap: 20px; z-index: 5; }}
    .mock-title {{ font-size: {int(title_size * 0.88)}px; }}
    .mock-window {{
        border-radius: 22px; overflow: hidden;
        background: rgba(12, 18, 30, 0.92); border: 1.5px solid rgba(255,255,255,0.18);
        box-shadow: 0 30px 70px rgba(0,0,0,0.65), 0 0 40px {accent}22;
        animation: animHeroGlass 0.65s cubic-bezier(0.16, 1, 0.3, 1) 0.12s both;
    }}
    .mock-bar {{
        display: flex; align-items: center; gap: 9px; padding: 14px 20px;
        background: rgba(255,255,255,0.06); border-bottom: 1px solid rgba(255,255,255,0.1);
    }}
    .mock-bar .dot {{ width: 13px; height: 13px; border-radius: 50%; }}
    .d-r {{ background: #EF4444; }} .d-y {{ background: #F59E0B; }} .d-g {{ background: #10B981; }}
    .mock-url {{ margin-left: 12px; font-family: monospace; font-size: 15px; color: #94A3B8; }}
    .mock-body {{ padding: 26px; display: flex; flex-direction: column; gap: 18px; }}
    .mock-prompt-box {{
        padding: 18px 20px; border-radius: 14px; background: rgba(0,0,0,0.45); border: 1px solid {accent}55;
        display: flex; flex-direction: column; gap: 8px;
    }}
    .mock-cursor-tag {{ align-self: flex-start; font-size: 11px; font-weight: 900; padding: 3px 8px; border-radius: 5px; background: {accent}; color: #051018; letter-spacing: 0.1em; }}
    .mock-typing {{ font-size: {card_text_size}px; font-weight: 700; color: #FFFFFF; line-height: 1.4; }}
    .mock-status-row {{ display: flex; flex-wrap: wrap; gap: 12px; }}
    .mock-chip {{
        padding: 10px 16px; border-radius: 12px; font-size: {max(16, card_text_size - 4)}px; font-weight: 700;
        background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); color: #E2E8F0;
        animation: animBentoPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
    }}
    .mock-chip.c1 {{ animation-delay: 0.45s; border-color: {accent}66; color: {accent}; }}
    .mock-chip.c2 {{ animation-delay: 0.65s; border-color: #10B98188; color: #34D399; }}
    .mock-prog-bar {{ height: 8px; border-radius: 99px; background: rgba(255,255,255,0.1); overflow: hidden; }}
    .mock-prog-fill {{ height: 100%; width: 0%; background: linear-gradient(90deg, {accent}, #10B981); animation: animWidthFill 2.2s ease 0.3s forwards; }}

    /* === STYLE 8: SPOTLIGHT & CTA CURSOR CLICK === */
    .spot-cone {{
        position: absolute; top: 0; left: 50%; width: 1600px; height: 100%; margin-left: -800px;
        background: conic-gradient(from 162deg at 50% -4%, transparent 0deg, rgba(251, 191, 36, 0.16) 10deg, {accent}28 20deg, transparent 36deg);
        mask-image: linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) 55%, transparent 92%);
        -webkit-mask-image: linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) 55%, transparent 92%);
        transform-origin: 50% 0%; animation: animSpotSway 6.5s ease-in-out infinite alternate;
        pointer-events: none; z-index: 2;
    }}
    .spot-halo {{
        position: absolute; left: 50%; top: 44%; width: 760px; height: 420px; margin-left: -380px; margin-top: -210px;
        background: radial-gradient(ellipse at center, rgba(251, 191, 36, 0.14) 0%, {accent}14 45%, transparent 72%);
        pointer-events: none; z-index: 2;
    }}
    .spot-mote {{
        position: absolute; width: 10px; height: 10px; border-radius: 50%;
        background: #FDE68A; box-shadow: 0 0 14px #FBBF24; z-index: 3; pointer-events: none;
        animation: animMoteRise 5.2s ease-in-out infinite;
    }}
    .spot-mote.m1 {{ left: 26%; bottom: 22%; animation-delay: 0s; }}
    .spot-mote.m2 {{ left: 68%; bottom: 18%; width: 7px; height: 7px; animation-delay: 1.2s; }}
    .spot-mote.m3 {{ left: 42%; bottom: 14%; width: 12px; height: 12px; animation-delay: 2.4s; }}
    .spot-mote.m4 {{ left: 76%; bottom: 28%; width: 8px; height: 8px; animation-delay: 3.1s; }}
    .spot-stage {{ align-items: center; text-align: center; gap: 22px; z-index: 5; }}
    .spot-stage .badge {{ align-self: center; }}
    .spot-title {{ font-size: {int(title_size * 0.96)}px; }}
    .spot-sub {{ text-align: center; max-width: 88%; }}
    .cta-wrap {{ position: relative; margin-top: 16px; display: inline-flex; justify-content: center; }}
    .cta-btn {{
        position: relative; overflow: hidden;
        padding: 22px 44px; border-radius: 999px;
        background: linear-gradient(135deg, {accent} 0%, #FBBF24 140%);
        color: #051018; font-size: {max(22, card_text_size + 2)}px; font-weight: 900; letter-spacing: 0.04em;
        box-shadow: 0 0 42px {accent}88;
        animation: animCtaPress 2.6s ease 0.4s infinite;
    }}
    .cta-cursor {{
        position: absolute; right: -22px; bottom: -26px; width: 48px; height: 48px;
        filter: drop-shadow(0 6px 12px rgba(0,0,0,0.65));
        animation: animCursorFly 2.6s cubic-bezier(0.22, 1, 0.36, 1) 0.2s infinite;
    }}

    /* === STYLE 9: CHAPTER EDITORIAL TIMELINE (Không dùng thẻ hộp) === */
    .chap-watermark {{
        position: absolute; right: 28px; top: 6%; font-size: 270px; font-weight: 900; line-height: 0.88;
        color: rgba(245, 158, 11, 0.14); pointer-events: none; z-index: 2; letter-spacing: -0.05em;
        animation: animWatermarkSlide 8s ease-in-out infinite alternate;
    }}
    .chap-stage {{ gap: 18px; z-index: 5; }}
    .chap-badge {{ border-color: rgba(245, 158, 11, 0.75) !important; color: #FCD34D !important; }}
    .chap-title {{ font-size: {int(title_size * 0.96)}px; line-height: 1.26; padding-bottom: 8px; animation: animSlideLeft3d 0.65s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both; }}
    .chap-rule {{
        width: 180px; height: 5px; margin: 4px 0; border-radius: 99px; background: linear-gradient(90deg, #F59E0B, {accent});
        box-shadow: 0 0 16px rgba(245, 158, 11, 0.6); transform-origin: left center;
        animation: animRuleGrow 0.65s cubic-bezier(0.16, 1, 0.3, 1) 0.2s both;
    }}
    @keyframes animRuleGrow {{ from {{ transform: scaleX(0); opacity: 0.2; }} to {{ transform: scaleX(1); opacity: 1; }} }}
    .chap-sub {{ max-width: 94%; color: #E2E8F0; }}
    .chap-timeline-wrap {{ position: relative; display: flex; gap: 20px; margin-top: 10px; padding-left: 4px; }}
    .chap-spine-track {{ width: 4px; border-radius: 99px; background: rgba(255,255,255,0.12); overflow: hidden; flex-shrink: 0; margin: 14px 0; }}
    .chap-spine-fill {{ width: 100%; height: 100%; background: linear-gradient(to bottom, #F59E0B, {accent}); transform-origin: top center; animation: animRailDown 2.8s cubic-bezier(0.22, 1, 0.36, 1) 0.2s both; }}
    .chap-list {{ display: flex; flex-direction: column; gap: 20px; flex: 1; }}
    .chap-row {{
        display: flex; align-items: center; gap: 16px; padding: 10px 6px 14px;
        border-bottom: 1px solid rgba(255,255,255,0.14);
        animation: animSlideRight3d 0.55s cubic-bezier(0.16, 1, 0.3, 1) both;
    }}
    .chap-node {{
        width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0;
        background: rgba(245, 158, 11, 0.18); border: 2px solid #FBBF24; color: #FDE68A;
        display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 16px;
        box-shadow: 0 0 16px rgba(245, 158, 11, 0.45);
    }}
    .chap-txt {{ font-size: {max(20, card_text_size + 1)}px; font-weight: 700; color: #FFFFFF; line-height: 1.35; }}

    /* === STYLE 10: ORBITAL RADAR CONSTELLATION (Vòng tròn xoay liên tục + Vệ tinh đối xứng) === */
    .orb-stage {{ align-items: center; text-align: center; gap: 16px; z-index: 5; }}
    .orb-stage .badge {{ align-self: center; }}
    .orb-arena {{
        position: relative; width: {'620px' if aspect != '9:16' else '900px'}; max-width: 100%;
        height: {'410px' if aspect == '16:9' else '670px'};
        display: flex; align-items: center; justify-content: center; margin: 6px 0;
    }}
    .orb-svg-rings {{
        position: absolute; inset: 0; width: 100%; height: 100%; color: {accent}; pointer-events: none;
    }}
    .orb-ring-cw {{ transform-origin: 250px 250px; animation: animSpinSlow 16s linear infinite; }}
    .orb-ring-ccw {{ transform-origin: 250px 250px; animation: animSpinCCW 11s linear infinite; }}
    .orb-beam {{ stroke-dashoffset: 0; animation: animBeamFlow 3s linear infinite; }}
    .orb-core-circle {{
        position: relative; z-index: 4; width: {'300px' if aspect == '16:9' else '380px'};
        min-height: {'170px' if aspect == '16:9' else '195px'};
        padding: 20px 26px; border-radius: 40px;
        background: radial-gradient(circle at center, {accent}30 0%, rgba(11, 16, 32, 0.96) 76%);
        border: 2px solid {accent}88; box-shadow: 0 0 55px {accent}38;
        display: flex; align-items: center; justify-content: center;
        animation: animBentoPop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) 0.1s both;
    }}
    .orb-title {{ font-size: {int(title_size * 0.66)}px; line-height: 1.24; padding: 2px 0; }}
    .orb-sat {{
        position: absolute; z-index: 6; max-width: {'240px' if aspect == '16:9' else '410px'};
        display: flex; align-items: center; gap: 10px; padding: 12px 20px; border-radius: 999px;
        background: rgba(15, 23, 42, 0.94); border: 1.5px solid {accent}88;
        box-shadow: 0 12px 32px rgba(0,0,0,0.55), 0 0 22px {accent}26;
        text-align: left;
        animation: animBentoPop 0.55s cubic-bezier(0.34, 1.56, 0.64, 1) both, animChipFloat 4s ease-in-out 0.6s infinite alternate;
    }}
    .orb-sat.sat-tl {{ top: -4px; left: 4px; }}
    .orb-sat.sat-tr {{ top: -4px; right: 4px; }}
    .orb-sat.sat-b {{ bottom: -6px; left: 0; right: 0; margin: 0 auto; width: fit-content; max-width: 84%; }}
    .orb-sat.sat-bl {{ bottom: 86px; left: 10px; }}
    .orb-sat-badge {{ color: {accent}; font-size: 16px; flex-shrink: 0; }}
    .orb-sat-txt {{ font-size: {max(17, card_text_size - 3)}px; font-weight: 800; color: #FFFFFF; line-height: 1.3; }}
    .orb-sub {{ text-align: center; max-width: 92%; }}

    /* === STYLE 11: SPLIT SHOWCASE STAIRCASE (Bậc thang đi lên + SVG Path Drawing) === */
    .split-stage {{ gap: 20px; z-index: 5; }}
    .split-hero {{
        display: flex; gap: 18px; padding: 22px 26px; border-radius: 22px;
        background: linear-gradient(135deg, rgba(251, 191, 36, 0.12), rgba(15, 23, 42, 0.86));
        border: 1px solid rgba(251, 191, 36, 0.35);
        animation: animScaleUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both;
    }}
    .split-beam {{ width: 8px; border-radius: 99px; background: linear-gradient(to bottom, #FBBF24, {accent}); box-shadow: 0 0 22px #FBBF24; flex-shrink: 0; }}
    .split-hero-body {{ display: flex; flex-direction: column; gap: 10px; flex: 1; }}
    .split-title {{ font-size: {int(title_size * 0.88)}px; }}
    .split-sub {{ font-size: {max(18, sub_size - 2)}px; }}
    .staircase-wrap {{ position: relative; display: flex; flex-direction: column; gap: 14px; margin-top: 6px; }}
    .stair-svg {{ width: 100%; height: 64px; color: {accent}; overflow: visible; }}
    .stair-path-glow {{ stroke-dasharray: 800; stroke-dashoffset: 800; animation: animDrawLine 2.6s cubic-bezier(0.22, 1, 0.36, 1) 0.2s forwards; filter: drop-shadow(0 0 10px {accent}); }}
    .stair-stack {{ display: flex; flex-direction: column-reverse; gap: 14px; }}
    .stair-step {{
        display: flex; align-items: center; gap: 14px; padding: 16px 20px; border-radius: 16px;
        background: rgba(15, 23, 42, 0.82); border: 1.5px solid rgba(255,255,255,0.14);
        animation: animSlideRight3d 0.55s cubic-bezier(0.16, 1, 0.3, 1) both;
    }}
    .stair-step.step-lvl-0 {{ width: 76%; align-self: flex-start; border-left: 5px solid #94A3B8; }}
    .stair-step.step-lvl-1 {{ width: 82%; align-self: center; border-left: 5px solid #38BDF8; }}
    .stair-step.step-lvl-2 {{ width: 88%; align-self: flex-end; border-left: 5px solid #FBBF24; background: linear-gradient(135deg, rgba(251, 191, 36, 0.14), rgba(15, 23, 42, 0.9)); }}
    .stair-num {{
        padding: 5px 12px; border-radius: 999px; background: {accent}; color: #051018;
        font-size: 13px; font-weight: 900; letter-spacing: 0.06em; flex-shrink: 0;
    }}
    .stair-txt {{ font-size: {max(18, card_text_size - 1)}px; font-weight: 800; color: #FFFFFF; line-height: 1.32; }}

    /* Ghost-Editor Kinetic Captions (Word-by-word synced) */
    .caption-bar {{
        position: absolute; left: 48px; right: 48px; bottom: {caption_bottom}px; z-index: 35;
        display: flex; justify-content: center; pointer-events: none;
    }}
    .caption-pill {{
        background: rgba(8, 12, 22, 0.86);
        border: 1.5px solid rgba(255,255,255,0.15);
        box-shadow: 0 12px 36px rgba(0,0,0,0.65);
        border-radius: 18px;
        padding: 16px 28px;
        max-width: 96%;
        text-align: center;
        font-size: {caption_size}px;
        font-weight: 800;
        line-height: 1.38;
        color: rgba(255,255,255,0.62);
    }}
    .cap-word {{ display: inline-block; margin: 0 0.14em; transition: none; }}
    .cap-word.done {{ color: #F1F5F9; }}
    .cap-word.now {{
        color: {accent};
        transform: scale(1.1);
        text-shadow: 0 0 18px {accent}88;
    }}

    @keyframes animSlideDown {{ from {{ opacity: 0; transform: translateY(-24px); }} to {{ opacity: 1; transform: translateY(0); }} }}
    @keyframes animScaleUp {{ from {{ opacity: 0; transform: scale(0.92) translateY(16px); }} to {{ opacity: 1; transform: scale(1) translateY(0); }} }}
    @keyframes animFadeUp {{ from {{ opacity: 0; transform: translateY(18px); }} to {{ opacity: 1; transform: translateY(0); }} }}
    @keyframes animHeroGlass {{ from {{ opacity: 0; transform: perspective(1200px) rotateX(10deg) translateY(28px); }} to {{ opacity: 1; transform: perspective(1200px) rotateX(0deg) translateY(0); }} }}
    @keyframes animSlideLeft3d {{ from {{ opacity: 0; transform: translateX(-65px) rotateY(10deg); }} to {{ opacity: 1; transform: translateX(0) rotateY(0deg); }} }}
    @keyframes animSlideRight3d {{ from {{ opacity: 0; transform: translateX(65px) rotateY(-10deg); }} to {{ opacity: 1; transform: translateX(0) rotateY(0deg); }} }}
    @keyframes animSheen {{ 0% {{ left: -60%; }} 45%, 100% {{ left: 130%; }} }}
    @keyframes animWordSmash {{ 0% {{ opacity: 0; transform: scale(1.65) translateY(-12px); filter: blur(6px); }} 100% {{ opacity: 1; transform: scale(1) translateY(0); filter: blur(0); }} }}
    @keyframes animSonar {{ 0% {{ transform: scale(0.45); opacity: 0.75; }} 100% {{ transform: scale(1.9); opacity: 0; }} }}
    @keyframes animBentoPop {{ 0% {{ opacity: 0; transform: scale(0.78) translateY(24px); }} 100% {{ opacity: 1; transform: scale(1) translateY(0); }} }}
    @keyframes animBarRise {{ 0% {{ transform: scaleY(0.08); opacity: 0.3; }} 100% {{ transform: scaleY(1); opacity: 1; }} }}
    @keyframes animScan {{ 0% {{ top: 4%; }} 100% {{ top: 96%; }} }}
    @keyframes animEq {{ 0% {{ transform: scaleY(0.25); }} 100% {{ transform: scaleY(1); }} }}
    @keyframes animRailDown {{ 0% {{ transform: scaleY(0); }} 100% {{ transform: scaleY(1); }} }}
    @keyframes animGlitch {{
        0% {{ opacity: 0; transform: skewX(-12deg) translateX(-18px); }}
        40% {{ opacity: 1; transform: skewX(6deg) translateX(8px); }}
        70% {{ transform: skewX(-3deg) translateX(-3px); }}
        100% {{ opacity: 1; transform: skewX(0) translateX(0); }}
    }}
    @keyframes animWidthFill {{ 0% {{ width: 5%; }} 100% {{ width: 100%; }} }}
    @keyframes animCtaPress {{
        0%, 60% {{ transform: scale(1); }}
        72% {{ transform: scale(0.92); }}
        86%, 100% {{ transform: scale(1.04); }}
    }}
    @keyframes animCursorFly {{
        0% {{ opacity: 0; transform: translate(110px, 95px) scale(1.2); }}
        55% {{ opacity: 1; transform: translate(-18px, -12px) scale(1); }}
        72% {{ opacity: 1; transform: translate(-18px, -12px) scale(0.84); }}
        88%, 100% {{ opacity: 1; transform: translate(-16px, -10px) scale(1); }}
    }}
    @keyframes stageTilt {{ 0% {{ transform: perspective(1400px) rotateY(-4.5deg) rotateX(3deg); }} 100% {{ transform: perspective(1400px) rotateY(4.5deg) rotateX(-2deg); }} }}
    @keyframes orbDrift {{ 0% {{ transform: translate(0, 0) scale(1); }} 100% {{ transform: translate(35px, 45px) scale(1.15); }} }}
    @keyframes animFloorScroll {{ 0% {{ background-position: 0 0; }} 100% {{ background-position: 0 64px; }} }}
    @keyframes animPrismSpin {{ 0% {{ transform: rotate(0deg) translateY(0px); }} 50% {{ transform: rotate(180deg) translateY(-10px); }} 100% {{ transform: rotate(360deg) translateY(0px); }} }}
    @keyframes animSpinSlow {{ from {{ transform: rotate(0deg); }} to {{ transform: rotate(360deg); }} }}
    @keyframes animSpinCCW {{ from {{ transform: rotate(360deg); }} to {{ transform: rotate(0deg); }} }}
    @keyframes animDrawLine {{ from {{ stroke-dashoffset: 800; }} to {{ stroke-dashoffset: 0; }} }}
    @keyframes animFadeInOnly {{ from {{ opacity: 0; transform: scale(0.8); }} to {{ opacity: 1; transform: scale(1); }} }}
    @keyframes animChipFloat {{ from {{ transform: translateY(0px) rotate(var(--tilt, 0deg)); }} to {{ transform: translateY(-7px) rotate(var(--tilt, 0deg)); }} }}
    @keyframes animGentleZoom {{ from {{ transform: scale(0.985); }} to {{ transform: scale(1.03); }} }}
    @keyframes animSpotSway {{ from {{ transform: rotate(-4deg); }} to {{ transform: rotate(4deg); }} }}
    @keyframes animMoteRise {{ 0%, 100% {{ transform: translateY(0px) scale(0.8); opacity: 0.25; }} 50% {{ transform: translateY(-48px) scale(1.25); opacity: 0.9; }} }}
    @keyframes animPulseGlow {{ from {{ opacity: 0.65; }} to {{ opacity: 1; }} }}
    @keyframes animBeamFlow {{ from {{ stroke-dashoffset: 24; }} to {{ stroke-dashoffset: 0; }} }}
    @keyframes animWatermarkSlide {{ from {{ transform: translateX(0px) translateY(0px); }} to {{ transform: translateX(-22px) translateY(14px); }} }}
</style>
</head>
<body>
<div class="canvas-container" id="videoCanvas">
    <div class="bg-grid"></div>
    <div class="orb orb-1 global-anim"></div>
    <div class="orb orb-2 global-anim"></div>

    <div class="story-header">
        <div class="seg-row">{seg_bars_html}</div>
        <div class="story-meta">
            <span id="sceneCounter">SCENE 1 / {len(scenes)}</span>
            <span id="timeCounter">00:00 / 00:{int(total_ms/1000):02d}</span>
        </div>
    </div>

    {scenes_html}

    <div class="caption-bar" id="captionBar">
        <div class="caption-pill" id="captionPill"></div>
    </div>
</div>

<script>
(function() {{
    const W = {w}, H = {h};
    const TIMELINE = {timeline_json};
    const TOTAL_MS = {total_ms:.2f};
    let playing = {auto_play_js};
    let rafId = null;
    let playStartTs = null;
    let startOffsetMs = 0;

    function fitCanvas() {{
        const c = document.getElementById('videoCanvas');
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
    function renderCaption(sceneInfo, localMs) {{
        const bar = document.getElementById('captionBar');
        const pill = document.getElementById('captionPill');
        if (!sceneInfo.words || sceneInfo.words.length === 0) {{
            bar.style.display = 'none';
            return;
        }}
        bar.style.display = 'flex';
        const words = sceneInfo.words;
        const wt = sceneInfo.word_times;
        let activeWord = 0;
        if (wt && wt.length === words.length) {{
            for (let i = 0; i < wt.length; i++) {{
                if (localMs >= wt[i][0]) activeWord = i;
                else break;
            }}
        }} else {{
            const localP = Math.max(0, Math.min(1, localMs / Math.max(1, sceneInfo.dur_ms)));
            activeWord = Math.min(words.length - 1, Math.floor(Math.min(1, localP / 0.92) * words.length));
        }}
        // Cắt phụ đề theo từng cụm 6 từ (1-2 dòng gọn gàng, không bị tràn xuống mép dưới)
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

    window.__seekTo = function(globalMs) {{
        const t = Math.max(0, Math.min(TOTAL_MS - 1, globalMs));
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
        // Hiệu ứng transition mượt mà (khung hình 0 vẫn rõ chữ ngay) + cross-fade cảnh trước đi ra
        const transP = Math.min(1, localMs / 320);
        const ease = 1 - Math.pow(1 - transP, 3);

        for (let i = 0; i < TIMELINE.length; i++) {{
            const el = document.getElementById('scene_' + i);
            if (!el) continue;
            if (i === active.idx) {{
                el.style.opacity = String((0.42 + 0.58 * ease).toFixed(3));
                const inv = 1 - ease;
                let tx = 'translateY(' + (inv * 28).toFixed(1) + 'px) scale(' + (0.95 + ease * 0.05).toFixed(4) + ')';
                if (active.style === 'ghost_kinetic' || active.style === 'quote_spotlight') {{
                    tx = 'scale(' + (1.14 - ease * 0.14).toFixed(4) + ')';
                }} else if (active.style === 'hyperframes_3d') {{
                    tx = 'perspective(1400px) rotateY(' + (inv * -18).toFixed(2) + 'deg) scale(' + (0.93 + ease * 0.07).toFixed(4) + ')';
                }} else if (active.style === 'cyber_viral' || active.style === 'chapter_editorial') {{
                    tx = 'translateX(' + (inv * 72).toFixed(1) + 'px)';
                }} else if (active.style === 'big_stat_counter' || active.style === 'orbital_pillars') {{
                    tx = 'perspective(1200px) rotateX(' + (inv * 14).toFixed(2) + 'deg) scale(' + (0.90 + ease * 0.10).toFixed(4) + ')';
                }} else if (active.style === 'versus_split') {{
                    tx = 'scale(' + (0.88 + ease * 0.12).toFixed(4) + ')';
                }} else if (active.style === 'browser_mockup' || active.style === 'split_showcase') {{
                    tx = 'translateY(' + (inv * 56).toFixed(1) + 'px) scale(' + (0.95 + ease * 0.05).toFixed(4) + ')';
                }}
                el.style.transform = tx;
                el.style.zIndex = '10';
                if (el.getAnimations) {{
                    const anims = el.getAnimations({{ subtree: true }});
                    for (let k = 0; k < anims.length; k++) {{
                        try {{ anims[k].pause(); anims[k].currentTime = localMs; }} catch (e) {{}}
                    }}
                }}
                const stepNodes = el.querySelectorAll('[data-step]');
                if (stepNodes.length > 0) {{
                    const focusP = Math.max(0, (localP - 0.12) / 0.85);
                    const focusIdx = localP < 0.12 ? -1 : Math.min(stepNodes.length - 1, Math.floor(focusP * stepNodes.length));
                    for (let si = 0; si < stepNodes.length; si++) {{
                        if (si === focusIdx) stepNodes[si].classList.add('is-now');
                        else stepNodes[si].classList.remove('is-now');
                    }}
                }}
                if (active.style === 'big_stat_counter') {{
                    const countP = Math.min(1, localMs / Math.min(1800, active.dur_ms * 0.65));
                    const cEase = 1 - Math.pow(1 - countP, 3);
                    const ring = document.getElementById('gaugeRing_' + active.idx);
                    if (ring) ring.style.strokeDashoffset = (628.3 * (1 - cEase)).toFixed(1);
                    const gNum = document.getElementById('gaugeNum_' + active.idx);
                    if (gNum) {{
                        const tgt = parseFloat(gNum.getAttribute('data-target') || '100');
                        const suf = gNum.getAttribute('data-suffix') || '';
                        const isF = gNum.getAttribute('data-float') === '1';
                        const val = tgt * cEase;
                        gNum.textContent = (isF ? val.toFixed(1) : Math.round(val)) + suf;
                    }}
                }}
            }} else if (i === active.idx - 1 && localMs < 320) {{
                const outP = localMs / 320;
                el.style.opacity = String((1 - outP).toFixed(3));
                el.style.transform = 'scale(' + (1 - outP * 0.06).toFixed(4) + ') translateY(' + (-outP * 24).toFixed(1) + 'px)';
                el.style.zIndex = '5';
            }} else {{
                el.style.opacity = '0';
                el.style.zIndex = '1';
            }}
        }}

        const globals = document.querySelectorAll('.global-anim');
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
        renderCaption(active, localMs);
        currentMs = t;
        lastActiveIdx = active.idx;
        notifyParent(false);
        return active.idx;
    }};

    let currentMs = 0;
    let lastActiveIdx = 0;
    let lastNotifyTs = 0;
    function notifyParent(force) {{
        const now = performance.now();
        if (!force && now - lastNotifyTs < 85) return;
        lastNotifyTs = now;
        try {{
            if (window.parent && window.parent !== window) {{
                window.parent.postMessage({{
                    type: 'test1-player',
                    currentMs: currentMs,
                    totalMs: TOTAL_MS,
                    playing: playing,
                    sceneIdx: lastActiveIdx
                }}, '*');
            }}
        }} catch (e) {{}}
    }}

    let externalClock = false;
    window.__setExternalClock = function(enabled) {{
        externalClock = Boolean(enabled);
        if (externalClock && rafId) {{
            cancelAnimationFrame(rafId);
            rafId = null;
        }} else if (!externalClock && playing && !rafId) {{
            startOffsetMs = currentMs;
            playStartTs = performance.now();
            rafId = requestAnimationFrame(tick);
        }}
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

    window.__seekTo(0);
    notifyParent(true);
    if (playing && !externalClock) rafId = requestAnimationFrame(tick);

    // Chuyển phím Space & click chuột trên khung video về trình điều khiển cha để không bị mất focus
    if (window.parent && window.parent !== window) {{
        document.addEventListener('keydown', function(ev) {{
            if (ev.code === 'Space' || ev.key === ' ') {{
                ev.preventDefault();
                if (!ev.repeat) window.parent.postMessage({{ type: 'test1-toggle-req' }}, '*');
            }}
        }});
        var vc = document.getElementById('videoCanvas');
        if (vc) {{
            vc.style.cursor = 'pointer';
            vc.addEventListener('click', function() {{
                window.parent.postMessage({{ type: 'test1-toggle-req' }}, '*');
            }});
        }}
    }}
}})();
</script>
</body>
</html>"""


def build_composition_html(
    template_id: str,
    title: str = "",
    subtitle: str = "",
    items: list[str] | None = None,
    badge: str = "",
    accent_color: str = "",
    aspect: str = "9:16",
    duration: float = 6.0,
) -> str:
    """Wrapper tương thích cho render 1 phân cảnh đơn bằng engine multi-scene."""
    meta = TEST1_TEMPLATES.get(template_id, TEST1_TEMPLATES["hyperframes_3d"])
    scene = {
        "id": "single",
        "style": template_id if template_id in TEST1_TEMPLATES else "hyperframes_3d",
        "badge": badge or meta["badge"],
        "title": title or meta["default_title"],
        "subtitle": subtitle or meta["default_sub"],
        "items": items or meta["default_items"],
        "narration": "",
        "duration": float(duration or 6.0),
    }
    return build_storyboard_html([scene], accent_color=accent_color or meta["default_accent"], aspect=aspect, auto_play=True)


def _cdp_render_frames_to_mp4(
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
    profile_dir = TEST1_DIR / f"cdp_prof_{uuid.uuid4().hex[:8]}"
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


def render_composition_to_mp4(
    html_content: str,
    output_filename: str | None = None,
    aspect: str = "9:16",
    duration: float = 6.0,
    fps: int = 24,
) -> dict[str, Any]:
    """Render 1 HTML composition đơn lẻ sang MP4 (tương thích ngược)."""
    if not output_filename:
        output_filename = f"test1_{int(time.time())}_{uuid.uuid4().hex[:6]}.mp4"
    duration = max(1.0, min(180.0, float(duration or 6.0)))
    fps = max(15, min(60, int(fps or 24)))
    TEST1_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    output_path = TEST1_CLIPS_DIR / output_filename
    temp_html = Path(tempfile.gettempdir()) / f"test1_temp_{uuid.uuid4().hex[:8]}.html"
    temp_html.write_text(html_content, encoding="utf-8")

    w, h = (1920, 1080) if aspect == "16:9" else (1080, 1080) if aspect == "1:1" else (1080, 1920)
    browser = get_browser_bin()
    ffmpeg = get_ffmpeg_bin()
    try:
        if not browser:
            raise RuntimeError("Không tìm thấy trình duyệt Chrome hoặc Edge trên máy.")
        _cdp_render_frames_to_mp4(browser, ffmpeg, temp_html, output_path, w, h, duration, fps)
        if not output_path.exists():
            raise RuntimeError("Không thể xuất file video MP4.")
        return {
            "success": True,
            "filename": output_filename,
            "path": str(output_path),
            "url": f"/api/test1/download/{output_filename}",
            "size_mb": round(output_path.stat().st_size / (1024 * 1024), 2),
            "duration": duration,
            "aspect": aspect,
        }
    finally:
        try:
            temp_html.unlink(missing_ok=True)
        except Exception:
            pass


def _set_job(job_id: str, **fields: Any) -> None:
    with _JOBS_LOCK:
        if job_id in _TEST1_JOBS:
            _TEST1_JOBS[job_id].update(fields)


def get_job_status(job_id: str) -> dict[str, Any] | None:
    with _JOBS_LOCK:
        j = _TEST1_JOBS.get(job_id)
        return dict(j) if j else None


def _sanitize_scenes(scenes: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    clean_scenes = []
    for s in (scenes or DEFAULT_STORYBOARD_SCENES):
        sc = dict(s)
        for k in ("badge", "title", "subtitle", "narration"):
            if sc.get(k):
                sc[k] = _fix_mojibake(str(sc[k]))
        if isinstance(sc.get("items"), list):
            sc["items"] = [_fix_mojibake(str(x)) for x in sc["items"]]
        clean_scenes.append(sc)
    return clean_scenes


def _estimate_weighted_word_times(words: list[str], span_ms: int, start_ms: int = 0) -> list[list[int]]:
    """Phân bổ thời gian từng từ theo độ dài âm tiết & dấu ngắt câu (khi không có file WAV)."""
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


def _analyze_wav_word_timings(wav_path: Path, narration: str) -> list[list[int]]:
    """
    Phân tích năng lượng giọng nói thực tế (RMS envelope trong WAV 24kHz) để khớp
    từng cụm từ & dấu câu với đúng đoạn phát âm thật (bỏ qua khoảng lặng đầu/cuối & khoảng nghỉ).
    """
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

        win = max(1, int(sr * 0.02))  # khung 20ms
        n_win = len(pcm) // win
        if n_win < 2:
            return _estimate_weighted_word_times(words, int(len(pcm) / sr * 1000))
        rms = np.sqrt(np.mean(pcm[: n_win * win].reshape(n_win, win) ** 2, axis=1))
        peak = float(np.max(rms))
        if peak <= 1e-4:
            return _estimate_weighted_word_times(words, int(len(pcm) / sr * 1000))

        # Ngưỡng phát hiện tiếng nói (2.8% biên độ đỉnh) -> gộp các khoảng ngắt < 130ms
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

        # Tách lời thoại thành các mệnh đề theo dấu ngắt câu (nhịp nghỉ TTS)
        clauses: list[list[str]] = [[]]
        for w in words:
            clauses[-1].append(w)
            if w.endswith((",", ".", ";", "!", "?", ":")):
                clauses.append([])
        clauses = [c for c in clauses if c]

        # Nếu số đảo âm thanh == số mệnh đề -> ghép chính xác 1-1 từng mệnh đề với từng đoạn tiếng nói!
        if len(islands) == len(clauses):
            out: list[list[int]] = []
            for cl, isl in zip(clauses, islands):
                out.extend(_estimate_weighted_word_times(cl, max(120, isl[1] - isl[0]), start_ms=isl[0]))
            return out

        # Ngược lại: phân bổ tổng thời gian thực sự đang nói (bỏ hoàn toàn khoảng lặng giữa các đảo!)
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
    """
    Sinh giọng đọc tiếng Việt cho 1 cảnh và trả về tên engine đã dùng ('edge' hoặc 'gtts').
    Thử lại edge-tts tối đa 3 lần nếu nghẽn mạng tạm thời để không bị rơi ngẫu nhiên sang gTTS giữa chừng.
    """
    is_male = "nam" in voice.lower() or voice.lower() == "vi_male"
    vn_voice = "vi-VN-NamMinhNeural" if is_male else "vi-VN-HoaiMyNeural"
    edge_bin = Path(r"E:\HintonEdit\.venv\Scripts\edge-tts.exe")
    temp_mp3 = raw_wav.with_suffix(".tmp.mp3")
    engine_used = ""

    if allow_edge and edge_bin.exists():
        rate_str = f"{int((speed - 1.0) * 100):+d}%"
        for attempt in range(3):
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
            time.sleep(0.35)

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


def _synthesize_scenes_audio(
    clean_scenes: list[dict[str, Any]],
    voice: str,
    speed: float,
    work_dir: Path,
    ffmpeg: str,
    on_step: Any = None,
) -> tuple[list[dict[str, Any]], Path | None, bool]:
    """
    Tạo giọng đọc AI từng cảnh, ĐẢM BẢO 100% CẢ VIDEO DÙNG ĐÚNG 1 GIỌNG ĐỌC DUY NHẤT
    (không bao giờ trộn edge-tts và gTTS trong cùng 1 video), đệm im lặng và nối khớp timeline.
    """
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

    # Khóa đồng nhất 1 giọng duy nhất: nếu tiếng Việt bị rơi sang gTTS ở bất kỳ cảnh nào -> đồng bộ toàn bộ sang gTTS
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
            sc_dur = max(2.5, float(sc.get("duration") or 4.5))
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


def generate_preview_audio(
    scenes: list[dict[str, Any]],
    voice: str = "vi_female",
    speed: float = 1.0,
) -> dict[str, Any]:
    """Sinh và cache file MP3 giọng đọc ghép chuẩn timeline để nghe thử ngay trong trình xem trước."""
    import hashlib

    clean_scenes = _sanitize_scenes(scenes)
    if not voice or voice == "none":
        return {"audio_url": None, "durations": [max(2.0, float(s.get("duration") or 5.0)) for s in clean_scenes]}

    sig_src = json.dumps({"ver": 2, "v": voice, "sp": speed, "n": [s.get("narration", "") for s in clean_scenes]}, ensure_ascii=False)
    sig = hashlib.sha1(sig_src.encode("utf-8")).hexdigest()[:12]
    cache_dir = TEST1_CACHE_DIR
    cache_dir.mkdir(parents=True, exist_ok=True)
    mp3_name = f"voice_{sig}.mp3"
    mp3_path = cache_dir / mp3_name
    meta_path = cache_dir / f"voice_{sig}.json"

    if mp3_path.exists() and meta_path.exists():
        try:
            meta_obj = json.loads(meta_path.read_text(encoding="utf-8"))
            if isinstance(meta_obj, dict) and "durations" in meta_obj:
                return {"audio_url": f"/api/test1/preview-cache/{mp3_name}", **meta_obj}
        except Exception:
            pass

    ffmpeg = get_ffmpeg_bin()
    tmp_dir = cache_dir / f"tmp_{uuid.uuid4().hex[:6]}"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    try:
        synced, voice_full, has_audio = _synthesize_scenes_audio(clean_scenes, voice, speed, tmp_dir, ffmpeg)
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
        return {"audio_url": f"/api/test1/preview-cache/{mp3_name}", **meta_payload}
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def start_clip_render_job(
    scenes: list[dict[str, Any]],
    accent_color: str = "#00E5FF",
    aspect: str = "9:16",
    voice: str = "vi_female",
    speed: float = 1.0,
    music_mood: str = "nang_dong",
    fps: int = 24,
) -> str:
    """Khởi chạy job nền render cả clip dài đa cảnh (TTS + Multi-Scene Visual + Nhạc nền)."""
    job_id = f"t1_{uuid.uuid4().hex[:8]}"
    clean_scenes = _sanitize_scenes(scenes)
    with _JOBS_LOCK:
        _TEST1_JOBS[job_id] = {
            "job_id": job_id,
            "status": "running",
            "progress": 2,
            "message": "Đang chuẩn bị kịch bản đa phân cảnh...",
            "result": None,
            "error": None,
        }

    def worker() -> None:
        work_dir = TEST1_DIR / f"work_{job_id}"
        work_dir.mkdir(parents=True, exist_ok=True)
        ffmpeg = get_ffmpeg_bin()
        browser = get_browser_bin()

        try:
            if not browser:
                raise RuntimeError("Không tìm thấy trình duyệt Chrome hoặc Edge để render đồ họa.")

            use_tts = bool(voice and voice != "none")
            has_voice_audio = False
            synced_scenes: list[dict[str, Any]] = []

            # BƯỚC 1: Tạo giọng đọc AI cho từng cảnh & đồng bộ thời lượng cảnh theo đúng giọng nói
            if use_tts:
                def _on_tts(idx: int, total_sc: int) -> None:
                    pct = 5 + int((idx / max(1, total_sc)) * 20)
                    _set_job(job_id, progress=pct, message=f"🎙️ Đang tạo giọng đọc cảnh {idx+1}/{total_sc}...")

                synced_scenes, voice_full, has_voice_audio = _synthesize_scenes_audio(
                    clean_scenes, voice, float(speed or 1.0), work_dir, ffmpeg, on_step=_on_tts
                )
            else:
                for sc in clean_scenes:
                    sc_copy = dict(sc)
                    sc_copy["duration"] = max(2.0, float(sc.get("duration") or 5.0))
                    synced_scenes.append(sc_copy)
                voice_full = None

            total_dur = sum(float(s["duration"]) for s in synced_scenes)
            w, h = (1920, 1080) if aspect == "16:9" else (1080, 1080) if aspect == "1:1" else (1080, 1920)
            render_fps = max(15, min(30, int(fps or 24)))

            # BƯỚC 2: Render video đa phân cảnh ở dạng không tiếng
            _set_job(job_id, progress=26, message=f"🎬 Đang render {len(synced_scenes)} phân cảnh ({total_dur:.1f}s @ {render_fps}fps)...")
            html_content = build_storyboard_html(synced_scenes, accent_color=accent_color, aspect=aspect, auto_play=False)
            html_file = work_dir / "timeline.html"
            html_file.write_text(html_content, encoding="utf-8")
            silent_mp4 = work_dir / "video_silent.mp4"

            def on_frame_prog(done_f: int, all_f: int) -> None:
                pct = 26 + int((done_f / max(1, all_f)) * 62)
                _set_job(job_id, progress=pct, message=f"🎬 Đang render frame {done_f}/{all_f} ({total_dur:.1f}s)...")

            _cdp_render_frames_to_mp4(
                browser=browser,
                ffmpeg=ffmpeg,
                html_path=html_file,
                output_path=silent_mp4,
                w=w,
                h=h,
                duration=total_dur,
                fps=render_fps,
                on_progress=on_frame_prog,
            )

            # BƯỚC 3: Trộn giọng đọc + nhạc nền vào file MP4 thành phẩm
            _set_job(job_id, progress=90, message="🎵 Đang trộn giọng đọc AI & nhạc nền hoàn chỉnh...")
            TEST1_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
            TEST1_DRAFTS_DIR.mkdir(parents=True, exist_ok=True)
            out_name = f"test1_clip_{int(time.time())}_{uuid.uuid4().hex[:5]}.mp4"
            out_path = TEST1_CLIPS_DIR / out_name
            music_file = _pick_music_file(music_mood)
            fade_out_st = max(0.0, total_dur - 1.5)

            if has_voice_audio and voice_full and voice_full.exists() and music_file:
                mix_cmd = [
                    ffmpeg, "-y", "-v", "error",
                    "-i", str(silent_mp4),
                    "-i", str(voice_full),
                    "-stream_loop", "-1", "-i", str(music_file),
                    "-filter_complex",
                    f"[1:a]volume=1.18[v];[2:a]volume=0.16,afade=t=in:st=0:d=0.6,afade=t=out:st={fade_out_st:.2f}:d=1.5[m];[v][m]amix=inputs=2:duration=first:dropout_transition=2[aout]",
                    "-map", "0:v", "-map", "[aout]",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
                    "-movflags", "+faststart",
                    str(out_path),
                ]
                subprocess.run(mix_cmd, check=True, capture_output=True, timeout=60)
            elif has_voice_audio and voice_full and voice_full.exists():
                mux_cmd = [
                    ffmpeg, "-y", "-v", "error",
                    "-i", str(silent_mp4), "-i", str(voice_full),
                    "-map", "0:v", "-map", "1:a",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
                    "-movflags", "+faststart",
                    str(out_path),
                ]
                subprocess.run(mux_cmd, check=True, capture_output=True, timeout=60)
            elif music_file:
                mus_cmd = [
                    ffmpeg, "-y", "-v", "error",
                    "-i", str(silent_mp4),
                    "-stream_loop", "-1", "-i", str(music_file),
                    "-filter_complex",
                    f"[1:a]volume=0.45,afade=t=in:st=0:d=0.6,afade=t=out:st={fade_out_st:.2f}:d=1.5[aout]",
                    "-map", "0:v", "-map", "[aout]",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
                    "-movflags", "+faststart",
                    str(out_path),
                ]
                subprocess.run(mus_cmd, check=True, capture_output=True, timeout=60)
            else:
                shutil.move(str(silent_mp4), str(out_path))

            if not out_path.exists():
                raise RuntimeError("Xuất file MP4 thất bại.")

            # Lưu kèm file dự án .json riêng của test 1 để mở lại chỉnh sửa bất cứ lúc nào
            try:
                proj_title = str((synced_scenes[0] or {}).get("title") or out_name).strip()[:60]
                proj_meta = {
                    "title": proj_title,
                    "scenes": synced_scenes,
                    "accent_color": accent_color,
                    "aspect": aspect,
                    "voice": voice,
                    "music_mood": music_mood,
                    "fps": render_fps,
                    "duration": round(total_dur, 1),
                    "mp4": out_name,
                }
                (TEST1_DRAFTS_DIR / f"{out_path.stem}.json").write_text(json.dumps(proj_meta, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass

            res = {
                "success": True,
                "filename": out_name,
                "path": str(out_path),
                "url": f"/api/test1/download/{out_name}",
                "size_mb": round(out_path.stat().st_size / (1024 * 1024), 2),
                "duration": round(total_dur, 1),
                "scenes_count": len(synced_scenes),
                "aspect": aspect,
            }
            _set_job(job_id, status="done", progress=100, message=f"🎉 Hoàn thành clip {total_dur:.1f}s ({len(synced_scenes)} phân cảnh)!", result=res)
        except Exception as e:
            _set_job(job_id, status="error", message=f"Lỗi render: {e}", error=str(e))
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)

    threading.Thread(target=worker, daemon=True).start()
    return job_id
