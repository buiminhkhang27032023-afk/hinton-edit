"""Câu mô tả ảnh (prompt) cho từng chỗ chèn ảnh — dùng chung cho:
- AI agent qua MCP (`cho_can_anh`): Antigravity với gói Google AI Pro tự vẽ bằng Nano Banana rồi `thay_anh`;
- nút "Tạo bằng Google Flow" trong trình sửa: chép prompt, mở flow.google.com, người dùng tự tạo rồi thả ảnh vào.
Google Flow KHÔNG có API công khai -> app không tự điều khiển trang Flow (dễ hỏng + rủi ro điều khoản Google).
Prompt viết tiếng Anh (model vẽ hiểu tốt nhất), theo thẻ bối cảnh CLAUDE.md 4.3: chủ đề, câu đang nói ± câu bên cạnh,
bối cảnh Việt Nam, khung khớp kiểu chèn, điều cấm (chữ, logo, watermark)."""
from __future__ import annotations

ASPECT = {"pip_card": "4:3 landscape", "card_focus": "4:3 landscape", "polaroid_drop": "1:1 square",
          "cutout_sticker": "1:1 square, plain white background", "split_top": "16:9 landscape"}


def _span(plan: dict, a: float, b: float) -> str:
    return " ".join(w["w"] for w in plan.get("words", []) if not w.get("del") and a <= w["s"] < b)


def needs_image(it: dict) -> bool:
    """Chỗ còn là thẻ chữ tự vẽ (chưa có ảnh thật) hoặc bộ não đã đánh dấu 'stock không hợp'."""
    return not it.get("video") and (it.get("source") == "card" or it.get("no_stock") or not (it.get("url") or it.get("file")))


def prompt_for(plan: dict, it: dict) -> str:
    topic = (plan.get("title") or "").strip() or _span(plan, 0, 30)[:160]
    said = _span(plan, it["start"] - 1.5, it["end"] + 1.0)
    before = _span(plan, it["start"] - 8, it["start"] - 1.5)[-160:]
    subject = (it.get("query_or_prompt") or "").strip()
    tag = ((it.get("card") or {}).get("text") or "").strip()
    landscape = plan.get("source", {}).get("width", 9) >= plan.get("source", {}).get("height", 16)
    frame = ASPECT.get(it.get("layout"), "16:9 landscape" if landscape else "3:4 portrait")
    lines = [
        f"Photorealistic illustration image for a Vietnamese short video about: {topic}.",
        # đối tượng = cái người nói đang nhắc tới; truy vấn stock cũ chỉ là gợi ý (nó viết để TÌM ảnh, không để VẼ)
        "Show clearly the concrete object or scene the speaker refers to"
        + (f" (Vietnamese keyword: {tag})" if tag else "") + (f"; hint: {subject}" if subject else "") + ".",
        f'The speaker is saying (Vietnamese): "{said}"' + (f' (just before that: "{before}")' if before else "") + ".",
        "If people appear, they are Vietnamese in a modern Vietnamese setting.",
        f"Natural light, clean composition, single clear subject, {frame}.",
        "No text, no letters, no logos, no watermark, no UI mockups.",
    ]
    return "\n".join(lines)


def slots(plan: dict, only_needed: bool = True) -> list[dict]:
    out = []
    for it in sorted(plan.get("images", []), key=lambda x: x.get("start", 0)):
        if only_needed and not needs_image(it):
            continue
        out.append({"id": it["id"], "start": it["start"], "end": it["end"], "layout": it.get("layout"),
                    "tag": (it.get("card") or {}).get("text"), "query": it.get("query_or_prompt"),
                    "need": needs_image(it), "said": _span(plan, it["start"] - 1.5, it["end"] + 1.0),
                    "prompt": prompt_for(plan, it)})
    return out
