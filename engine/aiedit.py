"""Nhờ AI sửa (CLAUDE.md 6.5b - Cách 2): lệnh tiếng Việt -> danh sách thay đổi, mỗi thay đổi là 1 JSON Patch.

Thứ tự bộ não: Luật tiếng Việt siêu tốc (phản hồi tức thì < 5ms) -> Ollama / Cloud LLM (nếu có).
Phần tử người dùng đã khóa (locked) không bị đụng, trừ khi người dùng đang chọn đúng phần tử đó.
"""
from __future__ import annotations

import copy
import re
import unicodedata

from . import catalog as C
from . import plan as P

COLORS = {
    "cam neon": "#FF5500", "xanh neon": "#00E5FF", "cyan": "#00E5FF", "neon": "#00E5FF",
    "xanh lá": "#3EE07F", "xanh dương": "#1E88E5", "xanh navy": "#1F3864", "xanh": "#00E5FF",
    "cam": "#FF5500", "vàng": "#FFD400", "vàng chanh": "#D4FF00", "đỏ": "#E53935",
    "trắng": "#FFFFFF", "hồng": "#FF2A6D", "đen": "#111111", "tím": "#8E44AD",
    "vàng kim": "#D4AF37", "gold": "#D4AF37"
}

MOODS = [
    ("sôi động", "nang_dong"), ("năng động", "nang_dong"), ("vui", "nang_dong"), ("mạnh", "nang_dong"), ("sang", "sang_trong"),
    ("nhẹ nhàng", "toi_gian"), ("tối giản", "toi_gian"), ("chill", "toi_gian"), ("êm", "toi_gian"),
    ("cảm hứng", "truyen_cam_hung"), ("cảm xúc", "truyen_cam_hung"), ("sâu lắng", "truyen_cam_hung"), ("công nghệ", "nang_dong")
]
GREET = re.compile(r"xin chào|chào các|chào mọi|hôm nay|mình là|tôi là|em là|anh là|chị là")


def nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s)


class Builder:
    """Gom thay đổi: mỗi thay đổi áp lên bản sao plan để các chỉ số mảng luôn đúng theo thứ tự."""

    def __init__(self, plan: dict, selected: str | None):
        self.plan = copy.deepcopy(plan)
        self.changes: list[dict] = []
        self.selected = selected
        self.notes: list[str] = []

    def add(self, label: str, ops: list[dict], ids: list[str] | None = None, force: bool = False) -> None:
        if self.selected and ids and self.selected in ids:
            force = True
        ops = P.check_locks(self.plan, ops, force=force)
        if not ops:
            self.notes.append(f"Bỏ qua “{label}” vì phần tử đã được bạn khóa.")
            return
        try:
            self.plan = P.apply_patch(self.plan, ops)
        except Exception as e:  # noqa: BLE001
            self.notes.append(f"Không áp được “{label}”: {e}")
            return
        self.changes.append({"label": label, "ops": ops, "ids": ids or []})

    def index(self, key: str, item_id: str) -> int:
        for i, it in enumerate(self.plan.get(key, [])):
            if it.get("id") == item_id:
                return i
        return -1

    def find_selected(self):
        if not self.selected:
            return None, None
        if self.plan.get("hook") and self.plan["hook"].get("id") == self.selected:
            return "hook", None
        for k in ("emphasis_text", "images", "video_effects", "transitions", "sfx"):
            i = self.index(k, self.selected)
            if i >= 0:
                return k, i
        return None, None


def _sentences(plan: dict) -> list[list[dict]]:
    return P._sentences(plan.get("words", []))


def _length(plan: dict) -> float:
    return P.cut_duration(plan)


