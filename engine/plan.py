"""EditPlan (CLAUDE.md mục 5): tạo bản nháp tự động bằng luật cố định, kiểm tra hợp lệ, luật tiết chế (6.3), JSON Patch.

Mọi thời gian trong plan tính theo VIDEO GỐC (giây). `cuts` = các đoạn bị cắt bỏ.
"""
from __future__ import annotations

import copy
import json
import re
import uuid
from pathlib import Path

from . import catalog as C
from .pipeline.cutter import is_filler, keep_segments

PLAN_VERSION = 2
MONEY = {"tỷ", "triệu", "nghìn", "ngàn", "đồng", "vnd", "usd", "đô", "k", "củ", "tr"}
UNITS = MONEY | {"%", "phần", "trăm", "m2", "m²", "mét", "năm", "tháng", "ngày", "giờ", "phút", "giây", "bước", "cách",
                 "lần", "người", "căn", "phòng", "tầng", "khách", "đơn", "video", "kênh", "follow", "view"}
POWER = {"sai", "lầm", "bí", "quyết", "miễn", "phí", "duy", "nhất", "ngay", "lập", "tức", "tuyệt", "đối", "quan", "trọng",
         "cảnh", "báo", "đừng", "không", "bao", "giờ", "sốc", "thật", "sự", "giảm", "tặng"}
WARNING = {"sai", "lầm", "đừng", "cảnh", "báo", "nguy", "hiểm", "lỗi", "mất", "lỗ"}


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:6]}"


def norm(w: str) -> str:
    return re.sub(r"[^\w%²]", "", w.lower())


# ------------------------------------------------------------------ cắt / giữ
def complement(ranges: list[list[float]], duration: float) -> list[list[float]]:
    out, t = [], 0.0
    for s, e in sorted(ranges):
        if s > t + 1e-3:
            out.append([round(t, 3), round(s, 3)])
        t = max(t, e)
    if duration - t > 1e-3:
        out.append([round(t, 3), round(duration, 3)])
    return out


def merge(ranges: list[list[float]]) -> list[list[float]]:
    out: list[list[float]] = []
    for s, e in sorted([list(r) for r in ranges if r[1] - r[0] > 1e-3]):
        if out and s <= out[-1][1] + 1e-3:
            out[-1][1] = max(out[-1][1], e)
        else:
            out.append([s, e])
    return [[round(s, 3), round(e, 3)] for s, e in out]


def protect_words(cuts: list[list[float]], words: list[dict]) -> list[list[float]]:
    """Chỗ cắt TỰ ĐỘNG không được lẹm vào chữ đang giữ (không `del`): Whisper ghi các chữ sát nhau nên đệm ±0,03 s
    của chỗ cắt / cắt lặng từng nuốt chữ đứng trước ("doanh [nghiệp]", "của [mình]", "làm [xong]"). Trừ khoảng của
    mọi chữ đang giữ khỏi chỗ cắt. Chỉ dùng lúc dựng tự động — chỗ người dùng tự cắt tay vẫn giữ nguyên."""
    # Thắng 30/10 "cắt sát quá, câu không hoàn chỉnh": mốc cuối chữ của Whisper SỚM hơn tiếng thật -> giữ thêm ĐUÔI chữ
    # (tới 0,14 s) và ĐẦU chữ (tới 0,06 s), nhưng không lấn sang chữ kế bên (kể cả chữ bị bỏ — tránh lọt nửa tiếng nói hỏng)
    allw = sorted((w["s"], w["e"]) for w in words)
    starts = [s for s, _ in allw]
    import bisect
    live = []
    for w in words:
        if w.get("del"):
            continue
        j = bisect.bisect_right(starts, w["s"])
        nxt_s = starts[j] if j < len(starts) else w["e"] + 1
        prv_e = max([e for s, e in allw[:j - 1] if e <= w["s"] + 0.01] or [w["s"] - 1])
        tail = min(0.14, max(0.0, nxt_s - w["e"] - 0.02))
        head = min(0.06, max(0.0, w["s"] - prv_e - 0.02))
        live.append((w["s"] - head, w["e"] + tail))
    live.sort()
    out: list[list[float]] = []
    for a, b in merge(cuts):
        parts = [[a, b]]
        for s, e in live:
            if e <= a or s >= b:
                continue
            nxt = []
            for c0, c1 in parts:
                if e <= c0 or s >= c1:
                    nxt.append([c0, c1])
                    continue
                if c0 < s:
                    nxt.append([c0, s])
                if e < c1:
                    nxt.append([e, c1])
            parts = nxt
        out += [[round(c0, 3), round(c1, 3)] for c0, c1 in parts if c1 - c0 > 0.04]
    return out


def keeps_of(plan: dict) -> list[list[float]]:
    """Đoạn giữ lại = phần bù của cuts + chữ bị xóa trong transcript."""
    dur = plan["source"]["duration"]
    removed = list(plan.get("cuts", []))
    for w in plan.get("words", []):
        if w.get("del"):
            removed.append([w["s"] + 0.02, w["e"] - 0.02] if w["e"] - w["s"] > 0.1 else [w["s"], w["e"]])
    keeps = [k for k in complement(merge(removed), dur) if k[1] - k[0] >= 0.12]
    # Bỏ mẩu "giữ" vụn không có lời (< 1,2 s, còn sót giữa các chữ đã xóa) -> hết nháy hình / giật tiếng
    live = [((w["s"] + w["e"]) / 2) for w in plan.get("words", []) if not w.get("del")]
    if live:
        import bisect
        def has_word(k):
            j = bisect.bisect_left(live, k[0])
            return j < len(live) and live[j] <= k[1]
        keeps = [k for k in keeps if k[1] - k[0] >= 1.5 or has_word(k)]
    return split_keeps(keeps, plan.get("splits") or [])


def split_keeps(keeps: list[list[float]], splits: list[float]) -> list[list[float]]:
    """Điểm tách (✂ cắt tại đầu đọc): chia 1 đoạn giữ thành 2 đoạn liền nhau để kéo giãn / xóa riêng."""
    if not splits:
        return keeps
    pts = sorted(splits)
    out = []
    for s, e in keeps:
        cur = s
        for p in pts:
            if cur + 0.05 < p < e - 0.05:
                out.append([cur, p])
                cur = p
        out.append([cur, e])
    return out


def cut_duration(plan: dict) -> float:
    return round(sum(e - s for s, e in keeps_of(plan)), 3)


def auto_cuts(words: list[dict], duration: float, vad, pace: dict | None = None) -> list[list[float]]:
    keeps = keep_segments(words, duration, vad, remove_fillers=True, pace=pace)  # từ đệm còn được đánh dấu del trong transcript
    cuts = complement([list(k) for k in keeps], duration)
    # bỏ vết cắt vụn (< 0,15 s ở giữa video): không đáng cắt mà dễ gây giật hình/tiếng
    return [c for c in cuts if c[1] - c[0] >= 0.15 or c[0] <= 0.01 or c[1] >= duration - 0.01]


# ------------------------------------------------------------------ bản nháp tự động
def _sentences(words: list[dict]) -> list[list[dict]]:
    out, cur = [], []
    has_eos = any(w.get("eos") for w in words)
    for i, w in enumerate(words):
        if w.get("del"):
            continue
        cur.append(w)
        gap = (words[i + 1]["s"] - w["e"]) if i + 1 < len(words) else 9
        # có dấu câu do AI thêm (eos) -> ngắt ĐÚNG câu; không có -> đoán theo khoảng nghỉ / 14 chữ như cũ
        if w.get("eos") or re.search(r"[.!?…]$", w["w"]) or (not has_eos and (gap > 0.7 or len(cur) >= 14)) \
                or (has_eos and (gap > 1.5 or len(cur) >= 40)):
            out.append(cur)
            cur = []
    if cur:
        out.append(cur)
    return out


def _emphasis_candidates(words: list[dict]) -> list[dict]:
    """Cụm số + đơn vị (2,5 tỷ / 30% / 3 bước) và cụm từ mạnh (sai lầm, miễn phí...)."""
    out = []
    live = [w for w in words if not w.get("del")]
    i = 0
    while i < len(live):
        w = live[i]
        n = norm(w["w"])
        if re.search(r"\d", n):
            grp = [w]
            j = i + 1
            while j < len(live) and len(grp) < 3 and (norm(live[j]["w"]) in UNITS or re.fullmatch(r"[\d.,]+", norm(live[j]["w"]))):
                grp.append(live[j])
                j += 1
            kind = "money" if any(norm(g["w"]) in MONEY for g in grp) else "number"
            # số trơn ("8", "10", "7 7") không có đơn vị -> không đáng làm chữ nhấn
            if len(grp) > 1 or re.search(r"%", w["w"]):
                out.append({"words": grp, "kind": kind, "score": 3 if kind == "money" else 2})
            i = j
            continue
        if n in POWER and i + 1 < len(live) and norm(live[i + 1]["w"]) in POWER:
            grp = [w, live[i + 1]]
            kind = "warning" if n in WARNING else "power"
            out.append({"words": grp, "kind": kind, "score": 1.5})
            i += 2
            continue
        i += 1
    return out


def text_of(ws: list[dict]) -> str:
    t = " ".join(re.sub(r"[\"“”]", "", w["w"]).strip() for w in ws)
    # số Whisper tách rời: "12 ,5" -> "12,5"; "4 .800" -> "4.800"; "8 -6 %" -> "8-6%"
    t = re.sub(r"(\d)\s*([.,])\s*(\d)", r"\1\2\3", t)
    t = re.sub(r"(\d)\s*-\s*(\d)", r"\1-\2", t)
    t = re.sub(r"(\d)\s*%", r"\1%", t)
    return re.sub(r"[,.;:!?…]+$", "", t).upper()


STOP = set("và là thì mà của có được này nó cho các những một như để với cái bây giờ đã sẽ đang em anh chị mình rất lại "
           "cũng khi nếu vì nên ra vào nhé nha ạ ơi ở trong đi thế đấy đó luôn rồi không chưa hay hoặc".split())


def _plain(w: dict) -> str:
    return re.sub(r"[\"“”,.;:!?…]", "", w["w"]).strip()


