# -*- coding: utf-8 -*-
"""Cập nhật tài liệu CLAUDE.md và skill/SKILL.md."""
from pathlib import Path

claude_p = Path(r"E:\HintonEdit\CLAUDE.md")
claude_text = claude_p.read_text(encoding="utf-8")

if "Bản 0.7.0" not in claude_text:
    new_release_note = '''
### Bản 0.7.0 (28/10/2026) — 4 Trụ cột Kiến trúc Concat (Offline 100% & Pro Compositor)
1. **Ken Burns & Keyframe Motion Engine (Remotion)**:
   - `HintonVideo.tsx` & `types.ts`: Bổ sung `computeMotion()` tính toán chuyển động 60fps mượt mà cho ảnh tĩnh.
   - Hỗ trợ các kiểu chuyển động: `zoom_in`, `zoom_out`, `pan_left`, `pan_right`, `pan_up`, `pan_down`, `diagonal`.
   - Hỗ trợ cấu hình `focus: [x, y]`, `zoom_start`, `zoom_end`, `pan_x`, `pan_y`, `rotate`, và các đường cong Easing (`cubic`, `quad`, `spring`).
   - Hỗ trợ mảng `keyframes` đa điểm thời gian để nội suy thuộc tính Transform & Opacity.

2. **Tách nền chủ thể thông minh (Local AI Matting - 100% Offline)**:
   - Module `engine/pipeline/matting.py`: Sử dụng model RMBG-1.4 Quantized ONNX (~42MB) chạy qua `onnxruntime` trên GPU/CPU máy chủ.
   - Hàm `remove_background()` bóc tách nền vật thể/chân dung tạo ảnh PNG trong suốt với feathering chống răng cưa.
   - Tích hợp tự động vào layout `cutout_sticker` và cung cấp tool MCP `tach_nen_anh`.

3. **Giọng đọc thuyết minh (TTS) 100% Offline qua Kokoro ONNX**:
   - Module `engine/pipeline/tts.py`: Tích hợp Kokoro-82M ONNX Runtime + soundfile.
   - Hàm `generate_speech()` đọc văn bản kịch bản thành giọng thuyết minh tự nhiên (giọng Mỹ, Anh... tốc độ tùy chỉnh) mà không cần internet hay token API.
   - Cung cấp tool MCP `tao_giong_doc`.

4. **Mở rộng điều khiển Timeline vi mô qua MCP Server**:
   - `mcp_server/server.py`: Bổ sung các tool `tach_nen_anh`, `tao_giong_doc`, `chinh_keyframe`, `doi_phu_de`.
   - Nâng cấp tool `chen_anh` với tham số `motion_type`, `zoom_start`, `zoom_end`, `focus_x`, `focus_y`, `easing`, `auto_cutout`.
'''
    claude_text = claude_text + "\n" + new_release_note
    claude_p.write_text(claude_text, encoding="utf-8")
    print("Updated CLAUDE.md with Release 0.7.0")

skill_p = Path(r"E:\HintonEdit\skill\SKILL.md")
skill_text = skill_p.read_text(encoding="utf-8")
if "tach_nen_anh" not in skill_text:
    skill_add = '''
## Công cụ mở rộng theo kiến trúc Concat
- `tach_nen_anh(image_path)`: Bóc nền ảnh tự động 100% offline bằng RMBG-1.4 ONNX.
- `tao_giong_doc(text, voice, speed)`: Đọc kịch bản thành file audio WAV offline bằng Kokoro ONNX.
- `chinh_keyframe(project_id, image_id, motion_type, zoom_start, zoom_end, focus_x, focus_y, easing)`: Gán chuyển động Ken Burns chuẩn điện ảnh vào ảnh trên timeline.
- `doi_phu_de(project_id, style, color, accent, size, y)`: Đổi màu và vị trí phụ đề tức thì trên timeline.
- `chen_anh(..., motion_type="zoom_in", auto_cutout=True)`: Chèn ảnh có kèm hiệu ứng chuyển động và tự động bóc nền.
'''
    skill_text = skill_text + "\n" + skill_add
    skill_p.write_text(skill_text, encoding="utf-8")
    print("Updated skill/SKILL.md")
