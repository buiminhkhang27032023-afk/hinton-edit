# -*- coding: utf-8 -*-
"""
Module: test 2 — Agentic Motion, Groq Speed, Edge & Full-Clip Storyboard Studio
Chế độ chạy hoàn toàn độc lập 100%, song song và tách biệt hoàn toàn khỏi test 1, test 3 và pipeline chính.
Tất cả file render, cache giọng đọc preview, bản nháp dự án .json và thư mục làm việc tạm đều lưu tại E:\\HintonEdit\\test2_renders.
"""
from __future__ import annotations

import base64
import hashlib
import html as _html
import json
import os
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
TEST2_DIR = ROOT / "test2_renders"
TEST2_DIR.mkdir(parents=True, exist_ok=True)
TEST2_CLIPS_DIR = TEST2_DIR / "clips"
TEST2_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
TEST2_PROJECTS_DIR = TEST2_DIR / "projects"
TEST2_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
ASSETS_MUSIC_DIR = ROOT / "assets" / "music"


def _migrate_root_clips_to_subfolder() -> None:
    """Tách riêng video hoàn thành (.mp4 -> clips/) và dự án/nháp (.json -> projects/)."""
    for f in TEST2_DIR.glob("*.mp4"):
        if f.is_file() and not (TEST2_CLIPS_DIR / f.name).exists():
            try:
                shutil.move(str(f), str(TEST2_CLIPS_DIR / f.name))
            except Exception:
                pass
    for src_dir in (TEST2_DIR, TEST2_CLIPS_DIR):
        for jf in src_dir.glob("*.json"):
            if jf.is_file() and not (TEST2_PROJECTS_DIR / jf.name).exists():
                try:
                    shutil.move(str(jf), str(TEST2_PROJECTS_DIR / jf.name))
                except Exception:
                    pass


_migrate_root_clips_to_subfolder()

_TEST2_JOBS: dict[str, dict[str, Any]] = {}
_TEST2_JOBS_LOCK = threading.Lock()


def _esc(s: str) -> str:
    return _html.escape(str(s or ""), quote=True)


def _fix_mojibake(text: str) -> str:
    if not text:
        return text
    if any(seq in text for seq in ("Ã", "Á»", "Ä", "Æ", "á»", "áº")):
        for enc in ("cp1252", "latin-1"):
            try:
                return text.encode(enc).decode("utf-8")
            except Exception:
                continue
    return text


def get_browser_bin() -> str | None:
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


def pick_test2_music_file(mood: str) -> Path | None:
    if not mood or mood == "none":
        return None
    folder = ASSETS_MUSIC_DIR / mood
    if not folder.exists():
        return None
    files = sorted(
        [p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in {".mp3", ".wav", ".m4a"}],
        key=lambda p: p.name,
    )
    return files[0] if files else None


def list_test2_music_moods() -> list[dict[str, str]]:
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


TEST2_TEMPLATES: dict[str, dict[str, Any]] = {
    "agent_harness_flow": {
        "id": "agent_harness_flow",
        "name": "🤖 AI Agent Harness & Multi-Agent Swarm",
        "skills": "Agent Harness + Pipeline Architecture",
        "desc": "Sơ đồ mạng node đa tầng + hạt dữ liệu chạy dây SVG",
        "badge": "200LAB AGENT HARNESS",
        "default_title": "KIẾN TRÚC AI AGENT TỰ HÀNH",
        "default_sub": "Tối ưu hóa context, phân tách Sub-Agents và kiểm soát độ chính xác tuyệt đối",
        "default_items": [
            "Harness kiểm soát luồng suy nghĩ & công cụ",
            "Đo lường chất lượng Evals trước khi Release",
            "Tích hợp MCP Server kết nối trực tiếp dữ liệu",
            "Tiết kiệm 70% token với Sub-Agent chuyên biệt"
        ],
        "default_accent": "#00E5FF",
        "default_bg": "#060D1A",
    },
    "groq_speed_counter": {
        "id": "groq_speed_counter",
        "name": "⚡ Groq Ultra-Speed Inference & Benchmark",
        "skills": "LPU Chip + High-Speed Token Counter",
        "desc": "Đồng hồ đếm tốc độ 1,250 TPS + thanh đua so sánh hiệu năng x10",
        "badge": "GROQ LPU INFERENCE 1000+ TPS",
        "default_title": "TỐC ĐỘ XỬ LÝ PHÁ KỶ LỤC",
        "default_sub": "Phản hồi tức thì không độ trễ cho ứng dụng Real-time & Voice AI",
        "default_items": [
            "1.250 Tokens/giây xử lý thời gian thực",
            "Hạn mức 1.000 requests/ngày hoàn toàn miễn phí",
            "Tối ưu độ trễ dưới 80ms cho mọi câu trả lời",
            "Hỗ trợ trọn vẹn Llama 3.3, Qwen 2.5 & Mixtral"
        ],
        "default_accent": "#F59E0B",
        "default_bg": "#120B04",
    },
    "cloudflare_edge_card": {
        "id": "cloudflare_edge_card",
        "name": "☁️ Cloudflare Workers & Serverless Edge",
        "skills": "Cloudflare Workers AI + Vector DB",
        "desc": "Radar quét 360° + điểm node Edge sáng nhấp nháy + lật 3D",
        "badge": "CLOUDFLARE WORKERS AI",
        "default_title": "DEPLOY FULLSTACK TRÊN EDGE",
        "default_sub": "Hạ tầng phân tán toàn cầu, độ trễ cực thấp, không lo bảo trì server",
        "default_items": [
            "Chạy AI inference trực tiếp tại hơn 300 thành phố",
            "Không sử dụng dữ liệu khách hàng để train model",
            "Hạn mức Neurons miễn phí cấp mới mỗi ngày",
            "Mở rộng tự động từ 0 đến hàng triệu người dùng"
        ],
        "default_accent": "#F97316",
        "default_bg": "#0C0A09",
    },
    "viral_code_terminal": {
        "id": "viral_code_terminal",
        "name": "💻 Dev Terminal & Live MCP Stream",
        "skills": "Modern IDE Dark Mode + Syntax Stream",
        "desc": "Terminal gõ lệnh từng ký tự + log chạy MCP + thanh tiến độ",
        "badge": "MODEL CONTEXT PROTOCOL (MCP)",
        "default_title": "KẾT NỐI AGENT TRONG 1 DÒNG LỆNH",
        "default_sub": "Đưa toàn bộ kho kiến thức & API doanh nghiệp vào Claude, Codex và Cursor",
        "default_items": [
            "Giao thức mở Model Context Protocol chuẩn quốc tế",
            "Tự động tra cứu tài liệu và sinh code chuẩn xác",
            "Đồng bộ thời gian thực với database và hệ thống nội bộ",
            "Chạy an toàn trong môi trường sandbox cô lập"
        ],
        "default_accent": "#10B981",
        "default_bg": "#07130F",
    },
    "cyber_bento_metrics": {
        "id": "cyber_bento_metrics",
        "name": "📊 Modern Bento Grid & High-Converting UI",
        "skills": "Bento Grid + Glassmorphism Hologram",
        "desc": "Lưới Bento KPI nhảy số + biểu đồ đường + vòng tròn %",
        "badge": "HIGH-PERFORMANCE TECH BENTO",
        "default_title": "CHUYỂN ĐỔI SỐ TOÀN DIỆN 2026",
        "default_sub": "Đột phá doanh số và tối ưu chi phí vận hành với giải pháp AI chuyên sâu",
        "default_items": [
            "Tăng trưởng 350% hiệu suất làm việc đội ngũ",
            "Tự động hóa 90% các quy trình thủ công lặp lại",
            "Bảo mật cấp doanh nghiệp chuẩn mã hóa đa lớp",
            "Hỗ trợ kỹ thuật 24/7 đồng hành trọn đời dự án"
        ],
        "default_accent": "#8B5CF6",
        "default_bg": "#0C071A",
    },
    "media_studio_reel": {
        "id": "media_studio_reel",
        "name": "🎬 Media Studio & Production Reel",
        "skills": "Cinema Viewfinder + Live Audio Equalizer",
        "desc": "Khung máy quay REC 4K, sóng âm phòng thu & thẻ dịch vụ truyền thông",
        "badge": "CREATIVE MEDIA PRODUCTION",
        "default_title": "SẢN XUẤT NỘI DUNG CHUYÊN NGHIỆP",
        "default_sub": "Biến câu chuyện thương hiệu thành những thước phim thu hút hàng triệu lượt xem",
        "default_items": [
            "Định hướng sáng tạo & kịch bản viral độc quyền",
            "Quay dựng TVC, Reels & Shorts chuẩn điện ảnh 4K",
            "Motion Graphics hiện đại tăng tỷ lệ giữ chân",
            "Đồng hành xây dựng hình ảnh thương hiệu dài hạn"
        ],
        "default_accent": "#F59E0B",
        "default_bg": "#0B0D14",
    },
    "brand_spotlight_pillars": {
        "id": "brand_spotlight_pillars",
        "name": "🏛️ Thương hiệu & Giá trị cốt lõi",
        "skills": "Apple Keynote Glass + Halo Spotlight",
        "desc": "Vòng hào quang thương hiệu tỏa tia sáng sang trọng tới các cột trụ giá trị",
        "badge": "BRAND IDENTITY & CORE VALUES",
        "default_title": "NÂNG TẦM VỊ THẾ THƯƠNG HIỆU",
        "default_sub": "Kết hợp tư duy chiến lược, thẩm mỹ tinh tế và công nghệ truyền thông mới",
        "default_items": [
            "Tư duy chiến lược bám sát mục tiêu tăng trưởng",
            "Thiết kế nhận diện đồng bộ và khác biệt",
            "Đội ngũ sáng tạo trẻ trung giàu thực chiến",
            "Cam kết chất lượng trên từng khung hình xuất bản"
        ],
        "default_accent": "#38BDF8",
        "default_bg": "#070B14",
    },
    "social_viral_campaign": {
        "id": "social_viral_campaign",
        "name": "📣 Chiến dịch Viral & Độ phủ Truyền thông",
        "skills": "Broadcast Ripple + Campaign KPI Counter",
        "desc": "Sóng lan tỏa đa kênh + đồng hồ đếm Reach & tương tác truyền thông",
        "badge": "OMNICHANNEL VIRAL CAMPAIGN",
        "default_title": "PHỦ SÓNG THƯƠNG HIỆU ĐA NỀN TẢNG",
        "default_sub": "Chạm đúng tệp khách hàng mục tiêu trên TikTok, Facebook Reels & YouTube",
        "default_items": [
            "Triển khai chiến dịch đa kênh đồng bộ nhất quán",
            "Tối ưu hook 3 giây đầu giữ chân người xem",
            "Phân tích dữ liệu lượt xem & tỷ lệ chuyển đổi",
            "Chuyển hóa người xem thành khách hàng trung thành"
        ],
        "default_accent": "#EC4899",
        "default_bg": "#110712",
    },
    "cinema_storyboard_steps": {
        "id": "cinema_storyboard_steps",
        "name": "🎞️ Lộ trình & Quy trình Chuyên nghiệp",
        "skills": "Vertical Progress Timeline + Step Glow",
        "desc": "Thanh tiến trình dọc phát sáng từng bước lộ trình hợp tác & sản xuất",
        "badge": "STRATEGIC WORKFLOW PROCESS",
        "default_title": "QUY TRÌNH TRIỂN KHAI BÀI BẢN",
        "default_sub": "Từ ý tưởng sơ khai đến sản phẩm truyền thông hoàn chỉnh đúng tiến độ",
        "default_items": [
            "Bước 1: Nghiên cứu thương hiệu & chân dung khách hàng",
            "Bước 2: Lên concept sáng tạo & kịch bản phân cảnh",
            "Bước 3: Sản xuất tiền kỳ, hậu kỳ & Motion Graphic",
            "Bước 4: Phân phối đa kênh & tối ưu hiệu quả thực tế"
        ],
        "default_accent": "#10B981",
        "default_bg": "#06110D",
    },
}

TEST2_ANIM_STYLES: dict[str, dict[str, str]] = {
    "auto": {"id": "auto", "name": "🎯 Tự động theo mẫu", "desc": "Mỗi mẫu chạy hiệu ứng đặc trưng riêng"},
    "apple_editorial": {"id": "apple_editorial", "name": "✨ Sang trọng Apple Keynote", "desc": "Lấy nét êm mượt, sang trọng, hợp thương hiệu & doanh nghiệp"},
    "cinema_focus": {"id": "cinema_focus", "name": "🎥 Điện ảnh & Thu phóng", "desc": "Thu phóng nhẹ + vệt sáng quét qua thẻ chuẩn TVC/Media"},
    "bounce_social": {"id": "bounce_social", "name": "🎯 Bật nảy Viral Social", "desc": "Nhịp nảy sinh động bắt mắt cho Reels, TikTok & Agency"},
    "elegant_wipe": {"id": "elegant_wipe", "name": "🪟 Mở màn lụa Editorial", "desc": "Kéo màn ánh sáng ngang mượt mà cho kể chuyện thương hiệu"},
    "kinetic_pop": {"id": "kinetic_pop", "name": "💥 Chữ nhảy & Nảy bật", "desc": "Tiêu đề bật từng chữ + thẻ nảy đàn hồi"},
    "whip_slide": {"id": "whip_slide", "name": "⚡ Lia trượt tốc độ", "desc": "Lia ngang tốc độ cao kèm hiệu ứng nghiêng"},
    "flip_3d": {"id": "flip_3d", "name": "🧊 Lật khối 3D", "desc": "Xoay lật không gian 3 chiều mượt mà"},
    "glitch_cyber": {"id": "glitch_cyber", "name": "🔮 Glitch & Neon RGB", "desc": "Nhiễu sóng công nghệ + viền phát sáng"},
    "type_stream": {"id": "type_stream", "name": "⌨️ Gõ chữ & Quét sáng", "desc": "Quét sáng dải tiêu đề + chạy nhịp dòng"},
}

TEST2_PALETTES: dict[str, dict[str, Any]] = {
    "editorial_gold": {
        "id": "editorial_gold",
        "name": "✨ Luxury Gold · Obsidian",
        "accent": "#F59E0B",
        "accent2": "#FDE68A",
        "orb1": "#F59E0B",
        "orb2": "#FB7185",
        "orb3": "#B45309",
        "bg_deep": "#09080C",
        "bg_mid": "#1A1208",
        "is_light": False,
    },
    "warm_cream": {
        "id": "warm_cream",
        "name": "🤍 Editorial Cream · Cobalt",
        "accent": "#2563EB",
        "accent2": "#F97316",
        "orb1": "#60A5FA",
        "orb2": "#FDBA74",
        "orb3": "#C4B5FD",
        "bg_deep": "#F7F4EC",
        "bg_mid": "#EBE5D8",
        "is_light": True,
    },
    "ocean_aurora": {
        "id": "ocean_aurora",
        "name": "🌌 Aurora Cyan · Midnight",
        "accent": "#22D3EE",
        "accent2": "#818CF8",
        "orb1": "#06B6D4",
        "orb2": "#6366F1",
        "orb3": "#EC4899",
        "bg_deep": "#050914",
        "bg_mid": "#0D192E",
        "is_light": False,
    },
    "sunset_crimson": {
        "id": "sunset_crimson",
        "name": "🌅 Sunset Coral · Plum",
        "accent": "#FB7185",
        "accent2": "#FBBF24",
        "orb1": "#F43F5E",
        "orb2": "#F59E0B",
        "orb3": "#A855F7",
        "bg_deep": "#110612",
        "bg_mid": "#230B1D",
        "is_light": False,
    },
    "emerald_mint": {
        "id": "emerald_mint",
        "name": "🌿 Emerald · Deep Forest",
        "accent": "#10B981",
        "accent2": "#2DD4BF",
        "orb1": "#10B981",
        "orb2": "#0EA5E9",
        "orb3": "#34D399",
        "bg_deep": "#04100D",
        "bg_mid": "#08221B",
        "is_light": False,
    },
    "apple_titanium": {
        "id": "apple_titanium",
        "name": "🩶 Titanium · Slate Pro",
        "accent": "#60A5FA",
        "accent2": "#E2E8F0",
        "orb1": "#3B82F6",
        "orb2": "#94A3B8",
        "orb3": "#6366F1",
        "bg_deep": "#0A0D14",
        "bg_mid": "#171E2C",
        "is_light": False,
    },
}


