"""Nhịp dựng theo CHỨC NĂNG từng câu — "nói với bạn" hay "cho bạn xem".

Ý tưởng học từ cách dựng video nói vào camera của các kênh kiến thức (tham khảo phương pháp công khai của SeeCut,
viết lại hoàn toàn cho tiếng Việt + Hinton Edit, không dùng mã của họ):
- Câu NÓI VỚI BẠN (mở đầu, tạo lòng tin, chốt quan điểm, sửa hiểu lầm, chuyển ý, kết) -> cắt về người nói,
  dọn ảnh nổi, đẩy máy chậm vào mặt: người xem cần thấy mặt để tin.
- Câu CHO BẠN XEM (ví dụ / thao tác, giải thích cơ chế, liệt kê, con số, nỗi đau) -> nhường khung cho thông tin:
  ưu tiên chèn ảnh / thẻ / cảnh đồ hoạ ở đây.
- Còn lại = KỂ (trung tính).
Chạy bằng luật trên máy (0đ); AI agent qua MCP có thể đọc plan["beats"] để dựng tinh hơn.
"""
from __future__ import annotations

import re

# (chức năng, mẫu tiếng Việt) — xét theo thứ tự, khớp mẫu đầu tiên
RULES: list[tuple[str, str]] = [
    ("sua_hieu_lam", r"không phải\b.{0,40}\bmà là|thực ra|thật ra|nhiều người (nghĩ|tưởng|cho rằng)|lầm tưởng|sai lầm|hiểu sai|đừng nghĩ|"
                     r"cũng (có thể )?(học|làm) được|ai cũng (có thể|làm được|học được)|kể cả .{0,30}(không biết|chưa biết)"),
    ("chot", r"quan trọng nhất|tóm lại|nói chung là|vì vậy|vì thế|cho nên|bí quyết|chìa khóa|điều cốt lõi|kết quả là|cuối cùng thì|chốt lại|"
             r"chi phí (cực kỳ |rất )?(là )?thấp|hoàn toàn (tự động|miễn phí)"),
    ("chuyen_y", r"^(tiếp theo|thứ hai|thứ ba|ngoài ra|bên cạnh đó|còn về|vậy thì|thế còn|bây giờ mình sẽ|sau đây|phần tiếp)"),
    ("vi_du", r"ví dụ|chẳng hạn|đây là|mọi người (nhìn|xem|thấy)|như thế này|như này|kích vào|bấm vào|nhấn vào|mở ra|vào đây|ở đây"),
    ("co_che", r"bởi vì|tại sao|vì sao|nguyên nhân|cơ chế|nguyên lý|tức là|nghĩa là|cách mà|hoạt động như|đó là do"),
    ("con_so", r"\d[\d.,]*\s*(%|phần trăm|triệu|tỷ|tỉ|nghìn|ngàn|k\b|lần|người|khách|phút|giờ|ngày|tháng|năm|video|bài)"),
    ("noi_dau", r"mệt|vất vả|khó khăn|mất (rất )?nhiều thời gian|tốn (rất )?nhiều|đau đầu|lo lắng|áp lực|bế tắc|không biết (làm|bắt đầu)|"
                r"mơ ước|ước mơ|mong muốn|ao ước"),
    ("gioi_thieu", r"bên (em|mình|anh|chị)( đang| cũng)? có|(em|mình) đang có|giới thiệu|khóa học|sản phẩm (này|của)"),
    ("tin_cay", r"\bmình (đã|từng)|bản thân mình|kinh nghiệm của mình|mình làm nghề|năm (nay|qua) mình"),
]
NOI_VOI_BAN = {"mo_dau", "tin_cay", "chot", "sua_hieu_lam", "chuyen_y", "ket"}
CHO_XEM = {"vi_du", "co_che", "liet_ke", "con_so", "noi_dau", "gioi_thieu"}
LABEL = {"mo_dau": "Mở đầu", "tin_cay": "Tạo lòng tin", "chot": "Chốt quan điểm", "sua_hieu_lam": "Sửa hiểu lầm",
         "chuyen_y": "Chuyển ý", "ket": "Kết / kêu gọi", "vi_du": "Ví dụ / thao tác", "co_che": "Giải thích",
         "liet_ke": "Liệt kê", "con_so": "Con số", "noi_dau": "Nỗi đau / mong muốn", "gioi_thieu": "Giới thiệu sản phẩm", "ke": "Kể"}
