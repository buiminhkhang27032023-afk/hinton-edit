# HINTON EDIT — ĐẶC TẢ CHO CLAUDE CODE

> Tài liệu này là "bản vẽ" để Claude Code dựng app Hinton Edit.
> Đặt file này ở thư mục gốc dự án (có thể đổi tên thành `CLAUDE.md` để Claude Code luôn đọc).

---

## 0. Bối cảnh

- **Chủ sản phẩm:** Hinton Media (agency edit video, xây kênh TikTok, video bất động sản).
- **Sản phẩm:** app desktop dựng video tự động cho **người không biết gì về edit**.
- **Người dùng chỉ làm 3 việc:** thả video → chọn phong cách → duyệt & xuất.
- **Loại video chính:** talking-head 1 người nói vào camera.
- **Kích thước:** dựng được **mọi tỷ lệ** — mặc định giữ đúng tỷ lệ video đưa vào; người dùng đổi tỷ lệ và chỉnh khung hình ngay trong app (xem 6.1b).
- **Giai đoạn hiện tại:** chạy hoàn chỉnh **trên máy của chủ sản phẩm**. Đủ mọi chức năng và mọi cổng liên kết AI. CHƯA làm server cloud, license, thanh toán, đóng gói bán.

---

## 1. Nguyên tắc bắt buộc

0. **CHI PHÍ TỐI ƯU LÀ MẶC ĐỊNH:** chủ sản phẩm chỉ trả tiền **gói thuê bao AI** (Claude Pro/Max hoặc AI agent bất kỳ có MCP). **Không dùng API trả phí theo lượt, không thuê server, không dịch vụ trả phí nào khác** ở cấu hình mặc định. Mọi provider trả phí (Claude API, GPT API, Canva credit vượt gói…) chỉ là tùy chọn bật thêm trong Cài đặt. Chi tiết: mục 1b.

1. **Xử lý nặng chạy trên máy (offline):** nghe chữ, cắt, hiệu ứng, render.
2. **Chỉ "bộ não" và nguồn ảnh gọi ra internet** — luôn qua một lớp `gateway/` riêng (xem mục 4). Sau này đổi sang gọi qua server Hinton chỉ sửa lớp này.
3. **"AI chỉ chọn, app mới làm":** AI trả về kế hoạch dựng (JSON), chọn hiệu ứng/sound/template theo **mã có sẵn trong thư viện**. Engine thực thi.
4. **Không hard-code API key.** Mọi key lưu trong `config/settings.json` (đã gitignore) và nhập được từ màn hình Cài đặt.
5. **Mất mạng / chưa có key → vẫn chạy:** tự chuyển sang chế độ luật cố định (cắt lặng + phụ đề + template, không hook AI, không ảnh online).
6. **Chạy được trên Windows và macOS.** Tự phát hiện GPU (CUDA / Apple Silicon), không có thì chạy CPU.
7. **FFmpeg dùng bản build LGPL.**
8. **Giao diện tiếng Việt**, màu thương hiệu: navy `#1F3864`, cam `#C55A11`. **Font chủ đạo: Phudu** (mục 6.2c).
9. **Làm theo từng Milestone (mục 7).** Xong mỗi Milestone phải chạy thử bằng video thật và báo kết quả trước khi sang bước tiếp.
10. Trước khi thêm bất kỳ dịch vụ trả phí mới nào → hỏi chủ sản phẩm.

---

## 1b. Cấu hình chi phí tối ưu (mặc định)

| Việc | Làm bằng | Chi phí |
|---|---|---|
| Bộ não dựng, viết hook, chọn hiệu ứng | **AI agent của người dùng qua MCP** (Claude Desktop với gói Pro/Max — ưu tiên số 1) | Nằm trong gói thuê bao |
| Bộ não khi không mở agent (chế độ Tự động) | **Model chạy trên máy qua Ollama** (vd: Qwen) hoặc luật cố định | 0đ |
| Chấm điểm ảnh khớp bối cảnh | Lọc CLIP trên máy → agent tự xem ảnh và chấm (chế độ Tự động: model thị giác chạy trên máy qua Ollama) | 0đ / trong gói |
| Nghe chữ, cắt, hiệu ứng, render | Whisper, FFmpeg, Remotion trên máy | 0đ |
| Ảnh stock, overlay, SFX, nhạc | Pexels, Pixabay, Freesound CC0 (API miễn phí) + kho nội bộ | 0đ |
| Vẽ ảnh khi stock không đạt | Chuỗi dự phòng ở mục 4.2c | 0đ hoặc trong gói đang có |
| Server, license, thanh toán | Chưa dùng ở giai đoạn này | 0đ |

**Hệ quả thiết kế:**
- **Chế độ AI Agent là luồng chính**, Chế độ Tự động (bộ não chạy trên máy) là luồng phụ.
- Trong Chế độ AI Agent, Hinton Edit **không tự gọi AI nào cả**: agent đọc transcript qua tool, tự lập kế hoạch dựng, tự xem ảnh ứng viên, rồi gửi kế hoạch về app.
- Lớp `gateway/` vẫn giữ đủ cổng cho Claude API, GPT, Gemini… để bật sau khi cần — mặc định **tắt**.

## 2. Công nghệ

| Lớp | Công nghệ |
|---|---|
| Giao diện desktop | Electron + React + TypeScript |
| Engine xử lý | Python 3.11+, FastAPI (chạy nền, Electron gọi qua HTTP localhost) |
| Nghe chữ | faster-whisper (large-v3; bản nhỏ cho chế độ Nhẹ), timestamp từng chữ |
| Cắt lặng | silero-vad + lọc từ đệm tiếng Việt dựa transcript ("ờ", "à", "ừm", "thì là"...) |
| Reframe 9:16 | MediaPipe face detection, làm mượt chuyển động khung |
| Lọc ồn | DeepFilterNet |
| Chuẩn âm lượng | FFmpeg loudnorm (mục tiêu ~ -14 LUFS) |
| Phụ đề, hiệu ứng chữ, chèn ảnh, chuyển cảnh | Remotion (Node) |
| Cắt ghép, xuất file | FFmpeg |
| Cổng AI điều khiển app | MCP server (Python MCP SDK) |
| Model offline | Ollama |

---

## 3. Cấu trúc thư mục

```
hinton-edit/
├─ app/                 # Electron + React UI
├─ engine/              # Python FastAPI
│  ├─ pipeline/         # transcribe, vad, cut, reframe, denoise, loudnorm
│  ├─ planner/          # gọi bộ não, kiểm tra & sửa JSON kế hoạch dựng
│  ├─ images/           # tìm stock, tạo ảnh AI, chấm điểm khớp lời thoại
│  ├─ executor/         # biến kế hoạch JSON thành props cho Remotion + lệnh FFmpeg
│  └─ api.py
├─ gateway/             # LỚP DUY NHẤT gọi ra internet
│  ├─ brain/            # providers: claude, openai, gemini, deepseek, qwen, ollama
│  └─ media/            # providers: pexels, pixabay, ai_image
├─ renderer/            # Remotion compositions
├─ mcp_server/          # MCP server gọi engine API
├─ skill/               # SKILL.md: tay nghề dựng chuẩn Hinton
├─ assets/
│  ├─ fonts/            # Phudu (chủ đạo) + toàn bộ Google Fonts hỗ trợ tiếng Việt, xem mục 6.2c
│  ├─ sfx/              # bộ SFX đóng gói sẵn (CC0), xem mục 6.2b
│  ├─ music/            # bộ nhạc nền đóng gói sẵn (miễn phí bản quyền), xem mục 6.2b
│  ├─ images/           # kho ảnh/icon đóng gói sẵn
│  └─ catalog.json      # danh mục mã hiệu ứng / chữ / sound / template
├─ templates/           # mỗi template 1 file JSON
├─ config/settings.json # key, model đang chọn, chế độ (gitignore)
└─ projects/            # mỗi video 1 thư mục dự án
```

**Lưu ý assets:** nhạc và SFX chỉ lấy từ nguồn **miễn phí bản quyền, cho dùng thương mại, không bắt ghi nguồn** (mục 6.2b). Không lấy nhạc từ YouTube, TikTok hay nguồn trôi nổi.

---

## 4. Lớp gateway (cổng liên kết)

### 4.1 Bộ não — `gateway/brain/`
- Một interface chung: `generate_plan(transcript, template, catalog, options) -> EditPlan`.
- Providers: **Ollama chạy trên máy (mặc định cho Chế độ Tự động, 0đ)**; Claude API, OpenAI, Gemini, DeepSeek, Qwen (OpenAI-compatible) — **mặc định tắt**, chỉ bật khi chủ sản phẩm đồng ý trả phí. Luồng chính dùng AI agent qua MCP (mục 1b).
- Chọn provider + model trong Cài đặt. Đổi provider không cần sửa code chỗ khác.
- Chỉ gửi **chữ** (transcript + mốc thời gian) và vài khung hình thu nhỏ khi cần. Không gửi video.
- Kết quả phải được **validate theo schema** (mục 5). Sai thì tự yêu cầu AI sửa tối đa 2 lần, vẫn sai thì rơi về chế độ luật cố định.

### 4.2 Ảnh — `gateway/media/`
- `search_stock(query)` → Pexels, Pixabay. KHÔNG dùng Unsplash.
- `generate_image(prompt, style)` → **mặc định: Canva AI** (mục 4.2b). Provider dự phòng cấu hình được trong Cài đặt.
- Không cần ghi nguồn/giấy phép.

- `search_sfx(query, duration)` → Freesound API, **chỉ lấy license CC0** (loại CC-BY, CC-BY-NC).
- `search_music(mood, energy, duration)` → Freesound CC0 (loop/nhạc ngắn). Nguồn nhạc online khác thêm sau, hỏi chủ sản phẩm trước.
- File tải về được lưu vào kho cục bộ `assets/` + gắn tag, lần sau dùng offline.

### 4.2b Tạo ảnh bằng Canva AI
- Hinton Edit đóng vai **MCP client**, kết nối **Canva MCP server chính thức** (`https://api.canva.com/connect/v1/mcp`), dùng tool `generate-image`.
- Đăng ký ứng dụng trên **Canva Developer Portal** để lấy client ID + secret; người dùng **đăng nhập tài khoản Canva** của họ một lần trong Cài đặt (OAuth). Không lưu mật khẩu Canva.
- Giới hạn: tool tạo ảnh khoảng 10 lượt/phút; mỗi lần tạo **tiêu hao credit Canva AI** của tài khoản người dùng → app hiển thị cảnh báo khi hết credit và chuyển sang provider dự phòng.
- Có thể áp **Brand Kit Canva** (màu, phong cách) của người dùng vào ảnh tạo ra để đồng bộ thương hiệu.
- Ảnh tạo xong: tải về, lưu vào thư mục dự án + kho cache, rồi qua bước chấm điểm (4.3).
- **Chế độ AI Agent:** nếu AI của người dùng (Claude Desktop…) đã bật Canva connector, agent tự gọi Canva tạo ảnh rồi đưa vào Hinton Edit qua tool `chen_anh(project_id, file_or_url, start, end, layout)`.
- Trước khi bán cho khách: kiểm tra lại điều khoản Canva về dùng ảnh AI cho mục đích thương mại và việc gọi Canva từ phần mềm bên thứ ba.

### 4.2c Chuỗi vẽ ảnh tiết kiệm (khi stock không đạt)
Thử lần lượt, dừng ở bước đầu tiên ra ảnh đạt chuẩn chấm điểm:
1. **Canva AI qua agent** (Chế độ AI Agent: agent có Canva connector tự vẽ rồi gọi `chen_anh`) — chỉ dùng **credit sẵn có trong gói Canva** của người dùng; hết credit thì bỏ qua, **không mua thêm**.
2. **Model vẽ ảnh chạy trên máy** (vd: FLUX.1 schnell hoặc SDXL qua ComfyUI/diffusers) — 0đ, cần card đồ họa đủ mạnh; máy yếu thì tự tắt bước này.
3. **Đồ họa vector do agent tự vẽ** (SVG: icon, minh họa phẳng, sơ đồ, thẻ giá, bản đồ đơn giản, infographic) — hợp với ý trừu tượng, số liệu; nằm trong gói AI.
4. Vẫn không đạt → **không chèn ảnh**, thay bằng chữ nhấn hoặc zoom.

Provider trả phí (API tạo ảnh, Canva vượt credit) chỉ bật khi chủ sản phẩm đồng ý trong Cài đặt.

### 4.3 Luồng chọn ảnh — NGUYÊN TẮC SỐ 1: ẢNH PHẢI KHỚP BỐI CẢNH

> Được lấy ảnh số lượng lớn, nhưng **ảnh sai bối cảnh tuyệt đối không được chèn**. Không có ảnh khớp thì **không chèn** — thà thiếu còn hơn sai.

**Bước 1 — Hiểu bối cảnh trước khi tìm (bộ não làm):**
Với mỗi vị trí cần ảnh, AI lập "thẻ bối cảnh" gồm:
- **Chủ đề cả video** (vd: bán căn hộ cao cấp ven sông ở TP.HCM).
- **Câu đang nói + 1 câu trước + 1 câu sau** (để hiểu đúng nghĩa, tránh hiểu sai từ đơn lẻ).
- **Đối tượng cụ thể cần thấy trong ảnh** (vd: phòng khách căn hộ, cửa kính lớn, nhìn ra sông).
- **Bối cảnh địa lý/văn hóa:** Việt Nam hay chung; người Việt hay không cần người.
- **Cảm xúc/tông:** sang trọng, ấm áp, kịch tính…
- **Điều cấm trong ảnh:** vd: không có tuyết, không có biển số nước ngoài, không có người da màu khác nếu đang nói về gia đình Việt, không phải nhà gỗ kiểu Mỹ khi nói chung cư Việt.

**Bước 2 — Tìm nhiều, lọc gắt:**
1. Ưu tiên **ảnh trong thư mục dự án / kho của người dùng** (AI xem ảnh thật, không chỉ đọc tên file).
2. AI viết **3–5 truy vấn tiếng Anh khác góc** cho mỗi vị trí → lấy **20–40 ảnh ứng viên** từ Pexels + Pixabay (gọi qua API, lưu cache cục bộ, lần sau dùng lại).
3. **Lọc nhanh trên máy** bằng CLIP: loại ảnh độ tương đồng thấp, watermark, logo, chữ nước ngoài, ảnh mờ, sai hướng khung (ưu tiên ảnh khớp tỷ lệ xuất).
4. **AI vision chấm điểm 5–8 ảnh tốt nhất** theo thẻ bối cảnh, thang 0–10, theo 4 tiêu chí: đúng đối tượng, đúng bối cảnh địa lý/văn hóa, đúng cảm xúc, không vi phạm điều cấm.
5. **Ngưỡng đạt: ≥ 8/10** (chỉnh trong Cài đặt). Dưới ngưỡng → sang Bước 3.

