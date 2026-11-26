# -*- coding: utf-8 -*-
"""Thêm endpoint /api/projects/from-idea vào engine/api.py."""
import re
from pathlib import Path

api_p = Path(r"E:\HintonEdit\engine\api.py")
code = api_p.read_text(encoding="utf-8")

if "/api/projects/from-idea" not in code:
    snippet = '''

class IdeaReq(BaseModel):
    idea: str
    template: str = "dao_tao_nang_dong"
    voice: str = "af_sarah"
    speed: float = 1.0
    aspect: str = "9:16"


def _clean_dialogue(raw: str) -> str:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```[a-zA-Z]*\\n", "", raw)
        raw = re.sub(r"\\n```$", "", raw).strip()
    if raw.startswith("{") and raw.endswith("}"):
        try:
            data = json.loads(raw)
            if "dialogue" in data:
                return str(data["dialogue"])
            if "script" in data:
                return str(data["script"])
            return " ".join(str(v) for v in data.values() if isinstance(v, (str, int, float)))
        except Exception:
            pass
    raw = re.sub(r"\\[.*?\\]", "", raw)
    raw = re.sub(r"^(\\w+)\\s*:\\s*", "", raw, flags=re.MULTILINE)
    return raw.strip()


@app.post("/api/projects/from-idea")
def project_from_idea(req: IdeaReq):
    """Tạo video hoàn chỉnh chỉ từ 1 câu ý tưởng:
    AI Brain viết kịch bản -> Kokoro TTS đọc offline -> Whisper nghe chữ -> Tự dựng toàn bộ video!"""
    import datetime, uuid
    from gateway.brain import ollama
    from .pipeline.tts import generate_speech

    idea = req.idea.strip()
    if not idea:
        raise HTTPException(400, "Vui lòng nhập ý tưởng video.")

    system = (
        "Bạn là biên tập viên video ngắn hàng đầu của Hinton Media. "
        "Từ ý tưởng của người dùng, hãy viết một kịch bản nói tiếng Việt ngắn gọn (khoảng 25-40 giây đọc, 70-95 từ) "
        "chuẩn phong cách TikTok/Reels triệu view:\\n"
        "1. Hook (0-3 giây): Đánh trúng nỗi đau, con số bất ngờ hoặc cảnh báo mạnh mẽ.\\n"
        "2. Thân bài: 3 điểm mấu chốt ngắn gọn, súc tích, thực chiến.\\n"
        "3. Kết bài: Lời kêu gọi hành động ngắn.\\n"
        "QUAN TRỌNG: Chỉ trả về lời thoại tiếng Việt thuần túy để đọc thành tiếng, không chèn tiêu đề, "
        "không ghi [Cảnh 1], không ghi nhãn người nói."
    )
    user_prompt = f"Ý tưởng video: {idea}\\nPhong cách mong muốn: {req.template}"

    m = ollama.model()
    script = ""
    if m:
        try:
            raw = ollama._chat(m, system, user_prompt, timeout=30)
            script = _clean_dialogue(raw)
        except Exception as e:
            pass

    if not script or len(script) < 20:
        script = (
            f"Bạn có biết điều bí mật này về {idea}? "
            "Rất nhiều người đang làm sai cách mà không hề hay biết. "
            "Thứ nhất, thiếu một chiến lược rõ ràng ngay từ ngày đầu. "
            "Thứ hai, không tận dụng tự động hóa để tăng tốc độ. "
            "Và thứ ba, bỏ cuộc quá sớm trước khi thấy được kết quả. "
            "Hãy áp dụng ngay để tạo bước ngoặt mới. Đừng quên lưu lại video này nhé!"
        )

    pid = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6]
    d = pdir(pid)
    d.mkdir(parents=True, exist_ok=True)

    audio_path = d / "speech.wav"
    generate_speech(script, voice=req.voice, speed=req.speed, output_path=audio_path)

    dest = _voice_to_source(audio_path)
    title = idea[:40].replace("\\n", " ").strip()
    reg = _register(pid, dest, f"{title}.mp4", voice_only=True)

    return {"project": pid, "name": reg["name"], "script": script, "template": req.template, "aspect": req.aspect, **reg}
'''
    api_p.write_text(code + snippet, encoding="utf-8")
    print("Added /api/projects/from-idea to api.py")
else:
    print("Endpoint already exists in api.py")
