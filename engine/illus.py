"""Nội dung chính + ảnh minh họa tự động (0đ, chạy trên máy).

1. condense(): rút gọn video dài — bỏ câu nói lại (vấp, quay lại), câu đệm vô nghĩa, rồi (nếu đặt độ dài đích)
   bỏ dần các câu ít ý nhất. Luôn giữ 2 câu mở đầu (hook) và câu kêu gọi cuối.
2. pick_illustrations(): chọn chỗ chèn ảnh minh họa theo đúng từ đang nói. Mỗi chỗ có:
   - thẻ minh họa tự vẽ (biểu tượng + cụm từ khóa, màu nhấn) — luôn có, không cần ảnh / mạng / key;
   - truy vấn tiếng Anh để thay bằng ảnh thật từ Pexels/Pixabay nếu người dùng đã nhập key (miễn phí).
   Chỉ chèn khi từ khóa khớp từ điển chủ đề -> ảnh luôn đúng bối cảnh lời nói (không đoán bừa).
"""
from __future__ import annotations

import re
import unicodedata

# (mẫu tiếng Việt, biểu tượng, truy vấn ảnh tiếng Anh)
TOPICS: list[tuple[str, str, str]] = [
    (r"\bai\b|trí tuệ nhân tạo|chatgpt|claude|gemini", "🤖", "artificial intelligence robot laptop"),
    (r"trợ lý|agent", "🧑‍💻", "virtual assistant computer"),
    (r"\bapp\b|ứng dụng|phần mềm", "📱", "smartphone app interface"),
    (r"\bweb\b|website|trang web", "🌐", "website on laptop screen"),
    (r"\bcrm\b|khách hàng", "👥", "customer service team"),
    (r"nhân viên|nhân sự|đội ngũ|phòng ban", "🧑‍🤝‍🧑", "office team meeting"),
    (r"doanh nghiệp|công ty|chủ doanh nghiệp", "🏢", "small business owner office"),
    (r"cửa hàng|shop|bán hàng|đơn hàng|xuất đơn", "🛒", "small shop online orders"),
    (r"doanh thu|lợi nhuận|tăng trưởng|scale", "📈", "business growth chart"),
    (r"tiết kiệm|chi phí|giá rẻ|tốn kém", "💡", "saving cost calculator"),
    (r"tự động|automation|tự động hóa", "⚙️", "automation workflow gears"),
    (r"quản lý|quản trị|kiểm soát", "📊", "management dashboard"),
    (r"bảng|excel|sheets|bảng tính|bảng biểu", "🧾", "spreadsheet data table"),
    (r"tiktok|facebook|zalo|mạng xã hội|youtube|instagram", "📲", "social media apps phone"),
    (r"tin nhắn|nhắn tin|bình luận|comment|inbox", "💬", "chat messages phone"),
    (r"video|edit|dựng phim|quay", "🎬", "video editing timeline"),
    (r"âm thanh|nhạc|sound", "🎧", "music headphones audio"),
    (r"hiệu ứng|đồ họa|thiết kế|canva", "🎨", "graphic design workspace"),
    (r"bản đồ|map", "🗺️", "3d map city"),
    (r"khóa học|đào tạo|học|hướng dẫn|giảng", "🎓", "online course learning laptop"),
    (r"thời gian|nhanh|phút|giờ|ngày", "⏱️", "clock time saving"),
    (r"tiền|triệu|tỷ|nghìn|giá", "💰", "money business"),
    (r"căn hộ|chung cư|bất động sản|mua nhà|bán nhà", "🏠", "modern apartment interior"),
    (r"du lịch|đi chơi|công viên|đi dạo", "🏖️", "family travel park"),
    (r"với con|gia đình|vợ con", "👨‍👩‍👧", "happy family"),
    (r"điện thoại|smartphone", "📱", "smartphone in hand"),
    (r"máy tính|laptop", "💻", "laptop on desk"),
    (r"kết quả|thành công|hiệu quả", "🏆", "success achievement"),
    (r"sai lầm|lỗi|vấn đề|khó khăn", "⚠️", "mistake problem warning"),
    (r"bí quyết|bí mật|mẹo", "🔑", "key secret tips"),
    (r"câu lệnh|prompt|lệnh", "⌨️", "typing prompt on keyboard"),
    (r"skill|kỹ năng", "🧠", "skills brain learning"),
    (r"kết nối|liên kết|tích hợp", "🔗", "connected network integration"),
    (r"hack|bảo mật|an ninh|tấn công|virus|mật khẩu|an toàn", "🔒", "cyber security hacker technology"),
    (r"chiến lược|kế hoạch|mục tiêu|định hướng", "🎯", "business strategy goal"),
    (r"khách hàng|người dùng|khách|user", "👥", "customer client meeting"),
    (r"đăng ký|theo dõi|ủng hộ|kênh", "🔔", "subscribe follow channel"),
]

