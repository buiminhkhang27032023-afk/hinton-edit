import React from "react";







import { AbsoluteFill, Easing, spring, useCurrentFrame, useVideoConfig } from "remotion";







import type { Plan, TextItem } from "./types";















// Cảnh đồ hoạ toàn màn hình kiểu Hinton Reels (học từ reels của Thắng, 29/10/2026): 3 BỘ GIAO DIỆN × 10 kiểu cảnh.







// Nội dung cảnh do bộ não viết từ lời người nói (engine/plan.py: _scene_item) -> item.data; bản cũ chỉ có item.text "a|b|c".















const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));







const eo = Easing.out(Easing.cubic);















export type Theme = {







  key: string; label: string; accent: string; text: string; sub: string;







  bg: string; backdrop?: string; topLine?: boolean;







  chip: React.CSSProperties; panel: React.CSSProperties;







  title: string; big: string; bigStyle: "normal" | "italic"; bigWeight: number; item: string; keyword?: string; keywordStyle?: "normal" | "italic";







  /** Editorial / BĐS / SaaS: người nói thu nhỏ ở góc trên khi chiếu cảnh số / biểu đồ; bảo vệ mặt 100% */







  pip?: boolean; dash?: boolean;







  motionMode?: "snappy" | "smooth" | "clean";







};















export const THEMES: Record<string, Theme> = {



  // PHONG CÁCH HỒ SƠ ĐIỀU TRA / GIẢI MÃ BÍ MẬT (DOSSIER NOIR): Vàng dạ quang #FFE600 & Đỏ mật #FF2233



  dossier: {



    key: "dossier", label: "Hồ sơ điều tra · Vàng dạ quang & Đỏ mật", accent: "#FFE600", text: "#FFFFFF", sub: "#FFAA00",



    bg: "radial-gradient(ellipse 95% 75% at 50% 40%, rgba(15, 20, 28, 0.98) 0%, rgba(8, 11, 16, 0.99) 70%, rgba(2, 3, 5, 1) 100%)",



    backdrop: "brightness(.55) saturate(.7) contrast(1.15)",



    chip: { background: "rgba(255, 230, 0, 0.12)", color: "#FFE600", border: "1.5px solid rgba(255, 230, 0, 0.4)" },



    panel: { background: "rgba(12, 16, 22, 0.96)", border: "2px solid rgba(255, 230, 0, 0.55)", boxShadow: "0 16px 48px rgba(0,0,0,0.85), 0 0 35px rgba(255, 230, 0, 0.18)" },



    title: "Playfair Display", big: "Playfair Display", bigStyle: "normal", bigWeight: 900, item: "Be Vietnam Pro",



    pip: true, dash: true, motionMode: "snappy",



  },











  // PHONG CÁCH BẤT ĐỘNG SẢN CAO CẤP: Ngọc bích đậm `#0B2824` & Vàng kim `#FFD400`, phát quang ngọc `#19FFE8`







  realestate: {



    key: "realestate", label: "Bất động sản – Ngọc bích & Vàng kim", accent: "#00E5FF", text: "#FFFFFF", sub: "#FFD400",



    bg: "radial-gradient(ellipse 90% 70% at 50% 40%, #0E4238 0%, #072620 50%, #03130F 100%)",



    backdrop: "brightness(.68) saturate(.75)",



    chip: { background: "rgba(0, 229, 255, 0.14)", color: "#00E5FF", border: "1.5px solid rgba(0, 229, 255, 0.45)" },



    panel: { background: "rgba(6, 26, 22, 0.95)", border: "2px solid #00E5FF", boxShadow: "0 16px 48px rgba(0,0,0,0.8), 0 0 30px rgba(0, 229, 255, 0.3)" },



    title: "Phudu", big: "Phudu", bigStyle: "normal", bigWeight: 900, item: "Be Vietnam Pro",



    pip: false, dash: true, motionMode: "snappy",



  },







  // PHONG CÁCH CÔNG NGHỆ & INFOGRAPHIC AI (SAAS): Deep space `#071526`, Electric cyan `#00E5FF`







  tech_saas: {







    key: "tech_saas", label: "Công nghệ SaaS · Cyan neon & Deep space", accent: "#00E5FF", text: "#FFFFFF", sub: "#38BDF8",







    bg: "linear-gradient(165deg, rgba(7, 21, 38, 0.98) 0%, rgba(4, 11, 22, 0.98) 100%)",







    backdrop: "brightness(.65) saturate(.8)",







    chip: { background: "rgba(0, 229, 255, 0.14)", color: "#00E5FF", border: "1.5px solid rgba(0, 229, 255, 0.45)" },







    panel: { background: "rgba(10, 25, 48, 0.95)", border: "2px solid #00E5FF", boxShadow: "0 12px 36px rgba(0,0,0,0.75), 0 0 24px rgba(0, 229, 255, 0.3)" },







    title: "JetBrains Mono", big: "JetBrains Mono", bigStyle: "normal", bigWeight: 800, item: "JetBrains Mono",







    pip: true, dash: true, motionMode: "snappy",







  },







  // PHONG CÁCH HINTON VIRAL REELS: Đen mun & Vàng hổ phách `#FFC400`







  hinton_reels: {







    key: "hinton_reels", label: "Hinton Reels · Vàng hổ phách & Đen mun", accent: "#FFC400", text: "#FFFFFF", sub: "#FF9500",







    bg: "linear-gradient(165deg, rgba(12, 14, 18, 0.98) 0%, rgba(5, 7, 10, 0.98) 100%)",







    backdrop: "brightness(.6) saturate(.85)",







    chip: { background: "rgba(255, 196, 0, 0.14)", color: "#FFC400", border: "1.5px solid rgba(255, 196, 0, 0.45)" },







    panel: { background: "rgba(13, 16, 20, 0.95)", border: "2px solid #FFC400", boxShadow: "0 12px 36px rgba(0,0,0,0.75), 0 0 24px rgba(255, 196, 0, 0.3)" },







    title: "Phudu", big: "Phudu", bigStyle: "normal", bigWeight: 900, item: "Phudu",







    pip: true, dash: true, motionMode: "snappy",







  },







  // PHONG CÁCH EDITORIAL: Chữ có chân sang trọng, cam đất & người nói PiP







  editorial: {







    key: "editorial", label: "Editorial · chữ có chân, nền tối", accent: "#E8735A", text: "#F4EFEA", sub: "rgba(244,239,234,.62)",







    bg: "linear-gradient(165deg, rgba(15, 18, 22, 0.98) 0%, rgba(8, 10, 13, 0.98) 100%)", backdrop: "brightness(.72) saturate(.5)",







    chip: { background: "rgba(255,255,255,.05)", color: "#F4EFEA", border: "1px solid rgba(244,239,234,.22)" },







    panel: { background: "rgba(255,255,255,.04)", border: "1px solid rgba(244,239,234,.16)" },







    title: "Playfair Display", big: "Playfair Display", bigStyle: "normal", bigWeight: 700, item: "Playfair Display",







    pip: true, dash: true, motionMode: "smooth",







  },







  // PHONG CÁCH TỐI GIẢN CHUYÊN GIA (MINIMAL)







  minimal: {







    key: "minimal", label: "Tối giản · Xám than & Bạc", accent: "#F4F4F5", text: "#FFFFFF", sub: "#A1A1AA",







    bg: "linear-gradient(165deg, rgba(24, 24, 27, 0.98) 0%, rgba(12, 12, 14, 0.98) 100%)",







    backdrop: "brightness(.6) saturate(.5)",







    chip: { background: "rgba(255, 255, 255, 0.08)", color: "#F4F4F5", border: "1px solid rgba(255, 255, 255, 0.2)" },







    panel: { background: "rgba(30, 30, 34, 0.95)", border: "1.5px solid rgba(255, 255, 255, 0.25)", boxShadow: "0 12px 36px rgba(0,0,0,0.7)" },







    title: "Be Vietnam Pro", big: "Be Vietnam Pro", bigStyle: "normal", bigWeight: 800, item: "Be Vietnam Pro",







    pip: true, dash: false, motionMode: "clean",







  },







  // Kính mờ xanh lá







  glass: {







    key: "glass", label: "Kính mờ · xanh lá", accent: "#3EE07F", text: "#FFFFFF", sub: "rgba(255,255,255,.78)",







    bg: "rgba(28,30,28,.38)", backdrop: "blur(26px) brightness(.62) saturate(.9)",







    chip: { background: "rgba(255,255,255,.14)", color: "#fff", border: "1px solid rgba(255,255,255,.28)" },







    panel: { background: "rgba(255,255,255,.10)", border: "1px solid rgba(255,255,255,.22)" },







    title: "Be Vietnam Pro", big: "Be Vietnam Pro", bigStyle: "normal", bigWeight: 800, item: "Be Vietnam Pro",







    pip: true, motionMode: "smooth",







  },







  // Pastel hồng tím







  pastel: {







    key: "pastel", label: "Pastel · hồng", accent: "#E8358A", text: "#151515", sub: "#555",







    bg: "linear-gradient(160deg,#FDE8F3 0%,#F3EEFF 55%,#FCE4F1 100%)",







    chip: { background: "#fff", color: "#151515", boxShadow: "0 8px 22px rgba(0,0,0,.10)" },







    panel: { background: "rgba(255,255,255,.65)", boxShadow: "0 18px 40px rgba(0,0,0,.08)" },







    title: "Be Vietnam Pro", big: "Playfair Display", bigStyle: "italic", bigWeight: 900, item: "Be Vietnam Pro",







    keyword: "Playfair Display", keywordStyle: "italic",







    pip: false, motionMode: "smooth",







  },







  // Đỏ đen terminal







  dark: {







    key: "dark", label: "Đỏ đen · terminal", accent: "#FF3B30", text: "#F2F2F2", sub: "#FF6B5E",







    bg: "linear-gradient(180deg,#2A0F0F 0%,#140909 55%,#0A0A0A 100%)", topLine: true,







    chip: { background: "rgba(255,255,255,.06)", color: "#EEE", border: "1px solid rgba(255,255,255,.14)" },







    panel: { background: "#0E0E0E", border: "1px solid rgba(255,255,255,.12)" },







    title: "Be Vietnam Pro", big: "Be Vietnam Pro", bigStyle: "normal", bigWeight: 800, item: "JetBrains Mono",







    pip: true, motionMode: "snappy",







  },







};















/** Giao diện cảnh của bản dựng: nhận diện chính xác theo phong cách hoặc màu phụ đề, không bao giờ rơi vào pastel */







export function themeOf(plan: Plan): Theme {







  const customKey = (plan as any).scene_theme;







  if (customKey && THEMES[customKey]) { const th = THEMES[customKey]; return (plan as any).bg ? { ...th, bg: (plan as any).bg } : th; }















  const preset = (plan.preset || "").toLowerCase();







  if (preset.includes("dossier") || preset.includes("ho_so") || preset.includes("dieu_tra")) return THEMES.dossier;



  if (preset.includes("bat_dong_san") || preset.includes("realestate")) return THEMES.realestate;







  if (preset.includes("cong_nghe") || preset.includes("saas") || preset.includes("tech") || preset.includes("explainer")) return THEMES.tech_saas;







  if (preset.includes("editorial")) return THEMES.editorial;







  if (preset.includes("toi_gian") || preset.includes("minimal")) return THEMES.minimal;







  if (preset.includes("glass")) return THEMES.glass;







  if (preset.includes("dark") || preset.includes("terminal")) return THEMES.dark;















  const acc = (plan.subtitles?.accent || "").toUpperCase();







  if (acc === "#FFE600") return THEMES.dossier;



  if (acc === "#19FFE8" || acc === "#FFD400") return THEMES.realestate;







  if (acc === "#00E5FF") return THEMES.tech_saas;







  if (acc === "#FFC400") return THEMES.hinton_reels;







  if (acc === "#E8735A") return THEMES.editorial;







  if (acc === "#FF3B30") return THEMES.dark;







  if (acc === "#3EE07F") return THEMES.glass;















  const base = THEMES.hinton_reels;
  if ((plan as any).bg) return { ...base, bg: (plan as any).bg };
  return base;
}















type Data = {







  title?: string; items?: string[]; result?: string; before_label?: string; old?: string; after_label?: string; new?: string;







  number?: string; caption?: string; lines?: string[]; verdict?: string; good?: boolean;







  /** biểu đồ đi xuống (chi phí giảm) */ down?: boolean; /** dòng phụ nhỏ (CTA, vòng %) */ sub?: string;







};















/** Cảnh có người nói thu nhỏ ở góc trên (VideoLayer vẽ nền tối + khung nhỏ), cảnh nhường sân khấu, không che mặt người nói */







export const PIP_KINDS = new Set([







  "ring", "chart", "number", "compare", "strike", "list", "check", "flow",







  "crm", "modules", "pipeline", "funnel", "hud_agent", "realtor_flow",







  "zalo_proof", "poster_workshop", "cta", "terminal", "progress", "highlighter", "redacted", "dossier", "tape", "sticky", "breaking", "magnifier"







]);















/** Cảnh cũ chỉ có text "tiêu đề|mục|mục" -> data. */









export type SceneLayout = "fullscreen" | "split_half" | "split_side" | "overlay" | "pip";



export function getSceneLayout(it: TextItem, idx: number = 0): SceneLayout {
  const d = (it as any).data || dataOf(it) || {};
  const custom = (it as any).layout || d.layout;
  if (custom && ["fullscreen", "split_half", "split_side", "pip"].includes(custom)) {
    return custom;
  }
  // Tuyệt đối không để overlay che mặt người nói: tự động chuyển overlay thành split_half
  if (custom === "overlay") {
    return "split_half";
  }
  const k = (it.effect || "").replace("scene_", "");

  // Câu nhấn / trích dẫn ngắn: giữ người nói toàn màn hình, chữ quét nổi bật (không co về góc nhỏ)
  if (k === "highlight" || k === "quote" || k === "focus") {
    return "fullscreen";
  }

  // Nếu người dùng chỉ định fullscreen
  if (d.fullscreen === true) {
    return "fullscreen";
  }

  // Các cảnh dạng luồng hoặc chứng thực bên cạnh
  if (k === "modules" || k === "realtor_flow" || k === "zalo_proof") {
    return (idx % 2 === 0) ? "split_side" : "split_half";
  }

  // Mặc định an toàn và đẹp nhất cho video 9:16: chia nửa trên/dưới (split_half)
  // Người nói nửa trên 50%, đồ hoạ thẻ nửa dưới 50% — không bao giờ bị trống trải màn hình
  return "split_half";
}



export type ActiveSceneInfo = {

  active: boolean;

  amount: number;

  layout: SceneLayout;

  item?: TextItem;

};



export function activeSceneInfo(plan: Plan, spans: (s: number, e: number) => [number, number] | null, t: number): ActiveSceneInfo {

  let fMax = 0;

  let activeItem: TextItem | undefined = undefined;

  let activeIdx = 0;



  const scenes = (plan.emphasis_text || []).filter((it) => it.effect?.startsWith("scene_") && !it.hidden);

  for (let i = 0; i < scenes.length; i++) {

    const it = scenes[i];

    const m = spans(it.start, it.end);

    if (m) {

      const f = Math.max(0, Math.min(clamp((t - m[0]) / 0.3), clamp((m[1] - t) / 0.25)));

      if (f > fMax) {

        fMax = f;

        activeItem = it;

        activeIdx = i;

      }

    }

  }



  if (fMax <= 0 || !activeItem) {

    return { active: false, amount: 0, layout: "fullscreen" };

  }



  const layout = getSceneLayout(activeItem, activeIdx);

  return { active: true, amount: fMax, layout, item: activeItem };

}



export function dataOf(item: TextItem): Data {







  const d = (item as any).data as Data | undefined;







  if (d) return d;







  const raw = (item.text || "").trim();







  const p = raw.includes("|")







    ? raw.split("|").map((x) => x.trim()).filter(Boolean)







    : raw.split("\n").map((x) => x.trim()).filter(Boolean);















  let title = p[0] || "";







  let rows = p.slice(1).filter(Boolean);















  // Nếu người dùng chỉ gõ 1 dòng hoặc cụm từ ngắn (không có dấu | hay xuống dòng):







  if (rows.length === 0 && title) {







    const isNum = /^[\d.,%+\-xXkKmMbB\s]+$/.test(title) || /^\d+[%]/.test(title);







    if (isNum) {







      return { title: "CHỈ SỐ TỐI ƯU", number: title, caption: "Hiệu suất vận hành vượt trội", items: [title], lines: [title] };







    }







    rows = [title];







    title = "ĐIỂM NHẤN QUAN TRỌNG";







  }















  switch (item.effect) {







    case "scene_compare": {







      if (rows.length < 3) {







        return { before_label: "TRƯỚC ĐÂY", old: title, after_label: "HIỆN NAY (AI)", new: rows[0] || "Tự động hóa hoàn toàn" };







      }







      return { before_label: p[0], old: rows[0], after_label: rows[1], new: rows[2] };







    }







    case "scene_number": return { title: title || "KẾT QUẢ", number: rows[0] || title, caption: rows.slice(1).join(" ") || "Đạt hiệu quả tối ưu" };







    case "scene_list": {







      const last = rows.length >= 3 && rows[rows.length - 1].split(" ").length >= 3;







      return { title, items: last ? rows.slice(0, -1) : rows, result: last ? rows[rows.length - 1] : "" };







    }







    case "scene_ring": return { title, number: rows[0] || title, caption: rows[1] || "Mức độ hoàn thành" };







    case "scene_cta": return { caption: rows[0] || title, sub: rows[1] || "Inbox để được tư vấn chi tiết" };



        case "scene_tape": {



      return {



        title: title || "CẢNH BÁO // HỒ SƠ TUYỆT MẬT",



        items: rows,



        caption: rows[0] || "BẰNG CHỨNG XÁC THỰC",



        lines: rows



      };



    }



    case "scene_sticky": {



      return {



        title: title || "GHI CHÚ QUAN TRỌNG",



        items: rows,



        caption: rows[0] || title,



        lines: rows



      };



    }



    case "scene_breaking": {



      return {



        title: title || "TIN NÓNG ĐỘC QUYỀN",



        items: rows,



        caption: rows[0] || title,



        lines: rows



      };



    }



    case "scene_magnifier": {



      return {



        title: title || "TIÊU ĐIỂM ĐIỀU TRA",



        items: rows,



        caption: rows[0] || title,



        lines: rows



      };



    }



    case "scene_dossier": {



      const last = rows.length >= 2 ? rows[rows.length - 1] : "";



      return {



        title: title || "HỒ SƠ ĐIỀU TRA",



        items: rows.length >= 2 ? rows.slice(0, -1) : rows,



        result: last || "TUYỆT MẬT",



        caption: rows.join(" "),



        lines: rows



      };



    }



    case "scene_highlighter": {



      return {



        title: title || "TRÍCH XUẤT TÀI LIỆU",



        items: rows,



        caption: rows[rows.length - 1] || title,



        lines: rows



      };



    }



    case "scene_redacted": {



      return {



        title: title || "TÀI LIỆU GIẢI MÃ",



        items: rows,



        caption: rows.join(" "),



        lines: rows



      };



    }











    default: return { title, items: rows, caption: rows.join(" "), lines: rows };







  }







}















