import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { Ctx } from "./Editor";

import { addItem } from "./Timeline";

import { api } from "./api";

import { EffectPreview } from "./EffectPreview";



const TABS = [["text", "Chữ"], ["scene", "Hoạt ảnh"], ["image", "Ảnh"], ["video", "Video"], ["fx", "Hiệu ứng"], ["tr", "Chuyển cảnh"], ["sfx", "Âm thanh"], ["music", "Nhạc"], ["style", "Phong cách"]] as const;



const TEXT_EFFECT_INFO: Record<string, { title: string; badge?: string; desc: string; icon: string; example: string }> = {

  hook: {

    icon: "🎯",

    title: "Tiêu đề Hook (Mở đầu)",

    badge: "0–3s đầu",

    desc: "Tiêu đề lớn giật tít đầu video để gây chú ý & giữ chân người xem.",

    example: "BÍ MẬT ÍT AI BIẾT",

  },

  pop_big: {

    icon: "💥",

    title: "Chữ Nảy To (Zoom Bật)",

    badge: "Phổ biến",

    desc: "Chữ phóng to nảy bật ra màn hình để nhấn mạnh từ khóa đắt giá.",

    example: "CỰC KỲ QUAN TRỌNG!",

  },

  pop_3d: {

    icon: "🧊",

    title: "Chữ Khối 3D (Đổ bóng)",

    badge: "Nổi bật",

    desc: "Chữ viền khối 3D đổ bóng dày hiện đại, phong cách đồ họa nổi.",

    example: "SIÊU TỐC ĐỘ 3D",

  },

  typewriter: {

    icon: "⌨️",

    title: "Chữ Đánh Máy (Gõ phím)",

    badge: "Từng chữ",

    desc: "Chữ hiện ra từng ký tự như đang gõ phím kèm con trỏ nhấp nháy.",

    example: "Hệ thống tự động chạy...",

  },

  slide_in: {

    icon: "🚀",

    title: "Chữ Trượt Vào (Slide In)",

    badge: "Mượt mà",

    desc: "Chữ bay lướt từ cạnh màn hình vào giữa vị trí nhấn rồi dừng lại.",

    example: "GIẢI PHÁP ĐỘT PHÁ ➔",

  },

  text_behind_head: {

    icon: "👤",

    title: "Chữ Sau Người (Behind Head)",

    badge: "Xu hướng Reels",

    desc: "Chữ to nằm phía sau lưng người nói giống video triệu view TikTok/Reels.",

    example: "CHIẾN LƯỢC MỚI",

  },

};



const dragData = (e: React.DragEvent, d: any) => { e.dataTransfer.setData("application/x-hinton", JSON.stringify(d)); e.dataTransfer.setData("text/plain", JSON.stringify(d)); e.dataTransfer.effectAllowed = "copy"; };

export const Item: React.FC<{ d: any; children: React.ReactNode; title?: string; onAdd?: (d: any) => void }> = ({ d, children, onAdd }) => (
  <button
    type="button"
    className="libit"
    draggable
    onDragStart={(e) => dragData(e, d)}
    onClick={() => {
      if (onAdd) onAdd(d);
      else window.dispatchEvent(new CustomEvent("hinton-add", { detail: d }));
    }}
  >
    {children}
  </button>
);



let previewAudio: HTMLAudioElement | null = null;
let currentPreviewUrl: string | null = null;

export const togglePreview = (url: string) => {
  // 1. Đang phát đúng âm thanh này -> BẤM LẦN NỮA LÀ DỪNG NGAY!
  if (previewAudio && currentPreviewUrl === url && !previewAudio.paused) {
    previewAudio.pause();
    previewAudio.currentTime = 0;
    previewAudio = null;
    currentPreviewUrl = null;
    window.dispatchEvent(new CustomEvent("hinton-preview-change", { detail: { url: null, playing: false } }));
    return false;
  }

  // 2. Dừng âm thanh trước đó nếu có
  if (previewAudio) {
    previewAudio.pause();
    previewAudio.currentTime = 0;
    previewAudio = null;
  }

  // 3. Khởi tạo và phát âm thanh mới
  currentPreviewUrl = url;
  const audio = new Audio(url);
  audio.volume = 0.75;
  previewAudio = audio;

  const onEndOrStop = () => {
    if (previewAudio === audio) {
      previewAudio = null;
      currentPreviewUrl = null;
      window.dispatchEvent(new CustomEvent("hinton-preview-change", { detail: { url: null, playing: false } }));
    }
  };

  audio.onended = onEndOrStop;
  audio.onpause = onEndOrStop;
  audio.onerror = onEndOrStop;

  audio.play().catch(() => {
    onEndOrStop();
  });

  window.dispatchEvent(new CustomEvent("hinton-preview-change", { detail: { url, playing: true } }));
  return true;
};

export const playPreview = (url: string) => togglePreview(url);

export const stopPreview = () => {
  if (previewAudio) {
    previewAudio.pause();
    previewAudio.currentTime = 0;
    previewAudio = null;
  }
  currentPreviewUrl = null;
  window.dispatchEvent(new CustomEvent("hinton-preview-change", { detail: { url: null, playing: false } }));
};

const HOOK_STYLES_LIB = [

  { key: "shock", name: "🔥 Giật tít", color: "#FF3B30", badge: "⚠️ CẢNH BÁO", visual: "Zoom giật mạnh", sound: "Boom nổ", textEff: "Slam nảy to" },

  { key: "secret", name: "💡 Bí mật", color: "#00E5FF", badge: "💡 BÍ MẬT", visual: "Focus mặt người", sound: "Whoosh vút", textEff: "Chữ 3D Neon" },

  { key: "mistake", name: "❌ Sai lầm", color: "#FF2A6D", badge: "❌ SAI LẦM", visual: "Glitch màu giật", sound: "Quake hit", textEff: "Nảy lớn đỏ" },

  { key: "trend", name: "🚀 Xu hướng", color: "#3EE07F", badge: "🚀 XU HƯỚNG", visual: "Shockwave", sound: "Cinematic hit", textEff: "Chữ 3D xanh" },

  { key: "curiosity", name: "❓ Tò mò", color: "#FFC400", badge: "❓ CÓ BIẾT", visual: "Zoom chậm dồn", sound: "Ting chuông", textEff: "Gõ phím" },

];



const SCENES = [
    { effect: "scene_tape", name: "🚧 BĂNG DÁN CẢNH BÁO CHÉO", text: "CẢNH BÁO // HỒ SƠ TUYỆT MẬT|BẰNG CHỨNG XÁC THỰC", hint: "2 dải băng cảnh báo vàng đen bay từ 2 mép màn hình dán chéo cực mạnh" },
  { effect: "scene_sticky", name: "📝 GIẤY NOTE VÀNG DÁN BĂNG KEO", text: "LƯU Ý QUAN TRỌNG|Chi phí thực tế chỉ từ 5-10k|Đừng làm thủ công tốn thời gian", hint: "Tờ giấy Post-it vàng dán băng dính trong suốt rơi đung đưa góc màn hình" },
  { effect: "scene_breaking", name: "🔴 BẢNG TIN BREAKING NEWS DƯỚI CHÂN", text: "TIN NÓNG ĐỘC QUYỀN|Phát hiện bước ngoặt trong tự động hóa video AI", hint: "Thanh tin tức Breaking News chạy ngang sát cạnh đáy, không che người nói" },
  { effect: "scene_magnifier", name: "🔍 KÍNH LÚP SOI CHI TIẾT PHÓNG ĐẠI", text: "SOI KỸ VÀO CHI TIẾT NÀY|TỶ LỆ CHUYỂN ĐỔI TĂNG 300%", hint: "Vòng kính lúp kim loại trôi vào phóng đại 1.8x từ khóa và số liệu" },
  { effect: "scene_highlighter", name: "🖋️ BÚT DẠ QUANG QUÉT CHỮ", text: "TRÍCH XUẤT TÀI LIỆU|Dòng phân tích bối cảnh|DÒNG NỔI BẬT DẠ QUANG VÀNG", hint: "Vết bút dạ quang vàng neon quét mượt mà từ trái qua phải làm nổi bật từ khóa" },
  { effect: "scene_redacted", name: "⬛ GIẢI MÃ TÀI LIỆU MẬT (REDACTED)", text: "HỒ SƠ BẢO MẬT CẤP ĐỘ 5|Sự thật đằng sau dự án|BÍ MẬT ĐÃ ĐƯỢC GIẢI MÃ", hint: "Dải đen censor che kín từ khóa rồi bừng sáng trượt mở để lộ sự thật bí mật" },
  { effect: "scene_dossier", name: "📁 TẬP HỒ SƠ ĐIỀU TRA & DẤU ĐỎ", text: "HỒ SƠ VỤ ÁN #702-X|Manh mối 1: Dòng tiền biến mất|Manh mối 2: Không có hóa đơn chứng từ|TUYỆT MẬT", hint: "Tập hồ sơ kẹp giấy, ghim tài liệu, dấu đỏ TUYỆT MẬT dập mạnh chấn động" },

  { effect: "scene_hud_agent", name: "🤖 MẠNG LƯỚI AI AGENT (HUD)", text: "MUỐN ỨNG DỤNG AI|BẮT ĐẦU TỪ ĐÂU?", hint: "Quét HUD laser + 5 Module AI + Radar hologram" },

  { effect: "scene_realtor_flow", name: "🏢 QUY TRÌNH 4 BƯỚC REALTOR OS", text: "HỆ THỐNG KINH DOANH BẰNG AI|Mình giúp gì được cho bạn?", hint: "Cửa sổ Claude + 4 bước: Nội dung - Traffic - Thu Lead - Chốt Sale" },

  { effect: "scene_zalo_proof", name: "💬 BẰNG CHỨNG CHAT ZALO (ĐẤT NỀN)", text: "Chốt 5 lô đất nền|Thầy ơi em cảm ơn thầy", hint: "Khung chat Zalo chốt đơn đất nền ven KCN thực tế" },

  { effect: "scene_poster_workshop", name: "🏆 POSTER WORKSHOP BĐS (CTA VÀNG)", text: "XÂY DỰNG HỆ ĐIỀU HÀNH KINH DOANH BĐS|VỚI ĐÒN BẨY AI", hint: "Poster phong cách BĐS đòn bẩy AI + Nút CTA Vàng" },

  { effect: "scene_crm", name: "⚡ MÔ HÌNH HỆ THỐNG CRM", text: "HỆ THỐNG CRM ĐA KÊNH|Facebook · TikTok · Zalo OA · Web|Gom 100% Data về 1 trung tâm|0% Thất thoát · Lưu lịch sử Chat", hint: "Hoạt ảnh hạt dữ liệu chảy từ đa kênh vào Trạm CRM + Bảng khách hàng động" },

  { effect: "scene_pipeline", name: "🔄 QUY TRÌNH VẬN HÀNH ĐỘNG", text: "DÂY CHUYỀN VẬN HÀNH TỰ ĐỘNG|Thu thập & Phân loại Lead|Tự động Chia Sale & Nhắc việc|Chốt đơn & Đồng bộ Báo cáo", hint: "Sơ đồ 3 trạm quy trình kèm luồng dữ liệu chạy & thanh tiến độ 100%" },

  { effect: "scene_modules", name: "🧩 KIẾN TRÚC MÔ-ĐUN GHÉP NỐI", text: "THIẾT KẾ MÔ-ĐUN TÙY BIẾN|Quản lý Khách hàng (CRM)|Theo dõi KPI Nhân sự|Báo cáo Doanh thu & Lợi nhuận|Kiểm soát Chi phí Vận hành", hint: "4 mô-đun phần mềm lắp ghép quanh lõi AI trung tâm" },

  { effect: "scene_funnel", name: "🌪️ PHỄU CHUYỂN ĐỔI DATA", text: "PHỄU ĐỒNG BỘ DỮ LIỆU|100% Khách từ Quảng cáo & Kênh|Tự động Lọc & Phân loại Nhu cầu|Tối ưu Tỷ lệ Chốt đơn & CSKH", hint: "Phễu 3 tầng lọc & chuyển đổi khách hàng tự động" },

  { effect: "scene_list", name: "DANH SÁCH", text: "Ngày xưa phải dùng|DaVinci Resolve|After Effects|Premiere|Rất nhiều phần mềm", hint: "Thẻ hiện lần lượt · sửa chữ: dòng cách nhau bằng |" },

  { effect: "scene_check", name: "CHECKLIST ✓", text: "AI tự làm hết:|cắt ghép|hiệu ứng|âm thanh", hint: "Dấu tích từng ý" },

  { effect: "scene_compare", name: "TRƯỚC ⟶ GIỜ", text: "Trước|mất cả tuần|Giờ|10 phút", hint: "Gạch cái cũ, hiện cái mới" },

  { effect: "scene_number", name: "CON SỐ LỚN", text: "|10–20|video mỗi ngày", hint: "Số to + chú thích" },

  { effect: "scene_strike", name: "GẠCH CÁI CŨ", text: "Không chỉ để hỏi đáp|ChatGPT|Claude", hint: "Thẻ hiện rồi bị gạch ngang" },

  { effect: "scene_progress", name: "VIỆC XONG 100%", text: "AI agent làm thay|viết content|edit video|chạy quảng cáo", hint: "Dấu tích + thanh chạy tới 100%" },

  { effect: "scene_chart", name: "BIỂU ĐỒ ĐI LÊN", text: "Bây giờ AI có thể|làm được nhiều hơn", hint: "Đường tăng trưởng vẽ dần" },

  { effect: "scene_chat", name: "KHUNG CHAT", text: "Chỉ để chat|viết giúp mình 1 caption|đây là caption của bạn|thêm hashtag nhé", hint: "Tin nhắn hỏi – đáp lần lượt" },

  { effect: "scene_terminal", name: "AI GÕ LỆNH", text: "AI agent|làm video|edit video|đăng bài tự động", hint: "Gõ từng lệnh + ✓ xong" },

  { effect: "scene_focus", name: "NGƯỜI TRONG KHUNG", text: "|kết nối & nói chuyện với nhau", hint: "Thu người nói vào khung viền sáng + chú thích" },

  { effect: "scene_ring", name: "VÒNG TRÒN %", text: "|100%|do Claude AI tạo ra", hint: "Số % chạy quanh vòng · Editorial: người nói nhỏ ở góc" },

  { effect: "scene_flow", name: "SƠ ĐỒ BƯỚC", text: "|Ra lệnh bằng văn bản|AI tạo video minh họa", hint: "Các bước nối mũi tên ↓" },

  { effect: "scene_quote", name: "TRÍCH DẪN", text: "|Không cần chỉnh sửa hay góp ý gì cho nó luôn", hint: "Dấu ngoặc lớn + câu in nghiêng" },

  { effect: "scene_highlight", name: "CÂU NHẤN TÔ NỀN", text: "|chi phí không hề đáng kể", hint: "Nền tô quét ngang như bút dạ" },

  { effect: "scene_grid", name: "LƯỚI TÍNH NĂNG", text: "Năng lực của AI|Motion|Hiệu ứng|Chèn ảnh", hint: "2 cột, vạch nhấn dưới mỗi ô" },

  { effect: "scene_vs", name: "A VS B", text: "|Video dọc|Video ngang", hint: "2 vế đối lập, chữ giãn rộng" },

  { effect: "scene_cta", name: "KÊU GỌI COMMENT", text: "|Comment \"Claude Video\"|Để nhận ngay hướng dẫn chi tiết", hint: "Câu lớn + mũi tên ↓↓↓" },

];



