---
name: hinton-style-hoat-anh-explainer
description: Phong cách dựng "Kiểu Bùi Hữu Thắng" của Hinton Media — dùng khi dựng/sửa video talking-head theo phong cách này trong Hinton Edit (template st_hoat_anh_explainer).
---

# Phong cách: Kiểu Bùi Hữu Thắng

Phong cách chuẩn Bùi Hữu Thắng · Hoạt ảnh & Đồ họa AI dày đặc x3 · Cắt gọt chuẩn Reels

## Video mẫu đã học
- Video giải thích có hoạt ảnh minh họa (Explainer Motion Graphics) — congnghe.mp4

## Quy tắc dựng (bắt buộc khi dùng phong cách này)
1. Nhịp cắt: GẮT — cắt sát lời, gần như không chừa khoảng nghỉ.
2. Zoom xen kẽ ở mỗi vết cắt: 100% ↔ 112%.
3. Điểm nhấn (chữ nhấn / zoom / chuyển cảnh): tối đa 1 lần mỗi 1.2 giây.
4. Phụ đề: bật, kiểu `highlight_word`, chữ #FFFFFF, từ khóa #00E5FF, vị trí 72% chiều cao, cỡ x0.9.
5. Chữ nhấn dùng hiệu ứng `scene_check`; SFX bật.
6. Chuyển cảnh: `whoosh_slide` có SFX.
7. Nhạc nền: tâm trạng `nang_dong`, âm lượng 0.14, tự hạ khi nói.
8. Màu (LUT): `none`. Kiểu chèn ảnh ưu tiên: `pip_card`, `leader_card`, `broll_full`.
9. Luôn giữ luật chung Hinton: hook 0–3 giây có con số/xung đột, ảnh phải khớp bối cảnh lời nói, không che mặt quá 3 giây.

## Cách dùng với Hinton Edit (MCP)
- Dựng video mới theo phong cách này: chọn template **Kiểu Bùi Hữu Thắng** (mã `st_hoat_anh_explainer`) khi Dựng bản nháp, hoặc bấm Dựng lại trong trình sửa.
- Qua Claude: gọi `xem_phong_cach("hoat_anh_explainer")` để xem số đo + ảnh khung mẫu, rồi `sua_doan` / `ap_dung_ke_hoach` theo các quy tắc trên.
- Khi người dùng góp ý phong cách (vd: "phụ đề to hơn", "cắt gắt hơn"), cập nhật bằng `cap_nhat_phong_cach`.