FILLER_ONLY = set("à ờ ừ ừm ơ ư thì là mà đấy đó nhé nha ạ vâng dạ ok okay rồi thế vậy nhỉ hả hở".split())
STOP = set("và là thì mà của có được này nó cho các những một như để với cái bây giờ đã sẽ đang em anh chị mình rất lại "
           "cũng khi nếu vì nên ra vào nhé nha ạ ơi ở trong đi thế đấy đó luôn rồi không chưa hay hoặc thật".split())


def _norm(w: str) -> str:
    return re.sub(r"[^\w]", "", unicodedata.normalize("NFC", w.lower()))


def _txt(snt: list[dict]) -> str:
    return " ".join(w["w"] for w in snt)


def _content(snt: list[dict]) -> list[str]:
    return [x for x in (_norm(w["w"]) for w in snt) if x and x not in STOP and x not in FILLER_ONLY]


def _sim(a: list[dict], b: list[dict], n: int = 6) -> float:
    A = [_norm(w["w"]) for w in a][:n]
    B = [_norm(w["w"]) for w in b][:n]
    if not A or not B:
        return 0.0
    same = sum(1 for x, y in zip(A, B) if x == y)
    return same / min(len(A), len(B))


def _is_sent_restart(a: list[dict], b: list[dict]) -> bool:
    """Câu `b` là lần nói lại đầy đủ hơn của câu `a` (kể cả khi `a` lệch 1–2 từ đệm mở đầu):
    chữ mang nghĩa của `a[:-1]` đều có trong `b`, không có từ mang nghĩa MỚI thay vào (tránh bỏ nhầm câu liệt kê)."""
    if len(a) > len(b) + 4:
        return False
    A = [_norm(w["w"]) for w in a if _norm(w["w"])]
    B = [_norm(w["w"]) for w in b if _norm(w["w"])]
    if not A or not B:
        return False
    lost = [x for x in A[:-1] if x not in STOP and x not in FILLER_ONLY and x not in B]
    fresh = [x for x in B[:len(A)] if x not in STOP and x not in FILLER_ONLY and x not in A]
    if lost and fresh:
        return False
    if _sim(a, b) >= 0.6 and len(lost) <= 1:
        return True
    ca = [x for x in A if x not in STOP and x not in FILLER_ONLY]
    if len(A) >= 4 and len(ca) >= 2 and not lost and _lcs(A, B[:len(A) + 4]) / len(A) >= 0.75:
        return True
    return False


def condense(sents: list[list[dict]], dur: float, target: float | None) -> list[dict]:
    """Trả về danh sách câu bị bỏ: {"i": chỉ số câu, "why": lý do, "text": nội dung}."""
    n = len(sents)
    drop: dict[int, str] = {}
    if n < 3:
        return []
    # 1) nói lại / vấp: câu sau nói lại đầy đủ hơn câu trước (kể cả lệch 1-2 từ dẫn đầu câu) -> bỏ câu trước
    for i in range(n - 1):
        for j in (i + 1, i + 2, i + 3):
            if j < n and _is_sent_restart(sents[i], sents[j]):
                drop[i] = "nói lại"
                break
    # 2) câu đệm: gần như không có từ mang nghĩa — và phải ĐỨNG RIÊNG (nghỉ / dấu câu ngay trước). Câu ở đây có thể
    #    là mẩu cắt theo 14 chữ: đuôi câu thật ("…thực hiện được ước | mơ đó.") không phải câu đệm
    for i, s in enumerate(sents):
        alone = i == 0 or re.search(r"[.!?…]$", sents[i - 1][-1]["w"]) or s[0]["s"] - sents[i - 1][-1]["e"] >= 0.5
        if i not in drop and alone and len(_content(s)) <= 1 and len(s) <= 6:
            drop[i] = "câu đệm"
    # 3) độ dài đích: bỏ dần câu ít ý nhất (giữ 2 câu đầu + câu kêu gọi cuối)
    if target and target > 5:
        keep_total = sum(s[-1]["e"] - s[0]["s"] for i, s in enumerate(sents) if i not in drop)
        cta = max((i for i, s in enumerate(sents) if re.search(r"comment|inbox|nhắn tin|liên hệ|để lại|đăng ký|theo dõi", _txt(s).lower())), default=-1)
        protect = {0, 1, n - 1, cta}

        def score(i: int) -> float:
            s = sents[i]
            t = _txt(s).lower()
            c = _content(s)
            sc = len(set(c)) / max(1, len(s))                    # mật độ ý
            sc += 0.6 if re.search(r"\d", t) else 0
            sc += 0.4 * sum(1 for p, _, _ in TOPICS if re.search(p, t))
            sc += 0.5 if re.search(r"sai lầm|bí quyết|quan trọng|tại sao|vì sao|cách|bước|đầu tiên|thứ hai|cuối cùng", t) else 0
            sc -= 0.4 if re.search(r"\b(xin chào|hôm nay mình|các bạn ơi|như mình đã nói|nói chung là)\b", t) else 0
            return sc
        order = sorted((i for i in range(n) if i not in drop and i not in protect), key=score)
        for i in order:
            if keep_total <= target:
                break
            drop[i] = "ít ý"
            keep_total -= sents[i][-1]["e"] - sents[i][0]["s"]
    return [{"i": i, "why": why, "text": _txt(sents[i])} for i, why in sorted(drop.items())]