const SCENE_GROUPS = [
  {
    key: "dossier",
    title: "🕵️ Hồ sơ điều tra & Giải mã mật (Noir)",
    color: "#FFE600",
    desc: "Bút dạ quang Highlighter quét dòng, Giải mã chữ che censor (Redacted) & Bảng hồ sơ vụ án Dấu đỏ Tuyệt mật",
    effects: ["scene_tape", "scene_sticky", "scene_breaking", "scene_highlighter", "scene_magnifier", "scene_redacted", "scene_dossier"]
  },

  {

    key: "realestate",

    title: "🏰 Bất động sản AI & Chốt Deal",

    color: "#19FFE8",

    desc: "Mạng lưới AI Agent, Quy trình 4 bước RealtorOS, Thẻ chat Zalo chốt đất nền & Poster Workshop",

    effects: ["scene_hud_agent", "scene_realtor_flow", "scene_zalo_proof", "scene_poster_workshop"]

  },

  {

    key: "enterprise",

    title: "🏢 Mô hình Doanh nghiệp & Quy trình AI",

    color: "#00E5FF",

    desc: "Sơ đồ động luồng dữ liệu, trạm xử lý & mô-đun phần mềm che phủ video",

    effects: ["scene_crm", "scene_pipeline", "scene_modules", "scene_funnel"]

  },

  {

    key: "data",

    title: "📊 So sánh, Thống kê & Số liệu trực quan",

    color: "#3EE07F",

    desc: "Trực quan hóa kết quả, tăng trưởng và sự khác biệt trước / sau",

    effects: ["scene_compare", "scene_vs", "scene_number", "scene_chart", "scene_ring", "scene_progress"]

  },

  {

    key: "list",

    title: "📋 Danh sách, Checklist & Quy trình",

    color: "#FFC400",

    desc: "Các bước thực hiện, danh mục tính năng và kịch bản lệnh AI",

    effects: ["scene_list", "scene_check", "scene_flow", "scene_grid", "scene_chat", "scene_terminal", "scene_strike"]

  },

  {

    key: "cta",

    title: "🎯 Điểm nhấn người nói & Kêu gọi (CTA)",

    color: "#FF453A",

    desc: "Khung sáng người nói, trích dẫn triết lý và kích thích comment",

    effects: ["scene_cta", "scene_focus", "scene_quote", "scene_highlight"]

  }

];



const LEADER_CARDS = [

  { icon: "🌐", text: "OPENAI", color: "#00E5FF", target_x: 0.45, target_y: 0.35, title: "🌐 OPENAI", desc: "Thẻ chỉ dẫn kèm đường kẻ uốn lượn" },

  { icon: "⚡", text: "ANTHROPIC", color: "#FFD400", target_x: 0.45, target_y: 0.35, title: "⚡ ANTHROPIC", desc: "Thẻ chỉ dẫn AI & công nghệ" },

  { icon: "📈", text: "TĂNG TRƯỞNG", color: "#3EE07F", target_x: 0.5, target_y: 0.4, title: "📈 TĂNG TRƯỞNG", desc: "Thẻ chỉ dẫn tài chính / chỉ số" },

  { icon: "⚠️", text: "CẢNH BÁO", color: "#FF3B30", target_x: 0.5, target_y: 0.35, title: "⚠️ CẢNH BÁO", desc: "Thẻ chỉ dẫn cảnh báo / lưu ý" }

];



const SceneAnimationTab: React.FC<{

  ctx: Ctx;

  add: (d: any) => void;

  Item: React.FC<{ d: any; children: React.ReactNode; title?: string }>;

  handleAutoScene: () => Promise<void>;

  autoSceneLoading: boolean;

}> = ({ ctx, add, Item, handleAutoScene, autoSceneLoading }) => {

  const [filter, setFilter] = useState<string>("all");

  const scenesByEffect = new Map(SCENES.map(s => [s.effect, s]));



  const filterChips = [

    { key: "all", label: "Tất cả (25)" },

    { key: "enterprise", label: "🏢 Mô hình AI (4)" },

    { key: "data", label: "📊 So sánh & Số (6)" },

    { key: "list", label: "📋 Danh sách (7)" },

    { key: "cta", label: "🎯 Điểm nhấn (4)" },

    { key: "leader", label: "📍 Chỉ dẫn (4)" }

  ];



  return (

    <div>

      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "4px 0 8px" }}>

        <b style={{ fontSize: 12.5, color: "#00E5FF", textTransform: "uppercase", letterSpacing: 0.5 }}>

          🎬 Cảnh hoạt ảnh che phủ màn hình

        </b>

        <span style={{ fontSize: 11, color: "var(--dm)" }}>Bấm hoặc kéo vào video</span>

      </div>



      {/* AI TỰ ĐỘNG CHÈN HOẠT ẢNH THEO KỊCH BẢN */}

      <div style={{ margin: "6px 0 14px", padding: "12px 14px", background: "linear-gradient(135deg, rgba(0, 102, 255, 0.12), rgba(0, 200, 255, 0.08))", border: "1px solid rgba(0, 195, 255, 0.3)", borderRadius: 10 }}>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>

          <b style={{ color: "#00E5FF", fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>

            <span>🪄</span>

            <span>AI chèn hoạt ảnh tự động</span>

          </b>

          <span style={{ fontSize: 10, padding: "2px 6px", background: "rgba(0, 229, 255, 0.2)", color: "#00E5FF", borderRadius: 4, fontWeight: 700 }}>

            Khớp lời thoại

          </span>

        </div>

        <div style={{ fontSize: 11.5, color: "var(--dm)", marginBottom: 10, lineHeight: 1.45 }}>

          Đọc kịch bản để tự động tạo cảnh đồ hoạ động che phủ màn hình: <b>Mô hình CRM</b>, <b>Quy trình vận hành</b>, <b>Kiến trúc Mô-đun</b>, <b>Phễu Data</b>, <b>So sánh</b>… đúng giây người nói!

        </div>

        <button

          className="go sm"

          style={{ width: "100%", padding: "8px 12px", fontSize: 12.5, fontWeight: 700, background: "linear-gradient(135deg, #0066FF, #00C8FF)", color: "#fff", border: 0, borderRadius: 6, cursor: "pointer", boxShadow: "0 4px 14px rgba(0, 102, 255, 0.35)" }}

          onClick={handleAutoScene}

          disabled={autoSceneLoading}

        >

          {autoSceneLoading ? "⏳ Đang phân tích kịch bản & chèn hoạt ảnh…" : "✨ Đọc kịch bản & Chèn hoạt ảnh"}

        </button>

      </div>



      {/* THANH LỌC NHANH (CHIPS) */}

      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 10 }} className="no-scrollbar">

        {filterChips.map(fc => (

          <button

            key={fc.key}

            type="button"

            onClick={() => setFilter(fc.key)}

            style={{

              padding: "3px 8px",

              fontSize: 11,

              fontWeight: 700,

              borderRadius: 99,

              border: filter === fc.key ? "1.5px solid #00E5FF" : "1px solid rgba(255,255,255,0.12)",

              background: filter === fc.key ? "rgba(0, 229, 255, 0.2)" : "rgba(255,255,255,0.03)",

              color: filter === fc.key ? "#FFFFFF" : "var(--dm)",

              cursor: "pointer",

              whiteSpace: "nowrap",

              transition: "all 0.15s ease"

            }}

          >

            {fc.label}

          </button>

        ))}

      </div>



      {/* CÁC NHÓM CẢNH HOẠT ẢNH */}

      {SCENE_GROUPS.filter(g => filter === "all" || filter === g.key).map(group => (

        <div key={group.key} style={{ marginBottom: 16 }}>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "10px 0 4px" }}>

            <b style={{ fontSize: 12, color: group.color, textTransform: "uppercase", letterSpacing: 0.5 }}>

              {group.title}

            </b>

            <span style={{ fontSize: 10, color: "var(--dm)" }}>{group.effects.length} mẫu</span>

          </div>

          <div style={{ fontSize: 11, color: "var(--dm)", marginBottom: 8, lineHeight: 1.35 }}>

            {group.desc}

          </div>

          <div style={{ display: "grid", gap: 6 }}>

            {group.effects.map(eff => {

              const sc = scenesByEffect.get(eff);

              if (!sc) return null;

              return (

                <Item key={sc.effect} d={{ type: "text", effect: sc.effect, text: sc.text, dur: 4 }}>

                  <b className="disp" style={{ color: "#fff" }}>{sc.name}</b>

                  <small style={{ color: "var(--dm)", display: "block", marginTop: 2 }}>{sc.hint}</small>

                </Item>

              );

            })}

          </div>

        </div>

      ))}



      {/* THẺ CHỈ DẪN CHỦ THỂ (LEADER LINE) */}

      {(filter === "all" || filter === "leader") && (

        <div style={{ marginBottom: 16 }}>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "14px 0 4px" }}>

            <b style={{ fontSize: 12, color: "#FFD400", textTransform: "uppercase", letterSpacing: 0.5 }}>

              📍 Thẻ chỉ dẫn chủ thể (Leader Line · Mike Editor)

            </b>

            <span style={{ fontSize: 10, color: "var(--dm)" }}>4 mẫu</span>

          </div>

          <div style={{ fontSize: 11, color: "var(--dm)", marginBottom: 8 }}>

            Thẻ chỉ dẫn thông tin kèm đường kẻ cong uốn lượn hướng vào đối tượng

          </div>

          <div style={{ display: "grid", gap: 6 }}>

            {LEADER_CARDS.map(lc => (

              <Item key={lc.text} d={{ type: "leader_card", icon: lc.icon, text: lc.text, color: lc.color, target_x: lc.target_x, target_y: lc.target_y }}>

                <b className="disp" style={{ color: lc.color }}>{lc.title}</b>

                <small style={{ color: "var(--dm)", display: "block", marginTop: 2 }}>{lc.desc}</small>

              </Item>

            ))}

          </div>

        </div>

      )}

    </div>

  );

};