CTA = r"comment|bình luận|inbox|để lại|nhắn tin|liên hệ|đăng ký|theo dõi|follow|cảm ơn"


def _is_list(text: str) -> bool:
    parts = [p.strip() for p in text.split(",")]
    return len(parts) >= 3 and sum(1 for p in parts if 0 < len(p.split()) <= 5) >= 3


def classify(text: str, pos: float, first: bool) -> str:
    """Chức năng 1 câu. pos = vị trí câu trong bài (0..1)."""
    low = " ".join(text.lower().split())
    if first:
        return "mo_dau"
    if pos >= 0.85 and re.search(CTA, low):
        return "ket"
    if _is_list(text):
        return "liet_ke"
    for name, pat in RULES:
        if re.search(pat, low):
            return name
    return "ke"


def beats(sents: list[list[dict]]) -> list[dict]:
    """[{s, e, text, func, mode}] — mode: 'noi' (nói với bạn) | 'xem' (cho bạn xem) | 'ke'."""
    n = len(sents)
    out = []
    for i, snt in enumerate(sents):
        if not snt:
            continue
        text = " ".join(w["w"] for w in snt)
        f = classify(text, i / max(1, n - 1), i == 0)
        out.append({"s": round(snt[0]["s"], 3), "e": round(snt[-1]["e"], 3), "text": text, "func": f,
                    "mode": "noi" if f in NOI_VOI_BAN else "xem" if f in CHO_XEM else "ke"})
    return out


def speaker_spans(bs: list[dict], min_len: float = 1.2) -> list[tuple[float, float]]:
    """Các đoạn phải THẤY MẶT người nói (câu 'nói với bạn' đủ dài, kể cả lời kết) — không chèn ảnh đè lên.
    Bỏ câu mở đầu (hook đã có chữ riêng + ảnh mở màn được phép)."""
    return [(b["s"], b["e"]) for b in bs if b["mode"] == "noi" and b["func"] != "mo_dau" and b["e"] - b["s"] >= min_len]


def pace_gap(o: float, total: float) -> float:
    """Khoảng tối đa chỉ có người nói (giây, trên video đã cắt) theo vị trí: đầu video dồn dập để giữ chân,
    giữa thoáng hơn để nghe ý, ~10% cuối để người nói chốt (không lấp)."""
    if total <= 0:
        return 6.0
    r = o / total
    if r < 0.2:
        return 3.5
    if r > 0.9:
        return 1e9
    return 6.0


# ---------------------------------------------------------------- âm thanh
SFX_SHIFT = {"whoosh": -0.08, "swoosh": -0.08, "boom": 0.12}   # whoosh vắt qua điểm cắt; tiếng nện khớp lúc chữ "đáp"
SFX_RANK = {"hook": 0, "scene": 1, "hl": 2, "em": 3, "fx": 4, "tr": 5, "img": 6}


def tame_sfx(sfx: list[dict], to_out, total: float) -> list[str]:
    """Luật âm thanh: tối đa 2 tiếng trong 3 giây bất kỳ, trung bình ≤ 0,7 tiếng/giây, không 2 tiếng giống nhau
    sát nhau (< 1,5 s); tiếng có ích hơn được giữ (hook > cảnh > câu chốt > chữ nhấn > hiệu ứng > chuyển cảnh > ảnh).
    Khóa / người dùng tự thêm luôn giữ. Trả về id bị bỏ."""
    def rank(it):
        if it.get("locked") or not it.get("from"):
            return -1
        return SFX_RANK.get(str(it["from"]).split("_")[0], 7)
    cand = [(to_out(it["at"]), rank(it), it) for it in sfx]
    cand = [c for c in cand if c[0] is not None]
    keep: list[tuple[float, dict]] = []
    budget = max(2, int(total * 0.7))
    for o, r, it in sorted(cand, key=lambda c: (c[1], c[0])):
        if r >= 0:
            near = [k for k, _ in keep if abs(k - o) < 3.0]
            crowded = any(max(a, b, o) - min(a, b, o) <= 3.0 for x, a in enumerate(near) for b in near[x + 1:])
            twin = any(k[1]["code"] == it["code"] and abs(k[0] - o) < 1.5 for k in keep)
            if len(keep) >= budget or crowded or twin:
                continue
        keep.append((o, it))
    kept_ids = {id(it) for _, it in keep}
    gone = [it["id"] for it in sfx if id(it) not in kept_ids]
    sfx[:] = [it for it in sfx if id(it) in kept_ids]
    return gone