**Bước 3 — Vẽ ảnh khi stock không khớp:**
- Đi theo **chuỗi tiết kiệm ở mục 4.2c** (Canva qua agent → model vẽ trên máy → đồ họa vector).
- Prompt sinh từ thẻ bối cảnh + "phong cách chung" của template, viết rõ: đối tượng, bối cảnh Việt Nam (nếu có), ánh sáng, góc chụp, tỷ lệ khung khớp tỷ lệ xuất, điều cấm.
- **Ảnh AI tạo xong cũng phải qua chấm điểm như Bước 2.4**; chưa đạt → tạo lại tối đa 2 lần.
- Vẫn không đạt → **bỏ vị trí chèn ảnh đó**, thay bằng chữ nhấn hoặc zoom.

**Bước 4 — Kiểm tra cả video:**
- Các ảnh trong cùng video **đồng bộ tông màu, ánh sáng, phong cách**; không dùng trùng ảnh.
- Ảnh khớp **đúng thời điểm chữ được nói** (mục 6.4b-C).

**Khi người dùng sửa:**
- Mỗi ảnh có nút **"Đổi ảnh"** → hiện 6–8 ảnh ứng viên đã đạt ngưỡng để chọn nhanh.
- Có thể gõ yêu cầu: "ảnh này sai, cần phòng ngủ có cửa sổ lớn" → AI cập nhật thẻ bối cảnh và tìm lại.
- Ảnh người dùng đã duyệt được **ghi nhớ làm ví dụ đúng** cho các lần chọn sau (theo từng khách / từng dự án).

**Khác:**
- Template BĐS: tự gắn nhãn nhỏ **"Ảnh minh họa"** lên ảnh stock và ảnh AI.
- Giới hạn số ảnh AI mỗi video (mặc định 3, chỉnh trong Cài đặt).
- Gọi API Pexels/Pixabay tôn trọng giới hạn tốc độ của từng bên; ảnh tải về lưu cache cục bộ.

---

## 5. Kế hoạch dựng (EditPlan JSON)

```json
{
  "template": "bds_sang_trong",
  "outputs": [
    { "aspect": "9:16", "width": 1080, "height": 1920, "fill": "crop", "face_track": true,
      "crop_keyframes": [ { "at": 0.0, "x": 0.5, "y": 0.4, "zoom": 1.0 } ] }
  ],
  "hook": { "text": "3 sai lầm khiến căn hộ mãi không bán được", "start": 0.0, "end": 2.5 },
  "cuts": [[12.4, 15.1], [40.2, 41.0]],
  "subtitles": { "style": "highlight_word", "color": "#FFFFFF", "accent": "#C55A11" },
  "emphasis_text": [
    { "start": 12.5, "end": 14.0, "text": "2,5 TỶ", "effect": "pop_big", "sfx": "ting" }
  ],
  "video_effects": [
    { "at": 3.0, "effect": "zoom_punch", "sfx": "boom" }
  ],
  "images": [
    { "start": 8.2, "end": 11.0, "source": "stock|ai|user", "query_or_prompt": "luxury apartment river view",
      "file": null, "layout": "corner_card", "sfx": "swoosh" }
  ],
  "transitions": [ { "at": 20.0, "effect": "whoosh_slide" } ],
  "music": { "track": "upbeat_01", "ducking": true },
  "title": "…", "caption": "…", "hashtags": ["…"]
}
```

- Mọi `effect`, `sfx`, `template`, `layout`, `track` phải là mã có trong `assets/catalog.json`.
- Thời gian tính theo video **gốc**; executor tự quy đổi sau khi cắt.
- Mỗi phần tử (chữ nhấn, ảnh, hiệu ứng, chuyển cảnh, SFX) có `id` duy nhất và cờ `locked` (true khi người dùng đã sửa tay) để sửa từng phần và để AI không ghi đè.
- Bản vá AI dùng định dạng JSON Patch (RFC 6902) trên EditPlan.

---

## 6. Chức năng

### 6.1 Lõi dựng
- Nghe chữ tiếng Việt, timestamp từng chữ.
- Cắt khoảng lặng + từ đệm, giữ nhịp tự nhiên (đệm 0,1–0,2s đầu/cuối mỗi đoạn).
- Lọc ồn, chuẩn âm lượng, nhạc nền tự hạ khi có tiếng nói (ducking).
- Xuất MP4 H.264, AAC, độ phân giải theo tỷ lệ đã chọn (mục 6.1b).

### 6.1b Kích thước & khung hình
- **Tự nhận diện** kích thước, tỷ lệ, chiều xoay (metadata rotation) của video đưa vào.
- **Mặc định:** xuất đúng tỷ lệ gốc của video.
- **Tỷ lệ chọn sẵn:**
  | Tỷ lệ | Độ phân giải | Dùng cho |
  |---|---|---|
  | 9:16 | 1080x1920 | TikTok, Reels, Shorts |
  | 16:9 | 1920x1080 | YouTube, Facebook ngang |
  | 1:1 | 1080x1080 | Feed vuông |
  | 4:5 | 1080x1350 | Feed Facebook/Instagram |
  | 3:4 | 1080x1440 | Feed dọc |
  | Tùy chỉnh | Nhập rộng x cao | — |
- **Xuất nhiều tỷ lệ cùng lúc** từ 1 dự án (vd: 9:16 + 16:9 + 1:1).
- **Cách lấp khung khi tỷ lệ khác gốc:**
  - `crop` — cắt khung, **tự bám mặt** (MediaPipe, làm mượt chuyển động).
  - `fit_blur` — giữ nguyên hình, nền mờ phóng to từ chính video.
  - `fit_color` — giữ nguyên hình, nền màu (màu thương hiệu).
- **Chỉnh tay trong app:**
  - Kéo/phóng to khung cắt trực tiếp trên preview.
  - Đặt **điểm khóa (keyframe)** khung hình theo thời gian; app tự nội suy chuyển động mượt.
  - Bật/tắt tự bám mặt theo từng đoạn.
  - Xoay, lật, phóng to/thu nhỏ hình.
- **Mọi hiệu ứng, phụ đề, chữ nhấn, ảnh chèn phải tự co giãn theo tỷ lệ** (Remotion composition nhận width/height động, bố cục tính theo % khung, không dùng tọa độ cứng).
- **Vùng an toàn theo nền tảng:** 9:16 chừa vùng dưới và bên phải cho giao diện TikTok/Reels; hiện lớp lưới vùng an toàn khi xem trước (bật/tắt được).

### 6.2 Hiệu ứng (thư viện ban đầu — đủ dùng, không lòe loẹt)
- **Video:** `zoom_punch`, `slow_zoom`, `shake`, `blur_bg`, `bw_flash`, `color_lut_<tên>`.
- **Chuyển cảnh:** `whoosh_slide`, `white_flash`, `glitch`.
- **Chữ:** `highlight_word` (phụ đề bám lời), `pop_big`, `typewriter`, `slide_in`, `text_behind_head` (dùng tách nền người).
- **Ảnh:** xem bộ đầy đủ ở mục 6.4b-B.
- **Sound mặc định gắn theo hiệu ứng:** chữ nảy → `pop`; chuyển cảnh → `whoosh`; con số/giá → `ting`; cảnh báo/sai lầm → `buzz`; ảnh xuất hiện → `swoosh`; zoom nhấn → `boom`.

### 6.2a Nguồn hiệu ứng miễn phí (thư viện lớn, hợp pháp)
**Nguyên tắc:** chỉ dùng nguồn cho phép **dùng thương mại + đóng gói trong phần mềm**. KHÔNG cào (scrape) hàng loạt từ bất kỳ trang nào.

| Nhóm | Nguồn | Giấy phép | Cách lấy |
|---|---|---|---|
| Chuyển cảnh | **GL Transitions** (bộ sưu tập chuyển cảnh GLSL) | MIT | Cài gói npm `gl-transitions`, lấy **toàn bộ**, chạy trong Remotion (WebGL) |
| Chuyển cảnh cơ bản | `@remotion/transitions` | Theo license Remotion | Dùng trực tiếp |
| Hiệu ứng chữ, zoom, rung, glitch, hạt (particle), ánh sáng | **Tự viết bằng code** trong Remotion (shader, canvas, spring animation) | Của Hinton | Claude Code viết — số lượng không giới hạn, là tài sản riêng |
| Lớp phủ video: light leak, film burn, bụi, bokeh, khói, pháo giấy, phông xanh | Pixabay Videos, Pexels Videos | Dùng thương mại, không ghi nguồn | Lấy số lượng lớn qua API, script lọc chất lượng + gắn tag |
| Sticker động, mũi tên, icon động | LottieFiles (bản Free) | Lottie Simple License | **Chọn tay** số lượng vừa phải; cấm cào để dựng kho cạnh tranh, cấm phân phối file rời |
| Icon tĩnh | Material Symbols, Noto Emoji | Apache 2.0 / OFL | Đóng gói toàn bộ |
| Bộ lọc màu (LUT) | **Tự tạo LUT riêng** theo template | Của Hinton | Script sinh file `.cube` |

**Không dùng:** hiệu ứng/template của CapCut, TikTok, Canva; gói After Effects "free for personal use"; CC-BY-NC; file trôi nổi không rõ giấy phép.

**Quản lý:**
- Mỗi hiệu ứng có mã, nhóm, tag (sang trọng / năng động / kịch tính…), ảnh xem trước động trong thư viện của app.
- Tạo script `scripts/import_effect.py`: thả clip overlay / file Lottie vào thư mục → tự chuẩn hóa, tạo ảnh xem trước, gắn tag, thêm vào catalog.

### 6.2d Kho tài nguyên nội bộ Hinton
- Nguồn: thư mục Google Drive "Tài nguyên Edit của Hoàng Anh" (do chủ sản phẩm cung cấp).
- Cách nhập: tải thư mục về máy → chép vào `assets/_import/` → chạy script import (âm thanh: `import_audio.py`; hiệu ứng, overlay, Lottie: `import_effect.py`; font: thả vào `assets/fonts/user/`).
- Script import tự: nhận diện loại file, chuẩn hóa, tạo ảnh/âm xem trước, gắn tag, đưa vào catalog, báo file lỗi hoặc trùng.
- Mỗi tài nguyên trong kho này gắn cờ `scope`:
  - `internal` (mặc định): dùng cho bản app chạy nội bộ của Hinton.
  - `bundle`: được đóng gói vào bản bán cho khách — chỉ bật sau khi chủ sản phẩm xác nhận nguồn cho phép thương mại + phân phối trong phần mềm.
- Bản đóng gói bán cho khách chỉ lấy tài nguyên có `scope = bundle`.

### 6.2c Font chữ
**Font chủ đạo: Phudu** (Google Fonts, tác giả Dương Trần, giấy phép SIL OFL 1.1).
- Font hiển thị (display) lấy cảm hứng từ biển hiệu kẻ tay Việt Nam xưa; hỗ trợ tiếng Việt đầy đủ; biến thể độ đậm 300–900.
- Chữ hoa và chữ thường giống nhau → thiết kế để dùng kiểu **IN HOA**.
- Dùng mặc định cho: **hook, chữ nhấn, phụ đề kiểu in hoa, tiêu đề, thẻ giá, logo chữ** ở mọi template của Hinton.
- Cài bằng gói Google Fonts hoặc `@fontsource/phudu`, đóng gói sẵn trong app.

**Font phụ:** dùng cho đoạn chữ dài cần chữ thường (mô tả, chú thích, phụ đề kiểu câu thường) — mặc định **Be Vietnam Pro**.

**Kho font mở rộng — lấy toàn bộ hợp pháp:**
- Tải **toàn bộ thư viện Google Fonts** (kho mã nguồn `google/fonts` trên GitHub), lọc giữ **các họ font có hỗ trợ tiếng Việt** (subset `vietnamese`). Tất cả dùng giấy phép mở OFL/Apache/UFL → dùng thương mại, đóng gói trong app được.
- Kiểm tra hiển thị dấu tiếng Việt từng font (script tự render câu mẫu "Ẩm thực Việt — Giá chỉ 2,5 tỷ" và loại font lỗi dấu).
- Gắn tag: hiển thị / không chân / có chân / viết tay / đơn cách; mạnh / sang / vui / tối giản — để AI và người dùng chọn theo phong cách.
- Người dùng có thể thêm font riêng (file .ttf/.otf) vào thư viện của mình.

**Không dùng:** font "free for personal use", font **"Việt hóa" lại từ font thương mại** (rất phổ biến trên các trang tải font Việt nhưng đa số không có quyền), font không rõ giấy phép.

**Bắt buộc theo OFL:** kèm file giấy phép OFL trong thư mục cài đặt app (chỉ là file văn bản đi kèm, không hiện trong video). Không bán file font rời.

### 6.2b Nhạc nền & sound effect (miễn phí bản quyền)
**Nguồn được phép:**
| Nguồn | Dùng cho | Cách lấy |
|---|---|---|
| Kenney Audio (CC0) | SFX giao diện: pop, click, ting, whoosh | Đóng gói sẵn |
| Freesound — chỉ CC0 | SFX đủ loại, loop nhạc | Đóng gói sẵn + tìm qua API |
| Pixabay Music & Sound Effects | Nhạc nền, SFX | Chủ sản phẩm chọn và tải tay vào bộ đóng gói sẵn |

**Bộ đóng gói sẵn (chạy offline):**
- SFX: tối thiểu 5–10 biến thể cho mỗi mã `pop`, `whoosh`, `ting`, `buzz`, `boom`, `swoosh`, `click`, `cash`, `camera`.
- Nhạc nền: tối thiểu 20 bài, chia theo tâm trạng: `sang_trong`, `nang_dong`, `truyen_cam_hung`, `cang_thang`, `vui_tuoi`, `toi_gian`.
- Mỗi file có metadata trong `catalog.json`: mã, tâm trạng, nhịp (BPM), độ dài, mức năng lượng.
- Tạo script `scripts/import_audio.py` để chủ sản phẩm thả file vào thư mục → tự chuẩn hóa âm lượng, cắt khoảng lặng đầu/cuối, đọc BPM, gắn tag, cập nhật catalog.

**AI chọn nhạc & sound:**
- Bộ não chọn nhạc theo **tâm trạng nội dung + template** (vd: BĐS → `sang_trong`; đào tạo → `nang_dong`).
- Mỗi lần dựng tự **xoay vòng biến thể** SFX để video không lặp tiếng.
- Kho cục bộ không có bài phù hợp + có mạng → tìm Freesound CC0, tải về, lưu vào kho.

**Xử lý âm thanh:**
- Nhạc tự **cắt/lặp vừa độ dài video**, fade in/out.
- **Ducking:** nhạc nền hạ khoảng -15 đến -20 dB khi có tiếng nói.
- SFX đặt đúng khung hình hiệu ứng, âm lượng thấp hơn giọng nói.
- Người dùng đổi bài nhạc, tắt/bật từng SFX, chỉnh âm lượng nhạc ngay trên app.

### 6.3 Luật tiết chế (engine tự kiểm, AI vi phạm thì engine cắt bớt)
- Tối đa 1 điểm nhấn mỗi 3–5 giây.
- Mỗi template chỉ cho phép một bộ hiệu ứng riêng.
- Phụ đề không che mặt; chữ nhấn không đè lên phụ đề.

