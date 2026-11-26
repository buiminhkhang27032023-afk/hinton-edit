# 📖 CẨM NANG TOÀN BỘ TÍNH NĂNG HỆ THỐNG HINTON EDIT (FULL MANUAL & BACKUP)

*Phiên bản hệ thống:* **HintonEdit v0.8.6 Studio Pro**  
*Kiến trúc:* Backend Python FastAPI + Frontend React 18 / Vite / Remotion Video Engine  
*Mục đích:* Tài liệu ghi nhớ và sao lưu toàn diện mọi chức năng, thuật toán và công nghệ của phần mềm HintonEdit.

---

## 📑 MỤC LỤC CHI TIẾT

1. [Tổng quan Kiến trúc Hệ thống](#1-tổng-quan-kiến-trúc-hệ-thống)
2. [Pipeline Xử Lý Video Tự Động Từ File Thô](#2-pipeline-xử-lý-video-tự-động-từ-file-thô)
3. [Bộ Não Đạo Diễn AI (AI Director & Script Brain)](#3-bộ-não-đạo-diễn-ai-ai-director--script-brain)
4. [Hệ Thống Cảnh Đồ Họa Động (Motion Graphics / SceneFx)](#4-hệ-thống-cảnh-đồ-họa-động-motion-graphics--scenefx)
5. [Hệ Thống Phụ Đề Động & Kiểu Chữ (Subtitles Engine)](#5-hệ-thống-phụ-đề-động--kiểu-chữ-subtitles-engine)
6. [Quản Lý Hình Ảnh, B-Roll & Tia Dẫn Chỉ Tương Tác](#6-quản-lý-hình-ảnh-b-roll--tia-dẫn-chỉ-tương-tác)
7. [Hệ Thống Âm Thanh, Nhạc Nền & SFX Đồng Bộ](#7-hệ-thống-âm-thanh-nhạc-nền--sfx-đồng-bộ)
8. [Bộ Phong Cách (Presets) & Tính Năng Học Phong Cách (Style Learner)](#8-bộ-phong-cách-presets--tính-năng-học-phong-cách-style-learner)
9. [Giao Diện Trình Dựng Studio (Editor & Multi-lane Timeline)](#9-giao-diện-trình-dựng-studio-editor--multi-lane-timeline)
10. [Trợ Lý AI Đồng Hành & Điều Khiển Bằng Giọng Nói (Live Voice AI)](#10-trợ-lý-ai-đồng-hành--điều-khiển-bằng-giọng-nói-live-voice-ai)
11. [Tính Năng Dựng Lại Bản Nháp & Rút Gọn (Rebuild & Condense)](#11-tính-năng-dựng-lại-bản-nháp--rút-gọn-rebuild--condense)
12. [Xuất Bản Video Đa Nền Tảng & Tự Động Sinh Caption/Hashtags](#12-xuất-bản-video-đa-nền-tảng--tự-động-sinh-captionhashtags)
13. [Bảng Phím Tắt Tiêu Chuẩn (Studio Shortcuts)](#13-bảng-phím-tắt-tiêu-chuẩn-studio-shortcuts)
14. [Cấu Trúc Tệp Dự Án Chuẩn (`plan.json`)](#14-cấu-trúc-tệp-dự-án-chuẩn-planjson)

---

## 1. TỔNG QUAN KIẾN TRÚC HỆ THỐNG

HintonEdit được thiết kế theo mô hình **AI-Native Video Editor**, tối ưu hóa riêng cho video ngắn (Reels, TikTok, Shorts) và video giải thích (Explainer Video):

```
┌────────────────────────────────────────────────────────────────────────┐
│                          HINTON EDIT PLATFORM                          │
├──────────────────────────────────┬─────────────────────────────────────┤
│      BACKEND (Python FastAPI)    │     FRONTEND (React + Remotion)     │
│ - Faster-Whisper / VAD Speech    │ - Stage Canvas 60 FPS Player        │
│ - Multi-take & Filler Trimmer    │ - Multi-lane Timeline Tracker       │
│ - Beat Detection (librosa/numpy) │ - Inspector Properties Editor       │
│ - AI Brain (Ollama/Gemini/Local) │ - Voice Chat (Web Speech API)       │
│ - Fast Rules AI Engine (<0.05s)  │ - Zero-lag Dragging Engine (rAF)    │
│ - Stock & AI Illustration Engine │ - Style Manager & Preset Switcher   │
│ - Remotion SSR Multi-thread GPU  │ - Social Caption & Export Manager   │
└──────────────────────────────────┴─────────────────────────────────────┘
```

- **Backend:** Chạy ngầm tại `http://127.0.0.1:8765`, cung cấp API RESTful quản lý dự án, xử lý audio, cắt video thô và chạy các tác vụ AI nền.
- **Frontend / Renderer:** Đặt tại `E:\HintonEdit\renderer`, đóng gói bundle chạy trên trình duyệt với Remotion Player độ trễ cực thấp.
- **Tệp dữ liệu trung tâm:** Mỗi video là một thư mục trong `E:\HintonEdit\projects\<project_id>`, lưu trữ toàn bộ trạng thái chỉnh sửa trong tệp JSON duy nhất `plan.json`.

---

## 2. PIPELINE XỬ LÝ VIDEO TỰ ĐỘNG TỪ FILE THÔ

Khi người dùng thả một video thô (từ điện thoại hoặc máy quay) vào HintonEdit, quy trình tự động 7 bước được kích hoạt:

```
[Video Thô] ──> [Tách Audio] ──> [Whisper Transcribe] ──> [Cắt Khoảng Lặng & Lặp] ──> [Lọc Đúp Quay] ──> [Denoise] ──> [Sinh Bản Nháp]
```

1. **Trích xuất âm thanh (Audio Extraction):** Sử dụng FFmpeg tách âm thanh chuẩn 16kHz Mono tối ưu cho nhận dạng tiếng nói.
2. **Nhận dạng lời thoại từng từ (Faster-Whisper):**
   - Chuyển thể giọng nói tiếng Việt thành văn bản với mốc thời gian từng từ chính xác đến từng mili-giây (`word-level timestamps`).
   - Sử dụng mô hình `large-v3` hoặc `medium` tối ưu trên GPU Nvidia CUDA.
3. **Cắt khoảng lặng tự động (Silence Removal):**
   - Thuật toán VAD (Voice Activity Detection) phát hiện khoảng ngắt nghỉ hơi dài quá 0.5s và tự động cắt bỏ, tạo nhịp nói cuốn hút (Jump cut).
4. **Cắt câu nói lặp & tiếng đệm (Filler Words Cutting):**
   - Tự động nhận diện và loại bỏ các từ vô nghĩa: *ờ, ừm, à, kiểu như, thì là mà...*
5. **Nhận diện đúp quay tốt nhất (Multi-take Detection - `takes.py`):**
   - Nếu người nói quay hỏng một câu và nói lại câu đó 2-3 lần, thuật toán so khớp ngữ nghĩa tự động phát hiện các lần quay thử và **chỉ giữ lại đúp quay hoàn chỉnh cuối cùng**.
6. **Lọc ồn giọng nói (Speech Denoise):**
   - Bộ lọc tạp âm thông minh khử tiếng quạt gió, tiếng ồn môi trường, làm trong trẻo giọng nói.
7. **Bảo tồn đồng bộ hình - tiếng:**
   - Tạo danh sách các phân đoạn giữ lại (`keeps`), tự động map thời gian gốc sang dòng thời gian chỉnh sửa mà không bao giờ bị lệch tiếng (audio drift).

---

## 3. BỘ NÃO ĐẠO DIỄN AI (AI DIRECTOR & SCRIPT BRAIN)

Hệ thống AI Brain (`plan.py`, `muse.py`, `autoscene.py`) tự động đọc kịch bản văn bản để biên tập như một đạo diễn chuyên nghiệp:

### 3.1. Hook 3 Giây Đầu Giữ Chân Người Xem (Viral Hook)
- Tự động phân tích câu mở đầu của video để tạo **Hook Title** kích thước lớn.
- Bố trí ở vị trí an toàn $y = 0.16$ - $0.18$ ngay trên đầu người nói.
- Hỗ trợ định dạng `intro_card` (thẻ mở đầu phong cách Tạp chí / Bùi Hữu Thắng) làm sáng bừng 3 giây đầu tiên.

### 3.2. Từ Khóa Nhấn Nổi Bật (Keyword Highlights)
- Tự động lọc ra 15–20 từ khóa "đắt giá" nhất trong bài nói (con số, danh từ riêng, thuật ngữ đòn bẩy, giá tiền, kết quả).
- Tự động gán hiệu ứng nhảy chữ (`pop_big`, `keyword_jump`, `bounce`) và âm thanh `pop.mp3` khớp đúng tích tắc người nói phát âm.

### 3.3. Tự Động Chia Nhịp Âm Nhạc (Musical Beat Sync - `beats.py`)
- Thuật toán phân tích phổ âm thanh của bài nhạc nền được chọn để dò tìm các điểm rơi nhịp (Beats & Drops).
- Tự động căn chỉnh các chuyển cảnh hình ảnh và hiệu ứng VFX rơi đúng vào nhịp trống, tạo cảm giác chuyên nghiệp, đã mắt đã tai.

### 3.4. Trí Tuệ Rút Gọn Kịch Bản (Condense Engine)
- Khả năng đọc toàn bộ bài nói dài (5–10 phút) và tóm tắt theo mục tiêu thời lượng:
  - Rút gọn tự động (`auto`)
  - Ép chuẩn video ngắn 60 giây (`~60s`)
  - Bản sâu 90 giây (`~90s`)
  - Video đào tạo 3 phút (`~180s`)
- Chỉ cắt bỏ phần thừa lan man, giữ nguyên $100\%$ các ý nghĩa cốt lõi.

---

## 4. HỆ THỐNG CẢNH ĐỒ HỌA ĐỘNG (MOTION GRAPHICS / SCENEFX)

HintonEdit sở hữu bộ thư viện Cảnh đồ họa che phủ hoặc lơ lửng đồng bộ với giọng nói, được xây dựng hoàn toàn bằng mã nguồn Remotion SVG động:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   HỆ THỐNG CẢNH ĐỒ HỌA (SCENEFX)                       │
├───────────────────┬────────────────────────────────────────────────────┤
│ scene_compare     │ So sánh Trước vs Nay (Gạch bỏ phương án cũ)        │
│ scene_strike      │ Liệt kê sai lầm & Kẻ đường gạch đỏ quyết liệt      │
│ scene_crm         │ Hub trung tâm CRM đa kênh kết nối MXH vệ tinh      │
│ scene_modules     │ Kiến trúc Mô-đun phần mềm / Khối giải pháp         │
│ scene_pipeline    │ Dây chuyền quy trình vận hành tự động theo bước    │
│ scene_funnel      │ Phễu chuyển đổi dữ liệu phân tầng doanh nghiệp     │
│ scene_number      │ Con số nhảy tự động (Count-up) từ 0 đến giá trị    │
│ scene_terminal    │ Cửa sổ dòng lệnh code AI phong cách Hacker/SaaS    │
│ scene_check       │ Bảng cam kết với dấu tick xanh vinh danh           │
│ scene_cta         │ Kêu gọi hành động Inbox / Mua hàng cuối video      │
│ scene_grid        │ Lưới thông số so sánh kỹ thuật nhiều chiều         │
│ scene_dossier     │ Phong cách Hồ sơ giải mật trinh thám               │
└───────────────────┴────────────────────────────────────────────────────┘
```

### 4.1. Bộ Giao Diện Cảnh (Scene Themes)
Hệ thống cho phép đổi toàn bộ màu sắc, bóng mờ, viền và phông chữ của Cảnh chỉ với 1 click:
1. **Công nghệ SaaS & AI (`tech_saas`):** Nền Deep Space xanh đen huyền bí (`#071526`), viền Cyan Neon rực rỡ (`#00E5FF`), phông chữ kỹ thuật số `JetBrains Mono`.
2. **Hinton Reels Triệu View (`hinton_reels`):** Nền Đen mun lịch lãm (`#141118`), điểm nhấn Vàng hổ phách (`#FFC400`), phông chữ `Phudu`.
3. **Bất Động Sản Cao Cấp (`realestate`):** Nền Ngọc bích sẫm (`#0E4238`), điểm nhấn Vàng kim vương giả & Ngọc sáng.
4. **Hồ Sơ Điều Tra (`dossier`):** Nền Đen nhám trinh thám, điểm nhấn Vàng dạ quang & Đỏ mật.
5. **Editorial Tạp Chí (`editorial`):** Nền tối sâu, phông chữ có chân sang trọng `Playfair Display`.
6. **Tối Giản Chuyên Gia (`minimal`):** Nền Xám than & Bạc thanh lịch, phông chữ `Be Vietnam Pro`.
7. **Kính Mờ Hiện Đại (`glass`):** Hiệu ứng làm mờ nền kính thủy tinh bóng bẩy.

### 4.2. Cơ Chế Hiển Thị Khung Người Nói (PiP & Trọng Tâm An Toàn)
- Khi cảnh đồ họa kích hoạt: Video người nói tự động thu nhỏ mượt mà thành khung bo tròn ở góc trên bên trái (Picture-in-Picture) với viền phát sáng neon.
- Toàn bộ khối đồ họa được tự động căn vào trọng tâm vùng nhìn bên dưới ($y = 0.5$).
- Thiết lập vùng đệm đáy an toàn `paddingBottom: 12%`, đảm bảo không bao giờ bị nút bấm hoặc thanh caption của TikTok/Reels che khuất.

---

## 5. HỆ THỐNG PHỤ ĐỀ ĐỘNG & KIỂU CHỮ (SUBTITLES ENGINE)

HintonEdit cung cấp giải pháp phụ đề chuẩn mực cho video dọc:

### 5.1. Các Kiểu Hiển Thị Phụ Đề
- **`keyword_big`:** Từ khóa quan trọng phóng to đột phá, đổi màu neon bắt mắt khi đọc đến.
- **`word_by_word`:** Từng chữ xuất hiện theo đúng tốc độ phát âm (chuẩn phong cách Alex Hormozi).
- **`karaoke`:** Dòng chữ chạy đổi màu phát sáng lướt qua từng từ ngữ.
- **`subtitle_box`:** Hộp nền mờ sang trọng phía sau chữ, giúp phụ đề đọc rõ ràng trên mọi cảnh quay phức tạp.
- **`phrase`:** Cụm 3–4 từ ngắn gọn đổi theo nhịp thở của người nói.

### 5.2. Kho Phông Chữ Việt Hóa Bản Quyền Tích Hợp
- **Phudu (Black / ExtraBold / SemiBold):** Phông chữ hình học mạnh mẽ, nhận diện thương hiệu số 1 cho video viral.
- **Be Vietnam Pro:** Phông chữ hiện đại, thanh thoát, hiển thị hoàn hảo dấu câu tiếng Việt.
- **Playfair Display (Regular / Italic):** Phông chữ có chân quý tộc, chuẩn Editorial và sang trọng.
- **JetBrains Mono:** Phông chữ lập trình viên góc cạnh, chuẩn công nghệ AI và dữ liệu.
- **iCiel Crocante:** Phông chữ 3D hoạt hình đậm chất giải trí và thu hút.

### 5.3. Khả Năng Tùy Chỉnh Toàn Diện
- Đổi màu chữ chính, màu điểm nhấn neon, kích cỡ chữ ($0.5\times$ đến $2.5\times$).
- Di chuyển vị trí trục Y trực tiếp trên màn hình xem trước.
- Khóa vị trí phụ đề (`locked: true`) để tránh bị dịch chuyển nhầm khi chỉnh sửa.

---

## 6. QUẢN LÝ HÌNH ẢNH, B-ROLL & TIA DẪN CHỈ TƯƠNG TÁC

### 6.1. Đa Dạng Bố Cục Chèn Ảnh & Video B-Roll
- **`broll_full`:** Phủ kín toàn bộ màn hình, chèn video hoặc hình ảnh minh họa đè lên người nói với hiệu ứng zoom nhẹ (Ken Burns).
- **`card`:** Thẻ hình ảnh bo góc nổi bật kèm bóng đổ 3D lơ lửng trên màn hình.
- **`pip`:** Thu nhỏ góc cạnh hiển thị tài liệu chứng minh.
- **`leader_card`:** Thẻ thông tin nối với chủ thể bằng tia sáng phát quang.

### 6.2. Công Nghệ Tia Chỉ Dẫn Thông Minh (`pointing_showcase`)
- **Khái niệm:** Khi người nói giơ tay chỉ vào khoảng không, hệ thống tự động bắn ra một tia laser cong phát quang nối từ ngón tay người nói đến bảng giao diện hệ thống.
- **Chốt kéo trực quan (`🎯 Kéo chấm chỉ`):**
  - Cho phép người dùng bấm và kéo trực tiếp điểm mút của tia sáng trên màn hình xem trước để ghim chính xác vào đầu ngón tay, mắt hoặc sản phẩm của nhân vật.
  - Tọa độ được lưu tự động dạng tỉ lệ phần trăm $(target\_x, target\_y)$, đảm bảo chuẩn xác trên mọi kích thước màn hình.

### 6.3. Tách Nền Nhân Vật AI (AI Cutout / Text-Behind-Head)
- Tự động tách lớp nhân vật khỏi hậu cảnh (Human Matting).
- Cho phép chèn chữ hoặc hoạt ảnh đồ họa **nằm xuyên qua phía sau đầu người nói**, tạo chiều sâu điện ảnh 3D cho video.

### 6.4. Tìm Kiếm Stock & Sinh Ảnh AI Tự Động
- Tích hợp tìm kiếm ảnh bản quyền chất lượng cao từ Pexels / Unsplash.
- Tự động đọc nội dung câu thoại để viết prompt và sinh ảnh minh họa bằng AI khi trong dự án chưa có sẵn ảnh.

---

## 7. HỆ THỐNG ÂM THANH, NHẠC NỀN & SFX ĐỒNG BỘ

### 7.1. Nhạc Nền Tự Động Phân Theo Mood (BGM)
- Thư viện nhạc nền bản quyền đa dạng phong cách:
  - *Sôi động / Trẻ trung / Trend TikTok*
  - *Truyền cảm hứng / Doanh nhân / Động lực*
  - *Kịch tính / Điện ảnh / Kể chuyện*
  - *Công nghệ / SaaS / Cyber Blueprint*
  - *Thư giãn / Trầm lắng / Podcast*

### 7.2. Hạ Âm Nhạc Tự Động Khi Nói (Audio Ducking)
- Khi phát hiện có tiếng người nói: Âm lượng nhạc nền tự động giảm xuống $15-20\%$ để làm nổi bật giọng nói của diễn giả.
- Khi người nói ngắt câu hoặc có khoảng lặng: Nhạc nền tự động dâng lên mượt mà (Fade in/out tự nhiên), giữ nhịp hào hứng cho video.

### 7.3. Thư Viện Hiệu Ứng Âm Thanh SFX Khớp Nhịp
- Hơn 100+ file âm thanh SFX được gán tự động chuẩn xác đến từng frame:
  - `pop.mp3` / `pop_subtle.mp3`: Nổ nhẹ khi chữ nhấn hoặc icon xuất hiện.
  - `whoosh.mp3` / `fast_whoosh.mp3`: Tiếng vút gió khi thẻ hoạt ảnh hoặc chuyển cảnh lướt qua.
  - `ding.mp3` / `chime.mp3`: Tiếng chuông khi giải pháp hoặc con số hoàn thành.
  - `camera_shutter.mp3`: Tiếng bấm máy ảnh khi chụp hình minh họa.
  - `keyboard_tap.mp3`: Tiếng gõ phím lách cách khi giao diện code terminal hoạt động.
  - `glitch.mp3` / `impact.mp3`: Tiếng nổ trầm khi nêu ra sai lầm hoặc chuyển biến lớn.

---

## 8. BỘ PHONG CÁCH (PRESETS) & TÍNH NĂNG HỌC PHONG CÁCH (STYLE LEARNER)

### 8.1. Danh Mục Các Presets Nổi Tiếng
1. **Kiểu Bùi Hữu Thắng (Viral Infographic & SaaS):**
   - Mật độ hoạt ảnh dày đặc ($\ge 5-11$ cảnh).
   - Sử dụng thẻ So sánh Trước vs Giờ, mô hình CRM, kiến trúc mô-đun, phễu data.
   - Nền Cyber xanh đen, chữ vàng kim hoặc xanh neon, hook mở đầu dạng thẻ tạp chí sang trọng.
2. **Hinton Reels Triệu View:** Phong cách video viral đen mun, điểm nhấn vàng cam hổ phách, chữ nhảy giật nảy.
3. **Bold kiểu Alex Hormozi:** Chữ cực lớn giữa ngực, nhảy từng chữ một, màu vàng neon, icon hoạt hình sống động.
4. **Điện ảnh kiểu Johnny Harris & Noske:** Bản đồ trôi dạt, hiệu ứng hồ sơ mật, màu sắc ám vàng cổ điển, hạt phim bụi (film grain).
5. **Tối giản kiểu Ali Abdaal:** Tông màu pastel nhẹ nhàng, nền sạch sẽ, chữ Be Vietnam Pro thanh lịch.
6. **Bất Động Sản Cao Cấp:** Tông màu ngọc bích sang trọng, viền vàng gold lấp lánh, làm nổi bật không gian biệt thự.

### 8.2. Tính Năng "Học Phong Cách" Độc Quyền (Style Learner - `stylelearn.py`)
- Người dùng chỉ cần tải lên:
  - 1 video mẫu yêu thích trên mạng, HOẶC
  - Tệp zip kịch bản từ OpusClip (`.zip`).
- Thuật toán AI của HintonEdit sẽ:
  - Tự động bóc tách font chữ, bảng màu nhấn, cách bố trí phụ đề.
  - Học cách tác giả đó phân bổ hoạt ảnh và hiệu ứng.
  - Tự động tạo ra một **Preset người dùng mới** mang tên người đó để áp dụng cho mọi video sau này!

---

## 9. GIAO DIỆN TRÌNH DỰNG STUDIO (EDITOR & MULTI-LANE TIMELINE)

### 9.1. Màn Hình Xem Trước Trực Quan (Stage Canvas)
- Chạy trên lõi Remotion Player đạt tốc độ mượt mà **60 FPS**.
- Hiển thị đầy đủ thước đo an toàn:
  - **Khung an toàn TikTok / Reels (`safe`):** Vùng đỏ mờ cảnh báo các khu vực bị che bởi nút Like, Comment, Share và Caption.
  - **Khung nhận diện khuôn mặt (`face-safe-box`):** Tự động phát hiện vị trí khuôn mặt người nói bằng AI; nếu người dùng kéo một thẻ đồ họa đè lên mặt, viền sẽ đổi màu đỏ cảnh báo va chạm (`tag-collision`).

### 9.2. Công Nghệ Kéo Thả Siêu Tốc 60 FPS (Zero-Lag Dragging Engine)
- **Hàm `clonePlanForDrag`:** Thay thế `structuredClone` cũ (vốn sao chép 10.000 đối tượng gây lag), chỉ sao chép nông đúng phần tử đang cầm kéo, giảm thời gian tính toán từ 10ms xuống **$< 0.005$ mili-giây**.
- **Khóa nhịp khung hình bằng `requestAnimationFrame` (rAF):** Đồng bộ hóa hoàn hảo với tần số quét của màn hình (VSYNC 60Hz/120Hz) trên cả màn hình xem trước và dòng thời gian, triệt tiêu $100\%$ tình trạng giật cục hay trễ chuột.
- **Khung chọn thông minh (Smart Bounding Box):** Ôm sát chiều cao thực tế của khối nội dung đồ họa, không bị phóng đại quá khổ.

### 9.3. Dòng Thời Gian Đa Lớp Chuyên Nghiệp (Multi-Lane Timeline)
Bao gồm 6 làn riêng biệt xếp tầng lớp từ trên xuống dưới:
1. **Làn Video chính:** Hiển thị thumbnail từng giây của video, cho phép cắt lát (Split), kéo co giãn điểm đầu/điểm cuối.
2. **Làn Ảnh & B-Roll:** Quản lý vị trí xuất hiện của hình ảnh và clip chèn.
3. **Làn Chữ Nhấn & Cảnh Hoạt Ảnh:** Quản lý từ khóa, tiêu đề và toàn bộ các thẻ đồ họa chuyển động.
4. **Làn Hiệu Ứng Hình Ảnh (VFX):** Quản lý Flash, Rung lắc, Glitch, Thu phóng.
5. **Làn Âm Thanh Hiệu Ứng (SFX):** Quản lý âm thanh tiếng nổ, vút gió, chuông reo.
6. **Làn Nhạc Nền (Music):** Quản lý bài nhạc, vị trí bắt đầu và điều chỉnh âm lượng.

### 9.4. Dòng Lời Thoại Tương Tác (Interactive Transcript)
- Đọc kịch bản từng từ; bấm vào bất kỳ từ nào thì video lập tức nhảy tới đúng khoảnh khắc đó.
- Chọn một cụm từ để bấm: **Cắt bỏ khỏi video**, **Đổi thành Chữ nhấn lớn**, hoặc **Tạo Cảnh đồ họa tức thì**.

### 9.5. Hệ Thống Lịch Sử Phiên Bản & Hoàn Tác Vô Hạn (Undo / Redo & Snapshots)
- Hỗ trợ hoàn tác (`Ctrl + Z`) và làm lại (`Ctrl + Y`) không giới hạn số bước.
- Mỗi lần người dùng bấm "Dựng lại" hoặc thực hiện chỉnh sửa lớn, hệ thống tự động lưu một bản sao lưu (Snapshot) vào tab **Phiên bản**, cho phép quay lại bản cũ bất cứ lúc nào.

---

## 10. TRỢ LÝ AI ĐỒNG HÀNH & ĐIỀU KHIỂN BẰNG GIỌNG NÓI (LIVE VOICE AI)

### 10.1. Khung Trò Chuyện Điều Khiển Ngôn Ngữ Tự Nhiên
- Không cần mò mẫm hàng chục menu phức tạp, người dùng chỉ cần yêu cầu bằng tiếng Việt tự nhiên:
  - *"Đổi màu chữ sang xanh neon"*
  - *"Cho nhiều hoạt ảnh lên"*
  - *"Cắt bớt đoạn mở đầu 5 giây"*
  - *"Chèn mô hình CRM ở đoạn nói về đa kênh"*
  - *"Đổi nền sang phong cách Bùi Hữu Thắng"*
- Hệ thống tự động phân tích ý định và thực hiện bản vá (`JSON Patch`) trực tiếp vào dự án.

### 10.2. Nút "Nói Trực Tiếp" (Live Microphone Speech-to-Text)
- Tích hợp trực tiếp Web Speech API tiếng Việt.
- Bấm nút 🎤 và nói bằng giọng nói bình thường $\rightarrow$ AI nhận diện từ ngữ $\rightarrow$ Tự động gửi lệnh và áp dụng vào video chỉ sau **0.05 giây**!

### 10.3. Bộ 40+ Luật AI Siêu Tốc Xử Lý Tức Thì (`aiedit.py`)
- Tích hợp bộ quy tắc xử lý cực nhanh các mẫu câu khẩu ngữ phổ biến của người Việt, loại bỏ hoàn toàn độ trễ mạng khi dùng mô hình ngôn ngữ lớn.

---

## 11. TÍNH NĂNG DỰNG LẠI BẢN NHÁP & RÚT GỌN (REBUILD & CONDENSE)

Khi bấm nút **"Dựng lại"** trên thanh công cụ:
- **Đổi phong cách tức thì:** Chuyển đổi toàn bộ video từ phong cách này sang phong cách khác (ví dụ: từ Bất động sản sang Bùi Hữu Thắng) mà không cần làm lại từ đầu.
- **Tùy chọn chế độ nội dung:**
  - *Giữ nguyên nội dung:* Giữ trọn vẹn câu chuyện, chỉ cắt ừm/à và lặp từ.
  - *Rút gọn:* AI đọc toàn bài và cô đọng thành kịch bản xúc tích 60s / 90s / 180s.
- **Ô ghi chú định hướng cho AI:** Cho phép nhập yêu cầu tùy ý (ví dụ: *“Tập trung nhấn mạnh 3 giải pháp ở giữa bài, nhạc sôi động hơn, chữ màu cam”*).

---

## 12. XUẤT BẢN VIDEO ĐA NỀN TẢNG & TỰ ĐỘNG SINH CAPTION/HASHTAGS

### 12.1. Bộ Render Remotion SSR Tăng Tốc Phần Cứng GPU
- Tận dụng sức mạnh đa nhân của CPU và chip đồ họa chuyên dụng:
  - **Nvidia NVENC (h264_nvenc):** Tốc độ xuất video siêu tốc gấp 5–10 lần thời gian thực.
  - **Intel QuickSync (QSV) / Apple Silicon (VideoToolbox):** Xuất mượt mà trên laptop và máy tính Mac.
- Hỗ trợ xuất các tỉ lệ chuẩn:
  - **9:16 (1080 $\times$ 1920):** Video dọc chuẩn TikTok, Facebook Reels, YouTube Shorts, Instagram Reels.
  - **1:1 (1080 $\times$ 1080):** Video vuông cho Facebook Feed.
  - **16:9 (1920 $\times$ 1080):** Video ngang chuẩn YouTube truyền thống.

### 12.2. Trí Tuệ Tự Động Sinh Caption & Hashtags Mạng Xã Hội (`aicaption.py`)
- Khi bấm Xuất video, AI tự động quét nội dung kịch bản hoàn chỉnh để tạo ra:
  1. **Tiêu đề giật tít Viral:** 3 phương án tiêu đề gây tò mò, kích thích tỉ lệ bấm xem (CTR).
  2. **Nội dung bài viết (Caption):** Viết sẵn đoạn mô tả bán hàng hoặc chia sẻ kiến thức chuẩn cấu trúc: *Hook mở đầu $\rightarrow$ 3 giá trị cốt lõi $\rightarrow$ Lời kêu gọi hành động (Call To Action)*.
  3. **Bộ thẻ Hashtags tối ưu thuật toán:** Tự động đề xuất các thẻ xu hướng phù hợp nhất với chủ đề của video để tiếp cận triệu view.

---

## 13. BẢNG PHÍM TẮT TIÊU CHUẨN (STUDIO SHORTCUTS)

| Phím tắt | Chức năng |
| :--- | :--- |
| `Space` | Bật / Tạm dừng phát video |
| `J` / `K` / `L` | Tua lùi / Dừng / Tua nhanh về phía trước |
| `←` / `→` | Lùi / Tiến từng khung hình (1 frame) |
| `Shift + ←` / `Shift + →` | Lùi / Tiến nhanh 1 giây |
| `S` | Cắt lát video tại vị trí con trỏ (Split) |
| `Delete` / `Backspace` | Xóa phần tử hoặc đoạn cắt đang chọn |
| `Ctrl + Z` | Hoàn tác bước trước đó (Undo) |
| `Ctrl + Y` / `Ctrl + Shift + Z` | Làm lại bước vừa hoàn tác (Redo) |
| `F` | Bật / Tắt chế độ toàn màn hình (Fullscreen) |
| `Esc` | Bỏ chọn phần tử đang chọn |
| `Cuộn chuột trên Stage` | Phóng to / Thu nhỏ vùng ảnh trong chế độ Crop |

---

## 14. CẤU TRÚC TỆP DỰ ÁN CHUẨN (`plan.json`)

Mọi thông tin của dự án được lưu trữ minh bạch, dễ dàng sao lưu và khôi phục:

```json
{
  "version": 1,
  "template": "st_hoat_anh_explainer",
  "preset": "st_hoat_anh_explainer",
  "scene_theme": "tech_saas",
  "source": { "file": "video.mp4", "duration": 203.11 },
  "cuts": [ [0.0, 1.25], [4.5, 4.8] ],
  "subtitles": {
    "enabled": true,
    "style": "keyword_big",
    "color": "#FFFFFF",
    "accent": "#00E5FF",
    "size": 0.9,
    "y": 0.5,
    "box": true,
    "locked": true
  },
  "hook": {
    "text": "SAI LẦM KHIẾN DOANH NGHIỆP MẤT TRẮNG DATA",
    "start": 0.0,
    "end": 3.2,
    "effect": "pop_big",
    "color": "#00E5FF",
    "y": 0.16
  },
  "emphasis_text": [
    {
      "id": "em_scene_1",
      "text": "SAI LẦM PHỔ BIẾN|Data phân tán khắp nơi|GIẢI PHÁP|Gom về 1 CRM tập trung",
      "start": 10.12,
      "end": 14.68,
      "effect": "scene_compare",
      "y": 0.5,
      "color": "#00E5FF",
      "data": { "title": "SO SÁNH HIỆU QUẢ" }
    }
  ],
  "images": [
    {
      "id": "pt_show_1",
      "layout": "pointing_showcase",
      "start": 25.0,
      "end": 28.5,
      "leader_line": { "enabled": true, "target_x": 0.63, "target_y": 0.42, "color": "#00E5FF" }
    }
  ],
  "video_effects": [
    { "id": "fx_1", "effect": "flash", "at": 10.12, "dur": 0.4 }
  ],
  "sfx": [
    { "id": "sfx_1", "file": "whoosh.mp3", "at": 10.12, "vol": 0.7 }
  ],
  "music": {
    "enabled": true,
    "track": "bgm_tech_saas.mp3",
    "volume": 0.22,
    "ducking": true
  }
}
```

---

*Tài liệu này được sao lưu đồng thời tại:*  
- **Artifact:** `C:\Users\Admin\.gemini\antigravity\brain\01313513-ebd4-43c6-b5d8-5cd325749c36\HINTON_EDIT_FULL_MANUAL.md`  
- **Thư mục dự án mã nguồn:** `E:\HintonEdit\HINTON_EDIT_FULL_MANUAL.md`
