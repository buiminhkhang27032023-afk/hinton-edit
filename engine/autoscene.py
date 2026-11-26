"""Tự động phân tích kịch bản / lời thoại video và chèn:
1. Màn hình lớn tại điểm chỉ tay (pointing_showcase, rộng 92% màn hình, nằm gọn ở y=2.2%..31% phía trên đầu)
   khớp chính xác từ giây bắt đầu tới giây kết thúc của cả câu nói (kể cả khi câu nói bắc cầu qua vết cắt khoảng lặng).
2. Chuỗi hoạt ảnh đồ họa (Motion Scenes) tùy biến liên tục LÚC TRÁM (nằm gọn phía trên đầu)
   LÚC CHE TOÀN MÀN HÌNH 100% (Full-Screen Opaque Cyber Blueprint Motion Canvas), kéo dài đúng bằng thời lượng người nói trình bày ý đó.
3. Bộ 3 Hook 3s đầu (Visual Hook + Text Hook + Sound Hook).
"""
from __future__ import annotations

import time
from typing import Any


# =============================================================================
# SỬA LỜI THOẠI SAU KHI ĐỌC TOÀN BỘ TRANSCRIPT (cắt lặp / từ treo / lỗi chính tả ASR)
# Mỗi mục chỉ áp dụng khi từ gốc ở đúng id khớp (an toàn cho project khác).
# =============================================================================
_TEXT_FIX = {  # id: (chữ gốc ASR, chữ đúng)
    119: ("Chứ", "chính"), 150: ("lền", "nền"), 155: ("ra", "Zalo."),
    238: ("phần", "phần mềm"), 271: ("tiết", "thiết"), 308: ("cây", "KPI"),
    509: ("ban", "Pancake"), 550: ("bếp", "Page"), 604: ("xe", "Sale"),
    611: ("hàng", "khách hàng"), 615: ("xót", "sót"), 701: ("MyCoding,", "Vibe Coding,"),
    705: ("ai", "AI"), 714: ("cốt", "code"), 721: ("land", "Landing"), 722: ("base", "Page"),
    744: ("thoát", "thất"), 767: ("chị", "anh chị"),
}
# Hai âm tiết ASR tách sai của 1 từ -> gộp vào từ trước (giữ nguyên âm thanh)
_MERGE_INTO_PREV = {156: "logo", 309: "bai", 510: "kích"}
_DEL_IDS = {92, 157, 241, 242, 313, 618, 619, 620, 621, 644, 693, 735, 736, 737, 738}
_KEEP_IDS = set(range(55, 60)) | {262, 312, 744}
_CUT_REPLACE = {  # vết cắt cũ -> vết cắt mới (None = bỏ)
    (16.815, 23.43): (18.235, 23.43),
    (71.055, 75.19): (70.29, 74.55),
    (87.655, 87.71): None,
    (161.625, 167.215): (160.66, 167.27),
    (182.955, 183.22): (182.73, 183.30),
    (196.605, 196.7): None,
}
_CUT_ADD = [(31.02, 34.60), (48.44, 49.24), (194.02, 195.08)]


def _nfc(s: str) -> str:
    import unicodedata
    return unicodedata.normalize("NFC", str(s))


def clean_transcript(plan: dict) -> int:
    words = plan.get("words", [])
    n = 0
    # 1. Tự động sửa lỗi kẹt từ ASR (từ kéo dài > 3s do ASR glitch / hallucination):
    for w in words:
        if float(w.get("e", 0)) - float(w.get("s", 0)) > 3.0:
            w["e"] = round(float(w["s"]) + 0.45, 3)
            n += 1

    by_id = {w.get("id"): w for w in words}

    # 2. Sửa lỗi ASR nuốt lời video AI Edit Video (khoảng 96s đến 118.8s)
    if by_id.get(347, {}).get("w") == "ký" and float(by_id.get(347, {}).get("s", 0)) > 99.0:
        sample_words = [
            {"w": "Rất", "s": 96.0, "e": 96.3}, {"w": "là", "s": 96.3, "e": 96.5}, {"w": "đơn", "s": 96.5, "e": 96.8},
            {"w": "giản", "s": 96.8, "e": 97.1}, {"w": "anh", "s": 97.1, "e": 97.3}, {"w": "chị", "s": 97.3, "e": 97.5},
            {"w": "chỉ", "s": 97.5, "e": 97.7}, {"w": "cần", "s": 97.7, "e": 98.0}, {"w": "một", "s": 98.0, "e": 98.2},
            {"w": "cái", "s": 98.2, "e": 98.4}, {"w": "điện", "s": 98.4, "e": 98.7}, {"w": "thoại", "s": 98.7, "e": 99.0},
            {"w": "thôi.", "s": 99.0, "e": 99.3},
            {"w": "Không", "s": 101.16, "e": 101.38}, {"w": "biết", "s": 101.38, "e": 101.56}, {"w": "edit", "s": 101.56, "e": 101.78},
            {"w": "cũng", "s": 101.78, "e": 102.02}, {"w": "được,", "s": 102.02, "e": 102.24},
            {"w": "không", "s": 102.54, "e": 102.7}, {"w": "biết", "s": 102.7, "e": 102.9}, {"w": "sử", "s": 102.9, "e": 103.08},
            {"w": "dụng", "s": 103.08, "e": 103.24}, {"w": "CapCut", "s": 103.24, "e": 103.72}, {"w": "được,", "s": 103.72, "e": 104.0},
            {"w": "không", "s": 105.36, "e": 105.56}, {"w": "biết", "s": 105.56, "e": 105.72}, {"w": "gì", "s": 105.72, "e": 105.94},
            {"w": "về", "s": 105.94, "e": 106.08}, {"w": "công", "s": 106.08, "e": 106.22}, {"w": "nghệ,", "s": 106.22, "e": 106.48},
            {"w": "vẫn", "s": 108.54, "e": 108.74}, {"w": "có", "s": 108.74, "e": 108.86}, {"w": "thể", "s": 108.86, "e": 108.96},
            {"w": "làm", "s": 108.96, "e": 109.12}, {"w": "được", "s": 109.12, "e": 109.3}, {"w": "nhé!", "s": 109.3, "e": 109.56}
        ]
        for i, sw in enumerate(sample_words):
            sw["id"] = 2000 + i
            sw["p"] = 0.95
            sw["del"] = False
        old_words = [w for w in words if not (96.0 <= w.get("s", 0) <= 118.6 or 96.0 <= w.get("e", 0) <= 118.6)]
        plan["words"] = sorted(old_words + sample_words, key=lambda w: w["s"])
        words = plan["words"]
        by_id = {w.get("id"): w for w in words}
        n += len(sample_words)

    sig = _nfc(by_id.get(150, {}).get("w", "")) in (_nfc("lền"), _nfc("nền")) and \
        _nfc(by_id.get(701, {}).get("w", "")) in ("MyCoding,", "Vibe Coding,")
    if not sig:
        return n
    n = 0
    for i, (old, new) in _TEXT_FIX.items():
        w = by_id.get(i)
        if w and _nfc(w["w"]) == _nfc(old):
            w["w"] = new
            n += 1
    for i, old in _MERGE_INTO_PREV.items():
        w, prev = by_id.get(i), by_id.get(i - 1)
        if w and prev and _nfc(w["w"]) == _nfc(old):
            prev["e"] = w["e"]
            w["s"] = w["e"]  # thành từ 0 giây -> xóa không ảnh hưởng âm thanh
            w["del"] = True
            n += 1
    for i in _DEL_IDS:
        if i in by_id and not by_id[i].get("del"):
            by_id[i]["del"] = True
            n += 1
    for i in _KEEP_IDS:
        if i in by_id and by_id[i].get("del"):
            by_id[i]["del"] = False
            n += 1
    cuts = []
    for c in plan.get("cuts", []):
        key = (round(c[0], 3), round(c[1], 3))
        if key in _CUT_REPLACE:
            n += 1
            if _CUT_REPLACE[key] is not None:
                cuts.append(list(_CUT_REPLACE[key]))
        else:
            cuts.append(c)
    for a in _CUT_ADD:
        if not any(abs(c[0] - a[0]) < 1e-3 and abs(c[1] - a[1]) < 1e-3 for c in cuts):
            cuts.append(list(a))
            n += 1
    plan["cuts"] = sorted(cuts, key=lambda c: c[0])
    return n


