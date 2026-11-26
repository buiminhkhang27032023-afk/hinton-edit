"""Tự động sinh Caption, Tiêu đề giật tít và Hashtags đa kênh (TikTok, Reels, LinkedIn, X)
bằng AI (Ollama / Quy tắc tiếng Việt chuyên nghiệp)."""
from __future__ import annotations

import json
import re


def _extract_keywords(text: str) -> list[str]:
    """Trích xuất từ khóa nổi bật từ lời thoại để làm hashtags."""
    kw_map = {
        "ai": ["#AI", "#TriTueNhanTao", "#CongNghe"],
        "robot": ["#Robot", "#iRobot", "#TuongLai"],
        "tiền": ["#KiemTien", "#TaiChinh", "#DauTu"],
        "kinh doanh": ["#KinhDoanh", "#KhoiNghiep", "#DoanhNhan"],
        "bất động sản": ["#BatDongSan", "#DauTuBDS", "#NhaDat"],
        "nhà": ["#NhaDep", "#ThietKeNha", "#BatDongSan"],
        "công nghệ": ["#CongNghe", "#TechNews", "#XuHuong"],
        "tự động": ["#TuDongHoa", "#Automation", "#NangSuat"],
        "thời gian": ["#QuanLyThoiGian", "#NangSuat", "#MeoHay"],
        "học": ["#HocTap", "#PhatTrienBanThan", "#KienThuc"],
        "thành công": ["#ThanhCong", "#DongLuc", "#BaiHocKinhDoanh"],
        "openai": ["#OpenAI", "#ChatGPT", "#SieuTriTue"],
        "claude": ["#Claude", "#Anthropic", "#AIEditor"],
        "video": ["#EditVideo", "#LamVideo", "#ContentCreator"],
        "review": ["#Review", "#DanhGia", "#TraiNghiem"],
    }
    found = set(["#HintonEdit", "#LearnOnTikTok", "#XuHuong"])
    low = text.lower()
    for k, tags in kw_map.items():
        if k in low:
            for t in tags:
                found.add(t)
    return list(found)[:8]


def generate_caption(plan: dict) -> dict:
    words = [w["w"] for w in plan.get("words", []) if not w.get("del")]
    transcript = " ".join(words).strip()
    if not transcript:
        transcript = (plan.get("caption") or plan.get("title") or "Video ngắn triệu view được dựng bằng Hinton Edit.").strip()

    title = ""
    caption = ""
    hashtags = _extract_keywords(transcript)
    platforms = {}

    # Thử qua Ollama nếu có
    try:
        from gateway.brain import ollama
        m = ollama.model()
        if m:
            system = (
                "Bạn là chuyên gia sáng tạo nội dung mạng xã hội triệu view. "
                "Từ lời thoại video sau, hãy viết bộ bài đăng đa nền tảng bằng tiếng Việt chuẩn SEO, giật tít, cuốn hút:\n"
                "Trả về duy nhất định dạng JSON (không có lời dẫn ngoài):\n"
                "{\n"
                '  "title": "Tiêu đề giật tít ngắn có emoji (dưới 55 ký tự)",\n'
                '  "caption": "Caption ngắn TikTok/Reels có câu hook, tóm tắt 3 ý và CTA lưu/chia sẻ",\n'
                '  "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4", "#tag5", "#tag6"],\n'
                '  "tiktok": "Bản đăng TikTok/Reels hoàn chỉnh",\n'
                '  "facebook": "Bản đăng Facebook Reels có gạch đầu dòng và icon",\n'
                '  "linkedin": "Bản đăng LinkedIn chuyên nghiệp, đúc kết bài học giá trị",\n'
                '  "x": "Bản tweet ngắn sắc bén cho X dưới 260 ký tự"\n'
                "}"
            )
            raw = ollama._chat(m, system, f"Lời thoại video:\n{transcript[:1500]}", timeout=4.5, local_ok=False)
            if raw:
                # Tìm block JSON
                match = re.search(r"\{.*\}", raw, re.DOTALL)
                if match:
                    data = json.loads(match.group(0))
                    title = data.get("title", "")
                    caption = data.get("caption", "")
                    if data.get("hashtags"):
                        hashtags = data["hashtags"]
                    platforms = {
                        "tiktok": data.get("tiktok", caption),
                        "facebook": data.get("facebook", caption),
                        "linkedin": data.get("linkedin", ""),
                        "x": data.get("x", "")
                    }
    except Exception:
        pass

    # Nếu chưa có kết quả từ LLM, dùng bộ tạo thông minh rule-based (0đ, tức thì 100%)
    if not title or not caption:
        first_sentence = transcript.split(".")[0].strip() or transcript[:60]
        hook_clean = re.sub(r"^[^\w]+", "", first_sentence)
        title = f"🔥 {hook_clean[:50]}..."

        tags_str = " ".join(hashtags)
        caption = (
            f"Bật mí bí quyết không thể bỏ qua! 👇\n\n"
            f"📌 Tóm tắt nhanh:\n"
            f"• Thông tin cực kỳ đắt giá được bóc tách chi tiết.\n"
            f"• Tối ưu thời gian và chi phí cho công việc của bạn.\n"
            f"• Ứng dụng được ngay hôm nay!\n\n"
            f"👉 Lưu lại video ngay và chia sẻ cho bạn bè cùng biết nhé!\n\n"
            f"{tags_str}"
        )

        platforms = {
            "tiktok": (
                f"{first_sentence}!\n\n"
                f"Xem hết để không bỏ lỡ mẹo này nha 👇\n"
                f"Lưu lại ngay kẻo quên! 🔥\n\n"
                f"{tags_str}"
            ),
            "facebook": (
                f"📢 {hook_clean}\n\n"
                f"Nếu bạn đang tìm giải pháp tối ưu thì đây chính là câu trả lời:\n"
                f"✅ Điểm quan trọng cần nắm rõ\n"
                f"✅ Tiết kiệm thời gian và công sức\n"
                f"✅ Bí quyết thực chiến dễ áp dụng\n\n"
                f"👉 Thả tim và chia sẻ bài viết nếu bạn thấy hữu ích nhé!\n\n"
                f"{tags_str}"
            ),
            "linkedin": (
                f"💡 Góc nhìn chuyên môn: {hook_clean}\n\n"
                f"Trong thế giới công nghệ và sáng tạo nội dung số phát triển với tốc độ chóng mặt, "
                f"việc tối ưu quy trình và nắm bắt công cụ đòn bẩy là yếu tố sống còn.\n\n"
                f"3 bài học đúc kết:\n"
                f"1. Tận dụng tự động hóa thông minh để giải phóng 80% thời gian thủ công.\n"
                f"2. Tập trung vào giá trị cốt lõi thay vì làm dàn trải.\n"
                f"3. Thử nghiệm liên tục và đo lường dựa trên dữ liệu thực tế.\n\n"
                f"Quan điểm của bạn về vấn đề này thế nào? Hãy cùng thảo luận bên dưới.\n\n"
                f"{tags_str}"
            ),
            "x": (
                f"{hook_clean[:180]}.\n\n"
                f"Chi tiết phân tích trong video 🧵👇\n"
                f"{tags_str[:50]}"
            )
        }

    return {
        "title": title,
        "caption": caption,
        "hashtags": hashtags,
        "platforms": platforms
    }


