# -*- coding: utf-8 -*-
from pathlib import Path

server_p = Path(r"E:\HintonEdit\mcp_server\server.py")
code = server_p.read_text(encoding="utf-8")

if "def tao_video_tu_kich_ban" not in code:
    tool_code = '''

@mcp.tool()
def tao_video_tu_kich_ban(kich_ban: str, tieu_de: str = "", giong_doc: str = "af_sarah",
                          template: str = "dao_tao_nang_dong", aspect: str = "9:16") -> str:
    """Tạo toàn bộ video từ kịch bản văn bản (chỉ cần chat yêu cầu):
    Hệ thống sẽ tự đọc TTS offline bằng Kokoro -> tạo video -> Whisper nghe chữ -> tự dựng timeline hoàn chỉnh.
    kich_ban: nội dung kịch bản văn bản cần làm video.
    giong_doc: af_sarah | af_bella | am_michael | am_adam | bf_alice...
    template: dao_tao_nang_dong | bds_sang_trong | review_ban_hang | ca_nhan_truyen_cam_hung | toi_gian | hinton_reels.
    aspect: 9:16 | 16:9 | 1:1 | 4:5."""
    _ensure_engine()
    r = _req("/api/projects/from-script", {
        "text": kich_ban,
        "title": tieu_de,
        "voice": giong_doc,
        "speed": 1.0,
    })
    pid = r["project"]
    _req(f"/api/projects/{pid}/analyze", {
        "template": template,
        "outputs": [{"aspect": aspect, "fill": "crop"}],
        "mode": "agent"
    })
    s = _wait(pid, "analyze")
    if s.get("status") != "xong":
        return f"Dự án {pid}: {s.get('message')} {s.get('error', '')}"
    return json.dumps({
        "project_id": pid,
        "ten": r.get("name"),
        "thong_tin": r.get("info"),
        "ghi_chu": "Video đã được dựng tự động hoàn tất từ kịch bản và đang mở trong app! Gọi xem_truoc để kiểm tra."
    }, ensure_ascii=False)
'''
    server_p.write_text(code + tool_code, encoding="utf-8")
    print("Added tao_video_tu_kich_ban to server.py")
else:
    print("Already exists")