export const Library: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState<string | null>(() => currentPreviewUrl);
  useEffect(() => {
    const handler = (e: any) => {
      setPlayingPreviewUrl(e.detail?.playing ? e.detail.url : null);
    };
    window.addEventListener("hinton-preview-change", handler);
    return () => window.removeEventListener("hinton-preview-change", handler);
  }, []);

  const [tab, setTab] = useState<string>("text");

  const [tabsCollapsed, setTabsCollapsed] = useState<boolean>(() => localStorage.getItem("hinton_tabs_collapsed") === "1");

  const [mine, setMine] = useState<any[]>([]);

  const ref = useRef(ctx);

  ref.current = ctx;

  useEffect(() => {

    const h = (e: any) => addItem(ref.current, e.detail);

    window.addEventListener("hinton-add", h);

    return () => window.removeEventListener("hinton-add", h);

  }, []);

  const cat = ctx.catalog || {};

  const add = (d: any) => addItem(ctx, d);

  const [hookLoading, setHookLoading] = useState(false);

  const [selectedHookStyle, setSelectedHookStyle] = useState<string>("shock");

  const handleTripleHook = async (styleKey?: string) => {

    const st = styleKey || selectedHookStyle;

    setHookLoading(true);

    try {

      const res = await api(`/api/projects/${ctx.pid}/triple-hook`, { method: "POST", body: { style: st } });

      if (res && res.plan) {

        ctx.set(res.plan);

        if (res.hook) {

          ctx.seek(res.hook.speech_start);

          alert(`⚡ Đã tạo Bộ 3 Hook 3s đầu (${res.hook.style || st}):\n• Tiêu đề khớp kịch bản: "${res.hook.headline || res.hook.text_hook}"\n• Visual Hook: ${res.hook.visual_hook}\n• Sound Hook: ${res.hook.sound_hook}`);

        }

      }

    } catch (e: any) {

      alert("Lỗi tạo Hook: " + e.message);

    } finally {

      setHookLoading(false);

    }

  };



  const [autoSceneLoading, setAutoSceneLoading] = useState(false);

  const handleAutoScene = async () => {

    setAutoSceneLoading(true);

    try {

      const res = await api(`/api/projects/${ctx.pid}/auto-scene`, { method: "POST" });

      if (res && res.plan) {

        ctx.set(res.plan);

        const sceneList = Array.isArray(res.scene) ? res.scene : (res.scene ? [res.scene] : []);

        if (sceneList.length > 0) {

          const first = sceneList[0];

          ctx.select({ kind: "emphasis_text", id: first.id });

          ctx.seek(first.start);

          alert(`✨ Đã phân tích kịch bản và chèn ${sceneList.length} phân đoạn hoạt ảnh (bao gồm CTA đoạn cuối)!`);

        }

      }

    } catch (e: any) {

      alert("Lỗi chèn hoạt ảnh: " + e.message);

    } finally {

      setAutoSceneLoading(false);

    }

  };



  const bodyRef = useRef<HTMLDivElement>(null);
  const scrollPosRef = useRef<Record<string, number>>({});

  const handleBodyScroll = (e: React.UIEvent<HTMLDivElement>) => {
    scrollPosRef.current[tab] = e.currentTarget.scrollTop;
  };

  useLayoutEffect(() => {
    if (bodyRef.current) {
      const saved = scrollPosRef.current[tab];
      if (saved !== undefined && bodyRef.current.scrollTop !== saved) {
        bodyRef.current.scrollTop = saved;
      }
    }
  });



  return (

    <div className="lib">

      <div className="lib-top-header">

        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, overflow: "hidden" }}>

          <span style={{ fontSize: 11.5, fontWeight: 800, color: "var(--orange-hot)", letterSpacing: 0.5, whiteSpace: "nowrap" }}>

            {tabsCollapsed ? `📂 ${TABS.find(([k]) => k === tab)?.[1] || "Mục"}` : "📂 DANH MỤC"}

          </span>

          {tabsCollapsed && (

            <select

              value={tab}

              onChange={(e) => setTab(e.target.value as any)}

              style={{ height: 22, fontSize: 11, padding: "0 6px", background: "#1E1E1E", color: "#FFF", border: "1px solid #333", borderRadius: 4, maxWidth: 110 }}

            >

              {TABS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}

            </select>

          )}

        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>

          <button

            type="button"

            className="ghost sm"

            style={{ padding: "1px 6px", fontSize: 11, color: "var(--dm)", borderRadius: 4 }}

            onClick={() => {

              const next = !tabsCollapsed;

              setTabsCollapsed(next);

              localStorage.setItem("hinton_tabs_collapsed", next ? "1" : "0");

            }}

            

          >

            {tabsCollapsed ? "▼ Hiện mục" : "▲ Giấu mục"}

          </button>

        </div>

      </div>

      {!tabsCollapsed && (

        <div className="libtabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>

      )}

      <div className="libbody" ref={bodyRef} onScroll={handleBodyScroll}>

        {tab === "text" && <>

          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "4px 0 8px" }}>

            <b style={{ fontSize: 12.5, color: "var(--orange-hot)", textTransform: "uppercase", letterSpacing: 0.5 }}>

              📝 Kiểu chữ & Hiệu ứng chữ

            </b>

            <span style={{ fontSize: 11, color: "var(--dm)" }}>Bấm hoặc kéo vào video</span>

          </div>



          <div style={{ display: "grid", gap: 7, marginBottom: 12 }}>

            <Item d={{ type: "hook" }}>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 3 }}>

                <b style={{ color: "#FFC400", fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>

                  <span>🎯</span>

                  <span>Tiêu đề Hook (Mở đầu)</span>

                </b>

                <span style={{ fontSize: 10, padding: "2px 6px", borderRadius: 4, background: "rgba(255,196,0,0.18)", color: "#FFC400", fontWeight: 700 }}>

                  0–3s đầu

                </span>

              </div>

              <div style={{ fontSize: 11.5, color: "var(--dm)", lineHeight: 1.35, marginBottom: 4 }}>

                Tiêu đề lớn giật tít đầu video để gây chú ý & giữ chân người xem.

              </div>

              <div style={{ fontSize: 11, color: "#fff", background: "rgba(0,0,0,0.35)", padding: "2px 8px", borderRadius: 4, display: "inline-block", fontFamily: "Phudu, sans-serif" }}>

                Mẫu: <span style={{ color: "#FFC400" }}>BÍ MẬT ÍT AI BIẾT</span>

              </div>

            </Item>



            {Object.entries(cat.text_effects || {}).filter(([k]) => !k.startsWith("scene_")).map(([k, v]: any) => {

              const info = TEXT_EFFECT_INFO[k] || {

                icon: "✨",

                title: v || k,

                badge: "Hiệu ứng",

                desc: "Hiệu ứng chữ tạo điểm nhấn cho video tại đầu đọc.",

                example: "TỪ KHÓA NHẤN",

              };

              return (

                <Item key={k} d={{ type: "text", effect: k, y: k === "text_behind_head" ? 0.23 : undefined }}>

                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 3 }}>

                    <b style={{ color: "#fff", fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>

                      <span>{info.icon}</span>

                      <span>{info.title}</span>

                    </b>

                    {info.badge && (

                      <span style={{ fontSize: 10, padding: "2px 6px", borderRadius: 4, background: "rgba(255,255,255,0.08)", color: "#3EE07F", fontWeight: 600 }}>

                        {info.badge}

                      </span>

                    )}

                  </div>

                  <div style={{ fontSize: 11.5, color: "var(--dm)", lineHeight: 1.35, marginBottom: 4 }}>

                    {info.desc}

                  </div>

                  <div style={{ fontSize: 11, color: "#fff", background: "rgba(0,0,0,0.35)", padding: "2px 8px", borderRadius: 4, display: "inline-block", fontFamily: "Phudu, sans-serif" }}>

                    Mẫu: <span style={{ color: "#FF9500" }}>{info.example}</span>

                  </div>

                </Item>

              );

            })}

          </div>

          {/* BỘ 3 HOOK 3S ĐẦU (ĐA DẠNG 5 PHONG CÁCH) */}

          {(() => {

            const curStyle = HOOK_STYLES_LIB.find((s) => s.key === selectedHookStyle) || HOOK_STYLES_LIB[0];

            return (

              <div draggable onDragStart={(e) => dragData(e, { type: "triple_hook", style: selectedHookStyle })} title="Kéo vào thanh thời gian hoặc video để chèn Bộ 3 Hook 3s đầu" style={{ margin: "10px 0 12px", padding: "12px 12px", background: "linear-gradient(135deg, rgba(255, 59, 48, 0.12), rgba(255, 149, 0, 0.08))", border: `1px solid ${curStyle.color}66`, borderRadius: 10, userSelect: "none" }}>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>

                  <b style={{ color: curStyle.color, fontSize: 13, display: "flex", alignItems: "center", gap: 5 }}>

                    ⚡ BỘ 3 HOOK 3S ĐẦU

                  </b>

                  <span style={{ fontSize: 10.5, padding: "2px 6px", background: `${curStyle.color}28`, color: curStyle.color, borderRadius: 4, fontWeight: 700 }}>5 Phong cách</span>

                </div>

                {/* 5 Nút chọn phong cách Hook khác nhau */}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4, marginBottom: 8 }}>

                  {HOOK_STYLES_LIB.map((st) => (

                    <button

                      key={st.key}

                      type="button"

                      onClick={(e) => { e.stopPropagation(); setSelectedHookStyle(st.key); }}

                      style={{

                        padding: "5px 2px",

                        fontSize: 10.5,

                        fontWeight: 700,

                        borderRadius: 6,

                        border: selectedHookStyle === st.key ? `1.5px solid ${st.color}` : "1px solid rgba(255,255,255,0.12)",

                        background: selectedHookStyle === st.key ? `${st.color}28` : "rgba(255,255,255,0.04)",

                        color: selectedHookStyle === st.key ? "#FFFFFF" : "var(--dm)",

                        cursor: "pointer",

                        transition: "all 0.15s ease",

                      }}

                      

                    >

                      {st.name}

                    </button>

                  ))}

                </div>

                {/* Chi tiết phong cách đang chọn */}

                <div style={{ fontSize: 11, background: "rgba(0,0,0,0.35)", borderRadius: 6, padding: "6px 8px", marginBottom: 8, lineHeight: 1.45 }}>

                  <div><b>Tag:</b> <span style={{ color: curStyle.color }}>{curStyle.badge}</span> · <b>Chữ:</b> {curStyle.textEff}</div>

                  <div><b>Hình ảnh:</b> {curStyle.visual} · <b>Âm thanh:</b> {curStyle.sound}</div>

                  <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 10, marginTop: 2 }}>✦ Tự trích xuất câu nói mở đầu của bạn làm tiêu đề</div>

                </div>

                <button

                  className="go sm"

                  style={{ width: "100%", padding: "8px 12px", fontSize: 12.5, fontWeight: 700, background: `linear-gradient(135deg, ${curStyle.color}, #FF9500)`, color: "#fff", border: 0, borderRadius: 6, boxShadow: `0 4px 14px ${curStyle.color}44`, cursor: "pointer" }}

                  onClick={() => handleTripleHook(selectedHookStyle)}

                  disabled={hookLoading}

                >

                  {hookLoading ? "Đang tạo Hook…" : `Tạo Bộ 3 Hook (${curStyle.name})`}

                </button>

              </div>

            );

          })()}



          <div className="hint" style={{ marginTop: 12 }}>

            💡 Mẹo: Vào tab <b>Lời thoại</b> → bôi đen cụm từ → chọn <b>“Làm chữ nhấn”</b> để tạo chữ nhảy theo giọng nói.

          </div>

        </>}

        {tab === "scene" && (

          <SceneAnimationTab

            ctx={ctx}

            add={add}

            Item={Item}

            handleAutoScene={handleAutoScene}

            autoSceneLoading={autoSceneLoading}

          />

        )}

        {tab === "image" && <ImageLib ctx={ctx} add={add} />}

        {tab === "video" && <VideoLib ctx={ctx} add={add} />}

        {tab === "fx" && <>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "4px 0 8px" }}>

            <b style={{ fontSize: 12.5, color: "#FF453A", textTransform: "uppercase", letterSpacing: 0.5, display: "flex", alignItems: "center", gap: 6 }}>

              <span>💥</span>

              <span>Hiệu ứng Cực Mạnh (Heavy Impact)</span>

            </b>

            <span style={{ fontSize: 10, padding: "2px 6px", borderRadius: 4, background: "rgba(255, 69, 58, 0.22)", color: "#FF6961", fontWeight: 700 }}>

              Reels Triệu View

            </span>

          </div>

          <div style={{ display: "grid", gap: 6, marginBottom: 14 }}>

            {Object.entries(cat.video_effects || {})

              .filter(([k]) => ["crash_zoom", "quake_hit", "zoom_punch", "recoil_kick", "rgb_glitch", "strobe_flash", "spin_punch", "shockwave"].includes(k))

              .map(([k, v]: any) => (

                <Item key={k} d={{ type: "fx", effect: k }}>

                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>

                    <EffectPreview effect={k} isTransition={false} size="thumb" label={v} />

                    <div style={{ flex: 1, minWidth: 0 }}>

                      <b style={{ color: "#FFC400" }}>{v}</b>

                      <small style={{ display: "block", color: "var(--dm)" }}>{k}</small>

                    </div>

                  </div>

                </Item>

              ))}

          </div>



          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "10px 0 8px" }}>

            <b style={{ fontSize: 12.5, color: "#00E5FF", textTransform: "uppercase", letterSpacing: 0.5, display: "flex", alignItems: "center", gap: 6 }}>

              <span>✨</span>

              <span>Hiệu ứng Chuyển Động & Kịch Tính</span>

            </b>

            <span style={{ fontSize: 10.5, color: "var(--dm)" }}>Điện ảnh</span>

          </div>

          <div style={{ display: "grid", gap: 6, marginBottom: 14 }}>

            {Object.entries(cat.video_effects || {})

              .filter(([k]) => !["crash_zoom", "quake_hit", "zoom_punch", "recoil_kick", "rgb_glitch", "strobe_flash", "spin_punch", "shockwave"].includes(k))

              .map(([k, v]: any) => (

                <Item key={k} d={{ type: "fx", effect: k }}>

                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>

                    <EffectPreview effect={k} isTransition={false} size="thumb" label={v} />

                    <div style={{ flex: 1, minWidth: 0 }}>

                      <b>{v}</b>

                      <small style={{ display: "block", color: "var(--dm)" }}>{k}</small>

                    </div>

                  </div>

                </Item>

              ))}

          </div>

          {/* PHẦN 1: ZOOM XEN KẼ Ở VẾT CẮT */}

          <div className="lib-section-card">

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>

              <b style={{ fontSize: 12.5, color: "#FFC400", textTransform: "uppercase", letterSpacing: 0.5, display: "flex", alignItems: "center", gap: 6 }}>

                <span>🔍</span>

                <span>Zoom xen kẽ ở vết cắt</span>

              </b>

            </div>

            <label className="opt" style={{ padding: "8px 0 12px", marginBottom: 14, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>

              <div>

                <b>Bật zoom xen kẽ</b>

                <small>Giả cảm giác nhiều máy quay</small>

              </div>

              <input type="checkbox" className="sw" checked={ctx.plan.cut_zoom.enabled} onChange={(e) => ctx.set({ ...ctx.plan, cut_zoom: { ...ctx.plan.cut_zoom, enabled: e.target.checked } })} />

            </label>

            <div className="row slider-row">

              <span className="slider-lbl">Mức zoom</span>

              <input type="range" className="slider-input" min={1.02} max={1.3} step={0.01} value={ctx.plan.cut_zoom.level}

                onChange={(e) => ctx.set({ ...ctx.plan, cut_zoom: { enabled: true, level: +e.target.value } }, { coalesce: "cutzoom" })} />

              <b className="slider-val" style={{ color: "#FFC400" }}>{Math.round((ctx.plan.cut_zoom.level - 1) * 100)}%</b>

            </div>

          </div>



          {/* PHẦN 2: MÀU PHIM & SẮC ĐỘ (COLOR GRADING) */}

          <div className="lib-section-card">

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>

              <b style={{ fontSize: 12.5, color: "#00E5FF", textTransform: "uppercase", letterSpacing: 0.5, display: "flex", alignItems: "center", gap: 6 }}>

                <span>🎨</span>

                <span>Màu phim & Sắc độ (Color Grading)</span>

              </b>

            </div>

            <div className="chips2" style={{ gap: 7, marginBottom: 16 }}>

              {Object.entries(cat.luts || {}).map(([k, v]: any) => (

                <button key={k} className={ctx.plan.lut === k ? "on" : ""} onClick={() => ctx.set({ ...ctx.plan, lut: k })}>{v}</button>

              ))}

            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>

              <div className="row slider-row">

                <span className="slider-lbl">Sắc độ (Độ tươi)</span>

                <input

                  type="range"

                  className="slider-input"

                  min={0}

                  max={200}

                  step={2}

                  value={ctx.plan.color_grade?.saturation ?? 100}

                  

                  onChange={(e) => ctx.set({ ...ctx.plan, color_grade: { ...(ctx.plan.color_grade || {}), saturation: +e.target.value } }, { coalesce: "color_grade" })}

                />

                <b className="slider-val" style={{ color: "#00E5FF" }}>{ctx.plan.color_grade?.saturation ?? 100}%</b>

              </div>

              <div className="row slider-row">

                <span className="slider-lbl">Độ sáng</span>

                <input

                  type="range"

                  className="slider-input"

                  min={70}

                  max={130}

                  step={1}

                  value={ctx.plan.color_grade?.brightness ?? 100}

                  

                  onChange={(e) => ctx.set({ ...ctx.plan, color_grade: { ...(ctx.plan.color_grade || {}), brightness: +e.target.value } }, { coalesce: "color_grade" })}

                />

                <b className="slider-val" style={{ color: "#FFD400" }}>{ctx.plan.color_grade?.brightness ?? 100}%</b>

              </div>

              <div className="row slider-row">

                <span className="slider-lbl">Tương phản</span>

                <input

                  type="range"

                  className="slider-input"

                  min={70}

                  max={140}

                  step={1}

                  value={ctx.plan.color_grade?.contrast ?? 100}

                  

                  onChange={(e) => ctx.set({ ...ctx.plan, color_grade: { ...(ctx.plan.color_grade || {}), contrast: +e.target.value } }, { coalesce: "color_grade" })}

                />

                <b className="slider-val" style={{ color: "#3EE07F" }}>{ctx.plan.color_grade?.contrast ?? 100}%</b>

              </div>

              <div className="row slider-row">

                <span className="slider-lbl">Nhiệt độ (Ấm/Lạnh)</span>

                <input

                  type="range"

                  className="slider-input"

                  min={-50}

                  max={50}

                  step={2}

                  value={ctx.plan.color_grade?.warmth ?? 0}

                  

                  onChange={(e) => ctx.set({ ...ctx.plan, color_grade: { ...(ctx.plan.color_grade || {}), warmth: +e.target.value } }, { coalesce: "color_grade" })}

                />

                <b className="slider-val" style={{ color: (ctx.plan.color_grade?.warmth ?? 0) > 0 ? "#FFA726" : (ctx.plan.color_grade?.warmth ?? 0) < 0 ? "#29B6F6" : "#FFF" }}>

                  {ctx.plan.color_grade?.warmth ?? 0}

                </b>

              </div>

            </div>

          </div>



          {/* PHẦN 3: CHỈNH DA MẶT & LÀM ĐẸP (FACE BEAUTY) */}

          <div className="lib-section-card">

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>

              <b style={{ fontSize: 12.5, color: "#F472B6", textTransform: "uppercase", letterSpacing: 0.5, display: "flex", alignItems: "center", gap: 6 }}>

                <span>✨</span>

                <span>Chỉnh da mặt & Làm đẹp (Face Beauty)</span>

              </b>

            </div>

            <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap" }}>

              <button className="ghost sm" onClick={() => ctx.set({ ...ctx.plan, face_beauty: { enabled: true, smooth: 35, brighten: 15, rosy: 10, clarity: 70 } })}>🌸 Tự nhiên</button>

              <button className="ghost sm" onClick={() => ctx.set({ ...ctx.plan, face_beauty: { enabled: true, smooth: 60, brighten: 25, rosy: 20, clarity: 80 } })}>💖 Trắng hồng</button>

              <button className="ghost sm" onClick={() => ctx.set({ ...ctx.plan, face_beauty: { enabled: true, smooth: 25, brighten: 10, rosy: 5, clarity: 85 } })}>💼 Nam tính</button>

              <button className="ghost sm" onClick={() => ctx.set({ ...ctx.plan, face_beauty: { enabled: true, smooth: 75, brighten: 35, rosy: 20, clarity: 75 } })}>🌟 Mịn sứ</button>

              <button className="ghost sm" style={{ color: "#EF4444" }} onClick={() => ctx.set({ ...ctx.plan, face_beauty: { enabled: false, smooth: 0, brighten: 0, rosy: 0, clarity: 50 } })}>✕ Tắt</button>

            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>

              <div className="row slider-row">

                <span className="slider-lbl">🌸 Mịn da</span>

                <input

                  type="range"

                  className="slider-input"

                  min={0}

                  max={100}

                  step={1}

                  value={ctx.plan.face_beauty?.smooth ?? 0}

                  

                  onChange={(e) => ctx.set({ ...ctx.plan, face_beauty: { ...(ctx.plan.face_beauty || {}), enabled: true, smooth: +e.target.value } }, { coalesce: "face_beauty" })}

                />

                <b className="slider-val" style={{ color: "#F472B6" }}>{ctx.plan.face_beauty?.smooth ?? 0}%</b>

              </div>

              <div className="row slider-row">

                <span className="slider-lbl">☀️ Sáng da</span>

                <input

                  type="range"

                  className="slider-input"

                  min={0}

                  max={100}

                  step={1}

                  value={ctx.plan.face_beauty?.brighten ?? 0}

                  

                  onChange={(e) => ctx.set({ ...ctx.plan, face_beauty: { ...(ctx.plan.face_beauty || {}), enabled: true, brighten: +e.target.value } }, { coalesce: "face_beauty" })}

                />

                <b className="slider-val" style={{ color: "#FBBF24" }}>{ctx.plan.face_beauty?.brighten ?? 0}%</b>

              </div>

              <div className="row slider-row">

                <span className="slider-lbl">🍑 Hồng hào</span>

                <input

                  type="range"

                  className="slider-input"

                  min={-50}

                  max={50}

                  step={2}

                  value={ctx.plan.face_beauty?.rosy ?? 0}

                  

                  onChange={(e) => ctx.set({ ...ctx.plan, face_beauty: { ...(ctx.plan.face_beauty || {}), enabled: true, rosy: +e.target.value } }, { coalesce: "face_beauty" })}

                />

                <b className="slider-val" style={{ color: (ctx.plan.face_beauty?.rosy ?? 0) > 0 ? "#FB923C" : (ctx.plan.face_beauty?.rosy ?? 0) < 0 ? "#38BDF8" : "#FFF" }}>

                  {(ctx.plan.face_beauty?.rosy ?? 0) > 0 ? `+${ctx.plan.face_beauty?.rosy}` : (ctx.plan.face_beauty?.rosy ?? 0)}

                </b>

              </div>

              <div className="row slider-row">

                <span className="slider-lbl">👁️ Giữ nét</span>

                <input

                  type="range"

                  className="slider-input"

                  min={0}

                  max={100}

                  step={2}

                  value={ctx.plan.face_beauty?.clarity ?? 50}

                  

                  onChange={(e) => ctx.set({ ...ctx.plan, face_beauty: { ...(ctx.plan.face_beauty || {}), enabled: true, clarity: +e.target.value } }, { coalesce: "face_beauty" })}

                />

                <b className="slider-val" style={{ color: "#22D3EE" }}>{ctx.plan.face_beauty?.clarity ?? 50}%</b>

              </div>

            </div>

          </div>

        </>}

        {tab === "tr" && <>

          <div className="label">Chuyển cảnh (kèm bản xem GIF loop) · đặt ở vết cắt</div>

          <div style={{ display: "grid", gap: 6 }}>

            {Object.entries(cat.transitions || {}).map(([k, v]: any) => (

              <Item key={k} d={{ type: "transition", effect: k }}>

                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>

                  <EffectPreview effect={k} isTransition={true} size="thumb" label={v} />

                  <div style={{ flex: 1, minWidth: 0 }}>

                    <b>⇄ {v}</b>

                    <small style={{ display: "block", color: "var(--dm)" }}>{k}</small>

                  </div>

                </div>

              </Item>

            ))}

          </div>

        </>}

        {tab === "sfx" && <SfxLib ctx={ctx} />}

        {tab === "music" && <>

          <div className="label">Nhạc nền · bấm ▶ để nghe thử</div>

          <label className="opt"><div><b>Bật nhạc nền</b><small>Tự hạ khi có người nói</small></div>

            <input type="checkbox" className="sw" checked={ctx.plan.music.enabled} onChange={(e) => ctx.set({ ...ctx.plan, music: { ...ctx.plan.music, enabled: e.target.checked } }, { lock: "music" })} /></label>

          <MusicUpload ctx={ctx} onDone={(t) => { setMine((m) => [...m, t]); window.dispatchEvent(new CustomEvent("hinton-add", { detail: { type: "music", track: t.track } })); }} />

          {Object.entries(groupBy([...(cat.music || []), ...mine.filter((t) => !(cat.music || []).some((c: any) => c.track === t.track))], (t: any) => t.mood)).map(([mood, ts]: any) => (

            <div key={mood}>

              <div className="sublabel">{MOOD[mood] || mood}</div>

              {ts.map((t: any) => (

                <div key={t.track} className={`trk ${ctx.plan.music.track === t.track ? "on" : ""}`}>

                  {(() => {
                    const musicUrl = `/assets/music/${t.track}`;
                    const isPlaying = playingPreviewUrl === musicUrl;
                    return (
                      <button
                        className={`pv ${isPlaying ? "playing" : ""}`}
                        onClick={() => togglePreview(musicUrl)}
                        title={isPlaying ? "Dừng nghe thử" : "Nghe thử"}
                      >
                        {isPlaying ? "⏹" : "▶"}
                      </button>
                    );
                  })()}

                  <button className="tn" draggable onDragStart={(e) => dragData(e, { type: "music", track: t.track })} onClick={() => add({ type: "music", track: t.track })} title="Bấm hoặc kéo thả vào làn Nhạc / video">{t.name}</button>

                </div>

              ))}

            </div>

          ))}

          <button className="ghost sm" onClick={stopPreview}>■ Dừng nghe thử</button>

          <div className="hint"><b>Nhạc trend TikTok:</b> nhạc viral có bản quyền — tắt nhạc nền ở đây, xuất video, rồi chọn âm thanh trend ngay trong TikTok khi đăng (vừa hợp lệ, vừa được đẩy theo trend).</div>

        </>}

        {tab === "style" && <StyleLib ctx={ctx} />}

      </div>

    </div>

  );

};