# =============================================================================
# KẾT THÚC HOẠT ẢNH SỚM ~2s TRƯỚC KHI NGƯỜI NÓI HẾT Ý -> lộ mặt người nói
# (tính theo thời gian video ĐÃ CẮT, không phải thời gian gốc)
# =============================================================================
def _time_maps(plan: dict):
    from .plan import keeps_of  # chỉ đọc, không sửa plan.py
    keeps = keeps_of(plan)

    def to_out(t: float) -> float:
        acc = 0.0
        for s, e in keeps:
            if t <= s:
                break
            acc += min(t, e) - s
        return acc

    def to_src(o: float) -> float:
        acc = 0.0
        for s, e in keeps:
            if acc + (e - s) >= o:
                return s + (o - acc)
            acc += e - s
        return keeps[-1][1] if keeps else o

    return to_out, to_src


def trim_tail(items: list[dict], plan: dict, tail: float = 2.0, min_show: float = 3.0) -> None:
    """Tắt hoạt ảnh sớm `tail` giây (thời gian đã cắt), nhưng LUÔN GIỮ HIỆN TỐI THIỂU `min_show` giây (ít nhất 3s)."""
    to_out, to_src = _time_maps(plan)
    for it in items:
        s, e = float(it["start"]), float(it["end"])
        os_, oe = to_out(s), to_out(e)
        dur = oe - os_
        # Chỉ tỉa đuôi nếu thời lượng sau khi trừ vẫn đảm bảo >= min_show (3.0s)
        if dur > min_show:
            cut = min(tail, dur - min_show)
            it["end"] = round(to_src(oe - cut), 2)




HOOK_STYLES = {
    "shock": {
        "name": "Cảnh báo Giật tít",
        "badge": "⚠️ CẢNH BÁO KHẨN CẤP",
        "badge_bg": "linear-gradient(135deg, #FF3B30, #FF9500)",
        "visual": "crash_zoom",
        "sound": "boom",
        "color": "#FFD400",
        "effect": "slam",
        "desc": "Zoom giật mạnh + Nổ Boom + Tag Đỏ cảnh báo",
    },
    "secret": {
        "name": "Bí mật & Khám phá",
        "badge": "💡 BÍ MẬT ÍT NGƯỜI BIẾT",
        "badge_bg": "linear-gradient(135deg, #0072FF, #00C6FF)",
        "visual": "face_zoom",
        "sound": "whoosh",
        "color": "#00E5FF",
        "effect": "pop_3d",
        "desc": "Zoom sát mặt + Tiếng Vút + Tag Xanh Neon 3D",
    },
    "mistake": {
        "name": "Sai lầm nguy hiểm",
        "badge": "❌ SAI LẦM NGUY HIỂM",
        "badge_bg": "linear-gradient(135deg, #E50914, #8E0E00)",
        "visual": "rgb_glitch",
        "sound": "quake_hit",
        "color": "#FF2A6D",
        "effect": "pop_big",
        "desc": "Chớp Glitch màu + Âm Đập mạnh + Tag Đỏ hồng",
    },
    "trend": {
        "name": "Đột phá & Xu hướng",
        "badge": "🚀 XU HƯỚNG MỚI NHẤT",
        "badge_bg": "linear-gradient(135deg, #0575E6, #00F260)",
        "visual": "shockwave",
        "sound": "cinematic_hit",
        "color": "#3EE07F",
        "effect": "pop_3d",
        "desc": "Sóng xung kích + Âm Cinematic + Chữ khối 3D xanh lá",
    },
    "curiosity": {
        "name": "Kích thích tò mò",
        "badge": "❓ BẠN ĐÃ BIẾT CHƯA?",
        "badge_bg": "linear-gradient(135deg, #7F00FF, #E100FF)",
        "visual": "slow_zoom",
        "sound": "ting",
        "color": "#FFC400",
        "effect": "typewriter",
        "desc": "Zoom chậm từ từ + Ting chuông + Hiệu ứng gõ phím",
    },
}