def topic_of(text: str) -> tuple[str, str, str] | None:
    t = text.lower()
    for pat, icon, q in TOPICS:
        m = re.search(pat, t)
        if m:
            return m.group(0), icon, q
    return None


def pick_illustrations(sents: list[list[dict]], dur: float, every: float, busy: list[tuple[float, float]],
                       layout: str, accent: str, skip_icons: set | None = None) -> list[dict]:
    """Chọn chỗ chèn thẻ minh họa: câu có từ khóa thuộc từ điển chủ đề, cách nhau >= every giây, né hook/cảnh đồ hoạ."""
    out, last, used = [], -99.0, set()
    for snt in sents:
        s0 = snt[0]["s"]
        if s0 < 2.5 or s0 - last < every:
            continue
        hit = None
        for k, w in enumerate(snt):  # bám đúng chữ được nói
            win = " ".join(x["w"] for x in snt[k:k + 3])
            tp = topic_of(win)
            if tp and tp[1] not in used and tp[1] not in (skip_icons or set()):
                hit = (k, tp)
                break
        if not hit:
            continue
        k, (kw, icon, q) = hit
        st = snt[k]["s"]
        en = min(st + 3.0, max(snt[-1]["e"], st + 2.2))
        if any(not (en <= a or st >= b) for a, b in busy):
            continue
        label = kw  # chữ trên thẻ = đúng cụm từ khóa đang nói ("DOANH NGHIỆP", "QUẢN LÝ", "AI")
        used.add(icon)
        out.append({"start": round(st, 3), "end": round(en, 3), "source": "card", "layout": layout, "anim": "pop",
                    "card": {"icon": icon, "text": label.upper(), "color": accent}, "query_or_prompt": q,
                    "x": 0.5, "y": 0.3, "w": 0.6, "label": False})
        last = st
        if len(used) >= len(TOPICS):
            used.clear()
    return out


def screen_spans(faces: list[dict], dur: float, min_len: float = 2.5) -> list[tuple[float, float]]:
    """Đoạn KHÔNG có mặt người nói (quay màn hình máy tính, cận sản phẩm…): chính hình đó là thứ người xem cần thấy
    -> không chèn ảnh đè lên. faces = [{"t": giây, ...}] lấy mẫu 2 khung/giây. Bỏ qua mặt "ảo" lẻ loi < 1,5 s."""
    ts = sorted(f["t"] for f in faces)
    has = [any(abs(x - k) <= 0.75 for x in ts[max(0, i - 4):i + 4]) for i, k in
           ((min(range(len(ts)), key=lambda j: abs(ts[j] - k)) if ts else 0, k) for k in [s * 0.5 for s in range(int(dur * 2) + 1)])]
    runs, cur = [], None                       # các khúc (bắt đầu, kết thúc, có mặt?)
    for n, h in enumerate(has):
        tt = n * 0.5
        if cur and cur[2] == h:
            cur[1] = tt + 0.5
        else:
            cur = [tt, tt + 0.5, h]; runs.append(cur)
    for r in runs:                             # mặt lẻ loi kẹp giữa 2 khúc màn hình = dò nhầm
        if r[2] and r[1] - r[0] <= 2.0 and r is not runs[0] and r is not runs[-1]:
            r[2] = False
    out = []
    for a, b, h in runs:
        if h:
            continue
        if out and a - out[-1][1] < 0.01:
            out[-1] = (out[-1][0], b)
        else:
            out.append((a, b))
    return [(round(a, 2), round(min(b, dur), 2)) for a, b in out if b - a >= min_len]


# ---------------------------------------------------------------- cắt nói lại (vấp, bắt đầu lại câu)
def _lcs(a: list[str], b: list[str]) -> int:
    dp = [0] * (len(b) + 1)
    for x in a:
        prev = 0
        for j, y in enumerate(b):
            cur = dp[j + 1]
            dp[j + 1] = prev + 1 if x == y else max(dp[j + 1], dp[j])
            prev = cur
    return dp[-1]