const MOOD: Record<string, string> = { cua_toi: "Nhạc của tôi", sang_trong: "Sang trọng", nang_dong: "Năng động", truyen_cam_hung: "Truyền cảm hứng", toi_gian: "Tối giản", cang_thang: "Căng thẳng", vui_tuoi: "Vui tươi" };



const SFXN: Record<string, string> = { riser: "Riser (dồn lên)", glitch: "Glitch", typing: "Gõ phím", record_scratch: "Rít đĩa", pop: "Pop (chữ nảy)", whoosh: "Whoosh (chuyển cảnh)", ting: "Ting (con số)", boom: "Boom (zoom nhấn)", swoosh: "Swoosh (ảnh hiện)", click: "Click", cash: "Tiền (giá)", buzz: "Buzz (cảnh báo)", camera: "Chụp ảnh" };

function groupBy<T>(a: T[], f: (x: T) => string) { const o: Record<string, T[]> = {}; for (const x of a) (o[f(x)] ||= []).push(x); return o; }



interface StyleMeta {

  icon: string;

  badge: string;

  badgeColor: string;

  category: "all" | "user" | "trend" | "business" | "cinema";

  title: string;

  desc: string;

  subAccent: string;

  subAccentName: string;

  subColor: string;

  font: string;

  lut: string;