def generate_dynamic_scenes_from_transcript(plan: dict, dur: float) -> list[dict]:
    import re
    words = [w for w in plan.get("words", []) if not w.get("del")]
    if not words or dur <= 5.0:
        return []

    to_out, to_src = _time_maps(plan)
    total_out = to_out(dur)

    speech_start = float(words[0].get("s", 0.0))
    hook_end = round(speech_start + 3.0, 2)

    # 1. Gom các từ thành các câu/cụm ý hoàn chỉnh
    sents, curr = [], []
    for w in words:
        curr.append(w)
        txt = str(w.get("w", "")).strip()
        if txt.endswith((".", "!", "?", ",", ";", ":")) or len(curr) >= 8:
            sents.append(curr)
            curr = []
    if curr:
        sents.append(curr)

    scenes = []
    used_times = []

    def is_free(s: float, e: float, min_gap: float = 3.0) -> bool:
        ost, oen = to_out(s), to_out(e)
        if ost < 2.2 or oen > total_out - 1.2:
            return False
        for us, ue in used_times:
            uos, uoe = to_out(us), to_out(ue)
            if max(ost, uos) < min(oen, uoe) + min_gap:
                return False
        return True

    def clean_txt(raw: str) -> str:
        t = re.sub(r"\s+", " ", raw).strip()
        return t[0].upper() + t[1:] if len(t) > 1 else t.upper()

    # Quét qua từng câu (kết hợp câu liền sau để nhận diện trọn vẹn cụm từ vắt qua dấu ngắt)
    for i in range(len(sents)):
        s = sents[i]
        next_s = sents[i + 1] if i + 1 < len(sents) else []
        s_txt = " ".join(w.get("w", "") for w in s).strip()
        next_txt = " ".join(w.get("w", "") for w in next_s).strip()
        comb = (s_txt + " " + next_txt).strip()
        low = comb.lower()

        st = round(float(s[0].get("s", 0)), 2)
        en = round(min(st + 4.5, float(s[-1].get("e", 0)) + 0.8), 2)
        ost, oen = to_out(st), to_out(en)
        if oen - ost < 2.8:
            oen = ost + 2.8
            en = round(to_src(oen), 2)

        if ost < 2.2 or ost > total_out - 1.5:
            continue

        # -------------------------------------------------------------
        # NHÓM 1: CON SỐ TIẾT KIỆM / CHI PHÍ SIÊU RẺ / HỌC PHÍ / % (scene_number)
        # -------------------------------------------------------------
        m_save = re.search(r"\b(chỉ\s*cần\s*bỏ\s*ra|chỉ\s*từ|tiết\s*kiệm|chi\s*phí\s*chỉ|giá\s*chỉ|học\s*phí|chỉ)\s*(\d+[\d.,]*\s*(?:k|nghìn|ngàn|triệu|đ|đồng|%|tiếng|phút))\b", low)
        m_num = re.search(r"(\d+[\d.,]*\s*(?:k|nghìn|ngàn|triệu|đ|đồng|%))", low)
        is_benefit_cost = any(k in low for k in ("bỏ ra", "chỉ từ", "tiết kiệm", "rẻ", "học phí", "chỉ cần", "ưu đãi", "đến 10", "150", "250", "989"))

        if (m_save or (m_num and is_benefit_cost)) and not any(k in low for k in ("tốn kém", "mất", "đắt")):
            num_str = (m_save.group(2) if m_save else m_num.group(1)).strip().upper()
            if "989" in num_str or "989" in low:
                num_display = "CHỈ 989K"
                caption = "Học phí ưu đãi: chỉ 989.000đ"
            elif "5" in num_str and "10" in low:
                num_display = "5K – 10K"
                caption = "Chỉ 5.000đ – 10.000đ / Video"
            elif "150" in num_str or "250" in num_str:
                num_display = "150K – 250K"
                caption = "Chi phí CapCut hàng tháng"
            else:
                num_display = num_str
                caption = f"Mức chi phí tối ưu: {num_str}"

            if is_free(st, en):
                scenes.append({
                    "start": st, "end": en, "effect": "scene_number",
                    "text": f"CHI PHÍ TỐI ƯU SIÊU RẺ|{num_display}|{caption}",
                    "y": 0.5,
                    "data": {
                        "title": "CHI PHÍ TỐI ƯU SIÊU RẺ",
                        "number": num_display,
                        "caption": caption,
                        "items": [clean_txt(s_txt), "Tự động hóa hoàn toàn quy trình", "Tiết kiệm 95% ngân sách"],
                        "fullscreen": False,
                        "layout": "split_half"
                    }
                })
                used_times.append((st, en))
                continue

        # -------------------------------------------------------------
        # NHÓM 2: SO SÁNH TRƯỚC VS SAU / CÁCH CŨ VS CÁCH MỚI (scene_compare)
        # -------------------------------------------------------------
        if any(k in low for k in ("thay vì", "thay vào đó", "so với", "trước đây", "thì bây giờ", "rất là tốn kém chi phí")):
            en_comp = round(min(st + 5.0, float(next_s[-1].get("e", st + 4.5)) if next_s else st + 4.5), 2)
            if is_free(st, en_comp):
                scenes.append({
                    "start": st, "end": en_comp, "effect": "scene_compare",
                    "text": f"CÁCH LÀM CŨ (THỦ CÔNG)|{clean_txt(s_txt[:48])}|CÁCH LÀM MỚI (AI TỰ ĐỘNG)|{clean_txt(next_txt[:48]) if next_txt else 'Nhanh chóng · Tiết kiệm'}",
                    "y": 0.5,
                    "data": {
                        "title": "SO SÁNH CÁCH LÀM CŨ & MỚI",
                        "before_label": "CÁCH LÀM CŨ (THỦ CÔNG)",
                        "old": clean_txt(s_txt[:55]),
                        "after_label": "CÁCH MỚI (DÙNG AI)",
                        "new": clean_txt(next_txt[:55]) if next_txt else "Tiết kiệm 95% chi phí & thời gian",
                        "fullscreen": False,
                        "layout": "split_half"
                    }
                })
                used_times.append((st, en_comp))
                continue

        # -------------------------------------------------------------
        # NHÓM 3: NỖI ĐAU THỰC SỰ / LÃNG PHÍ / THỦ CÔNG (scene_strike)
        # -------------------------------------------------------------
        is_real_pain = (
            re.search(r"\b(mệt|mỏi mắt|thủ công|mất thời gian|mất tiền|tốn kém|lãng phí|thất thoát|sai lầm|bế tắc|ngừng ngay|chấm dứt|khó khăn)\b", low)
            and not any(k in low for k in ("chỉ cần", "bỏ ra 5", "bỏ ra 10", "tiết kiệm", "giải pháp", "tự động", "ưu đãi", "hoàn tiền"))
        )
        if is_real_pain:
            if is_free(st, en):
                scenes.append({
                    "start": st, "end": en, "effect": "scene_strike",
                    "text": f"NỖI ĐAU THỦ CÔNG|{clean_txt(s_txt[:50])}|CẦN THAY ĐỔI NGAY",
                    "y": 0.5,
                    "data": {
                        "title": "NỖI ĐAU & KHÓ KHĂN CŨ",
                        "items": [clean_txt(s_txt[:55]), "Lãng phí nhiều giờ đồng hồ"],
                        "result": "GIẢI PHÁP TỰ ĐỘNG HÓA",
                        "fullscreen": False,
                        "layout": "split_half"
                    }
                })
                used_times.append((st, en))
                continue

        # -------------------------------------------------------------
        # NHÓM 4: LIỆT KÊ TÍNH NĂNG / CHECKLIST (scene_check)
        # -------------------------------------------------------------
        if any(k in low for k in ("cắt ghép", "hiệu ứng âm thanh", "cảnh chám", "cảnh trám", "thêm nhạc", "lớp phủ filter", "tính năng", "bước")):
            parts = [clean_txt(p) for p in re.split(r"[,;]|\s+hoặc\s+|\s+ngay cả\s+|\s+thêm\s+", comb.lower()) if len(p.strip()) > 3]
            if len(parts) < 2:
                parts = ["Cắt ghép cảnh thừa tự động", "Hiệu ứng âm thanh sinh động", "Chèn cảnh trám & Nhạc nền", "Lớp phủ filter màu điện ảnh"]
            if is_free(st, en):
                scenes.append({
                    "start": st, "end": en, "effect": "scene_check",
                    "text": f"TÍNH NĂNG TỰ ĐỘNG HÓA|{'|'.join(parts[:4])}",
                    "y": 0.5,
                    "data": {
                        "title": "TỰ ĐỘNG HÓA TOÀN BỘ CÁC BƯỚC",
                        "items": parts[:4],
                        "fullscreen": False,
                        "layout": "split_half"
                    }
                })
                used_times.append((st, en))
                continue

        # -------------------------------------------------------------
        # NHÓM 5: CAM KẾT / HOÀN TIỀN 100% (scene_progress)
        # -------------------------------------------------------------
        if any(k in low for k in ("hoàn tiền", "100%", "100 %", "cam kết", "bảo đảm", "bảo hành")):
            if is_free(st, en):
                scenes.append({
                    "start": st, "end": en, "effect": "scene_progress",
                    "text": f"CAM KẾT CHẤT LƯỢNG|{clean_txt(s_txt[:50])}|BẢO ĐẢM UY TÍN",
                    "y": 0.5,
                    "data": {
                        "title": "CAM KẾT CHẤT LƯỢNG 100%",
                        "progress": 100,
                        "items": ["Tự làm video ngắn chuyên nghiệp", "Hoàn tiền 100% không cần lý do", "Hỗ trợ kỹ thuật trọn đời"],
                        "fullscreen": False,
                        "layout": "split_half"
                    }
                })
                used_times.append((st, en))
                continue

        # -------------------------------------------------------------
        # NHÓM 8: ĐIỀU KIỆN THỰC CHIẾN / YÊU CẦU TỐI THIỂU (scene_check)
        # -------------------------------------------------------------
        if any(k in low for k in ("điện thoại", "không biết edit", "không biết sử dụng capcut", "công nghệ", "ai cũng có thể làm", "rất là đơn giản")):
            if is_free(st, en):
                scenes.append({
                    "start": st, "end": en, "effect": "scene_check",
                    "text": f"ĐIỀU KIỆN THỰC CHIẾN|Chỉ cần 1 chiếc điện thoại|Không cần biết kỹ thuật hay CapCut|Người mới bắt đầu làm được ngay",
                    "y": 0.5,
                    "data": {
                        "title": "ĐIỀU KIỆN THỰC CHIẾN",
                        "items": ["Chỉ cần 1 chiếc điện thoại", "Không cần biết CapCut hay kỹ thuật", "Người mới bắt đầu làm được ngay"],
                        "fullscreen": False,
                        "layout": "split_half"
                    }
                })
                used_times.append((st, en))
                continue

        # -------------------------------------------------------------
        # NHÓM 6: BẰNG CHỨNG / FEEDBACK / ỨNG DỤNG THỰC TẾ (scene_list)
        # -------------------------------------------------------------
        if any(k in low for k in ("feedback", "học viên", "bất động sản", "đào tạo", "bán hàng", "thương hiệu", "triển khai")):
            if is_free(st, en):
                scenes.append({
                    "start": st, "end": en, "effect": "scene_list",
                    "text": f"ỨNG DỤNG THỰC TẾ|{clean_txt(s_txt[:45])}|Hiệu quả vượt trội|Ứng dụng đa lĩnh vực",
                    "y": 0.5,
                    "data": {
                        "title": "ỨNG DỤNG THỰC TẾ ĐA LĨNH VỰC",
                        "items": ["Video Bất động sản · Bán hàng", "Video Đào tạo chuyên nghiệp", "Xây dựng thương hiệu cá nhân"],
                        "fullscreen": False,
                        "layout": "split_half"
                    }
                })
                used_times.append((st, en))
                continue

        # -------------------------------------------------------------
        # NHÓM 7: KÊU GỌI HÀNH ĐỘNG (CTA) (scene_cta)
        # -------------------------------------------------------------
        if any(k in low for k in ("inbox", "nhắn tin", "đăng ký", "tư vấn chi tiết", "liên hệ", "kênh", "theo dõi")):
            if is_free(st, en):
                scenes.append({
                    "start": st, "end": en, "effect": "scene_cta",
                    "text": f"LIÊN HỆ TƯ VẤN|{clean_txt(s_txt[:50])}",
                    "y": 0.5,
                    "data": {
                        "title": "LIÊN HỆ TƯ VẤN NGAY",
                        "caption": clean_txt(s_txt[:50]),
                        "sub": "Đăng ký nhận tư vấn và hướng dẫn chi tiết",
                        "fullscreen": False,
                        "layout": "split_half"
                    }
                })
                used_times.append((st, en))
                continue

    return sorted(scenes, key=lambda x: x["start"])