def remove_restarts(words: list[dict], maybe: list | None = None) -> list[dict]:
    """Tìm chỗ nói lại / bắt đầu lại cụm câu và đánh dấu bỏ (del) LẦN NÓI HỎNG, giữ lần nói cuối cùng (đầy đủ nhất).
    Ví dụ: "Nó sẽ đẩy | Nó đẩy lên | Nó đẩy lên hệ thống cloud" -> chỉ giữ cụm cuối;
           "quản trị nhân sự, quản trị nhân sự" -> giữ 1; "KPI này KPI này" -> giữ 1.
    Liệt kê thật ("quản trị khách hàng, quản trị nhân sự") KHÔNG bị bỏ vì phần sau khác nhau.
    Trả về các đoạn bị bỏ: {"s","e","text","ws"(chữ),"before","after"}. maybe (nếu đưa vào) nhận thêm các chỗ
    LƯỠNG LỰ — giống nói lại nhưng luật chọn giữ (nghi liệt kê) — để bộ não duyệt (`review_restarts`)."""
    idx = [i for i, w in enumerate(words) if not w.get("del")]
    tok = [_norm(words[i]["w"]) for i in idx]
    removed = []
    seen_maybe: set[int] = set()

    def ctx(a: int, b: int) -> dict:
        return {"before": " ".join(words[idx[k]]["w"] for k in range(max(0, a - 10), a)),
                "after": " ".join(words[idx[k]]["w"] for k in range(b, min(len(idx), b + 10)))}

    def note(a: int, b: int) -> None:   # ghi 1 chỗ lưỡng lự [a, b) — không xóa
        if maybe is None or b <= a or id(words[idx[a]]) in seen_maybe:
            return
        seen_maybe.add(id(words[idx[a]]))
        ws = [words[idx[k]] for k in range(a, b)]
        maybe.append({"s": ws[0]["s"], "e": ws[-1]["e"], "text": " ".join(w["w"] for w in ws), "ws": ws, **ctx(a, b)})
    changed = True
    while changed:
        changed = False
        n = len(tok)
        i = 0
        while i < n:
            hit = near = None
            # lần nói hỏng bắt đầu ở ĐẦU cụm, không ở chữ khép cụm có dấu phẩy: "cửa hàng NHỎ, doanh nghiệp nhỏ,
            # doanh nghiệp tầm trung" là liệt kê (trước đây bỏ mất mục "doanh nghiệp nhỏ") -> chỉ ghi lưỡng lự
            comma = bool(re.search(r"[,.;!?…]$", words[idx[i]]["w"]))
            max_look = min(n, i + (35 if (tok[i] and tok[i] not in STOP and tok[i] not in FILLER_ONLY) else 11))
            for j in range(i + 1, max_look):           # lần nói thử dài tối đa 10-35 chữ (mở rộng khi bắt đầu bằng chữ mang nghĩa)
                # lần nói lại phải BẮT ĐẦU bằng cùng chữ (cho phép lệch chữ đầu từng làm cắt nhầm danh sách
                # "quản trị khách hàng, quản trị nhân sự" thành "quản trị khách sự")
                if not tok[i] or tok[j] != tok[i]:
                    continue
                A = tok[i:j]
                if len(A) == 0:
                    continue
                # Giới hạn B thông minh theo ranh giới kết thúc của ý được lặp lại
                # (không lấy quá đà B[:len(A)] nếu lần nói lại ngắn hơn lần nói hỏng, tránh tràn sang câu sau tạo 'fresh' giả)
                B_raw = tok[j:min(n, j + len(A) + 4)]
                if len(B_raw) == 0:
                    continue
                last_m = 0
                for b_i, b_t in enumerate(B_raw):
                    if b_t in A:
                        last_m = b_i
                    elif b_i - last_m >= 3:
                        break
                B_match = B_raw[:max(len(A), last_m + 1)] if len(A) <= 4 else B_raw[:last_m + 1]
                B = B_raw if len(B_raw) < len(A) else B_match
                if len(B) < min(len(A), 2):
                    continue
                sim = _lcs(A, B) / len(A)
                # quá xa nhau (khoảng nghỉ dài) mà chỉ giống 1 chữ -> không phải nói lại
                time_gap = words[idx[j]]["s"] - words[idx[i]]["e"]
                thresh = 0.99 if len(A) <= 3 else (0.75 if len(A) <= 5 else 0.60)
                if sim >= thresh and (len(A) > 1 or time_gap < 1.2):
                    if len(A) == 1 and A[0] in ("này", "là", "thì", "đây", "đó", "nó", "mình", "cái", "những") \
                            and not (j == i + 1 and words[idx[j]]["s"] - words[idx[i]]["e"] < 0.5):
                        continue  # "này ... này" cách nhau là văn nói bình thường; "này này" dính liền -> giữ 1
                    # lần nói hỏng phải được lần nói lại BAO TRỌN ý: chữ mang nghĩa của A đều có trong B (trừ chữ cuối
                    # có thể bị nói dở). "phần mềm là quản trị DOANH NGHIỆP | phần mềm quản trị khách hàng" là liệt kê, không bỏ.
                    lost = [x for x in A[:-1] if x not in STOP and x not in B]
                    # cho mất 1-2 chữ khi cụm dài và gần như y hệt
                    fresh = [x for x in B if x not in STOP and x not in A]
                    max_lost = 2 if (len(A) >= 8 and sim >= 0.65 and not fresh) else (1 if len(A) >= 5 and sim >= 0.70 and not fresh else 0)
                    if len(lost) > max_lost:
                        if near is None and len(A) >= 2 and sim >= 0.5:
                            near = j      # giống nói lại nhưng nghi liệt kê -> lưỡng lự
                        continue
                    hit = j
                    break
            if hit is None:
                # Nói lại SAU 1 câu chen ngang: "4.800 khách này mọi người nhìn rõ này | 4.800 khách thì…"
                # -> cụm ≥3 chữ (có chữ mang nghĩa) lặp lại trong vòng 20 chữ / 8 s: bỏ lần đầu + phần chen giữa
                # cụm 4 chữ lặp lại, hoặc cụm 3 chữ có con số ("4.800 khách") — cụm 3 chữ thường dễ là nhấn mạnh, không bỏ
                L = 3 if any(x.isdigit() for x in tok[i:i + 3]) else 4
                g = tok[i:i + L]
                if len(g) == L and all(g) and sum(x not in STOP for x in g) >= 2:
                    for j in range(i + L, min(n - L + 1, i + 20)):
                        if tok[j:j + L] == g and words[idx[j]]["s"] - words[idx[i]]["s"] < 8.0:
                            mid = tok[i + L:j]
                            # phần chen giữa lại mở đầu giống cụm lặp ("quản trị khách hàng, QUẢN TRỊ nhân sự, quản trị
                            # khách hàng") = câu LIỆT KÊ -> chỉ bỏ khi cả khối lặp y nguyên, không thì bỏ mất 1 mục
                            if any(mid[k:k + 2] == g[:2] for k in range(len(mid))) and tok[j:j + (j - i)] != tok[i:j]:
                                near = near if near is not None else j
                                continue
                            hit = j
                            break
            if comma or (hit is None and near is not None):
                if hit is not None or near is not None:
                    note(i, hit if hit is not None else near)
                i += 1
                continue
            # chỉ khi người nói BẮT ĐẦU LẠI câu (lần nói lại sau chỗ nghỉ / viết hoa đầu cụm), không phải lặp ngắn y nguyên
            # giữa câu: "comment SKILL bên dưới | bên dưới" -> giữ "skill", chỉ bỏ 1 lần "bên dưới"
            restart_at_hit = hit is not None and hit < n and (words[idx[hit]]["w"][:1].isupper()
                                                              or words[idx[hit]]["s"] - words[idx[hit - 1]]["e"] >= 0.3)
            if hit is not None and hit - i >= 2 and restart_at_hit and not (hit - i <= 2 and tok[i:hit] == tok[hit:hit + hit - i]):
                # Phần ĐẦU của lần nói hỏng nằm trước i ("PHẦN MỀM quản trị khách hàng | Quản trị khách hàng…",
                # "NÓ SẼ đẩy | Nó đẩy lên… | Đẩy lên…"): ≤ 2 chữ ngay sau ranh giới (dấu câu / nghỉ ≥ 0,3 s / chữ hoa đầu
                # cụm), dính liền lần hỏng, mà lần nói lại KHÔNG nhắc lại -> bỏ theo, không để sót chữ lơ lửng
                for back in (1, 2):
                    k = i - back
                    if k < 0:
                        break
                    wk, wprev = words[idx[k]], (words[idx[k - 1]] if k > 0 else None)
                    edge = wprev is None or re.search(r"[.,!?…]$", wprev["w"]) or wk["s"] - wprev["e"] >= 0.3 \
                        or (wk["w"][:1].isupper() and not wprev["w"][:1].isupper())
                    attached = words[idx[i]]["s"] - words[idx[i - 1]]["e"] < 0.6
                    if edge and attached and tok[k] != tok[hit] and not any(c.isdigit() for c in wk["w"]):
                        i = k
                        break
            if hit is not None:
                a_w, b_w = words[idx[i]], words[idx[hit - 1]]
                removed.append({"s": a_w["s"], "e": b_w["e"], "text": " ".join(words[idx[k]]["w"] for k in range(i, hit)),
                                "ws": [words[idx[k]] for k in range(i, hit)], **ctx(i, hit)})
                for k in range(i, hit):
                    words[idx[k]]["del"] = True
                del idx[i:hit]
                del tok[i:hit]
                n = len(tok)
                changed = True
                continue
            i += 1
    return removed


