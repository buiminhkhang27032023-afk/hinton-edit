"""Tìm LẦN QUAY LẠI trên TOÀN BỘ video trước khi cắt: người nói nói hỏng 1 câu, dừng, rồi quay lại nói lại câu đó
(có thể cách xa hàng chục giây — luật "nói lại ngay" của illus.remove_restarts chỉ bắt trong ~10 chữ / 6 s).

Chỉ coi là lần quay lại khi đủ 3 dấu hiệu:
1. CHỮ trùng: cả câu sau nói lại câu trước (giống ≥ 80%, mọi chữ mang nghĩa của câu trước đều có trong câu sau, câu sau
   không có chữ mang nghĩa MỚI thay vào — "đây là phần mềm MÀ MÌNH ĐÃ CODE" ≠ "đây là phần mềm BÊN MÌNH TỰ LÀM").
2. CÙNG CẢNH: bố cục khung hình giống (ảnh xám thu nhỏ, tương quan ≥ 0,6) và cùng có / không có mặt người —
   cùng câu nhưng một bên nói trước camera, một bên quay màn hình thì KHÔNG phải quay lại.
3. CÙNG ÂM THANH: cả hai đều là tiếng nói thật (VAD) và độ to chênh ≤ 6 dB — loại tiếng phát ra từ video đang chạy
   trên màn hình / đoạn ghi âm khác.
Giữ lần nói SAU (lần quay lại, thường trọn vẹn hơn); lần sau ngắn cụt hơn hẳn thì giữ lần trước.
Kết quả cùng dạng `illus.remove_restarts` -> đi qua bước AI đọc chữ duyệt (`plan._ai_review_restarts`).
"""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

import numpy as np

from .illus import STOP, _lcs, _norm


def _units(live: list[dict]) -> list[tuple[int, int]]:
    """Cắt lời thành CÂU theo ranh giới nói (dấu câu, nghỉ ≥ 0,45 s, chữ hoa mở đầu cụm), tối đa 20 chữ."""
    out, a = [], 0
    for k in range(1, len(live) + 1):
        end = k == len(live) or re.search(r"[.!?…]$", live[k - 1]["w"]) or live[k]["s"] - live[k - 1]["e"] >= 0.45 \
            or (live[k]["w"][:1].isupper() and not live[k - 1]["w"][:1].isupper()) or k - a >= 20
        if end:
            out.append((a, k))
            a = k
    return out


def _frames(proxy: Path, fps: int = 2) -> np.ndarray | None:
    from .config import ffmpeg_bin
    try:
        r = subprocess.run([ffmpeg_bin(), "-v", "error", "-i", str(proxy), "-vf", f"fps={fps},scale=18:32", "-f", "rawvideo",
                            "-pix_fmt", "gray", "-"], capture_output=True, timeout=600)
        return np.frombuffer(r.stdout, np.uint8).reshape(-1, 32, 18).astype(np.float32)
    except Exception:
        return None


def _look(F: np.ndarray, t0: float, t1: float, fps: int = 2) -> np.ndarray | None:
    a, b = int(t0 * fps), max(int(t1 * fps), int(t0 * fps) + 1)
    if a >= len(F):
        return None
    f = F[a:b].mean(axis=0).ravel()
    f = f - f.mean()
    return f / (np.linalg.norm(f) + 1e-9)