def _resolve_test2_palette(accent_color: str = "", palette_id: str = "", default_bg: str = "#060D1A") -> dict[str, Any]:
    if palette_id and palette_id in TEST2_PALETTES:
        return dict(TEST2_PALETTES[palette_id])
    ac = (accent_color or "").strip().upper()
    if ac:
        for p in TEST2_PALETTES.values():
            if p["accent"].upper() == ac:
                return dict(p)
    base = dict(TEST2_PALETTES["ocean_aurora"])
    if ac:
        base["accent"] = accent_color.strip()
        base["orb1"] = accent_color.strip()
    if default_bg and default_bg != "#060D1A":
        base["bg_deep"] = default_bg
    return base

DEFAULT_TEST2_STORYBOARD: list[dict[str, Any]] = [
    {
        "id": "t2_sc_1",
        "template": "groq_speed_counter",
        "anim_style": "kinetic_pop",
        "badge": "01 · BỨT PHÁ TỐC ĐỘ",
        "title": "ĐỪNG ĐỂ AI PHẢN HỒI CHẬM CHẠP NỮA",
        "subtitle": "Người dùng sẽ rời bỏ ngay nếu phải chờ 5–10 giây cho mỗi câu trả lời",
        "items": ["1.250 Tokens/giây xử lý tức thì", "Độ trễ dưới 80ms theo thời gian thực"],
        "narration": "Đừng để ứng dụng AI của bạn phản hồi chậm chạp nữa, vì khách hàng sẽ rời bỏ ngay nếu phải chờ đợi quá lâu.",
        "duration": 6.5,
    },
    {
        "id": "t2_sc_2",
        "template": "agent_harness_flow",
        "anim_style": "auto",
        "badge": "02 · KIẾN TRÚC AGENT HARNESS",
        "title": "ĐIỀU PHỐI ĐA AGENT THÔNG MINH",
        "subtitle": "Tách riêng Planner, Evaluator và Worker để kiểm soát độ chính xác tuyệt đối",
        "items": [
            "Harness kiểm soát luồng suy nghĩ & tool",
            "Đo lường Evals tự động trước khi xuất bản",
            "Tiết kiệm 70% token nhờ Sub-Agent",
            "Gọi công cụ song song không xung đột"
        ],
        "narration": "Với kiến trúc Agent Harness đa tầng, hệ thống tự động phân tách nhiệm vụ cho các Sub-Agent chuyên biệt và kiểm soát độ chính xác từng bước.",
        "duration": 7.5,
    },
    {
        "id": "t2_sc_3",
        "template": "cloudflare_edge_card",
        "anim_style": "flip_3d",
        "badge": "03 · HẠ TẦNG EDGE TOÀN CẦU",
        "title": "PHẢN HỒI GẦN NHƯ TỨC THÌ MỌI NƠI",
        "subtitle": "Chạy trực tiếp trên hơn 300 điểm mạng toàn cầu mà không cần bảo trì server",
        "items": [
            "Inference tại hơn 300 thành phố lớn",
            "Cam kết không dùng dữ liệu khách hàng train AI",
            "Tự động mở rộng từ 0 tới hàng triệu user",
            "Độ trễ mạng chỉ từ 10 đến 30 mili giây"
        ],
        "narration": "Nhờ triển khai trực tiếp trên mạng lưới Edge hơn ba trăm thành phố, mọi yêu cầu đều được xử lý gần người dùng nhất với độ trễ cực thấp.",
        "duration": 7.5,
    },
    {
        "id": "t2_sc_4",
        "template": "viral_code_terminal",
        "anim_style": "type_stream",
        "badge": "04 · GIAO THỨC MỞ MCP",
        "title": "KẾT NỐI DỮ LIỆU TRONG 1 DÒNG LỆNH",
        "subtitle": "Đưa toàn bộ API và kho kiến thức doanh nghiệp vào Agent qua chuẩn MCP",
        "items": [
            "Tự động tra cứu tài liệu nội bộ chính xác",
            "Đồng bộ thời gian thực với cơ sở dữ liệu",
            "Chạy an toàn trong môi trường sandbox cô lập"
        ],
        "narration": "Chỉ với một dòng lệnh kết nối giao thức MCP, AI lập tức đọc hiểu tài liệu nội bộ và thao tác dữ liệu trong sandbox an toàn.",
        "duration": 7.0,
    },
    {
        "id": "t2_sc_5",
        "template": "cyber_bento_metrics",
        "anim_style": "whip_slide",
        "badge": "05 · HIỆU QUẢ ĐỘT PHÁ",
        "title": "TĂNG TỐC VẬN HÀNH GẤP 3.5 LẦN",
        "subtitle": "Biến quy trình AI thành lợi thế cạnh tranh thực tế ngay hôm nay",
        "items": [
            "Tăng trưởng 350% hiệu suất đội ngũ",
            "Tự động hóa 90% tác vụ lặp lại hằng ngày",
            "Bảo mật đa lớp chuẩn doanh nghiệp",
            "Sẵn sàng nhân bản quy mô lớn"
        ],
        "narration": "Kết quả thực tế giúp hiệu suất đội ngũ tăng ba trăm năm mươi phần trăm và tự động hóa tới chín mươi phần trăm công việc lặp lại.",
        "duration": 7.0,
    },
]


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