  lutName: string;

  paceName: string;

  cutZoom: number;

}



const STYLE_METADATA: Record<string, StyleMeta> = {
  st_hoat_anh_explainer: {
    icon: "🚀",
    badge: "⭐ Độc quyền",
    badgeColor: "#FFC400",
    category: "user",
    title: "Kiểu Bùi Hữu Thắng (Explainer & Đồ họa AI)",
    desc: "Hoạt ảnh & đồ họa AI minh họa dày đặc, thẻ UI kính mờ sinh động, chữ nhấn nổi bật, nhịp gọt chuẩn Reels triệu view.",
    subAccent: "#00E5FF",
    subAccentName: "Xanh Cyan Neon",
    subColor: "#FFFFFF",
    font: "Montserrat",
    lut: "none",
    lutName: "Sắc nét tươi sáng",
    paceName: "Nhanh cuốn hút",
    cutZoom: 1.12,
  },
};



const SCENE_THEME_INFO: Record<string, { name: string; color: string; desc: string }> = {
  dossier: { name: "Hồ sơ điều tra & Bí mật", color: "#FFE600", desc: "Giấy tài liệu tối, dạ quang highlighter, dấu đỏ Classified, kịch tính documentary" },

  realestate: { name: "Bất động sản cao cấp", color: "#FFD400", desc: "Ngọc bích đậm, viền vàng kim, phát quang cyan, nhường sân khấu đồ hoạ BĐS" },

  tech_saas: { name: "Công nghệ SaaS & AI", color: "#00E5FF", desc: "Viền sáng neon cyan, không gian số deep blue, chuẩn phần mềm & infographic" },

  hinton_reels: { name: "Hinton Reels Triệu View", color: "#FFC400", desc: "Vàng hổ phách & đen mun, nhịp độ siêu gắt, thu hút chú ý tức thì" },

  editorial: { name: "Tạp chí sang trọng", color: "#E8735A", desc: "Tông cam đất & chữ có chân cao cấp, người nói PiP góc trên" },

  minimal: { name: "Tối giản chuyên gia", color: "#F4F4F5", desc: "Xám than & bạc thanh thoát, tập trung trọn vẹn vào tri thức" },

  glass: { name: "Kính mờ công nghệ (Glass)", color: "#3EE07F", desc: "Viền sáng neon cyan, kính mờ hiện đại" },

  pastel: { name: "Hồng Pastel năng động", color: "#E8358A", desc: "Tươi trẻ, cuốn hút, hợp lifestyle" },

  dark: { name: "Tối viền đỏ cá tính", color: "#FF3B30", desc: "Viền đỏ nổi bật, phong cách mạnh mẽ" },

};