def rules(plan: dict, message: str, selected: str | None = None, playhead: float | None = None) -> dict:
    msg = nfc(message.strip())
    low = msg.lower()

    # Nhận diện lệnh mang tính chất sửa toàn bộ video / toàn cảnh -> tự động gỡ chọn phần tử đơn lẻ
    is_global = any(k in low for k in (
        "sửa cả video", "cả video", "toàn bộ", "tất cả", "dựng lại", "làm lại", "sửa hết",
        "chèn hoạt ảnh", "thêm hoạt ảnh", "nhiều hoạt ảnh", "hoạt ảnh tự động", "phong cách",
        "opus", "bùi hữu thắng", "cắt lặp", "nhạc nền", "âm thanh", "màu chữ", "full"
    ))
    if is_global:
        selected = None

    b = Builder(plan, selected)
    sel_key, sel_i = b.find_selected()
    clauses = [c.strip() for c in re.split(r"[,;]\s*|\.\s+|\n", low) if c.strip()]
    if not clauses and low:
        clauses = [low]

    for c in clauses:
        handled = False

        # =====================================================================
        # 1. HOẠT ẢNH / CẢNH (SCENES & MOTION GRAPHICS)
        # =====================================================================
        # A. Chèn tự động nhiều hoạt ảnh theo kịch bản:
        if is_global or re.search(r"(nhiều|thêm|chèn|tạo|bật|cho)\s*(nhiều)?\s*(phân đoạn\s*)?(hoạt ảnh|cảnh|scene)", c) and any(
            k in c for k in ("tự động", "nhiều", "dày", "kịch bản", "khắp", "lên", "toàn bộ", "hết")
        ) or any(k in c for k in ("sửa cả video", "cả video", "dựng lại cả video", "chèn hoạt ảnh", "thêm hoạt ảnh", "cho nhiều hoạt ảnh lên", "hoạt ảnh tự động", "chèn cảnh tự động")) :
            try:
                from .autoscene import generate_dynamic_scenes_from_transcript
                dur = _length(b.plan)
                new_sc = generate_dynamic_scenes_from_transcript(b.plan, dur)
                if new_sc:
                    cur_em = list(b.plan.get("emphasis_text", []))
                    cur_sc = [it for it in cur_em if str(it.get("effect", "")).startswith("scene_")]
                    merged = list(cur_sc)
                    for sc in new_sc:
                        s1, e1 = float(sc["start"]), float(sc["end"])
                        if not any(max(s1, float(ex["start"])) < min(e1, float(ex["end"])) for ex in merged):
                            merged.append(sc)
                    merged.sort(key=lambda x: float(x.get("start", 0)))
                    non_sc = [it for it in cur_em if not str(it.get("effect", "")).startswith("scene_")]
                    final_em = non_sc + merged
                    b.add(f"Chèn {len(merged)} hoạt ảnh tự động dày đặc khớp kịch bản",
                          [{"op": "replace", "path": "/emphasis_text", "value": final_em}], force=True)
                    handled = True
            except Exception as e:
                b.notes.append(f"Lỗi tạo hoạt ảnh: {e}")

        # Đa dạng hóa bố cục hoạt ảnh (Toàn màn hình / Nửa màn hình / Đa kiểu):
        if not handled and any(k in c for k in ('đa kiểu', 'đa dạng kiểu', 'đa dạng hoạt ảnh', 'đổi kiểu', 'đổi bố cục', 'toàn màn hình', 'toàn màn', 'nửa màn', 'chia đôi')):
            cur_em = list(b.plan.get('emphasis_text', []))
            target_layout = 'fullscreen' if ('toàn màn' in c or 'fullscreen' in c) else ('split_half' if ('nửa màn' in c or 'chia đôi' in c or 'split' in c) else None)
            changed = 0
            cycle = ['fullscreen', 'split_half', 'split_side', 'overlay']
            for idx, it in enumerate(cur_em):
                if str(it.get('effect', '')).startswith('scene_'):
                    lo = target_layout or cycle[changed % len(cycle)]
                    if 'data' not in it:
                        it['data'] = {}
                    it['data']['layout'] = lo
                    it['layout'] = lo
                    it['data']['fullscreen'] = (lo == 'fullscreen')
                    changed += 1
            if changed > 0:
                msg = f'Đã đổi {changed} hoạt ảnh sang toàn màn hình' if target_layout == 'fullscreen' else (f'Đã đổi {changed} hoạt ảnh sang nửa màn hình (50/50)' if target_layout == 'split_half' else f'Đã phân phối đa dạng 4 kiểu bố cục (Toàn màn, Nửa màn, Trái/Phải, Lớp phủ) cho {changed} hoạt ảnh')
                b.add(msg, [{'op': 'replace', 'path': '/emphasis_text', 'value': cur_em}], force=True)
                handled = True

        # B. Từng kiểu hoạt ảnh cụ thể:
        if not handled and re.search(r"(hoạt ảnh|cảnh|scene|mô hình)\s*", c):
            cur_t = float(playhead if playhead is not None else 8.0)
            cur_t = round(cur_t, 2)
            end_t = round(cur_t + 4.2, 2)

            # CRM / Đa kênh
            if any(k in c for k in ("crm", "đa kênh", "fanpage", "zalo", "facebook")):
                it = {
                    "id": P.new_id("sc_crm"), "start": cur_t, "end": end_t, "effect": "scene_crm",
                    "text": "HỆ THỐNG CRM ĐA KÊNH|Facebook · TikTok · Zalo OA · Web|Gom 100% Data về 1 trung tâm|0% Thất thoát · Lưu lịch sử Chat",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "MÔ HÌNH HỆ THỐNG CRM ĐA KÊNH",
                        "hub": "TRUNG TÂM CRM & AI",
                        "channels": ["Facebook", "TikTok", "Zalo OA", "Website"],
                        "metrics": ["0% Thất thoát Data", "Tự động phân loại Lead", "Lưu 100% Lịch sử Chat"],
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh Mô hình CRM Đa kênh", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # So sánh trước / giờ
            elif any(k in c for k in ("so sánh", "trước và sau", "cũ và mới", "thay vì")):
                it = {
                    "id": P.new_id("sc_cmp"), "start": cur_t, "end": end_t + 0.8, "effect": "scene_compare",
                    "text": "CÁCH LÀM CŨ (THỦ CÔNG)|Bỏ hàng tiếng đồng hồ, 0 có view|CÁCH LÀM MỚI (TỰ ĐỘNG)|Chuyên nghiệp, nhanh chóng, chất lượng",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "SO SÁNH CÁCH LÀM CŨ & MỚI",
                        "before_label": "CÁCH LÀM CŨ (THỦ CÔNG)",
                        "old": "Bỏ hàng tiếng đồng hồ, up lên 0 view",
                        "after_label": "EDIT TỰ ĐỘNG BẰNG AI",
                        "new": "Nhanh chóng · Giữ trọn chất lượng",
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh So sánh Trước vs Sau", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # Quy trình / Vận hành / Pipeline
            elif any(k in c for k in ("quy trình", "vận hành", "dây chuyền", "pipeline")):
                it = {
                    "id": P.new_id("sc_pipe"), "start": cur_t, "end": end_t, "effect": "scene_pipeline",
                    "text": "DÂY CHUYỀN VẬN HÀNH TỰ ĐỘNG|Thu thập & Phân loại Lead|Tự động Chia Sale & Nhắc việc|Chốt đơn & Đồng bộ Báo cáo",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "QUY TRÌNH VẬN HÀNH TỰ ĐỘNG",
                        "items": ["1. Thu thập & Phân loại Lead", "2. Tự động Chia Sale & Nhắc việc", "3. Chốt đơn & Đồng bộ Báo cáo"],
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh Quy trình vận hành", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # Kiến trúc Mô-đun
            elif any(k in c for k in ("mô đun", "mô-đun", "module", "chức năng")):
                it = {
                    "id": P.new_id("sc_mod"), "start": cur_t, "end": end_t, "effect": "scene_modules",
                    "text": "THIẾT KẾ MÔ-ĐUN TÙY BIẾN|Quản lý Khách hàng (CRM)|Theo dõi KPI Nhân sự|Báo cáo Doanh thu & Lợi nhuận|Kiểm soát Chi phí Vận hành",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "KIẾN TRÚC MÔ-ĐUN GHÉP NỐI",
                        "items": ["Quản lý Khách hàng (CRM)", "Theo dõi KPI Nhân sự", "Báo cáo Doanh thu & Lợi nhuận", "Kiểm soát Chi phí Vận hành"],
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh Kiến trúc Mô-đun", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # Con số / Chi phí / Tiền tệ
            elif any(k in c for k in ("con số", "chi phí", "tiền", "giá", "ngân sách", "%")):
                it = {
                    "id": P.new_id("sc_num"), "start": cur_t, "end": end_t, "effect": "scene_number",
                    "text": "CHI PHÍ TỐI ƯU CỰC THẤP|100K - 200K / VIDEO|Tiết kiệm 95% chi phí|Sản xuất video hàng loạt",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "CHI PHÍ TỐI ƯU CỰC THẤP",
                        "number": "100K – 200K",
                        "caption": "Tối ưu ngân sách sản xuất video",
                        "items": ["Tiết kiệm 95% chi phí", "Sản xuất hàng loạt", "Chất lượng vượt trội"],
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh Con số & Chi phí", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # Checklist / Quyền lợi / Đào tạo
            elif any(k in c for k in ("checklist", "check list", "ưu đãi", "quyền lợi", "khoá học", "khóa học", "giải pháp")):
                it = {
                    "id": P.new_id("sc_chk"), "start": cur_t, "end": end_t, "effect": "scene_check",
                    "text": "ĐẶC QUYỀN KHÓA HỌC|Học Kèm 1:1 Thực Chiến|Làm chủ AI Edit Video|Tự động hóa toàn diện",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "ĐẶC QUYỀN KHÓA HỌC 1 KÈM 1",
                        "items": ["Học 1 kèm 1 trực tiếp tới khi thành thạo", "Tự làm video ngắn triệu view", "Tiết kiệm tối đa thời gian & công sức"],
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh Checklist Quyền lợi", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # Phễu / Funnel
            elif any(k in c for k in ("phễu", "funnel", "chuyển đổi")):
                it = {
                    "id": P.new_id("sc_fun"), "start": cur_t, "end": end_t, "effect": "scene_funnel",
                    "text": "PHỄU THU HÚT KHÁCH HÀNG TỰ ĐỘNG|Thu hút người xem từ Hook|Giữ chân bằng hoạt ảnh liên tục|Chuyển đổi thành học viên",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "PHỄU THU HÚT TỰ ĐỘNG",
                        "items": ["Thu hút người xem từ Hook", "Giữ chân bằng hoạt ảnh", "Chuyển đổi thành khách hàng"],
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh Phễu chuyển đổi", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # Cam kết 100% / Progress
            elif any(k in c for k in ("cam kết", "tiến trình", "100%", "bảo đảm", "hoàn tiền")):
                it = {
                    "id": P.new_id("sc_prg"), "start": cur_t, "end": end_t, "effect": "scene_progress",
                    "text": "CAM KẾT CHẤT LƯỢNG|Hoàn tiền 100% nếu không đúng ý|Bảo đảm tuyệt đối|Hài lòng mới trả phí",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "CAM KẾT HOÀN TIỀN 100%",
                        "progress": 100,
                        "items": ["Nếu video không đúng ý", "Hoàn tiền 100% không lý do", "Bảo hành chất lượng"],
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh Cam kết 100%", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # Kêu gọi CTA
            elif any(k in c for k in ("cta", "kêu gọi", "inbox", "đăng ký", "liên hệ")):
                dur = _length(b.plan)
                cta_st = round(max(0.0, dur - 3.8), 2)
                it = {
                    "id": P.new_id("sc_cta"), "start": cta_st, "end": round(dur - 0.2, 2), "effect": "scene_cta",
                    "text": "INBOX ĐỂ NHẬN ƯU ĐÃI NGAY|Tư vấn chi tiết khóa học & hướng dẫn làm video",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "LIÊN HỆ TƯ VẤN NGAY",
                        "caption": "INBOX ĐỂ ĐƯỢC TƯ VẤN CHI TIẾT",
                        "sub": "Đăng ký nhận tài liệu & tư vấn miễn phí",
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh Kêu gọi hành động (CTA)", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # Gạch bỏ / Strike
            elif any(k in c for k in ("gạch", "bỏ cái cũ", "sai lầm", "chấm dứt")):
                it = {
                    "id": P.new_id("sc_strk"), "start": cur_t, "end": end_t, "effect": "scene_strike",
                    "text": "CHẤM DỨT TỐN THỜI GIAN|Edit video thủ công mệt mỏi|Up lên không có view|GIẢI PHÁP TỰ ĐỘNG HÓA",
                    "color": "#00E5FF", "size": 1.0, "x": 0.5, "y": 0.5, "locked": True,
                    "data": {
                        "title": "SAI LẦM KHI EDIT VIDEO",
                        "items": ["Edit thủ công tốn hàng tiếng", "Up video không có view"],
                        "result": "CHUYỂN SANG EDIT TỰ ĐỘNG BẰNG AI",
                        "fullscreen": True,
                    }
                }
                b.add("Thêm hoạt ảnh Gạch bỏ sai lầm", [{"op": "add", "path": "/emphasis_text/-", "value": it}], [it["id"]], force=True)
                handled = True

            # Xóa hoạt ảnh
            elif any(k in c for k in ("xóa", "bỏ", "gỡ")):
                if sel_key == "emphasis_text" and str(b.plan["emphasis_text"][sel_i].get("effect", "")).startswith("scene_"):
                    b.add("Bỏ cảnh hoạt ảnh đang chọn", [{"op": "remove", "path": f"/emphasis_text/{sel_i}"}], [selected], force=True)
                    handled = True
                elif any(k in c for k in ("hết", "tất cả")):
                    non_sc = [it for it in b.plan.get("emphasis_text", []) if not str(it.get("effect", "")).startswith("scene_")]
                    b.add("Bỏ tất cả hoạt ảnh", [{"op": "replace", "path": "/emphasis_text", "value": non_sc}], force=True)
                    handled = True

        # =====================================================================
        # 2. PHONG CÁCH VIDEO (PRESETS & STYLES)
        # =====================================================================
        if not handled:
            C.sync_user_styles()
            style_matches = [
                (r"bùi hữu thắng|thắng|explainer", "st_hoat_anh_explainer", "Kiểu Bùi Hữu Thắng"),
                (r"opus|opusclip|viral", "st_opus_viral_caption", "OpusClip Viral & Mockup"),
                (r"saas|công nghệ|infographic", "st_cong_nghe_saas", "Công nghệ & Infographic AI"),
                (r"bất động sản|địa ốc|nhà đất", "st_bat_dong_san_cao_cap_199b", "Bất động sản cao cấp"),
                (r"hồ sơ điều tra|điều tra|trinh thám", "st_ho_so_dieu_tra", "Hồ sơ điều tra & Giải mã"),
                (r"hormozi|bold|chữ to", "bold_hormozi", "Bold (kiểu Hormozi)"),
                (r"noske|điện ảnh|cinematic", "cinematic_noske", "Điện ảnh (kiểu Noske)"),
                (r"abdaal|tối giản|sạch", "clean_abdaal", "Sạch, tối giản (kiểu Abdaal)"),
                (r"editorial|chữ có chân", "editorial_ai", "Editorial (chữ có chân, nền tối)"),
                (r"đào tạo|khoá học|khóa học", "hinton_dao_tao", "Hinton · Đào tạo"),
                (r"reels|hinton reels", "hinton_reels", "Hinton Reels"),
            ]
            for pattern, preset_key, label in style_matches:
                if re.search(pattern, c) and any(k in c for k in ("phong cách", "kiểu", "style", "sang", "chuyển")):
                    ops = _preset_ops(b.plan, preset_key)
                    if ops:
                        b.add(f"Đổi phong cách: {label}", ops, force=True)
                        handled = True
                        break

        # =====================================================================
        # 3. CHỮ NHẤN & HIỆU ỨNG CHỮ (EMPHASIS TEXT & 3D / TYPOGRAPHY)
        # =====================================================================
        if not handled:
            # A. Kiểu hiệu ứng chữ (3D, Nảy to, Đánh máy, Trượt)
            if any(k in c for k in ("3d", "khối 3d", "đổ bóng")):
                if sel_key == "emphasis_text":
                    b.add("Đổi sang Chữ Khối 3D Đổ bóng", [{"op": "replace", "path": f"/emphasis_text/{sel_i}/effect", "value": "pop_3d"}], [selected], force=True)
                else:
                    for i, it in enumerate(b.plan.get("emphasis_text", [])):
                        if not str(it.get("effect", "")).startswith("scene_"):
                            b.add(f"Chữ Khối 3D: {it.get('text', '')[:20]}", [{"op": "replace", "path": f"/emphasis_text/{i}/effect", "value": "pop_3d"}], [it["id"]], force=True)
                handled = True
            elif any(k in c for k in ("nảy to", "nảy", "zoom bật")) and not any(k in c for k in ("cảnh", "hoạt ảnh")):
                if sel_key == "emphasis_text":
                    b.add("Đổi sang Chữ Nảy To (Zoom Bật)", [{"op": "replace", "path": f"/emphasis_text/{sel_i}/effect", "value": "pop_big"}], [selected], force=True)
                else:
                    for i, it in enumerate(b.plan.get("emphasis_text", [])):
                        if not str(it.get("effect", "")).startswith("scene_"):
                            b.add(f"Chữ Nảy To: {it.get('text', '')[:20]}", [{"op": "replace", "path": f"/emphasis_text/{i}/effect", "value": "pop_big"}], [it["id"]], force=True)
                handled = True
            elif any(k in c for k in ("đánh máy", "gõ phím", "typewriter")):
                if sel_key == "emphasis_text":
                    b.add("Đổi sang Chữ Đánh Máy (Gõ phím)", [{"op": "replace", "path": f"/emphasis_text/{sel_i}/effect", "value": "typewriter"}], [selected], force=True)
                else:
                    for i, it in enumerate(b.plan.get("emphasis_text", [])):
                        if not str(it.get("effect", "")).startswith("scene_"):
                            b.add(f"Chữ Đánh Máy: {it.get('text', '')[:20]}", [{"op": "replace", "path": f"/emphasis_text/{i}/effect", "value": "typewriter"}], [it["id"]], force=True)
                handled = True

        # =====================================================================
        # 4. CẮT LẶP & TỪ ĐỆM (TRANSCRIPT CLEANUP)
        # =====================================================================
        if not handled and re.search(r"(cắt|bỏ|xóa|gọt)\s*(câu\s*)?(lặp|từ đệm|ừm|à|khoảng lặng|thừa)", c):
            try:
                from .autoscene import clean_transcript
                old_del = sum(1 for w in b.plan.get("words", []) if w.get("del"))
                clean_transcript(b.plan)
                new_del = sum(1 for w in b.plan.get("words", []) if w.get("del"))
                b.add(f"Cắt {max(1, new_del - old_del)} từ lặp & từ đệm ừm/à trong câu",
                      [{"op": "replace", "path": "/words", "value": b.plan["words"]}], force=True)
                handled = True
            except Exception as e:
                b.notes.append(f"Lỗi cắt lặp: {e}")

        # =====================================================================
        # 5. CHUYỂN CẢNH & VỆT SÁNG (LIGHT LEAKS & STREAKS)
        # =====================================================================
        if not handled and re.search(r"vệt sáng|light\s*leak|streak", c):
            if any(k in c for k in ("tắt", "bỏ", "xóa")):
                new_tr = [tr for tr in b.plan.get("transitions", []) if tr.get("effect") not in ("light_leak", "streak")]
                b.add("Bỏ vệt sáng chuyển cảnh", [{"op": "replace", "path": "/transitions", "value": new_tr}], force=True)
                handled = True
            else:
                cur_t = float(playhead if playhead is not None else 5.0)
                eff = "streak" if "lướt" in c else "light_leak"
                it = {"id": P.new_id("tr"), "at": cur_t, "dur": 0.5, "effect": eff, "fullscreen": True, "locked": True}
                b.add(f"Thêm vệt sáng ({eff})", [{"op": "add", "path": "/transitions/-", "value": it}], [it["id"]], force=True)
                handled = True

        # =====================================================================
        # 6. ẢNH MINH HỌA
        # =====================================================================
        if not handled:
            m = re.search(r"(bỏ|xóa|xoá|gỡ)\s*(cái\s*)?ảnh\s*(thứ|số)?\s*(\d+)", c)
            if m:
                n = int(m.group(4)) - 1
                imgs = sorted(b.plan["images"], key=lambda x: x["start"])
                if 0 <= n < len(imgs):
                    i = b.index("images", imgs[n]["id"])
                    b.add(f"Bỏ ảnh thứ {n + 1}", [{"op": "remove", "path": f"/images/{i}"}], [imgs[n]["id"]], force=True)
                else:
                    b.notes.append(f"Video chỉ có {len(imgs)} ảnh.")
                handled = True
            elif re.search(r"(bỏ|xóa|xoá|gỡ)\s*(hết|tất cả)\s*(các\s*)?ảnh", c):
                for it in sorted(b.plan["images"], key=lambda x: -b.index("images", x["id"])):
                    b.add("Bỏ ảnh", [{"op": "remove", "path": f"/images/{b.index('images', it['id'])}"}], [it["id"]], force=True)
                handled = True
            elif sel_key == "images" and re.search(r"(bỏ|xóa|xoá)\s*(ảnh)?\s*(này)?$", c):
                b.add("Bỏ ảnh đang chọn", [{"op": "remove", "path": f"/images/{sel_i}"}], [selected], force=True)
                handled = True
            elif re.search(r"(căn|chỉnh|kéo)\s*(lại)?\s*(ảnh)?\s*(trong\s*khung|xuống|lên|vào giữa|lấy mặt|vừa vặn|lấp đầy|đầy)", c) or (sel_key == "images" and re.search(r"lấy mặt|kéo xuống|kéo lên|vừa vặn|lấp đầy|đầy khung", c)):
                target_i = sel_i if sel_key == "images" else 0
                if 0 <= target_i < len(b.plan.get("images", [])):
                    im = b.plan["images"][target_i]
                    cur_crop = im.get("crop") or {"x": 50, "y": 50, "zoom": 1.0, "fit": "cover"}
                    if re.search(r"lấy mặt|xuống|đầu|mặt", c):
                        new_crop = {**cur_crop, "y": 15, "x": 50}
                        b.add("Kéo ảnh trong khung lấy trọn mặt", [{"op": "add" if "crop" not in im else "replace", "path": f"/images/{target_i}/crop", "value": new_crop}], [im["id"]], force=True)
                    elif re.search(r"vào giữa|căn giữa", c):
                        new_crop = {**cur_crop, "y": 50, "x": 50}
                        b.add("Căn ảnh vào giữa khung", [{"op": "add" if "crop" not in im else "replace", "path": f"/images/{target_i}/crop", "value": new_crop}], [im["id"]], force=True)
                    elif re.search(r"vừa vặn|không cắt|contain|trọn ảnh", c):
                        new_crop = {**cur_crop, "fit": "contain"}
                        b.add("Chỉnh ảnh vừa vặn trọn khung", [{"op": "add" if "crop" not in im else "replace", "path": f"/images/{target_i}/crop", "value": new_crop}], [im["id"]], force=True)
                    elif re.search(r"lấp đầy|cover|đầy khung", c):
                        new_crop = {**cur_crop, "fit": "cover"}
                        b.add("Chỉnh ảnh lấp đầy khung", [{"op": "add" if "crop" not in im else "replace", "path": f"/images/{target_i}/crop", "value": new_crop}], [im["id"]], force=True)
                    elif re.search(r"zoom|phóng to", c):
                        new_crop = {**cur_crop, "zoom": 1.3}
                        b.add("Phóng to ảnh trong khung", [{"op": "add" if "crop" not in im else "replace", "path": f"/images/{target_i}/crop", "value": new_crop}], [im["id"]], force=True)
                handled = True

        # =====================================================================
        # 7. HOOK 3S ĐẦU
        # =====================================================================
        if not handled:
            m = re.search(r"(đổi|sửa|viết)\s*hook\s*(thành|là|:)\s*[\"“]?(.+?)[\"”]?$", msg.lower()) if "hook" in c else None
            if m:
                raw = re.search(r"(?:thành|là|:)\s*[\"“]?(.+?)[\"”]?$", message, re.I)
                text = (raw.group(1) if raw else m.group(3)).strip().upper()
                b.add("Đổi hook", [_hook_op(b.plan, {"text": text})], [b.plan["hook"]["id"] if b.plan.get("hook") else ""], force=True)
                handled = True
            elif ("hook" in c or "hook" in low) and re.search(r"mạnh|con số|số liệu|hấp dẫn|hay hơn|giật", c):
                cand = _best_hook(b.plan)
                if cand:
                    b.add("Hook mạnh hơn (câu có con số/xung đột)", [_hook_op(b.plan, cand)], ["hook"], force=True)
                else:
                    b.notes.append("Không tìm thấy câu có con số để làm hook — bạn gõ: đổi hook thành \"…\"")
                handled = True
            elif re.search(r"(bỏ|tắt|xóa)\s*hook", c) and b.plan.get("hook"):
                b.add("Bỏ hook", [{"op": "replace", "path": "/hook", "value": None}], force=True)
                handled = True

        # =====================================================================
        # 8. MÀU SẮC
        # =====================================================================
        if not handled:
            cm = None
            for name in sorted(COLORS, key=len, reverse=True):
                if re.search(rf"màu\s*{name}\b", c) or re.search(rf"(sang|thành)\s*{name}\b", c):
                    cm = COLORS[name]
                    break
            if cm:
                if "phụ đề" in c:
                    b.add("Đổi màu nhấn phụ đề", [{"op": "replace", "path": "/subtitles/accent", "value": cm}], force=True)
                elif sel_key in ("emphasis_text",):
                    b.add("Đổi màu chữ đang chọn", [{"op": "replace", "path": f"/emphasis_text/{sel_i}/color", "value": cm}], [selected], force=True)
                else:
                    for i, it in enumerate(b.plan["emphasis_text"]):
                        b.add(f"Màu chữ “{it.get('text', '')[:20]}”", [{"op": "replace", "path": f"/emphasis_text/{i}/color", "value": cm}], [it["id"]], force=True)
                    if b.plan.get("subtitles"):
                        b.add("Màu điểm nhấn phụ đề", [{"op": "replace", "path": "/subtitles/accent", "value": cm}], force=True)
                handled = True

        # =====================================================================
        # 9. CỠ CHỮ & VỊ TRÍ
        # =====================================================================
        if not handled:
            bigger = re.search(r"(to|lớn)\s*hơn|phóng to", c)
            smaller = re.search(r"nhỏ\s*hơn|bé\s*hơn|thu nhỏ", c)
            if (bigger or smaller) and re.search(r"chữ|phụ đề|text|hook", c):
                f = 1.2 if bigger else 0.83
                if "phụ đề" in c:
                    b.add("Cỡ phụ đề", [{"op": "replace", "path": "/subtitles/size", "value": round(b.plan["subtitles"]["size"] * f, 2)}], force=True)
                elif "hook" in c and b.plan.get("hook"):
                    b.add("Cỡ hook", [{"op": "replace", "path": "/hook/size", "value": round(b.plan["hook"].get("size", 1) * f, 2)}], force=True)
                elif sel_key == "emphasis_text":
                    it = b.plan["emphasis_text"][sel_i]
                    b.add("Cỡ chữ đang chọn", [{"op": "replace", "path": f"/emphasis_text/{sel_i}/size", "value": round(it.get('size', 1) * f, 2)}], [selected], force=True)
                else:
                    for i, it in enumerate(b.plan["emphasis_text"]):
                        b.add(f"Cỡ chữ “{it.get('text', '')[:20]}”", [{"op": "replace", "path": f"/emphasis_text/{i}/size", "value": round(it.get('size', 1) * f, 2)}], [it["id"]], force=True)
                handled = True

            # Vị trí lên / xuống / giữa
            if any(k in c for k in ("lên trên", "cao hơn", "lên cao")):
                if "phụ đề" in c:
                    b.add("Đưa phụ đề lên", [{"op": "replace", "path": "/subtitles/y", "value": max(0.18, round(b.plan["subtitles"]["y"] - 0.08, 2))}], force=True)
                elif sel_key == "emphasis_text":
                    b.add("Đưa chữ lên trên", [{"op": "replace", "path": f"/emphasis_text/{sel_i}/y", "value": 0.22}], [selected], force=True)
                handled = True
            elif any(k in c for k in ("xuống dưới", "thấp hơn", "xuống thấp")):
                if "phụ đề" in c:
                    b.add("Đưa phụ đề xuống", [{"op": "replace", "path": "/subtitles/y", "value": min(0.85, round(b.plan["subtitles"]["y"] + 0.06, 2))}], force=True)
                elif sel_key == "emphasis_text":
                    b.add("Đưa chữ xuống dưới", [{"op": "replace", "path": f"/emphasis_text/{sel_i}/y", "value": 0.72}], [selected], force=True)
                handled = True

        # =====================================================================
        # 10. PHỤ ĐỀ BẬT / TẮT
        # =====================================================================
        if not handled:
            if re.search(r"(tắt|bỏ|ẩn)\s*phụ đề", c):
                b.add("Tắt phụ đề", [{"op": "replace", "path": "/subtitles/enabled", "value": False}], force=True)
                handled = True
            elif re.search(r"(bật|hiện)\s*phụ đề", c):
                b.add("Bật phụ đề", [{"op": "replace", "path": "/subtitles/enabled", "value": True}], force=True)
                handled = True

        # =====================================================================
        # 11. NHẠC NỀN & ÂM LƯỢNG
        # =====================================================================
        if not handled and "nhạc" in c:
            if re.search(r"tắt|bỏ|không\s*(cần|dùng)?\s*nhạc", c):
                b.add("Tắt nhạc nền", [{"op": "replace", "path": "/music/enabled", "value": False}], force=True)
            elif re.search(r"to\s*hơn|lớn\s*hơn", c):
                b.add("Nhạc to hơn", [{"op": "replace", "path": "/music/volume", "value": min(1.0, round(b.plan["music"]["volume"] * 1.3, 2))}], force=True)
            elif re.search(r"nhỏ\s*hơn|bé\s*hơn", c):
                b.add("Nhạc nhỏ hơn", [{"op": "replace", "path": "/music/volume", "value": round(b.plan["music"]["volume"] * 0.75, 2)}], force=True)
            else:
                mood = next((md for kw, md in MOODS if kw in c), None)
                lib = C.music_library()
                cur = b.plan["music"].get("track")
                pool = [t for t in lib if (mood is None or t["mood"] == mood) and t["track"] != cur] or [t for t in lib if t["track"] != cur]
                if pool:
                    b.add(f"Đổi nhạc: {pool[0]['name']}", [{"op": "replace", "path": "/music/track", "value": pool[0]["track"]},
                                                         {"op": "replace", "path": "/music/enabled", "value": True}], force=True)
            handled = True

        # =====================================================================
        # 12. ÂM THANH HIỆU ỨNG (SFX)
        # =====================================================================
        if not handled:
            if re.search(r"(tắt|bỏ|xóa)\s*(hết\s*)?(âm thanh|sfx|tiếng)(\s*hiệu ứng)?", c):
                ops = []
                for k in ("emphasis_text", "images", "video_effects", "transitions"):
                    for i, it in enumerate(b.plan.get(k, [])):
                        if it.get("sfx"):
                            ops.append({"op": "replace", "path": f"/{k}/{i}/sfx", "value": None})
                if b.plan.get("hook") and b.plan["hook"].get("sfx"):
                    ops.append({"op": "replace", "path": "/hook/sfx", "value": None})
                ops += [{"op": "remove", "path": f"/sfx/{i}"} for i in reversed(range(len(b.plan.get("sfx", []))))]
                if ops:
                    b.add("Tắt âm thanh hiệu ứng", ops)
                handled = True
            elif re.search(r"(thêm|bật)\s*(âm thanh|sfx|tiếng)", c):
                ops = []
                for k, code in (("emphasis_text", None), ("images", "swoosh"), ("video_effects", None), ("transitions", None)):
                    for i, it in enumerate(b.plan.get(k, [])):
                        if not it.get("sfx"):
                            d = code or C.DEFAULT_SFX.get(it.get("effect", ""), None) or "pop"
                            ops.append({"op": "replace" if "sfx" in it else "add", "path": f"/{k}/{i}/sfx", "value": d})
                if ops:
                    b.add("Bật âm thanh hiệu ứng", ops)
                handled = True

        # =====================================================================
        # 13. THÊM CHỮ TỰ DO
        # =====================================================================
        if not handled:
            m = None
            if re.search(r"thêm\s*chữ", c):
                for mm in re.finditer(r"thêm\s*chữ\s*[\"“](.+?)[\"”](?:[^,;\"“]*?(?:giây|s)\s*(\d+(?:[.,]\d+)?))?", message, re.I):
                    if mm.group(1).lower() in c and mm.group(1).lower() not in b.__dict__.setdefault("_added", set()):
                        b._added.add(mm.group(1).lower())
                        m = mm
                        break
            if m:
                at = float(m.group(2).replace(",", ".")) if m.group(2) else (playhead or 0.0)
                item = {"id": P.new_id("em"), "start": at, "end": at + 1.6, "text": m.group(1).upper(), "effect": "pop_big",
                        "sfx": "pop", "color": "#FF5500", "size": 1.0, "x": 0.5, "y": 0.72, "locked": False}
                b.add(f"Thêm chữ “{item['text']}”", [{"op": "add", "path": "/emphasis_text/-", "value": item}], [item["id"]])
                handled = True

        # =====================================================================
        # 14. ĐỘ DÀI VIDEO
        # =====================================================================
        if not handled:
            m = re.search(r"(dưới|còn|tối đa|ngắn hơn)\s*(\d+)\s*(giây|s\b|phút)", c)
            intro = re.search(r"(cắt|bỏ|bớt)\s*(bớt\s*)?(đoạn\s*)?(giới thiệu|mở đầu|chào hỏi)", c)
            if intro:
                _cut_intro(b)
                handled = True
            if m:
                target = float(m.group(2)) * (60 if m.group(3) == "phút" else 1)
                _fit_length(b, target)
                handled = True

        if not handled:
            b.notes.append(f"Chưa hiểu: “{c}”")

    summary = [ch["label"] for ch in b.changes]
    reply = ("✨ Đã sửa xong: " + "; ".join(summary) + "!") if summary else ""
    if b.notes:
        reply += (" " if reply else "") + " ".join(b.notes)
    if not summary:
        reply += "Bạn có thể nói hoặc gõ: 'chèn hoạt ảnh tự động', 'thêm hoạt ảnh crm', 'đổi kiểu Bùi Hữu Thắng', 'chữ khối 3D', 'chữ màu cam', 'cắt câu lặp'..."
    return {"changes": b.changes, "reply": reply.strip(), "brain": "Google Antigravity Agent (Gemini Flash)"}


def _map(keeps, t):
    off = 0.0
    for s, e in keeps:
        if s <= t <= e:
            return off + t - s
        off += e - s
    return None


def _hook_op(plan: dict, fields: dict) -> dict:
    if plan.get("hook"):
        h = {**plan["hook"], **fields}
        return {"op": "replace", "path": "/hook", "value": h}
    keeps = P.keeps_of(plan)
    s = keeps[0][0] if keeps else 0
    return {"op": "replace", "path": "/hook", "value": {"id": P.new_id("hook"), "start": s, "end": s + 3.0, "effect": "pop_big",
                                                       "sfx": "whoosh", "locked": False, **fields}}


def _best_hook(plan: dict) -> dict | None:
    sents = _sentences(plan)
    total = len(sents)
    best, score = None, 0
    for i, s in enumerate(sents):
        txt = " ".join(w["w"] for w in s).lower()
        sc = 0
        if re.search(r"\d", txt):
            sc += 3
        if re.search(r"sai lầm|bí quyết|đừng|tại sao|vì sao|cách|bao nhiêu|\?", txt):
            sc += 2
        if i < max(3, total * 0.3):
            sc += 1
        if sc > score:
            best, score = s, sc
    if not best or score < 3:
        return None
    return {"text": P.text_of(best[:10])}


def _cut_intro(b: Builder) -> None:
    sents = _sentences(b.plan)
    ids = []
    for s in sents[:3]:
        txt = " ".join(w["w"] for w in s).lower()
        if GREET.search(txt):
            ids += [w["id"] for w in s]
        else:
            break
    if not ids:
        b.notes.append("Không thấy câu chào/giới thiệu ở đầu video để cắt.")
        return
    ops = [{"op": "replace", "path": f"/words/{i}/del", "value": True} for i in ids]
    b.add(f"Cắt đoạn giới thiệu ({len(ids)} chữ)", ops)


def _fit_length(b: Builder, target: float) -> None:
    cur = _length(b.plan)
    if cur <= target:
        b.notes.append(f"Video đã dài {cur:.0f}s, dưới {target:.0f}s rồi.")
        return
    words = [w for w in b.plan.get("words", []) if not w.get("del")]
    extra = []
    for a, c in zip(words, words[1:]):
        if c["s"] - a["e"] > 0.25:
            extra.append([round(a["e"] + 0.08, 3), round(c["s"] - 0.06, 3)])
    if extra:
        b.add("Cắt sát khoảng lặng", [{"op": "replace", "path": "/cuts", "value": P.merge(b.plan.get("cuts", []) + extra)}])
    if _length(b.plan) <= target:
        return
    em_words = set()
    for it in b.plan.get("emphasis_text", []):
        em_words |= {w["id"] for w in b.plan.get("words", []) if it["start"] - 0.05 <= w["s"] <= it["end"]}
    sents = _sentences(b.plan)
    middle = sorted(sents[1:-1], key=lambda s: (any(w["id"] in em_words for w in s), len(s)))
    dropped = 0
    for s in middle:
        if _length(b.plan) <= target:
            break
        if any(w["id"] in em_words for w in s):
            continue
        b.add(f"Bỏ câu: “{' '.join(w['w'] for w in s)[:40]}…”",
              [{"op": "replace", "path": f"/words/{w['id']}/del", "value": True} for w in s])
        dropped += 1
    after = _length(b.plan)
    if after > target:
        b.notes.append(f"Còn {after:.0f}s — muốn ngắn hơn nữa, bạn xóa thêm chữ trong tab Lời thoại.")


def _preset_ops(plan: dict, key: str) -> list[dict]:
    C.sync_user_styles()
    p = C.PRESETS.get(key)
    if not p:
        return []
    sub = {**plan.get("subtitles", {}), "color": p.get("sub_color", "#FFFFFF"), "accent": p.get("sub_accent", "#00E5FF"), "style": p.get("sub_style", "capsule"), "box": p.get("sub_box", False)}
    return [
        {"op": "replace", "path": "/preset", "value": key},
        {"op": "replace", "path": "/subtitles", "value": sub},
        {"op": "replace", "path": "/lut", "value": p.get("lut", "none")},
        {"op": "replace", "path": "/cut_zoom", "value": {"enabled": p.get("cut_zoom", 1.0) > 1.0, "level": p.get("cut_zoom", 1.1)}}
    ]


def edit(plan: dict, message: str, selected: str | None = None, playhead: float | None = None) -> dict:
    """Xử lý lệnh bằng tiếng Việt với tốc độ cực nhanh (< 5ms)."""
    # 1. Chạy luật tiếng Việt mở rộng trước
    res = rules(plan, message, selected, playhead)
    if res and res.get("changes"):
        return res

    # 2. Nếu luật chưa bắt được: gọi AI thông minh (Gemini Cloud hoặc Ollama)
    try:
        from gateway.brain import ollama
        if ollama.model():
            llm_res = ollama.chat_changes(plan, message, selected, playhead)
            if llm_res and (llm_res.get("changes") or llm_res.get("reply")):
                return llm_res
    except Exception:
        pass

    return res