def find_retakes(words: list[dict], proxy: Path | None, wav: Path | None, faces: list[dict], vad, max_gap: float = 120.0) -> list[dict]:
    """Đánh dấu del cho lần nói hỏng của mỗi cặp câu quay lại; trả [{s,e,text,ws,before,after,why}]."""
    live = [w for w in words if not w.get("del")]
    if len(live) < 12:
        return []
    tok = [_norm(w["w"]) for w in live]
    units = [(a, b) for a, b in _units(live) if b - a >= 6]
    F = _frames(proxy) if proxy and Path(proxy).exists() else None
    audio = None
    if wav and Path(wav).exists():
        from .pipeline.transcribe import load_wav
        audio = load_wav(wav)
    ft = sorted(f["t"] for f in faces or [])

    def has_face(t0, t1):
        import bisect
        i = bisect.bisect_left(ft, t0 - 0.5)
        return i < len(ft) and ft[i] <= t1 + 0.5

    def speech(t0, t1):
        if not vad:
            return True
        cov = sum(max(0.0, min(b, t1) - max(a, t0)) for a, b in vad)
        return cov >= 0.5 * (t1 - t0)

    def loud(t0, t1):
        if audio is None:
            return None
        x = audio[int(t0 * 16000):int(t1 * 16000)]
        return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9) if len(x) else None

    out, used = [], set()
    for ui, (a0, a1) in enumerate(units):
        A = tok[a0:a1]
        for b0, b1 in units[ui + 1:]:
            t_gap = live[b0]["s"] - live[a1 - 1]["e"]
            if t_gap > max_gap:
                break
            if b0 in used or a0 in used:
                continue
            B = tok[b0:b1 + 2]
            sim = _lcs(A, B) / len(A)
            lost = [x for x in A[:-1] if x not in STOP and x not in B]
            fresh = [x for x in tok[b0:b0 + len(A)] if x not in STOP and x not in A]
            if sim < 0.8 or lost or len(fresh) > 1 or tok[b0] not in A[:2]:
                continue                                    # 1. chữ không trùng đủ
            sa, sb = (live[a0]["s"], live[a1 - 1]["e"]), (live[b0]["s"], live[b1 - 1]["e"])
            why = [f"chữ giống {sim:.0%}"]
            if F is not None:
                la, lb = _look(F, *sa), _look(F, *sb)
                if la is None or lb is None or float(la @ lb) < 0.6 or has_face(*sa) != has_face(*sb):
                    continue                                # 2. khác cảnh
                why.append(f"cùng cảnh {float(la @ lb):.2f}")
            va, vb = loud(*sa), loud(*sb)
            if not (speech(*sa) and speech(*sb)) or (va is not None and vb is not None and abs(va - vb) > 6):
                continue                                    # 3. khác nguồn âm thanh
            if va is not None:
                why.append(f"cùng giọng ({va:.0f}/{vb:.0f} dB)")
            # giữ lần SAU; lần sau cụt hơn hẳn (thiếu ≥ 30% chữ) thì giữ lần trước
            drop = (a0, a1) if (b1 - b0) >= 0.7 * (a1 - a0) else (b0, b1)
            drop_start, drop_end = drop[0], drop[1]
            # Nếu bỏ lần trước (a0, a1) mà ngay sau a1 còn mẩu câu ngắn dở dang (≤ 6 chữ) trước chỗ nghỉ/cắt/lần nói lại -> gom bỏ theo để không sót mẩu vụn
            if drop == (a0, a1):
                nxt_idx = drop_end
                while nxt_idx < len(live) and nxt_idx - drop_end <= 6:
                    gap_to_next = live[nxt_idx]["s"] - live[nxt_idx - 1]["e"]
                    if gap_to_next >= 0.45 or live[nxt_idx]["s"] >= live[b0]["s"]:
                        break
                    nxt_idx += 1
                if 1 <= nxt_idx - drop_end <= 6 and (nxt_idx >= len(live) or live[nxt_idx]["s"] >= live[b0]["s"] or live[nxt_idx]["s"] - live[nxt_idx - 1]["e"] >= 0.4):
                    drop_end = nxt_idx
            ws = live[drop_start:drop_end]
            if any(w.get("del") for w in ws):
                continue
            for w in ws:
                w["del"] = True
            used.update({a0, b0})
            out.append({"s": ws[0]["s"], "e": ws[-1]["e"], "text": " ".join(w["w"] for w in ws), "ws": ws,
                        "before": " ".join(w["w"] for w in live[max(0, drop_start - 10):drop_start]),
                        "after": " ".join(w["w"] for w in live[drop_end:drop_end + 10]),
                        "why": "quay lại · " + " · ".join(why),
                        "again": " ".join(w["w"] for w in live[slice(*((b0, b1) if drop == (a0, a1) else (a0, a1)))])})
            break
    return out
