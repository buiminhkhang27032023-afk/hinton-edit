# -*- coding: utf-8 -*-
"""Nâng cấp mcp_server/server.py với các tool: tach_nen_anh, tao_giong_doc, chinh_keyframe, doi_phu_de và chen_anh nâng cao."""
from pathlib import Path

server_p = Path(r"E:\HintonEdit\mcp_server\server.py")
code = server_p.read_text(encoding="utf-8")

# 1. Đảm bảo ROOT có trong sys.path
if "sys.path.insert(0, str(ROOT))" not in code:
    code = code.replace(
        'ROOT = Path(__file__).resolve().parent.parent\n',
        'ROOT = Path(__file__).resolve().parent.parent\nif str(ROOT) not in sys.path:\n    sys.path.insert(0, str(ROOT))\n'
    )

# 2. Nâng cấp hàm chen_anh
old_chen_anh = '''@mcp.tool()
def chen_anh(project_id: str, file_or_url: str, start: float, end: float, layout: str = "pip_card",
             anim: str = "pop", source: str = "stock", x: float = 0.5, y: float = 0.3, w: float = 0.62) -> str:
    """Chèn ảnh (đường dẫn file trên máy hoặc URL) từ giây start đến end (giây video GỐC, đúng lúc chữ được nhắc).
    layout: 1 trong 12 kiểu (danh_sach_hieu_ung). source: user | stock | ai (stock/ai tự gắn nhãn 'Ảnh minh họa' với template BĐS)."""
    _ensure_engine()
    img = _req(f"/api/projects/{project_id}/images/from-url", {"url": file_or_url})
    item = {"start": start, "end": end, "source": source, "url": img["url"], "layout": layout, "anim": anim,
            "sfx": "swoosh", "x": x, "y": y, "w": w, "locked": False}
    r = _req(f"/api/projects/{project_id}/patch", {"ops": [{"op": "add", "path": "/images/-", "value": item}], "label": f"Chèn ảnh {layout}"})
    return f"Đã chèn ảnh {img['name']} ({layout}) {start:.1f}–{end:.1f}s. rev={r['rev']}"'''

new_chen_anh = '''@mcp.tool()
def chen_anh(project_id: str, file_or_url: str, start: float, end: float, layout: str = "pip_card",
             anim: str = "pop", source: str = "stock", x: float = 0.5, y: float = 0.3, w: float = 0.62,
             motion_type: str = "none", zoom_start: float = 1.0, zoom_end: float = 1.2,
             focus_x: float = 0.5, focus_y: float = 0.5, easing: str = "cubic",
             auto_cutout: bool = False) -> str:
    """Chèn ảnh từ giây start đến end (giây video GỐC, đúng lúc chữ được nhắc).
    layout: 1 trong 12 kiểu (broll_full, pip_card, cutout_sticker, ken_burns, behind_head...).
    motion_type: zoom_in | zoom_out | pan_left | pan_right | pan_up | pan_down | diagonal | none.
    auto_cutout: Tự động bóc tách nền chủ thể bằng AI cục bộ (RMBG-1.4) trước khi chèn."""
    _ensure_engine()
    # Tự động tách nền nếu layout là cutout_sticker hoặc có cờ auto_cutout
    if auto_cutout or layout == "cutout_sticker":
        p = Path(file_or_url)
        if p.exists() and p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"):
            try:
                from engine.pipeline.matting import remove_background
                cutout_file = remove_background(p)
                file_or_url = str(cutout_file)
            except Exception as e:
                pass

    img = _req(f"/api/projects/{project_id}/images/from-url", {"url": file_or_url})
    item = {"start": start, "end": end, "source": source, "url": img["url"], "layout": layout, "anim": anim,
            "sfx": "swoosh", "x": x, "y": y, "w": w, "locked": False}
    if motion_type != "none":
        item["motion"] = {
            "type": motion_type,
            "zoom_start": zoom_start,
            "zoom_end": zoom_end,
            "focus": [focus_x, focus_y],
            "easing": easing,
        }
    r = _req(f"/api/projects/{project_id}/patch", {"ops": [{"op": "add", "path": "/images/-", "value": item}], "label": f"Chèn ảnh {layout}"})
    return f"Đã chèn ảnh {img['name']} ({layout}, motion={motion_type}) {start:.1f}–{end:.1f}s. rev={r['rev']}"'''