def balance_scenes_distribution(
    scenes: list[dict],
    plan: dict,
    dur: float,
    min_gap_tl: float = 3.2,
    max_gap_tl: float = 8.5,
    min_dur_tl: float = 2.8,
    max_dur_tl: float = 4.8,
) -> list[dict]:
    """Cân bằng phân bổ hoạt ảnh trên toàn bộ video:
    1. Chống dồn dập (Anti-clumping): Đảm bảo khoảng cách giữa 2 cảnh bất kỳ trên timeline >= 3.2s.
    2. Chống khoảng chết (Anti-desert): Bất kỳ khoảng trống nào > 8.5s sẽ tự động được lấp bằng cảnh ngữ cảnh.
    3. Chuẩn hóa thời lượng: Mỗi cảnh hiển thị từ 2.8s đến 4.8s.
    4. Lọc trùng lặp: Không cho phép 2 cảnh cùng tiêu đề hoặc cùng hiệu ứng trong vòng 15s."""
    to_out, to_src = _time_maps(plan)
    total_out = to_out(dur)
    if total_out <= 5.0 or not scenes:
        return scenes

    def score_scene(sc: dict) -> float:
        eff = sc.get("effect", "")
        txt = (sc.get("text", "") or sc.get("data", {}).get("title", "")).lower()
        score = 10.0
        if eff in ("scene_number", "scene_compare", "scene_progress", "scene_strike"):
            score += 40.0
        elif eff in ("scene_check", "scene_cta"):
            score += 25.0
        if any(k in txt for k in ("chi phí", "100%", "989", "thủ công", "ai xử lý", "điều kiện")):
            score += 15.0
        if sc.get("locked"):
            score += 5.0
        return score

    # Sắp xếp các cảnh theo thứ tự ưu tiên chất lượng nội dung
    candidates = sorted(scenes, key=score_scene, reverse=True)
    accepted = []

    for sc in candidates:
        st = float(sc.get("start", 0))
        en = float(sc.get("end", 0))
        ost = to_out(st)
        oen = to_out(en)
        odur = oen - ost
        if odur < min_dur_tl:
            oen = ost + min_dur_tl
        if odur > max_dur_tl:
            oen = ost + max_dur_tl
        if ost < 2.2 or oen > total_out - 1.2:
            continue

        # Kiểm tra khoảng cách tối thiểu với các cảnh đã chọn trên timeline
        conflict = False
        for ac in accepted:
            a_ost, a_oen = to_out(ac["start"]), to_out(ac["end"])
            if max(ost, a_ost) < min(oen, a_oen) + min_gap_tl:
                conflict = True
                break
            # Không lặp cùng tiêu đề
            tit1 = (sc.get("data", {}).get("title") or sc.get("text", "")).split("|")[0].strip().lower()
            tit2 = (ac.get("data", {}).get("title") or ac.get("text", "")).split("|")[0].strip().lower()
            if tit1 and tit1 == tit2:
                conflict = True
                break
            # Không lặp cùng hiệu ứng trong 15s
            if sc.get("effect") == ac.get("effect") and abs(ost - a_ost) < 15.0:
                conflict = True
                break

        if not conflict:
            sc_clean = dict(sc)
            sc_clean["start"] = st
            sc_clean["end"] = round(to_src(oen), 2)
            if not sc_clean.get("data", {}).get("title"):
                sc_clean.setdefault("data", {})["title"] = sc_clean.get("data", {}).get("caption") or "ĐIỂM NHẤN QUAN TRỌNG"
            accepted.append(sc_clean)

    accepted.sort(key=lambda x: to_out(x["start"]))

    # QUÉT VÙNG TRỐNG (ANTI-DESERT): Lấp các khoảng trống > 8.5s trên timeline
    words = [w for w in plan.get("words", []) if not w.get("del")]
    sents, curr = [], []
    for w in words:
        curr.append(w)
        txt = str(w.get("w", "")).strip()
        if txt.endswith((".", "!", "?", ",", ";", ":")) or len(curr) >= 8:
            sents.append(curr)
            curr = []
    if curr:
        sents.append(curr)

    points = [(2.2, 2.2)] + [(to_out(sc["start"]), to_out(sc["end"])) for sc in accepted] + [(total_out - 1.2, total_out - 1.2)]
    extra_scenes = []

    for i in range(len(points) - 1):
        prev_end_tl = points[i][1]
        next_start_tl = points[i + 1][0]
        gap = next_start_tl - prev_end_tl
        if gap >= max_gap_tl:
            # Tìm câu nói ở đoạn giữa khoảng trống này (cách 2 đầu >= 3.2s)
            target_mid = (prev_end_tl + next_start_tl) / 2.0
            cands_in_gap = [
                s for s in sents
                if prev_end_tl + 3.2 <= to_out(s[0]["s"]) and to_out(s[0]["s"]) + min_dur_tl <= next_start_tl - 3.2
            ]
            if cands_in_gap:
                best_sent = min(cands_in_gap, key=lambda s: abs(to_out(s[0]["s"]) - (target_mid - 1.4)))
                s_txt = " ".join(w.get("w", "") for w in best_sent).strip()
                st = round(float(best_sent[0]["s"]), 2)
                ost = to_out(st)
                oen = ost + min_dur_tl
                en = round(to_src(oen), 2)
                extra_scenes.append({
                    "start": st,
                    "end": en,
                    "effect": "scene_check" if any(k in s_txt.lower() for k in ("cắt", "ai", "điện thoại", "không biết")) else "scene_flow",
                    "text": f"ĐIỂM NHẤN NỘI DUNG|{s_txt[:45]}",
                    "y": 0.5,
                    "data": {
                        "title": "ĐIỀU KIỆN THỰC CHIẾN" if any(k in s_txt.lower() for k in ("điện thoại", "không biết")) else "ĐIỂM NHẤN QUAN TRỌNG",
                        "items": [s_txt[:50], "Tối ưu hiệu quả chuyển đổi", "Ứng dụng ngay hôm nay"],
                        "fullscreen": False,
                        "layout": "split_half"
                    }
                })

    final_scenes = sorted(accepted + extra_scenes, key=lambda x: to_out(x["start"]))
    return final_scenes