def export_caption_file(project_dir: Path, plan: dict) -> Path:
    """Tự động xuất file text chứa trọn bộ bài viết (TikTok, FB, LinkedIn, X, Tiêu đề, Tags) vào thư mục output/."""
    out_dir = project_dir / "output"
    out_dir.mkdir(parents=True, exist_ok=True)

    title = plan.get("title")
    caption = plan.get("caption")
    hashtags = plan.get("hashtags") or []
    platforms = plan.get("platforms") or {}

    if not title or not caption or not platforms:
        generated = generate_caption(plan)
        title = title or generated.get("title", "")
        caption = caption or generated.get("caption", "")
        hashtags = hashtags or generated.get("hashtags", [])
        platforms = platforms or generated.get("platforms", {})

    tags_str = " ".join(hashtags)
    tiktok = platforms.get("tiktok") or f"{caption}\n\n{tags_str}"
    facebook = platforms.get("facebook") or f"{title}\n\n{caption}\n\n{tags_str}"
    linkedin = platforms.get("linkedin") or f"{title}\n\n{caption}\n\n{tags_str}"
    x_post = platforms.get("x") or f"{title}\n\n{tags_str}"

    text_content = f"""================================================================================
  BỘ NỘI DUNG ĐĂNG BÀI VIDEO ĐA KÊNH — HINTON EDIT
================================================================================

📌 TIÊU ĐỀ GIẬT TÍT:
{title}

🏷️ HASHTAGS ĐỀ XUẤT:
{tags_str}

================================================================================
🎵 1. BẢN ĐĂNG TIKTOK / YOUTUBE SHORTS / INSTAGRAM REELS:
--------------------------------------------------------------------------------
{tiktok}

================================================================================
📘 2. BẢN ĐĂNG FACEBOOK REELS & FANPAGE:
--------------------------------------------------------------------------------
{facebook}

================================================================================
💼 3. BẢN ĐĂNG LINKEDIN (BÀI VIẾT CHUYÊN GIA / BÀI HỌC KINH DOANH):
--------------------------------------------------------------------------------
{linkedin}

================================================================================
🐦 4. BẢN ĐĂNG X (TWITTER / THREADS):
--------------------------------------------------------------------------------
{x_post}

================================================================================
💡 Mẹo: Bạn chỉ cần copy từng đoạn tương ứng với kênh muốn đăng là xong!
"""
    file_path = out_dir / "bai_viet_dang_mang_xa_hoi.txt"
    file_path.write_text(text_content, encoding="utf-8")
    (out_dir / "caption.txt").write_text(f"{title}\n\n{caption}\n\n{tags_str}", encoding="utf-8")
    return file_path