if "def tach_nen_anh" not in code:
    extra_tools = '''

@mcp.tool()
def tach_nen_anh(image_path: str, output_path: str = "") -> str:
    """Tách nền chủ thể thông minh (Background Removal 100% Offline) bằng RMBG-1.4.
    image_path: đường dẫn file ảnh trên máy. Trả về đường dẫn ảnh PNG trong suốt."""
    from engine.pipeline.matting import remove_background
    p = Path(image_path)
    if not p.exists():
        return f"File ảnh không tồn tại: {image_path}"
    out_p = Path(output_path) if output_path else None
    res = remove_background(p, out_p)
    return str(res)


@mcp.tool()
def tao_giong_doc(text: str, voice: str = "af_sarah", speed: float = 1.0, lang: str = "en-us") -> str:
    """Tạo giọng đọc thuyết minh (TTS 100% Offline) bằng Kokoro ONNX.
    text: đoạn văn bản cần đọc. voice: af_sarah | af_bella | am_michael | bf_alice...
    Trả về đường dẫn file âm thanh WAV trên máy."""
    from engine.pipeline.tts import generate_speech
    out = generate_speech(text, voice=voice, speed=speed, lang=lang)
    return str(out)


@mcp.tool()
def chinh_keyframe(project_id: str, image_id: str, motion_type: str = "zoom_in",
                   zoom_start: float = 1.0, zoom_end: float = 1.2,
                   focus_x: float = 0.5, focus_y: float = 0.5,
                   easing: str = "cubic") -> str:
    """Điều chỉnh chuyển động Ken Burns & Keyframe (Pan & Zoom, Easing, Focus point) cho ảnh trên timeline.
    motion_type: zoom_in | zoom_out | pan_left | pan_right | pan_up | pan_down | diagonal.
    focus_x, focus_y: điểm lấy nét chú ý (0.0 đến 1.0). easing: cubic | quad | linear."""
    _ensure_engine()
    plan = _req(f"/api/projects/{project_id}/plan")
    idx = next((i for i, it in enumerate(plan.get("images", [])) if it.get("id") == image_id), None)
    if idx is None:
        return f"Không tìm thấy ảnh {image_id} trên timeline."
    motion = {
        "type": motion_type,
        "zoom_start": zoom_start,
        "zoom_end": zoom_end,
        "focus": [focus_x, focus_y],
        "easing": easing,
    }
    r = _req(f"/api/projects/{project_id}/patch", {
        "ops": [{"op": "add" if "motion" not in plan["images"][idx] else "replace",
                 "path": f"/images/{idx}/motion", "value": motion}],
        "label": f"Chỉnh keyframe {image_id}"
    })
    return f"Đã áp dụng chuyển động {motion_type} cho {image_id} (zoom {zoom_start} -> {zoom_end}, focus [{focus_x}, {focus_y}]). rev={r['rev']}"


@mcp.tool()
def doi_phu_de(project_id: str, style: str = "highlight_word", color: str = "#FFFFFF",
               accent: str = "#FFBA19", size: float = 0.83, y: float = 0.62) -> str:
    """Tùy chỉnh định dạng phụ đề trên timeline (màu sắc, vị trí, kiểu hiển thị).
    style: highlight_word | plain | box. accent: màu chữ được nhấn. y: vị trí dọc 0..1 (mặc định 0.62)."""
    _ensure_engine()
    sub_val = {"enabled": True, "style": style, "color": color, "accent": accent, "size": size, "y": y}
    r = _req(f"/api/projects/{project_id}/patch", {
        "ops": [{"op": "replace", "path": "/subtitles", "value": sub_val}],
        "label": "Đổi phụ đề qua MCP"
    })
    return f"Đã cập nhật phụ đề: style={style}, color={color}, accent={accent}, size={size}, y={y}. rev={r['rev']}"
'''
    if old_chen_anh in code:
        code = code.replace(old_chen_anh, new_chen_anh + extra_tools, 1)
        print("Replaced chen_anh and added extra tools")
    else:
        # Fallback: chèn vào cuối file
        code = code + extra_tools
        print("Appended extra tools to end of file")

server_p.write_text(code, encoding="utf-8")
print("Updated mcp_server/server.py successfully!")