# ---------------------------------------------------------------- đọc cả bài: chia Ý + chủ đề chính
def segments(words: list[dict]) -> list[list[dict]]:
    """Chia lời thoại thành các Ý trọn vẹn — đơn vị để rút gọn mà không cắt cụt câu.
    Ngắt ở . ? ! hoặc nghỉ > 0,6 s (tối đa ~35 chữ), rồi GỘP mẩu vụn (< 6 chữ / < 2 s) vào ý bên cạnh:
    Whisper tiếng Việt ít dấu câu nên nếu không gộp sẽ ra các mẩu "cái", "này", "Mình có" -> cắt giật, cụt ý."""
    out, cur = [], []
    live = [w for w in words if not w.get("del")]
    has_eos = any(w.get("eos") for w in live)      # AI đã thêm dấu câu (plan._punctuate) -> ngắt ĐÚNG câu
    for i, w in enumerate(live):
        cur.append(w)
        gap = (live[i + 1]["s"] - w["e"]) if i + 1 < len(live) else 9
        nxt = live[i + 1]["w"].strip() if i + 1 < len(live) else ""
        new_sent = bool(nxt) and nxt[:1].isupper()      # Whisper viết HOA chữ đầu câu mới
        # chỉ ngắt ở ranh giới CÂU: dấu câu, hoặc nghỉ + chữ đầu câu mới, hoặc nghỉ rất dài -> không cắt cụt giữa câu
        if has_eos:
            brk = bool(w.get("eos")) or gap > 2.0 or len(cur) >= 60
        else:
            brk = re.search(r"[.!?…]$", w["w"].strip()) or (gap > 0.45 and new_sent) or gap > 1.2 or len(cur) >= 40
        if brk:
            out.append(cur)
            cur = []
    if cur:
        out.append(cur)

    def small(sg):
        return len(sg) < 6 or sg[-1]["e"] - sg[0]["s"] < 2.0
    changed = True
    while changed and len(out) > 1:
        changed = False
        for i, sg in enumerate(out):
            if not small(sg):
                continue
            gp = sg[0]["s"] - out[i - 1][-1]["e"] if i > 0 else 99
            gn = out[i + 1][0]["s"] - sg[-1]["e"] if i + 1 < len(out) else 99
            if gp == 99 and gn == 99:
                break
            if gp <= gn:
                out[i - 1] = out[i - 1] + sg
            else:
                out[i + 1] = sg + out[i + 1]
            del out[i]
            changed = True
            break
    return out


