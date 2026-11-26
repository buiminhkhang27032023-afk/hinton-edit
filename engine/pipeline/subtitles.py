"""Phụ đề in cứng kiểu 'highlight_word': 1–3 chữ mỗi dòng, IN HOA, font Phudu, chữ đang đọc đổi màu cam."""
from __future__ import annotations

import re
from pathlib import Path

from .cutter import TimeMap, is_filler

MAX_WORDS = 3
MAX_CHARS = 14
BREAK_GAP = 0.45  # ngắt dòng khi người nói ngừng lâu hơn


def ass_color(hex_rgb: str, alpha: int = 0) -> str:
    h = hex_rgb.lstrip("#")
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H{alpha:02X}{b}{g}{r}".upper()


def ass_time(t: float) -> str:
    t = max(0.0, t)
    cs = int(round(t * 100))
    h, cs = divmod(cs, 360000)
    m, cs = divmod(cs, 6000)
    s, cs = divmod(cs, 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def clean_word(w: str) -> str:
    w = w.strip()
    w = re.sub(r"^[\"'“”‘’(\[]+|[\"'“”‘’)\].,!?;:…]+$", "", w)
    w = w.replace("\\", "").replace("{", "").replace("}", "")
    return w.upper()


def layout(width: int, height: int) -> dict:
    """Cỡ chữ & vị trí co giãn theo khung; 9:16 chừa vùng giao diện TikTok/Reels ở dưới và bên phải."""
    short = min(width, height)
    vertical = height / width > 1.3
    fs = round(short * (0.105 if vertical else 0.08))
    return {
        "fontsize": fs,
        "outline": max(2, round(fs * 0.09)),
        "shadow": max(1, round(fs * 0.05)),
        "margin_v": round(height * (0.27 if vertical else 0.11)),
        "margin_l": round(width * 0.08),
        "margin_r": round(width * (0.14 if vertical else 0.08)),
    }


def build_chunks(words: list[dict], tmap: TimeMap, remove_fillers: bool) -> list[list[dict]]:
    mapped = []
    for w in words:
        if remove_fillers and is_filler(w["w"]):
            continue
        text = clean_word(w["w"])
        if not text:
            continue
        span = tmap.map_span(float(w["s"]), float(w["e"]))
        if not span:
            continue
        mapped.append({"t": text, "s": span[0], "e": max(span[1], span[0] + 0.08),
                       "end_punct": bool(re.search(r"[.,!?;:…]$", w["w"].strip()))})
    chunks: list[list[dict]] = []
    cur: list[dict] = []
    for w in mapped:
        too_long = cur and (len(cur) >= MAX_WORDS or len(" ".join(x["t"] for x in cur + [w])) > MAX_CHARS)
        gap = cur and w["s"] - cur[-1]["e"] > BREAK_GAP
        if cur and (too_long or gap or cur[-1]["end_punct"]):
            chunks.append(cur)
            cur = []
        cur.append(w)
    if cur:
        chunks.append(cur)
    return chunks


def write_ass(path: Path, words: list[dict], tmap: TimeMap, width: int, height: int,
              font: str, color: str, accent: str, remove_fillers: bool = True) -> int:
    L = layout(width, height)
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Hinton,{font},{L['fontsize']},{ass_color(color)},{ass_color(accent)},&H00000000,&H64000000,0,0,0,0,100,100,1,0,1,{L['outline']},{L['shadow']},2,{L['margin_l']},{L['margin_r']},{L['margin_v']},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    acc = ass_color(accent)
    lines = []
    chunks = build_chunks(words, tmap, remove_fillers)
    for ci, chunk in enumerate(chunks):
        next_start = chunks[ci + 1][0]["s"] if ci + 1 < len(chunks) else chunk[-1]["e"] + 0.6
        chunk_end = min(max(chunk[-1]["e"] + 0.25, chunk[-1]["e"]), next_start)
        # khoảng hở nhỏ giữa 2 dòng -> kéo dài dòng trước để chữ không nhấp nháy
        if next_start - chunk_end < 0.3:
            chunk_end = next_start
        for wi, w in enumerate(chunk):
            start = chunk[0]["s"] if wi == 0 else w["s"]
            end = chunk[wi + 1]["s"] if wi + 1 < len(chunk) else chunk_end
            if end <= start:
                continue
            parts = []
            for wj, x in enumerate(chunk):
                if wj == wi:
                    parts.append(f"{{\\c{acc}\\fscx108\\fscy108}}{x['t']}{{\\r}}")
                else:
                    parts.append(x["t"])
            lines.append(f"Dialogue: 0,{ass_time(start)},{ass_time(end)},Hinton,,0,0,0,,{' '.join(parts)}")
    path.write_text(header + "\n".join(lines) + "\n", encoding="utf-8")
    return len(chunks)