def _sanitize_test2_scenes(scenes: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    clean_scenes = []
    tpl_keys = list(TEST2_TEMPLATES.keys())
    for idx, s in enumerate(scenes or DEFAULT_TEST2_STORYBOARD):
        sc = dict(s)
        for k in ("badge", "title", "subtitle", "narration"):
            if sc.get(k):
                sc[k] = _fix_mojibake(str(sc[k]))
        if isinstance(sc.get("items"), list):
            sc["items"] = [_fix_mojibake(str(x)) for x in sc["items"]]
        if sc.get("template") not in TEST2_TEMPLATES:
            sc["template"] = tpl_keys[idx % len(tpl_keys)]
        if sc.get("anim_style") not in TEST2_ANIM_STYLES:
            sc["anim_style"] = "auto"
        clean_scenes.append(sc)
    return clean_scenes


def _is_tech_infra_topic(text: str) -> bool:
    low = (text or "").lower()
    tech_hits = sum(1 for kw in (
        "groq", "tps", "lpu", "cloudflare", "edge", "mcp", "terminal", "code", "lập trình",
        "coder", "dev", "sdk", "api", "agent harness", "sub-agent", "server", "deploy", "backend",
    ) if kw in low)
    media_hits = sum(1 for kw in (
        "media", "hinton", "công ty", "thương hiệu", "brand", "agency", "studio", "truyền thông",
        "marketing", "video", "clip", "tvc", "reels", "tiktok", "sản xuất", "dịch vụ", "doanh nghiệp",
        "khách hàng", "chiến dịch", "viral", "nội dung", "content", "quảng cáo",
    ) if kw in low)
    return tech_hits >= 2 and tech_hits > media_hits


def generate_test2_storyboard(idea: str, num_scenes: int = 5) -> list[dict[str, Any]]:
    """Dùng AI Brain hoặc bộ tách kịch bản thông minh của riêng test 2 để tạo chuỗi phân cảnh đa mẫu hợp chủ đề."""
    idea_clean = (idea or "").strip()
    num_scenes = max(3, min(8, int(num_scenes or 5)))
    if not idea_clean:
        return [dict(s) for s in DEFAULT_TEST2_STORYBOARD[:num_scenes]]

    is_tech = _is_tech_infra_topic(idea_clean)
    all_tpls = list(TEST2_TEMPLATES.keys())
    all_anims = list(TEST2_ANIM_STYLES.keys())
    if is_tech:
        tpl_cycle = ["groq_speed_counter", "agent_harness_flow", "cloudflare_edge_card", "viral_code_terminal", "cyber_bento_metrics"]
        anim_cycle = ["kinetic_pop", "whip_slide", "flip_3d", "type_stream", "glitch_cyber"]
    else:
        tpl_cycle = ["media_studio_reel", "brand_spotlight_pillars", "social_viral_campaign", "cinema_storyboard_steps", "cyber_bento_metrics"]
        anim_cycle = ["cinema_focus", "apple_editorial", "bounce_social", "elegant_wipe", "kinetic_pop"]

    try:
        from gateway.brain import ollama
        m = ollama.model()
        if m:
            system = (
                "Bạn là biên kịch & đạo diễn motion graphics dựng video TikTok/Reels/Shorts chuyên nghiệp.\n"
                f"Hãy chuyển nội dung/ý tưởng người dùng thành ĐÚNG {num_scenes} phân cảnh (scenes) nối tiếp thành clip hoàn chỉnh.\n"
                "NGUYÊN TẮC NỘI DUNG BẮT BUỘC:\n"
                "- TUYỆT ĐỐI KHÔNG BỊA ĐẶT ngành nghề, chức năng hay con số ảo mà người dùng không nêu (vd chỉ nêu tên công ty thì KHÔNG tự bịa là 'tập đoàn tài chính', 'hoa hồng cực đỉnh', '300%'...; giữ nội dung chân thành, thực tế, không sáo rỗng, đúng chính tả tiếng Việt như 'THĂNG TIẾN').\n"
                "- Nếu chủ đề yêu cầu số lượng cụ thể (vd '5 điều', '3 bước', '7 bí quyết'), BẮT BUỘC trình bày đủ và đánh số rõ từng điều/lý do đó trong các cảnh.\n"
                "QUY TẮC CHỌN TEMPLATE & HOẠT ẢNH THEO CHỦ ĐỀ (RẤT QUAN TRỌNG):\n"
                "- Nếu chủ đề nói về CÔNG TY, TUYỂN DỤNG, MÔI TRƯỜNG LÀM VIỆC, THƯƠNG HIỆU, MEDIA, AGENCY, DỊCH VỤ DOANH NGHIỆP (vd: Hinton Group, Hinton Media...): "
                'CHỈ dùng nhóm mẫu Brand/Media gồm ["media_studio_reel", "brand_spotlight_pillars", "social_viral_campaign", "cinema_storyboard_steps", "cyber_bento_metrics"] '
                'và hoạt ảnh mượt sang trọng ["cinema_focus", "apple_editorial", "bounce_social", "elegant_wipe", "kinetic_pop"]. '
                "TUYỆT ĐỐI KHÔNG dùng groq_speed_counter, cloudflare_edge_card, viral_code_terminal hay glitch_cyber cho chủ đề doanh nghiệp/tuyển dụng/media.\n"
                "- Nếu chủ đề nói về LẬP TRÌNH, AI AGENT, DEV TERMINAL, TỐC ĐỘ SERVER, CLOUDFLARE/GROQ: dùng nhóm công nghệ "
                '["groq_speed_counter", "agent_harness_flow", "cloudflare_edge_card", "viral_code_terminal", "cyber_bento_metrics"] '
                'và ["kinetic_pop", "whip_slide", "flip_3d", "type_stream", "glitch_cyber"].\n'
                "Trả về DUY NHẤT một mảng JSON hợp lệ, mỗi phần tử gồm:\n"
                f'- "template": chọn 1 trong {json.dumps(all_tpls)}\n'
                f'- "anim_style": chọn 1 trong {json.dumps(all_anims)}\n'
                '- "badge": nhãn ngắn viết hoa (vd: "01 · THƯƠNG HIỆU")\n'
                '- "title": tiêu đề ngắn gọn trên màn hình (4-8 từ)\n'
                '- "subtitle": mô tả ngắn (10-16 từ)\n'
                '- "items": mảng 2-4 gạch đầu dòng ngắn gọn sát chủ đề\n'
                '- "narration": lời thoại tiếng Việt tự nhiên để AI đọc thành tiếng (14-24 từ)\n'
            )
            prompt = f"Chủ đề / Kịch bản gốc:\n{idea_clean}\n\nSố phân cảnh cần tạo: {num_scenes}"
            raw = ollama._chat(m, system, prompt, timeout=28.0, local_ok=True)
            parsed = _extract_json_array(raw)
            if parsed and len(parsed) >= 2:
                out: list[dict[str, Any]] = []
                for idx, sc in enumerate(parsed[:num_scenes]):
                    tpl = sc.get("template") if sc.get("template") in TEST2_TEMPLATES else tpl_cycle[idx % len(tpl_cycle)]
                    if not is_tech and tpl in ("groq_speed_counter", "cloudflare_edge_card", "viral_code_terminal", "agent_harness_flow"):
                        tpl = tpl_cycle[idx % len(tpl_cycle)]
                    anim = sc.get("anim_style") if sc.get("anim_style") in TEST2_ANIM_STYLES else anim_cycle[idx % len(anim_cycle)]
                    if not is_tech and anim == "glitch_cyber":
                        anim = anim_cycle[idx % len(anim_cycle)]
                    nar = str(sc.get("narration") or sc.get("subtitle") or sc.get("title") or "").strip()
                    word_cnt = max(6, len(nar.split()))
                    est_dur = round(max(4.0, min(14.0, word_cnt / 2.6 + 1.0)), 1)
                    items_raw = sc.get("items") or []
                    if not isinstance(items_raw, list):
                        items_raw = [str(items_raw)]
                    out.append({
                        "id": f"t2_{idx+1}_{uuid.uuid4().hex[:4]}",
                        "template": tpl,
                        "anim_style": anim,
                        "badge": str(sc.get("badge") or f"0{idx+1} · PHÂN CẢNH {idx+1}").strip(),
                        "title": str(sc.get("title") or f"PHÂN CẢNH {idx+1}").strip(),
                        "subtitle": str(sc.get("subtitle") or "").strip(),
                        "items": [str(x).strip() for x in items_raw[:4] if str(x).strip()],
                        "narration": nar,
                        "duration": est_dur,
                    })
                return out
    except Exception:
        pass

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
            scenes_out.append({
                "id": f"t2_{idx+1}_{uuid.uuid4().hex[:4]}",
                "template": tpl_cycle[idx % len(tpl_cycle)],
                "anim_style": anim_cycle[idx % len(anim_cycle)],
                "badge": f"0{idx+1} · PHÂN CẢNH {idx+1}",
                "title": " ".join(words[:7]).upper(),
                "subtitle": nar[:92] + ("..." if len(nar) > 92 else ""),
                "items": [g[:68] for g in grp[:4]],
                "narration": nar,
                "duration": round(max(4.5, min(15.0, len(words) / 2.6 + 1.0)), 1),
            })
        return scenes_out

    topic = idea_clean.rstrip(".!?")
    if is_tech:
        story_blueprints = [
            ("groq_speed_counter", "kinetic_pop", "01 · VẤN ĐỀ & TỐC ĐỘ", f"TẠI SAO {topic.upper()} QUAN TRỌNG?", f"Đừng bỏ lỡ bước chuyển dịch lớn của {topic} trong năm 2026", ["Tốc độ xử lý nhanh gấp 10 lần cách cũ", "Giảm 80% thời gian chờ đợi thủ công"], f"Vì sao {topic} đang trở thành chủ đề nóng nhất hiện nay? Bởi tốc độ và hiệu quả của nó vượt xa hoàn toàn cách làm truyền thống."),
            ("agent_harness_flow", "whip_slide", "02 · KIẾN TRÚC CỐT LÕI", f"CƠ CHẾ HOẠT ĐỘNG CỦA {topic.upper()}", "Chia nhỏ tác vụ, tự động điều phối và kiểm soát chất lượng từng bước", ["Phân tích ngữ cảnh tự động theo luồng", "Đo lường & kiểm tra kết quả liên tục", "Phối hợp nhiều công cụ song song", "Giảm thiểu sai sót xuống mức tối đa"], f"Bí mật đằng sau {topic} nằm ở kiến trúc điều phối thông minh, tự động chia nhỏ tác vụ và kiểm tra chéo để đạt độ chính xác cao."),
            ("cloudflare_edge_card", "flip_3d", "03 · MỞ RỘNG QUY MÔ", "VẬN HÀNH MƯỢT MÀ Ở MỌI NƠI", f"Triển khai {topic} nhanh chóng trên hạ tầng phân tán", ["Phản hồi tức thì cho mọi người dùng", "Bảo mật dữ liệu an toàn tuyệt đối", "Tự động co giãn khi lưu lượng tăng cao"], f"Khi đưa {topic} lên hạ tầng phân tán, hệ thống luôn phản hồi tức thì, bảo mật dữ liệu và tự động mở rộng không giới hạn."),
            ("viral_code_terminal", "type_stream", "04 · TRIỂN KHAI THỰC TẾ", "3 BƯỚC BẮT ĐẦU NGAY LẬP TỨC", f"Áp dụng {topic} vào công việc hằng ngày chỉ trong vài phút", ["Bước 1: Chuẩn hóa mục tiêu và dữ liệu đầu vào", "Bước 2: Kết nối quy trình tự động qua API", "Bước 3: Chạy thử nghiệm và tối ưu chỉ số"], f"Bạn chỉ cần ba bước đơn giản: chuẩn hóa dữ liệu đầu vào, kết nối quy trình tự động và theo dõi kết quả theo thời gian thực."),
            ("cyber_bento_metrics", "whip_slide", "05 · KẾT QUẢ ĐỘT PHÁ", "HIỆU SUẤT TĂNG TRƯỞNG VƯỢT BẬC", f"Con số thực tế khi làm chủ {topic}", ["Tăng trưởng 350% hiệu suất làm việc", "Tự động hóa 90% tác vụ lặp lại", "Tiết kiệm chi phí vận hành dài hạn"], f"Áp dụng đúng phương pháp giúp tăng trưởng tới ba trăm năm mươi phần trăm hiệu suất và tiết kiệm phần lớn thời gian mỗi ngày."),
            ("agent_harness_flow", "glitch_cyber", "06 · LƯU Ý QUAN TRỌNG", "TRÁNH NHỮNG SAI LẦM PHỔ BIẾN", f"Những điểm cần kiểm soát chặt khi dùng {topic}", ["Luôn kiểm thử đầu ra trên tập dữ liệu thực", "Không phụ thuộc hoàn toàn vào mặc định"], f"Hãy luôn đo lường và kiểm thử kỹ trên dữ liệu thực tế trước khi đưa quy trình vào vận hành hàng loạt."),
            ("groq_speed_counter", "kinetic_pop", "07 · HÀNH ĐỘNG NGAY", f"BẮT ĐẦU VỚI {topic.upper()} HÔM NAY", "Người tiên phong luôn nắm giữ lợi thế cạnh tranh lớn nhất", ["Lưu lại video để áp dụng từng bước", "Thử nghiệm ngay trên dự án đầu tiên"], f"Hãy lưu lại video này và bắt tay triển khai {topic} ngay hôm nay để dẫn đầu xu hướng."),
            ("cyber_bento_metrics", "auto", "08 · TỔNG KẾT", "SẴN SÀNG CHO BƯỚC NHẢY VỌT", f"Làm chủ {topic} để nhân rộng kết quả bền vững", ["Hành động nhất quán mỗi ngày"], f"Chúc bạn áp dụng thành công và đạt được những kết quả đột phá với {topic}."),
        ]
    else:
        story_blueprints = [
            ("media_studio_reel", "cinema_focus", "01 · ĐỊNH VỊ THƯƠNG HIỆU", f"{topic.upper()} LÀ AI?", f"Đơn vị sáng tạo nội dung & giải pháp truyền thông đột phá cho doanh nghiệp", ["Tư duy hình ảnh sắc nét chuẩn điện ảnh", "Nội dung chạm đúng insight khách hàng"], f"{topic} là đối tác đồng hành cùng doanh nghiệp kiến tạo hình ảnh thương hiệu ấn tượng và bứt phá trên mọi nền tảng số."),
            ("brand_spotlight_pillars", "apple_editorial", "02 · GIÁ TRỊ KHÁC BIỆT", "TẠI SAO CHỌN CHÚNG TÔI?", f"Sự kết hợp giữa thẩm mỹ sáng tạo và hiệu quả kinh doanh thực tế tại {topic}", ["Ý tưởng độc bản mang đậm dấu ấn thương hiệu", "Chất lượng quay dựng tỉ mỉ từng khung hình", "Đội ngũ thực chiến nắm bắt xu hướng nhanh", "Tối ưu chi phí gắn liền với tăng trưởng"], f"Khác biệt của {topic} nằm ở tư duy chiến lược kết hợp sản xuất chỉn chu, giúp mỗi sản phẩm vừa đẹp mắt vừa ra chuyển đổi."),
            ("social_viral_campaign", "bounce_social", "03 · SỨC MẠNH LAN TỎA", "CHINH PHỤC HÀNG TRIỆU LƯỢT XEM", f"Giải pháp phủ sóng đa kênh giúp thương hiệu bùng nổ độ nhận diện", ["Tối ưu 3 giây đầu giữ chân người xem", "Phủ sóng đồng bộ TikTok, Reels & YouTube", "Xây dựng cộng đồng khách hàng trung thành"], f"Từ những thước phim ngắn thu hút ngay từ ba giây đầu, chiến dịch của bạn sẽ lan tỏa tự nhiên trên TikTok, Reels và YouTube."),
            ("cinema_storyboard_steps", "elegant_wipe", "04 · QUY TRÌNH HỢP TÁC", "4 BƯỚC SẢN XUẤT CHUYÊN NGHIỆP", f"Quy trình khép kín minh bạch giúp khách hàng an tâm từ ý tưởng đến phát sóng", ["Bước 1: Lắng nghe mục tiêu & hoạch định concept", "Bước 2: Viết kịch bản & dựng storyboard chi tiết", "Bước 3: Quay dựng, Motion Graphic & âm thanh", "Bước 4: Bàn giao chuẩn chỉnh & tối ưu lan tỏa"], f"Với quy trình bốn bước khép kín, từ hoạch định concept, viết kịch bản đến hậu kỳ chuyên sâu, mọi tiến độ luôn minh bạch và đúng hẹn."),
            ("cyber_bento_metrics", "apple_editorial", "05 · HIỆU QUẢ THỰC TẾ", "CON SỐ BIẾT NÓI", f"Cam kết mang lại giá trị đo lường được cho từng dự án của {topic}", ["300% tăng trưởng nhận diện thương hiệu", "95% khách hàng hài lòng & tiếp tục đồng hành", "4K chuẩn chất lượng phát sóng đa nền tảng"], f"Mỗi chiến dịch đều hướng tới kết quả đo lường rõ ràng, giúp thương hiệu tăng trưởng nhận diện vượt bậc và bền vững."),
            ("media_studio_reel", "cinema_focus", "06 · DỊCH VỤ NỔI BẬT", "GIẢI PHÁP TRỌN GÓI TỪ A–Z", f"Đáp ứng trọn vẹn mọi nhu cầu sản xuất hình ảnh & truyền thông của {topic}", ["Sản xuất TVC, Video giới thiệu doanh nghiệp", "Xây kênh TikTok, Reels trọn gói hàng tháng"], f"Dù bạn cần phim giới thiệu doanh nghiệp hay xây dựng hệ thống kênh video ngắn hàng tháng, chúng tôi đều có giải pháp trọn gói."),
            ("brand_spotlight_pillars", "elegant_wipe", "07 · ĐỒNG HÀNH BỀN VỮNG", "KIẾN TẠO DẤU ẤN DÀI LÂU", f"Không chỉ làm một video, {topic} xây dựng tài sản nội dung cho thương hiệu", ["Hệ thống nhận diện nhất quán dài hạn", "Cập nhật công nghệ AI & Motion mới nhất"], f"Không chỉ dừng ở một sản phẩm đơn lẻ, chúng tôi giúp doanh nghiệp xây dựng hệ sinh thái nội dung bền vững theo thời gian."),
            ("social_viral_campaign", "kinetic_pop", "08 · KẾT NỐI NGAY", f"BẮT ĐẦU CÙNG {topic.upper()} HÔM NAY", "Liên hệ ngay để nhận tư vấn ý tưởng & kịch bản dành riêng cho thương hiệu bạn", ["Sẵn sàng nâng tầm câu chuyện thương hiệu của bạn"], f"Hãy kết nối cùng {topic} ngay hôm nay để biến câu chuyện thương hiệu của bạn thành những chiến dịch truyền thông bùng nổ."),
        ]
    if num_scenes <= 4:
        picked = [story_blueprints[0], story_blueprints[1], story_blueprints[3], story_blueprints[4]][:num_scenes]
    elif num_scenes == 5:
        picked = story_blueprints[:5]
    else:
        picked = story_blueprints[:num_scenes]

    out_list = []
    for idx, (tpl, anim, bd, ttl, sub, its, nar) in enumerate(picked):
        out_list.append({
            "id": f"t2_{idx+1}_{uuid.uuid4().hex[:4]}",
            "template": tpl,
            "anim_style": anim,
            "badge": f"0{idx+1} · " + bd.split("·", 1)[-1].strip(),
            "title": ttl,
            "subtitle": sub,
            "items": its,
            "narration": nar,
            "duration": round(max(4.5, len(nar.split()) / 2.6 + 1.0), 1),
        })
    return out_list


def _render_test2_scene_stage(
    template_id: str,
    pfx: str,
    raw_items: list[str],
    accent: str,
    compact: bool,
) -> tuple[str, str]:
    """Sinh HTML khung giữa + JS hàm seek(tMs, durMs) với ID theo prefix riêng biệt để chạy cả đơn cảnh lẫn đa cảnh."""
    if template_id == "media_studio_reel":
        items_html = ""
        tags = ["CREATIVE", "CINEMA 4K", "MOTION", "BRANDING"]
        for i, item in enumerate(raw_items):
            delay = 0.45 + i * 0.18
            items_html += f"""
            <div class="ms-card anim-card" style="animation-delay: {delay:.2f}s;">
                <div class="ms-card-head">
                    <span class="ms-num">0{i+1}</span>
                    <span class="ms-tag">{tags[i % len(tags)]}</span>
                </div>
                <div class="ms-card-txt">{_esc(item)}</div>
                <div class="ms-shimmer"></div>
            </div>"""
        eq_bars = "".join(
            f'<div class="ms-eq-bar" id="{pfx}msEq{bi}"></div>'
            for bi in range(14)
        )
        stage = f"""
        <div class="ms-stage">
            <div class="ms-viewfinder anim-card" style="animation-delay: 0.28s;">
                <span class="ms-corner tl"></span><span class="ms-corner tr"></span>
                <span class="ms-corner bl"></span><span class="ms-corner br"></span>
                <div class="ms-vf-top">
                    <span class="ms-rec"><i class="ms-rec-dot" id="{pfx}msDot"></i>REC STUDIO</span>
                    <span class="ms-tc" id="{pfx}msTc">00:00:00 · 4K MASTER</span>
                </div>
                <div class="ms-eq-row">{eq_bars}</div>
            </div>
            <div class="ms-grid">{items_html}</div>
        </div>"""
        js = f"""
        function(t, totalMs) {{
            const p = Math.max(0, Math.min(1, t / Math.max(1, totalMs)));
            const sec = Math.floor(t / 1000);
            const frm = Math.floor((t % 1000) / 40);
            const tc = document.getElementById('{pfx}msTc');
            if (tc) tc.textContent = '00:' + String(sec).padStart(2,'0') + ':' + String(frm).padStart(2,'0') + ' · 4K MASTER';
            const dot = document.getElementById('{pfx}msDot');
            if (dot) dot.style.opacity = (Math.floor(t / 420) % 2 === 0) ? '1' : '0.35';
            for (let i = 0; i < 14; i++) {{
                const b = document.getElementById('{pfx}msEq' + i);
                if (b) {{
                    const hPct = 24 + 72 * Math.abs(Math.sin(p * 18 + i * 0.65));
                    b.style.height = hPct.toFixed(0) + '%';
                }}
            }}
        }}"""
        return stage, js

    if template_id == "brand_spotlight_pillars":
        items_html = ""
        roman = ["I", "II", "III", "IV"]
        for i, item in enumerate(raw_items):
            delay = 0.50 + i * 0.18
            items_html += f"""
            <div class="bs-pillar anim-card" style="animation-delay: {delay:.2f}s;">
                <div class="bs-idx">{roman[i % len(roman)]}</div>
                <div class="bs-txt">{_esc(item)}</div>
            </div>"""
        stage = f"""
        <div class="bs-stage">
            <div class="bs-halo-wrap anim-card" style="animation-delay: 0.25s;">
                <div class="bs-halo-ring" id="{pfx}bsRing"></div>
                <div class="bs-halo-core">✦ BRAND SPOTLIGHT ✦</div>
            </div>
            <div class="bs-grid">{items_html}</div>
        </div>"""
        js = f"""
        function(t, totalMs) {{
            const p = Math.max(0, Math.min(1, t / Math.max(1, totalMs)));
            const r = document.getElementById('{pfx}bsRing');
            if (r) r.style.transform = 'rotate(' + ((p * 180) % 360).toFixed(1) + 'deg)';
        }}"""
        return stage, js

    if template_id == "social_viral_campaign":
        items_html = ""
        channels = ["REELS", "TIKTOK", "YOUTUBE", "BRAND PR"]
        for i, item in enumerate(raw_items):
            delay = 0.55 + i * 0.18
            items_html += f"""
            <div class="sv-card anim-card" style="animation-delay: {delay:.2f}s;">
                <span class="sv-ch">{channels[i % len(channels)]}</span>
                <div class="sv-txt">{_esc(item)}</div>
            </div>"""
        stage = f"""
        <div class="sv-stage">
            <div class="sv-hero anim-card" style="animation-delay: 0.30s;">
                <div class="sv-ripples">
                    <span class="sv-r" id="{pfx}svR0"></span>
                    <span class="sv-r" id="{pfx}svR1"></span>
                    <span class="sv-core">📣</span>
                </div>
                <div class="sv-metrics">
                    <div class="sv-kpi-box">
                        <span class="sv-kpi-lbl">VIRAL REACH</span>
                        <b class="sv-kpi-val" id="{pfx}svReach">+0.0M</b>
                    </div>
                    <div class="sv-kpi-box">
                        <span class="sv-kpi-lbl">ENGAGEMENT</span>
                        <b class="sv-kpi-val" id="{pfx}svRoi">1.0x ROI</b>
                    </div>
                </div>
            </div>
            <div class="sv-grid">{items_html}</div>
        </div>"""
        js = f"""
        function(t, totalMs) {{
            const p = Math.max(0, Math.min(1, t / Math.max(1, totalMs * 0.78)));
            const e = 1 - Math.pow(1 - p, 3);
            const rc = document.getElementById('{pfx}svReach'), ro = document.getElementById('{pfx}svRoi');
            if (rc) rc.textContent = '+' + (12.5 * e).toFixed(1) + 'M';
            if (ro) ro.textContent = (1 + 3.8 * e).toFixed(1) + 'x ROI';
            for (let i = 0; i < 2; i++) {{
                const rr = document.getElementById('{pfx}svR' + i);
                if (rr) {{
                    const phase = ((t / 1200) + i * 0.5) % 1;
                    rr.style.transform = 'scale(' + (0.65 + phase * 0.95).toFixed(2) + ')';
                    rr.style.opacity = String((1 - phase).toFixed(2));
                }}
            }}
        }}"""
        return stage, js

    if template_id == "cinema_storyboard_steps":
        items_html = ""
        for i, item in enumerate(raw_items):
            delay = 0.45 + i * 0.22
            items_html += f"""
            <div class="cs-step anim-card" id="{pfx}csStep{i}" style="animation-delay: {delay:.2f}s;">
                <div class="cs-num" id="{pfx}csNum{i}">0{i+1}</div>
                <div class="cs-txt">{_esc(item)}</div>
            </div>"""
        stage = f"""
        <div class="cs-stage">
            <div class="cs-rail"><div class="cs-rail-fill" id="{pfx}csRail"></div></div>
            <div class="cs-list">{items_html}</div>
        </div>"""
        js = f"""
        function(t, totalMs) {{
            const p = Math.max(0, Math.min(1, t / Math.max(1, totalMs * 0.85)));
            const rail = document.getElementById('{pfx}csRail');
            if (rail) rail.style.height = (p * 100).toFixed(1) + '%';
            for (let i = 0; i < 4; i++) {{
                const st = document.getElementById('{pfx}csStep' + i);
                if (!st) continue;
                const on = p >= i * 0.22;
                st.style.borderColor = on ? '{accent}' : 'rgba(255,255,255,0.1)';
                st.style.background = on ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)';
            }}
        }}"""
        return stage, js

    if template_id == "groq_speed_counter":
        items_html = ""
        for i, item in enumerate(raw_items):
            delay = 0.75 + i * 0.22
            items_html += f"""
            <div class="groq-row anim-card" style="animation-delay: {delay:.2f}s;">
                <div class="groq-bolt">⚡</div>
                <div class="groq-row-txt">{_esc(item)}</div>
                <div class="groq-tag">LPU</div>
            </div>"""

        stage = f"""
        <div class="groq-arena">
            <div class="groq-meter-card anim-card" style="animation-delay: 0.42s;">
                <div class="groq-meter-top">
                    <div>
                        <span class="groq-label">ULTRA-LOW LATENCY BENCHMARK</span>
                        <div class="groq-lat" id="{pfx}gqLat">⚡ TTFT: 0 ms · REAL-TIME</div>
                    </div>
                    <div class="groq-gauge-wrap">
                        <svg viewBox="0 0 120 70" style="width:128px;height:74px;overflow:visible;">
                            <path d="M 12 62 A 48 48 0 0 1 108 62" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="10" stroke-linecap="round"/>
                            <path id="{pfx}gqArc" d="M 12 62 A 48 48 0 0 1 108 62" fill="none" stroke="{accent}" stroke-width="10" stroke-linecap="round" stroke-dasharray="151" stroke-dashoffset="151" style="filter:drop-shadow(0 0 10px {accent});"/>
                        </svg>
                        <span class="groq-tps" id="{pfx}gqTps">0 TPS</span>
                    </div>
                </div>
                <div class="race-group">
                    <div class="race-meta"><span>⚡ Groq LPU Engine</span><b id="{pfx}gqFastTxt">0x</b></div>
                    <div class="race-track"><div class="race-fill race-fast" id="{pfx}gqFastBar"></div></div>
                </div>
                <div class="race-group">
                    <div class="race-meta"><span>🐢 Standard GPU</span><b>1x Baseline</b></div>
                    <div class="race-track"><div class="race-fill race-slow" id="{pfx}gqSlowBar"></div></div>
                </div>
            </div>
            <div class="groq-list">{items_html}</div>
        </div>"""
        js = f"""
        function(t, totalMs) {{
            const p = Math.max(0, Math.min(1, t / Math.max(1, totalMs * 0.72)));
            const e = 1 - Math.pow(1 - p, 3);
            const tps = Math.round(1250 * e);
            const tEl = document.getElementById('{pfx}gqTps');
            if (tEl) tEl.textContent = tps.toLocaleString('en-US') + ' TPS';
            const arc = document.getElementById('{pfx}gqArc');
            if (arc) arc.setAttribute('stroke-dashoffset', String((151 * (1 - 0.94 * e)).toFixed(1)));
            const lat = document.getElementById('{pfx}gqLat');
            if (lat) lat.textContent = '⚡ TTFT: ' + Math.round(72 * e + 8) + ' ms · REAL-TIME';
            const fb = document.getElementById('{pfx}gqFastBar'), sb = document.getElementById('{pfx}gqSlowBar'), ft = document.getElementById('{pfx}gqFastTxt');
            if (fb) fb.style.width = (96 * e).toFixed(1) + '%';
            if (sb) sb.style.width = (16 * e).toFixed(1) + '%';
            if (ft) ft.textContent = (1 + 9 * e).toFixed(1) + 'x Faster';
        }}"""
        return stage, js

    if template_id == "cloudflare_edge_card":
        items_html = ""
        cities = ["SGN · 4ms", "SIN · 9ms", "TYO · 24ms", "SJC · 38ms"]
        for i, item in enumerate(raw_items):
            delay = 0.65 + i * 0.25
            items_html += f"""
            <div class="edge-tile anim-card" style="animation-delay: {delay:.2f}s;">
                <div class="edge-tile-head">
                    <span class="edge-ping"></span>
                    <span class="edge-city">{cities[i % len(cities)]}</span>
                </div>
                <div class="edge-tile-body">{_esc(item)}</div>
            </div>"""

        stage = f"""
        <div class="edge-stage">
            <div class="radar-box anim-card" style="animation-delay: 0.35s;">
                <div class="radar-ring r1"></div>
                <div class="radar-ring r2"></div>
                <div class="radar-ring r3"></div>
                <div class="radar-beam" id="{pfx}cfBeam"></div>
                <div class="radar-core" id="{pfx}cfCore">0+ EDGE</div>
                <span class="radar-blip b1" id="{pfx}cfBlip0"></span>
                <span class="radar-blip b2" id="{pfx}cfBlip1"></span>
                <span class="radar-blip b3" id="{pfx}cfBlip2"></span>
                <span class="radar-blip b4" id="{pfx}cfBlip3"></span>
            </div>
            <div class="edge-grid">{items_html}</div>
        </div>"""
        js = f"""
        function(t, totalMs) {{
            const p = Math.max(0, Math.min(1, t / Math.max(1, totalMs)));
            const deg = (p * 720) % 360;
            const beam = document.getElementById('{pfx}cfBeam');
            if (beam) beam.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
            const core = document.getElementById('{pfx}cfCore');
            if (core) core.textContent = Math.round(310 * Math.min(1, p * 1.35)) + '+ EDGE';
            for (let i = 0; i < 4; i++) {{
                const b = document.getElementById('{pfx}cfBlip' + i);
                if (b) {{
                    const pulse = 0.8 + 0.5 * Math.sin(p * 12 + i * 1.4);
                    b.style.transform = 'scale(' + pulse.toFixed(2) + ')';
                    b.style.opacity = p > i * 0.08 ? '1' : '0.2';
                }}
            }}
        }}"""
        return stage, js

    if template_id == "viral_code_terminal":
        items_html = ""
        for i, item in enumerate(raw_items):
            items_html += f"""
            <div class="term-log" id="{pfx}tmLog{i}">
                <span class="term-ok">[OK]</span>
                <span class="term-fn">module_{i+1}.sync()</span>
                <span class="term-arrow">→</span>
                <span class="term-msg">{_esc(item)}</span>
            </div>"""

        cmd_str = "npx hinton-mcp --connect --mode=agentic"
        stage = f"""
        <div class="term-window anim-card" style="animation-delay: 0.35s;">
            <div class="term-bar">
                <div class="term-dots"><i class="d-r"></i><i class="d-y"></i><i class="d-g"></i></div>
                <div class="term-tab">hinton-mcp-agent.ts — bash</div>
                <div class="term-status" id="{pfx}tmStat">● SYNCING</div>
            </div>
            <div class="term-body">
                <div class="term-cmd-line">
                    <span class="term-prompt">$</span>
                    <span class="term-typed-dyn" id="{pfx}tmTyped"></span>
                    <span class="term-cursor" id="{pfx}tmCur"></span>
                </div>
                <div class="term-divider"></div>
                <div class="term-logs">{items_html}</div>
                <div class="term-prog-row">
                    <span>MCP PIPELINE</span>
                    <div class="term-prog-track"><div class="term-prog-fill" id="{pfx}tmProg"></div></div>
                    <span id="{pfx}tmPct">0%</span>
                </div>
            </div>
        </div>"""
        js = f"""
        function(t, totalMs) {{
            const CMD = {json.dumps(cmd_str)};
            const p = Math.max(0, Math.min(1, t / Math.max(1, totalMs)));
            const n = Math.round(CMD.length * Math.min(1, p / 0.32));
            const ty = document.getElementById('{pfx}tmTyped');
            if (ty) ty.textContent = CMD.slice(0, n);
            const cur = document.getElementById('{pfx}tmCur');
            if (cur) cur.style.opacity = (Math.floor(t / 280) % 2 === 0) ? '1' : '0.15';
            for (let i = 0; i < 4; i++) {{
                const lg = document.getElementById('{pfx}tmLog' + i);
                if (!lg) continue;
                const lp = Math.max(0, Math.min(1, (p - (0.34 + i * 0.13)) / 0.12));
                lg.style.opacity = String(lp.toFixed(2));
                lg.style.transform = 'translateX(' + ((1 - lp) * -24).toFixed(1) + 'px)';
            }}
            const pct = Math.round(100 * Math.min(1, p / 0.9));
            const pr = document.getElementById('{pfx}tmProg'), pc = document.getElementById('{pfx}tmPct'), st = document.getElementById('{pfx}tmStat');
            if (pr) pr.style.width = pct + '%';
            if (pc) pc.textContent = pct + '%';
            if (st) st.textContent = pct >= 98 ? '● CONNECTED' : '● SYNCING ' + pct + '%';
        }}"""
        return stage, js

    if template_id == "cyber_bento_metrics":
        items_html = ""
        for i, item in enumerate(raw_items):
            delay = 0.7 + i * 0.24
            m = re.search(r"(\d+[.,]?\d*\s*[%xX+kK]?)", item)
            kpi = m.group(1).strip() if m else f"0{i+1}"
            items_html += f"""
            <div class="cb-tile anim-card" style="animation-delay: {delay:.2f}s;">
                <div class="cb-kpi">{_esc(kpi)}</div>
                <div class="cb-desc">{_esc(item)}</div>
            </div>"""

        grad_id = f"{pfx}cbGrad"
        stage = f"""
        <div class="cb-wrapper">
            <div class="cb-hero-chart anim-card" style="animation-delay: 0.4s;">
                <div class="cb-chart-head">
                    <span>GROWTH TELEMETRY · 2026</span>
                    <span class="cb-chart-pill" id="{pfx}cbPill">↗ +0% EFFICIENCY</span>
                </div>
                <div style="display:flex;align-items:center;gap:20px;">
                    <svg viewBox="0 0 520 130" class="cb-svg" style="flex:1;" preserveAspectRatio="none">
                        <defs>
                            <linearGradient id="{grad_id}" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="{accent}" stop-opacity="0.45"/>
                                <stop offset="100%" stop-color="{accent}" stop-opacity="0.0"/>
                            </linearGradient>
                        </defs>
                        <path id="{pfx}cbArea" d="M 10 115 Q 95 105 160 78 T 310 48 T 510 12 L 510 130 L 10 130 Z" fill="url(#{grad_id})" opacity="0"/>
                        <path id="{pfx}cbLine" d="M 10 115 Q 95 105 160 78 T 310 48 T 510 12" fill="none" stroke="{accent}" stroke-width="5" stroke-linecap="round" stroke-dasharray="620" stroke-dashoffset="620"/>
                        <circle id="{pfx}cbDot" cx="510" cy="12" r="8" fill="#FFFFFF" stroke="{accent}" stroke-width="4" opacity="0"/>
                    </svg>
                    <div style="display:flex;flex-direction:column;align-items:center;gap:4px;flex-shrink:0;">
                        <svg viewBox="0 0 84 84" style="width:76px;height:76px;transform:rotate(-90deg);">
                            <circle cx="42" cy="42" r="34" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="9"/>
                            <circle id="{pfx}cbRing" cx="42" cy="42" r="34" fill="none" stroke="{accent}" stroke-width="9" stroke-linecap="round" stroke-dasharray="213.6" stroke-dashoffset="213.6"/>
                        </svg>
                        <span id="{pfx}cbRingTxt" style="font-family:'Phudu',sans-serif;font-size:18px;font-weight:900;color:{accent};">0%</span>
                    </div>
                </div>
            </div>
            <div class="cb-grid">{items_html}</div>
        </div>"""
        js = f"""
        function(t, totalMs) {{
            const p = Math.max(0, Math.min(1, t / Math.max(1, totalMs * 0.72)));
            const e = 1 - Math.pow(1 - p, 3);
            const pill = document.getElementById('{pfx}cbPill');
            if (pill) pill.textContent = '↗ +' + Math.round(350 * e) + '% EFFICIENCY';
            const ln = document.getElementById('{pfx}cbLine'), area = document.getElementById('{pfx}cbArea'), dot = document.getElementById('{pfx}cbDot');
            if (ln) ln.setAttribute('stroke-dashoffset', String((620 * (1 - e)).toFixed(1)));
            if (area) area.setAttribute('opacity', String(Math.max(0, (e - 0.35) / 0.65).toFixed(2)));
            if (dot) dot.setAttribute('opacity', e > 0.88 ? '1' : '0');
            const ring = document.getElementById('{pfx}cbRing'), rt = document.getElementById('{pfx}cbRingTxt');
            if (ring) ring.setAttribute('stroke-dashoffset', String((213.6 * (1 - 0.92 * e)).toFixed(1)));
            if (rt) rt.textContent = Math.round(92 * e) + '%';
        }}"""
        return stage, js

    # Default: agent_harness_flow
    items_html = ""
    roles = ["PLANNER", "EVALUATOR", "MCP TOOL", "EXECUTOR"]
    for i, item in enumerate(raw_items):
        delay = 0.75 + i * 0.25
        items_html += f"""
        <div class="swarm-node anim-card" id="{pfx}swNode{i}" style="animation-delay: {delay:.2f}s;">
            <div class="swarm-node-top">
                <span class="swarm-role">{roles[i % len(roles)]}</span>
                <span class="swarm-led" id="{pfx}swLed{i}">● READY</span>
            </div>
            <div class="swarm-node-txt">{_esc(item)}</div>
        </div>"""

    stage = f"""
    <div class="swarm-diagram">
        <div class="swarm-hub anim-card" style="animation-delay: 0.4s;">
            <div class="hub-pulse"></div>
            <div class="hub-core">⚡ ORCHESTRATOR CORE</div>
        </div>
        <svg viewBox="0 0 800 90" class="swarm-wires" preserveAspectRatio="none">
            <path d="M 400 0 C 400 45, 190 45, 190 90" fill="none" stroke="{accent}" stroke-width="3" class="wire-path"/>
            <path d="M 400 0 C 400 45, 610 45, 610 90" fill="none" stroke="{accent}" stroke-width="3" class="wire-path"/>
            <circle id="{pfx}swPktL" cx="400" cy="0" r="7" fill="#FFF" stroke="{accent}" stroke-width="3"/>
            <circle id="{pfx}swPktR" cx="400" cy="0" r="7" fill="#FFF" stroke="{accent}" stroke-width="3"/>
        </svg>
        <div class="swarm-grid">{items_html}</div>
    </div>"""
    js = f"""
    function(t, totalMs) {{
        const p = Math.max(0, Math.min(1, t / Math.max(1, totalMs)));
        const u = (p * 3) % 1;
        const mu = 1 - u;
        const xl = mu*mu*mu*400 + 3*mu*mu*u*400 + 3*mu*u*u*190 + u*u*u*190;
        const yl = mu*mu*mu*0   + 3*mu*mu*u*45  + 3*mu*u*u*45  + u*u*u*90;
        const xr = mu*mu*mu*400 + 3*mu*mu*u*400 + 3*mu*u*u*610 + u*u*u*610;
        const pl = document.getElementById('{pfx}swPktL'), pr = document.getElementById('{pfx}swPktR');
        if (pl) {{ pl.setAttribute('cx', xl.toFixed(1)); pl.setAttribute('cy', yl.toFixed(1)); }}
        if (pr) {{ pr.setAttribute('cx', xr.toFixed(1)); pr.setAttribute('cy', yl.toFixed(1)); }}
        for (let i = 0; i < 4; i++) {{
            const led = document.getElementById('{pfx}swLed' + i);
            if (!led) continue;
            const thresh = i * 0.16;
            if (p >= thresh + 0.25) {{ led.textContent = '✓ DONE'; led.style.color = '#34D399'; }}
            else if (p >= thresh) {{ led.textContent = '● RUNNING'; led.style.color = '#FBBF24'; }}
            else {{ led.textContent = '○ QUEUED'; led.style.color = '#94A3B8'; }}
        }}
    }}"""
    return stage, js


def _shared_test2_css(accent: str, bg: str, compact: bool, pal: dict[str, Any] | None = None) -> str:
    p = pal or _resolve_test2_palette(accent, "", bg)
    ac1 = p["accent"]
    ac2 = p["accent2"]
    orb1 = p["orb1"]
    orb2 = p["orb2"]
    orb3 = p["orb3"]
    bg_deep = p["bg_deep"]
    is_light = bool(p.get("is_light"))
    txt_hi = "#0F172A" if is_light else "#FFFFFF"
    txt_mid = "#334155" if is_light else "#E2E8F0"
    txt_sub = "#475569" if is_light else "#94A3B8"
    grid_line = "rgba(15,23,42,0.045)" if is_light else "rgba(255,255,255,0.035)"
    card_bg = "rgba(255,255,255,0.82)" if is_light else "rgba(255,255,255,0.045)"
    card_bd = "rgba(15,23,42,0.10)" if is_light else "rgba(255,255,255,0.12)"
    title_grad = f"linear-gradient(135deg, #0F172A 0%, {ac1} 58%, {ac2} 100%)" if is_light else f"linear-gradient(135deg, #FFFFFF 0%, {ac2} 48%, {ac1} 100%)"
    orb_op = "0.28" if is_light else "0.38"
    light_overrides = f"""
    .test2-badge {{ background: rgba(255,255,255,0.85) !important; box-shadow: 0 8px 24px rgba(15,23,42,0.08) !important; }}
    .ms-card, .bs-pillar, .sv-card, .cs-step, .cb-tile, .cb-hero-chart, .swarm-node, .edge-tile, .groq-row, .groq-meter-card, .ms-viewfinder, .sv-hero {{
        background: {card_bg} !important; border-color: {card_bd} !important;
        box-shadow: 0 12px 32px rgba(15,23,42,0.07) !important;
    }}
    .ms-card-txt, .bs-txt, .sv-txt, .cs-txt, .cb-desc, .swarm-node-txt, .edge-tile-body, .groq-row-txt, .ms-vf-top, .race-meta {{ color: {txt_hi} !important; }}
    .ms-eq-row, .sv-kpi-box {{ background: rgba(15,23,42,0.06) !important; }}
    .bs-halo-wrap, .swarm-hub {{ background: rgba(255,255,255,0.9) !important; }}
    .bs-halo-core, .hub-core {{ color: {txt_hi} !important; }}
    .term-window {{ background: #0F172A !important; }}
    .term-msg {{ color: #E2E8F0 !important; }}
    .anim-kinetic_pop .test2-title {{ -webkit-text-fill-color: {txt_hi} !important; }}
    """ if is_light else ""

    return f"""
    @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800;900&family=Phudu:wght@700;900&family=JetBrains+Mono:wght@500;700&display=swap');
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body, html {{
        width: 100%; height: 100%; background: {bg_deep}; color: {txt_hi};
        font-family: 'Plus Jakarta Sans', sans-serif; overflow: hidden;
        display: flex; justify-content: center; align-items: center;
    }}
    .test2-bg-grid {{
        position: absolute; inset: 0; background-size: 48px 48px;
        background-image: linear-gradient(to right, {grid_line} 1px, transparent 1px),
                          linear-gradient(to bottom, {grid_line} 1px, transparent 1px);
        pointer-events: none; z-index: 1;
    }}
    .scan-beam {{
        position: absolute; top: 0; left: 0; right: 0; height: 2px;
        background: linear-gradient(90deg, transparent, {ac1}, {ac2}, transparent);
        box-shadow: 0 0 20px {ac1}; animation: scanAnim 4s linear infinite; z-index: 2;
    }}
    .test2-orb {{ position: absolute; border-radius: 50%; filter: blur(95px); opacity: {orb_op}; pointer-events: none; z-index: 2; }}
    .test2-orb-1 {{ width: 520px; height: 520px; background: {orb1}; top: -140px; right: -120px; animation: floatAnim 7s ease-in-out infinite alternate; }}
    .test2-orb-2 {{ width: 440px; height: 440px; background: {orb2}; bottom: -120px; left: -120px; animation: floatAnim 9s ease-in-out infinite alternate-reverse; }}
    .test2-orb-3 {{ width: 340px; height: 340px; background: {orb3}; top: 38%; left: 32%; opacity: 0.18; animation: floatAnim 11s ease-in-out infinite alternate; }}
    .test2-badge {{
        align-self: flex-start; display: inline-flex; align-items: center; gap: 12px;
        padding: 9px 22px; border-radius: 999px; background: rgba(255,255,255,0.08);
        border: 1.5px solid {ac1}99; color: {ac1}; font-size: 18px; font-weight: 800;
        letter-spacing: 0.14em; text-transform: uppercase; box-shadow: 0 0 28px {ac1}33;
        animation: badgeDrop 0.7s cubic-bezier(0.16,1,0.3,1) both;
    }}
    .test2-badge-dot {{ width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg, {ac1}, {ac2}); box-shadow: 0 0 12px {ac1}; }}
    .test2-title {{
        font-family: 'Phudu', sans-serif; font-size: {('50px' if compact else '62px')}; font-weight: 900; line-height: 1.08;
        letter-spacing: -0.02em; background: {title_grad};
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        animation: titleReveal 0.8s cubic-bezier(0.16,1,0.3,1) 0.15s both;
    }}
    .test2-subtitle {{
        font-size: {('21px' if compact else '24px')}; font-weight: 500; line-height: 1.38; color: {txt_sub};
        max-width: 95%; animation: titleReveal 0.8s cubic-bezier(0.16,1,0.3,1) 0.3s both;
    }}

    /* Style 1: Swarm */
    .swarm-diagram {{ display: flex; flex-direction: column; align-items: center; width: 100%; margin-top: 6px; }}
    .swarm-hub {{ position: relative; padding: 16px 32px; border-radius: 16px; background: rgba(15,23,42,0.9); border: 2px solid {accent}; box-shadow: 0 0 36px {accent}44; z-index: 5; animation: hubPop 0.7s cubic-bezier(0.22,1.35,0.36,1) 0.4s both; }}
    .hub-core {{ font-family: 'Phudu', sans-serif; font-size: 24px; font-weight: 900; color: #FFF; letter-spacing: 0.06em; }}
    .hub-pulse {{ position: absolute; inset: -10px; border-radius: 22px; border: 2px solid {accent}; animation: pulseRing 2.2s ease-out infinite; }}
    .swarm-wires {{ width: 100%; height: {('46px' if compact else '74px')}; overflow: visible; }}
    .wire-path {{ stroke-dasharray: 12 10; animation: dashFlow 1.1s linear infinite; }}
    .swarm-grid {{ display: grid; grid-template-columns: repeat(2,1fr); gap: 15px; width: 100%; }}
    .swarm-node {{ background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.12); border-top: 3px solid {accent}; border-radius: 16px; padding: 16px 18px; backdrop-filter: blur(16px); animation: nodeSnap 0.7s cubic-bezier(0.16,1,0.3,1) both; }}
    .swarm-node-top {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }}
    .swarm-role {{ font-size: 12px; font-weight: 800; letter-spacing: 0.1em; color: {accent}; background: {accent}22; padding: 3px 8px; border-radius: 6px; }}
    .swarm-led {{ font-size: 11px; font-weight: 800; color: #34D399; }}
    .swarm-node-txt {{ font-size: {('19px' if compact else '21px')}; font-weight: 700; line-height: 1.32; color: #F1F5F9; }}

    /* Style 2: Groq */
    .groq-arena {{ display: flex; flex-direction: column; gap: 15px; width: 100%; }}
    .groq-meter-card {{ background: rgba(255,255,255,0.05); border: 1.5px solid {accent}55; border-radius: 20px; padding: 18px 24px; animation: whipInRight 0.7s cubic-bezier(0.16,1,0.3,1) 0.42s both; }}
    .groq-meter-top {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; gap: 14px; }}
    .groq-label {{ font-size: 13px; font-weight: 800; letter-spacing: 0.1em; color: #CBD5E1; display: block; }}
    .groq-lat {{ font-size: 13px; font-weight: 800; color: #34D399; margin-top: 5px; }}
    .groq-gauge-wrap {{ display: flex; flex-direction: column; align-items: center; }}
    .groq-tps {{ font-family: 'Phudu', sans-serif; font-size: 28px; font-weight: 900; color: {accent}; margin-top: -14px; }}
    .race-group {{ margin-bottom: 10px; }}
    .race-meta {{ display: flex; justify-content: space-between; font-size: 15px; font-weight: 700; margin-bottom: 5px; color: #E2E8F0; }}
    .race-track {{ width: 100%; height: 13px; border-radius: 99px; background: rgba(255,255,255,0.08); overflow: hidden; }}
    .race-fill {{ height: 100%; border-radius: 99px; width: 0%; }}
    .race-fast {{ background: linear-gradient(90deg, {accent}, #FFFFFF); box-shadow: 0 0 18px {accent}; }}
    .race-slow {{ background: #475569; }}
    .groq-list {{ display: flex; flex-direction: column; gap: 10px; }}
    .groq-row {{ display: flex; align-items: center; gap: 14px; padding: 14px 20px; border-radius: 15px; background: rgba(255,255,255,0.04); border-left: 5px solid {accent}; animation: whipInRight 0.65s cubic-bezier(0.16,1,0.3,1) both; }}
    .groq-bolt {{ font-size: 22px; }}
    .groq-row-txt {{ flex: 1; font-size: {('19px' if compact else '21px')}; font-weight: 700; color: #F8FAFC; }}
    .groq-tag {{ font-size: 12px; font-weight: 800; color: {accent}; background: {accent}22; padding: 4px 9px; border-radius: 6px; }}

    /* Style 3: Cloudflare Edge */
    .edge-stage {{ display: flex; flex-direction: column; align-items: center; gap: 18px; width: 100%; }}
    .radar-box {{ width: {('170px' if compact else '220px')}; height: {('170px' if compact else '220px')}; position: relative; display: flex; align-items: center; justify-content: center; animation: hubPop 0.7s ease 0.35s both; }}
    .radar-ring {{ position: absolute; border-radius: 50%; border: 1.5px dashed {accent}55; }}
    .r1 {{ inset: 0; }} .r2 {{ inset: 22%; }} .r3 {{ inset: 44%; border-style: solid; }}
    .radar-beam {{ position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 0deg, {accent}55 0deg, transparent 70deg); }}
    .radar-core {{ position: relative; z-index: 4; padding: 7px 14px; border-radius: 999px; background: #0C0A09; border: 2px solid {accent}; color: {accent}; font-weight: 900; font-size: 15px; }}
    .radar-blip {{ position: absolute; width: 11px; height: 11px; border-radius: 50%; background: {accent}; box-shadow: 0 0 14px {accent}; }}
    .b1 {{ top: 18%; left: 26%; }} .b2 {{ top: 30%; right: 16%; }} .b3 {{ bottom: 20%; left: 32%; }} .b4 {{ bottom: 24%; right: 24%; }}
    .edge-grid {{ display: grid; grid-template-columns: repeat(2,1fr); gap: 14px; width: 100%; }}
    .edge-tile {{ background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 16px; animation: flipInY 0.8s cubic-bezier(0.16,1,0.3,1) both; }}
    .edge-tile-head {{ display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }}
    .edge-ping {{ width: 8px; height: 8px; border-radius: 50%; background: {accent}; box-shadow: 0 0 10px {accent}; }}
    .edge-city {{ font-family: 'JetBrains Mono', monospace; font-size: 13px; font-weight: 700; color: {accent}; }}
    .edge-tile-body {{ font-size: {('18px' if compact else '20px')}; font-weight: 700; color: #F1F5F9; line-height: 1.32; }}

    /* Style 4: Terminal */
    .term-window {{ width: 100%; border-radius: 18px; overflow: hidden; background: #0A1014; border: 1.5px solid {accent}66; box-shadow: 0 28px 60px rgba(0,0,0,0.65); animation: hubPop 0.7s cubic-bezier(0.16,1,0.3,1) 0.35s both; }}
    .term-bar {{ display: flex; align-items: center; justify-content: space-between; padding: 12px 18px; background: rgba(255,255,255,0.05); border-bottom: 1px solid rgba(255,255,255,0.08); }}
    .term-dots {{ display: flex; gap: 8px; }}
    .term-dots i {{ width: 11px; height: 11px; border-radius: 50%; display: block; }}
    .d-r {{ background: #EF4444; }} .d-y {{ background: #F59E0B; }} .d-g {{ background: #10B981; }}
    .term-tab {{ font-family: 'JetBrains Mono', monospace; font-size: 14px; color: #94A3B8; }}
    .term-status {{ font-family: 'JetBrains Mono', monospace; font-size: 12px; color: {accent}; font-weight: 700; }}
    .term-body {{ padding: 22px; font-family: 'JetBrains Mono', monospace; display: flex; flex-direction: column; gap: 14px; }}
    .term-cmd-line {{ display: flex; align-items: center; gap: 10px; font-size: {('18px' if compact else '21px')}; }}
    .term-prompt {{ color: {accent}; font-weight: 700; }}
    .term-typed-dyn {{ color: #FFF; white-space: pre; }}
    .term-cursor {{ width: 10px; height: 22px; background: {accent}; }}
    .term-divider {{ height: 1px; background: rgba(255,255,255,0.08); }}
    .term-logs {{ display: flex; flex-direction: column; gap: 10px; }}
    .term-log {{ display: flex; align-items: flex-start; gap: 10px; font-size: {('17px' if compact else '19px')}; line-height: 1.38; padding: 10px 12px; border-radius: 10px; background: rgba(255,255,255,0.03); opacity: 0; }}
    .term-ok {{ color: {accent}; font-weight: 700; flex-shrink: 0; }}
    .term-fn {{ color: #60A5FA; flex-shrink: 0; }}
    .term-arrow {{ color: #64748B; flex-shrink: 0; }}
    .term-msg {{ color: #E2E8F0; font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 600; }}
    .term-prog-row {{ display: flex; align-items: center; gap: 12px; font-size: 12px; font-weight: 700; color: #94A3B8; margin-top: 2px; }}
    .term-prog-track {{ flex: 1; height: 8px; border-radius: 99px; background: rgba(255,255,255,0.08); overflow: hidden; }}
    .term-prog-fill {{ height: 100%; width: 0%; background: {accent}; box-shadow: 0 0 12px {accent}; }}

    /* Style 5: Bento */
    .cb-wrapper {{ display: flex; flex-direction: column; gap: 15px; width: 100%; }}
    .cb-hero-chart {{ background: rgba(255,255,255,0.045); border: 1.5px solid {accent}55; border-radius: 18px; padding: 18px 22px; animation: bento3DPop 0.8s cubic-bezier(0.16,1,0.3,1) 0.4s both; }}
    .cb-chart-head {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 13px; font-weight: 800; color: #94A3B8; letter-spacing: 0.08em; }}
    .cb-chart-pill {{ background: {accent}26; color: {accent}; padding: 5px 12px; border-radius: 999px; font-size: 14px; }}
    .cb-svg {{ height: {('88px' if compact else '116px')}; overflow: visible; }}
    .cb-grid {{ display: grid; grid-template-columns: repeat(2,1fr); gap: 14px; }}
    .cb-tile {{ background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); border-top: 3px solid {accent}; border-radius: 16px; padding: 16px; animation: bento3DPop 0.75s cubic-bezier(0.16,1,0.3,1) both; }}
    .cb-kpi {{ font-family: 'Phudu', sans-serif; font-size: 30px; font-weight: 900; color: {accent}; margin-bottom: 4px; }}
    .cb-desc {{ font-size: {('18px' if compact else '20px')}; font-weight: 600; color: #F1F5F9; line-height: 1.32; }}

    /* Style 6: Media Studio Reel */
    .ms-stage {{ display: flex; flex-direction: column; gap: 16px; width: 100%; }}
    .ms-viewfinder {{ position: relative; padding: 18px 22px; border-radius: 18px; background: rgba(255,255,255,0.04); border: 1px solid {accent}44; display: flex; flex-direction: column; gap: 14px; }}
    .ms-corner {{ position: absolute; width: 16px; height: 16px; border: 2.5px solid {accent}; }}
    .ms-corner.tl {{ top: 8px; left: 8px; border-right: none; border-bottom: none; border-radius: 4px 0 0 0; }}
    .ms-corner.tr {{ top: 8px; right: 8px; border-left: none; border-bottom: none; border-radius: 0 4px 0 0; }}
    .ms-corner.bl {{ bottom: 8px; left: 8px; border-right: none; border-top: none; border-radius: 0 0 0 4px; }}
    .ms-corner.br {{ bottom: 8px; right: 8px; border-left: none; border-top: none; border-radius: 0 0 4px 0; }}
    .ms-vf-top {{ display: flex; justify-content: space-between; align-items: center; font-family: 'JetBrains Mono', monospace; font-size: 13px; font-weight: 700; color: #E2E8F0; }}
    .ms-rec {{ display: inline-flex; align-items: center; gap: 8px; color: #F87171; font-weight: 800; }}
    .ms-rec-dot {{ width: 10px; height: 10px; border-radius: 50%; background: #EF4444; box-shadow: 0 0 12px #EF4444; display: inline-block; }}
    .ms-tc {{ color: {accent}; }}
    .ms-eq-row {{ display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; height: {('46px' if compact else '62px')}; padding: 4px 6px; background: rgba(0,0,0,0.28); border-radius: 10px; }}
    .ms-eq-bar {{ flex: 1; border-radius: 99px; background: linear-gradient(180deg, #FFFFFF, {accent}); min-height: 16%; }}
    .ms-grid {{ display: grid; grid-template-columns: repeat(2,1fr); gap: 14px; }}
    .ms-card {{ position: relative; overflow: hidden; background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.12); border-left: 4px solid {accent}; border-radius: 16px; padding: 16px 18px; }}
    .ms-card-head {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }}
    .ms-num {{ font-family: 'Phudu', sans-serif; font-size: 22px; font-weight: 900; color: {accent}; }}
    .ms-tag {{ font-size: 11px; font-weight: 800; letter-spacing: 0.08em; color: {accent}; background: {accent}22; padding: 3px 8px; border-radius: 999px; }}
    .ms-card-txt {{ font-size: {('18px' if compact else '20px')}; font-weight: 700; color: #F8FAFC; line-height: 1.32; }}
    .ms-shimmer {{ position: absolute; inset: 0; background: linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.09) 50%, transparent 65%); transform: translateX(-120%); animation: shimmerSweep 3.2s ease-in-out infinite; pointer-events: none; }}

    /* Style 7: Brand Spotlight Pillars */
    .bs-stage {{ display: flex; flex-direction: column; align-items: center; gap: 18px; width: 100%; }}
    .bs-halo-wrap {{ position: relative; padding: 16px 34px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; background: rgba(255,255,255,0.05); border: 1.5px solid {accent}88; box-shadow: 0 0 42px {accent}33; }}
    .bs-halo-ring {{ position: absolute; inset: -8px; border-radius: 999px; border: 1.5px dashed {accent}66; pointer-events: none; }}
    .bs-halo-core {{ font-family: 'Phudu', sans-serif; font-size: 20px; font-weight: 900; letter-spacing: 0.14em; color: #FFFFFF; }}
    .bs-grid {{ display: grid; grid-template-columns: repeat(2,1fr); gap: 15px; width: 100%; }}
    .bs-pillar {{ background: linear-gradient(160deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.025) 100%); border: 1px solid rgba(255,255,255,0.12); border-top: 3px solid {accent}; border-radius: 18px; padding: 18px; backdrop-filter: blur(14px); }}
    .bs-idx {{ font-family: 'Phudu', sans-serif; font-size: 24px; font-weight: 900; color: {accent}; margin-bottom: 6px; }}
    .bs-txt {{ font-size: {('18px' if compact else '20px')}; font-weight: 700; color: #F1F5F9; line-height: 1.34; }}

    /* Style 8: Social Viral Campaign */
    .sv-stage {{ display: flex; flex-direction: column; gap: 16px; width: 100%; }}
    .sv-hero {{ display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 18px 22px; border-radius: 18px; background: rgba(255,255,255,0.05); border: 1.5px solid {accent}66; }}
    .sv-ripples {{ position: relative; width: 84px; height: 84px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }}
    .sv-r {{ position: absolute; inset: 0; border-radius: 50%; border: 2px solid {accent}; }}
    .sv-core {{ position: relative; z-index: 3; width: 48px; height: 48px; border-radius: 50%; background: {accent}; color: #050811; display: flex; align-items: center; justify-content: center; font-size: 24px; box-shadow: 0 0 24px {accent}; }}
    .sv-metrics {{ flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }}
    .sv-kpi-box {{ background: rgba(0,0,0,0.28); border-radius: 12px; padding: 10px 14px; border: 1px solid rgba(255,255,255,0.08); }}
    .sv-kpi-lbl {{ display: block; font-size: 11px; font-weight: 800; color: #94A3B8; letter-spacing: 0.08em; }}
    .sv-kpi-val {{ font-family: 'Phudu', sans-serif; font-size: 28px; font-weight: 900; color: {accent}; }}
    .sv-grid {{ display: grid; grid-template-columns: repeat(2,1fr); gap: 14px; }}
    .sv-card {{ background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 16px; }}
    .sv-ch {{ display: inline-block; font-size: 11px; font-weight: 900; color: {accent}; background: {accent}22; padding: 3px 9px; border-radius: 6px; margin-bottom: 8px; letter-spacing: 0.08em; }}
    .sv-txt {{ font-size: {('18px' if compact else '20px')}; font-weight: 700; color: #F8FAFC; line-height: 1.32; }}

    /* Style 9: Cinema Storyboard Steps */
    .cs-stage {{ position: relative; display: flex; gap: 18px; width: 100%; padding-left: 8px; }}
    .cs-rail {{ position: relative; width: 6px; border-radius: 99px; background: rgba(255,255,255,0.1); overflow: hidden; flex-shrink: 0; margin: 14px 0; }}
    .cs-rail-fill {{ width: 100%; height: 0%; border-radius: 99px; background: linear-gradient(180deg, {accent}, #FFFFFF); box-shadow: 0 0 14px {accent}; }}
    .cs-list {{ flex: 1; display: flex; flex-direction: column; gap: 12px; }}
    .cs-step {{ display: flex; align-items: center; gap: 14px; padding: 14px 18px; border-radius: 15px; background: rgba(255,255,255,0.04); border: 1.5px solid rgba(255,255,255,0.1); transition: border-color 0.25s, background 0.25s; }}
    .cs-num {{ width: 38px; height: 38px; border-radius: 50%; background: {accent}24; border: 1.5px solid {accent}; color: {accent}; font-family: 'Phudu', sans-serif; font-size: 18px; font-weight: 900; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }}
    .cs-txt {{ font-size: {('18px' if compact else '20px')}; font-weight: 700; color: #F8FAFC; line-height: 1.32; }}

    /* Keyframes & Motion Style Overrides */
    @keyframes scanAnim {{ 0% {{ top: 0%; opacity: 0; }} 20% {{ opacity: 1; }} 80% {{ opacity: 1; }} 100% {{ top: 100%; opacity: 0; }} }}
    @keyframes floatAnim {{ 0% {{ transform: translate(0, 0) scale(1); }} 100% {{ transform: translate(35px, 45px) scale(1.18); }} }}
    @keyframes badgeDrop {{ from {{ opacity: 0; transform: translateY(-24px); }} to {{ opacity: 1; transform: translateY(0); }} }}
    @keyframes titleReveal {{ from {{ opacity: 0; transform: translateY(24px); }} to {{ opacity: 1; transform: translateY(0); }} }}
    @keyframes hubPop {{ from {{ opacity: 0; transform: scale(0.86) translateY(20px); }} to {{ opacity: 1; transform: scale(1) translateY(0); }} }}
    @keyframes pulseRing {{ 0% {{ transform: scale(0.96); opacity: 0.75; }} 100% {{ transform: scale(1.14); opacity: 0; }} }}
    @keyframes dashFlow {{ to {{ stroke-dashoffset: -44; }} }}
    @keyframes nodeSnap {{ from {{ opacity: 0; transform: translateY(28px) scale(0.92); }} to {{ opacity: 1; transform: translateY(0) scale(1); }} }}
    @keyframes whipInRight {{ from {{ opacity: 0; transform: translateX(90px) skewX(-8deg); }} to {{ opacity: 1; transform: translateX(0) skewX(0deg); }} }}
    @keyframes flipInY {{ from {{ opacity: 0; transform: perspective(900px) rotateY(-42deg) translateZ(-30px); }} to {{ opacity: 1; transform: perspective(900px) rotateY(0deg) translateZ(0); }} }}
    @keyframes logSlideIn {{ from {{ opacity: 0; transform: translateX(-28px); }} to {{ opacity: 1; transform: translateX(0); }} }}
    @keyframes bento3DPop {{ from {{ opacity: 0; transform: perspective(1000px) rotateX(18deg) translateY(34px); }} to {{ opacity: 1; transform: perspective(1000px) rotateX(0deg) translateY(0); }} }}
    @keyframes t2WordPop {{ from {{ opacity: 0; transform: scale(1.4) translateY(14px); }} to {{ opacity: 1; transform: scale(1) translateY(0); }} }}
    @keyframes t2Glitch {{
        0% {{ opacity: 0; transform: translate(-18px, 6px) skewX(10deg); text-shadow: 4px 0 {accent}, -4px 0 #EC4899; }}
        40% {{ opacity: 1; transform: translate(8px, -3px) skewX(-5deg); text-shadow: -3px 0 {accent}, 3px 0 #00E5FF; }}
        100% {{ opacity: 1; transform: translate(0, 0) skewX(0); text-shadow: 2px 0 {accent}66, -2px 0 #00E5FF66; }}
    }}
    @keyframes t2TypeSweep {{ from {{ clip-path: inset(0 100% 0 0); opacity: 0.4; }} to {{ clip-path: inset(0 0% 0 0); opacity: 1; }} }}
    @keyframes appleBlurIn {{ from {{ opacity: 0; filter: blur(14px); transform: translateY(24px) scale(0.98); }} to {{ opacity: 1; filter: blur(0px); transform: translateY(0) scale(1); }} }}
    @keyframes cinemaZoomIn {{ from {{ opacity: 0; transform: scale(1.12); letter-spacing: 0.04em; }} to {{ opacity: 1; transform: scale(1); letter-spacing: -0.02em; }} }}
    @keyframes bounceSocialIn {{ 0% {{ opacity: 0; transform: translateY(36px) scale(0.88); }} 65% {{ opacity: 1; transform: translateY(-6px) scale(1.03); }} 100% {{ opacity: 1; transform: translateY(0) scale(1); }} }}
    @keyframes shimmerSweep {{ 0%, 20% {{ transform: translateX(-120%); }} 65%, 100% {{ transform: translateX(140%); }} }}

    .t2-word {{ display: inline-block; margin-right: 0.22em; animation: t2WordPop 0.48s cubic-bezier(0.22, 1.35, 0.36, 1) both; }}
    .anim-apple_editorial .test2-badge, .anim-apple_editorial .test2-title, .anim-apple_editorial .test2-subtitle {{ animation: appleBlurIn 0.85s cubic-bezier(0.22, 1, 0.36, 1) both !important; }}
    .anim-apple_editorial .anim-card {{ animation: appleBlurIn 0.82s cubic-bezier(0.22, 1, 0.36, 1) both !important; }}
    .anim-cinema_focus .test2-title {{ animation: cinemaZoomIn 0.95s cubic-bezier(0.16, 1, 0.3, 1) both !important; }}
    .anim-cinema_focus .anim-card {{ animation: titleReveal 0.8s cubic-bezier(0.16, 1, 0.3, 1) both !important; box-shadow: 0 18px 44px rgba(0,0,0,0.45) !important; }}
    .anim-bounce_social .test2-title {{ animation: bounceSocialIn 0.72s cubic-bezier(0.22, 1.35, 0.36, 1) both !important; }}
    .anim-bounce_social .anim-card {{ animation: bounceSocialIn 0.76s cubic-bezier(0.22, 1.35, 0.36, 1) both !important; }}
    .anim-elegant_wipe .test2-title {{ animation: t2TypeSweep 0.95s cubic-bezier(0.16, 1, 0.3, 1) both !important; }}
    .anim-elegant_wipe .anim-card {{ animation: appleBlurIn 0.75s cubic-bezier(0.16, 1, 0.3, 1) both !important; }}
    .anim-kinetic_pop .test2-title {{ animation: none !important; background: none !important; -webkit-text-fill-color: #FFFFFF !important; }}
    .anim-kinetic_pop .t2-word:nth-child(even) {{ color: {accent}; }}
    .anim-kinetic_pop .anim-card {{ animation: hubPop 0.6s cubic-bezier(0.22, 1.4, 0.36, 1) both !important; }}
    .anim-whip_slide .test2-title, .anim-whip_slide .anim-card {{ animation: whipInRight 0.65s cubic-bezier(0.16, 1, 0.3, 1) both !important; }}
    .anim-flip_3d .test2-title {{ animation: flipInY 0.8s cubic-bezier(0.16, 1, 0.3, 1) both !important; }}
    .anim-flip_3d .anim-card {{ animation: bento3DPop 0.78s cubic-bezier(0.16, 1, 0.3, 1) both !important; }}
    .anim-glitch_cyber .test2-title {{ animation: t2Glitch 0.75s steps(4, end) both !important; }}
    .anim-glitch_cyber .anim-card {{ animation: nodeSnap 0.55s cubic-bezier(0.16, 1, 0.3, 1) both !important; border-color: {accent}88 !important; }}
    .anim-type_stream .test2-title {{ animation: t2TypeSweep 0.9s steps(24, end) both !important; }}
    .anim-type_stream .anim-card {{ animation: logSlideIn 0.55s cubic-bezier(0.16, 1, 0.3, 1) both !important; }}
    {light_overrides}
"""


def build_test2_html(
    template_id: str,
    title: str = "",
    subtitle: str = "",
    items: list[str] | None = None,
    badge: str = "",
    accent_color: str = "",
    aspect: str = "9:16",
    duration: float = 6.0,
    anim_style: str = "auto",
    palette_id: str = "",
) -> str:
    """Tạo mã nguồn HTML5/CSS3/JS đơn cảnh cho chế độ test 2."""
    meta = TEST2_TEMPLATES.get(template_id, TEST2_TEMPLATES["agent_harness_flow"])
    raw_title = title.strip() or meta["default_title"]
    subtitle_safe = _esc(subtitle.strip() or meta["default_sub"])
    badge_safe = _esc(badge.strip() or meta["badge"])
    pal = _resolve_test2_palette(accent_color, palette_id, meta["default_bg"])
    accent = pal["accent"]
    accent2 = pal["accent2"]
    raw_items = [x for x in (items or meta["default_items"]) if str(x).strip()][:4]
    while len(raw_items) < 2:
        raw_items.append(meta["default_items"][len(raw_items)])
    anim_mode = anim_style if anim_style in TEST2_ANIM_STYLES else "auto"

    if anim_mode == "kinetic_pop":
        title_html = " ".join(
            f'<span class="t2-word" style="animation-delay:{0.12 + wi * 0.08:.2f}s;">{_esc(w_txt)}</span>'
            for wi, w_txt in enumerate(raw_title.split())
        )
    else:
        title_html = _esc(raw_title)

    w, h = (1920, 1080) if aspect == "16:9" else (1080, 1080) if aspect == "1:1" else (1080, 1920)
    compact = (aspect == "16:9")
    stage_html, seek_fn_js = _render_test2_scene_stage(template_id, "", raw_items, accent, compact)

    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>test 2 — {_esc(meta['name'])}</title>
<style>
    {_shared_test2_css(accent, pal['bg_deep'], compact, pal)}
    .test2-canvas {{
        width: {w}px; height: {h}px; flex-shrink: 0; position: relative;
        background: radial-gradient(circle at 80% 15%, {accent}22 0%, transparent 45%),
                    radial-gradient(circle at 18% 85%, {accent2}1A 0%, transparent 45%),
                    linear-gradient(160deg, {pal['bg_mid']} 0%, {pal['bg_deep']} 75%);
        overflow: hidden; display: flex; flex-direction: column; justify-content: space-between;
        padding: {('46px 76px' if compact else '76px 60px')}; perspective: 1400px;
    }}
    .test2-content {{ position: relative; z-index: 10; display: flex; flex-direction: column; gap: {('18px' if compact else '24px')}; flex: 1; justify-content: center; }}
    .test2-footer {{ position: relative; z-index: 10; display: flex; justify-content: space-between; align-items: center; padding-top: 18px; border-top: 1px solid {('rgba(15,23,42,0.1)' if pal['is_light'] else 'rgba(255,255,255,0.1)')}; }}
    .test2-brand-tag {{ font-size: 18px; font-weight: 800; color: {('#475569' if pal['is_light'] else '#CBD5E1')}; letter-spacing: 0.08em; }}
    .test2-live-badge {{ display: inline-flex; align-items: center; gap: 8px; padding: 7px 16px; border-radius: 999px; background: {accent}22; border: 1px solid {accent}66; color: {accent}; font-size: 15px; font-weight: 800; }}
</style>
</head>
<body>
<div class="test2-canvas anim-{anim_mode}" id="test2Canvas">
    <div class="test2-bg-grid"></div>
    <div class="scan-beam"></div>
    <div class="test2-orb test2-orb-1"></div>
    <div class="test2-orb test2-orb-2"></div>
    <div class="test2-orb test2-orb-3"></div>
    <div class="test2-content">
        <div class="test2-badge"><span class="test2-badge-dot"></span><span>{badge_safe}</span></div>
        <h1 class="test2-title">{title_html}</h1>
        <p class="test2-subtitle">{subtitle_safe}</p>
        {stage_html}
    </div>
    <div class="test2-footer">
        <span class="test2-brand-tag">⚡ CHẾ ĐỘ TEST 2 · AGENTIC MOTION SUITE</span>
        <div class="test2-live-badge"><span>● 60 FPS MOTION</span></div>
    </div>
</div>
<script>
window.__onSeekCustom = {seek_fn_js};
</script>
{build_preview_player_script(w, h, float(duration or 6.0), "test2Canvas", "test2-player")}
</body>
</html>"""


def _estimate_weighted_word_times(words: list[str], span_ms: int, start_ms: int = 0) -> list[list[int]]:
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


def build_test2_storyboard_html(
    scenes: list[dict[str, Any]],
    accent_color: str = "#00E5FF",
    aspect: str = "9:16",
    auto_play: bool = True,
    palette_id: str = "",
) -> str:
    """Dựng HTML5 timeline đa phân cảnh liên hoàn riêng cho chế độ test 2 (phối hợp 9 mẫu + phụ đề Kinetic)."""
    clean_scenes = _sanitize_test2_scenes(scenes)
    pal = _resolve_test2_palette(accent_color, palette_id, "#060D1A")
    accent = pal["accent"]
    accent2 = pal["accent2"]

    if aspect == "16:9":
        w, h = 1920, 1080
        pad_css = "94px 72px 118px"
        caption_size = 32
        caption_bottom = 26
    elif aspect == "1:1":
        w, h = 1080, 1080
        pad_css = "96px 54px 128px"
        caption_size = 30
        caption_bottom = 28
    else:
        w, h = 1080, 1920
        pad_css = "116px 54px 215px"
        caption_size = 40
        caption_bottom = 86

    compact = (aspect == "16:9")
    timeline = []
    cursor_ms = 0.0
    for idx, sc in enumerate(clean_scenes):
        dur_s = max(2.0, float(sc.get("duration") or 5.5))
        dur_ms = dur_s * 1000.0
        nar = str(sc.get("narration") or "").strip()
        words = nar.split() if nar else []
        word_times = sc.get("word_times") if isinstance(sc.get("word_times"), list) else None
        if not word_times and words:
            word_times = _estimate_weighted_word_times(words, int(dur_ms * 0.90))
        timeline.append({
            "idx": idx,
            "start_ms": cursor_ms,
            "end_ms": cursor_ms + dur_ms,
            "dur_ms": dur_ms,
            "words": words,
            "word_times": word_times or [],
        })
        cursor_ms += dur_ms

    total_ms = max(1000.0, cursor_ms)
    seg_bars_html = ""
    scenes_html = ""
    seeker_fns = []

    for idx, sc in enumerate(clean_scenes):
        t_info = timeline[idx]
        tpl_id = sc["template"]
        anim_mode = sc.get("anim_style") or "auto"
        meta = TEST2_TEMPLATES.get(tpl_id, TEST2_TEMPLATES["agent_harness_flow"])
        badge_safe = _esc(str(sc.get("badge") or meta["badge"]))
        raw_title = str(sc.get("title") or meta["default_title"]).strip()
        sub_safe = _esc(str(sc.get("subtitle") or "").strip())
        raw_items = [str(x).strip() for x in (sc.get("items") or []) if str(x).strip()] or list(meta["default_items"])
        raw_items = raw_items[:4]
        while len(raw_items) < 2:
            raw_items.append(meta["default_items"][len(raw_items)])

        if anim_mode == "kinetic_pop":
            title_html = " ".join(
                f'<span class="t2-word" style="animation-delay:{0.10 + wi * 0.08:.2f}s;">{_esc(wd)}</span>'
                for wi, wd in enumerate(raw_title.split())
            )
        else:
            title_html = _esc(raw_title)

        stage_html, seek_fn = _render_test2_scene_stage(tpl_id, f"s{idx}_", raw_items, accent, compact)
        seeker_fns.append(seek_fn)
        seg_bars_html += f'<div class="seg-track" style="flex: {t_info["dur_ms"]};"><div class="seg-fill" id="segFill_{idx}"></div></div>'

        scenes_html += f"""
        <section class="t2-scene anim-{anim_mode}" id="t2Scene_{idx}" style="opacity: {1 if idx == 0 else 0}; z-index: {5 if idx == 0 else 1};">
            <div class="test2-content">
                <div class="test2-badge"><span class="test2-badge-dot"></span><span>{badge_safe}</span></div>
                <h1 class="test2-title">{title_html}</h1>
                {f'<p class="test2-subtitle">{sub_safe}</p>' if sub_safe else ''}
                {stage_html}
            </div>
        </section>"""

    timeline_json = json.dumps(timeline, ensure_ascii=False)
    seekers_array_js = "[" + ",\n".join(seeker_fns) + "]"
    auto_play_js = "true" if auto_play else "false"

    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>test 2 — Full-Clip Multi-Scene Studio</title>
<style>
    {_shared_test2_css(accent, pal['bg_deep'], compact, pal)}
    .test2-canvas {{
        width: {w}px; height: {h}px; flex-shrink: 0; position: relative;
        background: radial-gradient(circle at 82% 14%, {accent}24 0%, transparent 45%),
                    radial-gradient(circle at 18% 84%, {accent2}1C 0%, transparent 45%),
                    linear-gradient(160deg, {pal['bg_mid']} 0%, {pal['bg_deep']} 75%);
        overflow: hidden; perspective: 1400px;
    }}
    .story-header {{ position: absolute; top: 26px; left: 48px; right: 48px; z-index: 30; display: flex; flex-direction: column; gap: 10px; }}
    .seg-row {{ display: flex; gap: 8px; width: 100%; }}
    .seg-track {{ height: 6px; border-radius: 99px; background: {('rgba(15,23,42,0.12)' if pal['is_light'] else 'rgba(255,255,255,0.16)')}; overflow: hidden; }}
    .seg-fill {{ height: 100%; width: 0%; background: linear-gradient(90deg, {accent}, {accent2}); box-shadow: 0 0 12px {accent}; }}
    .story-meta {{ display: flex; justify-content: space-between; align-items: center; font-size: 16px; font-weight: 800; color: {('rgba(15,23,42,0.62)' if pal['is_light'] else 'rgba(255,255,255,0.68)')}; letter-spacing: 0.06em; }}
    .t2-scene {{ position: absolute; inset: 0; padding: {pad_css}; display: flex; flex-direction: column; justify-content: center; pointer-events: none; }}
    .test2-content {{ display: flex; flex-direction: column; gap: {('16px' if compact else '22px')}; width: 100%; }}
    .caption-bar {{ position: absolute; left: 44px; right: 44px; bottom: {caption_bottom}px; z-index: 35; display: flex; justify-content: center; pointer-events: none; }}
    .caption-pill {{
        background: {('rgba(255, 255, 255, 0.92)' if pal['is_light'] else 'rgba(6, 12, 24, 0.88)')}; border: 1.5px solid {accent}55;
        box-shadow: {('0 12px 32px rgba(15,23,42,0.12)' if pal['is_light'] else '0 12px 36px rgba(0,0,0,0.65)')}; border-radius: 18px;
        padding: 14px 26px; max-width: 96%; text-align: center;
        font-size: {caption_size}px; font-weight: 800; line-height: 1.35; color: {('rgba(15,23,42,0.5)' if pal['is_light'] else 'rgba(255,255,255,0.62)')};
    }}
    .cap-word {{ display: inline-block; margin: 0 0.14em; }}
    .cap-word.done {{ color: {('#0F172A' if pal['is_light'] else '#F1F5F9')}; }}
    .cap-word.now {{ color: {accent}; transform: scale(1.1); text-shadow: 0 0 18px {accent}66; }}
</style>
</head>
<body>
<div class="test2-canvas" id="test2Canvas">
    <div class="test2-bg-grid"></div>
    <div class="scan-beam"></div>
    <div class="test2-orb test2-orb-1"></div>
    <div class="test2-orb test2-orb-2"></div>
    <div class="test2-orb test2-orb-3"></div>

    <div class="story-header">
        <div class="seg-row">{seg_bars_html}</div>
        <div class="story-meta">
            <span id="sceneCounter">SCENE 1 / {len(clean_scenes)}</span>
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
    const SCENE_SEEKERS = {seekers_array_js};
    let playing = {auto_play_js};
    let rafId = null;
    let playStartTs = null;
    let startOffsetMs = 0;
    let currentMs = 0;
    let lastActiveIdx = 0;
    let lastNotifyTs = 0;
    let lastCaptionKey = '';

    function fitCanvas() {{
        const c = document.getElementById('test2Canvas');
        if (!c) return;
        const s = Math.min(window.innerWidth / W, window.innerHeight / H);
        c.style.transform = 'scale(' + s + ')';
        c.style.transformOrigin = 'center center';
    }}
    window.addEventListener('resize', fitCanvas);
    fitCanvas();

    function fmtSec(ms) {{
        const sec = Math.max(0, Math.floor(ms / 1000));
        return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
    }}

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
            for (let i = 0; i < sceneInfo.word_times.length; i++) {{
                if (localMs >= sceneInfo.word_times[i][0]) activeWord = i;
                else break;
            }}
        }} else {{
            activeWord = Math.min(words.length - 1, Math.floor(Math.min(1, localP / 0.92) * words.length));
        }}
        const CHUNK = 6;
        const pageIdx = Math.floor(activeWord / CHUNK);
        const startWi = pageIdx * CHUNK;
        const pageWords = words.slice(startWi, startWi + CHUNK);
        const capKey = sceneInfo.idx + ':' + pageIdx;
        if (lastCaptionKey !== capKey) {{
            pill.innerHTML = pageWords.map((w) => '<span class="cap-word">' + w.replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</span>').join(' ');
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
        if (!force && now - lastNotifyTs < 85) return;
        lastNotifyTs = now;
        try {{
            if (window.parent && window.parent !== window) {{
                window.parent.postMessage({{
                    type: 'test2-player',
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
            const el = document.getElementById('t2Scene_' + i);
            if (!el) continue;
            if (i === active.idx) {{
                el.style.opacity = String((0.35 + 0.65 * ease).toFixed(3));
                el.style.transform = 'translateY(' + ((1 - ease) * 20).toFixed(1) + 'px) scale(' + (0.98 + ease * 0.02).toFixed(4) + ')';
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

        if (SCENE_SEEKERS[active.idx]) {{
            try {{ SCENE_SEEKERS[active.idx](localMs, active.dur_ms); }} catch (e) {{}}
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
            rafId = requestAnimationFrame(tick);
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
        if (!playing) return;
        if (playStartTs === null) playStartTs = now;
        const elapsed = (startOffsetMs + (now - playStartTs)) % TOTAL_MS;
        window.__seekTo(elapsed);
        rafId = requestAnimationFrame(tick);
    }}

    window.__seekTo(0);
    notifyParent(true);
    if (playing) rafId = requestAnimationFrame(tick);

    window.addEventListener('keydown', function(e) {{
        if (e.code === 'Space' || e.key === ' ') {{
            e.preventDefault();
            if (!e.repeat) window.parent.postMessage({{ type: 'test2-toggle-req' }}, '*');
        }}
    }});
}})();
</script>
</body>
</html>"""


def build_preview_player_script(w: int, h: int, duration_sec: float, canvas_id: str, msg_type: str = "html-player") -> str:
    """Sinh đoạn script điều khiển chung (fitCanvas, play/pause, tua thời gian, postMessage) cho iframe preview đơn cảnh."""
    total_ms = max(1000.0, float(duration_sec or 6.0) * 1000.0)
    return f"""<script>
(function() {{
    const W = {int(w)}, H = {int(h)};
    const TOTAL_MS = {total_ms:.2f};
    const qsT = new URLSearchParams(window.location.search).get('t');
    let playing = qsT === null;
    let rafId = null;
    let playStartTs = null;
    let startOffsetMs = 0;
    let currentMs = 0;
    let lastNotifyTs = 0;

    function fitCanvas() {{
        const c = document.getElementById({json.dumps(canvas_id)});
        if (!c) return;
        const s = Math.min(window.innerWidth / W, window.innerHeight / H);
        c.style.transform = 'scale(' + s + ')';
        c.style.transformOrigin = 'center center';
    }}
    window.addEventListener('resize', fitCanvas);
    fitCanvas();

    function notifyParent(force) {{
        const now = performance.now();
        if (!force && now - lastNotifyTs < 80) return;
        lastNotifyTs = now;
        try {{
            if (window.parent && window.parent !== window) {{
                window.parent.postMessage({{
                    type: {json.dumps(msg_type)},
                    currentMs: currentMs,
                    totalMs: TOTAL_MS,
                    playing: playing
                }}, '*');
            }}
        }} catch (e) {{}}
    }}

    window.__seekTo = function(globalMs) {{
        const t = Math.max(0, Math.min(TOTAL_MS - 1, Number(globalMs) || 0));
        currentMs = t;
        if (document.getAnimations) {{
            const anims = document.getAnimations();
            for (let i = 0; i < anims.length; i++) {{
                try {{ anims[i].pause(); anims[i].currentTime = t; }} catch (e) {{}}
            }}
        }}
        if (typeof window.__onSeekCustom === 'function') {{
            try {{ window.__onSeekCustom(t, TOTAL_MS); }} catch (e) {{}}
        }}
        notifyParent(false);
    }};

    window.__scrubTo = function(ms) {{
        const clamped = Math.max(0, Math.min(TOTAL_MS - 1, Number(ms) || 0));
        startOffsetMs = clamped;
        playStartTs = performance.now();
        window.__seekTo(clamped);
        notifyParent(true);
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
            rafId = requestAnimationFrame(tick);
        }}
        notifyParent(true);
        return playing;
    }};

    window.__setPlay = function(wantPlay) {{
        if (Boolean(wantPlay) !== playing) return window.__togglePlay();
        return playing;
    }};

    window.__stopAutoPlay = function() {{
        playing = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
    }};

    function tick(now) {{
        if (!playing) return;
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
        rafId = requestAnimationFrame(tick);
    }}
}})();
</script>"""


def _synthesize_test2_single_vi(text: str, voice: str, speed: float, raw_wav: Path, ffmpeg: str, allow_edge: bool = True) -> str:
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
            time.sleep(0.35)

    if not engine_used:
        from gtts import gTTS
        gTTS(text=text, lang="vi", slow=False).save(str(temp_mp3))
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


def _synthesize_test2_scenes_audio(
    clean_scenes: list[dict[str, Any]],
    voice: str,
    speed: float,
    work_dir: Path,
    ffmpeg: str,
    on_step: Any = None,
) -> tuple[list[dict[str, Any]], Path | None, bool]:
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
                eng = _synthesize_test2_single_vi(nar, voice, float(speed or 1.0), raw_wav, ffmpeg, allow_edge=True)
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
                    _synthesize_test2_single_vi(nar, voice, float(speed or 1.0), raw_wav, ffmpeg, allow_edge=False)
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


def generate_test2_preview_audio(
    scenes: list[dict[str, Any]],
    voice: str = "vi_female",
    speed: float = 1.0,
) -> dict[str, Any]:
    """Sinh và cache MP3 giọng đọc ghép chuẩn timeline trong E:\\HintonEdit\\test2_renders\\_preview_cache."""
    clean_scenes = _sanitize_test2_scenes(scenes)
    if not voice or voice == "none":
        return {"audio_url": None, "durations": [max(2.0, float(s.get("duration") or 5.0)) for s in clean_scenes]}

    sig_src = json.dumps({"ver": 1, "v": voice, "sp": speed, "n": [s.get("narration", "") for s in clean_scenes]}, ensure_ascii=False)
    sig = hashlib.sha1(sig_src.encode("utf-8")).hexdigest()[:12]
    cache_dir = TEST2_DIR / "_preview_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    mp3_name = f"voice_{sig}.mp3"
    mp3_path = cache_dir / mp3_name
    meta_path = cache_dir / f"voice_{sig}.json"

    if mp3_path.exists() and meta_path.exists():
        try:
            meta_obj = json.loads(meta_path.read_text(encoding="utf-8"))
            if isinstance(meta_obj, dict) and "durations" in meta_obj:
                return {"audio_url": f"/api/test2/preview-cache/{mp3_name}", **meta_obj}
        except Exception:
            pass

    ffmpeg = get_ffmpeg_bin()
    tmp_dir = cache_dir / f"tmp_{uuid.uuid4().hex[:6]}"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    try:
        synced, voice_full, has_audio = _synthesize_test2_scenes_audio(clean_scenes, voice, speed, tmp_dir, ffmpeg)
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
        return {"audio_url": f"/api/test2/preview-cache/{mp3_name}", **meta_payload}
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _cdp_render_test2_mp4(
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
    """Render từng frame chuyển động thực tế bằng Chromium CDP (__seekTo) độc lập trong TEST2_DIR."""
    import websockets.sync.client

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = int(s.getsockname()[1])

    profile_dir = TEST2_DIR / f"cdp_prof_{uuid.uuid4().hex[:8]}"
    profile_dir.mkdir(parents=True, exist_ok=True)
    file_url = f"file:///{str(html_path).replace(os.sep, '/')}"

    b_cmd = [
        browser, "--headless=new", f"--remote-debugging-port={port}",
        f"--user-data-dir={str(profile_dir)}", f"--window-size={w},{h}",
        "--hide-scrollbars", "--no-first-run", "--no-default-browser-check",
        "--allow-file-access-from-files", file_url,
    ]
    browser_proc = subprocess.Popen(b_cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ffmpeg_proc: subprocess.Popen | None = None

    try:
        ws_url = None
        deadline = time.time() + 12.0
        while time.time() < deadline:
            if browser_proc.poll() is not None:
                raise RuntimeError("Chromium headless exited early.")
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
            raise TimeoutError("CDP DevTools timeout.")

        total_frames = max(1, int(round(duration * fps)))
        ffmpeg_proc = subprocess.Popen(
            [
                ffmpeg, "-y", "-v", "error", "-f", "image2pipe", "-vcodec", "mjpeg",
                "-framerate", str(fps), "-i", "-", "-c:v", "libx264", "-preset", "fast",
                "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output_path),
            ],
            stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
        )
        msg_id = 0

        def cdp_call(ws, method: str, params: dict | None = None) -> dict:
            nonlocal msg_id
            msg_id += 1
            cid = msg_id
            ws.send(json.dumps({"id": cid, "method": method, "params": params or {}}))
            while True:
                data = json.loads(ws.recv(timeout=20.0))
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
                cdp_call(ws, "Runtime.evaluate", {"expression": f"window.__seekTo && window.__seekTo({t_ms:.2f})"})
                shot = cdp_call(ws, "Page.captureScreenshot", {"format": "jpeg", "quality": 90})
                assert ffmpeg_proc.stdin is not None
                ffmpeg_proc.stdin.write(base64.b64decode(shot["data"]))
                if on_progress and (i % 12 == 0 or i == total_frames - 1):
                    on_progress(i + 1, total_frames)

        if ffmpeg_proc.stdin:
            ffmpeg_proc.stdin.close()
        _, stderr_bytes = ffmpeg_proc.communicate(timeout=90)
        if ffmpeg_proc.returncode != 0:
            raise RuntimeError((stderr_bytes or b"").decode("utf-8", errors="replace"))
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


def render_test2_to_mp4(
    html_content: str,
    output_filename: str | None = None,
    aspect: str = "9:16",
    duration: float = 6.0,
    fps: int = 30
) -> dict[str, Any]:
    """Render 1 cảnh đơn lẻ sang MP4 cho chế độ test 2 (100% độc lập trong TEST2_DIR)."""
    if not output_filename:
        output_filename = f"test2_{int(time.time())}_{uuid.uuid4().hex[:6]}.mp4"

    TEST2_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    output_path = TEST2_CLIPS_DIR / output_filename
    temp_html = TEST2_DIR / f"temp_{uuid.uuid4().hex[:8]}.html"
    temp_html.write_text(html_content, encoding="utf-8")

    w, h = (1920, 1080) if aspect == "16:9" else (1080, 1080) if aspect == "1:1" else (1080, 1920)
    browser = get_browser_bin()
    ffmpeg = get_ffmpeg_bin()
    total_frames = int(duration * fps)

    try:
        rendered = False
        if browser:
            try:
                _cdp_render_test2_mp4(browser, ffmpeg, temp_html, output_path, w, h, float(duration), int(fps))
                rendered = output_path.exists() and output_path.stat().st_size > 1000
            except Exception:
                rendered = False

        if not rendered and browser:
            sample_png = TEST2_DIR / f"sample_{uuid.uuid4().hex[:8]}.png"
            file_uri = f"file:///{str(temp_html).replace(os.sep, '/')}?t={int(min(duration * 700, 2600))}"
            try:
                subprocess.run(
                    [browser, "--headless=new", f"--window-size={w},{h}", "--hide-scrollbars", "--disable-gpu", f"--screenshot={str(sample_png)}", file_uri],
                    capture_output=True, timeout=15,
                )
                if sample_png.exists() and sample_png.stat().st_size > 1000:
                    proc = subprocess.run(
                        [ffmpeg, "-y", "-v", "error", "-loop", "1", "-t", str(duration), "-i", str(sample_png),
                         "-vf", f"zoompan=z='min(zoom+0.0008,1.06)':d={total_frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={w}x{h}:fps={fps}",
                         "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", str(output_path)],
                        capture_output=True, timeout=45,
                    )
                    rendered = proc.returncode == 0 and output_path.exists()
            finally:
                try:
                    sample_png.unlink(missing_ok=True)
                except Exception:
                    pass

        if not rendered:
            subprocess.run(
                [ffmpeg, "-y", "-v", "error", "-f", "lavfi", "-i", f"color=c=0x060d1a:s={w}x{h}:d={duration}:r={fps}",
                 "-vf", "drawtext=text='test 2 · Agentic Motion Suite':fontcolor=white@0.2:fontsize=36:x=(w-text_w)/2:y=h-80",
                 "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-pix_fmt", "yuv420p", str(output_path)],
                capture_output=True, timeout=30,
            )

        return {
            "success": True,
            "filename": output_filename,
            "path": str(output_path),
            "url": f"/api/test2/download/{output_filename}",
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


def _set_test2_job(job_id: str, **fields: Any) -> None:
    with _TEST2_JOBS_LOCK:
        if job_id in _TEST2_JOBS:
            _TEST2_JOBS[job_id].update(fields)


def get_test2_job_status(job_id: str) -> dict[str, Any] | None:
    with _TEST2_JOBS_LOCK:
        j = _TEST2_JOBS.get(job_id)
        return dict(j) if j else None


def start_test2_clip_render_job(
    scenes: list[dict[str, Any]],
    accent_color: str = "#00E5FF",
    aspect: str = "9:16",
    voice: str = "vi_female",
    speed: float = 1.0,
    music_mood: str = "nang_dong",
    fps: int = 24,
    palette_id: str = "",
) -> str:
    """Khởi chạy job nền render clip dài đa cảnh hoàn chỉnh cho riêng test 2 (TTS + Multi-Scene + Nhạc)."""
    job_id = f"t2_{uuid.uuid4().hex[:8]}"
    clean_scenes = _sanitize_test2_scenes(scenes)
    with _TEST2_JOBS_LOCK:
        _TEST2_JOBS[job_id] = {
            "job_id": job_id,
            "status": "running",
            "progress": 2,
            "message": "Đang chuẩn bị kịch bản đa phân cảnh test 2...",
            "result": None,
            "error": None,
        }

    def worker() -> None:
        work_dir = TEST2_DIR / f"work_{job_id}"
        work_dir.mkdir(parents=True, exist_ok=True)
        ffmpeg = get_ffmpeg_bin()
        browser = get_browser_bin()

        try:
            if not browser:
                raise RuntimeError("Không tìm thấy trình duyệt Chrome hoặc Edge để render đồ họa.")

            use_tts = bool(voice and voice != "none")
            has_voice_audio = False
            synced_scenes: list[dict[str, Any]] = []

            if use_tts:
                def _on_tts(idx: int, total_sc: int) -> None:
                    pct = 5 + int((idx / max(1, total_sc)) * 20)
                    _set_test2_job(job_id, progress=pct, message=f"🎙️ Đang tạo giọng đọc cảnh {idx+1}/{total_sc}...")

                synced_scenes, voice_full, has_voice_audio = _synthesize_test2_scenes_audio(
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

            _set_test2_job(job_id, progress=26, message=f"🎬 Đang render {len(synced_scenes)} phân cảnh test 2 ({total_dur:.1f}s @ {render_fps}fps)...")
            html_content = build_test2_storyboard_html(synced_scenes, accent_color=accent_color, aspect=aspect, auto_play=False, palette_id=palette_id)
            html_file = work_dir / "timeline.html"
            html_file.write_text(html_content, encoding="utf-8")
            silent_mp4 = work_dir / "video_silent.mp4"

            def on_frame_prog(done_f: int, all_f: int) -> None:
                pct = 26 + int((done_f / max(1, all_f)) * 62)
                _set_test2_job(job_id, progress=pct, message=f"🎬 Đang render frame {done_f}/{all_f} ({total_dur:.1f}s)...")

            _cdp_render_test2_mp4(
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

            _set_test2_job(job_id, progress=90, message="🎵 Đang trộn giọng đọc AI & nhạc nền hoàn chỉnh...")
            out_name = f"test2_clip_{int(time.time())}_{uuid.uuid4().hex[:5]}.mp4"
            TEST2_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
            out_path = TEST2_CLIPS_DIR / out_name
            music_file = pick_test2_music_file(music_mood)
            fade_out_st = max(0.0, total_dur - 1.5)

            if has_voice_audio and voice_full and voice_full.exists() and music_file:
                subprocess.run(
                    [
                        ffmpeg, "-y", "-v", "error", "-i", str(silent_mp4), "-i", str(voice_full),
                        "-stream_loop", "-1", "-i", str(music_file),
                        "-filter_complex", f"[1:a]volume=1.18[v];[2:a]volume=0.16,afade=t=in:st=0:d=0.6,afade=t=out:st={fade_out_st:.2f}:d=1.5[m];[v][m]amix=inputs=2:duration=first:dropout_transition=2[aout]",
                        "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(out_path),
                    ],
                    check=True, capture_output=True, timeout=60,
                )
            elif has_voice_audio and voice_full and voice_full.exists():
                subprocess.run(
                    [ffmpeg, "-y", "-v", "error", "-i", str(silent_mp4), "-i", str(voice_full), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(out_path)],
                    check=True, capture_output=True, timeout=60,
                )
            elif music_file:
                subprocess.run(
                    [
                        ffmpeg, "-y", "-v", "error", "-i", str(silent_mp4), "-stream_loop", "-1", "-i", str(music_file),
                        "-filter_complex", f"[1:a]volume=0.45,afade=t=in:st=0:d=0.6,afade=t=out:st={fade_out_st:.2f}:d=1.5[aout]",
                        "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(out_path),
                    ],
                    check=True, capture_output=True, timeout=60,
                )
            else:
                shutil.move(str(silent_mp4), str(out_path))

            if not out_path.exists():
                raise RuntimeError("Xuất file MP4 test 2 thất bại.")

            try:
                proj_title = str((synced_scenes[0] or {}).get("title") or out_name).strip()[:60]
                proj_meta = {
                    "title": proj_title,
                    "scenes": synced_scenes,
                    "accent_color": accent_color,
                    "palette": palette_id,
                    "aspect": aspect,
                    "voice": voice,
                    "music_mood": music_mood,
                    "fps": render_fps,
                    "duration": round(total_dur, 1),
                    "mp4": out_name,
                }
                TEST2_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
                (TEST2_PROJECTS_DIR / f"{out_path.stem}.json").write_text(json.dumps(proj_meta, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass

            res = {
                "success": True,
                "filename": out_name,
                "path": str(out_path),
                "url": f"/api/test2/download/{out_name}",
                "size_mb": round(out_path.stat().st_size / (1024 * 1024), 2),
                "duration": round(total_dur, 1),
                "scenes_count": len(synced_scenes),
                "aspect": aspect,
            }
            _set_test2_job(job_id, status="done", progress=100, message=f"🎉 Hoàn thành clip test 2 {total_dur:.1f}s ({len(synced_scenes)} phân cảnh)!", result=res)
        except Exception as e:
            _set_test2_job(job_id, status="error", message=f"Lỗi render: {e}", error=str(e))
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)

    threading.Thread(target=worker, daemon=True).start()
    return job_id