def fix_drop(segs: list[list[dict]], ids: list[int]) -> list[int]:
    """Sửa quyết định cắt (của AI hoặc luật) cho mạch phim liền, không giật:
    - luôn giữ ý mở đầu (hook), ý cuối và lời kêu gọi (CTA);
    - mẩu giữ lại lẻ loi (< 10 chữ) kẹp giữa 2 đoạn bị bỏ -> bỏ luôn (nghe cụt, vô nghĩa);
    - không bỏ quá 4 ý liền nhau nếu đó là cả 1/3 cuối bài (tránh mất đoạn kết)."""
    n = len(segs)
    if not n:
        return []
    cta = {i for i, s in enumerate(segs) if re.search(r"comment|inbox|nhắn tin|liên hệ|để lại|đăng ký|theo dõi|follow|link", _txt(s).lower())}
    protect = {0, n - 1} | {i for i in cta if i >= n * 0.6}
    drop = set(ids) - protect
    for i in range(1, n - 1):
        if i in drop or i in protect:
            continue
        if (i - 1) in drop and (i + 1) in drop and len(segs[i]) < 10:
            drop.add(i)
    # giữ lại vài ý của đoạn kết nếu AI bỏ trắng cả phần cuối
    tail = [i for i in range(int(n * 0.75), n - 1)]
    if tail and all(i in drop for i in tail):
        best = max(tail, key=lambda i: len(segs[i]))
        drop.discard(best)
    return sorted(drop)


def fit_target(segs: list[list[dict]], ids: list[int], target: float, words: list[dict]) -> list[int]:
    """Canh độ dài sau khi AI chọn ý bỏ: AI nhỏ (qwen 7b) hay bỏ quá tay (6 phút -> 48 s khi đích 120 s).
    Còn < 80% đích -> lấy lại dần ý bị bỏ có điểm cao, ưu tiên ý sát đoạn đang giữ (mạch liền), tới ~95% đích."""
    dur = [s[-1]["e"] - s[0]["s"] for s in segs]
    drop = set(ids)
    kept = sum(d for i, d in enumerate(dur) if i not in drop)
    if kept >= target * 0.8:
        return sorted(drop)
    tw = topic_weights(words)
    while drop and kept < target * 0.95:
        near = [i for i in drop if (i - 1) not in drop or (i + 1) not in drop] or list(drop)
        best = max(near, key=lambda i: idea_score(segs[i], tw))
        if kept + dur[best] > target * 1.15:
            break
        drop.discard(best)
        kept += dur[best]
    return sorted(drop)


def topic_weights(words: list[dict]) -> dict[str, float]:
    """Từ khóa chủ đề của CẢ video (tần suất từ mang nghĩa) -> biết câu nào bám chủ đề, câu nào lan man."""
    from collections import Counter
    c = Counter(x for x in (_norm(w["w"]) for w in words) if x and x not in STOP and x not in FILLER_ONLY and len(x) > 1)
    if not c:
        return {}
    top = c.most_common(40)
    mx = top[0][1]
    return {k: v / mx for k, v in top}


def idea_score(seg: list[dict], tw: dict[str, float]) -> float:
    t = _txt(seg).lower()
    c = _content(seg)
    sc = 2.0 * sum(tw.get(x, 0) for x in c) / max(1, len(c))        # bám chủ đề chính của cả bài
    sc += len(set(c)) / max(1, len(seg))                            # mật độ ý
    sc += 0.6 if re.search(r"\d", t) else 0
    sc += 0.6 if re.search(r"quan trọng|bí quyết|sai lầm|kết quả|tại sao|vì sao|cách|bước|đầu tiên|thứ hai|cuối cùng|giải pháp|lợi ích", t) else 0
    sc -= 0.8 if re.search(r"ví dụ thế|đang fix|lỗi tí|nói chung là|như mình đã nói|không ra|tại sao (nó )?không", t) else 0
    return sc