const StyleLib: React.FC<{ ctx: Ctx }> = ({ ctx }) => {

  const [filter, setFilter] = useState<"all" | "user" | "trend" | "business" | "cinema">("all");

  const [toastMsg, setToastMsg] = useState("");

  const presets = ctx.catalog?.presets || {};

  const currentPreset = ctx.plan.preset || "st_hoat_anh_explainer";



  const allEntries = Object.entries(presets);

  // Sắp xếp: phong cách của bạn lên đầu tiên

  allEntries.sort(([a], [b]) => {

    const isAUser = a.startsWith("st_");

    const isBUser = b.startsWith("st_");

    if (isAUser && !isBUser) return -1;

    if (!isAUser && isBUser) return 1;

    return 0;

  });



  const filteredEntries = allEntries.filter(([k]) => {

    if (filter === "all") return true;

    const meta = STYLE_METADATA[k];

    if (!meta) return filter === "user" ? k.startsWith("st_") : false;

    return meta.category === filter;

  });



  const applyStyle = (k: string, meta?: StyleMeta) => {

    const q: any = structuredClone(ctx.plan);

    q.preset = k;



    // Tự động nhận diện Theme hoạt ảnh & Bảng màu chuyển động theo Phong cách

    let themeKey = "glass";

    const lk = k.toLowerCase();

    if (lk.includes("dossier") || lk.includes("ho_so") || lk.includes("dieu_tra")) themeKey = "dossier";
    else if (lk.includes("bat_dong_san") || lk.includes("realestate")) themeKey = "realestate";

    else if (lk.includes("cong_nghe") || lk.includes("saas") || lk.includes("tech") || k === "st_hoat_anh_explainer") themeKey = "tech_saas";

    else if (k === "editorial_ai" || lk.includes("editorial")) themeKey = "editorial";

    else if (lk.includes("toi_gian") || lk.includes("minimal")) themeKey = "minimal";

    else if (lk.includes("dark") || lk.includes("terminal")) themeKey = "dark";

    else if (lk.includes("glass")) themeKey = "glass";



    q.scene_theme = themeKey;



    const themeMeta = SCENE_THEME_INFO[themeKey] || SCENE_THEME_INFO.hinton_reels;

    const targetAccent = meta?.subAccent || themeMeta.color;



    // ĐỒNG BỘ TOÀN BỘ MÀU HOẠT ẢNH TRÊN TIMELINE SANG MÀU CỦA PHONG CÁCH

    if (Array.isArray(q.emphasis_text)) {

      q.emphasis_text = q.emphasis_text.map((it: any) => {

        if (it.effect?.startsWith("scene_")) {

          return { ...it, color: targetAccent };

        }

        return it;

      });

    }



    if (meta) {

      q.subtitles = {

        ...(q.subtitles || {}),

        color: meta.subColor || "#FFFFFF",

        accent: targetAccent,

        font: meta.font || (themeKey === "editorial" ? "Playfair Display" : themeKey === "tech_saas" ? "JetBrains Mono" : "Phudu"),

        style: k === "editorial_ai" ? "serif_line" : k === "text_hook_sanchez" ? "box" : "keyword_big",

        box: k === "text_hook_sanchez",

        y: 0.76, // QUY TẮC BẤT DI BẤT DỊCH: KHÔNG BAO GIỜ CHE MẶT NGƯỜI NÓI

      };

      q.lut = meta.lut || "none";

      if (meta.cutZoom) {

        q.cut_zoom = { enabled: meta.cutZoom > 1.0, level: meta.cutZoom };

      }

    } else {

      q.subtitles = {

        ...(q.subtitles || {}),

        accent: targetAccent,

        y: 0.76,

      };

    }

    ctx.set(q);

    const title = meta?.title || (presets as any)[k] || k;

    setToastMsg(`✓ Đã áp dụng: ${title} (Hoạt ảnh: ${themeMeta.name})`);

    setTimeout(() => setToastMsg(""), 3500);



    try {

      api(`/api/projects/${ctx.pid}/ai`, { body: { message: `phong cách ${k.replace(/_/g, " ")}` } }).catch(() => {});

    } catch { /* */ }

  };



  return (

    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>

      {toastMsg && (

        <div

          style={{

            background: "rgba(43, 196, 107, 0.15)",

            border: "1px solid #2BC46B",

            color: "#2BC46B",

            padding: "8px 12px",

            borderRadius: 8,

            fontSize: 12,

            fontWeight: 700,

            marginBottom: 10,

            display: "flex",

            alignItems: "center",

            gap: 6,

          }}

        >

          {toastMsg}

        </div>

      )}



      {/* Bộ lọc danh mục (tự xuống dòng, không bao giờ bị thanh cuộn ngang) */}

      <div style={{ display: "flex", gap: 4, marginBottom: 10, flexWrap: "wrap" }}>

        {[

          { id: "all", label: "Tất cả" },

          { id: "user", label: "⭐ Của bạn" },

          { id: "trend", label: "🔥 Xu hướng" },

          { id: "business", label: "💼 Chuyên gia" },

          { id: "cinema", label: "🎬 Điện ảnh" },

        ].map((btn) => (

          <button

            key={btn.id}

            type="button"

            className={filter === btn.id ? "on sm" : "ghost sm"}

            style={{

              padding: "2px 7px",

              fontSize: 11,

              whiteSpace: "nowrap",

              fontWeight: filter === btn.id ? 800 : 500,

              borderRadius: 6,

            }}

            onClick={() => setFilter(btn.id as any)}

          >

            {btn.label}

          </button>

        ))}

      </div>



      {/* Danh sách thẻ phong cách (chống tràn, chống đè chữ khi thu nhỏ) */}

      <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden", paddingRight: 2 }}>

        {filteredEntries.map(([k, rawLabel]) => {

          const isCurrent = currentPreset === k;

          const meta: StyleMeta = STYLE_METADATA[k] || {

            icon: k.startsWith("st_") ? "⭐" : "✨",

            badge: k.startsWith("st_") ? "Của bạn" : "Mẫu sẵn",

            badgeColor: "#38BDF8",

            category: k.startsWith("st_") ? "user" : "trend",

            title: String(rawLabel),

            desc: "Phong cách chuẩn đã được huấn luyện cho dự án của bạn.",

            subAccent: "#FFD400",

            subAccentName: "Vàng Nhấn",

            subColor: "#FFFFFF",

            font: "Be Vietnam Pro",

            lut: "none",

            lutName: "Chuẩn",

            paceName: "Nhịp vừa",

            cutZoom: 1.1,

          };



          return (

            <div

              key={k}

              draggable

              onDragStart={(e) => dragData(e, { type: "preset", preset: k })}

              onClick={() => applyStyle(k, meta)}

              title="Bấm hoặc kéo vào video / thanh thời gian để áp dụng"

              style={{

                background: isCurrent ? "rgba(255, 196, 0, 0.08)" : "#1C1C1C",

                border: isCurrent ? "1.5px solid #FFC400" : "1px solid rgba(255, 255, 255, 0.08)",

                borderRadius: 9,

                padding: "9px 10px",

                marginBottom: 8,

                cursor: "pointer",

                boxShadow: isCurrent ? "0 0 16px rgba(255, 196, 0, 0.2)" : "none",

                transition: "all 0.15s ease",

                boxSizing: "border-box",

                width: "100%",

                overflow: "hidden",

              }}

              onMouseEnter={(e) => {

                if (!isCurrent) (e.currentTarget as HTMLElement).style.borderColor = "rgba(255, 196, 0, 0.4)";

              }}

              onMouseLeave={(e) => {

                if (!isCurrent) (e.currentTarget as HTMLElement).style.borderColor = "rgba(255, 255, 255, 0.08)";

              }}

            >

              {/* Hàng 1: Icon + Huy hiệu + Trạng thái Đang dùng (tách riêng, không bao giờ đè lên chữ) */}

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 5 }}>

                <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0, overflow: "hidden" }}>

                  <span style={{ fontSize: 15, lineHeight: 1, flexShrink: 0 }}>{meta.icon}</span>

                  <span

                    style={{

                      fontSize: 9.5,

                      color: meta.badgeColor,

                      border: `1px solid ${meta.badgeColor}`,

                      padding: "1px 5px",

                      borderRadius: 4,

                      fontWeight: 700,

                      whiteSpace: "nowrap",

                      overflow: "hidden",

                      textOverflow: "ellipsis",

                    }}

                  >

                    {meta.badge}

                  </span>

                </div>

                {isCurrent && (

                  <span

                    style={{

                      fontSize: 9,

                      background: "#FFC400",

                      color: "#000",

                      fontWeight: 800,

                      padding: "1px 5px",

                      borderRadius: 4,

                      flexShrink: 0,

                      whiteSpace: "nowrap",

                    }}

                  >

                    ✓ ĐANG DÙNG

                  </span>

                )}

              </div>



              {/* Hàng 2: Tiêu đề riêng biệt trên dòng riêng, co giãn thoải mái, chữ nhỏ gọn vừa vặn */}

              <div

                style={{

                  fontSize: 12,

                  color: isCurrent ? "#FFC400" : "#FFF",

                  fontWeight: 700,

                  lineHeight: 1.35,

                  marginBottom: 5,

                  wordBreak: "break-word",

                  overflowWrap: "anywhere",

                }}

              >

                {meta.title}

              </div>



              {/* Mô tả tính năng dễ hiểu */}

              <p style={{ margin: "0 0 7px 0", fontSize: 10.5, color: "#9E9E9E", lineHeight: 1.4, wordBreak: "break-word", overflowWrap: "anywhere" }}>

                {meta.desc}

              </p>



              {/* Các thông số đặc trưng */}

              <div style={{ display: "flex", flexWrap: "wrap", gap: 4, fontSize: 10 }}>

                <span

                  style={{

                    display: "inline-flex",

                    alignItems: "center",

                    gap: 4,

                    background: "rgba(255,255,255,0.06)",

                    padding: "2px 6px",

                    borderRadius: 4,

                    color: "#DDD",

                  }}

                >

                  <span

                    style={{

                      width: 6,

                      height: 6,

                      borderRadius: "50%",

                      background: meta.subAccent,

                      display: "inline-block",

                      boxShadow: `0 0 5px ${meta.subAccent}`,

                      flexShrink: 0,

                    }}

                  />

                  {meta.subAccentName}

                </span>

                <span style={{ background: "rgba(255,255,255,0.06)", padding: "2px 6px", borderRadius: 4, color: "#DDD" }}>

                  🔤 {meta.font}

                </span>

                <span style={{ background: "rgba(255,255,255,0.06)", padding: "2px 6px", borderRadius: 4, color: "#DDD" }}>

                  🎞️ {meta.lutName}

                </span>

                <span style={{ background: "rgba(255,255,255,0.06)", padding: "2px 6px", borderRadius: 4, color: "#DDD" }}>

                  ⚡ {meta.paceName}

                </span>

              </div>

            </div>

          );

        })}



        {/* Giao diện cảnh đồ hoạ */}

        <div className="label" style={{ marginTop: 18, marginBottom: 8 }}>Giao diện cảnh đồ hoạ (Scene Themes)</div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 6, marginBottom: 12 }}>

          {Object.entries(SCENE_THEME_INFO).map(([themeKey, info]) => {

            const isThemeCurrent = (ctx.plan as any).scene_theme === themeKey || (!ctx.plan.scene_theme && themeKey === "glass");

            return (

              <div

                key={themeKey}

                onClick={() => {

                  const themeColor = info.color || "#FFD400";

                  let sub: any = { ...ctx.plan.subtitles, accent: themeColor };

                  if (themeKey === "editorial") sub = { ...sub, style: "serif_line", color: "#F4EFEA", y: 0.77 };

                  else if (sub.style === "serif_line") sub = { ...sub, style: "keyword_big", color: "#FFFFFF", y: 0.7 };

                  ctx.set({ ...ctx.plan, scene_theme: themeKey, subtitles: sub } as any);

                  setToastMsg(`✓ Đã đổi cảnh: ${info.name}`);

                  setTimeout(() => setToastMsg(""), 3500);

                }}

                style={{

                  background: isThemeCurrent ? "rgba(0, 229, 255, 0.1)" : "#1C1C1C",

                  border: isThemeCurrent ? `1.5px solid ${info.color}` : "1px solid rgba(255,255,255,0.08)",

                  borderRadius: 8,

                  padding: "7px 8px",

                  cursor: "pointer",

                  transition: "all 0.15s ease",

                  overflow: "hidden",

                }}

              >

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4, marginBottom: 3 }}>

                  <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0, overflow: "hidden" }}>

                    <span style={{ width: 7, height: 7, borderRadius: "50%", background: info.color, boxShadow: `0 0 5px ${info.color}`, flexShrink: 0 }} />

                    <b style={{ fontSize: 11, color: isThemeCurrent ? info.color : "#FFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{info.name}</b>

                  </div>

                  {isThemeCurrent && (

                    <span style={{ fontSize: 9, color: info.color, fontWeight: 800, flexShrink: 0 }}>✓ Chọn</span>

                  )}

                </div>

                <small style={{ display: "block", color: "#888", fontSize: 10, lineHeight: 1.3, wordBreak: "break-word" }}>{info.desc}</small>

              </div>

            );

          })}

        </div>



        {/* Mẹo thông minh */}

        <div

          style={{

            background: "rgba(255, 196, 0, 0.08)",

            border: "1px dashed rgba(255, 196, 0, 0.3)",

            borderRadius: 8,

            padding: "10px 12px",

            color: "#DDD",

            fontSize: 11.5,

            lineHeight: 1.5,

            marginTop: 8,

            marginBottom: 20,

          }}

        >

          💡 <b>Mẹo:</b> Đổi phong cách sẽ tự động cập nhật bảng màu chữ, phông chữ, màu phim và nhịp zoom của video mà <b>không làm mất</b> bất kỳ đoạn cắt hay chữ/ảnh nào bạn đã sửa tay.

        </div>

      </div>

    </div>

  );

};