### 6.4 Template ban đầu
`bds_sang_trong`, `dao_tao_nang_dong`, `review_ban_hang`, `ca_nhan_truyen_cam_hung`, `toi_gian`.
Mỗi template gồm: font, màu, kiểu phụ đề, bộ hiệu ứng được phép, nhạc gợi ý, phong cách ảnh (dùng cho prompt ảnh AI).

### 6.4b Sổ tay phong cách edit (đưa vào Skill Hinton + luật của bộ não)

**A. Phong cách tham chiếu — làm thành preset chọn được**
| Preset | Đặc trưng |
|---|---|
| `bold_hormozi` | Phụ đề từng chữ màu vàng nổi trên nền tối, cắt nhanh 1–3 giây, zoom nhấn mạnh tay; phụ đề có ngay từ khung hình đầu; không gắn SFX ở chuyển cảnh, để giọng nói mang năng lượng |
| `clean_abdaal` | Nền xám, chỉ giữ màu ở điểm nhấn (color pop), chữ kiểu viết tay, sạch sẽ |
| `cinematic_noske` | Chữ đậm có bóng 3D, mở đầu bằng B-roll điện ảnh, chữ hiện từng từ, cận cảnh xóa phông |
| `minimal_leila` | Ít cắt, không nhạc nền, chậm và chắc — hợp nội dung chuyên gia/tư vấn |
| `text_hook_sanchez` | Chữ trắng đậm, hook bằng nhiều chữ trên màn hình |
| `hinton_bds` | Preset riêng Hinton cho bất động sản (mục E) |
| `hinton_dao_tao` | Preset riêng Hinton cho đào tạo/truyền cảm hứng |
Mỗi preset = bộ thông số (font, màu, nhịp cắt, mức zoom, bộ hiệu ứng cho phép, kiểu chèn ảnh, có/không SFX, có/không nhạc). Template (6.4) chọn 1 preset làm nền.

**B. 12 kiểu chèn ảnh/B-roll**
| Mã | Mô tả | Dùng khi |
|---|---|---|
| `broll_full` | Ảnh/clip phủ toàn màn hình, giọng vẫn chạy | Che vết cắt, minh họa cảnh/địa điểm |
| `pip_card` | Thẻ ảnh bo góc, viền + đổ bóng, đặt góc màn hình | Minh họa nhanh, không che mặt |
| `cutout_sticker` | Ảnh tách nền, viền trắng dày kiểu sticker, nảy vào | Nhắc tới đồ vật, sản phẩm, logo |
| `split_top` | Màn hình chia đôi: ảnh trên, người nói dưới (9:16) | Giải thích dài, so sánh |
| `behind_head` | Ảnh/chữ đặt sau người nói (tách nền người) | Hook, tiêu đề chủ đề |
| `ken_burns` | Ảnh tĩnh zoom/trượt chậm | Ảnh phong cảnh, dự án, cảm xúc |
| `polaroid_drop` | Khung ảnh kiểu polaroid rơi xuống, xoay nhẹ | Kể chuyện, kỷ niệm, khách hàng |
| `stack_list` | Ảnh xếp chồng lần lượt theo từng ý 1-2-3 | Liệt kê |
| `proof_zoom` | Ảnh chụp màn hình/tài liệu, phóng vào chi tiết + khoanh/highlight | Bằng chứng, số liệu, tin nhắn khách |
| `before_after` | Thanh trượt trước/sau | Cải tạo, nội thất, kết quả |
| `mask_reveal` | Ảnh lộ dần theo hình (tròn, chữ, vệt quét) | Mở chủ đề, tạo bất ngờ |
| `zoom_through` | Phóng xuyên vào ảnh để chuyển sang cảnh tiếp | Chuyển ý lớn |

**Hoạt cảnh vào/ra của ảnh:** `pop` (phóng 0 → 110% → 100%, nảy nhẹ), `slide`, `whip` (lia nhanh có nhòe), `fade`, `drop`. Mặc định vào 0,2–0,35 giây, ra 0,15–0,25 giây.

**C. Luật chèn ảnh**
- Chèn khi lời thoại nhắc **danh từ cụ thể** (sản phẩm, địa điểm, con số, người, thương hiệu), khi **kể chuyện**, khi **liệt kê**, khi đưa **bằng chứng**.
- Ảnh xuất hiện **trùng đúng chữ** được nhắc (căn theo timestamp từng từ), lệch tối đa ±0,2 giây.
- Ảnh phủ toàn màn hình không quá 3 giây liên tục với video talking-head — người xem cần thấy mặt để tin.
- Dùng `broll_full` đúng ngay **vị trí vết cắt** để che chỗ nhảy hình.
- Không chèn ảnh trong 1 giây đầu, trừ preset `cinematic_noske` hoặc kiểu `behind_head`.
- Không quá 2 kiểu chèn ảnh khác nhau trong 10 giây.

**D. Nhịp, zoom, phụ đề**
- **Thay đổi hình ảnh mỗi 3–6 giây** (cắt, zoom, ảnh, chữ nhấn) để giữ chân người xem; nhịp cụ thể theo preset.
- **Zoom xen kẽ** 100% ↔ 110–115% ở mỗi vết cắt để giả cảm giác nhiều máy quay; zoom nhấn (punch) ở câu quan trọng.
- **Phụ đề in cứng vào video**, 1–3 từ mỗi dòng, chữ đang đọc đổi màu, từ khóa màu nhấn, nằm trong vùng an toàn.
- **Hook 0–3 giây:** chữ lớn + mặt người + câu xung đột/con số. **Kết video nối vòng** về câu mở đầu để người xem xem lại.

**E. Riêng bất động sản (`hinton_bds`)**
- Chuyển cảnh **match cut** (qua cửa, qua tường), **whip pan** giữa các phòng.
- **Thẻ giá** động, **ghim vị trí** trên bản đồ, **mặt bằng căn hộ** phủ lên video.
- **Timelapse/hyperlapse** cho ngoại cảnh, ánh sáng ngày-đêm, tiến độ dự án.
- **Before/after** cho cải tạo, nội thất.
- **Lớp đồ họa động** ghi diện tích, số phòng ngủ, hướng, tiện ích.
- Gắn nhãn "Ảnh minh họa" cho ảnh không phải dự án thật (4.3).

**F. Cách bộ não dùng sổ tay**
- Prompt bộ não luôn kèm: preset đang chọn + luật C, D (+ E nếu BĐS).
- Engine kiểm lại luật sau khi AI trả kế hoạch; vi phạm thì tự sửa (dời, bớt, đổi kiểu).
- Sổ tay để dạng file `skill/playbook.md` + `presets/*.json` để team Hinton bổ sung phong cách mới (vd: phân tích kênh tham chiếu trong nước) mà không sửa code.

