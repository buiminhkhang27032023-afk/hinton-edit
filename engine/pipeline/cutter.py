"""Cắt khoảng lặng + từ đệm. Tính các đoạn GIỮ LẠI và hàm quy đổi thời gian gốc -> thời gian sau cắt."""
from __future__ import annotations

import bisect
import re
import unicodedata

# Từ đệm gần như không bao giờ mang nghĩa khi đứng riêng. Không đưa "à" vào vì "à" cuối câu hỏi có nghĩa.
FILLERS = {"ờ", "ờm", "ừm", "ừ", "ơ", "ư", "hmm", "hm", "um", "uhm", "uh", "ah", "ừa", "ờ ờ", "ừm ừm"}

PAD_BEFORE = 0.10   # đệm trước mỗi đoạn (giây)
PAD_AFTER = 0.14    # đệm sau mỗi đoạn
MERGE_GAP = 0.35    # khoảng lặng ngắn hơn thì giữ nguyên, không cắt
IN_SENTENCE_GAP = 0.45   # chỗ ngừng GIỮA câu ngắn hơn thì giữ (nhịp thở), không cắt
MIN_PAD_BEFORE = 0.08
MIN_PAD_AFTER = 0.15
MIN_KEEP = 0.12     # đoạn ngắn hơn thì bỏ (mọi đoạn đều chứa chữ: 0,25 s từng nuốt chữ ngắn đứng riêng như "kế")


def normalize(word: str) -> str:
    w = unicodedata.normalize("NFC", word.lower())
    return re.sub(r"[^\w\s]", "", w).strip()


def is_filler(word: str) -> bool:
    return normalize(word) in FILLERS


def _intersect(a: tuple[float, float], regions: list[tuple[float, float]], pad: float) -> list[tuple[float, float]]:
    out = []
    for s, e in regions:
        s2, e2 = max(a[0], s - pad), min(a[1], e + pad)
        if e2 - s2 > 0.05:
            out.append((s2, e2))
    return out


def keep_segments(words: list[dict], duration: float, vad: list[tuple[float, float]] | None = None,
                  remove_fillers: bool = True, pace: dict | None = None) -> list[tuple[float, float]]:
    """Trả về danh sách (start, end) theo thời gian gốc cần giữ, đã sắp xếp và không chồng lấn."""
    usable = [w for w in words if not (remove_fillers and is_filler(w["w"]))]
    if not usable:
        return [(0.0, duration)] if duration > 0 else []

    # 1. Gộp các chữ gần nhau thành đoạn nói
    raw: list[list[float]] = []
    gap_out = (pace or {}).get("merge_gap", MERGE_GAP)
    prev_eos = True
    for w in usable:
        s, e = float(w["s"]), float(w["e"])
        # Whisper đôi khi kéo dài 1 chữ qua cả khoảng lặng -> giới hạn độ dài 1 chữ
        e = min(e, s + 1.2)
        # GIỮA CÂU (chữ trước chưa hết câu): giữ nhịp thở tới 0,45 s, chỉ cắt chỗ ngừng dài hơn — cắt mọi chỗ ngừng 0,2 s
        # làm câu nói giật cục (Thắng 30/10). Giữa 2 câu: theo nhịp phong cách. Hết câu = dấu câu / cờ `eos` (AI thêm dấu câu).
        gap_ok = gap_out if prev_eos else max(gap_out, IN_SENTENCE_GAP)
        if raw and s - raw[-1][1] <= gap_ok:
            raw[-1][1] = max(raw[-1][1], e)
        else:
            raw.append([s, e])
        prev_eos = bool(w.get("eos")) or bool(re.search(r"[.!?…]$", str(w.get("w", "")).strip()))

    # 2. Dùng VAD để gọt mép đoạn cho sát tiếng nói (không có VAD trùng thì giữ nguyên)
    refined: list[tuple[float, float]] = []
    for s, e in raw:
        parts = _intersect((s - 0.3, e + 0.3), vad or [], pad=0.05) if vad else []
        if parts:
            s2 = max(min(p[0] for p in parts), s - 0.3)
            e2 = min(max(p[1] for p in parts), e + 0.3)
            # không để VAD làm mất chữ: luôn bao trọn chữ đầu/cuối
            refined.append((min(s2, s), max(e2, e)))
        else:
            refined.append((s, e))

    # 3. Đệm + gộp lại + bỏ đoạn quá ngắn
    pb, pa = (pace or {}).get("pad_before", PAD_BEFORE), (pace or {}).get("pad_after", PAD_AFTER)
    # Mốc cuối chữ của Whisper thường SỚM hơn tiếng thật 0,1–0,2 s (nhất là chữ dấu hỏi/ngã) -> đệm sau tối thiểu 0,15 s,
    # đệm trước 0,08 s, kể cả phong cách cắt gắt (trước đây 0,09 / 0,06 nuốt âm cuối, nghe cụt)
    pb, pa = max(pb, MIN_PAD_BEFORE), max(pa, MIN_PAD_AFTER)
    padded = sorted((max(0.0, s - pb), min(duration, e + pa)) for s, e in refined)
    merged: list[list[float]] = []
    for s, e in padded:
        if merged and s <= merged[-1][1] + 0.02:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return [(round(s, 3), round(e, 3)) for s, e in merged if e - s >= MIN_KEEP]


class TimeMap:
    """Quy đổi thời gian gốc -> thời gian trên video đã cắt."""

    def __init__(self, keeps: list[tuple[float, float]]):
        self.keeps = keeps
        self.starts = [s for s, _ in keeps]
        self.offsets = []
        acc = 0.0
        for s, e in keeps:
            self.offsets.append(acc)
            acc += e - s
        self.total = acc

    def map(self, t: float) -> float | None:
        i = bisect.bisect_right(self.starts, t) - 1
        if i < 0:
            return None
        s, e = self.keeps[i]
        if t > e:
            return None
        return self.offsets[i] + (t - s)

    def map_span(self, s: float, e: float) -> tuple[float, float] | None:
        """Quy đổi 1 khoảng; nếu 1 phần bị cắt thì kẹp vào đoạn giữ lại."""
        i = bisect.bisect_right(self.starts, s) - 1
        cand = []
        for j in range(max(i, 0), len(self.keeps)):
            ks, ke = self.keeps[j]
            if ks >= e:
                break
            a, b = max(s, ks), min(e, ke)
            if b > a:
                cand.append((self.offsets[j] + a - ks, self.offsets[j] + b - ks))
        if not cand:
            return None
        return cand[0][0], cand[-1][1]