def condense_ideas(segs: list[list[dict]], target: float, words: list[dict], keep_ids: set[int] | None = None) -> list[int]:
    """Rút gọn bằng luật (khi chưa có AI): bỏ dần Ý lạc chủ đề / ít ý nhất cho tới khi đạt độ dài đích.
    Giữ Ý mở đầu (hook), Ý kêu gọi cuối và các Ý trong keep_ids."""
    tw = topic_weights(words)
    n = len(segs)
    total = sum(s[-1]["e"] - s[0]["s"] for s in segs)
    cta = max((i for i, s in enumerate(segs) if re.search(r"comment|inbox|nhắn tin|liên hệ|để lại|đăng ký|theo dõi", _txt(s).lower())), default=-1)
    protect = {0, 1, n - 1, cta} | (keep_ids or set())
    drop = []
    for i in sorted((i for i in range(n) if i not in protect), key=lambda i: idea_score(segs[i], tw)):
        if total <= target:
            break
        drop.append(i)
        total -= segs[i][-1]["e"] - segs[i][0]["s"]
    return sorted(drop)


# ---------------------------------------------------------------- câu làm nổi bật ở phần quan trọng
HIGHLIGHT = [
    r"(?:quan trọng nhất|điều quan trọng)\s+(?:là|đó là)\s+(.+)",
    r"(?:bí quyết|bí mật|chìa khóa)\s+(?:là|đó là|nằm ở)\s+(.+)",
    r"(?:sai lầm|lỗi)\s+(?:lớn nhất|phổ biến nhất)?\s*(?:là|đó là)\s+(.+)",
    r"(?:kết quả|cuối cùng)\s+(?:là|thì)\s+(.+)",
    r"(?:nó làm hết|làm hết|tự động hết|tự động hóa)\s*(.*)",
    r"(?:miễn phí|không mất phí|không tốn)\s*(.*)",
    r"(?:không cần|không phải)\s+(?:biết\s+)?(.+)",
]


def highlights(segs: list[list[dict]]) -> list[dict]:
    """Tìm câu chốt (quan trọng nhất là…, bí quyết là…, kết quả là…, không cần…) -> cụm 2–6 chữ để hiện TO trên màn hình."""
    out = []
    for seg in segs:
        txt = _txt(seg)
        low = txt.lower()
        for pat in HIGHLIGHT:
            m = re.search(pat, low)
            if not m:
                continue
            start_ch = m.start()
            phrase = re.split(r"[,.;!?…]", txt[start_ch:])[0].split()
            phrase = [w for w in phrase if _norm(w) not in ("thì", "là", "mà", "nhé", "nha", "ạ")][:5]
            while phrase and (_norm(phrase[-1]) in STOP or _norm(phrase[-1]) in ("từ", "để", "này", "kia")):
                phrase.pop()
            if len(phrase) < 2:
                continue
            # mốc thời gian = chữ đầu của cụm
            pre_words = len(txt[:start_ch].split())
            w0 = seg[min(pre_words, len(seg) - 1)]
            out.append({"start": w0["s"], "text": " ".join(phrase).upper(), "seg_end": seg[-1]["e"]})
            break
    return out


