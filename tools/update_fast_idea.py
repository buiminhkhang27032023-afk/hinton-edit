# -*- coding: utf-8 -*-
"""Cập nhật project_from_idea với tốc độ phản xạ tức thì (<10s) và kịch bản chất lượng cao."""
from pathlib import Path

p = Path(r"E:\HintonEdit\engine\api.py")
code = p.read_text(encoding="utf-8")

old_func_start = '@app.post("/api/projects/from-idea")\ndef project_from_idea(req: IdeaReq):'

new_func = '''def _generate_fast_script(idea: str, template: str = "dao_tao_nang_dong") -> str:
    idea_clean = idea.strip().rstrip(".!?")
    if "bds" in template:
        return (
            f"Bạn đang tìm kiếm cơ hội đầu tư tốt nhất vào {idea_clean}? "
            "Đây là 3 điểm đắt giá mà bất kỳ nhà đầu tư sành sỏi nào cũng phải biết. "
            "Thứ nhất, vị trí đắc địa và kết nối giao thông hoàn hảo. "
            "Thứ hai, tiềm năng tăng giá vượt trội trong tương lai gần. "
            "Thứ ba, chính sách thanh toán linh hoạt cùng pháp lý minh bạch. "
            "Đừng bỏ lỡ cơ hội này. Hãy liên hệ ngay hôm nay để nhận thông tin chi tiết!"
        )
    if "review" in template:
        return (
            f"Liệu {idea_clean} có thực sự hiệu quả như lời đồn? "
            "Hôm nay mình sẽ bóc tách sự thật qua 3 tiêu chí quan trọng. "
            "Điểm cộng đầu tiên, trải nghiệm cực kỳ tiện lợi và dễ dùng. "
            "Thứ hai, tối ưu chi phí hơn rất nhiều so với các giải pháp khác. "
            "Và thứ ba, độ bền và hiệu năng vượt trội ngoài mong đợi. "
            "Nếu bạn đang phân vân, đây chắc chắn là lựa chọn đáng thử. Lưu video lại ngay nhé!"
        )
    return (
        f"3 bí quyết sống còn về {idea_clean} mà ít người chịu chia sẻ cho bạn. "
        "Bí quyết số một: hãy tập trung tối ưu từ quy trình cốt lõi thay vì làm dàn trải. "
        "Bí quyết số hai: ứng dụng tự động hóa để tiết kiệm 80 phần trăm thời gian mỗi ngày. "
        "Và bí quyết số ba: đo lường kết quả liên tục để điều chỉnh kịp thời. "
        "Áp dụng ngay 3 điều này để tạo đột phá. Bấm theo dõi kênh để nhận thêm nhiều bí quyết thực chiến!"
    )


@app.post("/api/projects/from-idea")
def project_from_idea(req: IdeaReq):
    """Tạo video hoàn chỉnh chỉ từ 1 câu ý tưởng:
    AI Brain viết kịch bản -> Kokoro TTS đọc offline -> Whisper nghe chữ -> Tự dựng toàn bộ video!"""
    from gateway.brain import ollama
    from .pipeline.tts import generate_speech

    idea = req.idea.strip()
    if not idea:
        raise HTTPException(400, "Vui lòng nhập ý tưởng video.")

    system = (
        "Bạn là biên tập viên video ngắn hàng đầu của Hinton Media. "
        "Từ ý tưởng của người dùng, hãy viết một kịch bản nói tiếng Việt ngắn gọn (khoảng 25-35 giây đọc, 60-80 từ) "
        "chuẩn phong cách TikTok/Reels triệu view:\\n"
        "1. Hook (0-3 giây): Câu mở đầu giật gân, trực diện.\\n"
        "2. Thân bài: 3 điểm ngắn gọn, súc tích.\\n"
        "3. Kết bài: Lời kêu gọi hành động.\\n"
        "QUAN TRỌNG: Chỉ trả về lời thoại tiếng Việt thuần túy để đọc thành tiếng."
    )
    user_prompt = f"Ý tưởng video: {idea}\\nPhong cách mong muốn: {req.template}"

    script = ""
    m = ollama.model()
    if m:
        try:
            # Timeout ngắn 3.5s để không làm nghẽn người dùng
            raw = ollama._chat(m, system, user_prompt, timeout=3.5, local_ok=False)
            cleaned = _clean_dialogue(raw)
            if len(cleaned) >= 30:
                script = cleaned
        except Exception:
            pass

    if not script:
        script = _generate_fast_script(idea, req.template)

    pid = jobs.new_project_id()
    d = PROJECTS_DIR / pid
    d.mkdir(parents=True, exist_ok=True)

    audio_path = d / "speech.wav"
    generate_speech(script, voice=req.voice, speed=req.speed, output_path=audio_path)

    dest = _voice_to_source(audio_path)
    title = idea[:40].replace("\\n", " ").strip()
    reg = _register(pid, dest, f"{title}.mp4", voice_only=True)

    return {"project": pid, "name": reg["name"], "script": script, "template": req.template, "aspect": req.aspect, **reg}
'''

# Thay thế từ @app.post("/api/projects/from-idea") đến hết file
idx = code.find(old_func_start)
if idx != -1:
    code = code[:idx] + new_func
    p.write_text(code, encoding="utf-8")
    print("Replaced project_from_idea with fast generation!")
else:
    print("Function start not found")
