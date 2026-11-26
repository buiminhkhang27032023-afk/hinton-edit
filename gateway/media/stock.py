"""Ảnh stock miễn phí (Pexels, Pixabay — KHÔNG dùng Unsplash) + SFX CC0 Freesound. Key nhập trong Cài đặt."""
from __future__ import annotations

import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

from engine.config import load_settings

UA = {"User-Agent": "HintonEdit/0.2"}


def _get(url: str, headers: dict | None = None, timeout: float = 15):
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def search_stock(query: str, orientation: str | None = None, per: int = 24, page: int = 1) -> dict:
    s = load_settings()
    res, errors = [], []
    if s.get("pexels_key"):
        try:
            q = {"query": query, "per_page": per, "page": page}
            if orientation:
                q["orientation"] = orientation
            d = _get("https://api.pexels.com/v1/search?" + urllib.parse.urlencode(q), {"Authorization": s["pexels_key"]})
            for p in d.get("photos", []):
                res.append({"provider": "pexels", "id": f"pexels_{p['id']}", "thumb": p["src"]["medium"],
                            "full": p["src"]["large2x"], "w": p["width"], "h": p["height"], "alt": p.get("alt", "")})
        except Exception as e:
            errors.append(f"Pexels: {e}")
    if s.get("pixabay_key"):
        try:
            q = {"key": s["pixabay_key"], "q": query, "image_type": "photo", "per_page": max(3, per), "page": page, "safesearch": "true"}
            if orientation in ("landscape", "portrait"):
                q["orientation"] = "horizontal" if orientation == "landscape" else "vertical"
            d = _get("https://pixabay.com/api/?" + urllib.parse.urlencode(q))
            for p in d.get("hits", []):
                res.append({"provider": "pixabay", "id": f"pixabay_{p['id']}", "thumb": p["webformatURL"],
                            "full": p.get("largeImageURL") or p["webformatURL"], "w": p["imageWidth"], "h": p["imageHeight"],
                            "alt": p.get("tags", "")})
        except Exception as e:
            errors.append(f"Pixabay: {e}")
    if not s.get("pexels_key") and not s.get("pixabay_key"):
        errors.append("Chưa có key Pexels/Pixabay (miễn phí) — nhập trong Cài đặt.")
    return {"results": res, "errors": errors}


BAD_VIDEO_TAGS = re.compile(r"green ?screen|chroma|blue ?screen|mock-?up|overlay|alpha|hud|loading|intro|outro|logo|"
                            r"lower third|title|text|template|transition|countdown|particles|background loop|vj|abstract")


def search_videos(query: str, per: int = 8, big: bool = False) -> list[dict]:
    """Video B-roll miễn phí (Pixabay Videos — dùng chung key Pixabay, dùng thương mại, không cần ghi nguồn).
    Mặc định bản nhỏ (~960px) cho thẻ ảnh nhỏ; big=True (hình PHỦ KÍN khung, chế độ giọng đọc) lấy bản lớn ~1920px
    và bỏ clip dưới 1280px (bản nhỏ phóng to cả khung bị mờ — ý lọc độ phân giải học từ MoneyPrinterTurbo)."""
    s = load_settings()
    if not s.get("pixabay_key"):
        return []
    # CHỈ video QUAY THẬT ("film"): loại "animation" của Pixabay đa phần là đồ họa / HUD "loading" / phông xanh —
    # tư liệu cho người dựng, không phải cảnh minh họa (đo 28/10: 2/26 cảnh bị chèn "LOADING", "green screen")
    q = {"key": s["pixabay_key"], "q": query, "per_page": max(3, per) * 2, "safesearch": "true", "video_type": "film"}
    d = _get("https://pixabay.com/api/videos/?" + urllib.parse.urlencode(q))
    out = []
    # Pixabay tìm theo chữ rất lỏng ("customer RELATIONSHIP" -> "couple, love") -> clip phải có ≥ 2 từ của truy vấn trong
    # nhãn (truy vấn ≤ 2 từ: ≥ 1), trùng nhiều từ hơn xếp trước
    words = [w for w in re.findall(r"[a-z]+", query.lower()) if len(w) > 2 and w not in ("the", "and", "with", "for", "from")]
    need = min(3, (len(words) + 1) // 2)       # ≥ 1/2 số từ của truy vấn (tối đa 3): 2 từ -> 1, 3–4 -> 2, 5–6 -> 3

    def score(h):
        tags = h.get("tags", "").lower()
        return sum(1 for w in words if w in tags or (w.endswith("s") and w[:-1] in tags))
    hits = sorted((h for h in d.get("hits", []) if score(h) >= need), key=score, reverse=True)
    for h in hits:
        if BAD_VIDEO_TAGS.search(h.get("tags", "").lower()):
            continue
        v = h.get("videos", {})
        order = ("large", "medium") if big else ("small", "medium", "tiny")
        if big and (v.get("large") or {}).get("width", 0) > 2600:
            order = ("medium", "large")      # bản large 4K quá nặng cho khung 1080×1920 -> lấy medium (~1920)
        pick = next((v[k] for k in order if v.get(k, {}).get("url")), None)
        if big and pick and max(pick.get("width") or 0, pick.get("height") or 0) < 1280:
            continue
        if pick and 3 <= h.get("duration", 0) <= 40:
            out.append({"id": f"pixabayv_{h['id']}", "url": pick["url"], "w": pick.get("width"), "h": pick.get("height"),
                        "dur": h.get("duration"), "thumb": (v.get("tiny") or {}).get("thumbnail", ""), "alt": h.get("tags", "")})
    return out


def download(url: str, dest_dir: Path, name_hint: str = "anh") -> str:
    dest_dir.mkdir(parents=True, exist_ok=True)
    ext = ".jpg"
    m = re.search(r"\.(jpe?g|png|webp|gif|mp4|webm)(\?|$)", url, re.I)
    if m:
        ext = "." + m.group(1).lower().replace("jpeg", "jpg")
    safe = re.sub(r"[^a-zA-Z0-9_-]+", "_", name_hint)[:40] or "anh"
    i, f = 0, dest_dir / f"{safe}{ext}"
    while f.exists():
        i += 1
        f = dest_dir / f"{safe}_{i}{ext}"
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        f.write_bytes(r.read())
    return f.name


def search_sfx(query: str, max_dur: float = 5.0) -> dict:
    s = load_settings()
    if not s.get("freesound_key"):
        return {"results": [], "errors": ["Chưa có key Freesound — nhập trong Cài đặt."]}
    q = {"query": query, "filter": f'license:"Creative Commons 0" duration:[0 TO {max_dur}]',
         "fields": "id,name,duration,previews,license", "page_size": 15, "token": s["freesound_key"]}
    try:
        d = _get("https://freesound.org/apiv2/search/text/?" + urllib.parse.urlencode(q))
    except Exception as e:
        return {"results": [], "errors": [str(e)]}
    out = [{"id": r["id"], "name": r["name"], "duration": r["duration"], "preview": r["previews"]["preview-hq-mp3"]}
           for r in d.get("results", []) if "Creative Commons 0" in r.get("license", "") or "publicdomain/zero" in r.get("license", "")]
    return {"results": out, "errors": []}