export const SceneFx: React.FC<{ item: TextItem; W: number; H: number; dur: number; plan: Plan }> = ({ item, W, H, dur, plan }) => {







  const frame = useCurrentFrame();







  const { fps } = useVideoConfig();







  const t = frame / fps;







  const th = themeOf(plan);







  // Điểm nhấn (accent) và bảng màu riêng từng thành phần do người dùng tùy chỉnh



  const ac = (item as any).data?.accent || (item as any).accent || (item.color && item.color !== "#1F3864" ? item.color : "") || th.accent;







  const sceneTitleColor = (item as any).data?.title_color || (item as any).title_color || (item.effect === "scene_cta" ? (item.color && item.color !== "#1F3864" ? item.color : "#FFD400") : (item.color && item.color !== "#1F3864" ? item.color : th.text || "#FFFFFF"));







  const sceneSubColor = (item as any).data?.sub_color || (item as any).sub_color || (item as any).data?.caption_color || (th.sub || "rgba(255, 255, 255, 0.88)");







  const sceneCardBg = (item as any).data?.card_bg || (item as any).card_bg;







  const u = Math.min(W, H);







  const d = dataOf(item);







  const items = d.items || [];







  const n = Math.max(1, items.length, (d.lines || []).length);







  // NHỊP ĐỘ HOẠT ẢNH GẮT & DỨT KHOÁT CHUẨN MOTION GRAPHICS REELS / TIKTOK:







  // Vào nhanh (0.06s), nhịp so le dồn dập (0.08s - 0.16s), độ nảy dứt khoát không lề mề







  const step = Math.min(0.16, Math.max(0.08, 0.48 / Math.max(1, n)));







  const at = (i: number) => 0.06 + i * step;







  const show = (i: number) => spring({ frame: frame - Math.round(at(i) * fps), fps, config: { damping: 16, stiffness: 330, mass: 0.45 } });







  const fade = clamp((dur - t) / 0.15) * clamp(t / 0.10);







  const kind = item.effect.replace("scene_", "");







  const sz = item.size || 1;







  const offX = ((item.x ?? 0.5) - 0.5) * W;







  const offY = ((item.y ?? 0.5) - 0.5) * H;







  const gapFactor = item.gap ?? (item as any).data?.gap ?? 1;







  const titleGapFactor = item.title_gap ?? (item as any).data?.title_gap ?? 1;







  const align = item.align ?? (item as any).data?.align ?? (kind === "grid" ? "left" : "center");















  const itemFont = item.font;







  const sceneFont = itemFont || plan.subtitles?.font || "Be Vietnam Pro";







  const titleFont = itemFont || (plan.subtitles?.font ? `${plan.subtitles.font}, Phudu, sans-serif` : "Phudu, Be Vietnam Pro");







  const fontStyle = item.italic ? "italic" : "normal";







  const fontWeight = item.weight ?? 800;







  const titleWeight = item.weight ?? 900;















  const titleEl = d.title ? <div style={{ fontFamily: titleFont, fontWeight: titleWeight, fontStyle, fontSize: u * 0.044, color: sceneTitleColor, marginBottom: u * 0.03,







    textAlign: "center", textTransform: "uppercase", letterSpacing: 0.6 }}>{kind === "terminal" || th.key === "dark" ? `// ${d.title}` : d.title}</div> : null;







  const big = (txt: string, k: number, size = 0.095, color = ac) => <div style={{ fontFamily: titleFont, fontStyle, fontWeight: titleWeight,







    fontSize: u * size, lineHeight: 1.1, color, transform: `scale(${0.6 + 0.4 * k})`, opacity: clamp(k * 1.5), marginTop: u * 0.025, textShadow: `0 4px 20px ${color}55` }}>{txt}</div>;







  const chip = (txt: string, k: number, i: number, extra: React.CSSProperties = {}, inner?: React.ReactNode) =>







    <div key={i} style={{ display: "inline-flex", alignItems: "center", gap: u * 0.015, margin: `${u * 0.012 * gapFactor}px auto`, padding: `${u * 0.016}px ${u * 0.036}px`,







      borderRadius: u * 0.018, fontFamily: sceneFont, fontWeight: fontWeight, fontStyle, fontSize: u * 0.044, position: "relative",







      transform: `translateY(${(1 - k) * u * 0.04}px) scale(${0.88 + 0.12 * k})`, opacity: clamp(k),







      background: sceneCardBg || "rgba(17, 29, 53, 0.96)", color: sceneSubColor, border: `1.5px solid ${ac}66`, boxShadow: "0 8px 24px rgba(0,0,0,0.45)",







      overflow: "hidden", ...extra }}>







      <span style={{ color: ac }}>•</span>{txt}{inner}</div>;







  const strikeLine = (p: number, txt: string = "", forceDiagonal?: boolean) => {







    if (p <= 0) return null;







    // QUY TẮC BẤT DI BẤT DỊCH: Chữ 2 dòng (hoặc hộp có thẻ nhãn 2 tầng) thì gạch chéo, 1 dòng thì gạch ngang







    const is2Lines = forceDiagonal !== undefined ? forceDiagonal : (txt.includes("\n") || txt.length > 20);







    const strokeW = Math.max(5, u * 0.009);







    // Gạch chéo góc qua góc: từ góc dưới-trái (3%, 92%) lên góc trên-phải (97%, 8%)







    return (







      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "hidden" }}>







        <line







          x1="3%"







          y1={is2Lines ? "92%" : "50%"}







          x2={`${3 + p * 94}%`}







          y2={is2Lines ? `${92 - p * 84}%` : "50%"}







          stroke="#FF2B2B"







          strokeWidth={strokeW}







          strokeLinecap="round"







          style={{ filter: "drop-shadow(0 0 14px rgba(255, 43, 43, 1)) drop-shadow(0 0 4px #FFFFFF)" }}







        />







      </svg>







    );







  };















  const scenes = (plan.emphasis_text || []).filter((x) => x.effect?.startsWith("scene_") && !x.hidden);
  const scIdx = Math.max(0, scenes.findIndex((x) => x.id === item.id));
  const layout = getSceneLayout(item, scIdx);

  const pip = layout === "pip";

  const isFullscreen = layout === "fullscreen";

  const isSplitHalf = layout === "split_half";

  const isSplitSide = layout === "split_side";

  const isOverlay = layout === "overlay";



  let body: React.ReactNode = null;







  if (kind === "list" || kind === "strike") {







    const allIn = at(items.length - 1) + 0.35;







    const syncDiagonal = items.some((it) => it.includes("\n") || it.length > 20);







    body = <div style={{ display: "flex", flexDirection: "column", alignItems: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center", gap: u * 0.02 * gapFactor }}>







      {items.map((r, i) => chip(r, show(i), i, kind === "strike" ? { opacity: clamp(show(i)) * (1 - 0.35 * clamp((t - allIn - i * 0.15) / 0.3)) } : {},







        kind === "strike" ? strikeLine(eo(clamp((t - allIn - i * 0.15) / 0.3)), r, syncDiagonal) : null))}







      {d.result && big(d.result, show(items.length + (kind === "strike" ? 1 : 0)))}







    </div>;







  } else if (kind === "check" || kind === "progress") {







    const isTram = !isFullscreen;







    const isSingle = items.length === 1;







    body = <div style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: u * (isTram ? 0.011 : (isSingle ? 0.03 : 0.02)) * gapFactor, width: "100%", maxWidth: u * (isSingle ? 0.84 : 0.88), margin: "0 auto" }}>{items.map((r, i) => {







      const k = show(i), bar = eo(clamp((t - at(i) - 0.15) / 0.5));







      const isPercent = /^[\d.,%+\-xXkKmMbB\s]+$/.test(r) || /^\d+[%]/.test(r);







      return <div key={i} style={{







        opacity: clamp(k), transform: `translateX(${(1 - k) * -u * 0.05}px) scale(${0.96 + 0.04 * k})`,







        background: sceneCardBg || "linear-gradient(135deg, rgba(19, 34, 64, 0.98), rgba(12, 22, 44, 0.98))",



        backdropFilter: "blur(16px)",



        WebkitBackdropFilter: "blur(16px)",







        border: `2px solid ${ac}`, borderRadius: u * (isTram ? 0.015 : (isSingle ? 0.03 : 0.02)),







        padding: `${u * (isTram ? 0.01 : (isSingle ? 0.032 : 0.018))}px ${u * (isTram ? 0.018 : (isSingle ? 0.036 : 0.026))}px`,







        boxShadow: `0 12px 36px rgba(0,0,0,0.65), 0 0 24px ${ac}33`,







        textAlign: isSingle ? "center" : "left"







      }}>







        {isSingle && (







          <div style={{ display: "inline-block", padding: "4px 14px", borderRadius: 999, background: `${ac}25`, border: `1px solid ${ac}66`, color: ac, fontFamily: "JetBrains Mono", fontSize: u * 0.022, fontWeight: 800, marginBottom: u * 0.016, letterSpacing: 0.6 }}>







            ✓ ĐÃ XÁC NHẬN HOÀN TẤT







          </div>







        )}







        <div style={{ display: "flex", alignItems: "center", justifyContent: isSingle ? "center" : "flex-start", gap: u * (isTram ? 0.016 : 0.024) }}>







          <span style={{ width: u * (isTram ? 0.036 : (isSingle ? 0.06 : 0.048)), height: u * (isTram ? 0.036 : (isSingle ? 0.06 : 0.048)), borderRadius: "50%", background: ac, color: "#050B16",







            display: "grid", placeItems: "center", fontSize: u * (isTram ? 0.024 : (isSingle ? 0.038 : 0.03)), fontWeight: 900, flexShrink: 0, boxShadow: `0 0 16px ${ac}AA` }}>✓</span>







          <span style={{ fontFamily: sceneFont, fontStyle,







            fontWeight: isSingle ? 900 : fontWeight, fontSize: u * (isTram ? 0.032 : (isSingle ? (isPercent ? 0.085 : 0.052) : 0.042)), lineHeight: 1.2, color: item.color || "#FFFFFF", textShadow: `0 2px 14px ${ac}66` }}>{r}</span>







        </div>







        {(kind === "progress" || isSingle) && <div style={{ display: "flex", alignItems: "center", gap: u * 0.015, marginTop: u * (isSingle ? 0.02 : 0.008) }}>







          <div style={{ flex: 1, height: Math.max(6, u * (isSingle ? 0.01 : 0.006)), background: "rgba(255,255,255,.15)", borderRadius: 6, overflow: "hidden" }}>







            <div style={{ width: `${bar * 100}%`, height: "100%", background: `linear-gradient(90deg, ${ac}, #3EE07F)`, borderRadius: 6, boxShadow: `0 0 10px ${ac}` }} /></div>







          <span style={{ fontFamily: "JetBrains Mono", fontWeight: 800, fontSize: u * (isSingle ? 0.026 : 0.02), color: "#3EE07F", minWidth: u * 0.065 }}>{Math.round(bar * 100)}%</span>







        </div>}







      </div>;







    })}</div>;







  } else if (kind === "compare") {







    // NHỊP ĐỘ SIÊU GẮT, SIÊU NẢY CHUẨN SHORT-FORM VIDEO MOTION GRAPHICS:







    // 0.06s: Hộp 1 bắn ra nảy -> 0.26s: Nét gạch chém xéo dứt khoát (trong 0.14s) -> 0.42s: Mũi tên nhún -> 0.56s: Hộp 2 bừng sáng phát quang







    const k1 = spring({ frame: frame - Math.round(0.06 * fps), fps, config: { damping: 16, stiffness: 340, mass: 0.45 } });







    const strike = eo(clamp((t - 0.26) / 0.14));







    const kArrow = spring({ frame: frame - Math.round(0.42 * fps), fps, config: { damping: 14, stiffness: 360, mass: 0.4 } });







    const k2 = spring({ frame: frame - Math.round(0.56 * fps), fps, config: { damping: 15, stiffness: 320, mass: 0.45 } });







    const isTram = !isFullscreen;







    const neonBreath = Math.sin(t * 4.5);















    body = <div style={{







      display: "flex", flexDirection: "column", gap: u * (isTram ? 0.016 : 0.03) * gapFactor,







      width: "100%", maxWidth: u * 0.88, margin: "0 auto", textAlign: "left"







    }}>







      <div style={{







        position: "relative",







        background: "linear-gradient(135deg, #2D1218, #1F0D12)", border: "2px solid #EF4444",







        borderRadius: u * (isTram ? 0.018 : 0.026), padding: `${u * (isTram ? 0.012 : 0.028)}px ${u * (isTram ? 0.02 : 0.034)}px`,







        transform: `translateY(${(1 - clamp(k1)) * 24}px) scale(${0.88 + 0.12 * clamp(k1)})`, opacity: clamp(k1),







        boxShadow: strike > 0.5 ? "0 10px 28px rgba(255, 43, 43, 0.35)" : "0 10px 26px rgba(0,0,0,0.55)", overflow: "hidden"







      }}>







        <div style={{ display: "inline-block", padding: "3px 10px", borderRadius: 6, background: "rgba(239, 68, 68, 0.28)",







          color: "#FCA5A5", fontSize: u * (isTram ? 0.02 : 0.025), fontWeight: 800, letterSpacing: 0.5, marginBottom: u * 0.008 }}>







          ✕ {d.before_label || "TRƯỚC ĐÂY"}







        </div>







        <div style={{ display: "block", fontFamily: sceneFont, fontStyle, fontWeight: Math.min(Number(fontWeight), 700),







          fontSize: u * (isTram ? 0.031 : 0.044), lineHeight: 1.28, color: sceneSubColor }}>







          {d.old}







        </div>







        {strikeLine(strike, d.old || "", true)}







      </div>















      <div style={{ textAlign: "center", color: ac, fontSize: u * (isTram ? 0.026 : 0.042), fontWeight: 900,







        opacity: clamp(kArrow), transform: `translateY(${Math.sin(t * 6) * 4}px) scale(${clamp(kArrow)})`, margin: "-4px 0" }}>







        ⬇







      </div>















      <div style={{







        background: "linear-gradient(135deg, #0A2E26, #071F29)", border: `2.5px solid ${ac}`,







        borderRadius: u * (isTram ? 0.018 : 0.026), padding: `${u * (isTram ? 0.014 : 0.03)}px ${u * (isTram ? 0.02 : 0.034)}px`,







        transform: `translateY(${(1 - clamp(k2)) * 24}px) scale(${(0.88 + 0.12 * clamp(k2)) * (1 + 0.012 * Math.sin(t * 4))})`,







        opacity: clamp(k2),







        boxShadow: `0 12px 32px ${ac}40, 0 0 ${16 + neonBreath * 10}px ${ac}66`,







      }}>







        <div style={{ display: "inline-block", padding: "3px 10px", borderRadius: 6, background: `${ac}33`,







          color: ac, fontSize: u * (isTram ? 0.02 : 0.025), fontWeight: 800, letterSpacing: 0.5, marginBottom: u * 0.008 }}>







          ✓ {d.after_label || "GIẢI PHÁP MỚI"}







        </div>







        <div style={{ fontFamily: sceneFont, fontStyle, fontWeight: titleWeight, fontSize: u * (isTram ? 0.033 : 0.046), lineHeight: 1.28, color: sceneTitleColor, textShadow: `0 2px 10px ${sceneTitleColor ? `${sceneTitleColor}66` : "rgba(0,0,0,0.65)"}` }}>







          {d.new}







        </div>







      </div>







    </div>;







  } else if (kind === "number" || kind === "ring") {







    // Vòng tròn đo lường công nghệ + Con số động lớn + Thẻ chỉ số chi tiết phía dưới (đẹp, đầy đặn, không trống trải)







    const m = (d.number || "").match(/(\d+(?:[.,]\d+)?)/);







    const val = m ? parseFloat(m[1].replace(",", ".")) : 80;







    const p = eo(clamp((t - 0.2) / 1.1));







    const isPct = /%|phần trăm/i.test(d.number || "") || val <= 100;







    const pct = isPct ? Math.min(100, Math.max(10, val)) : 100;







    const R = u * 0.18, sw = Math.max(8, u * 0.015), C = 2 * Math.PI * R;







    const prefix = (d.number || "").match(/^[^\d]+/)?.[0] || "";







    const suffix = (d.number || "").match(/[^\d.,]+$/)?.[0] || (isPct ? "%" : "");







    const curVal = isFinite(val) ? Math.round(val * p) : d.number;







    const shown = `${prefix}${curVal}${suffix}`;







    const cap = d.caption || "TỐI ƯU HÓA HIỆU SUẤT";















    const highlights = [







      { icon: "⚡", label: "Tiết kiệm thời gian & nguồn lực", val: `-${curVal}%` },







      { icon: "📈", label: "Gia tăng tốc độ & hiệu suất", val: "x3.5" },







      { icon: "🛡️", label: "Độ chính xác & Bảo mật dữ liệu", val: "100%" },







    ];















    body = (







      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>







        {/* Vòng tròn công nghệ với Gradient và Glow */}







        <div style={{ position: "relative", width: (R + sw * 2) * 2, height: (R + sw * 2) * 2, margin: `${u * 0.015}px 0` }}>







          <svg width={(R + sw * 2) * 2} height={(R + sw * 2) * 2} style={{ transform: "rotate(-90deg)" }}>







            <defs>







              <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">







                <stop offset="0%" stopColor={ac} />







                <stop offset="100%" stopColor="#3EE07F" />







              </linearGradient>







              <filter id="glowRing" x="-20%" y="-20%" width="140%" height="140%">







                <feGaussianBlur stdDeviation="6" result="blur" />







                <feComposite in="SourceGraphic" in2="blur" operator="over" />







              </filter>







            </defs>







            <circle cx={R + sw * 2} cy={R + sw * 2} r={R + sw * 1.15} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={2} strokeDasharray="5 7" />







            <circle cx={R + sw * 2} cy={R + sw * 2} r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={sw} />







            <circle







              cx={R + sw * 2} cy={R + sw * 2} r={R}







              fill="none" stroke="url(#ringGrad)" strokeWidth={sw} strokeLinecap="round"







              strokeDasharray={C} strokeDashoffset={C * (1 - (p * pct) / 100)}







              filter="url(#glowRing)"







            />







          </svg>







          <div style={{







            position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",







          }}>







            <div style={{







              fontFamily: titleFont, fontStyle, fontWeight: titleWeight,







              fontSize: u * 0.095, lineHeight: 1, color: sceneTitleColor,







              textShadow: `0 0 ${u * 0.025}px ${ac}99`,







              transform: `scale(${0.8 + 0.2 * show(0)})`,







            }}>







              {shown}







            </div>







            <div style={{







              fontFamily: sceneFont, fontWeight: 800, fontSize: u * 0.022,







              color: sceneSubColor, textTransform: "uppercase", letterSpacing: 1.1, marginTop: u * 0.014 * titleGapFactor,







            }}>







              {cap}







            </div>







          </div>







        </div>















        {/* 3 Thẻ chỉ số nổi bật phía dưới lấp đầy màn hình */}







        <div style={{







          display: "flex", flexDirection: "column", gap: u * 0.018 * gapFactor, width: "100%", maxWidth: u * 0.88, marginTop: u * 0.026 * titleGapFactor,







        }}>







          {highlights.map((h, i) => (







            <div







              key={i}







              style={{







                display: "flex", alignItems: "center", justifyContent: "space-between",







                padding: `${u * 0.018}px ${u * 0.03}px`,







                background: "rgba(15, 23, 42, 0.75)",







                border: "1px solid rgba(255, 255, 255, 0.14)",







                borderRadius: u * 0.02,







                boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4)",







                opacity: clamp(show(i + 1)),







                transform: `translateY(${(1 - clamp(show(i + 1))) * 18}px)`,







              }}







            >







              <div style={{ display: "flex", alignItems: "center", gap: u * 0.018 }}>







                <span style={{ fontSize: u * 0.032 }}>{h.icon}</span>







                <span style={{ fontFamily: sceneFont, fontWeight: 700, fontSize: u * 0.026, color: "#E2E8F0" }}>{h.label}</span>







              </div>







              <span style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 900, fontSize: u * 0.03, color: ac }}>{h.val}</span>







            </div>







          ))}







        </div>







      </div>







    );







  } else if (kind === "chart") {







    const p = eo(clamp((t - 0.3) / 1.2));







    const pts = [[0, 0.82], [0.18, 0.7], [0.34, 0.74], [0.52, 0.52], [0.7, 0.45], [0.86, 0.22], [1, 0.08]].map(([x, y]) => [x, d.down ? 0.9 - y : y]);  // down: chi phí giảm







    const w = u * 0.7, h = u * 0.38;







    const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(" ");







    const len = w * 1.5;







    let tip = pts[0];







    for (let i = 1; i < pts.length; i++) if (pts[i][0] <= p) tip = pts[i]; else { const a = pts[i - 1], b = pts[i], q = (p - a[0]) / (b[0] - a[0]); tip = [p, a[1] + (b[1] - a[1]) * clamp(q)]; break; }







    body = <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>







      <svg width={w} height={h} style={{ overflow: "visible" }}>







        <path d={path} fill="none" stroke={ac} strokeWidth={Math.max(3, u * 0.008)} strokeLinecap="round" strokeLinejoin="round"







          strokeDasharray={len} strokeDashoffset={len * (1 - p)} />







        <circle cx={tip[0] * w} cy={tip[1] * h} r={u * 0.014} fill={ac} />







      </svg>







      {d.number && big(d.number, show(2), 0.1)}







      {d.caption && <div style={{ fontFamily: sceneFont, fontStyle, fontWeight: fontWeight, fontSize: u * 0.045, color: item.color || "#FFFFFF", marginTop: u * 0.03, opacity: clamp(show(3)) }}>{d.caption}</div>}







    </div>;







  } else if (kind === "chat") {







    const lines = d.lines || [];







    const kv = show(lines.length);







    body = <div style={{ display: "flex", flexDirection: "column", gap: u * 0.02, width: u * 0.74 }}>







      {lines.map((l, i) => {







        const k = show(i), me = i % 2 === 0;







        return <div key={i} style={{ alignSelf: me ? "flex-end" : "flex-start", maxWidth: "82%", padding: `${u * 0.016}px ${u * 0.028}px`,







          borderRadius: u * 0.025, fontFamily: sceneFont, fontStyle, fontWeight: 700, fontSize: u * 0.036,







          background: me ? "rgba(0, 229, 255, 0.2)" : "rgba(30, 41, 59, 0.9)", border: `1px solid ${me ? ac : "rgba(255,255,255,0.2)"}`, color: item.color || "#FFFFFF",







          opacity: clamp(k), transform: `translateY(${(1 - k) * u * 0.03}px)` }}>{l}</div>;







      })}







      {d.verdict && <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: u * 0.02, marginTop: u * 0.04,







        transform: `scale(${0.7 + 0.3 * kv})`, opacity: clamp(kv) }}>







        <span style={{ width: u * 0.06, height: u * 0.06, borderRadius: "50%", background: d.good ? "#2BC46B" : ac, color: "#fff", display: "grid",







          placeItems: "center", fontWeight: 900, fontSize: u * 0.04 }}>{d.good ? "✓" : "✕"}</span>







        <span style={{ fontFamily: sceneFont, fontStyle, fontWeight: fontWeight, fontSize: u * 0.052, color: d.good ? "#34D399" : ac }}>{d.verdict}</span>







      </div>}







    </div>;







  } else if (kind === "terminal") {







    const termLines = (d.lines && d.lines.length ? d.lines : items);







    const isTram = !isFullscreen;







    body = <div style={{ width: u * (isTram ? 0.88 : 0.84), textAlign: "left", borderRadius: u * 0.02, overflow: "hidden", border: `1.5px solid ${ac}77`, background: "#060B16", boxShadow: "0 12px 32px rgba(0,0,0,0.6)" }}>







      <div style={{ display: "flex", alignItems: "center", gap: u * 0.012, padding: `${u * (isTram ? 0.01 : 0.014)}px ${u * 0.02}px`, background: "#111D35", borderBottom: `1px solid ${ac}44` }}>







        {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{ width: u * 0.015, height: u * 0.015, borderRadius: "50%", background: c }} />)}







        <span style={{ fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: u * (isTram ? 0.018 : 0.02), color: "#93C5FD", marginLeft: u * 0.014 }}>ai-vibe-coding — chạy tự động</span>







      </div>







      <div style={{ padding: `${u * (isTram ? 0.016 : 0.024)}px ${u * (isTram ? 0.02 : 0.028)}px`, fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: u * (isTram ? 0.026 : 0.032), color: item.color || "#FFFFFF", lineHeight: 1.48 }}>







        {termLines.map((r, i) => {







          const tt = t - at(i), chars = Math.floor(clamp(tt / Math.max(0.25, r.length * 0.03)) * r.length);







          if (tt < 0) return null;







          const done = tt > r.length * 0.03 + 0.25;







          const typing = !done && Math.floor(t * 3) % 2 === 0;







          return <div key={i} style={{ marginBottom: u * 0.006 }}><span style={{ color: ac, fontWeight: 900 }}>› </span>{r.slice(0, chars)}{typing ? <span style={{ background: ac }}>&nbsp;</span> : null}







            {done && <span style={{ fontSize: u * 0.02, color: "#34D399", marginLeft: u * 0.016, fontWeight: 800 }}>✓ OK</span>}</div>;







        })}







      </div>







    </div>;







  } else if (kind === "crm") {







    // Mô hình Hệ thống CRM Trung Tâm: Đa kênh (FB, TikTok, Zalo, Web) -> Hạt dữ liệu chạy по đường mạch SVG -> Lõi CRM -> Bảng dữ liệu sống







    const channels = [







      { name: "Facebook", icon: "📘", color: "#1877F2" },







      { name: "TikTok", icon: "🎵", color: "#FF0050" },







      { name: "Zalo OA", icon: "💬", color: "#0068FF" },







      { name: "Website", icon: "🌐", color: "#10B981" },







    ];







    const crmRows = [







      { name: "Nguyễn Minh", src: "Facebook", srcColor: "#1877F2", sale: "Sale Tuấn", status: "✓ Đã lưu & Tư vấn", stColor: "#2BC46B" },







      { name: "Trần Hương", src: "Zalo OA", srcColor: "#0068FF", sale: "Sale Lan", status: "✓ Đã chốt đơn", stColor: "#00E5FF" },







      { name: "Lê Hoàng", src: "TikTok", srcColor: "#FF0050", sale: "AI Tự động", status: "⚡ Nhắc lịch hẹn", stColor: "#FFC400" },







    ];







    const svgW = u * 0.84;







    const svgH = u * 0.14;







    const cx = svgW * 0.5;







    const cy = svgH - 4;







    const k0 = show(0);







    const kHub = show(1);







    const kTable = show(2);















    // Hàm tính tọa độ điểm trên đường cong Bezier bậc 3







    const bezierPt = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, p: number) => {







      const m = 1 - p;







      const x = m * m * m * x0 + 3 * m * m * p * x1 + 3 * m * p * p * x2 + p * p * p * x3;







      const y = m * m * m * y0 + 3 * m * m * p * y1 + 3 * m * p * p * y2 + p * p * p * y3;







      return [x, y];







    };















    body = <div style={{ width: u * 0.88, display: "flex", flexDirection: "column", alignItems: "center", gap: 0 }}>







      {/* Hàng 1: 4 Kênh đầu vào */}







      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: u * 0.015, width: svgW, opacity: clamp(k0), transform: `translateY(${(1 - k0) * -12}px)` }}>







        {channels.map((ch, i) => (







          <div key={i} style={{







            background: "rgba(15, 23, 42, 0.9)", border: `1.5px solid ${ch.color}88`,







            borderRadius: u * 0.018, padding: `${u * 0.012}px ${u * 0.01}px`,







            display: "flex", flexDirection: "column", alignItems: "center", gap: 2,







            boxShadow: `0 4px 14px ${ch.color}33`







          }}>







            <span style={{ fontSize: u * 0.036 }}>{ch.icon}</span>







            <span style={{ fontFamily: sceneFont, fontStyle, fontWeight: 700, fontSize: u * 0.022, color: "#FFF" }}>{ch.name}</span>







          </div>







        ))}







      </div>















      {/* Hàng 2: Đường mạch SVG + Hạt dữ liệu chạy động */}







      <svg width={svgW} height={svgH} style={{ overflow: "visible", opacity: clamp(k0) }}>







        {channels.map((ch, i) => {







          const sx = svgW * (0.125 + i * 0.25);







          const sy = 2;







          const c1x = sx, c1y = svgH * 0.58;







          const c2x = cx, c2y = svgH * 0.42;







          const dPath = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${cx} ${cy}`;







          const p1 = (t * 0.9 + i * 0.23) % 1;







          const p2 = (t * 0.9 + i * 0.23 + 0.5) % 1;







          const [px1, py1] = bezierPt(sx, sy, c1x, c1y, c2x, c2y, cx, cy, p1);







          const [px2, py2] = bezierPt(sx, sy, c1x, c1y, c2x, c2y, cx, cy, p2);







          return <g key={i}>







            <path d={dPath} fill="none" stroke={`${ch.color}55`} strokeWidth={2.5} strokeDasharray="5 5" />







            <circle cx={px1} cy={py1} r={u * 0.009} fill={ch.color} />







            <circle cx={px1} cy={py1} r={u * 0.016} fill={ch.color} opacity={0.32} />







            <circle cx={px2} cy={py2} r={u * 0.007} fill="#FFFFFF" />







          </g>;







        })}







      </svg>















      {/* Hàng 3: Khối Lõi Trung Tâm CRM */}







      <div style={{







        background: "linear-gradient(135deg, rgba(0, 102, 255, 0.92), rgba(0, 200, 255, 0.88))",







        border: "2px solid #FFFFFF", borderRadius: 999,







        padding: `${u * 0.014}px ${u * 0.045}px`,







        display: "inline-flex", alignItems: "center", gap: u * 0.016,







        boxShadow: `0 0 30px ${ac}88`,







        transform: `scale(${0.85 + 0.15 * kHub})`, opacity: clamp(kHub),







        zIndex: 2, marginBottom: u * 0.02







      }}>







        <span style={{ fontSize: u * 0.036 }}>🗄️</span>







        <div style={{ textAlign: "left" }}>







          <div style={{ fontFamily: titleFont, fontStyle, fontWeight: titleWeight, fontSize: u * 0.028, color: "#FFF", letterSpacing: 0.5 }}>







            HỆ THỐNG CRM TRUNG TÂM







          </div>







          <div style={{ fontFamily: "JetBrains Mono", fontSize: u * 0.018, color: "rgba(255,255,255,0.9)" }}>







            GOM 100% DATA VỀ 1 BẢNG DUY NHẤT







          </div>







        </div>







      </div>















      {/* Hàng 4: Bảng Quản Trị CRM Trực Quan */}







      <div style={{







        width: "100%", background: "rgba(10, 15, 28, 0.94)",







        border: `1.5px solid ${ac}55`, borderRadius: u * 0.024, overflow: "hidden",







        boxShadow: "0 16px 40px rgba(0,0,0,0.6)",







        opacity: clamp(kTable), transform: `translateY(${(1 - kTable) * 18}px)`







      }}>







        {/* Thanh tiêu đề cửa sổ CRM */}







        <div style={{







          display: "flex", alignItems: "center", justifyContent: "space-between",







          padding: `${u * 0.014}px ${u * 0.025}px`, background: "rgba(255,255,255,0.06)",







          borderBottom: "1px solid rgba(255,255,255,0.1)"







        }}>







          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>







            {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{ width: 9, height: 9, borderRadius: "50%", background: c }} />)}







            <span style={{ fontFamily: "JetBrains Mono", fontSize: u * 0.02, color: "#A0AEC0", marginLeft: 6 }}>crm-dashboard.ai</span>







          </div>







          <span style={{ fontFamily: "JetBrains Mono", fontSize: u * 0.018, color: "#2BC46B", fontWeight: 700 }}>● ĐỒNG BỘ TỰ ĐỘNG</span>







        </div>















        {/* Header cột */}







        <div style={{







          display: "grid", gridTemplateColumns: "1.2fr 0.9fr 0.9fr 1.3fr",







          padding: `${u * 0.012}px ${u * 0.022}px`, background: "rgba(0, 229, 255, 0.08)",







          fontFamily: sceneFont, fontStyle, fontWeight: 700, fontSize: u * 0.019, color: ac, textAlign: "left"







        }}>







          <span>KHÁCH HÀNG</span>







          <span>NGUỒN</span>







          <span>PHỤ TRÁCH</span>







          <span>TRẠNG THÁI</span>







        </div>















        {/* Các dòng khách hàng nhảy động */}







        {crmRows.map((row, idx) => {







          const rk = clamp((t - (0.7 + idx * 0.32)) / 0.28);







          return <div key={idx} style={{







            display: "grid", gridTemplateColumns: "1.2fr 0.9fr 0.9fr 1.3fr", alignItems: "center",







            padding: `${u * 0.015}px ${u * 0.022}px`,







            borderTop: "1px solid rgba(255,255,255,0.07)",







            fontFamily: sceneFont, fontStyle, fontSize: u * 0.022, color: "#FFF", textAlign: "left",







            opacity: rk, transform: `translateX(${(1 - rk) * -15}px)`







          }}>







            <span style={{ fontWeight: 700 }}>👤 {row.name}</span>







            <span>







              <span style={{ background: `${row.srcColor}33`, color: "#FFF", border: `1px solid ${row.srcColor}`, padding: "2px 6px", borderRadius: 4, fontSize: u * 0.018, fontWeight: 600 }}>







                {row.src}







              </span>







            </span>







            <span style={{ color: "#CBD5E1", fontSize: u * 0.02 }}>{row.sale}</span>







            <span style={{ color: row.stColor, fontWeight: 700, fontSize: u * 0.02 }}>{row.status}</span>







          </div>;







        })}















        {/* Thanh tổng kết lợi ích CRM dưới đáy */}







        <div style={{







          display: "flex", justifyContent: "space-around", padding: `${u * 0.014}px ${u * 0.02}px`,







          background: "rgba(43, 196, 107, 0.12)", borderTop: "1px solid rgba(43, 196, 107, 0.3)",







          fontFamily: sceneFont, fontStyle, fontWeight: 700, fontSize: u * 0.02, color: "#3EE07F"







        }}>







          <span>🛡️ Thất thoát Data: 0%</span>







          <span>💬 Không sót khách</span>







          <span>📊 Lưu 100% Lịch sử</span>







        </div>







      </div>







    </div>;







  } else if (kind === "pipeline" || kind === "flow") {







    // Dây chuyền quy trình vận hành động: Các trạm kết nối + Hạt xung năng lượng chạy dọc + Thanh tiến trình từng bước







    const stepIcons = ["🔗", "💬", "🛡️", "🚀"];







    const stepRows = items.length ? items : [







      "Kết nối toàn bộ Page (FB, Zalo, TikTok)",







      "Sale nhắn tin tập trung trên 1 màn hình",







      "Lưu 100% lịch sử · Không sót khách hàng"







    ];







    body = <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: u * 0.86 }}>







      {stepRows.map((r, i) => {







        const k = show(i);







        const prog = clamp((t - (0.3 + i * 0.55)) / 0.65);







        const pulseY = ((t * 1.6 + i * 0.3) % 1) * (u * 0.045);







        return <React.Fragment key={i}>







          {i > 0 && (







            <svg width={u * 0.06} height={u * 0.045} style={{ overflow: "visible", opacity: clamp(k) }}>







              <line x1={u * 0.03} y1={0} x2={u * 0.03} y2={u * 0.045} stroke={`${ac}55`} strokeWidth={3} strokeDasharray="4 4" />







              <circle cx={u * 0.03} cy={pulseY} r={u * 0.009} fill={ac} />







              <circle cx={u * 0.03} cy={pulseY} r={u * 0.016} fill={ac} opacity={0.3} />







            </svg>







          )}







          <div style={{







            width: "100%", background: "rgba(12, 18, 32, 0.92)",







            border: `1.5px solid ${prog > 0.5 ? ac : "rgba(255,255,255,0.18)"}`,







            borderRadius: u * 0.022, padding: `${u * 0.02}px ${u * 0.028}px`,







            display: "flex", alignItems: "center", gap: u * 0.022,







            boxShadow: prog > 0.5 ? `0 8px 25px ${ac}28` : "0 6px 18px rgba(0,0,0,0.4)",







            opacity: clamp(k), transform: `translateY(${(1 - k) * 16}px) scale(${0.96 + 0.04 * k})`







          }}>







            <div style={{







              width: u * 0.068, height: u * 0.068, borderRadius: u * 0.016,







              background: prog > 0.5 ? `linear-gradient(135deg, ${ac}, #0066FF)` : "rgba(255,255,255,0.08)",







              display: "grid", placeItems: "center", fontSize: u * 0.034, flexShrink: 0,







              color: "#FFF", fontWeight: 900







            }}>







              {stepIcons[i % stepIcons.length]}







            </div>







            <div style={{ flex: 1, textAlign: "left" }}>







              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>







                <span style={{ fontFamily: "JetBrains Mono", fontSize: u * 0.018, color: ac, fontWeight: 700 }}>







                  BƯỚC 0{i + 1}







                </span>







                <span style={{







                  fontFamily: "JetBrains Mono", fontSize: u * 0.017,







                  color: prog >= 0.95 ? "#3EE07F" : "#FFC400", fontWeight: 700







                }}>







                  {prog >= 0.95 ? "✓ HOÀN TẤT 100%" : `⚡ ĐANG XỬ LÝ ${Math.round(prog * 100)}%`}







                </span>







              </div>







              <div style={{ fontFamily: sceneFont, fontStyle, fontWeight: fontWeight, fontSize: u * 0.034, color: item.color || "#FFF", lineHeight: 1.25 }}>







                {r}







              </div>







              <div style={{ width: "100%", height: 5, background: "rgba(255,255,255,0.12)", borderRadius: 4, marginTop: 8, overflow: "hidden" }}>







                <div style={{ width: `${prog * 100}%`, height: "100%", background: `linear-gradient(90deg, ${ac}, #3EE07F)`, borderRadius: 4 }} />







              </div>







            </div>







          </div>







        </React.Fragment>;







      })}







    </div>;







  } else if (kind === "modules") {







    // Sơ đồ Kiến trúc Mô-đun Phần mềm ghép nối (Khách hàng, KPI Nhân sự, Doanh thu, Chi phí)







    const defaultMods = [







      { icon: "👥", title: items[0] || "Quản lý Khách hàng", sub: "Lưu trữ & Phân loại VIP", badge: "100% Data", color: "#00E5FF" },







      { icon: "🎯", title: items[1] || "Quản trị KPI Nhân sự", sub: "Tự động đo lường hiệu suất", badge: "98% Đạt chuẩn", color: "#A855F7" },







      { icon: "💰", title: items[2] || "Doanh thu & Lợi nhuận", sub: "Báo cáo dòng tiền trực tiếp", badge: "+185% Tăng", color: "#3EE07F" },







      { icon: "📊", title: items[3] || "Kiểm soát Chi phí", sub: "Tối ưu ngân sách vận hành", badge: "-80% Chi phí", color: "#FFC400" },







    ];







    body = <div style={{ width: u * 0.88, display: "flex", flexDirection: "column", alignItems: "center", gap: u * 0.022 * gapFactor }}>







      {/* Lõi trung tâm */}







      <div style={{







        background: "rgba(15, 23, 42, 0.95)", border: `2px solid ${ac}`,







        borderRadius: 999, padding: `${u * 0.012}px ${u * 0.04}px`,







        display: "inline-flex", alignItems: "center", gap: 8,







        boxShadow: `0 0 24px ${ac}66`, opacity: clamp(show(0))







      }}>







        <span style={{ fontSize: u * 0.032 }}>⚙️</span>







        <span style={{ fontFamily: titleFont, fontStyle, fontWeight: titleWeight, fontSize: u * 0.026, color: item.color || "#FFF" }}>







          HỆ SINH THÁI MÔ-ĐUN TÙY CHỈNH THEO YÊU CẦU







        </span>







      </div>















      {/* Lưới 2x2 Mô-đun */}







      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: u * 0.022, width: "100%" }}>







        {defaultMods.map((m, i) => {







          const k = show(i);







          const barP = clamp((t - (0.3 + i * 0.25)) / 0.8);







          return <div key={i} style={{







            background: "rgba(12, 18, 32, 0.92)", border: `1.5px solid ${m.color}77`,







            borderRadius: u * 0.024, padding: `${u * 0.024}px ${u * 0.022}px`,







            textAlign: "left", display: "flex", flexDirection: "column", justifyContent: "space-between",







            boxShadow: `0 10px 28px ${m.color}22`,







            opacity: clamp(k), transform: `scale(${0.88 + 0.12 * k})`







          }}>







            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: u * 0.014 }}>







              <span style={{







                width: u * 0.056, height: u * 0.056, borderRadius: u * 0.014,







                background: `${m.color}25`, border: `1px solid ${m.color}`,







                display: "grid", placeItems: "center", fontSize: u * 0.03







              }}>{m.icon}</span>







              <span style={{







                background: `${m.color}28`, color: m.color, padding: "3px 8px",







                borderRadius: 999, fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: u * 0.018







              }}>{m.badge}</span>







            </div>







            <div style={{ fontFamily: sceneFont, fontStyle, fontWeight: fontWeight, fontSize: u * 0.03, color: "#FFF", lineHeight: 1.2, marginBottom: 4 }}>







              {m.title}







            </div>







            <div style={{ fontFamily: sceneFont, fontStyle, fontSize: u * 0.02, color: "#94A3B8", marginBottom: 10 }}>







              {m.sub}







            </div>







            <div style={{ width: "100%", height: 5, background: "rgba(255,255,255,0.1)", borderRadius: 3, overflow: "hidden" }}>







              <div style={{ width: `${barP * 100}%`, height: "100%", background: m.color, borderRadius: 3 }} />







            </div>







          </div>;







        })}







      </div>







    </div>;







  } else if (kind === "funnel") {







    // Phễu chuyển đổi & Đồng bộ hóa dữ liệu doanh nghiệp







    const stages = items.length >= 3 ? items : [







      "1. Thu thập Data Đa Kênh (FB, TikTok, Zalo)",







      "2. AI Phân loại & Tự động Chăm sóc 24/7",







      "3. Bảo mật Nội bộ · Tối ưu 80% Chi phí"







    ];







    const colors = ["#0066FF", "#00E5FF", "#3EE07F"];







    body = <div style={{ width: u * 0.86, display: "flex", flexDirection: "column", alignItems: "center", gap: u * 0.016 * gapFactor }}>







      {stages.map((stTxt, i) => {







        const k = show(i);







        const widthPct = 100 - i * 13;







        const c = colors[i % colors.length];







        return <div key={i} style={{







          width: `${widthPct}%`,







          background: `linear-gradient(90deg, rgba(15,23,42,0.95), ${c}33, rgba(15,23,42,0.95))`,







          border: `1.5px solid ${c}`, borderRadius: u * 0.02,







          padding: `${u * 0.022}px ${u * 0.03}px`,







          display: "flex", alignItems: "center", justifyContent: "space-between",







          boxShadow: `0 8px 24px ${c}33`,







          opacity: clamp(k), transform: `translateY(${(1 - k) * -15}px)`







        }}>







          <span style={{ fontFamily: sceneFont, fontStyle, fontWeight: fontWeight, fontSize: u * 0.032, color: item.color || "#FFF", textAlign: "left" }}>







            {stTxt}







          </span>







          <span style={{







            background: c, color: "#000", fontWeight: 900, fontFamily: "JetBrains Mono",







            fontSize: u * 0.02, padding: "3px 8px", borderRadius: 6, marginLeft: 8, flexShrink: 0







          }}>







            {i === stages.length - 1 ? "✓ ĐÍCH" : `TẦNG ${i + 1}`}







          </span>







        </div>;







      })}







    </div>;







  } else if (kind === "quote") {







    // trích dẫn: dấu ngoặc lớn màu nhấn + câu in nghiêng







    const k = show(0);







    const quoteFont = itemFont || "Playfair Display";







    body = <div style={{ maxWidth: u * 0.8, opacity: clamp(k * 1.4), transform: `translateY(${(1 - k) * u * 0.03}px)` }}>







      <div style={{ fontFamily: quoteFont, fontWeight: 900, fontSize: u * 0.13, lineHeight: 0.6, color: ac }}>“</div>







      <div style={{ fontFamily: quoteFont, fontStyle: item.italic !== undefined ? fontStyle : "italic", fontWeight: 700, fontSize: u * 0.06, lineHeight: 1.25, color: item.color || "#FFFFFF" }}>{d.caption}</div>







    </div>;







  } else if (kind === "highlight") {







    // câu nhấn có nền tô kiểu bút dạ quét ngang







    const sweep = eo(clamp((t - 0.25) / 0.45));







    body = <div style={{ maxWidth: u * 0.82, fontFamily: sceneFont, fontStyle, fontWeight: fontWeight, fontSize: u * 0.072, lineHeight: 1.3, color: item.color || "#FFFFFF" }}>







      <span style={{ backgroundImage: `linear-gradient(${ac}cc, ${ac}cc)`, backgroundRepeat: "no-repeat", backgroundSize: `${sweep * 100}% 88%`,







        backgroundPosition: "0 60%", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone", padding: `0 ${u * 0.012}px` } as React.CSSProperties}>







        {d.caption}</span>







    </div>;







  } else if (kind === "grid") {







    // lưới 2 cột: tiêu đề nhỏ + các ô chữ lớn, vạch nhấn dưới mỗi ô







    body = <div style={{







      display: "grid",







      gridTemplateColumns: "1fr 1fr",







      gap: `${u * 0.05 * gapFactor}px ${u * 0.06 * gapFactor}px`,







      textAlign: align,







      minWidth: u * 0.72,







      justifyItems: align === "center" ? "center" : align === "right" ? "end" : "start"







    }}>







      {items.map((r, i) => {







        const k = show(i);







        return <div key={i} style={{ opacity: clamp(k), transform: `translateY(${(1 - k) * u * 0.03}px)` }}>







          <div style={{ fontFamily: sceneFont, fontStyle, fontWeight: fontWeight, fontSize: u * 0.055, color: sceneSubColor, lineHeight: 1.1 }}>{r}</div>







          <div style={{







            width: u * 0.06 * clamp(k),







            height: Math.max(2, u * 0.004),







            background: ac,







            marginTop: u * 0.012 * gapFactor,







            margin: align === "center" ? `${u * 0.012 * gapFactor}px auto 0` : (align === "right" ? `${u * 0.012 * gapFactor}px 0 0 auto` : undefined)







          }} />







        </div>;







      })}







    </div>;







  } else if (kind === "vs") {







    // A vs B: chữ in hoa giãn cách rộng







    const a = items[0] || d.old || "", b = items[1] || d.new || "";







    const k1 = show(0), k2 = show(2);







    const st: React.CSSProperties = { fontFamily: titleFont, fontStyle, fontWeight: titleWeight, fontSize: u * 0.068, letterSpacing: u * 0.012,







      textTransform: "uppercase", color: item.color || "#FFFFFF" };







    body = <div>







      <div style={{ ...st, opacity: clamp(k1) }}>{a}</div>







      <div style={{ fontFamily: sceneFont, fontStyle: "italic", fontWeight: 800, fontSize: u * 0.035, color: ac, margin: `${u * 0.03}px 0`, opacity: clamp(show(1)) }}>vs</div>







      <div style={{ ...st, opacity: clamp(k2) }}>{b}</div>







    </div>;







  } else if (kind === "cta") {







    // lời kêu gọi: câu lớn + dòng phụ + mũi tên nhún xuống







    const k = show(0);







    const ctaTitle = sceneTitleColor || "#FFD400";



    const ctaSub = sceneSubColor || "#FFFFFF";



    const ctaBg = sceneCardBg || "rgba(15, 28, 52, 0.94)";







    body = <div style={{ maxWidth: u * 0.86, background: ctaBg, border: `2px solid ${ac}`, borderRadius: u * 0.03, padding: `${u * 0.042 * gapFactor}px ${u * 0.04}px`, boxShadow: `0 16px 40px rgba(0,0,0,0.6), 0 0 28px ${ac}44` }}>







      <div style={{ fontFamily: titleFont, fontStyle, fontWeight: titleWeight, fontSize: u * 0.068, lineHeight: 1.15, color: ctaTitle,







        transform: `scale(${0.85 + 0.15 * k})`, opacity: clamp(k * 1.4), textShadow: "0 4px 16px rgba(0,0,0,0.7)" }}>{d.caption || d.title}</div>







      {(d.sub || (d.title && d.caption && d.title !== d.caption)) && <div style={{ fontFamily: sceneFont, fontStyle, fontWeight: 700, fontSize: u * 0.034, color: ctaSub, marginTop: u * 0.03 * titleGapFactor, opacity: clamp(show(1)), lineHeight: 1.35 }}>{d.sub || d.title}</div>}







      <div style={{ color: ac, fontWeight: 900, fontSize: u * 0.05, marginTop: u * 0.034 * gapFactor, letterSpacing: u * 0.03, transform: `translateY(${Math.sin(t * 6) * u * 0.008}px)`,







        opacity: clamp(show(2)) }}>↓ ↓ ↓</div>







    </div>;







  } else if (kind === "hud_agent") {







    // 1. MẠNG LƯỚI AI AGENT & QUÉT HUD (Realtor AI Network & Scanning Interface)







    // Nhịp độ gắt, dứt khoát, laser quét nhanh, module nảy liên hoàn, chuyển cảnh đỏ giật chớp kịch tính







    const tSwitch = Math.max(1.3, Math.min(dur * 0.42, 2.5));







    const isError = t > tSwitch || (d.title && d.title.includes("?")) || (d as any).status === "error";







    const themeCol = isError ? "#FF3344" : (item.color || "#00E5FF");















    // Laser quét nhịp nhanh: chu kỳ quét lên xuống 0.85s (chuẩn radar quét thực chiến)







    const scanProg = Math.sin(t * 3.7) * 0.5 + 0.5;







    const pulseT = (t * 3.2) % 1;







    const activeMod = Math.floor((t * 3.8) % 5);















    // Hiệu ứng giật chớp (Glitch Flash) và rung màn hình (Screen Shake) ngay khoảnh khắc chuyển sang cảnh báo







    const isGlitch = t >= tSwitch && t <= tSwitch + 0.16 && Math.floor((t - tSwitch) * 30) % 2 === 0;







    const shakeX = (t >= tSwitch && t <= tSwitch + 0.24) ? Math.sin((t - tSwitch) * 60) * 4 : 0;







    const kErr = spring({ frame: frame - Math.round(tSwitch * fps), fps, config: { damping: 14, stiffness: 380, mass: 0.4 } });















    const modules = [



      { id: "M-01", name: "ChatGPT", icon: "🤖" },



      { id: "M-02", name: "Claude", icon: "🧠" },



      { id: "M-03", name: "CapCut", icon: "🎬" },



      { id: "M-04", name: "Gemini", icon: "✨" },



      { id: "M-05", name: "Zalo", icon: "💬" },



    ];







    const boxW = u * 0.88;







    const boxH = u * 0.72;







    const kIn = spring({ frame, fps, config: { damping: 16, stiffness: 340, mass: 0.45 } });















    body = (







      <div style={{







        position: "relative", width: boxW, height: boxH, display: "flex", flexDirection: "column",







        alignItems: "center", justifyContent: "space-between", padding: `${u * 0.03}px ${u * 0.02}px`,







        boxSizing: "border-box", transform: `translateX(${shakeX}px) scale(${0.92 + 0.08 * clamp(kIn)})`,







        filter: isGlitch ? "brightness(2) contrast(1.5)" : "none"







      }}>







        {/* Khung HUD 4 góc nhọn công nghệ cao phát sáng */}







        <div style={{ position: "absolute", top: 0, left: 0, width: u * 0.065, height: u * 0.065, borderTop: `3px solid ${themeCol}`, borderLeft: `3px solid ${themeCol}`, filter: `drop-shadow(0 0 8px ${themeCol})` }} />







        <div style={{ position: "absolute", top: 0, right: 0, width: u * 0.065, height: u * 0.065, borderTop: `3px solid ${themeCol}`, borderRight: `3px solid ${themeCol}`, filter: `drop-shadow(0 0 8px ${themeCol})` }} />







        <div style={{ position: "absolute", bottom: 0, left: 0, width: u * 0.065, height: u * 0.065, borderBottom: `3px solid ${themeCol}`, borderLeft: `3px solid ${themeCol}`, filter: `drop-shadow(0 0 8px ${themeCol})` }} />







        <div style={{ position: "absolute", bottom: 0, right: 0, width: u * 0.065, height: u * 0.065, borderBottom: `3px solid ${themeCol}`, borderRight: `3px solid ${themeCol}`, filter: `drop-shadow(0 0 8px ${themeCol})` }} />















        {/* Tia quét Laser ngang di chuyển nhịp nhanh */}







        <div style={{







          position: "absolute", left: u * 0.02, right: u * 0.02,







          top: scanProg * (boxH - u * 0.06) + u * 0.03,







          height: 2.5, background: `linear-gradient(90deg, transparent, #FFFFFF 40%, ${themeCol} 50%, #FFFFFF 60%, transparent)`,







          boxShadow: `0 0 16px ${themeCol}, 0 0 4px #FFFFFF`,







          opacity: 0.9, pointerEvents: "none"







        }} />















        {/* Tiêu đề trạng thái: Xanh (Bình thường) -> Đỏ 3D (Lỗi hệ thống dập nổi) */}







        <div style={{ zIndex: 5, textAlign: "center" }}>







          {isError ? (







            <div style={{







              fontFamily: "Phudu, sans-serif", fontWeight: 900, fontSize: u * 0.066,







              color: "#FF3344", textTransform: "uppercase", letterSpacing: 1.2,







              transform: `scale(${1 + 0.12 * (1 - clamp(kErr))})`,







              textShadow: "0 2px 0 #990011, 0 4px 0 #660000, 0 6px 18px rgba(255, 0, 0, 0.85)"







            }}>







              {d.title || "BẮT ĐẦU TỪ ĐÂU?"}







            </div>







          ) : (







            <div style={{







              fontFamily: "Phudu, sans-serif", fontWeight: 900, fontSize: u * 0.058,







              color: "#FFFFFF", textTransform: "uppercase", letterSpacing: 1.5,







              textShadow: `0 0 16px ${themeCol}AA, 0 4px 12px rgba(0,0,0,0.8)`







            }}>







              {d.title || "MUỐN ỨNG DỤNG AI"}







            </div>







          )}







        </div>















        {/* Hàng 5 Node AI Agent bắn ra nảy liên hoàn (stagger 0.07s) */}







        <div style={{ width: "100%", display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: u * 0.016, zIndex: 4, marginTop: u * 0.01 }}>







          {modules.map((m, i) => {







            const kn = spring({ frame: frame - Math.round((0.08 + i * 0.07) * fps), fps, config: { damping: 15, stiffness: 350, mass: 0.4 } });







            const isCur = activeMod === i;







            return (







              <div key={m.id} style={{







                display: "flex", flexDirection: "column", alignItems: "center", gap: 3,







                opacity: clamp(kn), transform: `translateY(${(1 - clamp(kn)) * -20}px) scale(${isCur ? 1.08 : 1})`,







                transition: "transform 0.1s ease"







              }}>







                <span style={{ fontFamily: "JetBrains Mono", fontSize: u * 0.018, fontWeight: 700, color: isCur ? "#FFF" : themeCol }}>{m.id}</span>







                <div style={{







                  width: u * 0.125, height: u * 0.125, borderRadius: u * 0.02,







                  background: isCur ? (isError ? "rgba(255, 59, 48, 0.35)" : "rgba(0, 229, 255, 0.35)") : "rgba(10, 20, 35, 0.9)",







                  border: `1.8px solid ${isCur ? "#FFFFFF" : (isError ? "#FF3B30" : themeCol)}`,







                  display: "flex", alignItems: "center", justifyContent: "center",







                  fontSize: u * 0.054,







                  boxShadow: isCur ? `0 0 22px ${themeCol}, 0 0 6px #FFF` : `0 4px 16px ${isError ? "#FF3B3033" : themeCol + "33"}`







                }}>







                  {m.icon}







                </div>







                <span style={{ fontFamily: sceneFont, fontSize: u * 0.02, fontWeight: 700, color: "#FFFFFF" }}>{m.name}</span>







              </div>







            );







          })}







        </div>















        {/* Mạch SVG nối từ 5 Node xuống Avatar trung tâm */}







        <svg width={boxW} height={boxH * 0.32} style={{ position: "absolute", top: boxH * 0.35, left: 0, overflow: "visible", pointerEvents: "none" }}>







          {[0, 1, 2, 3, 4].map((i) => {







            const x0 = boxW * (0.1 + i * 0.2);







            const y0 = 0;







            const x1 = boxW * 0.5;







            const y1 = boxH * 0.24;







            const isCur = activeMod === i;







            return (







              <g key={i}>







                <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={isCur ? "#FFFFFF" : themeCol} strokeWidth={isCur ? 2.5 : 1.2} strokeOpacity={isCur ? 0.9 : 0.35} strokeDasharray="3 3" />







                {/* Hạt năng lượng chạy dọc đường truyền */}







                <circle cx={x0 + (x1 - x0) * pulseT} cy={y0 + (y1 - y0) * pulseT} r={isCur ? 3.5 : 2} fill={isCur ? "#FFFFFF" : themeCol} filter={`drop-shadow(0 0 6px ${themeCol})`} />







              </g>







            );







          })}







        </svg>















        {/* Vòng Radar Hologram xoay liên tục ở chân */}







        <div style={{ position: "relative", width: u * 0.34, height: u * 0.34, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 4, marginTop: u * 0.02 }}>







          {/* Vòng ngoài xoay */}







          <div style={{







            position: "absolute", inset: 0, borderRadius: "50%",







            border: `1.5px dashed ${themeCol}`, opacity: 0.6,







            transform: `rotate(${t * 90}deg)`







          }} />







          {/* Vòng trong xoay ngược */}







          <div style={{







            position: "absolute", inset: u * 0.03, borderRadius: "50%",







            border: `1px dotted ${themeCol}`, opacity: 0.5,







            transform: `rotate(${-t * 120}deg)`







          }} />







          {/* Biểu tượng trung tâm */}







          {isError ? (







            <div style={{







              fontFamily: "Phudu", fontWeight: 900, fontSize: u * 0.09, color: "#FF3344",







              transform: `scale(${1 + 0.1 * Math.sin(t * 8)})`,







              filter: "drop-shadow(0 0 14px #FF0000)"







            }}>







              ?







            </div>







          ) : (







            <div style={{







              width: u * 0.14, height: u * 0.14, borderRadius: "50%",







              background: "linear-gradient(135deg, rgba(0, 229, 255, 0.4), rgba(0, 110, 255, 0.4))",







              border: `2px solid ${themeCol}`, display: "flex", alignItems: "center", justifyContent: "center",







              fontSize: u * 0.06, boxShadow: `0 0 20px ${themeCol}`







            }}>







              🎯







            </div>







          )}







        </div>















        {/* Thanh trạng thái dưới cùng nhấp nháy */}







        <div style={{







          display: "inline-flex", alignItems: "center", gap: 6,







          background: isError ? "rgba(255, 51, 68, 0.2)" : "rgba(0, 229, 255, 0.15)",







          border: `1px solid ${isError ? "#FF3344" : "#00E5FF"}`,







          borderRadius: 999, padding: "3px 12px",







          fontFamily: "JetBrains Mono", fontSize: u * 0.022, fontWeight: 800,







          color: isError ? "#FF3344" : "#00E5FF", letterSpacing: 0.8







        }}>







          ● {isError ? "SYSTEM ERROR" : "SCANNING ACTIVE..."}







        </div>







      </div>







    );







  } else if (kind === "realtor_flow") {







    // 2. QUY TRÌNH 4 BƯỚC BẤT ĐỘNG SẢN & CỬA SỔ REALTOR OS







    // Nhịp độ gắt: Cửa sổ nảy ra trong 0.15s, 4 trạm dồn dập 0.1s mỗi bước, xung tín hiệu chạy liên tục







    const flowSteps = [



      { num: "1", title: "NỘI DUNG", sub: "Sản xuất", icon: "📝" },



      { num: "2", title: "TRAFFIC", sub: "Phân phối", icon: "🚀" },



      { num: "3", title: "THU LEAD", sub: "Marketing", icon: "🎯" },



      { num: "4", title: "CHUYỂN ĐỔI", sub: "Bán hàng", icon: "💰" },



    ];







    const cardW = u * 0.88;







    const kWin = spring({ frame, fps, config: { damping: 16, stiffness: 320, mass: 0.45 } });







    const activeStep = Math.floor((t * 2.2) % 4);







    const signalT = (t * 2.2) % 1;















    body = (







      <div style={{







        display: "flex", flexDirection: "column", alignItems: "center", width: cardW, gap: u * 0.02 * gapFactor,







        transform: `scale(${0.92 + 0.08 * clamp(kWin)})`, opacity: clamp(kWin)







      }}>







        {/* Tiêu đề Logo RealtorOS */}







        <div style={{ textAlign: "center" }}>







          <div style={{ fontFamily: "Phudu", fontWeight: 900, fontSize: u * 0.078, letterSpacing: 1.5 }}>







            <span style={{ color: "#00E5FF" }}>Re</span><span style={{ color: "#FF5F57" }}>▲</span><span style={{ color: "#00E5FF" }}>ltor OS</span>







          </div>







          <div style={{ fontFamily: "Be Vietnam Pro", fontWeight: 800, fontSize: u * 0.025, color: "#93C5FD", letterSpacing: 1.2, textTransform: "uppercase", marginTop: 2 }}>







            {d.title || "HỆ THỐNG KINH DOANH BẰNG AI"}







          </div>







        </div>















        {/* Khung Cửa Sổ Claude / RealtorOS */}







        <div style={{







          width: "100%", borderRadius: u * 0.024, overflow: "hidden",







          border: "1.5px solid rgba(0, 229, 255, 0.55)", background: "linear-gradient(165deg, rgba(8, 28, 36, 0.95), rgba(4, 14, 20, 0.95))",







          boxShadow: "0 16px 40px rgba(0,0,0,0.7), 0 0 24px rgba(0, 229, 255, 0.25)"







        }}>







          {/* Header Mac OS */}







          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: `${u * 0.014}px ${u * 0.024}px`, background: "rgba(0,0,0,0.3)", borderBottom: "1px solid rgba(0, 229, 255, 0.2)" }}>







            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>







              {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{ width: 8, height: 8, borderRadius: "50%", background: c }} />)}







              <span style={{ fontFamily: sceneFont, fontWeight: 700, fontSize: u * 0.022, color: "#FFFFFF", marginLeft: 8 }}>Claude · RealtorOS</span>







            </div>







            <span style={{ fontFamily: "JetBrains Mono", fontSize: u * 0.018, color: "#00E5FF", background: "rgba(0, 229, 255, 0.15)", padding: "2px 8px", borderRadius: 4 }}>Opus 5.5</span>







          </div>







          {/* Nội dung tương tác */}







          <div style={{ padding: `${u * 0.03}px ${u * 0.03}px`, display: "flex", flexDirection: "column", gap: u * 0.02 }}>







            <div style={{ fontFamily: "Be Vietnam Pro", fontWeight: 700, fontSize: u * 0.038, color: "#FFFFFF", textAlign: "center" }}>







              {d.caption || "Mình giúp gì được cho bạn?"}







            </div>







            {/* Hộp đính kèm video bds */}







            <div style={{







              display: "flex", alignItems: "center", justifyContent: "space-between",







              background: "rgba(0,0,0,0.4)", border: "1px solid rgba(0, 229, 255, 0.3)",







              borderRadius: u * 0.016, padding: `${u * 0.014}px ${u * 0.02}px`







            }}>







              <span style={{ fontFamily: "JetBrains Mono", fontSize: u * 0.026, color: "#E2E8F0" }}>▶ can-ho-2PN.mp4</span>







              <span style={{ width: u * 0.045, height: u * 0.045, borderRadius: u * 0.01, background: "#00E5FF", color: "#000", display: "flex", alignItems: "center", justifyContent: "center", fontSize: u * 0.026, fontWeight: 900 }}>➔</span>







            </div>







          </div>







        </div>















        {/* Dây chuyền 4 Bước Quy Trình BĐS bắn ra nảy liên hoàn */}







        <div style={{ position: "relative", width: "100%", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: u * 0.016, marginTop: u * 0.01 }}>







          <div style={{ position: "absolute", top: u * 0.05, left: u * 0.08, right: u * 0.08, height: 2.5, background: "rgba(0, 229, 255, 0.35)", zIndex: 1 }} />







          {/* Hạt tín hiệu chạy dọc theo line kết nối 4 bước */}







          <div style={{







            position: "absolute", top: u * 0.046, left: `calc(8% + ${signalT * 84}%)`,







            width: 8, height: 8, borderRadius: "50%", background: "#FFF",







            boxShadow: "0 0 10px #00E5FF", zIndex: 3, pointerEvents: "none"







          }} />















          {flowSteps.map((s, i) => {







            const kn = spring({ frame: frame - Math.round((0.20 + i * 0.08) * fps), fps, config: { damping: 15, stiffness: 340, mass: 0.45 } });







            const isCur = activeStep === i;







            return (







              <div key={s.num} style={{







                zIndex: 2, display: "flex", flexDirection: "column", alignItems: "center", gap: 3,







                opacity: clamp(kn), transform: `translateY(${(1 - clamp(kn)) * 16}px) scale(${isCur ? 1.08 : 1})`,







                transition: "transform 0.12s ease"







              }}>







                <div style={{







                  width: u * 0.1, height: u * 0.1, borderRadius: u * 0.02,







                  background: isCur ? "linear-gradient(135deg, #00E5FF, #0088FF)" : "rgba(10, 25, 35, 0.9)",







                  border: `1.8px solid ${isCur ? "#FFFFFF" : "rgba(0, 229, 255, 0.4)"}`,







                  display: "flex", alignItems: "center", justifyContent: "center",







                  fontSize: u * 0.042, color: isCur ? "#000" : "#00E5FF",







                  boxShadow: isCur ? "0 0 20px #00E5FF, 0 0 6px #FFF" : "none"







                }}>







                  {s.icon}







                </div>







                <span style={{ fontFamily: "JetBrains Mono", fontSize: u * 0.018, color: "#00E5FF", fontWeight: 800 }}>0{s.num}</span>







                <span style={{ fontFamily: "Phudu", fontSize: u * 0.022, fontWeight: 900, color: "#FFFFFF", textAlign: "center" }}>{s.title}</span>







                <span style={{ fontFamily: "Playfair Display", fontStyle: "italic", fontSize: u * 0.019, color: "#94A3B8" }}>{s.sub}</span>







              </div>







            );







          })}







        </div>







      </div>







    );







  } else if (kind === "zalo_proof") {







    // 3. THẺ BẰNG CHỨNG CHAT ZALO (Zalo Real Estate Chat Proof)







    // Nhịp độ gắt: Điện thoại trượt nảy (0.06s), tin nhắn thầy nảy (0.24s), tin nhắn trò chốt đơn nảy (0.42s), đóng mộc đỏ cọc (0.62s)







    const cardW = u * 0.84;







    const kCard = spring({ frame: frame - Math.round(0.06 * fps), fps, config: { damping: 16, stiffness: 320, mass: 0.45 } });







    const kMsg1 = spring({ frame: frame - Math.round(0.24 * fps), fps, config: { damping: 15, stiffness: 340, mass: 0.45 } });







    const kMsg2 = spring({ frame: frame - Math.round(0.42 * fps), fps, config: { damping: 15, stiffness: 340, mass: 0.45 } });







    const kStamp = spring({ frame: frame - Math.round(0.62 * fps), fps, config: { damping: 13, stiffness: 380, mass: 0.4 } });















    body = (







      <div style={{







        width: cardW, borderRadius: u * 0.028, overflow: "hidden",







        border: "1.5px solid rgba(0, 229, 255, 0.55)", background: "linear-gradient(165deg, rgba(8, 24, 28, 0.95), rgba(4, 12, 16, 0.95))",







        boxShadow: "0 20px 48px rgba(0,0,0,0.7), 0 0 28px rgba(0, 229, 255, 0.25)",







        padding: `${u * 0.024}px ${u * 0.028}px`, boxSizing: "border-box",







        transform: `translateY(${(1 - clamp(kCard)) * 30}px) scale(${0.92 + 0.08 * clamp(kCard)})`,







        opacity: clamp(kCard), position: "relative"







      }}>







        {/* Header Huy Hiệu BĐS */}







        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: u * 0.016 }}>







          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>







            <span style={{ background: "#00E5FF", color: "#000", fontFamily: "Phudu", fontWeight: 900, fontSize: u * 0.024, padding: "2px 8px", borderRadius: 4 }}>1 ĐẤT NỀN</span>







            <span style={{ fontFamily: "Playfair Display", fontStyle: "italic", fontWeight: 700, fontSize: u * 0.032, color: "#E2E8F0" }}>{d.title || "Chốt 5 lô đất nền"}</span>







          </div>







          <span style={{ fontFamily: "JetBrains Mono", fontSize: u * 0.02, color: "#64748B" }}>HV.01</span>







        </div>















        {/* Khung Chat Zalo */}







        <div style={{ display: "flex", flexDirection: "column", gap: u * 0.016, marginTop: u * 0.02 }}>







          {/* Tin nhắn 1 (Thầy) */}







          <div style={{







            alignSelf: "flex-end", maxWidth: "80%", background: "#0068FF",







            borderRadius: `${u * 0.02}px ${u * 0.02}px 2px ${u * 0.02}px`, padding: `${u * 0.014}px ${u * 0.02}px`,







            color: "#FFF", fontFamily: sceneFont, fontSize: u * 0.027, lineHeight: 1.35, position: "relative",







            transform: `scale(${0.85 + 0.15 * clamp(kMsg1)})`, opacity: clamp(kMsg1)







          }}>







            Có ngân lượng sẽ có năng lượng và ngược lại ❤️







            <div style={{ position: "absolute", right: -6, bottom: -6, background: "#FFF", borderRadius: 999, padding: "1px 4px", fontSize: u * 0.018, boxShadow: "0 2px 6px rgba(0,0,0,0.3)", color: "#000" }}>❤️ 1</div>







          </div>















          {/* Tin nhắn 2 (Học viên chốt đơn) */}







          <div style={{







            alignSelf: "flex-start", maxWidth: "86%", background: "#1E293B", border: "1px solid #334155",







            borderRadius: `${u * 0.02}px ${u * 0.02}px ${u * 0.02}px 2px`, padding: `${u * 0.016}px ${u * 0.022}px`,







            color: "#F1F5F9", fontFamily: sceneFont, fontSize: u * 0.026, lineHeight: 1.4, position: "relative",







            transform: `scale(${0.85 + 0.15 * clamp(kMsg2)})`, opacity: clamp(kMsg2)







          }}>







            <div style={{ fontWeight: 800, color: "#38BDF8", fontSize: u * 0.022, marginBottom: 2 }}>Thầy ơi em cảm ơn thầy 🙏</div>







            Nhờ thầy định hướng em chuyển sang bán <b>đất nền ven KCN</b>. Hôm qua em chốt 4 lô hôm nay 1 lô nữa là <b>5 thầy ạ 😂</b>, thừa tiền học phí rồi!







            <div style={{ position: "absolute", right: -6, bottom: -6, background: "#FFF", borderRadius: 999, padding: "1px 4px", fontSize: u * 0.018, boxShadow: "0 2px 6px rgba(0,0,0,0.3)", color: "#000" }}>❤️ 2</div>







          </div>







        </div>















        {/* Đóng Mộc Đỏ Chốt Deal BĐS uy tín */}







        {clamp(kStamp) > 0.05 && (







          <div style={{







            position: "absolute", bottom: u * 0.03, right: u * 0.03,







            border: "3px solid #EF4444", borderRadius: 8, padding: "4px 10px",







            color: "#EF4444", fontFamily: "Phudu", fontWeight: 900, fontSize: u * 0.03,







            transform: `rotate(-8deg) scale(${1 + 0.4 * (1 - clamp(kStamp))})`,







            boxShadow: "0 0 16px rgba(239, 68, 68, 0.6)",







            opacity: clamp(kStamp), pointerEvents: "none", background: "rgba(30, 10, 10, 0.85)"







          }}>







            ✓ ĐÃ CỌC 5 LÔ ĐẤT







          </div>







        )}







      </div>







    );







  } else if (kind === "poster_workshop") {







    // 4. POSTER WORKSHOP BĐS ĐÒN BẨY AI & CTA NÚT VÀNG







    // Nhịp độ gắt: Poster nảy (0.06s), chữ 3D dập nổi lao tới (0.2s), khung vàng nảy (0.34s), nút CTA nhịp tim vàng rực (0.48s)







    const cardW = u * 0.88;







    const kCard = spring({ frame: frame - Math.round(0.06 * fps), fps, config: { damping: 16, stiffness: 320, mass: 0.45 } });







    const kTitle = spring({ frame: frame - Math.round(0.20 * fps), fps, config: { damping: 15, stiffness: 340, mass: 0.45 } });







    const kGold = spring({ frame: frame - Math.round(0.34 * fps), fps, config: { damping: 15, stiffness: 340, mass: 0.45 } });







    const kBtn = spring({ frame: frame - Math.round(0.48 * fps), fps, config: { damping: 14, stiffness: 360, mass: 0.4 } });







    const btnPulse = 1 + 0.045 * Math.sin(t * 6);















    body = (







      <div style={{







        width: cardW, borderRadius: u * 0.032, overflow: "hidden",







        background: "linear-gradient(165deg, #062420 0%, #0D3B36 50%, #041815 100%)",







        border: "2.5px solid #FFD400", boxShadow: "0 24px 60px rgba(0,0,0,0.8), 0 0 35px rgba(255, 212, 0, 0.35)",







        padding: `${u * 0.04}px ${u * 0.036}px`, boxSizing: "border-box", display: "flex", flexDirection: "column",







        alignItems: "center", gap: u * 0.024,







        transform: `translateY(${(1 - clamp(kCard)) * 24}px) scale(${0.9 + 0.1 * clamp(kCard)})`,







        opacity: clamp(kCard)







      }}>







        {/* Brand */}







        <span style={{ fontFamily: "Phudu", fontWeight: 900, fontSize: u * 0.038, color: "#00E5FF", letterSpacing: 2 }}>







          Re<span style={{ color: "#FF5F57" }}>▲</span>ltor OS







        </span>







        {/* Header Tag */}







        <span style={{ fontFamily: "JetBrains Mono", fontWeight: 800, fontSize: u * 0.024, color: "#FFD400", letterSpacing: 1.5, textTransform: "uppercase" }}>







          WORKSHOP CHUYÊN SÂU







        </span>







        {/* Tiêu đề 3D Extruded */}







        <div style={{







          fontFamily: "Phudu", fontWeight: 900, fontSize: u * 0.062, color: "#FFFFFF",







          textAlign: "center", lineHeight: 1.15, textTransform: "uppercase",







          transform: `scale(${0.9 + 0.1 * clamp(kTitle)})`, opacity: clamp(kTitle),







          textShadow: "0 2px 0 #005F55, 0 4px 0 #003F38, 0 6px 16px rgba(0,0,0,0.8)"







        }}>







          {d.title || "XÂY DỰNG HỆ ĐIỀU HÀNH KINH DOANH BẤT ĐỘNG SẢN"}







        </div>







        {/* Khung Vàng Đòn Bẩy AI */}







        <div style={{







          background: "rgba(0,0,0,0.4)", border: "1.5px solid #FFD400",







          borderRadius: u * 0.018, padding: `${u * 0.014}px ${u * 0.03}px`, textAlign: "center",







          transform: `scale(${0.9 + 0.1 * clamp(kGold)})`, opacity: clamp(kGold)







        }}>







          <div style={{ fontFamily: "Phudu", fontWeight: 900, fontSize: u * 0.05, color: "#FFD400" }}>VỚI ĐÒN BẨY AI</div>







          <div style={{ fontFamily: "Be Vietnam Pro", fontWeight: 700, fontSize: u * 0.022, color: "#E2E8F0" }}>Dành riêng cho Môi giới & Nhà đầu tư BĐS</div>







        </div>







        {/* Nút CTA Vàng Rực Rỡ Đăng Ký Ngay */}







        <div style={{







          marginTop: u * 0.01,







          background: "linear-gradient(135deg, #FFA000, #FFD400)",







          color: "#000", fontFamily: "Phudu", fontWeight: 900, fontSize: u * 0.042,







          padding: `${u * 0.018}px ${u * 0.06}px`, borderRadius: 999,







          boxShadow: `0 8px 24px rgba(255, 212, 0, ${0.4 + 0.3 * Math.sin(t * 6)}), 0 0 20px #FFD400`,







          transform: `scale(${clamp(kBtn) * btnPulse})`, opacity: clamp(kBtn), letterSpacing: 0.8







        }}>







          ĐĂNG KÝ NGAY ⬇







        </div>







      </div>







    );







  } else if (kind === "tape") {



    // 🚧 DẢI BĂNG CẢNH BÁO VẮT CHÉO MÀN HÌNH (POLICE / CAUTION TAPE)



    // 2 dải băng bay từ 2 mép màn hình dán chéo, không phải hình chữ nhật bo góc!



    const kTop = spring({ frame: frame - Math.round(0.08 * fps), fps, config: { damping: 14, stiffness: 360, mass: 0.4 } });



    const kBot = spring({ frame: frame - Math.round(0.18 * fps), fps, config: { damping: 14, stiffness: 360, mass: 0.4 } });



    const tapeText1 = d.title || "⚠️ CẢNH BÁO // HỒ SƠ TUYỆT MẬT // DO NOT CROSS";



    const tapeText2 = (items[0] || d.caption || "BẰNG CHỨNG XÁC THỰC").toUpperCase();







    return (



      <AbsoluteFill style={{ opacity: fade, pointerEvents: "none", overflow: "hidden" }}>



        {/* Dải băng trên nghiêng -5.5 độ */}



        <div style={{



          position: "absolute",



          left: -W * 0.25,



          right: -W * 0.25,



          top: H * 0.36 + offY,



          height: u * 0.09,



          background: "repeating-linear-gradient(45deg, #FFE600 0, #FFE600 24px, #0A0A0A 24px, #0A0A0A 48px)",



          boxShadow: "0 16px 36px rgba(0,0,0,0.85)",



          transform: `translateX(${(1 - clamp(kTop)) * -W * 1.2}px) rotate(-5.5deg)`,



          display: "flex",



          alignItems: "center",



          justifyContent: "center",



          zIndex: 10



        }}>



          <div style={{



            background: "#0A0A0A",



            padding: `2px ${u * 0.04}px`,



            fontFamily: "Phudu, sans-serif",



            fontWeight: 900,



            fontSize: u * 0.042,



            color: "#FFE600",



            letterSpacing: 2,



            whiteSpace: "nowrap",



            textTransform: "uppercase"



          }}>



            {tapeText1}



          </div>



        </div>







        {/* Dải băng dưới nghiêng +4.5 độ */}



        <div style={{



          position: "absolute",



          left: -W * 0.25,



          right: -W * 0.25,



          top: H * 0.46 + offY,



          height: u * 0.09,



          background: "repeating-linear-gradient(-45deg, #FF2233 0, #FF2233 24px, #0A0A0A 24px, #0A0A0A 48px)",



          boxShadow: "0 20px 48px rgba(0,0,0,0.9)",



          transform: `translateX(${(1 - clamp(kBot)) * W * 1.2}px) rotate(4.5deg)`,



          display: "flex",



          alignItems: "center",



          justifyContent: "center",



          zIndex: 11



        }}>



          <div style={{



            background: "#FF2233",



            padding: `2px ${u * 0.04}px`,



            fontFamily: "Phudu, sans-serif",



            fontWeight: 900,



            fontSize: u * 0.044,



            color: "#FFFFFF",



            letterSpacing: 2,



            whiteSpace: "nowrap",



            textTransform: "uppercase"



          }}>



            ⚡ {tapeText2} ⚡



          </div>



        </div>



      </AbsoluteFill>



    );



  } else if (kind === "sticky") {



    // 📝 GIẤY GHI CHÚ POST-IT VÀNG DÁN BĂNG KEO (STICKY NOTE WITH SCOTCH TAPE)



    // Tờ giấy vàng nghiêng -4 độ, rơi từ trên xuống đung đưa, có băng dính đục mép trên



    const kDrop = spring({ frame: frame - Math.round(0.06 * fps), fps, config: { damping: 13, stiffness: 280, mass: 0.55 } });



    const swing = Math.sin(t * 7) * Math.max(0, 1 - clamp(kDrop)) * 12;



    const noteWidth = u * 0.74;







    return (



      <AbsoluteFill style={{ opacity: fade, pointerEvents: "none" }}>



        <div style={{



          position: "absolute",



          top: H * 0.16 + offY,



          right: W * 0.06 + offX,



          width: noteWidth,



          background: "linear-gradient(155deg, #FFF9C4 0%, #FFF176 100%)",



          borderRadius: "2px 2px 16px 2px",



          boxShadow: "0 18px 45px rgba(0,0,0,0.65), 0 2px 6px rgba(0,0,0,0.25)",



          padding: `${u * 0.045}px ${u * 0.038}px ${u * 0.035}px`,



          boxSizing: "border-box",



          transform: `translateY(${(1 - clamp(kDrop)) * -300}px) rotate(${-4 + swing}deg) scale(${0.88 + 0.12 * clamp(kDrop)})`,



          display: "flex",



          flexDirection: "column",



          gap: u * 0.016,



          zIndex: 20



        }}>



          {/* Miếng băng dính đục trong suốt (Scotch Tape) mép trên */}



          <div style={{



            position: "absolute",



            top: -u * 0.02,



            left: "50%",



            transform: "translateX(-50%) rotate(0.8deg)",



            width: u * 0.26,



            height: u * 0.042,



            background: "rgba(255, 255, 255, 0.48)",



            backdropFilter: "blur(3px)",



            WebkitBackdropFilter: "blur(3px)",



            boxShadow: "0 2px 8px rgba(0,0,0,0.12)",



            borderLeft: "2px dashed rgba(255,255,255,0.7)",



            borderRight: "2px dashed rgba(255,255,255,0.7)"



          }} />







          {/* Thumbtack / Ghim đỏ nhỏ */}



          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", borderBottom: "1.5px dashed rgba(180, 83, 9, 0.35)", paddingBottom: u * 0.01 }}>



            <span style={{ fontSize: u * 0.03 }}>📌</span>



            <span style={{ fontFamily: "Phudu, sans-serif", fontWeight: 900, fontSize: u * 0.024, color: "#B45309", letterSpacing: 1, textTransform: "uppercase" }}>



              {d.title || "GHI CHÚ QUAN TRỌNG"}



            </span>



          </div>







          {/* Nội dung dạng chữ viết tay mực đen */}



          <div style={{



            fontFamily: "Playfair Display, serif",



            fontWeight: 800,



            fontSize: u * 0.048,



            color: "#1C1917",



            lineHeight: 1.25,



            textAlign: "left"



          }}>



            {d.caption || (items[0] || "Lưu ý quan trọng")}



          </div>







          {items.length > 1 && (



            <div style={{ display: "flex", flexDirection: "column", gap: u * 0.01, marginTop: u * 0.005 }}>



              {items.slice(1).map((r, i) => (



                <div key={i} style={{ fontFamily: "Be Vietnam Pro", fontWeight: 700, fontSize: u * 0.032, color: "#44403C", textAlign: "left" }}>



                  ✔ {r}



                </div>



              ))}



            </div>



          )}



        </div>



      </AbsoluteFill>



    );



  } else if (kind === "breaking") {



    // 🔴 DẢI BẢNG TIN TRUYỀN HÌNH BREAKING NEWS (LOWER THIRD TICKER)



    // Nằm sát đáy màn hình (y = 0.70), không che khuôn mặt người nói



    const kSlide = spring({ frame: frame - Math.round(0.06 * fps), fps, config: { damping: 16, stiffness: 340, mass: 0.45 } });



    const pulseDot = 0.5 + 0.5 * Math.sin(t * 8);







    return (



      <AbsoluteFill style={{ opacity: fade, pointerEvents: "none" }}>



        <div style={{



          position: "absolute",



          left: W * 0.04 + offX,



          right: W * 0.04 - offX,



          bottom: H * 0.22 - offY,



          transform: `translateY(${(1 - clamp(kSlide)) * 80}px)`,



          display: "flex",



          flexDirection: "column",



          gap: 0,



          zIndex: 25,



          filter: "drop-shadow(0 14px 32px rgba(0,0,0,0.85))"



        }}>



          {/* Top Breaking Badge */}



          <div style={{



            display: "inline-flex",



            alignItems: "center",



            gap: u * 0.014,



            alignSelf: "flex-start",



            background: "linear-gradient(135deg, #DC2626 0%, #EF4444 100%)",



            padding: `${u * 0.01}px ${u * 0.03}px`,



            borderRadius: "6px 6px 0 0",



            border: "1.5px solid #FF4444",



            borderBottom: "none"



          }}>



            <span style={{



              width: u * 0.02, height: u * 0.02, borderRadius: "50%",



              background: "#FFFFFF", opacity: pulseDot, boxShadow: "0 0 10px #FFFFFF"



            }} />



            <span style={{



              fontFamily: "Phudu, sans-serif", fontWeight: 900, fontSize: u * 0.026,



              color: "#FFFFFF", letterSpacing: 1.5, textTransform: "uppercase"



            }}>



              {d.title || "TIN NÓNG ĐỘC QUYỀN // BREAKING"}



            </span>



          </div>







          {/* Main Ticker Banner */}



          <div style={{



            background: "linear-gradient(90deg, rgba(15, 12, 10, 0.98) 0%, rgba(25, 20, 16, 0.98) 100%)",



            border: "2px solid #FFE600",



            borderRadius: "0 8px 8px 8px",



            padding: `${u * 0.02}px ${u * 0.036}px`,



            display: "flex",



            alignItems: "center",



            justifyContent: "space-between"



          }}>



            <div style={{



              fontFamily: "Be Vietnam Pro, sans-serif",



              fontWeight: 800,



              fontSize: u * 0.042,



              color: "#FFFFFF",



              letterSpacing: 0.5,



              textAlign: "left"



            }}>



              {d.caption || (items[0] || "Phát hiện bước ngoặt trong tự động hóa")}



            </div>



            <span style={{



              fontFamily: "JetBrains Mono, monospace",



              fontWeight: 800,



              fontSize: u * 0.024,



              color: "#FFE600",



              marginLeft: u * 0.02,



              whiteSpace: "nowrap"



            }}>



              LIVE ● 24/7



            </span>



          </div>



        </div>



      </AbsoluteFill>



    );



  } else if (kind === "magnifier") {



    // 🔍 KÍNH LÚP SOI CHI TIẾT PHÓNG ĐẠI (DETECTIVE MAGNIFYING RETICLE)



    // Vòng tròn kim loại trôi vào tâm điểm, phóng to 1.8x từ khóa và số liệu



    const kLens = spring({ frame: frame - Math.round(0.08 * fps), fps, config: { damping: 15, stiffness: 300, mass: 0.5 } });



    const lensSize = u * 0.76;



    const keyTarget = items[0] || d.caption || d.title || "DÒNG TIỀN BẤT THƯỜNG";







    return (



      <AbsoluteFill style={{ opacity: fade, pointerEvents: "none" }}>



        <div style={{



          position: "absolute",



          left: (W - lensSize) / 2 + offX,



          top: H * 0.22 + offY,



          width: lensSize,



          height: lensSize,



          borderRadius: "50%",



          background: "radial-gradient(circle at 40% 35%, rgba(45, 38, 25, 0.98) 0%, rgba(15, 12, 10, 0.99) 75%)",



          border: "4px solid #FFE600",



          boxShadow: "0 0 50px rgba(255, 230, 0, 0.4), inset 0 0 35px rgba(255, 230, 0, 0.25), 0 24px 60px rgba(0,0,0,0.9)",



          transform: `scale(${0.7 + 0.3 * clamp(kLens)})`,



          display: "flex",



          flexDirection: "column",



          alignItems: "center",



          justifyContent: "center",



          padding: u * 0.04,



          boxSizing: "border-box",



          overflow: "hidden",



          zIndex: 30



        }}>



          {/* Glass Glare Reflection */}



          <div style={{



            position: "absolute", inset: 0,



            background: "linear-gradient(135deg, rgba(255,255,255,0.25) 0%, transparent 45%)",



            borderRadius: "50%", pointerEvents: "none"



          }} />







          {/* Crosshair Reticle lines */}



          <div style={{ position: "absolute", left: "10%", right: "10%", top: "50%", height: 1, background: "rgba(255,230,0,0.3)" }} />



          <div style={{ position: "absolute", top: "10%", bottom: "10%", left: "50%", width: 1, background: "rgba(255,230,0,0.3)" }} />







          {/* Header readout */}



          <div style={{



            position: "absolute", top: u * 0.05,



            fontFamily: "JetBrains Mono", fontWeight: 800, fontSize: u * 0.022,



            color: "#FFE600", letterSpacing: 1.5, textTransform: "uppercase"



          }}>



            🔍 ZOOM 180% // VERIFIED



          </div>







          {/* Magnified Text */}



          <div style={{



            fontFamily: "Playfair Display",



            fontWeight: 900,



            fontSize: u * 0.068,



            color: "#FFFFFF",



            textAlign: "center",



            lineHeight: 1.15,



            textShadow: "0 0 25px rgba(255, 230, 0, 0.7), 0 4px 14px rgba(0,0,0,0.8)",



            zIndex: 2



          }}>



            {keyTarget}



          </div>







          {/* Sub detail */}



          <div style={{



            position: "absolute", bottom: u * 0.05,



            fontFamily: "Be Vietnam Pro", fontWeight: 700, fontSize: u * 0.024,



            color: "rgba(255,255,255,0.7)"



          }}>



            {d.title || "TIÊU ĐIỂM ĐIỀU TRA"}



          </div>



        </div>



      </AbsoluteFill>



    );



  } else if (kind === "highlighter") {



    // BÚT DẠ QUANG QUÉT DÒNG VĂN BẢN (HIGHLIGHTER SWEEP - TÀI LIỆU RÒ RỈ RÁCH MÉP)



    const cardW = u * 0.90;



    const kCard = spring({ frame: frame - Math.round(0.06 * fps), fps, config: { damping: 15, stiffness: 320, mass: 0.45 } });



    const sweep = eo(clamp((t - 0.28) / 0.44));



    const kStamp = spring({ frame: frame - Math.round(0.70 * fps), fps, config: { damping: 14, stiffness: 360, mass: 0.4 } });







    const contextLines = items.length > 1 ? items.slice(0, -1) : [];



    const highlightTarget = items.length > 0 ? items[items.length - 1] : (d.caption || d.title || "");







    return (



      <AbsoluteFill style={{ opacity: fade, pointerEvents: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>



      <div style={{



        width: cardW,



        borderRadius: u * 0.028,



        background: "linear-gradient(165deg, rgba(24, 21, 16, 0.98) 0%, rgba(14, 12, 10, 0.99) 100%)",



        border: "2px solid rgba(255, 230, 0, 0.55)",



        boxShadow: "0 20px 54px rgba(0,0,0,0.88), 0 0 32px rgba(255, 230, 0, 0.2)",



        padding: `${u * 0.038}px ${u * 0.042}px`,



        boxSizing: "border-box",



        display: "flex",



        flexDirection: "column",



        alignItems: "flex-start",



        gap: u * 0.024,



        transform: `translateY(${(1 - clamp(kCard)) * 26}px) scale(${0.9 + 0.1 * clamp(kCard)})`,



        opacity: clamp(kCard),



        position: "relative",



        overflow: "hidden"



      }}>



        {/* Subtle Paper Fiber Grid */}



        <div style={{



          position: "absolute", inset: 0, opacity: 0.04, pointerEvents: "none",



          backgroundImage: "linear-gradient(#FFE600 1px, transparent 1px), linear-gradient(90deg, #FFE600 1px, transparent 1px)",



          backgroundSize: "24px 24px"



        }} />







        {/* Header Tag Bar */}



        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", borderBottom: "1px solid rgba(255,230,0,0.2)", paddingBottom: u * 0.016 }}>



          <div style={{ display: "flex", alignItems: "center", gap: u * 0.016 }}>



            <span style={{ fontSize: u * 0.034 }}>📄</span>



            <span style={{ fontFamily: "JetBrains Mono", fontWeight: 800, fontSize: u * 0.024, color: "#FFE600", letterSpacing: 1.5, textTransform: "uppercase" }}>



              {d.title || "TRÍCH XUẤT TÀI LIỆU NỘI BỘ"}



            </span>



          </div>



          <span style={{



            fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: u * 0.018,



            color: "rgba(255, 255, 255, 0.6)", background: "rgba(255, 255, 255, 0.08)",



            padding: `2px ${u * 0.016}px`, borderRadius: 4, letterSpacing: 1



          }}>



            DOC // VERIFIED



          </span>



        </div>







        {/* Context Lines */}



        {contextLines.length > 0 && (



          <div style={{ display: "flex", flexDirection: "column", gap: u * 0.014, width: "100%" }}>



            {contextLines.map((line, idx) => (



              <div key={idx} style={{



                fontFamily: "Be Vietnam Pro", fontWeight: 500, fontSize: u * 0.038,



                color: "rgba(244, 239, 234, 0.75)", lineHeight: 1.35, textAlign: "left"



              }}>



                • {line}



              </div>



            ))}



          </div>



        )}







        {/* Highlight Target Line with Marker Sweep */}



        <div style={{ width: "100%", position: "relative", marginTop: u * 0.01 }}>



          <div style={{



            display: "inline-block",



            position: "relative",



            fontFamily: "Playfair Display",



            fontWeight: 800,



            fontSize: u * 0.052,



            lineHeight: 1.3,



            color: "#FFFFFF",



            textAlign: "left"



          }}>



            {/* The Animated Yellow Highlighter Layer */}



            <span style={{



              position: "absolute",



              left: -u * 0.015,



              right: -u * 0.015,



              top: "10%",



              bottom: "8%",



              width: `${sweep * 104}%`,



              maxWidth: "104%",



              background: "linear-gradient(90deg, rgba(255, 230, 0, 0.88) 0%, rgba(255, 240, 60, 0.92) 85%, rgba(255, 220, 0, 0.95) 100%)",



              borderRadius: 4,



              transform: "rotate(-0.4deg)",



              boxShadow: "0 0 24px rgba(255, 230, 0, 0.45)",



              pointerEvents: "none",



              zIndex: 1,



              mixBlendMode: "multiply",



              transition: "width 0.05s ease"



            }} />



            



            {/* Luminous Glow Behind Marker */}



            <span style={{



              position: "absolute",



              left: 0,



              width: `${sweep * 100}%`,



              top: 0,



              bottom: 0,



              boxShadow: "0 0 35px rgba(255, 230, 0, 0.35)",



              pointerEvents: "none",



              zIndex: 0



            }} />







            {/* Glowing marker head cursor during sweep */}



            {sweep > 0.02 && sweep < 0.98 && (



              <span style={{



                position: "absolute",



                left: `${sweep * 100}%`,



                top: "5%",



                bottom: "5%",



                width: 6,



                background: "#FFFFFF",



                boxShadow: "0 0 14px #FFE600, 0 0 28px #FFE600",



                borderRadius: 2,



                zIndex: 3



              }} />



            )}







            <span style={{



              position: "relative",



              zIndex: 2,



              color: sweep > 0.4 ? "#0A0A0A" : "#FFFFFF",



              transition: "color 0.15s ease",



              textShadow: sweep > 0.4 ? "none" : "0 2px 8px rgba(0,0,0,0.8)"



            }}>



              {highlightTarget}



            </span>



          </div>



        </div>







        {/* Verification Status Badge */}



        <div style={{



          display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",



          marginTop: u * 0.012, paddingTop: u * 0.014, borderTop: "1px dashed rgba(255,230,0,0.25)",



          transform: `scale(${0.9 + 0.1 * clamp(kStamp)})`, opacity: clamp(kStamp)



        }}>



          <span style={{ fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: u * 0.022, color: "#FFE600", letterSpacing: 1 }}>



            [ ⚡ PHÁT HIỆN TRỌNG TÂM ]



          </span>



          <span style={{ fontFamily: "Be Vietnam Pro", fontStyle: "italic", fontSize: u * 0.022, color: "rgba(255,255,255,0.6)" }}>



            Bằng chứng đã xác minh



          </span>



        </div>



      </div>



      </AbsoluteFill>



    );



  } else if (kind === "redacted") {



    // GIẢI MÃ TÀI LIỆU TUYỆT MẬT (CLASSIFIED REDACTED REVEAL)



    const cardW = u * 0.90;



    const kCard = spring({ frame: frame - Math.round(0.06 * fps), fps, config: { damping: 15, stiffness: 320, mass: 0.45 } });



    const unredactProgress = eo(clamp((t - 0.38) / 0.34));



    const isRevealed = unredactProgress > 0.6;



    const kDeclass = spring({ frame: frame - Math.round(0.72 * fps), fps, config: { damping: 14, stiffness: 360, mass: 0.4 } });







    const context = items.length > 1 ? items.slice(0, -1).join(" · ") : (d.caption || "THÔNG TIN BỊ CHE GIẤU:");



    const secretWord = items.length > 0 ? items[items.length - 1] : (d.title || "THỦ PHẠM CHÍNH");







    return (



      <AbsoluteFill style={{ opacity: fade, pointerEvents: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>



      <div style={{



        width: cardW,



        borderRadius: u * 0.028,



        background: "linear-gradient(165deg, rgba(18, 14, 16, 0.98) 0%, rgba(10, 8, 10, 0.99) 100%)",



        border: "2px solid #FF2233",



        boxShadow: "0 22px 56px rgba(0,0,0,0.9), 0 0 35px rgba(255, 34, 51, 0.3)",



        padding: `${u * 0.038}px ${u * 0.042}px`,



        boxSizing: "border-box",



        display: "flex",



        flexDirection: "column",



        alignItems: "center",



        gap: u * 0.024,



        transform: `translateY(${(1 - clamp(kCard)) * 26}px) scale(${0.9 + 0.1 * clamp(kCard)})`,



        opacity: clamp(kCard),



        position: "relative",



        overflow: "hidden"



      }}>



        {/* Top Hazard Caution Stripe Bar */}



        <div style={{



          position: "absolute", top: 0, left: 0, right: 0, height: 6,



          background: "repeating-linear-gradient(45deg, #FF2233 0, #FF2233 10px, #120E10 10px, #120E10 20px)"



        }} />







        {/* Header Tag */}



        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", marginTop: u * 0.01, borderBottom: "1px solid rgba(255,34,51,0.25)", paddingBottom: u * 0.014 }}>



          <div style={{ display: "flex", alignItems: "center", gap: u * 0.016 }}>



            <span style={{ fontSize: u * 0.032 }}>🔒</span>



            <span style={{ fontFamily: "JetBrains Mono", fontWeight: 900, fontSize: u * 0.024, color: "#FF3344", letterSpacing: 1.5 }}>



              TOP SECRET // CẤP ĐỘ 5



            </span>



          </div>



          <span style={{



            fontFamily: "JetBrains Mono", fontWeight: 800, fontSize: u * 0.02,



            color: isRevealed ? "#10B981" : "#FF3344",



            background: isRevealed ? "rgba(16, 185, 129, 0.15)" : "rgba(255, 51, 68, 0.15)",



            border: `1px solid ${isRevealed ? "#10B981" : "#FF3344"}`,



            padding: `2px ${u * 0.016}px`, borderRadius: 4, letterSpacing: 1,



            transition: "all 0.2s ease"



          }}>



            {isRevealed ? "DECLASSIFIED" : "REDACTED"}



          </span>



        </div>







        {/* Title or Context */}



        <div style={{



          fontFamily: "Be Vietnam Pro", fontWeight: 600, fontSize: u * 0.036,



          color: "rgba(244, 239, 234, 0.8)", textAlign: "center", lineHeight: 1.3



        }}>



          {context}



        </div>







        {/* Redacted Secret Box Container */}



        <div style={{



          position: "relative",



          margin: `${u * 0.016}px 0`,



          padding: `${u * 0.016}px ${u * 0.036}px`,



          background: "rgba(0, 0, 0, 0.65)",



          border: `1.5px solid ${isRevealed ? "#FFE600" : "rgba(255, 34, 51, 0.5)"}`,



          borderRadius: u * 0.018,



          minWidth: u * 0.65,



          display: "flex",



          justifyContent: "center",



          alignItems: "center",



          overflow: "hidden",



          boxShadow: isRevealed ? "0 0 30px rgba(255, 230, 0, 0.35)" : "none",



          transition: "border-color 0.2s ease, box-shadow 0.2s ease"



        }}>



          {/* Secret Word Revealed */}



          <div style={{



            fontFamily: "Playfair Display",



            fontWeight: 900,



            fontSize: u * 0.062,



            color: "#FFE600",



            textTransform: "uppercase",



            letterSpacing: 1.2,



            textAlign: "center",



            textShadow: isRevealed ? "0 0 25px rgba(255, 230, 0, 0.6), 0 2px 10px #000" : "none"



          }}>



            {secretWord}



          </div>







          {/* Black Censor Bar Sliding Open */}



          <div style={{



            position: "absolute",



            inset: -2,



            background: "#080808",



            border: "1.5px solid #FF3344",



            display: "flex",



            alignItems: "center",



            justifyContent: "center",



            transform: `translateX(${unredactProgress * 105}%)`,



            transition: "transform 0.05s linear",



            pointerEvents: "none",



            zIndex: 3



          }}>



            <span style={{



              fontFamily: "JetBrains Mono",



              fontWeight: 900,



              fontSize: u * 0.024,



              color: "#FF3344",



              letterSpacing: 3,



              opacity: 0.85



            }}>



              ████████████



            </span>



          </div>



        </div>







        {/* Declassified Stamp Impact */}



        <div style={{



          display: "flex", alignItems: "center", gap: u * 0.016,



          transform: `scale(${0.9 + 0.1 * clamp(kDeclass)})`, opacity: clamp(kDeclass)



        }}>



          <span style={{



            fontFamily: "JetBrains Mono", fontWeight: 900, fontSize: u * 0.026,



            color: "#FFE600", background: "rgba(255, 230, 0, 0.15)",



            border: "1.5px solid #FFE600", borderRadius: 4,



            padding: `3px ${u * 0.024}px`, letterSpacing: 1.5,



            boxShadow: "0 0 18px rgba(255, 230, 0, 0.35)"



          }}>



            [ ✔ SỰ THẬT ĐÃ ĐƯỢC XÁC THỰC ]



          </span>



        </div>



      </div>



      </AbsoluteFill>



    );



  } else if (kind === "dossier") {



    // BẢNG HỒ SƠ ĐIỀU TRA & DẤU ĐỎ TUYỆT MẬT (INVESTIGATIVE CASE DOSSIER)



    const cardW = u * 0.90;



    const kCard = spring({ frame: frame - Math.round(0.06 * fps), fps, config: { damping: 15, stiffness: 320, mass: 0.45 } });



    const kStamp = spring({ frame: frame - Math.round(0.38 * fps), fps, config: { damping: 12, stiffness: 420, mass: 0.35 } });



    const stampShake = clamp(kStamp) > 0.8 && clamp(kStamp) < 1.1 ? Math.sin(t * 30) * 3 : 0;







    const evidenceList = items.length > 0 ? items : ["Manh mối điều tra 1", "Dòng tiền bất thường", "Chứng cứ chưa công bố"];



    const stampText = d.result || "TUYỆT MẬT";







    return (



      <AbsoluteFill style={{ opacity: fade, pointerEvents: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>



      <div style={{



        width: cardW,



        borderRadius: u * 0.028,



        background: "linear-gradient(165deg, rgba(26, 22, 17, 0.98) 0%, rgba(16, 13, 10, 0.99) 100%)",



        border: "2px solid rgba(255, 230, 0, 0.5)",



        boxShadow: "0 24px 60px rgba(0,0,0,0.92), 0 0 35px rgba(255, 230, 0, 0.18)",



        padding: `${u * 0.04}px ${u * 0.042}px`,



        boxSizing: "border-box",



        display: "flex",



        flexDirection: "column",



        alignItems: "flex-start",



        gap: u * 0.022,



        transform: `translateY(${(1 - clamp(kCard)) * 26 + stampShake}px) scale(${0.9 + 0.1 * clamp(kCard)})`,



        opacity: clamp(kCard),



        position: "relative",



        overflow: "hidden"



      }}>



        {/* Top Folder Tab & Pin */}



        <div style={{



          position: "absolute", top: 0, left: u * 0.04,



          background: "#FFE600", color: "#000",



          fontFamily: "JetBrains Mono", fontWeight: 900, fontSize: u * 0.022,



          padding: `3px ${u * 0.024}px`, borderRadius: "0 0 6px 6px",



          letterSpacing: 1.2, boxShadow: "0 4px 12px rgba(255, 230, 0, 0.3)"



        }}>



          📌 CASE FILE #2026-X



        </div>







        {/* Paper Clip Graphic at Top Right */}



        <div style={{



          position: "absolute", top: -8, right: u * 0.06,



          width: u * 0.04, height: u * 0.08,



          border: "3px solid #CCCCCC", borderRadius: 999,



          transform: "rotate(15deg)", pointerEvents: "none", opacity: 0.75



        }} />







        {/* Title */}



        <div style={{



          marginTop: u * 0.024,



          fontFamily: "Playfair Display", fontWeight: 900, fontSize: u * 0.052,



          color: "#FFFFFF", textAlign: "left", lineHeight: 1.2, width: "100%",



          borderBottom: "1.5px solid rgba(255, 230, 0, 0.3)", paddingBottom: u * 0.016



        }}>



          {d.title || "HỒ SƠ ĐIỀU TRA ĐẶC BIỆT"}



        </div>







        {/* Evidence List */}



        <div style={{ display: "flex", flexDirection: "column", gap: u * 0.016, width: "100%", margin: `${u * 0.01}px 0` }}>



          {evidenceList.map((it, idx) => {



            const kItem = spring({ frame: frame - Math.round((0.15 + idx * 0.1) * fps), fps, config: { damping: 15, stiffness: 320, mass: 0.45 } });



            return (



              <div key={idx} style={{



                display: "flex", alignItems: "flex-start", gap: u * 0.02,



                transform: `translateX(${(1 - clamp(kItem)) * 20}px)`, opacity: clamp(kItem)



              }}>



                <span style={{ color: "#FFE600", fontSize: u * 0.034, lineHeight: 1 }}>►</span>



                <span style={{



                  fontFamily: "Be Vietnam Pro", fontWeight: 600, fontSize: u * 0.038,



                  color: "rgba(244, 239, 234, 0.9)", lineHeight: 1.35, textAlign: "left"



                }}>



                  {it}



                </span>



              </div>



            );



          })}



        </div>







        {/* Red Classified Rubber Stamp Slams Down */}



        <div style={{



          position: "absolute",



          right: u * 0.05,



          bottom: u * 0.04,



          transform: `scale(${2.4 - 1.4 * clamp(kStamp)}) rotate(-12deg)`,



          opacity: clamp(kStamp),



          border: "4px solid #FF2233",



          borderRadius: 8,



          padding: `${u * 0.012}px ${u * 0.036}px`,



          background: "rgba(255, 34, 51, 0.12)",



          color: "#FF2233",



          fontFamily: "JetBrains Mono",



          fontWeight: 900,



          fontSize: u * 0.046,



          letterSpacing: 3,



          textTransform: "uppercase",



          boxShadow: `0 0 25px rgba(255, 34, 51, ${0.4 * clamp(kStamp)})`,



          pointerEvents: "none",



          zIndex: 5



        }}>



          [ {stampText} ]



        </div>



      </div>



      </AbsoluteFill>



    );



  } else if (kind === "focus") {







    // người nói thu vào khung (VideoLayer lo); ở đây chỉ chú thích + con số bên dưới khung







    const k = show(1);







    return <AbsoluteFill style={{ opacity: fade, pointerEvents: "none" }}>







      <div style={{ position: "absolute", left: 0, right: 0, top: H * 0.72, textAlign: "center", padding: `0 ${u * 0.06}px` }}>







        <div style={{ fontFamily: sceneFont, fontStyle, fontWeight: fontWeight, fontSize: u * 0.042, color: "#FFFFFF", opacity: clamp(show(0)) }}>{d.caption}</div>







        {d.number && big(d.number, k, 0.12)}







      </div>







    </AbsoluteFill>;







  }















  // CHẾ ĐỘ 1: TRÁM (Floating Card đặt gọn ở vùng trống phía trên đầu người nói, không bao giờ cắt chữ)







  // CHẾ ĐỘ 1: TRÁM / OVERLAY (Floating Card đặt gọn ở vùng trống phía trên đầu người nói, không bao giờ cắt chữ)
  if (isOverlay) {







    const kCard = spring({ frame, fps, config: { damping: 14, stiffness: 170, mass: 0.65 } });







    const floatY = Math.sin(t * 2.2) * 2.5;







    const progPct = clamp(t / Math.max(dur - 2.0, 0.8)) * 100;







    return (







      <AbsoluteFill style={{ opacity: fade, pointerEvents: "none" }}>







        <div







          style={{







            position: "absolute",







            left: W * 0.035,







            right: W * 0.035,







            top: H * 0.54,







            transform: `translate(${offX}px, ${offY + floatY}px) scale(${(0.92 + 0.08 * kCard) * sz})`,







            transformOrigin: "center center",







            background: sceneCardBg || "linear-gradient(165deg, rgba(11, 20, 40, 0.98) 0%, rgba(6, 11, 24, 0.98) 100%)",



            backdropFilter: "blur(18px)",



            WebkitBackdropFilter: "blur(18px)",







            border: `2px solid ${ac}`,







            borderRadius: u * 0.024,







            padding: `${u * 0.014}px ${u * 0.02}px ${u * 0.02}px`,







            boxShadow: `0 18px 48px rgba(0, 0, 0, 0.85), 0 0 26px ${ac}45`,







            display: "flex",







            flexDirection: "column",







            alignItems: "center",







            justifyContent: "flex-start",







            textAlign: "center",







          }}







        >







          {/* Thanh tiêu đề sáng rõ 1 dòng của thẻ Trám */}







          {d.title && (







            <div style={{







              fontFamily: titleFont, fontStyle, fontWeight: titleWeight, fontSize: u * 0.025,







              color: item.color || "#FFFFFF", background: `${ac}22`, border: `1px solid ${ac}66`,







              padding: `2px ${u * 0.02}px`, borderRadius: 999,







              marginBottom: u * 0.01, textTransform: "uppercase", letterSpacing: 0.4,







              whiteSpace: "nowrap", maxWidth: "96%", overflow: "hidden", textOverflow: "ellipsis",







              textShadow: `0 2px 10px ${ac}66`







            }}>







              ⚡ {d.title}







            </div>







          )}







          <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>







            {body}







          </div>







          {/* Thanh tiến độ chạy theo đúng thời lượng câu nói */}







          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, background: "rgba(255,255,255,0.12)", borderRadius: "0 0 12px 12px", overflow: "hidden" }}>







            <div style={{ width: `${progPct}%`, height: "100%", background: `linear-gradient(90deg, ${ac}, #3EE07F)` }} />







          </div>







        </div>







      </AbsoluteFill>







    );







  }















  // CHẾ ĐỘ 2: CHE TOÀN MÀN HÌNH 100% (Full-Screen Opaque Cyber Blueprint Motion Canvas)







  const gridShift = (t * 28) % 48;







  const orbX = 25 + 20 * Math.sin(t * 0.8);







  const orbY = 30 + 18 * Math.cos(t * 0.6);







  const progPct = clamp(t / Math.max(dur - 2.0, 0.8)) * 100;







  return <AbsoluteFill style={{ opacity: fade }}>







    {!pip && !isSplitHalf && !isSplitSide && (







      <AbsoluteFill style={{



        background: sceneCardBg



          ? (sceneCardBg.includes("gradient")



              ? sceneCardBg



              : `radial-gradient(circle at ${orbX}% ${orbY}%, ${ac}26 0%, transparent 55%), radial-gradient(circle at ${100 - orbX}% ${100 - orbY}%, #3B82F624 0%, transparent 55%), linear-gradient(165deg, ${sceneCardBg} 0%, #040710 100%)`)



          : (th.key === "realestate"



            ? `radial-gradient(ellipse 90% 70% at ${orbX}% ${orbY}%, #0F453B 0%, #082822 50%, #031410 100%)`



            : `radial-gradient(circle at ${orbX}% ${orbY}%, ${ac}26 0%, transparent 55%), radial-gradient(circle at ${100 - orbX}% ${100 - orbY}%, #3B82F624 0%, transparent 55%), linear-gradient(165deg, #050914 0%, #0A152C 52%, #040710 100%)`),



      }}>



        {/* Lưới kỹ thuật số chuyển động mượt 60fps */}



        <div style={{



          position: "absolute", inset: 0,



          backgroundImage: th.key === "realestate"



            ? `radial-gradient(rgba(0, 229, 255, 0.18) 1.5px, transparent 1.5px)`



            : `linear-gradient(${ac}12 1px, transparent 1px), linear-gradient(90deg, ${ac}12 1px, transparent 1px)`,



          backgroundSize: th.key === "realestate" ? "32px 32px" : "48px 48px",



          backgroundPosition: `0px ${gridShift}px`,



        }} />







        {/* Thanh HUD Header đỉnh màn hình */}







        <div style={{







          position: "absolute", left: W * 0.05, right: W * 0.05, top: H * 0.04,







          display: "flex", alignItems: "center", justifyContent: "space-between",







          padding: `${u * 0.014}px ${u * 0.028}px`,







          background: "rgba(15, 23, 42, 0.85)", border: `1.5px solid ${ac}55`,







          borderRadius: 999, boxShadow: `0 6px 24px rgba(0,0,0,0.5)`







        }}>







          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>







            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#3EE07F", boxShadow: "0 0 10px #3EE07F" }} />







            <span style={{ fontFamily: sceneFont, fontWeight: 800, fontSize: u * 0.022, color: "#FFFFFF", letterSpacing: 0.8 }}>



              {th.key === "realestate" ? "Realtor OS · HỆ THỐNG KINH DOANH BẤT ĐỘNG SẢN & AI" : "MÔ HÌNH HOẠT ẢNH TRỰC QUAN"}



            </span>







          </div>







          <span style={{ fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: u * 0.02, color: ac }}>







            LIVE MOTION ● {Math.round(progPct)}%







          </span>







        </div>







        {/* Thanh tiến độ chạy dưới đáy màn hình */}







        <div style={{







          position: "absolute", left: W * 0.06, right: W * 0.06, bottom: H * 0.04,







          height: 6, background: "rgba(255,255,255,0.12)", borderRadius: 999, overflow: "hidden"







        }}>







          <div style={{ width: `${progPct}%`, height: "100%", background: `linear-gradient(90deg, ${ac}, #3EE07F)`, borderRadius: 999 }} />







        </div>







      </AbsoluteFill>







    )}







    <AbsoluteFill style={{

      display: "flex",

      alignItems: isSplitSide ? "flex-start" : "center",

      justifyContent: isSplitHalf ? "flex-start" : "center",

      textAlign: "center",

      paddingLeft: isSplitSide ? W * 0.46 : u * 0.03,

      paddingRight: isSplitSide ? W * 0.04 : u * 0.03,

      paddingTop: isSplitHalf ? H * 0.51 : (isSplitSide ? H * 0.08 : (pip ? H * 0.28 : H * 0.09)),

      paddingBottom: isSplitHalf ? H * 0.04 : H * 0.10,

    }}>

      <div style={{

        maxWidth: isSplitSide ? W * 0.50 : (isSplitHalf ? u * 0.96 : u * 0.94),

        width: "100%",

        display: "flex",

        flexDirection: "column",

        alignItems: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center",

        transform: `translate(${offX}px, ${offY}px) scale(${(isSplitHalf ? 0.82 : (isSplitSide ? 0.85 : 1.04)) * sz})`,

        transformOrigin: isSplitHalf ? "center top" : "center center"

      }}>







        {kind !== "terminal" && kind !== "chart" ? (







          d.title ? <div style={{







            fontFamily: titleFont, fontStyle, fontWeight: titleWeight, fontSize: u * 0.056,







            color: sceneTitleColor, marginBottom: u * 0.045 * titleGapFactor, textTransform: "uppercase",







            letterSpacing: 0.8, textShadow: `0 4px 20px ${ac}55`,







            textAlign: align,







            width: "100%"







          }}>{d.title}</div> : null







        ) : null}







        {kind === "terminal" || kind === "chart" ? <div style={{ fontFamily: titleFont, fontStyle, fontWeight: titleWeight, fontSize: u * 0.056,







          color: item.color || "#FFFFFF", marginBottom: u * 0.03 * titleGapFactor, textTransform: "uppercase", textShadow: `0 4px 20px ${ac}55`, textAlign: align, width: "100%" }}>{d.title}</div> : null}







        {body}







      </div>







    </AbsoluteFill>







  </AbsoluteFill>;







};















/** Editorial: mức thu người nói vào khung nhỏ góc trên (0..1) khi đang chiếu cảnh vòng % / biểu đồ / con số. */







export function pipAmount(plan: Plan, spans: (s: number, e: number) => [number, number] | null, t: number): number {

  const info = activeSceneInfo(plan, spans, t);

  return (info.active && info.layout === "pip") ? info.amount : 0;

}



export function focusAmount(plan: Plan, spans: (s: number, e: number) => [number, number] | null, t: number): number {







  let f = 0;







  for (const it of plan.emphasis_text || []) if (it.effect === "scene_focus") {







    const m = spans(it.start, it.end);







    if (m) f = Math.max(f, Math.min(clamp((t - m[0]) / 0.3), clamp((m[1] - t) / 0.25)));







  }







  return f;







}















/** Khung mở đầu / kết (Thắng 30/10, mọi phong cách): video phía sau LÀM MỜ + tối, dải tối mảnh ngang giữa khung,







 *  chữ TO chữ có chân (dòng cuối in nghiêng) + dòng phụ + mũi tên (kết). Như video mẫu @caocuongvuai. */







export const BlurCard: React.FC<{ plan: Plan; W: number; H: number; dur: number; text: string; sub?: string; arrows?: boolean; intro?: boolean;







  x?: number; y?: number; color?: string; size?: number }> =







  ({ plan, W, H, dur, text, sub, arrows, intro, x = 0.5, y = 0.5, color, size }) => {







  // x, y = tâm khối chữ (người dùng kéo chữ trong trình sửa) — dải tối chạy theo







  const dx = (x - 0.5) * W, dy = (y - 0.5) * H;







  const frame = useCurrentFrame();







  const { fps } = useVideoConfig();







  const t = frame / fps;







  const th = themeOf(plan);







  const u = Math.min(W, H);







  const fade = clamp(t / 0.25) * clamp((dur - t) / 0.3);







  const k = spring({ frame, fps, config: { damping: 14, stiffness: 160, mass: 0.6 } });







  // mở đầu: hook (chữ in hoa từ lời thoại) -> viết như câu thường; kết: giữ nguyên chữ kêu gọi (có tên riêng, ngoặc kép)







  let txt = (text || "").trim();







  if (intro) { const low = txt.toLocaleLowerCase("vi"); txt = low.charAt(0).toLocaleUpperCase("vi") + low.slice(1); }







  // chia dòng ~14 ký tự, tối đa 3 dòng; dòng cuối in nghiêng







  const lines: string[] = [];







  for (const w of txt.split(/\s+/)) {







    const cur = lines[lines.length - 1];







    if (cur && (cur + " " + w).length <= 14 && lines.length) lines[lines.length - 1] = cur + " " + w;







    else lines.push(w);







  }







  while (lines.length > 3) { lines[lines.length - 2] += " " + lines.pop(); }







  const serif = "Playfair Display";







  const cardSize = size ?? (intro ? (plan.hook?.size || 1) : 1);







  const fs = u * (intro ? 0.105 : 0.085) * (lines.join(" ").length > 30 ? 0.85 : 1) * cardSize;







  return <AbsoluteFill style={{ opacity: fade, pointerEvents: "none" }}>







    <AbsoluteFill style={{ backdropFilter: "blur(14px) brightness(.62) saturate(.8)", WebkitBackdropFilter: "blur(14px) brightness(.62) saturate(.8)",







      background: "rgba(10,8,8,.18)" } as React.CSSProperties} />







    <div style={{ position: "absolute", left: W * 0.08, right: W * 0.08, top: H * 0.36 + dy, bottom: H * 0.36 - dy, background: "rgba(0,0,0,.22)",







      borderTop: "1px solid rgba(255,255,255,.14)", borderBottom: "1px solid rgba(255,255,255,.14)" }} />







    <AbsoluteFill style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center",







      padding: `0 ${W * 0.1}px`, transform: `translate(${dx}px, ${dy}px) scale(${0.92 + 0.08 * k})` }}>







      {lines.map((l, i) => {







        const last = i === lines.length - 1 && lines.length > 1;







        return <div key={i} style={{ fontFamily: serif, fontStyle: last && intro ? "italic" : "normal", fontWeight: 700, fontSize: fs, lineHeight: 1.08,







          color: last && intro ? (color || "#FBE3D8") : (color || "#FFFFFF"), textShadow: "0 2px 18px rgba(0,0,0,.55)",







          opacity: clamp((t - 0.08 * i) / 0.25) }}>{l}</div>;







      })}







      {sub && <div style={{ fontFamily: "Be Vietnam Pro", fontWeight: 600, fontSize: u * 0.032 * cardSize, color: "rgba(255,255,255,.82)", marginTop: u * 0.03,







        opacity: clamp((t - 0.35) / 0.3) }}>{sub}</div>}







      {arrows && <div style={{ color: "#FFFFFF", fontSize: u * 0.035, letterSpacing: u * 0.03, marginTop: u * 0.03, opacity: clamp((t - 0.5) / 0.3),







        transform: `translateY(${Math.sin(t * 6) * u * 0.006}px)` }}>↓ ↓ ↓</div>}







    </AbsoluteFill>







    {th.dash && <div style={{ position: "absolute", left: W * 0.06, top: H * 0.022, width: u * 0.05, height: Math.max(2, u * 0.004), background: th.accent }} />}







  </AbsoluteFill>;







};