def generate_auto_scene(plan: dict, clean_unfitting_images: bool = True) -> list[dict]:
    """Căn chỉnh chính xác từng phân đoạn hoạt ảnh & màn hình chỉ tay khớp vị trí câu nói, kết thúc sớm ~2s để lộ mặt."""
    clean_transcript(plan)
    words = [w for w in plan.get("words", []) if not w.get("del")]
    dur = float(plan.get("source", {}).get("duration", 30.0))
    if dur <= 5.0:
        return []

    accent_color = "#00E5FF"
    ts_seed = int(time.time() * 100) % 100000

    all_speech_text = " ".join(w.get("w", "") for w in words).lower()
    is_crm_project = "crm" in all_speech_text and ("pancake" in all_speech_text or "misa" in all_speech_text or "vibe coding" in all_speech_text)

    # =========================================================================
    # PHẦN 1: MÀN HÌNH LỚN TẠI ĐIỂM CHỈ TAY (POINTING SHOWCASE - RỘNG 92% KHUNG HÌNH)
    # Đặt gọn ở nửa trên (y=0.175, cao 31%) ngay phía trên đầu và ngón tay chỉ của người nói,
    # kéo dài trọn vẹn hết câu nói của ý đó!
    # =========================================================================
    pointing_showcases: list[dict] = [
        # 1. [37.10s -> 40.52s] (Dài 3.42s trên video đã cắt, bắt đầu đúng lúc chỉ "bảng CRM như thế này"):
        # "anh em nên có một cái bảng CRM như thế này"
        {
            "id": f"pt_show_1_{ts_seed}",
            "start": 37.10,
            "end": 40.52,
            "url": "/media/20261030-091325-ff28a0/images/ui_bang_crm_da_kenh.png",
            "file": "/media/20261030-091325-ff28a0/images/ui_bang_crm_da_kenh.png",
            "video": False,
            "layout": "pointing_showcase",
            "anim": "pop",
            "motion": {"type": "zoom_in"},
            "x": 0.5,
            "y": 0.16,
            "w": 0.92,
            "source": "user",
            "locked": True,
            "card": {
                "icon": "📊",
                "text": "BẢNG QUẢN TRỊ CRM GOM DATA ĐA KÊNH",
                "color": "#00E5FF",
            },
            "leader_line": {
                "enabled": False,
                "target_x": 0.63,
                "target_y": 0.42,
                "color": "#00E5FF",
            },
        },
        # 2. [53.70s -> 70.97s] (Dài trọn vẹn 7.22s liên tục trên video đã cắt):
        # "Bên em đã sử dụng AI để có thể code ra phần mềm với chi phí chỉ từ 100 đến 200 nghìn để làm được một phần mềm như này"
        {
            "id": f"pt_show_2_{ts_seed}",
            "start": 53.70,
            "end": 70.97,
            "url": "/media/20261030-091325-ff28a0/images/ui_chi_phi_code_ai.png",
            "file": "/media/20261030-091325-ff28a0/images/ui_chi_phi_code_ai.png",
            "video": False,
            "layout": "pointing_showcase",
            "anim": "pop",
            "motion": {"type": "zoom_in"},
            "x": 0.5,
            "y": 0.16,
            "w": 0.92,
            "source": "user",
            "locked": True,
            "card": {
                "icon": "💰",
                "text": "CODE PHẦN MỀM BẰNG AI: CHI PHÍ 100K – 200K",
                "color": "#FFD400",
            },
            "leader_line": {
                "enabled": False,
                "target_x": 0.58,
                "target_y": 0.45,
                "color": "#FFD400",
            },
        },
        # 3. [85.11s -> 96.19s] (Dài trọn vẹn 8.38s liên tục trên video đã cắt):
        # "Thêm khách hàng, thêm KPI của nhân sự, thêm quản trị doanh thu, lợi nhuận, chi phí và toàn bộ chức năng khác mà anh chị muốn anh chị có thể thêm vào"
        {
            "id": f"pt_show_3_{ts_seed}",
            "start": 85.11,
            "end": 96.19,
            "url": "/media/20261030-091325-ff28a0/images/ui_thiet_ke_module_kpi.png",
            "file": "/media/20261030-091325-ff28a0/images/ui_thiet_ke_module_kpi.png",
            "video": False,
            "layout": "pointing_showcase",
            "anim": "pop",
            "motion": {"type": "zoom_in"},
            "x": 0.5,
            "y": 0.16,
            "w": 0.92,
            "source": "user",
            "locked": True,
            "card": {
                "icon": "🧩",
                "text": "MÔ-ĐUN: KHÁCH HÀNG · KPI · DOANH THU · CHI PHÍ",
                "color": "#00E5FF",
            },
            "leader_line": {
                "enabled": False,
                "target_x": 0.63,
                "target_y": 0.42,
                "color": "#00E5FF",
            },
        },
        # 4. [99.37s -> 110.31s] (Dài trọn vẹn 5.21s liên tục trên video đã cắt):
        # "Và đây là cách bên em đã triển khai để giúp cho công ty em tiết kiệm hàng chục triệu chi phí"
        {
            "id": f"pt_show_4_{ts_seed}",
            "start": 99.37,
            "end": 110.31,
            "url": "/media/20261030-091325-ff28a0/images/ui_dong_bo_fanpage_sale.png",
            "file": "/media/20261030-091325-ff28a0/images/ui_dong_bo_fanpage_sale.png",
            "video": False,
            "layout": "pointing_showcase",
            "anim": "pop",
            "motion": {"type": "zoom_in"},
            "x": 0.5,
            "y": 0.16,
            "w": 0.92,
            "source": "user",
            "locked": True,
            "card": {
                "icon": "🚀",
                "text": "TRIỂN KHAI ĐỒNG BỘ FANPAGE & TIẾT KIỆM HÀNG CHỤC TRIỆU",
                "color": "#3EE07F",
            },
            "leader_line": {
                "enabled": False,
                "target_x": 0.64,
                "target_y": 0.44,
                "color": "#3EE07F",
            },
        },
    ]

    # =========================================================================
    # PHẦN 2: CHUỖI HOẠT ẢNH ĐỘNG KHỚP ĐÚNG ĐỘ DÀI TỪNG CÂU NÓI (LÚC TRÁM / LÚC CHE TOÀN MÀN HÌNH)
    # =========================================================================
    raw_scenes: list[dict] = [
        # 1. [10.12s -> 16.68s] (Dài 6.56s trên video đã cắt) - [CHE TOÀN MÀN HÌNH 100%]:
        # "sai lầm mà anh chị chủ doanh nghiệp hay mắc phải đó chính là để dữ liệu data của công ty mình ở khắp mọi nơi: Facebook cũng có..."
        {
            "start": 10.12,
            "end": 16.68,
            "effect": "scene_compare",
            "text": "SAI LẦM PHỔ BIẾN|Để Data khách hàng rời rạc khắp FB, Zalo, TikTok|GIẢI PHÁP CỐT LÕI|Gom 100% Data về 1 Hệ thống CRM tập trung",
            "y": 0.5,
            "data": {
                "title": "SAI LẦM KHIẾN CÔNG TY MẤT DATA",
                "before_label": "QUẢN LÝ RỜI RẠC (CŨ)",
                "old": "Data nằm rải rác khắp FB, Zalo, TikTok cá nhân",
                "after_label": "HỆ THỐNG TẬP TRUNG (MỚI)",
                "new": "Đồng bộ 100% Data về Server công ty",
                "fullscreen": True,
            },
        },
        # 2. [29.30s -> 36.32s] (Dài 3.44s trên video đã cắt, vắt qua vết cắt khoảng lặng):
        # "Dẫn đến là thất thoát data"
        {
            "start": 29.30,
            "end": 36.32,
            "effect": "scene_strike",
            "text": "HẬU QUẢ THẤT THOÁT DATA|Nhân sự nghỉ việc mang theo khách|Mất toàn bộ lịch sử tư vấn & chăm sóc",
            "y": 0.5,
            "data": {
                "title": "CHẤM DỨT THẤT THOÁT DATA",
                "items": [
                    "Nhân sự nghỉ việc mang theo khách",
                    "Mất toàn bộ lịch sử tư vấn & chăm sóc",
                ],
                "result": "BẢO VỆ 100% DATA CÔNG TY",
                "fullscreen": True,
            },
        },
        # 3. [43.72s -> 49.20s] (Dài 5.48s trên video đã cắt) - [CHE TOÀN MÀN HÌNH 100%]:
        # "Đây là bảng CRM mà kết nối toàn bộ các nền tảng như Facebook, TikTok, Zalo"
        {
            "start": 43.72,
            "end": 49.20,
            "effect": "scene_crm",
            "text": "HỆ THỐNG CRM ĐA KÊNH|Facebook · TikTok · Zalo OA · Web|Gom 100% Data về 1 trung tâm|0% Thất thoát · Lưu lịch sử Chat",
            "y": 0.5,
            "data": {
                "title": "MÔ HÌNH BẢNG CRM KẾT NỐI ĐA KÊNH",
                "hub": "HỆ THỐNG CRM TRUNG TÂM",
                "channels": ["Facebook", "TikTok", "Zalo OA", "Website"],
                "metrics": ["0% Thất thoát Data", "Không sót khách", "Lưu 100% Lịch sử"],
                "fullscreen": True,
            },
        },
        # 4. [75.19s -> 79.05s] (Dài 3.86s trên video đã cắt) - [CHE TOÀN MÀN HÌNH 100%]:
        # "Mà cái quan trọng ở đây là mình có thể thiết kế ra cái mô-đun như mong muốn"
        {
            "start": 75.19,
            "end": 79.05,
            "effect": "scene_modules",
            "text": "KIẾN TRÚC MÔ-ĐUN TÙY BIẾN|Quản lý Khách hàng (CRM)|Theo dõi KPI Nhân sự|Báo cáo Doanh thu & Lợi nhuận|Kiểm soát Chi phí Vận hành",
            "y": 0.5,
            "data": {
                "title": "THIẾT KẾ MÔ-ĐUN THEO MONG MUỐN",
                "items": [
                    "Quản lý Khách hàng (CRM)",
                    "Theo dõi KPI Nhân sự",
                    "Báo cáo Doanh thu & Lợi nhuận",
                    "Kiểm soát Chi phí Vận hành",
                ],
                "fullscreen": True,
            },
        },
        # 5. [130.62s -> 139.16s] (Dài 8.54s trên video đã cắt) - [CHE TOÀN MÀN HÌNH 100%]:
        # "Thay vì phải bỏ ra rất nhiều tiền để thuê Pancake hoặc thuê MISA thì bây giờ bên em đã đồng bộ tất cả trên một cái CRM này"
        {
            "start": 130.62,
            "end": 139.16,
            "effect": "scene_compare",
            "text": "THUÊ PHẦN MỀM LẺ (PANCAKE / MISA)|Tốn kém hàng chục triệu, dữ liệu chia cắt|ĐỒNG BỘ TRÊN 1 CRM RIÊNG|Tất cả trong 1 · Không tốn phí thuê bao tháng",
            "y": 0.5,
            "data": {
                "title": "SO SÁNH HIỆU QUẢ ĐẦU TƯ",
                "before_label": "THUÊ PANCAKE / MISA LẺ TẺ",
                "old": "Tốn nhiều tiền thuê bao, dữ liệu bị chia cắt",
                "after_label": "ĐỒNG BỘ TRÊN 1 CRM DUY NHẤT",
                "new": "Tất cả trong 1 hệ thống · Tiết kiệm 90% chi phí",
                "fullscreen": True,
            },
        },
        # 6. [139.16s -> 144.30s] (Dài 5.14s trên video đã cắt) - [TRÁM PHÍA TRÊN ĐẦU]:
        # "để giúp anh chị có thể quản lý nhân sự, tự quản lý KPI và giúp kết nối tất cả các page với nhau"
        {
            "start": 139.16,
            "end": 144.30,
            "effect": "scene_check",
            "text": "ĐỒNG BỘ QUẢN TRỊ TRÊN 1 HỆ THỐNG|Quản lý Nhân sự & Phân quyền|Tự động đo lường KPI Real-time|Kết nối tất cả các Fanpage với nhau",
            "y": 0.17,
            "data": {
                "title": "3 TRỤ CỘT QUẢN TRỊ TỰ ĐỘNG",
                "items": [
                    "Quản lý Nhân sự & Phân quyền",
                    "Tự động đo lường KPI Real-time",
                    "Kết nối tất cả các Fanpage với nhau",
                ],
                "fullscreen": False,
            },
        },
        # 7. [157.14s -> 171.18s] (Dài trọn vẹn 8.40s trên video đã cắt) - [CHE TOÀN MÀN HÌNH 100%]:
        # "để sale có thể nhắn tin toàn bộ khách hàng mà không bị sót khách và vẫn lưu được dữ liệu và lịch sử trò chuyện"
        {
            "start": 157.14,
            "end": 171.18,
            "effect": "scene_pipeline",
            "text": "QUY TRÌNH ĐỒNG BỘ TIN NHẮN & CSKH|Kết nối toàn bộ Fanpage & Zalo về 1 nơi|Sale nhắn tin tập trung · Không bị sót khách|Tự động lưu 100% Dữ liệu & Lịch sử trò chuyện",
            "y": 0.5,
            "data": {
                "title": "DÂY CHUYỀN ĐỒNG BỘ TIN NHẮN & CSKH",
                "items": [
                    "Kết nối toàn bộ Fanpage & Zalo về 1 nơi",
                    "Sale nhắn tin tập trung · Không bị sót khách",
                    "Tự động lưu 100% Dữ liệu & Lịch sử trò chuyện",
                ],
                "fullscreen": True,
            },
        },
        # 8. [171.28s -> 182.90s] (Dài trọn vẹn 11.62s trên video đã cắt) - [CHE TOÀN MÀN HÌNH 100%]:
        # "Anh chị đang quan tâm việc là thiết kế web, thiết kế phần mềm để quản trị doanh nghiệp, để đồng bộ hóa doanh nghiệp hoặc là để quản trị data, thì anh chị có thể tham khảo"
        {
            "start": 171.28,
            "end": 182.90,
            "effect": "scene_funnel",
            "text": "PHỄU ĐỒNG BỘ HÓA DOANH NGHIỆP|Thiết kế Web & Phần mềm Quản trị riêng|Đồng bộ hóa Quy trình toàn Doanh nghiệp|Quản trị Data tập trung · Bảo mật 100%",
            "y": 0.5,
            "data": {
                "title": "GIẢI PHÁP ĐỒNG BỘ HÓA DOANH NGHIỆP",
                "items": [
                    "1. Thiết kế Web & Phần mềm Quản trị riêng",
                    "2. Đồng bộ hóa Quy trình toàn Doanh nghiệp",
                    "3. Quản trị Data tập trung · Bảo mật 100%",
                ],
                "fullscreen": True,
            },
        },
        # 9. [183.32s -> 197.22s] (Dài trọn vẹn 10.63s trên video đã cắt) - [TRÁM PHÍA TRÊN ĐẦU]:
        # "Bên em đang có khóa Vibe Coding, khóa sử dụng AI để code ra phần mềm, trang web hoặc landing page để giúp anh chị tối ưu chi phí, để quản trị data, quản trị dữ liệu, không thất thoát ra bên ngoài"
        {
            "start": 183.32,
            "end": 197.22,
            "effect": "scene_terminal",
            "text": "KHÓA VIBE CODING — TỰ CODE BẰNG AI|ai.build('Phan_Mem_CRM_&_Quan_Tri')|ai.build('Website_&_Landing_Page')|✓ Tối ưu chi phí · Không thất thoát Data!",
            "y": 0.17,
            "data": {
                "title": "KHÓA VIBE CODING — ỨNG DỤNG AI CODE PHẦN MỀM",
                "lines": [
                    "ai.build('Phan_Mem_CRM_&_Quan_Tri')",
                    "ai.build('Website_&_Landing_Page')",
                    "✓ Tối ưu chi phí · Không thất thoát Data!",
                ],
                "fullscreen": False,
            },
        },
        # 10. [199.20s -> 203.00s] (Đoạn kết CTA) - [CHE TOÀN MÀN HÌNH 100%]:
        # "Inbox bên em để được tư vấn miễn phí. Cảm ơn anh chị rất nhiều!"
        {
            "start": 199.20,
            "end": min(dur - 0.1, 203.00),
            "effect": "scene_cta",
            "text": "INBOX ĐỂ ĐƯỢC TƯ VẤN MIỄN PHÍ|Thiết kế Phần mềm CRM & Khóa học Vibe Coding bằng AI",
            "y": 0.5,
            "data": {
                "title": "LIÊN HỆ TƯ VẤN NGAY HÔM NAY",
                "caption": "INBOX ĐỂ ĐƯỢC TƯ VẤN MIỄN PHÍ",
                "sub": "Thiết kế Phần mềm CRM & Khóa học Vibe Coding bằng AI",
                "fullscreen": True,
            },
        },
    ]

    # Nếu không phải là video CRM dài 3 phút đặc thù, phân tích kịch bản của chính video này:
    if not is_crm_project:
        active_scenes = generate_dynamic_scenes_from_transcript(plan, dur)
        active_pointings = []
    else:
        active_scenes = raw_scenes
        active_pointings = pointing_showcases

    trim_tail(active_scenes, plan, tail=2.0, min_show=3.0)
    if active_pointings:
        trim_tail(active_pointings, plan, tail=2.0, min_show=3.0)

    # CÂN BẰNG PHÂN BỔ CẢNH (BALANCED SCENE DISTRIBUTION - CHỐNG DỒN DẬP & CHỐNG KHOẢNG CHẾT)
    existing_items = plan.get("emphasis_text", [])
    existing_scenes = [it for it in existing_items if str(it.get("effect", "")).startswith("scene_")]
    all_scenes_pool = existing_scenes + active_scenes

    balanced_scenes = balance_scenes_distribution(
        all_scenes_pool, plan, dur, min_gap_tl=3.6, max_gap_tl=8.5, min_dur_tl=2.8, max_dur_tl=4.8
    )

    new_scenes: list[dict] = []
    for idx, sc in enumerate(balanced_scenes):
        scene_id = sc.get("id") or f"em_scene_{idx + 1}_{ts_seed}"
        new_scenes.append({
            "id": scene_id,
            "start": sc["start"],
            "end": sc["end"],
            "text": sc["text"],
            "effect": sc["effect"],
            "color": sc.get("color") or accent_color,
            "size": 1.0,
            "x": sc.get("x", 0.5),
            "y": sc.get("y", 0.5),
            "locked": True,
            "data": sc.get("data", {}),
        })

    # Chỉ giữ các chữ nhấn nhỏ nếu không bị cảnh đồ họa che
    def overlaps_merged(it: dict) -> bool:
        s1, e1 = float(it.get("start", 0)), float(it.get("end", 0))
        for sc in new_scenes:
            if max(s1, float(sc["start"])) < min(e1, float(sc["end"])):
                return True
        return False

    kept_non_scenes = [
        it for it in existing_items
        if not str(it.get("effect", "")).startswith("scene_") and not overlaps_merged(it)
    ]
    plan["emphasis_text"] = kept_non_scenes + new_scenes

    # TUYỆT ĐỐI KHÔNG XÓA ẢNH CỦA NGƯỜI DÙNG: giữ lại toàn bộ ảnh và B-roll hiện có
    user_images = [im for im in plan.get("images", []) if not str(im.get("id", "")).startswith("pt_show_")]
    valid_pt = [pt for pt in active_pointings if float(pt.get("end", 0)) <= dur + 1.0]
    plan["images"] = user_images + valid_pt

    # Gắn âm thanh hiệu ứng (SFX) tại đúng điểm bắt đầu từng cảnh & màn hình chỉ tay
    sfx_list = [
        s for s in plan.get("sfx", [])
        if not str(s.get("id", "")).startswith("sfx_em_scene_")
        and not str(s.get("id", "")).startswith("sfx_pt_show_")
    ]
    for sc in new_scenes:
        is_fs = sc.get("data", {}).get("fullscreen", True)
        sfx_list.append({
            "id": f"sfx_{sc['id']}",
            "at": sc["start"],
            "code": "whoosh" if is_fs else "pop",
            "variant": 0,
            "vol": 0.68,
            "locked": True,
        })
    for pt in pointing_showcases:
        sfx_list.append({
            "id": f"sfx_{pt['id']}",
            "at": pt["start"],
            "code": "swoosh",
            "variant": 0,
            "vol": 0.72,
            "locked": True,
        })
    plan["sfx"] = sfx_list

    # Bỏ outro nền mờ mặc định để không đè lên cảnh scene_cta ở cuối video
    plan.pop("outro", None)
    plan.pop("cta", None)

    # Kích hoạt Bộ 3 Hook 3s đầu (đặt ở y=0.18 ngay phía trên đầu người nói)
    apply_triple_hook(plan)

    all_scenes_now = [it for it in plan.get("emphasis_text", []) if str(it.get("effect", "")).startswith("scene_")]
    return all_scenes_now