### 6.4c Phong cách HINTON REELS (kiểu video của Bùi Hữu Thắng — học từ 3 reels mẫu, 10/2026)
Template `hinton_reels` (preset cùng tên) = **PHIÊN BẢN MẶC ĐỊNH của app**: người dùng chỉ thả video thô → dựng ra đúng dạng này. **Muốn thiết kế khác thì phải cho app HỌC video mẫu khác** (★ Phong cách của tôi → dán link/tải video → Học phong cách → Đặt mặc định); không sửa cứng mẫu mặc định để làm kiểu khác.
1. **Nhịp:** cắt GẮT, đổi hình ~40–50 lần/phút (mỗi cảnh ~1,2 s), zoom xen kẽ 100% ↔ 114% ở mỗi vết cắt, gần như không còn khoảng nghỉ.
2. **Hook 0–3 s:** tiêu đề to ở 1/3 trên, 1 cụm từ khóa màu nhấn ("DOANH NGHIỆP MỘT NGƯỜI", "Đi chơi, **AI edit**", "hàng **triệu?**"); có thể đặt sau đầu.
3. **Phụ đề 2 tầng** (`keyword_big`): mỗi cụm 2–4 từ; chữ thường nhỏ màu trắng + **CỤM TỪ KHÓA TO màu nhấn** (từ ghép: "doanh nghiệp", "quản trị", "câu lệnh"), nảy nhẹ khi hiện; nằm ~62–75% chiều cao.
4. **Một màu nhấn / video** (vàng #FFC400 · xanh cyan · hồng) dùng chung cho từ khóa, nhãn, nút CTA.
5. **Thẻ ảnh có nhãn** (`card_focus`): người nói thu nhỏ xuống nửa dưới, bo góc, nền tối; ảnh chụp màn hình/công cụ ở nửa trên trong khung viền màu nhấn + nhãn "• TẠO BẢNG CRM". Dùng khi nói về một công cụ/màn hình cụ thể.
6. **Cảnh đồ hoạ toàn màn hình** nền chuyển sắc nhạt (3–5 s, tắt phụ đề trong cảnh): `scene_list` (thẻ trắng hiện lần lượt: "DaVinci Resolve · After Effects · Premiere → rất nhiều phần mềm"), `scene_check` (✓ cắt ghép ✓ hiệu ứng ✓ âm thanh), `scene_compare` (trước ~~cái cũ~~ → giờ CÁI MỚI), `scene_number` (con số lớn). Tối đa ~1 cảnh / 15–20 s.
7. **Trước / Sau:** thanh trượt so sánh (`before_after`) khi khoe kết quả.
8. **Icon nhỏ** (⚡ 💡 💬) bật cạnh đầu ở câu nhấn; **thanh tiến trình** mảnh màu nhấn ở đáy suốt video.
9. **Kết bằng nút CTA** dạng viên thuốc màu nhấn ~4 s cuối: "Để lại comment / Inbox để được tặng skill →" (lấy từ câu kêu gọi trong lời nói).
10. **Âm thanh:** giọng rõ, nhạc nền rất nhỏ (~−30 dB), SFX pop/whoosh ở cảnh và chữ nhấn, mỗi mốc 1 tiếng khác nhau.
11. **Luật tay nghề kèm theo** (skill edit-video-ai-tu-dong của Thắng): không gì che mặt; một lúc 1 lớp chữ; không hiển thị tiền trong cảnh tự động; màu bt709; chừa 9% trên + cột nút phải-dưới của TikTok.
Tham khảo xu hướng: phụ đề 3–7 từ/cụm, 1 màu nhấn, nhấn số liệu / từ đối lập / lời kêu gọi (subclip.app); "brainrot stack" cắt 0,6–0,8 s và "greenscreen explain" đổi hình 4–6 s (opus.pro 2026).

### Luật mặc định cho MỌI dự án mới (Thắng đã dặn — không được quên khi sửa app)
- **Hỏi trước khi dựng — CHỈ hỏi 1 câu:** Giữ nguyên nội dung hay ✂ Rút gọn (Tự động / ~60s / ~90s / ~3 phút). KHÔNG hỏi có chèn ảnh hay không — luôn chèn.
- **Giữ nguyên ≠ không cắt:** vẫn luôn cắt câu NÓI LẠI / vấp (`illus.remove_restarts`, giữ lần nói cuối đầy đủ nhất), câu lặp, tiếng "ờ / ừm / à / ừ / ơ" và khoảng lặng. Chỉ là không bỏ ý nào.
- **Rút gọn = đọc hiểu cả bài trước:** chia bài thành từng ý (`illus.segments`), xét chủ đề chính của cả bài rồi mới bỏ phần thừa trong câu chuyện (lan man, lạc đề, lặp ý, đoạn chờ). Có AI (Ollama/Claude) thì AI đọc cả bài quyết định; không có thì luật theo chủ đề. Luôn giữ hook mở đầu, ý chính, lời kêu gọi cuối.
- **Luôn chèn ảnh, không để video chỉ có nói:** ưu tiên ảnh/video người dùng gửi (thả nhiều file cùng lúc ở màn hình chính) → thiếu thì tự tạo thẻ minh họa (biểu tượng + từ khóa) / ảnh stock nếu có key → đoạn nào trống quá ~6s cũng tự lấp (`illus.fill_gaps`).
- **Câu làm nổi bật ở phần quan trọng** (`illus.highlights`): chữ to pop + ting ở các câu chốt/quan trọng, ~2 câu/phút.
- **Màn hình chính thả NHIỀU file:** video lớn nhất = video thô; ảnh + video còn lại = tư liệu chèn vào (ảnh → images, video → B-roll).
- **Nhạc nền đủ nghe** (Hinton Reels: 0.75, ducking chỉ hạ ~8 dB) — không để nhạc nhỏ.
- **Chữ nhấn thưa:** tối đa ~3/phút, bỏ số trơn không đơn vị; Hinton Reels không hiện tiền.
- **Liên kết AI** (Cài đặt): Tự động = AI nào có key thì dùng (Claude → ChatGPT → Gemini, `gateway/brain/ollama.py: CLOUD`), không có thì Ollama trên máy, không có thì luật. **Nối AI không cần key (MCP)** = `engine/ai_links.py`: nút "Nối" ghi mục `hinton-edit` vào cấu hình Claude Desktop / Gemini CLI / Antigravity / Codex / Copilot (sao lưu .bak; Thắng đồng ý 22/10/2026). MCP rút gọn: `doc_y` → `rut_gon(bo=[...])`.
- Video phát mượt, phụ đề khớp lời (đồng hồ = video); âm thanh là khối SFX riêng kéo giãn được; video kéo giãn / ✂ cắt / xóa đoạn được.

### 6.5 Giao diện
- **Màn hình chính:** kéo-thả video, chọn template, chọn **tỷ lệ xuất** (mặc định "Giữ như gốc", có thể chọn nhiều), chọn chế độ (Tự động / AI Agent), nút **Dựng**.
- **Chỉnh khung hình:** chuyển tỷ lệ ngay trên preview, kéo khung cắt, đặt keyframe, chọn kiểu lấp khung (crop / nền mờ / nền màu), bật lưới vùng an toàn.
- **Tiến trình:** từng bước (Nghe chữ → Cắt → Bộ não → Ảnh → Render), có thể hủy.
- **Bản nháp & chỉnh sửa:** xem mục 6.5b.
- **Cài đặt:** API key từng provider, chọn model bộ não, provider ảnh AI, giới hạn ảnh AI, chế độ Nhẹ (máy yếu), thư mục xuất.

### 6.5b Bản nháp → chỉnh sửa → xuất
**Nguyên tắc:** bấm Dựng luôn ra **bản nháp** trước. Chỉ render file cuối khi người dùng bấm **Xuất**.

**Bản nháp:**
- Xem ngay trong app bằng **Remotion Player** (phát trực tiếp từ kế hoạch dựng, không cần render) → sửa xong thấy kết quả tức thì.
- Video gốc dùng **bản proxy độ phân giải thấp** để xem mượt trên máy yếu.

**Cách 1 — Sửa trực tiếp trên video:**
- **Bấm vào phần tử trên màn hình xem trước** (phụ đề, chữ nhấn, ảnh, logo) → sửa chữ, kéo vị trí, kéo co giãn kích thước, đổi màu/font/hiệu ứng.
- **Thanh thời gian đơn giản** (không phải timeline chuyên nghiệp): các làn Video / Chữ / Ảnh / Hiệu ứng / Nhạc / SFX; kéo hai đầu khối để chỉnh thời điểm xuất hiện và độ dài.
- **Sửa bằng transcript:** xóa chữ = cắt đoạn video; sửa lỗi chính tả = sửa phụ đề.
- **Thư viện bên cạnh:** kéo thả hiệu ứng, sound, ảnh vào thanh thời gian; đổi nhạc, chỉnh âm lượng.
- Chỉnh khung hình (mục 6.1b).
- **Hoàn tác / làm lại** (Ctrl+Z / Ctrl+Y), không giới hạn trong phiên.

**Cách 2 — Nhờ AI sửa:**
- **Khung chat trong app**, ra lệnh bằng tiếng Việt, ví dụ:
  - "Bỏ ảnh thứ 3, thay bằng ảnh phòng khách"
  - "Chữ nhấn to hơn, đổi sang màu cam"
  - "Hook mạnh hơn, có con số"
  - "Cắt bớt đoạn giới thiệu, video còn dưới 60 giây"
  - "Nhạc sôi động hơn, bớt hiệu ứng ở nửa sau"
- AI trả về **bản vá (patch)** cho kế hoạch dựng, không dựng lại từ đầu.
- App **đánh dấu những chỗ AI vừa đổi** trên thanh thời gian + nút **Giữ / Hoàn tác** cho từng thay đổi.
- Có thể chọn một phần tử rồi ra lệnh ("làm chữ này nảy mạnh hơn") → AI chỉ sửa phần tử đó.
- Sửa qua AI agent bên ngoài (Claude Desktop…) dùng chung cơ chế này qua MCP tool `sua_doan`.

**Kết hợp hai cách:**
- Phần tử người dùng đã sửa tay được **khóa**: AI không ghi đè, trừ khi người dùng ra lệnh rõ ràng.
- **Lịch sử phiên bản:** mỗi lần dựng/sửa lớn lưu 1 phiên bản (Nháp 1, Nháp 2…), xem lại và quay về được.

**Xuất:** chọn tỷ lệ (một hoặc nhiều), chất lượng → render bản cuối từ video gốc độ phân giải đầy đủ.

### 6.6 Hai chế độ
- **Tự động:** bấm Dựng → engine gọi bộ não qua gateway → render.
- **AI Agent:** người dùng điều khiển bằng AI của họ qua MCP (mục 6.7).

### 6.7 MCP server (cổng cho AI bất kỳ có hỗ trợ MCP)
Tools:
| Tool | Chức năng |
|---|---|
| `mo_du_an(video_path)` | Tạo dự án |
| `nghe_chu(project_id)` | Trả transcript + timestamp |
| `xem_khung_hinh(project_id, times[])` | Trả ảnh thu nhỏ |
| `danh_sach_template` / `danh_sach_hieu_ung` / `danh_sach_sound` | Trả catalog |
| `tim_anh_stock(query)` | Trả ảnh thu nhỏ ứng viên |
| `tao_anh_ai(prompt, template)` | Tạo ảnh (Canva AI mặc định) |
| `chen_anh(project_id, file_or_url, start, end, layout)` | Chèn ảnh agent tự lấy (vd: ảnh agent vừa tạo bằng Canva) |
| `ap_dung_ke_hoach(project_id, plan_json)` | Validate + lưu kế hoạch |
| `xem_truoc(project_id)` | Render bản nháp nhẹ, mở trong app |
| `sua_doan(project_id, instruction_json)` | Sửa một phần kế hoạch |
| `dat_khung_hinh(project_id, aspect, fill, keyframes?)` | Đổi tỷ lệ, kiểu lấp khung, khung cắt |
| `xuat_video(project_id)` | Render bản cuối |

- Chỉ được đọc/ghi trong thư mục `projects/` và thư mục video người dùng đã chọn.
- `xuat_video` và mọi thao tác xóa phải chờ người dùng bấm xác nhận trong app.
- Kèm hướng dẫn kết nối cho: **Claude Desktop** (ưu tiên, đóng gói Desktop Extension), Claude Code, Cursor, VS Code Copilot, Gemini CLI.

### 6.8 Skill Hinton — `skill/SKILL.md`
Viết bộ quy tắc nghề cho AI agent: quy trình gọi tool theo thứ tự, cách viết hook mạnh (vào thẳng vấn đề, có con số/xung đột), luật tiết chế, phong cách từng template, cách chọn ảnh, schema EditPlan.

---

## 7. Milestones (làm tuần tự, mỗi bước phải chạy được)

| # | Nội dung | Tiêu chí đạt |
|---|---|---|
| **M1** | Lõi dựng: Whisper, cắt lặng, lọc ồn, phụ đề cơ bản. Tự nhận diện kích thước, xuất giữ tỷ lệ gốc + chọn tỷ lệ sẵn (crop bám mặt / nền mờ / nền màu). UI tối thiểu (chọn video → chọn tỷ lệ → Dựng → mở file) | Video ngang và video dọc thật 1–3 phút đều xuất đúng tỷ lệ, phụ đề tiếng Việt đúng ≥ 95%, không vỡ bố cục |
| **M2** | **MCP server + Skill Hinton + kết nối Claude Desktop** (bộ não = agent, 0đ API) + EditPlan + validate + fallback luật cố định | Ra lệnh tiếng Việt trong Claude Desktop → có hook + chữ nhấn hợp lý; không mở agent vẫn xuất được video bằng luật cố định |
| **M3** | Remotion: thư viện hiệu ứng video/chữ/chuyển cảnh, sound tự gắn, ducking, 5 template, luật tiết chế. Bộ nhạc + SFX đóng gói sẵn, script import, tìm Freesound CC0. Thư viện hiệu ứng theo mục 6.2a (toàn bộ GL Transitions, hiệu ứng tự viết, overlay, Lottie chọn lọc, LUT riêng) | Mỗi template ra video khác phong cách rõ ràng, không lòe loẹt |
| **M4** | Chèn ảnh: ảnh người dùng → Pexels/Pixabay + chấm điểm → ảnh AI; nhãn "Ảnh minh họa". 12 kiểu chèn ảnh + luật chèn ảnh + preset phong cách (mục 6.4b) | **Không có ảnh sai bối cảnh**; ảnh chèn đều đạt ngưỡng chấm điểm; vị trí không có ảnh đạt thì tự bỏ |
| **M5** | **Bản nháp & chỉnh sửa** (mục 6.5b): xem trước tức thì bằng Remotion Player, sửa trực tiếp trên video, thanh thời gian đơn giản, sửa bằng transcript, **khung chat nhờ AI sửa** (patch + Giữ/Hoàn tác), khóa phần sửa tay, lịch sử phiên bản, undo/redo. Chỉnh khung hình bằng tay, xuất nhiều tỷ lệ, Cài đặt đầy đủ | Người không biết edit: sửa tay hoặc ra lệnh AI sửa đều thấy kết quả ngay, không mất phần đã sửa, xuất được nhiều kích thước |
| **M6** | Chế độ Tự động 0đ: bộ não + chấm ảnh bằng model chạy trên máy (Ollama); model vẽ ảnh trên máy; chế độ Nhẹ | Không mở agent, không mạng trả phí vẫn dựng được video có hook, ảnh đạt chuẩn |
| **M7** | (Tùy chọn, mặc định tắt) cổng trả phí: Claude API, OpenAI, Gemini, DeepSeek; Canva gọi trực tiếp từ app | Bật/tắt trong Cài đặt là chạy, không sửa code |

---

## 8. Chưa làm ở giai đoạn này (để sẵn chỗ trong kiến trúc)
- Server Hinton giữ key, đếm lượt, tính phí.
- Trạm trung chuyển MCP cho ChatGPT, Claude web/điện thoại.
- License, key kích hoạt, thanh toán.
- Đóng gói .exe/.dmg, ký app, tự cập nhật.
- Đăng thẳng lên TikTok/YouTube/Facebook.

---

## 9. Trạng thái triển khai

### Bản 0.2 (đã làm) — M1 + M2 + phần lớn M3, M4, M5
- **Luồng:** Thả video → chọn template / kích thước / bộ não (Tự động · AI Agent) → **Dựng bản nháp** → trình sửa → **Xuất** (1 hoặc nhiều tỷ lệ).
- **Bản nháp** (`engine/pipeline/pipeline.py: analyze`): nghe chữ, VAD, cắt lặng + từ đệm, dò mặt, proxy VP9 + giọng sạch Opus, EditPlan tự động (`engine/plan.py`): hook (câu có số/xung đột ở nửa đầu), chữ nhấn con số/giá/cảnh báo, zoom nhấn, chuyển cảnh ở vết cắt lớn, zoom xen kẽ, nhạc theo template, luật tiết chế 6.3. Ollama (nếu có) viết lại hook/caption.
- **Composition Remotion dùng chung** (`renderer/src/composition/HintonVideo.tsx`): xem trước bằng Remotion Player và xuất bằng `@remotion/renderer` (`renderer/render.mjs`, bundle dựng sẵn `renderer/bundle`) → bản xuất giống hệt bản nháp. Có: cắt theo `cuts`/`words.del`, crop bám mặt + khung chỉnh tay, nền mờ, nền màu, LUT, zoom xen kẽ, 5 hiệu ứng video, 3 chuyển cảnh, phụ đề Phudu highlight_word/plain/box, hook, chữ nhấn 4 kiểu, **12 kiểu chèn ảnh** + 5 hoạt cảnh, nhãn “Ảnh minh họa”, SFX gắn theo phần tử + SFX rời, nhạc nền lặp + ducking + fade.
- **Trình sửa** (`renderer/src/app`): bấm/kéo/co giãn chữ, ảnh, phụ đề trên video; thanh thời gian 6 làn kéo thả; thư viện (chữ, ảnh tải lên + Pexels/Pixabay, hiệu ứng, SFX nghe thử, nhạc nghe thử, phong cách); sửa bằng lời thoại (cắt chữ, sửa chính tả, làm chữ nhấn/hook); khung hình từng đoạn; undo/redo; phiên bản; tự lưu; tự khóa phần sửa tay.
- **Nhờ AI sửa** (`engine/aiedit.py`): lệnh tiếng Việt → danh sách thay đổi JSON Patch, Giữ/Hoàn tác từng thay đổi, viền cam chỗ AI đổi. Bộ não: Ollama (nếu có) → bộ luật tiếng Việt có sẵn (0đ).
- **MCP** (`mcp_server/server.py`, 16 tool) + `skill/SKILL.md`. Kết nối Claude Desktop: `installer/KET_NOI_CLAUDE_DESKTOP.bat`. Xuất từ Claude phải được người dùng bấm Đồng ý trong app.
- **Âm thanh:** `scripts/gen_audio.py` tự tổng hợp 9 mã SFX × 5 biến thể + 7 bài nhạc (4 tâm trạng) — của Hinton, không dính bản quyền. Thả thêm file vào `assets/sfx/<mã>/`, `assets/music/<tâm_trạng>/` là tự nhận.
- **Cài đặt:** `installer/CAI_DAT_HINTON_EDIT.bat` → cài vào `E:\HintonEdit` (nếu có ổ E), chuyển dữ liệu cũ, Python 3.12 + FFmpeg + Node LTS, pip + npm, tải chrome-headless-shell cho Remotion, mô hình Whisper, biểu tượng Desktop.

### Bản 0.3 (đã làm)
- **Phong cách của tôi** (`engine/styles.py`, `engine/stylelearn.py`, `renderer/src/app/Styles.tsx`): mỗi phong cách 1 dự án riêng; dán link (yt-dlp `tools/yt-dlp.pyz`) hoặc tải file video mẫu → đo nhịp đổi hình, khoảng nghỉ giữa câu, nhạc nền, chữ trên màn hình (vị trí/cỡ/màu nhấn), màu hình, khung mặt → suy ra thông số (chỉnh tay được) + `SKILL.md` riêng (dùng cho Claude Projects). Dùng như template `st_<id>`. MCP: `danh_sach_phong_cach`, `xem_phong_cach`, `hoc_phong_cach`, `cap_nhat_phong_cach`.
- Bản xem liền mạch (`engine/preview.py`, VP9/WebM), khóa chống dựng trùng; trình sửa chỉ cập nhật đầu đọc ~6 lần/giây (hết lặp tiếng, phụ đề khớp).
- Nút Thoát / Dựng lại trong trình sửa; dựng lại giữ bản cũ thành phiên bản.
- Âm thanh tách khỏi hiệu ứng/chuyển cảnh thành khối SFX riêng; làn + tab Chuyển cảnh riêng.
- Nhạc: chuẩn -12 LUFS, ducking chỉ hạ ~8 dB; tải nhạc của bạn lên (`assets/music/cua_toi`). Nhạc trend TikTok có bản quyền → thêm khi đăng trong TikTok.
- Giao diện trắng – đen – vàng.

### Bản 0.4 → 0.5.1 (21–22/10/2026, làm trong Claude chat, đã đồng bộ mã nguồn về máy)
- **Home:** thả NHIỀU file (video lớn nhất = video thô, ảnh → images, video khác → B-roll); chỉ hỏi Giữ nguyên / Rút gọn; ảnh luôn tự chèn; dòng "đang dùng: <bộ não>".
- **Cắt** (`engine/illus.py`): `remove_restarts` (lần nói lại phải bắt đầu cùng chữ; cụm ≤3 chữ phải lặp y hệt; cụm 4 chữ / 3 chữ có số lặp trong 6 s -> bỏ lần đầu + phần chen giữa), `segments` (chỉ ngắt ở ranh giới CÂU: dấu câu / nghỉ >0,45 s + chữ hoa đầu câu / nghỉ >1,2 s; gộp mẩu <6 chữ), `fix_drop` (giữ hook, ý cuối, CTA; bỏ mẩu lẻ loi), `condense_ideas` (luật). Rút gọn Tự động = ~1/2 lời sạch, 60–150 s.
- `keeps_of()` (plan.py) bỏ mẩu giữ <1,5 s không có lời — **`keepsOf()` trong renderer/src/composition/timeline.ts PHẢI giống hệt**, lệch là bản xem mượt không bao giờ khớp ("Đang cập nhật bản xem…" mãi).
- **Ảnh:** `fill_gaps` (không để >6 s chỉ có nói, từ khóa yếu -> dùng chủ đề chính), `_stock_photos` (pipeline.py): Pixabay ảnh + **Pixabay Videos** xen kẽ (≤12 video, tự chuyển bản xem VP9 540p `*.view.webm`, `src_url` = bản gốc khi xuất), mỗi thẻ 1 kết quả khác nhau. Renderer: có ảnh thật thì không vẽ thẻ; nhãn = từ khóa tiếng Việt (`card.text`); Ken Burns; thẻ tự vẽ nền tối có chuyển động; trong trình sửa video minh họa dùng `<video>` thường (không seek từng khung).
- **Bộ não** (`gateway/brain/ollama.py`): Liên kết AI = auto (key Claude → ChatGPT → Gemini, rồi Ollama, rồi luật) / gemini / claude / openai / none; Gemini 404 -> tự dò model Flash mới nhất (`_gemini_latest`). Nút cài Ollama 1 lần (`engine/ollama_setup.py`, qwen2.5:7b). Key lưu được vì đã có trong `DEFAULT_SETTINGS`.
- **Nối AI không key (MCP)** `engine/ai_links.py` + Cài đặt; MCP tool mới `doc_y`, `rut_gon`. Gemini CLI không còn cho đăng nhập Gmail cá nhân -> dùng Antigravity.
- Đầu đọc timeline chạy mượt (sự kiện `hinton-t` mỗi khung hình).
- **Quy trình cập nhật:** sửa mã -> `python -m py_compile` mọi file .py -> `cd renderer && npx tsc --noEmit && npm run build` (dist + bundle) -> đổi version ở `engine/api.py` + `renderer/src/app/api.ts` khi đổi engine -> bấm "Khởi động lại app".
- **Đang dở / cần làm tiếp:** chất lượng rút gọn vẫn phụ thuộc AI (Whisper tiếng Việt ít dấu câu); chưa kiểm tra tận mắt thẻ ảnh mới + video Pixabay trong bản xuất; Antigravity/Claude Desktop/Codex/Copilot chưa bấm Nối (mới Gemini CLI); Ollama chạy CPU chậm.

### Bản 0.5.2 (22/10/2026)
- **Whisper chạy GPU NVIDIA:** pip `nvidia-cublas-cu12` + `nvidia-cudnn-cu12` (9.x); `transcribe.add_cuda_dlls()` đưa `site-packages/nvidia/*/bin` vào đường tìm DLL. Máy RTX 4050 6 GB: video 6 phút 17 giây nghe xong 87 s (large-v3, float16). Bộ cài chỉ cài thư viện này khi có `nvidia-smi`; thiếu/lỗi thì tự về CPU như cũ.
- Máy này đã có devDependencies của renderer (vite, typescript) để `npm run build` được.

### Bản 0.5.3 (22/10/2026) — rút gọn bằng Ollama
- GPU không làm AI đọc "chuẩn hơn", chỉ nhanh hơn. Ollama vốn đã tự chạy GPU (qwen2.5:7b: 82% GPU / 18% CPU trên card 6 GB), rút gọn bài 6 phút mất ~15 s.
- Lỗi thật: qwen 7b bỏ quá tay (bài 6 phút -> còn 48 s khi đích 120 s). Thêm `illus.fit_target()` (gọi trước `fix_drop` trong plan.py): còn < 80% đích thì lấy lại ý điểm cao, ưu tiên ý sát đoạn giữ, tới ~95% đích -> còn 117 s, bỏ trọn 1 khối demo liền nhau.
- `ollama._chat`: `num_ctx` tự nới theo độ dài bài (mặc định Ollama 4096 = cắt âm thầm bài > ~12 phút).
- `transcribe`: giải phóng Whisper khỏi card ngay sau khi nghe (~3,8 GB) để Ollama có chỗ.
- Có key Gemini thì "Tự động" dùng Gemini, không dùng Ollama — Gemini rút gọn tốt hơn qwen 7b.

### Bản 0.5.4 (22/10/2026) — tự vừa sức máy khách
- `engine/hardware.py: info()` đo RAM (ngưỡng lùi 1 GB vì máy "8 GB" chỉ báo ~7,7), card NVIDIA (`nvidia-smi`), Apple Silicon -> tự chọn:
  | Máy | Nghe chữ | Bộ não Ollama |
  |---|---|---|
  | Card NVIDIA ≥ 4,5 GB | large-v3 · card · float16 | 7b nếu card ≥ 5,5 GB, không thì 3b |
  | Card 2,8–4,5 GB | large-v3-turbo · card · int8_float16 | 3b |
  | Không card, RAM ≥ 8 GB | large-v3-turbo · CPU · int8 | 3b (Mac M ≥ 16 GB / RAM ≥ 24 GB: 7b) |
  | RAM < 8 GB ("Máy yếu") | small · CPU (tự động) | không cài — dùng Nối AI (MCP) / key Gemini |
- Nút "Cài AI đọc hiểu" tải đúng model vừa máy (`ollama_setup.MODEL`); Cài đặt hiện dòng "💻 Máy … — nghe chữ bằng …".
- Đo thật (CPU 4 luồng, giả lập laptop): Whisper turbo 2 phút âm thanh = 83 s (6 phút video ≈ 4 phút); small = 40 s nhưng sai chữ nhiều hơn. qwen2.5:3b chỉ CPU rút gọn bài 6 phút = 37 s; sau `fit_target` ra đúng như 7b (117 s, cùng các ý giữ).
- Máy cũ/yếu hơn laptop đời mới thì chậm hơn ~2–3 lần — vẫn chạy, chỉ lâu hơn.

### Bản 0.5.5 (22/10/2026) — Thắng góp ý: cắt lặp, ảnh giật, ảnh che màn hình, ảnh chưa liên quan
- **Cắt lặp** (`illus.remove_restarts`): lần nói hỏng chỉ bỏ khi chữ mang nghĩa của nó ĐỀU có trong lần nói lại (cho mất 1 chữ nếu ≥5 chữ & giống ≥75%) — trước đây cắt nhầm mục liệt kê "quản trị DOANH NGHIỆP, quản trị khách hàng…" và cả CTA "Anh em comment Skill…". Cụm lặp có phần chen giữa mở đầu giống cụm (câu liệt kê) -> chỉ bỏ khi cả khối lặp y nguyên.
- **Ảnh giật**: `Media` trong `ImageFx` (HintonVideo.tsx) là HÀM gọi thẳng, không phải component lồng (component khai báo trong component bị React gỡ/tạo lại mỗi khung -> `<video>` tải lại liên tục). KHÔNG đổi lại thành `<Media/>`.
- **Ảnh không dừng theo**: `BrollVideo` bám đồng hồ `editorMedia.video` (dừng/phát/tua theo). Đã thử bằng nút phát/dừng thật trong trình sửa.
- **Ảnh che màn hình**: `illus.screen_spans(faces)` = đoạn không có mặt người (quay màn hình/sản phẩm, gộp mặt "ảo" ≤2 s) -> `plan.screen_spans`, KHÔNG chèn ảnh tự động / ảnh người dùng dư vào đó. Ảnh tự chèn mặc định `pip_card` nhỏ (dọc: w 0.38, y 0.2 — trên đầu, không che mặt; ngang: w 0.28), khung 4:3; muốn phủ kín thì người dùng tự đổi kiểu.
- **Ảnh liên quan hơn** (`pipeline._image_context` + `ollama.image_queries`): bộ não đọc câu trước/đang nói/sau -> truy vấn tiếng Anh cụ thể + nhãn tiếng Việt, hoặc `bo` (chỉ giữ thẻ chữ, `no_stock`). AI mạng đọc cả loạt; AI trên máy hỏi TỪNG chỗ (qwen đọc cả loạt hay chép trùng). Kiểm tra: truy vấn ASCII 2–7 chữ không dấu phẩy, nhãn phải có trong câu, trùng thì dùng truy vấn luật. Gemini tốt hơn qwen 7b rõ rệt.
- `ollama._chat`: AI mạng lỗi tạm thời (503/429/quá giờ) -> thử lại 1 lần rồi tự dùng Ollama; `ollama.LAST["model"]` = bộ não thực sự trả lời. `_local()` ưu tiên model Cài đặt -> model vừa sức máy -> bản lớn nhất cùng họ.
- Môi trường lệnh của Claude Code không chạy được `remotion.exe` (spawn UNKNOWN) -> không dựng ảnh tĩnh/xuất thử được từ đó; app tự chạy thì xuất bình thường (đã xuất 21/10). Kiểm tra giao diện bằng trình duyệt + engine tạm ở cổng khác.

### Bản 0.5.6 (28/10/2026)
- **Bỏ hẳn công tắc Chế độ Nhẹ** (Thắng yêu cầu) ở màn hình chính + Cài đặt; bỏ `light_mode` khỏi `DEFAULT_SETTINGS`. `transcribe.pick_model(setting, device)` tự quyết theo `hardware.info()`: chỉ máy RAM < 8 GB dùng `small`. Không thêm lại công tắc này.

### Bản 0.5.7 (28/10/2026) — Gemini dùng bản mới nhất
- Trước: Gemini ghi cứng `gemini-2.5-flash`, chỉ dò bản mới khi 404 (2.5 vẫn chạy nên không bao giờ lên đời). Giờ `model()` dò bản Flash mới nhất tài khoản được dùng ngay lần đầu (`_gemini_latest`, nhớ trong `_GEMINI_PICK`, danh sách mới->cũ ở `_GEMINI_ALL`).
- Bản mới quá tải (503 — đo 28/10: 3.8, 3.7 và cả 2.5 quá tải; 3.6, 3.5 chạy ~2 s) -> `_chat` lùi dần tối đa 3 bản Flash kế tiếp, nhớ bản chạy được; hết mới dùng Ollama.

### Bản 0.5.8 (28/10/2026)
- **Windows Smart App Control BẬT** (máy Thắng, `HKLM\SYSTEM\CurrentControlSet\Control\CI\Policy VerifiedAndReputablePolicyState=1`) chặn file chưa ký: PyAV (`av/*.pyd`) và `remotion.exe` (bộ giải mã Remotion -> XUẤT VIDEO hỏng, cũng là lỗi "spawn UNKNOWN" ngày 22/10). Không đổi thiết lập bảo mật thay người dùng — Thắng tự tắt trong Windows Security nếu muốn xuất.
  - `transcribe.no_av()`: av nạp lỗi -> thay module rỗng (app luôn đưa mảng âm thanh, không cần av). Gọi trước MỌI import faster_whisper (transcribe, speech_regions, prefetch). Trước đây `speech_regions` lặng lẽ trả rỗng khi av lỗi -> mất cắt lặng.
- **Bỏ `initial_prompt` của Whisper**: large-v3 (chạy card) chép nguyên câu mồi ("Giá chỉ 2,5 tỷ đồng") và nuốt ~30 s đầu video. KHÔNG thêm lại câu mồi.
- **Tên phong cách tự đặt** (`styles.auto_name/apply_auto_name`): học xong, tên chưa tự đặt (`name_auto`) -> "Kiểu <chủ kênh>" (yt-dlp `uploader`; không có -> theo đặc trưng), mô tả = "Cắt rất nhanh · ~47 lần đổi hình/phút · chữ vàng · không nhạc" (nhịp theo số lần đổi hình, màu theo sắc độ `_color_name`). Người dùng tự đặt tên -> giữ. Id/mã `st_<id>` không đổi. Màn hình chính hiện mô tả dưới tên (`catalog.templates[*].desc`).
- **Cửa sổ app tự tải lại** khi engine lên bản MỚI HƠN giao diện (kiểm tra mỗi 10 s; trong trình sửa chỉ hiện nút Tải lại); trang gốc `Cache-Control: no-store`. Thanh trên hiện `Bản {APP_BUILD}`.

### Bản 0.5.10 (28/10/2026) — xuất video khi Windows chặn remotion.exe
- Thắng KHÔNG muốn tắt Smart App Control -> bỏ `OffthreadVideo` (cần `remotion.exe`) khi xuất. `pipeline._h264_copy`: FFmpeg (đã ký, không bị chặn; ffmpeg.exe trong gói Remotion cũng chạy) tạo **bản trung gian H.264** `work/master_<L>p<fps>.mp4` (NVENC nếu có, `-hwaccel auto`, keyframe 0,5 s, HDR HLG/PQ -> bt709 bằng zscale+tonemap hable) — video iPhone là HEVC 10-bit HDR, trình duyệt dựng hình không đọc được. `_master_long_side`: đủ nét cho khung xuất + 20% (9:16/4:5/1:1 từ gốc 4K dọc -> 2304p; 16:9 -> giữ 3840p). Chỉ giữ 1 bản trung gian mới nhất / dự án. Video minh họa -> `work/broll/*_<fps>.mp4` (≤1080p), `item.render_url`.
- Composition: `props.renderSrc` -> `<Video>` (SourceVideo `offthread=false`); video minh họa `<Video loop>` từ `render_url`. Không có renderSrc mới dùng OffthreadVideo (code cũ).
- Đo thật (dự án tran minh 95 s, gốc HEVC HDR 4K60, xuất 4:5 60 hình/s qua API app): bản trung gian 72 s + dựng ~6 phút, không đứng hình (freezedetect), tiếng -17,8 dB như bản cũ, màu đúng hơn bản cũ (cũ nhạt do HDR). File `output/hinton_4x5_1080x1350_crop.mp4` là bản thử này.

### Bản 0.5.11 (28/10/2026) — nhịp dựng "nói với bạn / cho bạn xem" (học cách cắt của SeeCut)
- SeeCut (github.com/YeJe-cpu/SeeCut) dùng **PolyForm Noncommercial** -> KHÔNG chép mã/tài liệu/tài sản của nó (Hinton là thương mại). Chỉ học Ý TƯỞNG, tự viết lại cho tiếng Việt.
- `engine/beats.py` (mới): gắn CHỨC NĂNG cho từng Ý (`illus.segments`, không dùng câu cắt vụn 14 chữ): mở đầu, tạo lòng tin, chốt, sửa hiểu lầm, chuyển ý, kết (= "nói với bạn") / ví dụ, giải thích, liệt kê, con số, nỗi đau–mong muốn, giới thiệu sản phẩm (= "cho bạn xem") / kể. Luật regex tiếng Việt (`RULES`), lưu `plan["beats"]` (AI agent đọc được).
- plan.py: câu "nói với bạn" (trừ mở đầu, kể cả lời kết) = `speaker_spans` -> không chèn ảnh (pick_illustrations + fill_gaps xét cả 3 s ảnh hiện); câu chốt / sửa hiểu lầm ≥ 1,5 s -> `slow_zoom` đẩy máy vào (≤ 2/phút, cách ≥ 12 s, chỉ preset có zoom). Nhịp lấp chỗ trống theo vị trí `pace_gap`: 20% đầu 3,5 s, giữa 6 s, 10% cuối không lấp.
- Âm thanh: `SFX_SHIFT` khi tách SFX (whoosh/swoosh −0,08 s vắt qua điểm cắt, boom +0,12 s); `tame_sfx` trong `finalize`: không 3 tiếng trong 3 s, ≤ 0,7 tiếng/s, không 2 tiếng cùng loại cách < 1,5 s; ưu tiên hook > cảnh > câu chốt > chữ nhấn > hiệu ứng > chuyển cảnh > ảnh; SFX khóa / người dùng thêm luôn giữ.
- Đo (tran minh 90 s + video 6 phút): 0 ảnh đè câu "nói với bạn", đẩy máy đúng câu chốt/sửa hiểu lầm, tối đa 2 tiếng/3 s.
- Lưu ý khi sửa mã bằng heredoc trong Claude Code: `\\` bị rút còn `\` -> chuỗi Python có `\b`, `\n`, `\d` bị vỡ. Dùng công cụ Edit cho dòng có dấu `\`.

### Bản 0.5.12 (28/10/2026) — gói Gemini Pro: tạo ảnh bằng Nano Banana (Antigravity) / Google Flow
- **Google Flow (flow.google.com) KHÔNG có API công khai** (tra 28/10/2026; Flow dùng credit gói Google AI: Pro 1.000/tháng, ai cũng có 50/ngày). KHÔNG điều khiển trang Flow bằng trình duyệt tự động / mượn đăng nhập (dễ hỏng, rủi ro điều khoản Google).
- Đường hợp lệ 1 — **AI Agent:** Antigravity (đăng nhập gói Google AI Pro) có sẵn tạo ảnh Nano Banana. MCP mới: `cho_can_anh(project_id, tat_ca)` -> chỗ chờ ảnh (thẻ chữ / `no_stock`) + câu đang nói + prompt tiếng Anh; `thay_anh(project_id, image_id, file_or_url, source)` -> thay đúng chỗ, giữ thời điểm/kiểu/vị trí, khóa ảnh. `tao_anh_ai` + `skill/SKILL.md` hướng dẫn: vẽ -> tự chấm ≥ 8/10 -> thay_anh.
- Đường hợp lệ 2 — **nút "🎨 Tạo ảnh bằng Google Flow"** (Inspector, ảnh đang chọn): chép prompt vào bộ nhớ tạm + mở flow.google.com; người dùng tự tạo, tải về, bấm ảnh ở tab Ảnh để thay.
- **Antigravity ĐÃ NỐI** (28/10, Thắng nhờ): `~/.gemini/antigravity/mcp_config.json` + `~/.gemini/config/mcp_config.json` (file cũ trống, .bak 0 byte). Bắt tay MCP thử OK: 24 công cụ. Còn chưa nối: Claude Desktop, Codex, Copilot.
- `engine/imageprompt.py`: prompt theo thẻ bối cảnh 4.3 (chủ đề, câu đang nói + câu trước, đối tượng = truy vấn ảnh, người Việt, khung theo kiểu chèn: pip_card 4:3…, cấm chữ/logo/watermark/UI giả). API `GET /api/projects/{pid}/image-prompts?all=`.

### Bản 0.5.13 (28/10/2026) — Thắng: "lỗi lặp vẫn nhiều" -> sửa 6 chỗ làm câu vụn / mất chữ
Đo trên bản nháp thật (video 6 phút + tran minh). Phần lớn lỗi KHÔNG phải sót lặp mà là CẮT SAI RANH GIỚI:
1. `plan.protect_words()` (gọi trước "dọn mẩu vụn" trong build_auto_plan): chỗ cắt tự động không được lẹm vào chữ đang giữ — đệm ±0,03 s từng nuốt "doanh [nghiệp]", "của [mình]", "làm [xong]". Chỉ lúc dựng tự động (cắt tay của người dùng giữ nguyên).
2. "Dọn mẩu vụn" chỉ bỏ mẩu 1–2 chữ khi là chữ đệm / mảnh lặp của 6 chữ ngay sau — phong cách cắt gắt có rất nhiều đoạn ngắn, trước đây xóa cả "toàn AI", "kế", "format".
3. `cutter.MIN_KEEP` 0,25 -> 0,12 s (mọi đoạn đều chứa chữ; 0,25 nuốt chữ ngắn đứng riêng).
4. `remove_restarts`: (a) bỏ luôn PHẦN ĐẦU lần nói hỏng (≤ 2 chữ sau ranh giới, khi lần nói lại bắt đầu lại câu: chữ hoa / nghỉ ≥ 0,3 s) — "PHẦN MỀM quản trị… | Quản trị…", "NÓ SẼ đẩy | … | Đẩy lên…"; không áp cho lặp ngắn y nguyên giữa câu ("comment SKILL bên dưới | bên dưới" giữ "skill"). (b) nới "mất 1 chữ" KHÔNG áp khi lần sau có chữ mang nghĩa mới (liệt kê "không biết HOSTING là gì | không biết TÊN MIỀN là gì"). (c) lần hỏng không bắt đầu ở chữ khép cụm có dấu phẩy ("cửa hàng NHỎ, doanh nghiệp nhỏ, …" là liệt kê). (d) "này này" dính liền (< 0,5 s) -> giữ 1.
5. `illus.condense` "câu đệm" chỉ khi câu ĐỨNG RIÊNG (dấu câu / nghỉ ≥ 0,5 s trước) — câu ở đây là mẩu 14 chữ, đuôi câu thật ("ước | mơ đó.") từng bị xóa.
- Kết quả: tran minh giữ đủ ý, chỉ cắt 2 lần nói lại thật; video 6 phút cắt 31 chỗ, 0 chữ đang giữ bị mất. Kiểm tra nhanh: in lời còn giữ theo `keeps_of` + đếm chữ không `del` mà nằm ngoài keeps (phải = 0).

### Bản 0.5.14 (28/10/2026) — cắt lặp KẾT HỢP: code đề xuất, AI đọc chữ duyệt, code cắt
- Thắng chọn kết hợp (không đưa VIDEO cho AI: mốc thời gian AI xem video lệch 0,5–1 s, cắt lặp cần chính xác từng chữ; tốn lượt; trái 4.1).
- `illus.remove_restarts(words, maybe)`: ngoài chỗ luật cắt (`ws` = chữ, `before`/`after` = ngữ cảnh) còn ghi chỗ LƯỠNG LỰ (giống nói lại nhưng luật giữ: nghi liệt kê / bắt đầu ở chữ có dấu phẩy) vào `maybe`.
- `plan._ai_review_restarts`: chỗ lặp Y NGUYÊN liền nhau cắt luôn không hỏi; còn lại gửi `ollama.review_restarts` (chỉ AI MẠNG; nhóm 12 chỗ/lần, 40 s/lần, `_chat(local_ok=False)` — không lùi về qwen vì qwen phân biệt kém). AI bảo GIỮ chỗ luật cắt -> trả chữ lại; AI bảo CẮT chỗ lưỡng lự -> cắt nếu không đụng chữ đã xử lý. Nhóm lỗi -> các chỗ đó theo luật. `plan["restart_brain"]` ghi tóm tắt.
- Đo 28/10: tran minh — Gemini đồng ý luật 5/5. Video 6 phút — 41 chỗ, đồng ý 36, khác 5 (đều hợp lý: giữ câu rõ hơn, bỏ đoạn lủng củng); 104 s khi gửi cả 41 (nay chỉ gửi chỗ cần hiểu nghĩa). Gemini hết lượt miễn phí -> tự theo luật sau 18 s.

### Bản 0.5.15 (28/10/2026) — quét TOÀN BỘ video tìm lần QUAY LẠI (chữ + cảnh + âm thanh)
- `engine/takes.py: find_retakes()` (gọi trong build_auto_plan ngay sau `remove_restarts`, cần `media={"proxy","wav"}` — pipeline truyền vào): chia lời thành câu (dấu câu / nghỉ ≥ 0,45 s / chữ hoa, ≤ 20 chữ), so mọi cặp câu cách ≤ 120 s. Chỉ cắt khi đủ 3 dấu hiệu: (1) CHỮ: giống ≥ 80%, không mất chữ mang nghĩa, ≤ 1 chữ mang nghĩa mới, câu sau bắt đầu bằng chữ đầu câu trước; (2) CẢNH: bố cục ảnh xám 18×32 (2 khung/s từ proxy) tương quan ≥ 0,6 + cùng có/không có mặt (faces); (3) ÂM THANH: cả hai là tiếng nói (VAD ≥ 50%) + độ to chênh ≤ 6 dB. Giữ lần SAU, trừ khi lần sau thiếu ≥ 30% chữ. Đi qua AI duyệt như restarts (kèm `again` = câu nói lại). `plan["retake_report"]` ghi lý do.
- Đã thử: màu cả khung KHÔNG phân biệt được cảnh (nói trước camera vs quay màn hình vẫn 0,95) -> dùng bố cục xám + mặt người; sắc giọng (spectral centroid) dao động quá nhiều trong cùng 1 giọng -> chỉ dùng độ to + VAD.
- Đo: 2 video thật không có lần quay lại xa (các câu giống nhau đều là nhắc lại cố ý / khác ý) -> 0 cắt, đúng; quay lại giả lập cách 40 s -> bắt được (chữ 100%, cảnh 0,89, −15/−15 dB). Quét mất 2–4 s / video.
- AI duyệt: tổng ≤ ~60 s, nhóm lỗi hết chuỗi Gemini -> các nhóm sau theo luật. AI KHÔNG ổn định giữa các lần chạy (cùng video: lần 1 đổi 5 chỗ, lần 2 đổi 0) -> luật luôn là nền.

### Bản 0.5.17 (28/10/2026) — thanh thời gian đuổi theo đầu đọc
- `Timeline.tsx: follow(x)`: đầu đọc chạm ~92% bề ngang khung `.tlbody` (hoặc ra ngoài vùng nhìn, vd tua bằng Lời thoại) -> lật trang, đầu đọc về ~8%. Gọi ở CẢ 2 đường cập nhật đầu đọc: sự kiện `hinton-t` (mỗi khung hình) và `useEffect([time])` (đồng hồ chậm ~6 lần/s — cửa sổ chạy nền không có `hinton-t`). Không tự cuộn khi đang kéo khối (`drag`) / kéo thước (`scrubbing`).
- Kiểm tra: bắn `hinton-t` 20 s -> cuộn tới 3904 px; tua bằng chữ cuối lời thoại (93 s) -> cuộn 1997 -> 17889 px, đầu đọc trong khung. Khung trình duyệt của Claude Code chạy ẩn nên không phát thử được thật.

### Bản 0.6.0 (28/10/2026) — chế độ GIỌNG ĐỌC + HÌNH MINH HỌA (học từ MoneyPrinterTurbo, MIT)
- MoneyPrinterTurbo (github.com/harry0703/MoneyPrinterTurbo, MIT — dùng thương mại được): kịch bản -> giọng TTS -> từ khóa cho CẢ bài -> video stock -> ghép đủ độ dài giọng (clip ≤ 5 s, chuyển cảnh fade/slide/zoom) -> phụ đề -> nhạc. Hinton đã có phần lớn (và theo TỪNG CÂU, đúng thời điểm); cái còn thiếu là video KHÔNG có người nói -> làm chế độ này (viết lại, không chép mã).
- Thả FILE GHI ÂM (mp3/m4a/wav/aac/ogg/opus/flac/wma) ở màn hình chính (hoặc MCP `mo_du_an`): `api._voice_to_source` tạo `source.mp4` nền tối 1080×1920 chứa tiếng, `project.json voice_only=true`; ảnh/video thả kèm = tư liệu ưu tiên. Mọi bước như video thường (nghe chữ, cắt lặng/lặp, AI duyệt, phụ đề, nhạc, hook).
- `illus.broll_slots`: hình PHỦ KÍN liên tục — 1 cảnh / câu (dấu câu, nghỉ ≥ 0,45 s, chữ hoa), câu > 5 s chia ở ranh giới chữ, cảnh < 1,6 s gộp; mỗi cảnh chồng 0,35 s lên cảnh sau (hòa cảnh, không chớp đen); `broll_full`, anim fade. Bỏ pick_illustrations / fill_gaps / screen_spans / đẩy máy khi `voice_only`.
- `_stock_photos` khi voice_only: mọi cảnh (không giới hạn 24), ưu tiên VIDEO (`search_videos(big=True)`: bản large ~1920, 4K -> medium, bỏ < 1280 px), thiếu -> ảnh + `ken_burns`; `_image_context` không bỏ cảnh khi AI bảo "bo".
- `stock.search_videos` (mọi chế độ): CHỈ `video_type=film` (loại animation của Pixabay là HUD "loading", phông xanh…), chặn nhãn `BAD_VIDEO_TAGS`, clip phải có ≥ ½ số từ truy vấn trong nhãn (≤ 3), trùng nhiều xếp trước.
- Đo (tách tiếng video tran minh ra MP3 -> dự án "THU_giong_doc_Claude.mp3"): 26 cảnh phủ kín 0,1–92,4 s không lỗ hổng; dựng 5,5 phút, xuất 3,4 phút (83 MB); không đứng hình / khung đen. Lần 1 có 2/26 clip sai (HUD loading, phông xanh) -> thêm lọc film + nhãn; sau lọc 8/26 cảnh chuyển sang ảnh + Ken Burns. Còn lọt clip lệch nghĩa nhẹ -> cần AI xem hình chấm điểm (4.3).
- Chưa làm: giọng đọc từ kịch bản (TTS) — MoneyPrinterTurbo dùng edge-tts (API không chính thức của Microsoft), cần hỏi chủ sản phẩm trước.

### Còn thiếu / cần làm tiếp
- Chấm điểm ảnh CLIP tự động + tự tìm ảnh trong chế độ Tự động (hiện: người dùng chọn ảnh, hoặc Claude chấm qua MCP).
- `behind_head` / `text_behind_head` thật cần tách nền người (hiện: ảnh nửa trên mờ dần / chữ lớn mờ).
- GL Transitions, Lottie, overlay video, script import_audio/import_effect, Freesound tải về kho (đã có API tìm).
- Bọc Electron (hiện mở bằng cửa sổ app của Edge/Chrome), DeepFilterNet, MediaPipe, FFmpeg LGPL khi đóng gói bán.
- **License Remotion:** miễn phí cho cá nhân/công ty ≤3 người; Hinton Media cần kiểm tra và mua Company License trước khi dùng thương mại/bán.
- Lưu ý: `opencv-python-headless<5`, `mcp<2` (FastMCP).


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

### Bản 0.7.1 (28/10/2026) — ĐỌC HẾT LỜI THOẠI rồi mới đặt ảnh + câu nổi bật; ảnh luôn có chuyển động
- Thắng: "ảnh chưa có hiệu ứng, chưa đúng nội dung đang nói; phải đọc qua lời thoại rồi mới chèn vào chỗ hợp lí".
- **Lỗi của 0.7.0:** `computeMotion` được gọi trong HintonVideo.tsx nhưng CHƯA ĐƯỢC VIẾT (tsc báo lỗi, bản dựng vẫn ra vì vite không kiểm kiểu) -> `broll_full` / `ken_burns` lỗi khi chạy. Đã viết `renderer/src/composition/motion.ts`. Sau khi sửa renderer LUÔN chạy `npx tsc --noEmit`.
- `pip_card` (kiểu ảnh tự chèn mặc định): khung đứng yên + trôi nhẹ, ẢNH BÊN TRONG chuyển động theo `item.motion`. `plan.build_auto_plan` gán `motion` xoay vòng `MOTIONS` (zoom_in, pan_left, zoom_out, pan_right, diagonal) cho mọi ảnh chưa có motion/keyframes.
- **`ollama.plan_visuals` + `plan._brain_visuals`:** gửi TOÀN BỘ lời thoại (từng Ý `illus.segments`, mốc giây, ý "nói với bạn"/màn hình ghi KHÔNG ẢNH) cho bộ não 1 lần -> chỗ ảnh (cụm chữ nguyên văn + truy vấn tiếng Anh theo nghĩa cả câu + nhãn) và câu nổi bật. Code kiểm: cụm chữ phải có trong ý (cho lệch số ý ±1 — qwen hay lệch), nhãn/câu nổi bật phải là lời người nói (≥70% chữ, AI nhỏ hay dịch sang tiếng Anh), bỏ chữ đệm đầu/cuối (`_tidy`), truy vấn chung chung (`GENERIC_Q`) -> chỉ thẻ chữ; `_brain_images`: không đè chỗ bận, không trong 1 s đầu, cách ≥ 4 s, hiện 2,2–3,5 s; câu nổi bật cách nhau ≥ 8 s. Chỗ do bộ não chọn có `brain: true` -> `_image_context` không hỏi lại. Không có AI / lỗi -> luật từ điển như cũ (`pick_illustrations`, `illus.highlights`). `plan["visual_brain"]` ghi tóm tắt.
- Đo (video 6 phút "nguyen quang minh xong 2", Gemini hết lượt 429 -> qwen 7b): ~30 s; ảnh đúng lúc nói "doanh nghiệp", "quản trị khách hàng", "AI", "web". Video này quay màn hình 65–377 s nên chỉ có chỗ ảnh ở phút đầu (đúng luật không che màn hình). qwen chọn câu nổi bật còn yếu; Gemini tốt hơn rõ (chưa đo được vì hết lượt).

### Bản 0.7.2 (28/10/2026) — bộ chuyển cảnh + hiệu ứng TỰ VIẾT, chọn theo nội dung
- Thắng chọn làm trước "chuyển cảnh + hiệu ứng tự viết". GL Transitions cần 2 hình cùng lúc (cảnh trước + cảnh sau) — trình sửa phát 1 video liền mạch nên không có -> tự viết chuyển cảnh kiểu app ngắn (tác động lên khung hình quanh điểm cắt), là tài sản của Hinton.
- `renderer/src/composition/fx.tsx`: `fxExtra` (phóng/xoay/dịch/nhòe/sáng/màu cho lớp video, gộp vào `fxTransform`) + `FxOverlay` (lớp phủ trên video, dưới chữ).
  - Chuyển cảnh mới (9): zoom_blur, spin_blur, whip_up, flash_zoom, dip_black, shutter, iris, light_leak, streak.
  - Hiệu ứng hình mới (8): handheld, bw_to_color, pulse, glow_pop, vignette_focus, light_sweep, sparkle, confetti. Chữ: `pop_3d` (khối 3D).
- `catalog.FX_SETS[preset]`: bộ chuyển cảnh / hiệu ứng mỗi phong cách được dùng khi dựng tự động (`FX_DEFAULT` cho phong cách tự học).
- `plan._auto_fx` (sau khi đặt ảnh): chuyển cảnh chỉ ở VẾT CẮT THẬT đầu ý "chuyển ý" / tâm trạng `chuyen_y_lon` / đổi "nói với bạn" <-> "cho bạn xem" (cách ≥ 15 s), ≤ 3/phút; hiệu ứng theo chức năng câu (beats) + tâm trạng (`ollama.plan_visuals` trả thêm `moods`): kết -> pháo giấy, giới thiệu -> ánh quét, kể chuyện cũ ("ngày xưa, hồi đó…") -> đen trắng bừng màu, nỗi đau -> tối viền, câu chốt / cao trào -> bừng sáng / phóng nhịp, vui / bất ngờ -> hạt sáng, con số -> phóng nhịp, kể -> rung tay. Mỗi mã ≤ 1 lần / 1,5 phút, cách nhau ≥ 6 s, không phủ lên đoạn quay màn hình (trừ ánh quét).
- `enforce_restraint`: hiệu ứng NỀN (`AMBIENT_FX`: handheld, bw_to_color, vignette_focus, sparkle, confetti) không tính là điểm nhấn; chuyển cảnh chỉ cần cách lúc ảnh bật ra ≥ 1,5 s (trước đây luật giãn cách xóa sạch vì ảnh dày).
- Kéo hiệu ứng từ thư viện: độ dài mặc định theo mã (`FX_DUR` trong Timeline.tsx).
- Đo kế hoạch dựng (qwen): tran minh -> tối viền ở câu nỗi đau, phóng nhịp ở câu chốt, pháo giấy ở lời kết; video 6 phút -> phóng nhòe / lia dọc ở "Tiếp theo là…". CHƯA xem tận mắt từng hiệu ứng trong bản xuất.

### Bản 0.7.3 (29/10/2026) — dựng giống 3 reels mẫu của Thắng: CẢNH ĐỒ HOẠ do bộ não viết + 3 bộ giao diện
- Reels mẫu (facebook share/r/1CGnguVqmT = 19byvpSXHW, 19jTPuQGF7, 1DQm7dhqvo): gần như KHÔNG ảnh stock; hình minh họa = cảnh đồ hoạ dựng từ lời nói. Mỗi video 1 giao diện: kính mờ xanh lá / pastel hồng chữ có chân nghiêng / đỏ đen chữ mono.
- **Bộ não viết cảnh:** `ollama.plan_visuals(..., n_scene)` thêm mục `scenes` (`SCENE_SPEC`: list, check, progress, strike, compare, number, chart, chat, terminal, focus). `plan._scene_item` kiểm: chữ ≥ 60% là lời người nói (ý đó ± 1 ý), số phải có trong lời, mục không trùng nhau; cảnh cách ≥ 10 s, không trong 3 s đầu, không đè đoạn quay màn hình. Nội dung ở `emphasis_text[*].data`, `text` = bản tóm "a|b|c" (tương thích cũ). Có cảnh bộ não -> bỏ cảnh luật (`_auto_scenes` chỉ bắt câu có dấu phẩy, Whisper ít dấu phẩy).
- **Gemini treo**: `_chat` hỏi thử 12 s trước bài dài; bản treo bỏ qua 15 phút, bản quá tải 2 phút (`_GEMINI_OK/_GEMINI_BAD`). Đo 29/10: 3.8 & 3.7 treo, 3.6 lúc chạy lúc 503, 3.5 trả lời 18 s.
- **Renderer** `renderer/src/composition/scenes.tsx`: `THEMES` (glass/pastel/dark), `SceneFx` mới (thay bản cũ, đọc được cả cảnh cũ), `focusAmount` -> VideoLayer thu người nói vào khung viền sáng. Font mới (OFL, `assets/fonts`): Playfair Display Italic (VF), JetBrains Mono (VF). Từ khóa phụ đề theo giao diện (pastel: chữ có chân nghiêng, viết thường). Hook có số -> số chạy lên (`countUp`).
- `plan["scene_theme"]` (preset có `scenes`): xoay vòng theo nội dung; pastel/dark đổi màu nhấn phụ đề theo giao diện; đổi ở Thư viện -> Phong cách -> Giao diện cảnh. `catalog.SCENE_THEMES`, 6 mã cảnh mới trong `TEXT_EFFECTS` + 6 mẫu kéo thả trong Thư viện.
- `plan["graphics_only"]`: Hinton Reels + bộ não ra cảnh -> KHÔNG tự chèn ảnh stock / thẻ lấp chỗ trống (ảnh người dùng gửi vẫn chèn, tránh cảnh). Không có AI -> chèn ảnh như cũ.
- Đã xem tận mắt trong trình sửa (dự án thử `20261029-170000-thucanh` = bản sao tran minh, source.mov là hard link): cảnh danh sách pastel, terminal đỏ đen, terminal kính mờ hiện đúng. CHƯA xem: chart, chat, focus, progress, strike trên video thật; CHƯA xuất file.

### Bản 0.7.4 (29/10/2026) — bỏ thẻ tự vẽ; cảnh đồ hoạ vẫn có khi Gemini hết lượt
- Thắng: thẻ tự vẽ (biểu tượng + 1 chữ, vd "ĐẾN") XẤU -> KHÔNG tạo nữa. `pipeline.analyze`: sau `_stock_photos` bỏ mọi ảnh `source == "card"` (chưa có ảnh thật); renderer cũng không vẽ ảnh không có url/file (bản nháp cũ). Ngoại lệ: chế độ giọng đọc (`voice_only`) giữ thẻ để khỏi màn hình đen. KHÔNG thêm lại thẻ tự vẽ.
- Lý do "tạo mới không ra cảnh": Gemini miễn phí hết lượt (429) / 3.8–3.7 treo -> lùi về qwen; qwen đọc cả bài viết cảnh hỏng (dịch tiếng Anh/Trung, chép 1 cảnh cho mọi ý) -> bị loại hết -> 0 cảnh.
- Sửa: cảnh qwen viết khi đọc cả bài bị bỏ; `plan._local_scenes`: CODE chọn chỗ + kiểu cảnh theo chức năng ý (`SCENE_FOR`), qwen viết TỪNG cảnh theo mẫu JSON (`ollama.scene_one`, `SCENE_SHAPE`), viết sai -> `_rule_scene` (con số / câu chốt dựng thẳng từ lời nói). Chạy cả khi Gemini viết quá thưa (< 1 cảnh / 30 s) — bù vào chỗ trống, tổng ~1 cảnh / 20 s.
- `_scene_item` lọc chặt: chữ Trung/Nhật/Hàn -> loại; tiêu đề không phải lời nói -> bỏ tiêu đề; mục bỏ chữ đệm 2 đầu (`EDGE_WEAK` thêm cũng/em/anh/chị/mình/phải/bên/giúp/rất), mục 1 chữ phải là tên riêng/số, mục không lọt trong mục khác, kết luận 1 chữ / trùng tiêu đề -> bỏ; AI nhỏ (`strict`): mỗi mục phải là cụm chữ liền nhau có thật trong lời nói.
- Đo "nguyen minh xong" (203 s): Gemini 3.8 (191 s, chậm) -> 4 cảnh đẹp (focus "Gom toàn bộ data vào CRM", number "100k - 200k", check, terminal); chỉ qwen -> 4 cảnh lấy đúng chữ lời nói (lỗi chính tả do Whisper nghe sai vẫn lọt).

### Bản 0.7.5 → 0.7.6 (29/10/2026) — mẫu "Editorial" (học từ TikTok @caocuongvuai/video/7665321006377995541)
- Mẫu mới `editorial` (preset `editorial_ai` = Hinton Reels + `scene_theme: editorial`, phụ đề `serif_line`, không thanh tiến trình, không nút CTA viên thuốc — lời kêu gọi là CẢNH). Giao diện `editorial` KHÔNG nằm trong vòng xoay tự động của Hinton Reels (`catalog.AUTO_THEMES`).
- `scenes.tsx` THEMES.editorial: video làm TỐI + giảm màu (không mờ), Playfair Display đứng + nghiêng (font mới `PlayfairDisplay-VF.ttf`, OFL), nhấn #E8735A; 7 kiểu cảnh mới: ring (vòng %), flow (bước ↓), quote, highlight (tô nền quét), grid (2 cột), vs, cta (↓↓↓); chart `down`. `PIP_KINDS` (ring/chart/number) -> `pipAmount`: VideoLayer thu người nói vào khung nhỏ góc trên-trái, nền tối.
- `EditorialChrome`: vạch nhấn nhỏ góc trên-trái + nhãn cố định ở đỉnh `plan.badge` (bộ não viết, chỉ khi AI mạng). `SerifLineSub`: phụ đề chữ có chân 1 dòng ≤ 6 chữ, CHỮ GỐC (không in hoa), chữ đang đọc màu nhấn, bóng chữ TỐI ĐẬM + viền mảnh (Thắng: chữ khó nhìn trên nền sáng).
- Bộ não: `SCENE_SPEC` thêm 7 kiểu + `bg` (truy vấn video nền) + `badge`. Editorial: cảnh có `bg` -> thẻ chờ `scene_bg` broll_full (pipeline ưu tiên VIDEO stock; không tìm được thì bị bỏ). Giao diện khác bỏ cảnh `scene_cta` (đã có nút viên thuốc).
- Thắng "chèn quá linh tinh" (29/10): (1) dự án thử THU_canh có cảnh mẫu Claude chèn tay để thử vẽ — đã gỡ; (2) cảnh qwen tự dựng hiện ở ĐẦU Ý chứ không lúc nói chữ -> `_spoken_at` (cảnh hiện đúng lúc nói mục đầu / chú thích / con số); không có AI mạng chỉ dựng cảnh ở ý liệt kê / con số / câu chốt / sửa hiểu lầm, ~1 cảnh / 25 s; kiểu "gạch" chỉ khi câu có "không cần / không phải / thay vì / bỏ hết / không còn".
- Đã xem tận mắt trong trình sửa: vòng 100% + người nói góc trên, biểu đồ đi xuống, lưới (mới hiện mục 1 — khung ẩn không chạy hết hoạt cảnh), phụ đề chữ có chân. CHƯA xem: flow, quote, highlight, vs, cta, nền video stock; CHƯA xuất file.
- 0.7.7: hook / câu nổi bật ở giao diện Editorial = chữ có chân viết như câu thường (câu nổi bật có nền tô màu nhấn) — `TextFx` prop `ed`. Mục trên cảnh tối đa 5 chữ (4 chữ làm cụt "lịch sử trò [chuyện]"). Nhãn đỉnh `badge`: CHỈ nhận khi AI mạng viết (qwen chép nguyên câu ví dụ trong lời dặn "VIDEO NÀY ĐƯỢC EDIT 100% BẰNG AI" -> đã bỏ câu ví dụ khỏi prompt). Dựng "nguyen minh xong" bằng Editorial: lần Gemini trả lời -> 6 cảnh khớp lời + 6 nền stock (3 video, 3 ảnh); lần Gemini lỗi -> qwen chỉ 1 cảnh -> đã khôi phục phiên bản Gemini (004) + đặt badge "TỰ CODE CRM QUẢN TRỊ DATA". Gemini miễn phí lúc được lúc không — kết quả dựng phụ thuộc lần đó Gemini có trả lời hay không.

### Bản 0.7.8 (29/10/2026) — Gemini hết lượt: lùi qua MỌI bản Flash
- Đo 29/10 (Google trả lời 429): gói miễn phí = **20 lượt / ngày cho MỖI bản Flash** (`GenerateRequestsPerDayPerProjectPerModel-FreeTier`). 3.8 + 3.7 hết lượt, 3.6 + 3.5 còn. **gemini-2.5-flash trả 404 "no longer available to new users"** với key của Thắng (Thắng muốn dùng 2.5 khi hết lượt — không được).
- Lỗi cũ: `_GEMINI_ALL` rỗng khi hỏi danh sách model quá giờ -> chỉ thử 1 bản rồi lùi về qwen (lý do nhiều lần dựng ra ít cảnh).
- `_chat`: danh sách thiếu thì hỏi lại; thử LẦN LƯỢT mọi bản Flash (mới -> cũ) + `GEMINI_FALLBACK` (2.5) cuối; `_gemini_mark`: 404 bỏ 30 ngày, 429 bỏ 6 giờ, treo 15 phút, quá tải 2 phút; bản chạy được ghi vào `_GEMINI_PICK` (lần sau gọi thẳng). Mỗi lần hỏi thử 12 s cũng tốn 1 lượt — chỉ hỏi khi bản chưa trả lời trong 10 phút.

### Bản 0.7.9 (30/10/2026) — Gemini LIVE làm bộ não dự phòng (trước qwen)
- Thắng hỏi các bản Live trong AI Studio ("Unlimited" lượt). Thử 30/10: các bản Live (`gemini-3.8-live`, `gemini-3.1-flash-live-preview`, 2.5 native audio) CHỈ trả lời bằng GIỌNG (TEXT bị từ chối: "response modality TEXT is not supported"); xin trả lời bằng giọng + `outputAudioTranscription` -> bản chép chữ chứa JSON đúng. 3.8 Live: `plan_visuals` cả bài 3 phút = 6 s, chất lượng ngang Flash (cảnh, câu nổi bật, badge), JSON hợp lệ, đủ dấu.
- `ollama._live_once` (WebSocket `BidiGenerateContent`, `websockets` sync client — thêm vào `requirements.txt`), `GEMINI_LIVE`. `_chat`: Flash (mới -> cũ, 2.5) đều lỗi -> Live -> qwen. Bản chép chữ phải parse được JSON, không thì coi như lỗi. `LAST["model"]` = `cloud:gemini:gemini-3.8-live` (được tính là AI mạng: review_restarts / badge nhận).
- Rủi ro: Live là bản thử nghiệm, Google có thể đổi; chép chữ có thể sai ký tự — bước kiểm `_scene_item`/`_from_idea` vẫn lọc.

### Bản 0.8.0 (30/10/2026) — Thắng chỉnh phong cách CHUNG cho mọi mẫu: mở đầu nền mờ, chuyển cảnh theo phần, kết nền mờ
- **Bỏ nhãn cố định ở đỉnh** (`plan.badge`, "VIDEO NÀY ĐƯỢC EDIT 100% BẰNG AI") — không còn trong prompt, không vẽ.
- **Mở đầu:** hook kéo dài 3 s (`hook.end = start + 3`), `plan.intro_card = True` -> `scenes.BlurCard` (video phía sau mờ + tối, dải tối mảnh ngang giữa, chữ TO Playfair viết như câu thường, dòng cuối in nghiêng hồng nhạt — như video mẫu @caocuongvuai). Bản nháp cũ (không có `intro_card`) vẫn vẽ hook kiểu cũ.
- **Chuyển cảnh CHỈ giữa các PHẦN nội dung** ("đọc đủ 1 phần mới chuyển"): bộ não trả `sections` (ý bắt đầu phần mới, mỗi phần ≥ ~20 s); không có AI -> luật (ý chuyển ý / đổi nói-với-bạn <-> cho-bạn-xem, cách ≥ 20 s). Chuyển cảnh đặt ở vết cắt sát đầu phần (không có thì đúng đầu phần), kiểu lấy luân phiên trong `FX_SETS[preset]`, `beat: "phan_moi"` -> KHÔNG bị luật tiết chế xóa. Bỏ hẳn luật cũ "chuyển cảnh ở mọi khoảng lặng > 1,2 s".
- **Kết:** `plan.outro = {text, sub, sec 3.5}` -> `BlurCard` (nền mờ + chữ kêu gọi + dòng phụ + ↓↓↓) ~3,5 s cuối. Chữ: bộ não mạng viết từ câu kêu gọi cuối (phải là lời người nói ≥ 50%), không có -> `_auto_cta`. Bỏ nút viên thuốc CTA (`plan.cta = None`) và cảnh `scene_cta` tự động (khung kết thay thế).
- Đo (dự án 20261030-091325-ff28a0 "nguyen minh xong", Editorial): khung kết "Inbox nhận tư vấn / Được tư vấn thiết kế CRM miễn phí"; 4 chỗ chuyển phần (28,9 / 53,7 / 107,3 / 183,2 s). CHƯA xem tận mắt BlurCard trong trình sửa / bản xuất.

### Bản 0.8.1 (30/10/2026) — Thắng: "cắt sát quá, câu không hoàn chỉnh, giật cục" + "chữ che mặt" + "kéo chữ không theo"
- Đo trên "nguyen minh xong" (203 s): bản có Rút gọn còn 72 s (xóa 62% chữ, 9/20 vết cắt giữa câu, 17/20 cắt sát đuôi chữ). Video này nói lại RẤT nhiều ("thay vì phải bỏ ra rất nhiều tiền" × 7) -> giữ nguyên nội dung vẫn còn ~105 s là đúng.
- **Ý 1 — câu trọn vẹn:** `ollama.punctuate` (AI mạng thêm dấu câu: số thứ tự chữ cuối câu, khúc 200 chữ, tối đa 60 s) -> cờ `eos` trên chữ (`plan._punctuate`, trước mọi bước cắt). `illus.segments` / `plan._sentences` ngắt ĐÚNG ở `eos` -> rút gọn chỉ bỏ trọn câu. CHỈ dùng Gemini Flash: bản Live trả lời bằng giọng, đọc dãy số chậm + bỏ dở (154 s, 14 câu/770 chữ) -> bỏ qua, đoán câu theo khoảng nghỉ như cũ. Thiếu khúc nào -> không dùng (tránh lẫn lộn).
- **Ý 2 — đệm theo âm thanh thật:** `cutter`: đệm tối thiểu 0,08 s trước / 0,15 s sau chữ (mọi phong cách, kể cả "gắt"); GIỮA câu giữ chỗ ngừng ≤ 0,45 s (`IN_SENTENCE_GAP`, nhịp thở). `protect_words`: giữ thêm đuôi chữ ≤ 0,14 s / đầu chữ ≤ 0,06 s nếu không lấn chữ kế. `plan._snap_to_quiet(plan, tw, wav)`: dời mép vết cắt + mép chữ `del` về điểm LẶNG NHẤT (năng lượng 10 ms) trong ±0,12 s. Đo: độ to tại mép cắt trung vị 0,53 -> 0,23; mép còn dính tiếng 39/50 -> 14/52. Sửa mốc chữ `del` + `cuts` nên keeps_of()/keepsOf() vẫn khớp.
- **Ý 3 — nối âm mềm 35 ms** ở mọi vết cắt: bản xem (`preview.py` afade) + bản xuất (`<Audio volume>` từng đoạn trong composition). Đoạn liền nhau do ✂ tách thì không.
- **Ý 4 — AI đọc lại bản cắt:** `ollama.final_read` + `plan._final_read`: lời còn giữ dạng "id:chữ", ‖ ở chỗ cắt -> AI chỉ chữ còn LẶP (code chỉ bỏ nếu trùng chữ trong 8 chữ quanh / chữ đệm, ≤ 8% số chữ) + chỗ nối CỤT (trả lại ≤ 5 chữ nếu không tạo lặp mới). Chỉ AI mạng (Flash / Live). `plan["final_read"]` ghi tóm tắt.
- **Ý 5 — Rút gọn Tự động** giữ ≥ 70% lời sạch (trước 50%), prompt cấm bỏ ý có con số / chi phí / lợi ích / giải pháp / ví dụ sản phẩm.
- **Chữ không che mặt** (trừ khung mở đầu): `plan._text_y(faces, info, P)` — chữ nhấn / câu nổi bật đặt trên đầu (tâm mặt − nửa đầu − 0,07, trong 0,12–0,22) hoặc dưới cằm (trên phụ đề). **Kéo chữ**: chữ Editorial (`TextFx ed`) trước đây luôn ở giữa khung (bỏ qua `item.x`) -> nay theo vị trí kéo.

### Bản 0.8.2 (30/10/2026) — dựng lại "nguyen minh xong" bằng 0.8.1: lặp còn sót sau khi cắt
- Dựng lại (Editorial, Rút gọn Tự động, Gemini 3.8 Flash + Live): 203 s -> 100,9 s, 35 vết cắt, mép cắt dời về chỗ lặng 79 chỗ. Dấu câu AI (`eos`) KHÔNG được áp lần này (0 chữ) — chưa rõ do hết giờ 60 s hay khúc nào bị loại.
- Còn sót "một trong những cách để làm sao để có thể là | Một trong những cách làm sao để gom…". AI đọc lại (bản Live) lúc dựng trả rỗng; gọi lại thì chọn SAI: bỏ lần nói SAU (câu cụt "Một ‖ gom…") + cắt "thiết kế"/"quản trị" trong câu liệt kê — code cũ (chữ trùng trong 8 chữ quanh) sẽ nhận.
- `_final_read`: chữ AI bảo bỏ phải được nói lại trong 8 chữ SAU nó (bỏ lần TRƯỚC), giữa hai lần không có dấu phẩy; chữ đệm vẫn bỏ.
- `plan._dedupe_runs` (không cần AI, chạy trước AI đọc lại): cụm ≥ 3 chữ y hệt nói lại trong 12 chữ -> bỏ lần trước tới chỗ nói lại; lần trước có dấu phẩy -> giữ; lần trước có > 2 chữ mang nghĩa không được nói lại -> giữ (liệt kê). KHÔNG dò cụm 2 chữ (thử: cắt nhầm "quản trị doanh nghiệp | Quản trị khách hàng…"). Chạy thử mọi dự án: chỉ bắt 1 chỗ, đúng.
- Còn sót (chưa xử lý, nói hỏng 2 chữ): "và vẫn lưu lại dư ‖ mà vẫn lưu được dữ liệu".

### Bản 0.8.3 (30/10/2026) — Thắng: "vẫn không kéo chữ trong video được"
- Cơ chế kéo (`Editor.tsx` Stage) có sẵn nhưng HỘP CHỌN lệch chữ thật: hộp tính theo cỡ/vị trí kiểu chữ cũ (Phudu 0.13, y mặc định 0.34/0.16) trong khi (1) hook mở đầu vẽ bằng `BlurCard` (giữa khung, bỏ qua x/y), (2) chữ Editorial cỡ 0.075/0.1, y mặc định 0.36/0.3, (3) cảnh đồ hoạ `scene_*` phủ kín khung nhưng hiện như ô chữ kéo được.
- `BlurCard` nhận `x, y` (tâm khối chữ, dải tối chạy theo); hook mở đầu truyền `plan.hook.x/y`. `textBox` tính hộp theo đúng kiểu vẽ (khung mở đầu / Editorial / thường), `Box.cx/cy` = vị trí mặc định khi bắt đầu kéo. Cảnh đồ hoạ: hộp phủ khung `fixed` (bấm chọn, không kéo).
- Thử trong trình sửa (bản sao dự án, đã xoá): hộp khớp chữ thật (lệch ≤ 6 px), kéo hook và chữ nhấn Editorial -> chữ dời theo đúng. Khung trình duyệt của Claude Code chạy ẩn nên không phát/tua được, chỉ đo ở khung đầu.

### Bản 0.8.4 (30/10/2026) — câu nổi bật hiện tới khi NÓI XONG câu
- Thắng: chữ nhấn / câu nổi bật tắt trước khi nói xong ("Chức năng khác mà anh chị muốn" tắt giữa câu). Trước: `end = start + 2,6 s`.
- `plan._say_end(tw, st, text, seg_end)`: đọc qua các chữ của cụm rồi tiếp tới hết câu (dấu câu / `eos` — được dừng sớm 2 chữ vì chữ trên màn hình có thể dài hơn lời nói; nghỉ > 0,6 s sau khi đủ chữ; hết ý) + 0,25 s; 2–6 s.
- Đã sửa thẳng bản nháp "nguyen minh xong": 4 câu nổi bật dài tới hết câu (vd 92,3 -> 96,4 s "…mà anh chị muốn anh chị có thể thêm vào"), không đè chữ kế tiếp.

### Bản 0.8.5 (30/10/2026) — Thắng: "đoạn đầu cắt mượt, đoạn sau không bằng"
- Đo "nguyen minh xong": đoạn đầu người nói nói 1 mạch (đoạn giữ 3–8 s); từ ~60 s nói lại RẤT nhiều lần (vd "Với chi phí từ 100 đến 200 nghìn" × 4) -> bỏ lặp xong còn mẩu 0,8–1,6 s và GHÉP mẩu đầu của lần nói này với phần sau của lần nói khác ("Với chi phí" lần 3 ‖ "từ 100…" lần 4; "Thêm khách hàng," ‖ "thêm cây bai…") -> giọng, tư thế lệch -> giật.
- `plan._stitch_takes(plan, tw)` (sau `_final_read`, trước `_snap_to_quiet`): (1) đuôi 1–4 chữ của đoạn giữ trước vết cắt trùng chữ NGAY TRƯỚC đoạn giữ sau (lần nói sau được chen ≤ 2 chữ, vd "chỉ") -> bỏ đuôi, lấy lại chữ cùng lần nói với đoạn sau; (2) mẩu ≤ 1,2 s / ≤ 3 chữ mở đầu giống đoạn giữ sau (≤ 8 s) = lần nói hỏng -> bỏ ("để theo ‖ để xe…"). `plan["stitched"]` = số chỗ sửa.
- Chạy thử mọi dự án: chỉ sửa 3 chỗ ở video này (26 -> 23 đoạn giữ), dự án khác 0. Đã áp thẳng bản nháp + dời mép cắt về chỗ lặng lại.
- Còn: vết cắt 0,07 s giữa "nhân | sự" (bỏ "sự" nói lắp) — nhảy hình rất ngắn.

### Bản 0.8.6 (30/10/2026) — Thắng: "phụ đề không được để đầu câu sau nối với cuối câu trước, viết hoa viết thường loạn"
- `timeline.subtitleChunks` (dùng cho MỌI kiểu phụ đề): (1) chia thành CÂU trước: dấu câu / `eos` / nghỉ > 0,45 s / chữ đầu câu Whisper viết hoa (`isCommonCap`: chữ có dấu tiếng Việt hoặc trong `VI_PLAIN`; tên riêng / viết tắt CRM, TikTok, MISA… không tính). Whisper hay viết hoa nhầm giữa câu -> chữ hoa chỉ là đầu câu khi câu dở đã ≥ 3 chữ và không dừng ở chữ nối (`LINKS`: là, thì, mà, và, của, để…). (2) mỗi câu (ngắt thêm sau dấu phẩy) chia ĐỀU thành dòng, dòng cuối không còn 1 chữ lẻ; xuống dòng ưu tiên TRƯỚC chữ mở cụm (`OPENERS`) để ít tách đôi từ ghép. Chữ đầu dòng đầu câu có `cap`.
- `sentenceCase(raw, first)`: phụ đề chữ gốc (Editorial `serif_line`) viết như câu thường — đầu câu hoa, giữa câu thường, giữ hoa tên riêng.
- Kiểm tra bằng esbuild chạy `subtitleChunks` trên bản nháp "nguyen minh xong": "Dẫn đến là thất thoát data", "Thì một trong những cách", "Mà bên em đã sử dụng AI" (trước: "Dẫn đến là / Thất thoát data", "Thì / Một trong…"). Còn tách từ ghép ở vài chỗ ("tiết | kế", "đồng | bộ hóa").