const SfxLib: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const [playingUrl, setPlayingUrl] = useState<string | null>(() => currentPreviewUrl);
  useEffect(() => {
    const handler = (e: any) => {
      setPlayingUrl(e.detail?.playing ? e.detail.url : null);
    };
    window.addEventListener("hinton-preview-change", handler);
    return () => window.removeEventListener("hinton-preview-change", handler);
  }, []);

  const lib = ctx.catalog?.sfx || {};

  const mine: { code: string; name: string }[] = ctx.catalog?.sfx_user || [];

  const [q, setQ] = useState("");

  const shown = mine.filter((m) => !q.trim() || m.name.toLowerCase().includes(q.trim().toLowerCase()));

  const del = async (m: { code: string; name: string }) => {

    if (!confirm(`Xóa "${m.name}" khỏi Âm thanh của tôi?`)) return;

    try { await api(`/api/sfx/${m.code}`, { method: "DELETE" }); window.dispatchEvent(new Event("hinton-catalog-reload")); } catch (e: any) { alert(e.message); }

  };

  return <>

    <SfxUpload ctx={ctx} />

    <div className="label">Âm thanh của tôi ({mine.length}) · dùng cho mọi dự án</div>

    {mine.length > 6 && <input className="libsearch" placeholder="Tìm theo tên…" value={q} onChange={(e) => setQ(e.target.value)} />}

    {shown.map((m) => (

      <div key={m.code} className="trk">

        {(() => {
          const soundUrl = `/assets/sfx/${m.code}/${(lib[m.code] || ["sound.mp3"])[0]}`;
          const isPlaying = playingUrl === soundUrl;
          return (
            <button
              className={`pv ${isPlaying ? "playing" : ""}`}
              onClick={() => togglePreview(soundUrl)}
              title={isPlaying ? "Dừng nghe thử" : "Nghe thử"}
            >
              {isPlaying ? "⏹" : "▶"}
            </button>
          );
        })()}

        <button className="tn" draggable onDragStart={(e) => dragData(e, { type: "sfx", code: m.code })} onClick={() => addItem(ctx, { type: "sfx", code: m.code })} >{m.name}</button>

        <button className="pv del" title="Xóa" onClick={() => del(m)}>✕</button>

      </div>

    ))}

    {!mine.length && <div className="hint">Chưa có. Bấm “Nhập âm thanh” ở trên để thêm file tải từ Pixabay…</div>}

    <div className="label">Có sẵn trong app</div>

    {Object.entries(lib).filter(([code]) => !code.startsWith("u_")).map(([code, files]: any) => (

      <div key={code} className="trk">

        {(() => {
          const soundUrl = `/assets/sfx/${code}/${files[0] || "sound.mp3"}`;
          const isPlaying = Boolean(playingUrl && playingUrl.startsWith(`/assets/sfx/${code}/`));
          return (
            <button
              className={`pv ${isPlaying ? "playing" : ""}`}
              onClick={() => togglePreview(soundUrl)}
              title={isPlaying ? "Dừng nghe thử" : "Nghe thử"}
            >
              {isPlaying ? "⏹" : "▶"}
            </button>
          );
        })()}

        <button className="tn" draggable onDragStart={(e) => dragData(e, { type: "sfx", code })} onClick={() => addItem(ctx, { type: "sfx", code })}>{SFXN[code] || code}<small> · {files.length} biến thể</small></button>

      </div>

    ))}

    <div className="hint">Âm thanh là khối riêng ở làn SFX: kéo để dời, Delete để xóa.</div>

  </>;

};