def broll_slots(words: list[dict], accent: str, max_len: float = 5.0, min_len: float = 1.6) -> list[dict]:
    """Chế độ GIỌNG ĐỌC + HÌNH MINH HỌA (ý học từ MoneyPrinterTurbo, MIT — viết lại theo từng CÂU, đúng thời điểm):
    hình PHỦ KÍN liên tục cả video. Mỗi câu 1 cảnh (ranh giới: dấu câu / nghỉ ≥ 0,45 s / chữ hoa đầu cụm), câu > 5 s chia
    tiếp ở ranh giới chữ, cảnh < 1,6 s gộp vào cảnh trước. Cảnh nối liền nhau (hết cảnh này là cảnh sau). Mỗi cảnh có
    truy vấn ảnh theo từ khóa câu (bộ não viết lại theo ngữ cảnh ở pipeline._image_context) + thẻ chữ dự phòng."""
    live = [w for w in words if not w.get("del")]
    if not live:
        return []
    starts = [0]
    for k in range(1, len(live)):
        if re.search(r"[.!?…]$", live[k - 1]["w"]) or live[k]["s"] - live[k - 1]["e"] >= 0.45 \
                or (live[k]["w"][:1].isupper() and not live[k - 1]["w"][:1].isupper()):
            starts.append(k)
    # câu dài -> chia ~4 s một cảnh
    cuts: list[int] = []
    for a, b in zip(starts, starts[1:] + [len(live)]):
        cuts.append(a)
        t0 = live[a]["s"]
        for k in range(a + 1, b):
            if live[k]["s"] - t0 >= max_len - 1.0 and live[b - 1]["e"] - live[k]["s"] >= min_len:
                cuts.append(k)
                t0 = live[k]["s"]
    # gộp cảnh ngắn
    merged: list[int] = []
    for k in cuts:
        if merged and live[k]["s"] - live[merged[-1]]["s"] < min_len:
            continue
        merged.append(k)
    tw = topic_weights(live)
    from collections import Counter
    tps = Counter(tp for tp in (topic_of(" ".join(w["w"] for w in live[a:a + 30])) for a in merged) if tp)
    main_tp = tps.most_common(1)[0][0] if tps else None
    out = []
    for n, a in enumerate(merged):
        b = merged[n + 1] if n + 1 < len(merged) else len(live)
        ws = live[a:b]
        st = live[a]["s"]
        # chồng 0,35 s lên cảnh sau: cảnh sau hiện mờ dần lên TRÊN cảnh trước (hòa cảnh), không chớp nền đen ở giữa
        en = live[b]["s"] + 0.35 if b < len(live) else ws[-1]["e"] + 0.4
        text = " ".join(w["w"] for w in ws)
        tp = topic_of(text) or main_tp
        content = [w for w in ws if _norm(w["w"]) in tw and len(_norm(w["w"])) > 2]
        best = max(content, key=lambda w: tw.get(_norm(w["w"]), 0))["w"] if content else (tp[0] if tp else "")
        kw = (tp[0] if tp and tp[0] in text.lower() else re.sub(r"[^\w]", "", best)) or "…"
        out.append({"start": round(st, 3), "end": round(en, 3), "source": "card", "layout": "broll_full", "anim": "fade",
                    "card": {"icon": tp[1] if tp else "🎬", "text": kw.upper(), "color": accent},
                    "query_or_prompt": tp[2] if tp else (main_tp[2] if main_tp else "technology modern workspace"), "x": 0.5, "y": 0.5, "w": 1.0, "label": False, "broll_slot": True})
    return out


def fill_gaps(events: list[float], segs: list[list[dict]], tw: dict[str, float], to_out, max_gap: float = 8.0,
              skip_icons: set | None = None, busy: list[tuple[float, float]] | None = None) -> list[dict]:
    """Không để đoạn nào chỉ có người nói quá max_gap giây (tính trên video đã cắt): chèn thẻ theo ý đang nói."""
    pts = sorted(t for t in (to_out(e) for e in events) if t is not None)
    adds = []
    # chủ đề chính của cả bài -> dùng cho đoạn không có từ khóa rõ (tránh thẻ vô nghĩa kiểu "CẢ", "BẠN")
    from collections import Counter
    tps = Counter(tp for tp in (topic_of(_txt(sg)) for sg in segs) if tp)
    main_tp = tps.most_common(1)[0][0] if tps else None
    WEAK = {"cả", "bạn", "mình", "người", "cái", "này", "đây", "được", "làm", "có", "các", "những", "một", "hết", "rất", "nhiều", "thì", "là", "việc", "thứ", "chỗ", "lúc", "kiểu", "nói"}
    for seg in segs:
        for w in seg:                     # thử từng chữ trong ý để đặt đúng lúc trống
            o = to_out(w["s"])
            if o is None or any(w["s"] < b and w["s"] + 3.0 > a - 0.3 for a, b in (busy or [])):   # cả 3 s ảnh hiện
                continue
            prev = max([p for p in pts if p <= o] or [0.0])
            nxt = min([p for p in pts if p > o] or [1e9])
            if o - prev < (max_gap(o) if callable(max_gap) else max_gap) or nxt - o < 3.0:
                continue
            k = seg.index(w)
            win = _txt(seg[k:k + 6])
            tp = topic_of(win)
            if tp and tp[1] not in (skip_icons or set()):
                kw, icon, q = tp
            else:
                c = [x for x in seg[k:k + 8] if _norm(x["w"]) in tw and _norm(x["w"]) not in WEAK and len(_norm(x["w"])) > 2]
                best = max(c, key=lambda x: tw.get(_norm(x["w"]), 0)) if c else None
                if best is not None:
                    j = seg.index(best)
                    kw = " ".join(re.sub(r"[^\w]", "", x["w"]) for x in seg[j:j + 2] if _norm(x["w"]) not in STOP and _norm(x["w"]) not in WEAK) or best["w"]
                elif main_tp:
                    kw = main_tp[0]
                else:
                    continue
                icon, q = (main_tp[1], main_tp[2]) if main_tp else ("📌", "")
            adds.append({"start": round(w["s"], 3), "end": round(w["s"] + 3.0, 3), "source": "card", "anim": "pop",
                         "card": {"icon": icon, "text": kw.upper()}, "query_or_prompt": q, "x": 0.5, "y": 0.3, "w": 0.6, "label": False})
            pts.append(o)
            pts.sort()
            break
    return adds
