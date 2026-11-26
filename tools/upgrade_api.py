# -*- coding: utf-8 -*-
"""Thêm các API endpoint cho Tách nền AI và Tạo video từ Kịch bản TTS vào engine/api.py."""
from pathlib import Path

api_p = Path(r"E:\HintonEdit\engine\api.py")
code = api_p.read_text(encoding="utf-8")

# 1. Update version to 0.7.0
code = code.replace('version="0.6.0"', 'version="0.7.0"')

new_endpoints = '''

class ScriptReq(BaseModel):
    text: str
    voice: str = "af_sarah"
    speed: float = 1.0
    title: str = ""


@app.post("/api/projects/from-script")
def project_from_script(req: ScriptReq):
    """Tạo dự án mới từ kịch bản văn bản: đọc TTS offline -> tạo source.mp4 -> đăng ký dự án."""
    import uuid, datetime
    from .pipeline.tts import generate_speech
    pid = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6]
    d = pdir(pid)
    d.mkdir(parents=True, exist_ok=True)

    audio_path = d / "speech.wav"
    generate_speech(req.text, voice=req.voice, speed=req.speed, output_path=audio_path)

    dest = _voice_to_source(audio_path)
    title = (req.title or req.text[:30].strip() or "Video Kịch Bản").replace("\\n", " ")
    return _register(pid, dest, f"{title}.mp4", voice_only=True)


@app.get("/api/tts/voices")
def tts_voices():
    """Lấy danh sách các giọng TTS offline có sẵn."""
    from .pipeline.tts import list_voices
    try:
        return {"voices": list_voices()}
    except Exception as e:
        return {"voices": ["af_sarah", "af_bella", "am_michael", "am_adam"], "error": str(e)}


@app.post("/api/projects/{pid}/images/{img_id}/cutout")
def image_cutout(pid: str, img_id: str):
    """Tách nền AI offline cho ảnh trên timeline bằng RMBG-1.4."""
    from .pipeline.matting import remove_background
    plan = get_plan(pid)
    idx = next((i for i, it in enumerate(plan.get("images", [])) if it.get("id") == img_id), None)
    if idx is None:
        raise HTTPException(404, "Không tìm thấy ảnh trên timeline.")
    it = plan["images"][idx]
    url = it.get("url") or it.get("file")
    if not url:
        raise HTTPException(400, "Ảnh không có đường dẫn hợp lệ.")

    filename = Path(url).name
    img_path = pdir(pid) / "images" / filename
    if not img_path.exists():
        img_path = Path(url)
    if not img_path.exists():
        raise HTTPException(404, f"Không tìm thấy file ảnh gốc: {filename}")

    out_name = f"{img_path.stem}_cutout.png"
    out_path = pdir(pid) / "images" / out_name
    remove_background(img_path, out_path)

    new_url = f"/media/{pid}/images/{out_name}"
    it["url"] = new_url
    it["file"] = str(out_path)
    it["card"] = None
    if it.get("layout") in ("pip_card", "polaroid_drop"):
        it["layout"] = "cutout_sticker"

    store_plan(pid, plan)
    return {"status": "ok", "url": new_url, "layout": it["layout"]}
'''

if "/api/projects/from-script" not in code:
    code = code + "\n" + new_endpoints
    api_p.write_text(code, encoding="utf-8")
    print("Added new endpoints to engine/api.py")
else:
    print("Endpoints already exist in engine/api.py")