const ImageLib: React.FC<{ ctx: Ctx; add: (d: any) => void }> = ({ ctx, add }) => {
  const [imgs, setImgs] = useState<{ url: string; name: string }[]>([]);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [cuttingImg, setCuttingImg] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const fileCutout = useRef<HTMLInputElement>(null);
  const reload = () => api(`/api/projects/${ctx.pid}/images`).then(setImgs).catch(() => {});
  useEffect(() => { reload(); }, []);

  // Hỗ trợ Ctrl + V dán ảnh trực tiếp từ clipboard (Google Images, web...) vào app!
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          const f = items[i].getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        upload(files as any);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const replacing = ctx.sel?.kind === "images";
  const upload = async (fs: FileList | File[], autoCutout: boolean = false) => {
    setBusy(true);
    for (const f of Array.from(fs)) {
      const fd = new FormData();
      fd.append("file", f);
      await api(`/api/projects/${ctx.pid}/images?auto_cutout=${autoCutout ? "true" : "false"}`, { form: fd });
    }
    reload();
    setBusy(false);
  };

  const search = async (targetPage: number = 1) => {
    if (!q.trim()) return;
    if (targetPage === 1) {
      setBusy(true); setErr(""); setPage(1);
    } else {
      setLoadingMore(true);
    }
    try {
      const r = await api(`/api/stock?q=${encodeURIComponent(q)}&page=${targetPage}&per=24`);
      const hits = r.results || [];
      if (targetPage === 1) {
        setRes(hits);
      } else {
        setRes((prev) => [...prev, ...hits]);
      }
      setHasMore(hits.length >= 8);
      setPage(targetPage);
      if (r.errors?.length) setErr(r.errors.join(" · "));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
      setLoadingMore(false);
    }
  };

  const openExternal = (site: "google" | "pixabay" | "pexels" | "pinterest" | "unsplash") => {
    const query = encodeURIComponent(q.trim() || "cinematic wallpaper");
    const urls: Record<string, string> = {
      google: `https://www.google.com/search?tbm=isch&q=${query}`,
      pixabay: `https://pixabay.com/images/search/${query}/`,
      pexels: `https://www.pexels.com/search/${query}/`,
      pinterest: `https://www.pinterest.com/search/pins/?q=${query}`,
      unsplash: `https://unsplash.com/s/photos/${query}`
    };
    window.open(urls[site], "_blank");
  };

  const useStock = async (r: any) => {
    const d = await api(`/api/projects/${ctx.pid}/images/from-url`, { body: { url: r.full, name: r.id } });
    reload(); add({ type: "image", url: d.url, source: "stock", replace: replacing });
  };

  return <>
    <div className="label">{replacing ? "Bấm ảnh để THAY ảnh đang chọn" : "Ảnh của bạn · bấm để chèn tại đầu đọc"}</div>
    <div className="row" style={{ gap: 6, margin: "6px 0" }}>
      <button className="ghost sm" style={{ flex: 1 }} onClick={() => file.current?.click()}>＋ Tải ảnh lên</button>
      <button
        className="ghost sm"
        style={{ background: "rgba(197, 90, 17, 0.15)", border: "1px solid var(--orange, #c55a11)", color: "var(--orange, #c55a11)", fontWeight: 700 }}
        onClick={() => fileCutout.current?.click()}
      >
        ✂️ Tải & Tự xóa nền
      </button>
    </div>
    <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && upload(e.target.files, false)} />
    <input ref={fileCutout} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && upload(e.target.files, true)} />
    <div className="imgs">
      {imgs.filter((im) => !/\.(mp4|webm|mov|mkv|avi|m4v|view\.jpg)$/i.test(im.url)).map((im) => {
        const isCut = im.url.includes("_cutout");
        return (
          <div key={im.url} style={{ position: "relative", display: "inline-block" }}>
            <img src={im.url} draggable
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
              onDragStart={(e) => dragData(e, { type: "image", url: im.url, source: "user", layout: isCut ? "cutout_sticker" : undefined })}
              onClick={() => add({ type: "image", url: im.url, source: "user", replace: replacing, layout: isCut ? "cutout_sticker" : undefined })} />
            {!isCut && (
              <button
                className="ghost sm"
                title="Xóa nền ảnh này"
                style={{
                  position: "absolute", right: 2, bottom: 2, padding: "1px 5px", fontSize: 10,
                  background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 4, color: "#fff", cursor: "pointer"
                }}
                disabled={cuttingImg === im.url}
                onClick={async (e) => {
                  e.stopPropagation();
                  setCuttingImg(im.url);
                  try {
                    await api(`/api/projects/${ctx.pid}/images/cutout-file`, { body: { url: im.url } });
                    reload();
                  } catch (err: any) {
                    alert("Lỗi xóa nền: " + err.message);
                  } finally {
                    setCuttingImg(null);
                  }
                }}
              >
                {cuttingImg === im.url ? "⏳" : "✂️"}
              </button>
            )}
          </div>
        );
      })}
    </div>

    {/* PHẦN TÌM ẢNH MIỄN PHÍ TRONG APP + NÚT MỞ RỘNG RA NGOÀI */}
    <div className="label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
      <span>ẢNH MIỄN PHÍ (PEXELS · PIXABAY)</span>
      {res.length > 0 && <span style={{ fontSize: 11, color: "var(--dim, #888)", fontWeight: 400 }}>Đã tải {res.length} ảnh</span>}
    </div>
    <div className="row">
      <input className="inp" placeholder="vd: luxury apartment, ai girl, robot..." value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && search(1)} />
      <button className="ghost sm" onClick={() => search(1)}>{busy ? "⏳…" : "Tìm"}</button>
    </div>
    <div className="hint">Gõ từ khóa tiếng Anh cho kết quả chuẩn hơn. Chỉ chèn ảnh <b>khớp đúng bối cảnh</b> lời thoại.</div>

    {/* CỤM NÚT BẤM RA NGOÀI TÌM THÊM KHÔNG GIỚI HẠN */}
    <div style={{ display: "flex", flexDirection: "column", gap: 6, margin: "8px 0 10px 0" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 11, color: "var(--dim, #94A3B8)", fontWeight: 700 }}>
          🌐 Hoặc mở trang web bên ngoài tìm thêm ảnh:
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 5 }}>
        <button
          type="button"
          className="ghost sm"
          onClick={() => openExternal("google")}
          title="Mở Google Images tìm kiếm với từ khóa này"
          style={{ fontSize: 11, padding: "5px 2px", background: "rgba(66, 133, 244, 0.15)", color: "#60A5FA", border: "1px solid rgba(66, 133, 244, 0.4)", borderRadius: 6, cursor: "pointer", fontWeight: 700 }}
        >
          🔍 Google
        </button>
        <button
          type="button"
          className="ghost sm"
          onClick={() => openExternal("pixabay")}
          title="Mở Pixabay tìm kiếm với từ khóa này"
          style={{ fontSize: 11, padding: "5px 2px", background: "rgba(5, 160, 129, 0.15)", color: "#34D399", border: "1px solid rgba(5, 160, 129, 0.4)", borderRadius: 6, cursor: "pointer", fontWeight: 700 }}
        >
          📷 Pixabay
        </button>
        <button
          type="button"
          className="ghost sm"
          onClick={() => openExternal("pexels")}
          title="Mở Pexels tìm kiếm với từ khóa này"
          style={{ fontSize: 11, padding: "5px 2px", background: "rgba(5, 160, 129, 0.15)", color: "#10B981", border: "1px solid rgba(5, 160, 129, 0.4)", borderRadius: 6, cursor: "pointer", fontWeight: 700 }}
        >
          📸 Pexels
        </button>
        <button
          type="button"
          className="ghost sm"
          onClick={() => openExternal("pinterest")}
          title="Mở Pinterest tìm kiếm với từ khóa này"
          style={{ fontSize: 11, padding: "5px 2px", background: "rgba(224, 0, 39, 0.15)", color: "#F87171", border: "1px solid rgba(224, 0, 39, 0.4)", borderRadius: 6, cursor: "pointer", fontWeight: 700 }}
        >
          📌 Pinterest
        </button>
      </div>
      <div style={{ fontSize: 11, color: "#CBD5E1", background: "rgba(0, 229, 255, 0.05)", padding: "5px 8px", borderRadius: 6, border: "1px dashed rgba(0, 229, 255, 0.25)", lineHeight: 1.4 }}>
        💡 <b>Mẹo siêu nhanh:</b> Mở web tìm được ảnh ưng ý ➔ Chuột phải chọn <i>Sao chép hình ảnh (Copy)</i> ➔ Quay lại app bấm <b>Ctrl + V</b> là ảnh tự tải vào ngay!
      </div>
    </div>

    {err && <div className="warn">{err}</div>}

    <div className="imgs">
      {res.map((r) => <img key={r.id} src={r.thumb} draggable onDragStart={(e) => dragData(e, { type: "image", stock_full: r.full, stock_id: r.id, thumb: r.thumb, source: "stock" })} onClick={() => useStock(r)} />)}
    </div>

    {/* NÚT TẢI THÊM ẢNH TIẾP THEO (LOAD MORE) */}
    {res.length > 0 && hasMore && (
      <div style={{ margin: "10px 0 16px 0", textAlign: "center" }}>
        <button
          type="button"
          className="ghost sm"
          onClick={() => search(page + 1)}
          disabled={loadingMore}
          style={{ width: "100%", padding: "7px 12px", background: "rgba(0, 229, 255, 0.1)", border: "1px solid rgba(0, 229, 255, 0.35)", color: "#00E5FF", fontWeight: 700, borderRadius: 6, cursor: "pointer" }}
        >
          {loadingMore ? "⏳ Đang tải thêm 24 ảnh nữa…" : `➕ Tải thêm ảnh tiếp theo (Trang ${page + 1})`}
        </button>
      </div>
    )}
  </>;
};

const MusicUpload: React.FC<{ ctx: Ctx; onDone: (t: any) => void }> = ({ onDone }) => {

  const ref = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState(false);

  const up = async (fs: File[]) => {

    setBusy(true);

    for (const f of fs) {

      const fd = new FormData(); fd.append("file", f);

      try { onDone(await api("/api/music/upload", { form: fd })); } catch (e: any) { alert(`${f.name}: ${e.message}`); }

    }

    window.dispatchEvent(new Event("hinton-catalog-reload"));

    setBusy(false);

  };

  return <>

    <button className="ghost sm full" disabled={busy} onClick={() => ref.current?.click()}>{busy ? "Đang lấy & chuẩn hóa âm thanh…" : "＋ Tải nhạc lên (MP3, WAV, M4A hoặc video MP4/MOV)"}</button>

    <input ref={ref} type="file" multiple accept="audio/*,video/*,.mp4,.mov,.m4a,.mkv,.webm" hidden onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ""; f.length && up(f); }} />

    <div className="hint">Chọn được nhiều bài một lúc. File video: app chỉ lấy phần âm thanh. Chỉ dùng nhạc bạn có quyền dùng (tự sáng tác, đã mua, Pixabay Music, YouTube Audio Library…). App tự chỉnh âm lượng cho đều.</div>

  </>;

};



const SfxUpload: React.FC<{ ctx: Ctx }> = ({ ctx }) => {

  const ref = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState(false);

  const [note, setNote] = useState("");

  const up = async (fs: File[]) => {

    const fd = new FormData(); fs.forEach((f) => fd.append("files", f));

    setBusy(true); setNote("");

    try {

      const r = await api("/api/sfx/import", { form: fd });

      window.dispatchEvent(new Event("hinton-catalog-reload"));

      setNote(`Đã lưu ${r.added.length} âm thanh vào “Âm thanh của tôi”` + (r.failed.length ? ` · ${r.failed.length} file lỗi` : ""));

      if (r.added.length === 1) setTimeout(() => window.dispatchEvent(new CustomEvent("hinton-add", { detail: { type: "sfx", code: r.added[0].code } })), 600);

    } catch (e: any) { alert(e.message); }

    setBusy(false);

  };

  return <>

    <button className="ghost sm full" disabled={busy} onClick={() => ref.current?.click()}>{busy ? "Đang nhập âm thanh…" : "＋ Nhập âm thanh (chọn nhiều file: MP3, WAV, MP4…)"}</button>

    <input ref={ref} type="file" multiple accept="audio/*,video/*,.mp4,.mov,.m4a,.mkv,.webm" hidden onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ""; f.length && up(f); }} />

    {note && <div className="hint ok">{note}</div>}

    <div className="hint">Mỗi file là 1 âm thanh riêng (giữ tên file), lưu luôn trong app — dự án nào cũng chọn được. File video chỉ lấy tiếng.</div>

  </>;

};



const VideoLib: React.FC<{ ctx: Ctx; add: (d: any) => void }> = ({ ctx, add }) => {

  const [vids, setVids] = useState<any[]>([]);

  const [busy, setBusy] = useState("");

  const ref = useRef<HTMLInputElement>(null);

  const reload = () => api(`/api/projects/${ctx.pid}/videos`).then(setVids).catch(() => {});

  useEffect(() => { reload(); }, []);

  const up = async (fs: File[]) => {

    for (const [i, f] of fs.entries()) {

      setBusy(`Đang xử lý ${i + 1}/${fs.length}: ${f.name}`);

      const fd = new FormData(); fd.append("file", f);

      try {

        const r = await api(`/api/projects/${ctx.pid}/videos`, { form: fd });

        if (fs.length === 1) window.dispatchEvent(new CustomEvent("hinton-add", { detail: { type: "image", video: true, layout: "broll_full", url: r.url, src_url: r.src_url, duration: r.duration, source: "user", lane: "broll" } }));

      } catch (e: any) { alert(`${f.name}: ${e.message}`); }

    }

    setBusy(""); reload();

  };

  return <>

    <button className="ghost sm full" disabled={!!busy} onClick={() => ref.current?.click()}>{busy || "＋ Thêm video (MP4, MOV… chọn nhiều)"}</button>

    <input ref={ref} type="file" multiple accept="video/*,.mp4,.mov,.mkv,.webm" hidden onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ""; f.length && up(f); }} />

    <div className="hint">Video chèn (B-roll) toàn màn hình thay thế hình ảnh người nói, giọng nói vẫn chạy mượt mà. Bấm để thêm tại đầu đọc, hoặc kéo vào làn Video chèn trên thanh thời gian.</div>

    <div className="vids">

      {vids.map((v) => (

        <button key={v.url} className="vthumb" draggable 

          onDragStart={(e) => dragData(e, { type: "image", video: true, layout: "broll_full", url: v.url, src_url: v.src_url, source: "user", lane: "broll" })}

          onClick={() => add({ type: "image", video: true, layout: "broll_full", url: v.url, src_url: v.src_url, source: "user", lane: "broll" })}>

          <img src={v.thumb} /><span>🎬 {v.name}</span>

        </button>

      ))}

    </div>

    {!vids.length && !busy && <div className="hint">Chưa có video nào trong dự án này.</div>}

  </>;

};