def _auto_scenes(sents: list[list[dict]], dur: float, P: dict) -> list[dict]:
    """Cảnh đồ hoạ toàn màn hình kiểu Hinton Reels: liệt kê (A, B, C) -> scene_list; ngày xưa ... bây giờ ... -> scene_compare.
    Thưa: tối đa ~1 cảnh / 15 giây, không cảnh trong 2 giây đầu (để hook)."""
    out, last = [], -99.0
    for snt in sents:
        s0, e0 = snt[0]["s"], snt[-1]["e"]
        if s0 < 2.0 or s0 - last < 4.0 or e0 - s0 < 1.6:
            continue
        txt = " ".join(w["w"] for w in snt)
        low = txt.lower()
        # 1) liệt kê: >= 3 vế ngắn ngăn bằng dấu phẩy
        parts = [p.strip(" .!?…") for p in txt.split(",")]
        title = ""
        if parts and len(parts[0].split()) > 4:      # "Ngày xưa phải dùng DaVinci Resolve" -> tiêu đề + vế đầu
            ws0 = parts[0].split()
            title, parts[0] = " ".join(ws0[:-2]), " ".join(ws0[-2:])
        if len(title.split()) > 6:
            title = ""
        edge = {"thôi", "và", "là", "thì", "đều", "nhé", "nha", "còn", "cả", "hoặc"}
        def tidy(p):
            ws = p.split()
            while ws and ws[0].lower() in edge: ws.pop(0)
            while ws and ws[-1].lower() in edge: ws.pop()
            return " ".join(ws)
        parts = [tidy(p) for p in parts]
        short = [p for p in parts if 0 < len(p.split()) <= 4]
        if len(parts) >= 3 and len(short) >= 3:
            items = [p.upper() if len(p) <= 3 else p[:1].upper() + p[1:] for p in short[:4]]
            out.append({"id": new_id("scene"), "start": round(s0, 3), "end": round(min(e0 + 0.4, s0 + 5.5), 3),
                        "text": title + "|" + "|".join(items), "effect": "scene_list", "sfx": "pop" if P.get("sfx") else None,
                        "color": P.get("sub_accent"), "size": 1.0, "x": 0.5, "y": 0.5, "locked": False})
            last = s0
            continue
        # 2) đối lập trước ⟶ giờ (không dùng cho tiền: màn hình sạch khi nói về tiền)
        m = re.search(r"(ngày xưa|trước đây|trước kia|trước)\s+(.{3,40}?)\s*(?:,|thì)?\s*(bây giờ|giờ|hiện tại|nay)\s+(.{2,40})", low)
        if m and not re.search(r"\d+\s*(k|nghìn|ngàn|triệu|tỷ|tỉ|đồng|đ)\b", low):
            cl = lambda x: re.sub(r"[.,!?…]+$", "", " ".join(x.split()[:4]))  # noqa: E731
            old, new = cl(m.group(2)), cl(m.group(4))
            out.append({"id": new_id("scene"), "start": round(s0, 3), "end": round(min(e0 + 0.4, s0 + 5), 3),
                        "text": f"{m.group(1).capitalize()}|{old}|{m.group(3).capitalize()}|{new}", "effect": "scene_compare",
                        "sfx": "whoosh" if P.get("sfx") else None, "color": P.get("sub_accent"), "size": 1.0,
                        "x": 0.5, "y": 0.5, "locked": False})
            last = s0
    return out[: max(5, int(dur // 6))]


def _text_y(faces: list | None, info: dict, P: dict) -> float:
    """Độ cao đặt chữ nhấn / câu nổi bật để KHÔNG che mặt: mặt ở đâu (trung vị tâm mặt, dò mặt) -> chữ ở trên đầu nếu còn
    chỗ (dưới vùng 9% trên của TikTok), không thì dưới cằm nhưng vẫn trên phụ đề. Không dò được mặt -> 0,16 (trên cao)."""
    sub_y = P.get("sub_y", 0.72)
    ys = sorted(f["y"] for f in (faces or []) if isinstance(f, dict) and f.get("y") is not None)
    if not ys:
        return 0.16 if sub_y > 0.5 else 0.66
    fy = ys[len(ys) // 2]
    half = 0.13 if info.get("height", 1) > info.get("width", 1) else 0.2     # nửa chiều cao đầu (dọc ~13% khung)
    above = fy - half - 0.07
    if above >= 0.12:
        return round(max(0.12, min(above, 0.22)), 3)
    below = fy + half + 0.07
    return round(min(below, sub_y - 0.1), 3)


def _punctuate(words: list[dict]) -> None:
    """Gắn cờ `eos` (hết câu) cho chữ cuối mỗi câu theo AI mạng; lỗi / không có AI -> để nguyên (dùng luật đoán câu)."""
    if not words or any(w.get("eos") for w in words):
        return
    try:
        from gateway.brain import ollama
        ends = ollama.punctuate([str(w["w"]).strip() for w in words])
    except Exception:
        ends = None
    for i in ends or []:
        if 0 <= i < len(words):
            words[i]["eos"] = True


def _subtract(cuts: list[list[float]], a: float, b: float) -> list[list[float]]:
    """Bỏ khoảng [a, b] khỏi danh sách vết cắt (trả lại phần video đó)."""
    out = []
    for s, e in cuts:
        if e <= a or s >= b:
            out.append([s, e])
            continue
        if s < a - 0.01:
            out.append([s, a])
        if e > b + 0.01:
            out.append([b, e])
    return out


def _sync_del_to_cuts(plan: dict, tw: list[dict], dur: float) -> None:
    """Đồng bộ các dãy chữ vừa đánh dấu `del=True` vào `plan['cuts']` và chạy `protect_words` để mép cắt luôn sạch,
    không bỏ sót khe trống nhỏ giữa các chữ bị xóa và không lẹm vào chữ đang giữ."""
    spans: list[list[float]] = []
    i, n = 0, len(tw)
    while i < n:
        if not tw[i].get("del"):
            i += 1
            continue
        j = i
        while j + 1 < n and tw[j + 1].get("del") and tw[j + 1]["s"] - tw[j]["e"] <= 1.5:
            j += 1
        # dãy ≥ 2 chữ bị xóa hoặc 1 chữ dài ≥ 0.25 s -> đưa luôn vào vết cắt chính
        if j > i or tw[j]["e"] - tw[i]["s"] >= 0.25:
            spans.append([max(0.0, tw[i]["s"] - 0.02), min(dur, tw[j]["e"] + 0.02)])
        i = j + 1
    if spans:
        plan["cuts"] = merge(plan.get("cuts", []) + spans)
    plan["cuts"] = protect_words(plan.get("cuts", []), tw)


def _dedupe_seam_clauses(plan: dict, tw: list[dict]) -> int:
    """Sau khi cắt 1 lượt, hai đoạn giữ `A` và `B` nối vào nhau qua vết cắt `‖`. Nếu đuôi của `A` (sau dấu câu / chỗ nghỉ)
    là câu nói dở rồi đầu của `B` nói lại cùng ý đó (kể cả lệch 1–2 chữ đệm như 'Cái cách mà mình làm ‖ Cách mình làm…'),
    bỏ đuôi nói dở của `A` để chỗ nối `A ‖ B` trôi chảy, không lặp ý mở đầu câu."""
    from . import illus
    nm = lambda w: illus._norm(w["w"])
    n_cut = 0
    keeps = keeps_of(plan)
    inside = lambda w, k: k[0] - 0.01 <= w["s"] and w["e"] <= k[1] + 0.01
    groups = [[w for w in tw if not w.get("del") and inside(w, k)] for k in keeps]
    for gi in range(len(groups) - 1):
        A, B = groups[gi], groups[gi + 1]
        if not A or not B or B[0]["s"] - A[-1]["e"] > 18.0:
            continue
        # Tìm đầu mệnh đề cuối cùng trong đoạn A (tối đa 9 chữ cuối của A)
        c_start = max(0, len(A) - 9)
        for k in range(len(A) - 1, max(0, len(A) - 10), -1):
            prev_w = A[k - 1] if k > 0 else None
            if prev_w is None or prev_w.get("eos") or re.search(r"[.!?…]$", str(prev_w["w"]).strip()) or A[k]["s"] - prev_w["e"] >= 0.35:
                c_start = k
                break
        tail = A[c_start:]
        if not (2 <= len(tail) <= 9) or any(str(w["w"]).rstrip().endswith((",", ";")) for w in tail):
            continue
        head = B[:len(tail) + 4]
        T = [nm(w) for w in tail if nm(w)]
        H = [nm(w) for w in head if nm(w)]
        if len(T) < 2 or len(H) < len(T):
            continue
        content_T = [x for x in T if x not in illus.STOP and x not in illus.FILLER_ONLY]
        lost = [x for x in T[:-1] if x not in illus.STOP and x not in illus.FILLER_ONLY and x not in H]
        fresh = [x for x in H[:len(T)] if x not in illus.STOP and x not in illus.FILLER_ONLY and x not in T]
        if not content_T or lost or fresh:
            continue
        if illus._lcs(T, H) / len(T) >= 0.75:
            for w in tail:
                w["del"] = True
            n_cut += len(tail)
    return n_cut


def _clean_crumbs(plan: dict, tw: list[dict], dur: float) -> int:
    """Dọn mẩu vụn / mẩu nói dở kẹp giữa các vết cắt:
    1. 1–2 chữ đệm lẻ (< 1.5 s) kẹp giữa 2 vết cắt mà toàn chữ đệm hoặc lặp chữ ngay sau.
    2. Cụm chữ lẻ (<= 5 chữ, < 2.5 s) bị kẹp giữa các vết cắt mà >= 60% chữ nội dung xuất hiện lại trong 12s tới (mẩu nói lại bị cắt sót).
    3. Mẩu ngắn cụt ngủn (< 1.2 s, <= 3 chữ) kẹp giữa các vết cắt ở đầu video (< 25 s) không tạo thành câu trọn vẹn."""
    from . import illus
    nm = lambda w: illus._norm(w["w"])
    n_crumb = 0
    changed = True
    while changed:
        changed = False
        live = [w for w in tw if not w.get("del")]
        keeps = keeps_of(plan)
        for ki, k in enumerate(keeps):
            lw = [w for w in tw if not w.get("del") and k[0] - 0.01 <= w["s"] and w["e"] <= k[1] + 0.01]
            if not lw:
                continue
            k_dur = k[1] - k[0]
            n_words = len(lw)
            toks = [nm(w) for w in lw]
            after_words = [w for w in live if w["s"] > k[1] and w["s"] <= k[1] + 12.0][:25]
            after_toks = [nm(w) for w in after_words]

            # 1. Đoạn giữ chỉ còn 1–2 chữ lẻ (< 1.5 s) toàn chữ đệm hoặc lặp ngay sau
            weak = all(t in illus.STOP or t in illus.FILLER_ONLY or t in after_toks[:6] for t in toks)
            if k_dur < 1.5 and n_words <= 2 and weak and k[0] > 0.5 and k[1] < dur - 0.5:
                for w in lw:
                    w["del"] = True
                plan["cuts"] = merge(plan.get("cuts", []) + [[k[0], k[1]]])
                n_crumb += n_words
                changed = True
                break

            # 2. Mẩu nói dở / lặp lại: cụm <= 5 chữ, < 2.5s kẹp giữa vết cắt mà >= 60% chữ nội dung xuất hiện lại trong 12s tới
            content_toks = [t for t in toks if t not in illus.STOP and t not in illus.FILLER_ONLY]
            if k_dur < 2.5 and n_words <= 5 and content_toks and k[0] > 0.5:
                repeated_content = sum(1 for t in content_toks if t in after_toks)
                if repeated_content / len(content_toks) >= 0.60:
                    for w in lw:
                        w["del"] = True
                    plan["cuts"] = merge(plan.get("cuts", []) + [[k[0], k[1]]])
                    n_crumb += n_words
                    changed = True
                    break

            # 3. Mẩu ngắn cụt ngủn (< 1.2s, <= 3 chữ) kẹp giữa 2 vết cắt (hoặc đầu video < 25s) mà không phải câu trọn vẹn
            is_surrounded = (ki > 0 or k[0] > 1.0) and (ki < len(keeps) - 1 or k[1] < dur - 1.0)
            if k_dur < 1.2 and n_words <= 3 and is_surrounded and k[0] < 25.0:
                for w in lw:
                    w["del"] = True
                plan["cuts"] = merge(plan.get("cuts", []) + [[k[0], k[1]]])
                n_crumb += n_words
                changed = True
                break

    return n_crumb


def _final_read(plan: dict, tw: list[dict], pass_num: int = 1, ai_note: str = "") -> tuple[int, int, int, bool]:
    """Một vòng đọc lại bản đã cắt: ghép lời CÒN GIỮ thành đoạn liền (đánh dấu ‖ ở chỗ cắt) -> dò lặp chuỗi + AI đọc như
    người xem từ đầu đến cuối xem đã mượt chưa: bỏ chữ còn lặp, trả lại chữ ở chỗ nối bị cụt.
    Trả về (n_run_local, n_ai_cut, n_ai_back, ai_checked)."""
    from . import illus
    keeps = keeps_of(plan)
    inside = lambda w: any(k[0] - 0.01 <= w["s"] and w["e"] <= k[1] + 0.01 for k in keeps)
    live = [w for w in tw if not w.get("del") and inside(w)]
    if len(live) < 12:
        return 0, 0, 0, False
    norm_ = lambda w: illus._norm(w["w"])
    n_run = _dedupe_runs(live, norm_, illus.STOP)
    if n_run:
        live = [w for w in live if not w.get("del")]
    if len(live) < 20:
        return n_run, 0, 0, False
    parts, prev = [], None
    for w in live:
        if prev is not None and any(x.get("del") or not inside(x) for x in tw[prev["id"] + 1:w["id"]]):
            parts.append("‖")
        parts.append(f'{w["id"]}:{w["w"]}')
        prev = w
    try:
        from gateway.brain import ollama
        res = ollama.final_read(" ".join(parts), pass_num=pass_num, ai_note=ai_note)
    except Exception:
        res = None
    if not res:
        return n_run, 0, 0, False
    pos = {w["id"]: n for n, w in enumerate(live)}
    n_cut = 0
    for i in res["cut"][: max(1, len(live) * 8 // 100)]:
        if i not in pos:
            continue
        n = pos[i]
        w = live[n]
        if norm_(w) in illus.FILLER_ONLY:
            w["del"] = True
            n_cut += 1
            continue
        # chỉ bỏ LẦN NÓI TRƯỚC: chữ phải được nói lại trong 8 chữ SAU nó, giữa hai lần không có dấu phẩy (liệt kê giữ nguyên)
        nxt = [norm_(x) for x in live[n + 1:n + 9]]
        if norm_(w) not in nxt:
            continue
        j = n + 1 + nxt.index(norm_(w))
        if any(str(x["w"]).rstrip().endswith((",", ";")) for x in live[n:j]):
            continue
        w["del"] = True
        n_cut += 1
    n_back = 0
    for i in res["broken"]:
        if i not in pos or pos[i] == 0:
            continue
        a, b = live[pos[i] - 1]["id"], i
        gone = [x for x in tw[a + 1:b]]
        if not 1 <= len(gone) <= 5:
            continue
        nxt = [norm_(x) for x in live[pos[i]:pos[i] + 6]]
        if any(norm_(x) in nxt for x in gone if norm_(x) not in illus.STOP):      # trả lại sẽ tạo lặp -> thôi
            continue
        for x in gone:
            x["del"] = False
            plan["cuts"] = _subtract(plan["cuts"], x["s"] - 0.05, x["e"] + 0.05)
        n_back += 1
    return n_run, n_cut, n_back, True


def _polish_until_smooth(plan: dict, tw: list[dict], dur: float, step=None, ai_note: str = "") -> str | None:
    """Vòng lặp đọc lại nội dung đã cắt xem đã trôi chảy chưa — làm lặp lại nhiều vòng đến khi không còn chữ lặp,
    không còn mẩu nói dở ở mép cắt và không còn chỗ nối cụt (tối đa 4 vòng) rồi mới dừng để bắt đầu làm phụ đề/hiệu ứng."""
    from . import illus
    norm_ = lambda w: illus._norm(w["w"])
    passes_log: list[str] = []
    total_stitched = 0
    last_ai_sig = ""
    MAX_PASSES = 4
    for vong in range(1, MAX_PASSES + 1):
        if step:
            step("nao", f"Bước 2/3 (Vòng {vong}): Đọc lại nội dung đã cắt để kiểm tra độ trôi chảy…", min(0.42, 0.20 + vong * 0.05))
        keeps = keeps_of(plan)
        inside = lambda w: any(k[0] - 0.01 <= w["s"] and w["e"] <= k[1] + 0.01 for k in keeps)
        live = [w for w in tw if not w.get("del") and inside(w)]
        if len(live) < 10:
            break
        # 1) Dò cụm lặp xuyên vết cắt + mệnh đề nói dở ở mép cắt
        n_run = _dedupe_runs(live, norm_, illus.STOP)
        if n_run:
            _sync_del_to_cuts(plan, tw, dur)
        n_seam = _dedupe_seam_clauses(plan, tw)
        if n_seam:
            _sync_del_to_cuts(plan, tw, dur)
        # 2) Khớp liền mạch cùng một lần nói (không ghép đầu lần 1 với đuôi lần 2)
        n_stitch = _stitch_takes(plan, tw)
        total_stitched += n_stitch
        if n_stitch:
            _sync_del_to_cuts(plan, tw, dur)
        # 3) Dọn mẩu vụn 1–2 chữ đệm kẹp giữa 2 vết cắt
        n_crumb = _clean_crumbs(plan, tw, dur)
        if n_crumb:
            _sync_del_to_cuts(plan, tw, dur)
        # 4) Ghép toàn bộ lời đã cắt và đọc lại từ đầu đến cuối xem đã mượt chưa
        keeps = keeps_of(plan)
        inside = lambda w: any(k[0] - 0.01 <= w["s"] and w["e"] <= k[1] + 0.01 for k in keeps)
        live = [w for w in tw if not w.get("del") and inside(w)]
        sig = " ".join(f"{w['id']}:{w['w']}" for w in live)
        n_run2, n_ai_cut, n_ai_back = 0, 0, 0
        if sig != last_ai_sig:
            n_run2, n_ai_cut, n_ai_back, ai_ok = _final_read(plan, tw, pass_num=vong, ai_note=ai_note)
            if n_run2 or n_ai_cut or n_ai_back:
                _sync_del_to_cuts(plan, tw, dur)
            keeps_after = keeps_of(plan)
            inside_after = lambda w: any(k[0] - 0.01 <= w["s"] and w["e"] <= k[1] + 0.01 for k in keeps_after)
            last_ai_sig = " ".join(f"{w['id']}:{w['w']}" for w in tw if not w.get("del") and inside_after(w))
            if not ai_ok:
                last_ai_sig = sig
        n_total_run = n_run + n_run2
        changes = n_total_run + n_seam + n_stitch + n_crumb + n_ai_cut + n_ai_back
        details = []
        if n_total_run:
            details.append(f"bỏ {n_total_run} chữ lặp cụm")
        if n_seam:
            details.append(f"gọt {n_seam} chữ nói dở ở mép cắt")
        if n_stitch:
            details.append(f"khớp {n_stitch} mối nối cùng lần nói")
        if n_crumb:
            details.append(f"dọn {n_crumb} mẩu đệm lẻ")
        if n_ai_cut:
            details.append(f"AI bỏ {n_ai_cut} chữ còn lặp")
        if n_ai_back:
            details.append(f"AI nối lại {n_ai_back} chỗ cụt")
        if details:
            passes_log.append(f"Vòng {vong}: " + ", ".join(details))
        else:
            passes_log.append(f"Vòng {vong}: đọc lại toàn bài — mạch lời trôi chảy, mượt 100%")
            break
    plan["smooth_passes"] = passes_log
    plan["stitched"] = total_stitched
    return " · ".join(passes_log) if passes_log else None


def _stitch_takes(plan: dict, tw: list[dict]) -> int:
    """Đoạn người nói NÓI LẠI nhiều lần, các bước bỏ lặp hay ghép MẨU ĐẦU của lần nói này với PHẦN SAU của lần nói khác
    ("Với chi phí" lần 3 ‖ "từ 100 đến 200 nghìn" lần 4) -> giọng, tư thế lệch -> giật. Sửa 2 kiểu:
    (1) đuôi đoạn giữ trước vết cắt (1–4 chữ) trùng với chữ NGAY TRƯỚC đoạn giữ sau (trong phần bị bỏ) -> bỏ đuôi đó, lấy lại
        mấy chữ cùng lần nói với đoạn sau => câu liền một lần nói, bớt 1 chỗ ghép.
    (2) mẩu giữ lẻ ≤ 1,2 s / ≤ 3 chữ, chữ đầu = chữ đầu đoạn giữ sau (cách ≤ 8 s) = lần nói hỏng ("để theo ‖ để xe có thể…") -> bỏ.
    Trả số chỗ đã sửa."""
    from . import illus
    nm = lambda w: illus._norm(w["w"])
    n_fix = 0
    for _ in range(40):
        keeps = keeps_of(plan)
        inside = lambda w, k: k[0] - 0.01 <= w["s"] and w["e"] <= k[1] + 0.01
        groups = [[w for w in tw if not w.get("del") and inside(w, k)] for k in keeps]
        changed = False
        for gi in range(len(groups) - 1):
            A, B = groups[gi], groups[gi + 1]
            if not A or not B:
                continue
            # (2) mẩu nói hỏng
            if keeps[gi][1] - keeps[gi][0] <= 1.2 and len(A) <= 3 and nm(A[0]) == nm(B[0]) and B[0]["s"] - A[-1]["e"] <= 8.0:
                for w in A:
                    w["del"] = True
                n_fix += 1
                changed = True
                break
            # (1) nối cùng lần nói
            gap = [w for w in tw if A[-1]["id"] < w["id"] < B[0]["id"]]
            done = False
            for n in (4, 3, 2, 1):
                # lần nói sau có thể chen thêm ≤ 2 chữ trước đoạn giữ sau ("Với chi phí | … Với chi phí CHỈ | từ 100…")
                for j in (0, 1, 2):
                    if len(A) < n or len(gap) < n + j:
                        continue
                    tail, prev = A[-n:], gap[len(gap) - n - j:len(gap) - j]
                    if [nm(w) for w in tail] != [nm(w) for w in prev] or all(nm(w) in illus.STOP for w in tail):
                        continue
                    if n == 1 and j:
                        continue            # 1 chữ + chữ chen giữa: quá dễ trùng nhầm
                    back = gap[len(gap) - n - j:]
                    for w in tail:
                        w["del"] = True
                    for w in back:
                        w["del"] = False
                    plan["cuts"] = _subtract(plan["cuts"], back[0]["s"] - 0.08, B[0]["s"])
                    n_fix += 1
                    done = True
                    break
                if done:
                    break
            if done:
                changed = True
                break
            if changed:
                break
        if not changed:
            break
    return n_fix


def _say_end(tw: list[dict], st: float, text: str, seg_end: float) -> float:
    """Câu nổi bật hiện tới khi người nói NÓI XONG câu đó (Thắng 30/10: trước đây tắt sau 2,6 s, giữa câu): đọc qua các
    chữ của cụm nổi bật rồi tiếp tới hết câu (dấu câu / eos / nghỉ > 0,6 s / hết ý), +0,25 s. Tối thiểu 2 s, tối đa 6 s."""
    live = [w for w in tw if not w.get("del") and w["s"] >= st - 0.05 and w["s"] <= seg_end + 0.05]
    end, need = st + 2.0, len(text.split())
    for i, w in enumerate(live):
        end = w["e"]
        nxt = live[i + 1]["s"] if i + 1 < len(live) else 9e9
        stop = w.get("eos") or re.search(r"[.!?…]$", str(w["w"]).strip())
        # chữ trên màn hình có thể dài hơn lời nói ("LƯU TRỮ LỊCH SỬ…" / nói "lịch sử…") -> dấu câu được dừng sớm 2 chữ
        if (stop and i + 1 >= need - 2) or (i + 1 >= need and nxt - w["e"] > 0.6):
            break
        if w["e"] - st > 6.0:
            break
    return round(min(st + 6.0, max(st + 2.0, end + 0.25)), 3)


def _dedupe_runs(live: list[dict], norm_, stop) -> int:
    """Không cần AI: trong lời CÒN GIỮ, cụm ≥ 3 chữ y hệt được nói lại trong vòng 35 chữ ("một trong những cách để làm
    sao để có thể là | Một trong những cách làm sao để gom…") -> bỏ lần nói TRƯỚC (từ đầu cụm tới lần nói lại).
    Cụm phải có chữ mang nghĩa; lần trước có dấu phẩy (liệt kê) -> giữ."""
    n_cut, n = 0, 0
    keys = [norm_(w) for w in live]
    while n < len(live):
        hit = None
        for L in (6, 5, 4, 3):          # KHÔNG dò cụm 2 chữ: "quản trị doanh nghiệp, quản trị khách hàng" là liệt kê
            run = keys[n:n + L]
            if len(run) < L or all(k in stop for k in run):
                continue
            hit = next((m for m in range(n + L, min(len(live) - L, n + 35) + 1) if keys[m:m + L] == run), None)
            if hit:
                # lần nói lại phải chứa gần hết ý lần trước: tối đa 2-3 chữ mang nghĩa của lần trước không được nói lại
                # (liệt kê "bao nhiêu này số đơn bao nhiêu công nợ | bao nhiêu này" mất 4 chữ -> giữ)
                again = set(keys[hit:hit + (hit - n) + 10])
                lost = {k for k in keys[n + L:hit] if k not in stop and k not in again}
                max_lost = 3 if (hit - n >= 10 and L >= 4) else 2
                if len(lost) > max_lost:
                    hit = None
            if hit:
                break
        if hit and not any(str(w["w"]).rstrip().endswith((",", ";")) for w in live[n:hit]):
            for w in live[n:hit]:
                w["del"] = True
            n_cut += hit - n
            n = hit
        else:
            n += 1
    return n_cut


def _snap_to_quiet(plan: dict, tw: list[dict], wav) -> int:
    """Ý 2: dời MÉP CẮT về điểm LẶNG NHẤT của âm thanh thật (năng lượng từng 10 ms) trong ±0,12 s quanh mép — mốc chữ của
    Whisper lệch 0,1–0,2 s nên cắt theo mốc chữ hay nuốt đuôi chữ trước / lọt tiếng chữ bỏ. Dời cả mép vết cắt (`cuts`) lẫn
    mép chữ bị xóa (`del`) — keeps_of() / keepsOf() trong renderer tính theo đúng 2 thứ đó nên bản xem / bản xuất khớp."""
    try:
        import wave
        import numpy as np
        with wave.open(str(wav), "rb") as f:
            sr = f.getframerate()
            x = np.frombuffer(f.readframes(f.getnframes()), dtype=np.int16).astype(np.float32)
    except Exception:
        return 0
    hop = sr // 100
    n = len(x) // hop
    if n < 10:
        return 0
    rms = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(axis=1) + 1e-6)

    def quiet(a: float, b: float) -> float | None:
        i0, i1 = max(0, int(a * 100)), min(n - 1, int(b * 100))
        if i1 - i0 < 2:
            return None
        k = int(np.argmin(rms[i0:i1 + 1])) + i0
        return round(k / 100 + 0.005, 3)

    moved = 0
    # mép chữ bị xóa nằm sát chữ đang giữ
    for i, w in enumerate(tw):
        if not w.get("del"):
            continue
        prv = tw[i - 1] if i > 0 else None
        nxt = tw[i + 1] if i + 1 < len(tw) else None
        if prv is not None and not prv.get("del"):                  # [giữ][XÓA…: dời đầu chữ xóa về chỗ lặng sau chữ giữ
            q = quiet(prv["e"] - 0.03, min(w["s"] + 0.12, w["e"] - 0.05))
            if q and q > w["s"] - 0.02:
                w["s"] = max(w["s"], q - 0.02)
                moved += 1
        if nxt is not None and not nxt.get("del"):                  # …XÓA][giữ]: dời cuối chữ xóa về chỗ lặng trước chữ giữ
            q = quiet(max(w["e"] - 0.12, w["s"] + 0.05), nxt["s"] + 0.03)
            if q and q < w["e"] + 0.02:
                w["e"] = min(w["e"], q + 0.02)
                moved += 1
    # mép vết cắt (khoảng lặng / nói lại / rút gọn)
    live = [w for w in tw if not w.get("del")]
    out = []
    for a, b in plan.get("cuts", []):
        before = [w for w in live if w["e"] <= a + 0.05][-1:]
        after = [w for w in live if w["s"] >= b - 0.05][:1]
        if before:
            q = quiet(before[0]["e"] - 0.03, a + 0.12)
            if q and q > a and q < b - 0.05:
                a = q
                moved += 1
        if after:
            q = quiet(b - 0.12, after[0]["s"] + 0.03)
            if q and q < b and q > a + 0.05:
                b = q
                moved += 1
        out.append([round(a, 3), round(b, 3)])
    plan["cuts"] = merge(out)
    return moved


def _outro(brain: dict | None, sents: list[list[dict]], words: list[dict]) -> dict:
    """Chữ khung kết (nền mờ): bộ não mạng viết từ câu kêu gọi cuối (phải là lời người nói, ≥ 50%); không có -> câu kêu gọi
    luật tìm được ("Để lại comment…"), không có nữa -> "Theo dõi để xem thêm"."""
    o = (brain or {}).get("outro") or {}
    tail = [w for w in words if not w.get("del")][-160:]
    clip = lambda x, n: " ".join(str(x or "").split()[:n])
    txt, sub = clip(o.get("text"), 8), clip(o.get("sub"), 9)
    if (brain or {}).get("cloud") and txt and _from_idea(txt, tail, 0.5):
        return {"text": txt, "sub": sub if (not sub or _from_idea(sub, tail, 0.4)) else "", "sec": 3.5}
    c = _auto_cta(sents) or {}
    return {"text": str(c.get("text") or "Theo dõi để xem thêm").rstrip(" →"), "sub": "", "sec": 3.5}


def _auto_cta(sents: list[list[dict]]) -> dict | None:
    """Nút kêu gọi cuối video: ưu tiên câu 'để lại comment / inbox', rồi 'liên hệ / nhắn tin / đăng ký / theo dõi' (trong 40% cuối)."""
    tail = sents[int(len(sents) * 0.6):] or sents
    for pat in (r"để lại|comment|bình luận|inbox|cmt", r"liên hệ|nhắn tin|đăng ký|follow|theo dõi"):
        for snt in reversed(tail):
            ws = [_plain(w) for w in snt]
            low = [w.lower() for w in ws]
            idx = next((i for i, w in enumerate(low) if re.search(pat, w) or re.search(pat, " ".join(low[i:i + 2]))), None)
            if idx is None:
                continue
            seg = [w for w in ws[idx:idx + 10] if w]
            while seg and seg[-1].lower() in ("nhé", "nha", "nhá", "ạ", "nhe", "luôn", "để", "cho", "là"):
                seg.pop()
            txt = re.sub(r"\b(hoặc là|hay là)\b", "hoặc", " ".join(seg))
            return {"text": txt[:1].upper() + txt[1:] + " →", "sec": 4.0}
    return {"text": "Theo dõi để xem thêm →", "sec": 3.0}


def _ai_review_restarts(restarts: list[dict], maybe: list[dict], topic: str, full_story: str = "") -> tuple[list[dict], str | None]:
    """Kết hợp: CODE tìm chỗ nghi nói lại (cả chỗ luật định cắt lẫn chỗ lưỡng lự) -> AI ĐỌC TRƯỚC TOÀN BỘ NỘI DUNG VIDEO 1 LẦN
    rồi duyệt cắt/giữ từng chỗ -> code cắt theo ranh giới chữ. Không có AI mạng -> giữ luật."""
    # lặp Y NGUYÊN liền nhau ("đây là | đây là", "Zalo | Zalo") chắc chắn cắt -> không cần hỏi AI (đỡ ~1/2 thời gian)
    same = lambda r: [norm(w) for w in r["text"].split()] == [norm(w) for w in r["after"].split()][:len(r["text"].split())]  # noqa: E731
    ask = [r for r in restarts if not same(r)]
    items = [{**r, "rule": "cat"} for r in ask] + [{**m, "rule": "giu"} for m in maybe]
    if not items:
        return restarts, None
    try:
        from gateway.brain import ollama
        verdict = ollama.review_restarts(items, topic, full_story=full_story)
        label = ollama.label(ollama.LAST["model"]) if verdict else ""
    except Exception:
        verdict = None
    if not verdict:
        return restarts, None
    final, kept_back, added = [r for r in restarts if same(r)], 0, 0
    for r, v in zip(ask, verdict[:len(ask)]):
        if v is False:                    # AI: bỏ đi sẽ mất ý (liệt kê / nhấn mạnh) -> trả chữ lại
            for w in r["ws"]:
                w["del"] = False
            kept_back += 1
        else:
            final.append(r)
    for m, v in zip(maybe, verdict[len(ask):]):
        if v is True and not any(w.get("del") for w in m["ws"]):   # không đụng chữ đã xử lý ở chỗ khác
            for w in m["ws"]:
                w["del"] = True
            final.append(m)
            added += 1
    return final, f"AI ({label}) duyệt {len(items)} chỗ: giữ lại {kept_back} chỗ luật định cắt, cắt thêm {added} chỗ lưỡng lự"


MOTIONS = ["zoom_in", "pan_left", "zoom_out", "pan_right", "diagonal"]
AMBIENT_FX = {"handheld", "bw_to_color", "vignette_focus", "sparkle", "confetti"}
MOODS = {"chuyen_y_lon", "cao_trao", "vui", "bat_ngo", "dau", "gioi_thieu", "ke_chuyen_cu"}
PAST = re.compile(r"ngày xưa|hồi (đó|xưa|trước|còn|mới)|trước (đây|kia)|năm (ấy|đó)|lúc (đó|ấy|trước)|thời (đó|điểm đó)|cách đây")


def _auto_fx(plan: dict, bts: list[dict], moods: dict, P: dict, preset: str, screens: list, dur: float,
             sections: list | None = None) -> None:
    """Chọn chuyển cảnh + hiệu ứng tự viết THEO NỘI DUNG từng ý (chức năng câu ở beats.py + tâm trạng do bộ não đọc cả bài),
    chỉ lấy trong bộ của phong cách (catalog.FX_SETS); chuyển cảnh chỉ đặt đúng ở vết cắt thật."""
    fx = C.FX_SETS.get(preset, C.FX_DEFAULT)
    keeps = keeps_of(plan)
    sfx_on = bool(P.get("sfx"))
    # --- chuyển cảnh: ý chuyển sang phần mới + có vết cắt ngay đầu ý
    trs, n_tr = fx["transitions"], 0
    last = [it["at"] for it in plan["transitions"]]
    # Thắng 30/10: chuyển cảnh QUA TỪNG PHẦN NỘI DUNG (nói đủ 1 phần mới chuyển). Phần do bộ não đọc cả bài chia (sections);
    # không có AI -> luật: ý "chuyển ý" / đổi nói-với-bạn <-> cho-bạn-xem, mỗi phần ≥ 20 s
    if not sections:
        sections, prev = [], 0.0
        for j, b in enumerate(bts[1:], 1):
            if (b["func"] == "chuyen_y" or moods.get(b["s"]) == "chuyen_y_lon" or bts[j - 1]["mode"] != b["mode"]) \
                    and b["func"] != "ket" and b["s"] - prev >= 20:
                sections.append(b["s"])
                prev = b["s"]
    for st in sections:
        if not trs or st < 4 or st > dur - 5 or any(abs(st - a) < 12 for a in last):
            continue
        cut = next((k[0] for i, k in enumerate(keeps) if i and st - 0.5 <= k[0] <= st + 0.8 and k[0] - keeps[i - 1][1] > 0.12), st)
        code = trs[n_tr % len(trs)]
        plan["transitions"].append({"id": new_id("tr"), "at": round(cut, 3), "effect": code, "locked": False, "beat": "phan_moi",
                                    "sfx": C.DEFAULT_SFX.get(code) if sfx_on and P.get("sfx_on_transition", True) else None})
        last.append(cut)
        n_tr += 1
    for j, b in enumerate([] if sections is not None else bts[1:], 1):
        if not trs or n_tr >= max(1, int(dur / 60 * 3)):
            break
        shift = bts[j - 1]["mode"] != b["mode"] and b["func"] != "ket" and all(b["s"] - a >= 15 for a in last)   # nói với bạn <-> cho bạn xem
        if not (b["func"] == "chuyen_y" or moods.get(b["s"]) == "chuyen_y_lon" or shift):
            continue
        cut = next((k[0] for i, k in enumerate(keeps) if i and b["s"] - 0.5 <= k[0] <= b["s"] + 0.8 and k[0] - keeps[i - 1][1] > 0.12), None)
        if cut is None or any(abs(cut - a) < 8 for a in last):
            continue
        code = trs[n_tr % len(trs)]
        plan["transitions"].append({"id": new_id("tr"), "at": round(cut, 3), "effect": code, "locked": False, "beat": b["func"],
                                    "sfx": C.DEFAULT_SFX.get(code) if sfx_on and P.get("sfx_on_transition", True) else None})
        last.append(cut)
        n_tr += 1
    # --- hiệu ứng hình theo ý
    effs = set(fx["effects"])
    used = [it["at"] for it in plan["video_effects"]]
    n_fx, count = 0, {}
    cap = 1 + int(dur / 90)                 # mỗi hiệu ứng ≤ 1 lần / 1,5 phút — đổi kiểu cho khỏi nhàm
    for b in bts:
        if n_fx >= max(2, int(dur / 60 * 3)):
            break
        mood, f, ln = moods.get(b["s"]), b["func"], b["e"] - b["s"]
        # các hiệu ứng hợp với ý này, theo thứ tự ưu tiên
        want: list[tuple[str, float]] = []
        if f == "ket":
            want += [("confetti", 2.5), ("sparkle", 2.5)]
        if mood == "gioi_thieu" or f == "gioi_thieu":
            want += [("light_sweep", 0.9), ("glow_pop", 1.2)]
        if mood == "ke_chuyen_cu" or PAST.search(b["text"].lower()):
            want += [("bw_to_color", min(4.0, max(2.0, ln)))]
        if mood == "dau" or f == "noi_dau":
            want += [("vignette_focus", min(3.0, max(1.5, ln))), ("handheld", min(4.0, max(2.0, ln)))]
        if mood == "cao_trao" or f == "chot":
            want += [("glow_pop", 1.2), ("pulse", 1.5), ("vignette_focus", min(2.5, max(1.5, ln)))]
        if mood in ("vui", "bat_ngo"):
            want += [("sparkle", 2.5), ("pulse", 1.5)]
        if f == "con_so":
            want += [("pulse", 1.5), ("light_sweep", 0.9)]
        if f == "ke" and ln >= 3:
            want += [("handheld", min(5.0, ln))]
        at = b["s"]
        pick = next(((c, d) for c, d in want if c in effs and count.get(c, 0) < cap
                     and (c == "light_sweep" or not any(a <= at <= z for a, z in screens))), None)   # quay màn hình: không phủ lên
        if not pick or any(abs(at - a) < 6 for a in used):
            continue
        code, d = pick
        plan["video_effects"].append({"id": new_id("fx"), "at": round(at, 3), "dur": round(d, 2), "effect": code, "locked": False,
                                      "beat": mood or f, "sfx": C.DEFAULT_SFX.get(code) if sfx_on else None})
        used.append(at)
        n_fx += 1
        count[code] = count.get(code, 0) + 1


def _find_phrase(seg: list[dict], phrase: str) -> int | None:
    """Vị trí chữ đầu của cụm (chép nguyên văn từ lời thoại) trong 1 ý; cho lệch nhẹ (AI sửa dấu / thiếu 1 chữ)."""
    from . import illus
    toks = [illus._norm(x) for x in str(phrase).split() if illus._norm(x)]
    ws = [illus._norm(w["w"]) for w in seg]
    if not toks:
        return None
    best, best_k = 0.0, None
    for k in range(len(ws)):
        hit = sum(1 for j, t in enumerate(toks) if k + j < len(ws) and ws[k + j] == t)
        sc = hit / len(toks) + (0.01 if ws[k] == toks[0] else 0)
        if sc > best:
            best, best_k = sc, k
    return best_k if best >= 0.6 else None


GENERIC_Q = {"business", "success", "technology", "idea", "people", "work", "office", "computer", "software", "app interface",
             "business people", "business concept", "self-made", "all functions", "enter date"}


def _from_idea(text: str, seg: list[dict], ratio: float = 0.7) -> bool:
    """≥ ratio chữ của text có trong ý (đúng lời người nói, không phải bản dịch)."""
    from . import illus
    toks = [illus._norm(x) for x in text.split() if illus._norm(x)]
    have = {illus._norm(w["w"]) for w in seg}
    return bool(toks) and sum(t in have for t in toks) / len(toks) >= ratio


SCENE_TYPES = {"list", "check", "progress", "strike", "compare", "number", "chart", "chat", "terminal", "focus",
               "ring", "flow", "quote", "highlight", "grid", "vs", "cta",
               "hud_agent", "realtor_flow", "zalo_proof", "poster_workshop", "dossier", "highlighter", "redacted", "tape", "sticky", "breaking", "magnifier"}
BG_KINDS = {"list", "check", "flow", "quote", "highlight", "grid", "vs", "cta", "strike", "compare", "terminal", "chat", "progress", "hud_agent", "realtor_flow", "zalo_proof", "poster_workshop", "dossier", "highlighter", "redacted", "tape", "sticky", "breaking", "magnifier"}


def _scene_item(r: dict, sg: list[dict], ctx: list[dict], k: int, accent: str, sfx: bool, strict: bool = False) -> dict | None:
    """1 cảnh bộ não viết -> phần tử emphasis_text (effect scene_<type>, nội dung ở data). Chữ phải là lời người nói
    (ý đó + ý liền trước/sau, ≥ 60%); con số phải có trong lời; chat minh họa được viết tự do nhưng ngắn."""
    import re as _re
    tp = r.get("type")
    if tp not in SCENE_TYPES:
        return None
    clip = lambda x, n: " ".join(str(x or "").split()[:n])
    items = [clip(x, 5) for x in (r.get("items") or []) if str(x or "").strip()][:4]
    if len({x.lower() for x in items}) < len(items):     # AI nhỏ hay chép 1 mục nhiều lần
        return None
    # mục trên thẻ phải ĐỌC ĐƯỢC: bỏ chữ đệm 2 đầu; mục 1 chữ phải là tên riêng / con số ("Zalo", "100k"), không phải "để", "tin";
    # không mục nào nằm lọt trong mục khác ("thay vì" / "thay vì bỏ")
    items = [_tidy(x) for x in items]
    low = [x.lower() for x in items]
    if any(not x for x in items) or any(len(x.split()) == 1 and not (x[:1].isupper() or any(c.isdigit() for c in x)) for x in items) \
            or any(a != b and a in b for a in low for b in low):
        return None
    if strict:   # AI nhỏ: mỗi mục phải là CỤM CHỮ LIỀN NHAU có thật trong lời nói (không ghép bừa "dự thêm quản trị")
        from . import illus
        said = " " + " ".join(illus._norm(w["w"]) for w in ctx) + " "
        if any(" " + " ".join(illus._norm(t) for t in x.split()) + " " not in said for x in items):
            return None
    d = {"title": clip(r.get("title"), 7), "items": items, "result": clip(r.get("result"), 4)}
    if len(d["result"].split()) < 2 or d["result"].lower() == d["title"].lower():   # kết luận 1 chữ / trùng tiêu đề -> bỏ
        d["result"] = ""
    blob = " ".join(str(v) for v in r.values() if isinstance(v, (str, list)))
    if _re.search(r"[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]", blob):   # AI nhỏ lẫn chữ Trung/Nhật/Hàn
        return None
    words = " ".join(w["w"] for w in ctx)
    digits = set(_re.findall(r"\d+", words))
    num_ok = lambda x: all(n in digits for n in _re.findall(r"\d+", str(x)))
    if tp == "compare":
        d.update(before_label=clip(r.get("before_label") or "trước", 3), old=clip(r.get("old"), 5),
                 after_label=clip(r.get("after_label") or "giờ", 3), new=clip(r.get("new"), 4))
        if not (d["old"] and d["new"] and num_ok(d["old"] + " " + d["new"])):
            return None
        check = d["old"] + " " + d["new"]
        text = f'{d["before_label"]}|{d["old"]}|{d["after_label"]}|{d["new"]}'
    elif tp == "number":
        d.update(number=clip(r.get("number"), 3), caption=clip(r.get("caption"), 5))
        if not d["number"] or not _re.search(r"\d", d["number"]) or not num_ok(d["number"]):
            return None
        check = d["caption"] or d["number"]
        text = f'|{d["number"]}|{d["caption"]}'
    elif tp in ("chart", "focus", "ring"):
        d.update(caption=clip(r.get("caption"), 6), number=clip(r.get("number"), 3), down=bool(r.get("down")))
        if not d["caption"] or (d["number"] and not num_ok(d["number"])) or (tp == "ring" and not _re.search(r"\d", d["number"])):
            return None
        check = d["caption"]
        text = f'{d["title"]}|{d["number"]}|{d["caption"]}' if tp == "ring" else f'{d["title"]}|{d["caption"]}'
    elif tp in ("quote", "highlight", "cta"):
        d.update(caption=clip(r.get("caption"), 12 if tp == "quote" else 8), sub=clip(r.get("sub"), 8))
        if len(d["caption"].split()) < (4 if tp == "quote" else 2):
            return None
        check = d["caption"] if tp != "cta" else (d["sub"] or d["caption"])
        text = f'|{d["caption"]}' + (f'|{d["sub"]}' if d["sub"] else "")
    elif tp == "vs":
        if len(items) != 2:
            return None
        check = " ".join(items)
        text = f'|{items[0]}|{items[1]}'
    elif tp == "chat":
        lines = [clip(x, 8) for x in (r.get("lines") or []) if str(x or "").strip()][:4]
        d.update(lines=lines, verdict=clip(r.get("verdict"), 4), good=bool(r.get("good")))
        if len(lines) < 2 or not d["verdict"]:
            return None
        check = d["verdict"]
        text = f'{d["title"]}|' + "|".join(lines)
    elif tp in ("hud_agent", "realtor_flow", "zalo_proof", "poster_workshop"):
        d.update(
            title=clip(r.get("title") or "BẤT ĐỘNG SẢN & AI", 7),
            caption=clip(r.get("caption") or "", 8),
            status=r.get("status") or "normal"
        )
        check = d["title"] or d["caption"] or "bất động sản"
        text = f'{d["title"]}|{d["caption"]}'
    else:
        if len(items) < (1 if tp == "strike" else 2):
            return None
        check = " ".join(items + ([d["title"]] if d["title"] else []))
        text = d["title"] + "|" + "|".join(items) + (f'|{d["result"]}' if d["result"] else "")
    if not _from_idea(check, ctx, 0.5 if tp == "cta" else 0.6):   # chữ trên cảnh phải là lời người nói (rút gọn), không bịa
        return None
    bg = str(r.get("bg") or "").strip()
    if bg and bg.isascii() and 2 <= len(bg.split()) <= 6 and "," not in bg:
        d["bg"] = bg                              # truy vấn video nền tối (Editorial)
    if d.get("title") and not _from_idea(d["title"], ctx, 0.5):   # tiêu đề bịa / dịch -> bỏ tiêu đề, giữ cảnh
        d["title"] = ""
        text = "|".join([""] + text.split("|")[1:])
    st = sg[k]["s"]
    n = max(len(items), len(d.get("lines", [])), 1)
    en = st + min(5.0, max(3.0, 1.4 + 0.65 * n))
    return {"id": new_id("scene"), "start": round(st, 3), "end": round(en, 3), "text": text, "effect": f"scene_{tp}",
            "data": d, "sfx": "pop" if sfx else None, "color": accent, "size": 1.0, "x": 0.5, "y": 0.5, "locked": False, "brain": True}


EDGE_WEAK = {"là", "thì", "mà", "nha", "nhé", "này", "đây", "đó", "ạ", "à", "và", "của", "cho", "với", "cái", "những", "các", "một",
             "cũng", "em", "anh", "chị", "mình", "phải", "bên", "giúp", "rất",
             "để", "từ", "rồi", "luôn", "nó", "thế", "vậy", "được", "có", "ra", "vào", "lên", "theo"}


def _tidy(text: str) -> str:
    """Bỏ chữ đệm ở đầu / cuối cụm hiện trên màn hình ("DOANH THU LÀ" -> "DOANH THU", "TỰ LÀM NHA" -> "TỰ LÀM")."""
    from . import illus
    ws = [re.sub(r"[^\w%]", "", w) for w in str(text).split()]
    ws = [w for w in ws if w]
    while ws and illus._norm(ws[-1]) in EDGE_WEAK:
        ws.pop()
    while ws and illus._norm(ws[0]) in EDGE_WEAK - {"có", "để"}:
        ws.pop(0)
    return " ".join(ws)


SCENE_FOR = {"liet_ke": ["list", "check", "grid", "realtor_flow"], "con_so": ["ring", "number"], "gioi_thieu": ["terminal", "check", "hud_agent"], "noi_dau": ["strike", "hud_agent"],
             "sua_hieu_lam": ["strike", "highlight"], "chot": ["quote", "highlight", "focus", "poster_workshop"], "vi_du": ["list", "flow", "terminal", "zalo_proof"],
             "ke": ["check", "list"], "co_che": ["flow", "list", "check", "realtor_flow"], "chuyen_y": ["highlight", "focus"]}


def _spoken_at(sg: list[dict], r: dict) -> int:
    """Vị trí chữ trong ý nơi NỘI DUNG cảnh bắt đầu được nói (mục đầu / chú thích / con số) — cảnh hiện đúng lúc đó,
    không phải đầu ý (trước đây "TikTok / Facebook / Zalo" hiện sớm vài giây, lúc người nói còn ở câu khác)."""
    for x in [*(r.get("items") or [])[:1], r.get("caption"), r.get("number"), r.get("title")]:
        if x:
            k = _find_phrase(sg, str(x))
            if k is not None:
                return k
    return 0


def _local_scenes(segs: list[list[dict]], dur: float, accent: str, sfx: bool, busy: list) -> list[dict]:
    """Không có AI mạng (Gemini hết lượt / mất mạng): CODE chọn chỗ + kiểu cảnh theo chức năng từng ý (beats.py),
    AI nhỏ trên máy viết chữ cho TỪNG cảnh; viết sai -> cảnh con số / câu chốt dựng thẳng từ lời nói. Luôn có cảnh."""
    from . import beats as BT, illus
    try:
        from gateway.brain import ollama
    except Exception:
        ollama = None
    want = max(5, round(dur / 7.0))
    out, last, used = [], -99.0, {}
    order = sorted(range(len(segs)), key=lambda j: (0 if BT.classify(illus._txt(segs[j]), j / max(1, len(segs) - 1), j == 0) in
                                                      ("liet_ke", "con_so") else 1, j))
    for j in order:
        if len(out) >= want:
            break
        sg = segs[j]
        func = BT.classify(illus._txt(sg), j / max(1, len(segs) - 1), j == 0)
        # Thắng 29/10 "chèn quá linh tinh": không có AI mạng thì CHỈ dựng cảnh ở ý chắc ăn (liệt kê, con số, câu chốt);
        # kiểu "gạch cái cũ" chỉ khi câu thật sự phủ định cái cũ
        kinds = [k for k in SCENE_FOR.get(func, []) if func in ("liet_ke", "con_so", "chot", "sua_hieu_lam")
                 and (k != "strike" or re.search(r"không cần|không phải|thay vì|bỏ (hết|đi)|không còn", illus._txt(sg).lower()))]
        st0 = sg[0]["s"]
        if not kinds or st0 < 3.0 or any(abs(st0 - a) < 4.0 for a in [x["start"] for x in out]) or \
                any(not (st0 + 4 <= a or st0 >= b) for a, b in busy):
            continue
        ctx = [w for x in segs[max(0, j - 1):j + 2] for w in x]
        text = illus._txt(sg)
        it = None
        for kind in sorted(kinds, key=lambda k: used.get(k, 0)):     # đổi kiểu cho khỏi lặp
            r = ollama.scene_one(text, kind) if ollama else None
            if r:
                r["type"] = kind
                it = _scene_item(r, sg, ctx, _spoken_at(sg, r), accent, sfx, strict=True)
            if it:
                break
        if not it:
            it = _rule_scene(func, sg, ctx, accent, sfx)
        if it:
            # cảnh hiện ở đầu ý (chữ đầu) — mốc từng chữ đã có trong sg
            out.append(it)
            used[it["effect"][6:]] = used.get(it["effect"][6:], 0) + 1
    return sorted(out, key=lambda x: x["start"])


def _rule_scene(func: str, sg: list[dict], ctx: list[dict], accent: str, sfx: bool) -> dict | None:
    """Cảnh dựng thẳng từ lời nói, không cần AI: con số -> scene_number; câu chốt -> người trong khung + chú thích."""
    from . import illus
    text = illus._txt(sg)
    if func == "con_so":
        m = re.search(r"(\d[\d.,]*)\s*(%|phần trăm|triệu|tỷ|tỉ|nghìn|ngàn|lần|người|khách|phút|giờ|ngày|tháng|năm|video|bài)", text)
        if not m:
            return None
        cap = _tidy(" ".join(text[m.end():].split()[:4]))
        r = {"type": "number", "number": f"{m.group(1)} {m.group(2)}", "caption": cap or _tidy(" ".join(text[:m.start()].split()[-4:]))}
        return _scene_item(r, sg, ctx, _spoken_at(sg, r), accent, sfx)
    if func == "chot":
        m = re.search(r"(quan trọng nhất|bí quyết|tóm lại|kết quả|chìa khóa|điều cốt lõi)[^,.!?]*", text, re.I)
        cap = _tidy(" ".join((m.group(0) if m else text).split()[:6]))
        return _scene_item({"type": "focus", "caption": cap}, sg, ctx, _spoken_at(sg, {"caption": cap}), accent, sfx) if len(cap.split()) >= 3 else None
    return None


def _brain_visuals(segs: list[list[dict]], no_img: list[tuple[float, float]], dur: float, plan: dict,
                   scenes: bool = False, accent: str = "#FFC400", sfx: bool = True, screens: list | None = None,
                   ai_note: str = "") -> dict | None:
    """Gửi TOÀN BỘ lời thoại (từng ý + mốc giây + ý cấm ảnh) cho bộ não -> chỗ ảnh + câu nổi bật, dò mốc từng chữ.
    Trả {"images":[{start, seg_end, query, tag, kind, text}], "highlights":[{start, text, seg_end}]} hoặc None."""
    if not segs:
        return None
    from . import illus
    ideas = []
    for i, sg in enumerate(segs):
        mid = (sg[0]["s"] + sg[-1]["e"]) / 2
        ideas.append({"i": i, "t": sg[0]["s"], "text": illus._txt(sg), "no_img": any(a <= mid <= b for a, b in no_img)})
    n_img = max(2, round(dur / 9))
    n_hl = max(2, int(dur / 60 * 2))
    try:
        from gateway.brain import ollama
        out = ollama.plan_visuals(ideas, (plan.get("title") or "") + " — " + " ".join(x["text"] for x in ideas[:3])[:300], n_img, n_hl,
                                  max(2, round(dur / 14)) if scenes else 0, ai_note=ai_note)
    except Exception:
        out = None
    if not out:
        return None
    imgs, hls = [], []
    def locate(r: dict):
        """Ý + vị trí chữ của cụm; AI nhỏ hay đánh lệch số ý 1 -> tìm cả ý liền trước / liền sau."""
        try:
            i = int(r.get("i", -1))
        except (ValueError, TypeError):
            return None, None
        for j in (i, i - 1, i + 1):
            if 0 <= j < len(segs):
                k = _find_phrase(segs[j], r.get("phrase", ""))
                if k is not None:
                    return segs[j], k
        return None, None

    for r in out["images"]:
        sg, k = locate(r)
        q = str(r.get("query") or "").strip()
        if sg is None:
            continue
        tag = " ".join(re.sub(r"[^\w\s]", "", str(r.get("tag") or "")).split()[:3])
        if not _from_idea(tag, sg):         # nhãn phải là chữ CỦA NGƯỜI NÓI (AI nhỏ hay dịch sang tiếng Anh: "CRM", "idea")
            tag = " ".join(re.sub(r"[^\w]", "", w["w"]) for w in sg[k:k + 3])
        tag = _tidy(tag) or tag
        generic = q.lower() in GENERIC_Q or len(q.split()) < 2
        imgs.append({"start": sg[k]["s"], "seg_end": sg[-1]["e"], "tag": tag.upper()[:28], "text": illus._txt(sg),
                     "query": q if q.isascii() and not generic and len(q.split()) <= 8 else "",
                     "kind": r.get("kind", "photo") if str(out.get("model", "")).startswith("cloud:") else "photo"})   # qwen ghi "card" cho mọi chỗ
    for r in out["highlights"]:
        sg, k = locate(r)
        if sg is None:
            continue
        txt = " ".join(str(r.get("text") or "").split()[:6])
        if not _from_idea(txt, sg):         # chữ hiện to phải là lời người nói, không phải bản dịch / AI tự bịa
            txt = str(r.get("phrase") or "") if _from_idea(str(r.get("phrase") or ""), sg) else ""
        txt = _tidy(txt).upper()
        if len(txt.split()) < 2:
            continue
        hls.append({"start": sg[k]["s"], "text": txt, "seg_end": sg[-1]["e"]})
    scs, last_sc = [], -99.0
    # AI nhỏ (qwen) đọc cả bài viết cảnh sai (dịch, chép 1 cảnh nhiều lần) -> bỏ, để _local_scenes hỏi TỪNG cảnh
    for r in sorted(out.get("scenes", []) if str(out.get("model", "")).startswith("cloud:") else [], key=lambda r: r.get("i", 0) if isinstance(r.get("i"), int) else 0):
        sg, k = locate(r)
        if sg is None:
            continue
        j = segs.index(sg)
        ctx = [w for x in segs[max(0, j - 1):j + 2] for w in x]
        it = _scene_item(r, sg, ctx, k, accent, sfx)
        if not it or it["start"] < 3.0 or it["start"] - last_sc < 10 or it["end"] > dur:
            continue
        if any(not (it["end"] <= a or it["start"] >= b) for a, b in (screens or [])):   # đang quay màn hình: cảnh không đè lên
            continue
        scs.append(it)
        last_sc = it["start"]
    if not imgs and not hls and not scs:
        return None
    plan["visual_brain"] = (f"AI ({ollama.label(out.get('model'))}) đọc toàn bộ lời thoại: {len(imgs)} chỗ ảnh, {len(hls)} câu nổi bật"
                            + (f", {len(scs)} cảnh đồ hoạ" if scenes else ""))
    moods = {}
    for r in out.get("moods", []):
        try:
            i = int(r.get("i", -1))
        except (ValueError, TypeError):
            continue
        if 0 <= i < len(segs) and r.get("mood") in MOODS:
            moods[round(segs[i][0]["s"], 3)] = r["mood"]        # khóa = mốc đầu ý (khớp beats[*]["s"])
    return {"images": sorted(imgs, key=lambda x: x["start"]), "highlights": sorted(hls, key=lambda x: x["start"]), "moods": moods,
            "scenes": scs, "cloud": str(out.get("model", "")).startswith("cloud:"),
            "sections": sorted({round(segs[i][0]["s"], 3) for i in out.get("sections", []) if 0 < i < len(segs)}),
            "outro": out.get("outro") or {}}


def _brain_images(cands: list[dict], busy: list[tuple[float, float]], layout: str, accent: str) -> list[dict]:
    """Chỗ ảnh bộ não chọn -> thẻ chờ ảnh; code kiểm luật: không đè chỗ bận (câu nói với bạn, màn hình, chữ nổi bật),
    không trong 1 giây đầu, cách ảnh trước ≥ 4 s, hiện 2–3,5 s."""
    from . import illus
    out, last, seen = [], -99.0, set()
    for c in cands:
        st = c["start"]
        en = min(st + 3.5, max(c["seg_end"] + 0.3, st + 2.2))
        if st < 1.0 or st - last < 4.0 or any(not (en <= a or st >= b) for a, b in busy):
            continue
        q = c["query"]
        if q and q.lower() in seen:
            q = ""
        seen.add(q.lower())
        tp = illus.topic_of(c["text"])
        out.append({"start": round(st, 3), "end": round(en, 3), "source": "card", "layout": layout, "anim": "pop",
                    "card": {"icon": tp[1] if tp else "📌", "text": c["tag"], "color": accent},
                    "query_or_prompt": q or (tp[2] if tp else ""), "tag": c["tag"], "brain": True,
                    "no_stock": c["kind"] == "card" or not q, "x": 0.5, "y": 0.3, "w": 0.6, "label": False})
        last = st
    return out


def build_auto_plan(*, info: dict, words: list[dict], vad, faces_by_keep, template: str, preset: str | None,
                    source_url: str, proxy_url: str, voice_url: str, outputs: list[dict],
                    condense: dict | None = None, auto_images: bool = True, media: dict | None = None,
                    voice_only: bool = False, ai_note: str = "", step=None) -> dict:
    """media = {"proxy": bản xem nhẹ, "wav": âm thanh 16 kHz} để soi CẢNH + ÂM THANH khi tìm lần quay lại (takes.py)."""
    C.sync_user_styles()
    tpl = C.TEMPLATES.get(template) or C.TEMPLATES["dao_tao_nang_dong"]
    preset = preset if preset in C.PRESETS else tpl["preset"]
    P = C.PRESETS[preset]
    dur = info["duration"]
    text_y = _text_y(faces_by_keep, info, P)   # chữ nhấn / câu nổi bật KHÔNG che mặt (Thắng 30/10; trừ khung mở đầu)

    _punctuate(words)          # Ý 1: AI thêm dấu câu (cờ eos) -> cắt / bỏ bớt theo CÂU trọn vẹn
    tw = []
    for i, w in enumerate(words):
        tw.append({"id": i, "w": w["w"], "s": w["s"], "e": w["e"], "p": w.get("p", 1), "del": is_filler(w["w"]),
                   **({"eos": True} if w.get("eos") else {})})
    from .styles import PACE
    cuts = auto_cuts(words, dur, vad, PACE.get(P.get("pace", "vua"))) if words else []

    plan = {
        "version": PLAN_VERSION, "template": template, "preset": preset,
        "source": {"url": source_url, "proxy_url": proxy_url, "voice_url": voice_url,
                   "width": info["width"], "height": info["height"], "fps": info["fps"], "duration": dur},
        "outputs": outputs,
        "framing": {"centers": faces_by_keep, "manual": []},
        "cut_zoom": {"enabled": P["cut_zoom"] > 1.0, "level": P["cut_zoom"]},
        "lut": P["lut"],
        "words": tw, "cuts": cuts,
        "subtitles": {"enabled": P.get("sub_enabled", True), "style": P["sub_style"], "color": P["sub_color"], "accent": P["sub_accent"],
                      "size": P.get("sub_size", 1.0), "y": P.get("sub_y", 0.72), "box": P["sub_box"], "locked": False},
        "hook": None, "emphasis_text": [], "video_effects": [], "images": [], "transitions": [], "sfx": [],
        "music": {"enabled": P["music"], "track": None, "volume": P["music_volume"], "ducking": True, "locked": False},
        "title": "", "caption": "", "hashtags": [],
        "ai_note": ai_note,
        "label_illustration": tpl["label_illustration"], "image_style": tpl["image_style"],
        "brain": "luat_co_dinh",
    }
    # =========================================================================
    # BƯỚC 1: ĐỌC TRƯỚC NỘI DUNG TỔNG THỂ VIDEO 1 LẦN RỒI CẮT LẶP LẦN ĐẦU
    # =========================================================================
    if step:
        step("nao", "Bước 1/3: Đọc tổng thể toàn bộ nội dung video & cắt lặp lần 1…", 0.15)
    from . import illus  # noqa: F811
    raw_sents = _sentences(tw)
    full_story = "\n".join(f"{idx + 1}. [{s[0]['s']:.1f}s] " + " ".join(w["w"] for w in s) for idx, s in enumerate(raw_sents))
    maybe: list[dict] = []
    restarts = illus.remove_restarts(tw, maybe)
    # Quét TOÀN BỘ video tìm lần QUAY LẠI ở xa (chữ trùng + cùng cảnh + cùng âm thanh) — cũng qua AI duyệt bên dưới
    if media:
        from . import takes as TK
        try:
            restarts += TK.find_retakes(tw, media.get("proxy"), media.get("wav"), faces_by_keep or [], vad)
        except Exception:
            pass
    restarts, plan["restart_brain"] = _ai_review_restarts(restarts, maybe, " ".join(w["w"] for w in tw[:40]), full_story=full_story)
    for r in restarts:
        plan["cuts"] = merge(plan["cuts"] + [[max(0.0, r["s"] - 0.02), min(dur, r["e"] + 0.02)]])
    plan["restart_report"] = [r["text"] for r in restarts]
    plan["retake_report"] = [{"text": r["text"], "why": r["why"], "giu": r.get("again")} for r in restarts if r.get("why")]
    sents = _sentences(tw)
    # Dọn lời (LUÔN làm, kể cả khi giữ nguyên độ dài): "à" đệm giữa câu, câu đệm, câu nói lại cả câu
    for i, w in enumerate(tw):
        if not w["del"] and _plain(w).lower() in ("à", "ờ", "ừm", "ừ", "ơ", "ờm") and "?" not in w["w"] and i + 1 < len(tw):
            w["del"] = True
    plan["condense_report"] = []
    for d in illus.condense(sents, dur, None):          # chỉ nói lại + câu đệm (không bỏ nội dung)
        for w in sents[d["i"]]:
            w["del"] = True
        a, b = sents[d["i"]][0]["s"], sents[d["i"]][-1]["e"]
        plan["cuts"] = merge(plan["cuts"] + [[max(0.0, a - 0.03), min(dur, b + 0.03)]])
        plan["condense_report"].append({"why": d["why"], "text": d["text"]})
    # Rút gọn nội dung chính (người dùng chọn trước khi dựng): đọc CẢ bài theo từng Ý rồi mới quyết định cắt
    plan["condense_brain"] = None
    if condense and condense.get("mode") == "condense":
        tgt = condense.get("target") or 0
        if tgt == "auto" or tgt == 0:
            clean = cut_duration(plan)
            tgt = max(60.0, clean * 0.7) if clean > 75 else None
        segs = illus.segments(tw)
        if tgt and segs:
            ids = None
            try:
                from gateway.brain import ollama
                ids = ollama.condense_ideas([illus._txt(x) for x in segs], [x[-1]["e"] - x[0]["s"] for x in segs], float(tgt), ai_note=ai_note)
                if ids is not None:
                    plan["condense_brain"] = f"AI ({ollama.label()}) đọc toàn bộ nội dung"
            except Exception:
                ids = None
            if ids is None:
                ids = illus.condense_ideas(segs, float(tgt), tw)
                plan["condense_brain"] = "luật trên máy theo chủ đề chính của cả bài (chưa có AI đọc hiểu)"
            ids = illus.fix_drop(segs, illus.fit_target(segs, ids, float(tgt), tw))
            if ai_note and re.search(r"giữ\s*(đoạn\s*|phần\s*|câu\s*)?(mở đầu|giới thiệu|đầu)", ai_note.lower()):
                ids = [x for x in ids if x > 0]
            for i in ids:
                for w in segs[i]:
                    w["del"] = True
                a, b = segs[i][0]["s"], segs[i][-1]["e"]
                plan["cuts"] = merge(plan["cuts"] + [[max(0.0, a - 0.03), min(dur, b + 0.03)]])
                plan["condense_report"].append({"why": "thừa trong câu chuyện", "text": illus._txt(segs[i])})
    _sync_del_to_cuts(plan, tw, dur)

    # =========================================================================
    # BƯỚC 2: ĐỌC LẠI NỘI DUNG ĐÃ CẮT NHIỀU VÒNG ĐẾN KHI VIDEO THẬT MƯỢT
    # =========================================================================
    plan["final_read"] = _polish_until_smooth(plan, tw, dur, step=step, ai_note=ai_note)
    if media and media.get("wav"):
        plan["snapped"] = _snap_to_quiet(plan, tw, media["wav"])   # Ý 2: mép cắt về chỗ lặng thật của âm thanh

    # =========================================================================
    # BƯỚC 3: VIDEO ĐÃ MƯỢT -> BẮT ĐẦU DỰNG PHỤ ĐỀ, HOOK, CHỮ NHẤN & HIỆU ỨNG
    # =========================================================================
    if step:
        step("nao", f"Bước 3/3: Nội dung đã mượt ({cut_duration(plan):.0f}s) — bắt đầu tạo phụ đề, hook & hiệu ứng…", 0.45)
    sents = _sentences(tw)
    keeps = keeps_of(plan)
    if not keeps:
        return finalize(plan)

    # Hook: câu đầu tiên (hoặc câu có số trong 6 giây đầu), tối đa 9 chữ, hiện tối đa 3 giây
    if sents:
        # Hook = câu mạnh nhất ở nửa đầu video (có con số / xung đột), hiện ngay 0–3 giây đầu; không có thì lấy câu đầu
        first, best = sents[0], -1
        for i, s in enumerate(sents):
            if s[0]["s"] > dur * 0.5:
                break
            txt = " ".join(w["w"] for w in s).lower()
            sc = (3 if re.search(r"\d", txt) else 0) + (2 if re.search(r"sai lầm|bí quyết|đừng|tại sao|vì sao|bao nhiêu|\?", txt) else 0)
            if sc > best and sc > 0:
                first, best = s, sc
        hw = first[:9]
        plan["hook"] = {"id": new_id("hook"), "text": text_of(hw), "start": keeps[0][0],
                        "end": keeps[0][0] + 3.0, "effect": P["text_effect"],   # khung mở đầu: nền mờ 3 s
                        "sfx": "whoosh" if P["sfx"] else None, "locked": False}
        plan["title"] = text_of(first).capitalize()

    # Chữ nhấn + zoom nhấn theo luật tiết chế
    seen_text: set[str] = set()
    n_em, max_em = 0, max(2, int(dur / 60 * 3))   # tối đa ~3 chữ nhấn / phút
    for c in sorted(_emphasis_candidates(tw), key=lambda c: -c["score"]):
        if P.get("no_money") and c["kind"] == "money":
            continue  # luật Hinton Reels: không hiển thị tiền trên màn hình
        if n_em >= max_em:
            break
        n_em += 1
        s, e = c["words"][0]["s"], c["words"][-1]["e"]
        if text_of(c["words"]) in seen_text:
            continue  # không lặp cùng một chữ nhấn
        seen_text.add(text_of(c["words"]))
        sfx = C.DEFAULT_SFX.get(c["kind"], "ting") if P["sfx"] else None
        plan["emphasis_text"].append({"id": new_id("em"), "start": round(s, 3), "end": round(max(e + 0.6, s + 1.2), 3),
                                      "text": text_of(c["words"]), "effect": P["text_effect"], "sfx": sfx,
                                      "color": P["sub_accent"] if P["sub_accent"] != "#FFFFFF" else "#C55A11",
                                      "size": 1.0, "x": 0.5, "y": text_y, "locked": False})
        if P["cut_zoom"] > 1.0 and c["kind"] in ("money", "warning"):
            plan["video_effects"].append({"id": new_id("fx"), "at": round(s, 3), "dur": 0.6,
                                          "effect": "zoom_punch" if c["kind"] == "money" else "bw_flash",
                                          "sfx": None, "locked": False})

    # (chuyển cảnh: chỉ ở đầu các phần nội dung — xem _auto_fx; trước đây đặt ở mọi khoảng lặng > 1,2 s)

    # Hinton Reels: thanh tiến trình, cảnh đồ hoạ (danh sách / trước-giờ), nút kêu gọi cuối video
    plan["progress_bar"] = bool(P.get("progress_bar"))
    if P.get("scenes"):
        plan["emphasis_text"] = _auto_scenes(sents, dur, P) + plan["emphasis_text"]
    segs = illus.segments(tw)
    # Nhịp dựng theo CHỨC NĂNG câu (engine/beats.py): câu "nói với bạn" -> thấy mặt, không ảnh đè, đẩy máy chậm vào;
    # câu "cho bạn xem" -> nhường khung cho ảnh / thẻ / cảnh đồ hoạ
    from . import beats as BT
    bts = BT.beats(segs)   # theo Ý trọn vẹn (câu cắt vụn 14 chữ mất nghĩa)
    plan["beats"] = [{k: b[k] for k in ("s", "e", "func", "mode")} for b in bts]
    speak = BT.speaker_spans(bts)
    if P["cut_zoom"] > 1.0 and not voice_only:
        n_push, last_push = 0, -99.0
        for b in bts:
            if b["func"] in ("chot", "sua_hieu_lam") and b["e"] - b["s"] >= 1.5 and b["s"] - last_push > 12                     and n_push < max(1, int(dur / 60 * 2)):
                plan["video_effects"].append({"id": new_id("fx"), "at": round(b["s"], 3), "dur": round(min(3.0, b["e"] - b["s"]), 2),
                                              "effect": "slow_zoom", "sfx": None, "locked": False, "beat": b["func"]})
                n_push, last_push = n_push + 1, b["s"]
    accent = P.get("sub_accent", "#FFC400")
    if accent == "#FFFFFF":
        accent = "#C55A11"
    if P.get("scenes"):
        # mỗi video 1 bộ giao diện cảnh (như 3 reels mẫu), xoay vòng theo nội dung để các video không giống hệt nhau;
        # đổi trong trình sửa: Thư viện -> Phong cách -> Giao diện cảnh
        keys = C.AUTO_THEMES
        th = P.get("scene_theme") or keys[sum(ord(ch) for ch in " ".join(w["w"] for w in tw[:40])) % len(keys)]
        plan["scene_theme"] = th
        if th not in ("glass", "editorial"):  # kính mờ: phụ đề giữ vàng, cảnh xanh lá (đúng video mẫu); editorial: màu ở preset
            accent = C.SCENE_THEMES.get(th, ("", "#FFC400"))[1]
            plan["subtitles"]["accent"] = accent
    # Đoạn quay màn hình / không có mặt người: chính hình đó là nội dung cần xem -> KHÔNG chèn ảnh đè lên
    screens = illus.screen_spans(faces_by_keep or [], dur) if faces_by_keep else []
    plan["screen_spans"] = [list(s) for s in screens]
    # ĐỌC HẾT LỜI THOẠI RỒI MỚI CHÈN: bộ não đọc cả bài -> chọn chỗ ảnh (đúng cụm chữ đang nói) + câu nổi bật;
    # không có AI / lỗi -> luật từ điển như cũ
    brain = None if voice_only else _brain_visuals(segs, speak + screens, dur, plan, scenes=bool(P.get("scenes")), accent=accent,
                                                     sfx=bool(P.get("sfx")), screens=screens, ai_note=ai_note)
    have = (brain or {}).get("scenes") or []
    if P.get("scenes") and not voice_only and len(have) < max(5, round(dur / 7.0)):
        # AI mạng không viết được cảnh (hết lượt / mất mạng) hoặc viết quá thưa -> code chọn chỗ trống, AI nhỏ viết từng cảnh
        near = [(x["start"] - 4, x["end"] + 4) for x in have]
        loc = _local_scenes(segs, dur, accent, bool(P.get("sfx")), screens + near)
        loc = loc[:max(0, max(5, round(dur / 7.0)) - len(have))]
        if loc:
            brain = brain or {"images": [], "highlights": [], "moods": {}}
            brain["scenes"] = sorted(have + loc, key=lambda x: x["start"])
            plan["visual_brain"] = (plan.get("visual_brain") or "Luật") + f" · thêm {len(loc)} cảnh (máy chọn chỗ, AI trên máy viết chữ)"
    if brain and brain.get("scenes"):
        if plan.get("scene_theme") != "editorial":      # giao diện khác đã có nút kêu gọi viên thuốc -> không thêm cảnh CTA
            brain["scenes"] = [x for x in brain["scenes"] if x["effect"] != "scene_cta"]
        plan["emphasis_text"] = [e for e in plan["emphasis_text"] if e.get("locked") or not str(e.get("effect", "")).startswith("scene_")]
        plan["emphasis_text"] = brain["scenes"] + plan["emphasis_text"]
        if plan.get("scene_theme") == "editorial":
            # nền cảnh = video stock làm TỐI (như video mẫu) — thẻ chờ ảnh; không tìm được thì pipeline bỏ (không vẽ thẻ)
            for x in brain["scenes"]:
                if x["effect"][6:] in BG_KINDS and x.get("data", {}).get("bg"):
                    plan["images"].append({"id": new_id("img"), "start": x["start"], "end": x["end"], "source": "card", "layout": "broll_full",
                                           "anim": "fade", "query_or_prompt": x["data"]["bg"], "brain": True, "scene_bg": True,
                                           "label": False, "locked": False, "sfx": None, "x": 0.5, "y": 0.5, "w": 1.0,
                                           "card": {"icon": "", "text": ""}})
    taken = [(e["start"], e["end"]) for e in plan["emphasis_text"]] + ([(plan["hook"]["start"], plan["hook"]["end"])] if plan.get("hook") else [])
    n_hl, last_hl = 0, -99.0
    for h in (brain["highlights"] if brain else illus.highlights(segs)):
        st, en = h["start"], _say_end(tw, h["start"], h["text"], h["seg_end"])
        if n_hl >= max(2, int(dur / 60 * 2)) or st - last_hl < 8.0 or any(not (en <= a or st >= b) for a, b in taken):
            continue
        last_hl = st
        plan["emphasis_text"].append({"id": new_id("hl"), "start": round(st, 3), "end": round(en, 3), "text": h["text"],
                                      "effect": "pop_big", "sfx": "ting" if P.get("sfx") else None, "color": accent,
                                      "size": 0.85, "x": 0.5, "y": text_y, "locked": False, "highlight": True})
        taken.append((st, en))
        n_hl += 1
    # Ảnh minh họa (LUÔN chèn, không hỏi): ảnh người dùng gửi được gán sau ở pipeline; ở đây đặt chỗ + thẻ tự vẽ
    busy = list(taken) + screens + speak
    # Ảnh tự chèn = THẺ NHỎ phía trên đầu người nói (không phủ kín khung, không che mặt / màn hình đang chỉ vào);
    # muốn phủ kín thì người dùng tự đổi kiểu trong trình sửa.
    layout = "pip_card"
    vertical = info["height"] > info["width"]
    fx = sorted(f["x"] for f in faces_by_keep)[len(faces_by_keep) // 2] if faces_by_keep else 0.5
    place = {"x": 0.3 if fx >= 0.5 else 0.7, "y": 0.2 if vertical else 0.24, "w": 0.38 if vertical else 0.28}
    skip = {"💰"} if P.get("no_money") else set()
    if voice_only:
        # Chỉ có GIỌNG ĐỌC: hình minh họa PHỦ KÍN liên tục theo từng câu (không có mặt người để che / để chừa)
        plan["voice_only"], plan["screen_spans"] = True, []
        for it in illus.broll_slots(tw, accent):
            it.update({"id": new_id("img"), "sfx": None, "locked": False})
            plan["images"].append(it)
    # Hinton Reels: Khi dùng phong cách đồ hoạ (scenes), hoặc khi auto_images=False -> KHÔNG tự chèn thẻ ảnh góc (pip_card) bừa bãi!
    # Chỉ chèn nếu auto_images=True và không phải chế độ đồ hoạ / explainer.
    graphics = bool(P.get("scenes") or plan.get("template", "").startswith("st_hoat_anh"))
    plan["graphics_only"] = graphics
    should_auto_img = auto_images and not graphics and not voice_only
    picked = ([] if not should_auto_img else _brain_images(brain["images"], busy, layout, accent) if brain
              else illus.pick_illustrations(sents, dur, 9.0 if dur > 60 else 7.0, busy, layout, accent, skip_icons=skip))
    for it in ([] if not should_auto_img else picked):
        it.update({"id": new_id("img"), "sfx": "swoosh" if P.get("sfx") else None, "locked": False, **place})
        plan["images"].append(it)
    # Không để đoạn nào chỉ có người nói quá ~8 giây: chỉ lấp chỗ trống nếu người dùng bật tự chèn ảnh
    keeps_now = keeps_of(plan)

    def to_out(t: float):
        off = 0.0
        for a, b in keeps_now:
            if t < a:
                return off
            if t <= b:
                return off + (t - a)
            off += b - a
        return None
    events = [e["start"] for e in plan["emphasis_text"]] + [i["start"] for i in plan["images"]] + ([plan["hook"]["start"]] if plan.get("hook") else [])
    total_out = cut_duration(plan)
    for it in ([] if not should_auto_img else illus.fill_gaps(events, segs, illus.topic_weights(tw), to_out, lambda o: BT.pace_gap(o, total_out),
                                                     skip, busy=screens + speak)):
        it.update({"id": new_id("img"), "layout": layout, "sfx": None, "locked": False, **place})
        it["card"]["color"] = accent
        plan["images"].append(it)
    plan["cta"] = None
    plan["intro_card"] = True      # Thắng 30/10: mở đầu = hook to trên nền mờ; kết = nền mờ + chữ kêu gọi (mọi phong cách)
    plan["outro"] = _outro(brain, sents, tw)
    plan["emphasis_text"] = [e for e in plan["emphasis_text"] if e.get("effect") != "scene_cta" or e.get("locked")]
    # Chuyển cảnh + hiệu ứng tự viết theo nội dung (chức năng câu + tâm trạng bộ não đọc được)
    _auto_fx(plan, bts, (brain or {}).get("moods", {}), P, preset, screens, dur, (brain or {}).get("sections"))
    # Ảnh nào cũng có chuyển động (Ken Burns), xoay vòng kiểu để không lặp; ảnh đã có motion / keyframes thì giữ
    for k, it in enumerate(sorted(plan["images"], key=lambda x: x["start"])):
        if not it.get("motion") and not it.get("keyframes"):
            it["motion"] = {"type": MOTIONS[k % len(MOTIONS)], "easing": "cubic"}

    # Nhạc
    tracks = [t for t in C.music_library() if t["mood"] == tpl["music_mood"]] or C.music_library()
    if tracks:
        plan["music"]["track"] = tracks[0]["track"]

    # Caption gợi ý
    plan["caption"] = (plan["title"] + " — " if plan["title"] else "") + "Lưu lại để xem sau!"
    plan["hashtags"] = ["#hintonmedia"] + ([] if template.startswith("st_") else ["#" + template.replace("_", "")])
    return finalize(plan)


# ------------------------------------------------------------------ tiết chế + hợp lệ
def accent_events(plan: dict) -> list[tuple[float, str, dict]]:
    ev = []
    for k in ("emphasis_text", "video_effects", "transitions", "images"):
        for it in plan.get(k, []):
            t = it.get("start", it.get("at", 0))
            ev.append((t, k, it))
    return sorted(ev, key=lambda x: x[0])


def enforce_restraint(plan: dict) -> list[str]:
    """6.3: tối đa 1 điểm nhấn mỗi accent_gap giây (phần tử khóa hoặc ảnh luôn được giữ). Trả về id bị bỏ."""
    if str(plan.get("preset", "")).startswith("st_") and plan.get("preset") not in C.PRESETS:
        C.sync_user_styles()
    gap = C.PRESETS.get(plan.get("preset"), C.PRESETS["hinton_dao_tao"])["accent_gap"]

    def tm(it):
        return float(it.get("start", it.get("at", 0)))

    kept: list[tuple[float, str]] = []      # (thời điểm, loại)
    keep_ids: set[str] = set()
    for k in ("images", "emphasis_text", "video_effects", "transitions"):
        for it in plan.get(k, []):
            if it.get("locked") or k == "images" or str(it.get("effect", "")).startswith("scene_"):
                keep_ids.add(it["id"])
                kept.append((tm(it), k))
    dropped = []
    # thứ tự ưu tiên: chữ nhấn (đã xếp theo độ quan trọng) -> hiệu ứng video -> chuyển cảnh
    for k in ("emphasis_text", "video_effects", "transitions"):
        for it in plan.get(k, []):
            if it["id"] in keep_ids:
                continue
            if k == "transitions" and it.get("beat") == "phan_moi":
                keep_ids.add(it["id"])    # chuyển cảnh giữa các PHẦN nội dung = khung sườn video, không phải điểm nhấn
                continue
            if k == "video_effects" and it.get("effect") in AMBIENT_FX:
                keep_ids.add(it["id"])    # hiệu ứng nền (không khí cả đoạn) không phải điểm nhấn -> không tính giãn cách
                continue
            t = tm(it)
            ok = True
            for kt, kk in kept:
                d = abs(t - kt)
                if k == "video_effects" and kk == "emphasis_text" and d < 0.35:
                    continue  # zoom nhấn đi kèm chữ nhấn = cùng một điểm nhấn
                if k == "transitions" and kk == "images" and d >= 1.5:
                    continue  # ảnh hiện dày (3–6 s/lần): chuyển cảnh chỉ cần không trùng lúc ảnh bật ra
                if d < gap:
                    ok = False
                    break
            if ok:
                keep_ids.add(it["id"])
                kept.append((t, k))
            else:
                dropped.append(it["id"])
    for k in ("emphasis_text", "video_effects", "transitions"):
        plan[k] = [it for it in plan.get(k, []) if it["id"] in keep_ids]
    return dropped


def finalize(plan: dict) -> dict:
    enforce_restraint(plan)
    detach_sfx(plan)
    from .beats import tame_sfx
    keeps = keeps_of(plan)

    def to_out(t: float):
        off = 0.0
        for a, b in keeps:
            if t < a:
                return off
            if t <= b:
                return off + (t - a)
            off += b - a
        return None
    tame_sfx(plan.get("sfx", []), to_out, cut_duration(plan))   # ≤ 2 tiếng / 3 s, ≤ 0,7 tiếng / s, không lặp sát nhau
    validate(plan)
    return plan


def detach_sfx(plan: dict) -> bool:
    """Tách âm thanh khỏi hiệu ứng/chuyển cảnh/chữ/ảnh thành khối SFX riêng trên làn SFX (sửa, dời, xóa độc lập)."""
    changed = False
    items = ([plan["hook"]] if plan.get("hook") else []) + plan.get("emphasis_text", []) + plan.get("images", []) \
        + plan.get("video_effects", []) + plan.get("transitions", [])
    for it in items:
        code = it.get("sfx")
        if code:
            from .beats import SFX_SHIFT
            at = max(0.0, float(it.get("start", it.get("at", 0))) + SFX_SHIFT.get(code, 0.0))
            plan.setdefault("sfx", []).append({"id": new_id("sfx"), "at": round(at, 3), "code": code,
                                               "variant": abs(hash(it["id"])) % 5, "vol": 0.6, "locked": False, "from": it["id"]})
            it["sfx"] = None
            changed = True
    plan["sfx_detached"] = True
    return changed


class PlanError(ValueError):
    pass


def validate(plan: dict) -> dict:
    """Kiểm tra mã hiệu ứng có trong danh mục, kẹp thời gian trong video, gán id còn thiếu."""
    dur = plan["source"]["duration"]
    sfx_codes = set(C.sfx_library().keys())

    def clamp(v, lo, hi):
        return max(lo, min(hi, float(v)))

    def chk_sfx(it):
        if it.get("sfx") and it["sfx"] not in sfx_codes:
            it["sfx"] = None

    if plan.get("hook"):
        h = plan["hook"]
        h.setdefault("id", new_id("hook"))
        h["start"], h["end"] = clamp(h["start"], 0, dur), clamp(h["end"], 0, dur)
        if h.get("effect") not in C.TEXT_EFFECTS:
            h["effect"] = "pop_big"
        chk_sfx(h)
    for it in plan.get("emphasis_text", []):
        it.setdefault("id", new_id("em"))
        it["start"], it["end"] = clamp(it["start"], 0, dur), clamp(it["end"], 0, dur)
        if it["end"] <= it["start"]:
            it["end"] = min(dur, it["start"] + 1.2)
        if it.get("effect") not in C.TEXT_EFFECTS:
            it["effect"] = "pop_big"
        it.setdefault("x", 0.5)
        is_scene = str(it.get("effect", "")).startswith("scene_")
        def_y = 0.5 if is_scene else (0.16 if it.get("effect") == "hook" else (0.23 if it.get("effect") == "text_behind_head" else 0.72))
        it.setdefault("y", def_y)
        if not is_scene and it.get("effect") != "text_behind_head" and 0.22 <= it.get("y", def_y) <= 0.68:
            it["y"] = 0.72
        elif is_scene and abs(it.get("y", 0.5) - 0.72) < 0.02:
            it["y"] = 0.5
        it.setdefault("size", 1.0), it.setdefault("color", "#C55A11")
        chk_sfx(it)
    for it in plan.get("video_effects", []):
        it.setdefault("id", new_id("fx"))
        if it.get("effect") not in C.VIDEO_EFFECTS:
            raise PlanError(f"Hiệu ứng không có trong danh mục: {it.get('effect')}")
        it["at"] = clamp(it["at"], 0, dur)
        it["dur"] = clamp(it.get("dur", 0.6), 0.1, 10)
        chk_sfx(it)
    for it in plan.get("transitions", []):
        it.setdefault("id", new_id("tr"))
        if it.get("effect") not in C.TRANSITIONS:
            raise PlanError(f"Chuyển cảnh không có trong danh mục: {it.get('effect')}")
        it["at"] = clamp(it["at"], 0, dur)
        chk_sfx(it)
    for it in plan.get("images", []):
        it.setdefault("id", new_id("img"))
        if it.get("layout") not in C.IMAGE_LAYOUTS:
            it["layout"] = "pip_card"
        if it.get("anim") not in C.IMAGE_ANIMS:
            it["anim"] = "pop"
        it["start"], it["end"] = clamp(it["start"], 0, dur), clamp(it["end"], 0, dur)
        if it["end"] <= it["start"]:
            it["end"] = min(dur, it["start"] + 2.0)
        it.setdefault("x", 0.5), it.setdefault("y", 0.3), it.setdefault("w", 0.6)
        chk_sfx(it)
    # âm thanh đã bị xóa khỏi thư viện -> bỏ khối đó (không chặn lưu cả bản nháp)
    plan["sfx"] = [it for it in plan.get("sfx", []) if it.get("code") in sfx_codes]
    for it in plan["sfx"]:
        it.setdefault("id", new_id("sfx"))
        it["at"] = clamp(it["at"], 0, dur)
        it.setdefault("vol", 0.8)
        if it.get("dur") is not None:
            it["dur"] = round(clamp(it["dur"], 0.05, 600), 3)
        if it.get("off") is not None:
            it["off"] = round(clamp(it["off"], 0, 600), 3)
    if plan.get("lut") not in C.LUTS:
        plan["lut"] = "none"
    m = plan.get("music") or {}
    if m.get("track") and m["track"] not in {t["track"] for t in C.music_library()}:
        m["track"] = None
    for k in ("from", "to"):
        if m.get(k) is not None:
            m[k] = round(clamp(m[k], 0, dur), 3)
    plan["cuts"] = merge([[clamp(s, 0, dur), clamp(e, 0, dur)] for s, e in plan.get("cuts", [])])
    plan["splits"] = sorted({round(clamp(x, 0, dur), 3) for x in plan.get("splits", [])})
    return plan


# ------------------------------------------------------------------ JSON Patch (RFC 6902)
def _ptr(path: str) -> list[str]:
    if path == "":
        return []
    if not path.startswith("/"):
        raise PlanError(f"Đường dẫn patch sai: {path}")
    return [p.replace("~1", "/").replace("~0", "~") for p in path[1:].split("/")]


def _resolve(doc, parts):
    cur = doc
    for p in parts:
        if isinstance(cur, list):
            cur = cur[int(p)]
        else:
            cur = cur[p]
    return cur


def apply_patch(doc: dict, ops: list[dict]) -> dict:
    doc = copy.deepcopy(doc)
    for op in ops:
        kind = op["op"]
        parts = _ptr(op["path"])
        parent = _resolve(doc, parts[:-1]) if parts else None
        key = parts[-1] if parts else None
        if kind in ("add", "replace"):
            val = copy.deepcopy(op["value"])
            if isinstance(parent, list):
                if key == "-":
                    parent.append(val)
                elif kind == "add":
                    parent.insert(int(key), val)
                else:
                    parent[int(key)] = val
            else:
                if kind == "replace" and key not in parent:
                    raise PlanError(f"Không có trường để thay: {op['path']}")
                parent[key] = val
        elif kind == "remove":
            if isinstance(parent, list):
                parent.pop(int(key))
            else:
                parent.pop(key)
        elif kind == "test":
            if _resolve(doc, parts) != op["value"]:
                raise PlanError(f"Kiểm tra thất bại tại {op['path']}")
        elif kind in ("move", "copy"):
            src = _ptr(op["from"])
            val = copy.deepcopy(_resolve(doc, src))
            if kind == "move":
                sp = _resolve(doc, src[:-1])
                sp.pop(int(src[-1])) if isinstance(sp, list) else sp.pop(src[-1])
            doc = apply_patch(doc, [{"op": "add", "path": op["path"], "value": val}])
        else:
            raise PlanError(f"Phép patch không hỗ trợ: {kind}")
    return doc


def locked_paths(plan: dict) -> set[str]:
    out = set()
    for k in ("emphasis_text", "video_effects", "images", "transitions", "sfx"):
        for i, it in enumerate(plan.get(k, [])):
            if it.get("locked"):
                out.add(f"/{k}/{i}")
    for k in ("hook", "subtitles", "music"):
        if isinstance(plan.get(k), dict) and plan[k].get("locked"):
            out.add(f"/{k}")
    return out


def check_locks(plan: dict, ops: list[dict], force: bool = False) -> list[dict]:
    """Bỏ các thao tác đụng vào phần tử người dùng đã khóa (trừ khi force)."""
    if force:
        return ops
    lp = locked_paths(plan)
    return [op for op in ops if not any(op["path"] == p or op["path"].startswith(p + "/") for p in lp)]


def save_plan(project: Path, plan: dict) -> None:
    (project / "plan.json").write_text(json.dumps(plan, ensure_ascii=False), encoding="utf-8")


def load_plan(project: Path) -> dict | None:
    f = project / "plan.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else None