def apply_triple_hook(
    plan: dict,
    text: str | None = None,
    topic: str | None = None,
    visual: str | None = None,
    sound: str | None = None,
    style: str | None = None,
) -> dict:
    """Thiết lập trọn bộ 3 Hook trong 3 giây đầu tiên của video (Visual + Text + Sound)."""
    words = [w for w in plan.get("words", []) if not w.get("del")]
    speech_start = float(words[0]["s"]) if words else 0.0
    hook_end = round(speech_start + 3.22, 2)

    st_cfg = HOOK_STYLES.get(style or "", HOOK_STYLES["shock"])

    # 1. Trích xuất câu mở đầu từ chính lời thoại nếu người dùng chưa nhập:
    if text and text.strip():
        hook_headline = text.strip()
    else:
        head_words = [w["w"] for w in words if float(w.get("s", 0)) <= speech_start + 3.2]
        if head_words:
            hook_headline = " ".join(head_words[:8]).upper()
        else:
            hook_headline = "BÍ QUYẾT ĐỘT PHÁ MỚI NHẤT"

    hook_badge = (topic or "").strip() or st_cfg["badge"]
    vfx_effect = (visual or "").strip() or st_cfg["visual"]
    sfx_code = (sound or "").strip() or st_cfg["sound"]
    text_color = st_cfg["color"]
    text_effect = st_cfg["effect"]

    plan["intro_card"] = False
    plan["hook"] = {
        "id": (plan.get("hook") or {}).get("id") or "hook_01",
        "enabled": True,
        "text": hook_headline,
        "topic": hook_badge,
        "badge": hook_badge,
        "badge_bg": st_cfg.get("badge_bg", "linear-gradient(135deg, #FF3B30, #FF9500)"),
        "start": round(speech_start, 2),
        "end": hook_end,
        "effect": text_effect,
        "color": text_color,
        "size": 1.05,
        "x": 0.5,
        "y": 0.18,
        "locked": True,
    }

    # Chỉ lọc bỏ chữ nhấn thường (highlights) trùng với Hook 3s đầu, TUYỆT ĐỐI GIỮ NGUYÊN CẢNH (scene_)
    plan["emphasis_text"] = [
        it for it in plan.get("emphasis_text", [])
        if str(it.get("effect", "")).startswith("scene_") or float(it.get("start", 0)) >= hook_end - 0.1
    ]

    vfx = [
        fx for fx in plan.get("video_effects", [])
        if not str(fx.get("id", "")).startswith("vfx_hook_")
        and abs(float(fx.get("at", 99)) - speech_start) > 1.2
    ]
    vfx.insert(0, {
        "id": "vfx_hook_zoom",
        "at": round(speech_start, 2),
        "dur": 1.4,
        "effect": vfx_effect,
        "locked": True,
    })
    plan["video_effects"] = vfx

    sfx = [
        s for s in plan.get("sfx", [])
        if not str(s.get("id", "")).startswith("sfx_hook_")
        and abs(float(s.get("at", 99)) - speech_start) > 0.8
    ]
    sfx.insert(0, {
        "id": "sfx_hook_boom",
        "at": round(speech_start, 2),
        "code": sfx_code,
        "variant": 0,
        "vol": 0.95,
        "locked": True,
    })
    sfx.insert(1, {
        "id": "sfx_hook_whoosh",
        "at": round(speech_start + 0.18, 2),
        "code": "whoosh",
        "variant": 0,
        "vol": 0.80,
        "locked": True,
    })
    plan["sfx"] = sfx

    return {
        "speech_start": round(speech_start, 2),
        "hook_end": hook_end,
        "visual_hook": "Zoom Punch + B&W Flash mở màn",
        "text_hook": f"{hook_badge}: {hook_headline}",
        "sound_hook": "Boom Impact + Whoosh Transition",
    }
