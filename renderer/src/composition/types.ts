// EditPlan — đúng cấu trúc CLAUDE.md mục 5 (thời gian theo video GỐC, giây)
export type Word = { id: number; w: string; s: number; e: number; p?: number; del?: boolean; eos?: boolean };
export type TextItem = {
  id: string; start: number; end: number; text: string; effect: string; sfx?: string | null;
  color?: string; size?: number; x?: number; y?: number; locked?: boolean;
  font?: string; weight?: number | string; italic?: boolean;
  /** Tạm ẩn phần tử (Mike Editor style) */
  hidden?: boolean;
  cutout_url?: string | null;
  /** Thứ tự tầng lớp hiển thị (Z-Index): số càng lớn càng đè lên trên (mặc định: chữ 30, hook 40) */
  z_index?: number;
  /** Căn lề chữ / nội dung hoạt ảnh */
  align?: "left" | "center" | "right";
  /** Hệ số khoảng cách giữa các khối / dòng / mục (mặc định 1.0) */
  gap?: number;
  /** Hệ số khoảng cách giữa tiêu đề và nội dung (mặc định 1.0) */
  title_gap?: number;
  /** Chỉ số dòng phụ trong làn đa tầng (multi-row lane) */
  row?: number;
  /** Dữ liệu chi tiết cho hoạt ảnh toàn màn hình */
  data?: any;
};
export type VideoFx = { id: string; at: number; dur: number; effect: string; sfx?: string | null; locked?: boolean; z_index?: number; row?: number };
export type Transition = { id: string; at: number; effect: string; sfx?: string | null; locked?: boolean; row?: number };
export type ImageItem = {
  id: string; start: number; end: number; source?: string; query_or_prompt?: string; aspect?: string;
  file?: string | null; url?: string | null; files?: string[]; layout: string; anim?: string;
  sfx?: string | null; x?: number; y?: number; w?: number; label?: boolean; locked?: boolean;
  /** Chỉ số dòng phụ trong làn đa tầng (multi-row lane) */
  row?: number;
  /** Tạm ẩn phần tử (Mike Editor style) */
  hidden?: boolean;
  /** Thứ tự tầng lớp hiển thị (Z-Index): số càng lớn càng đè lên trên (mặc định: ảnh 10, đè phụ đề 25, đè chữ 45) */
  z_index?: number;
  /** Thẻ chỉ dẫn có đường kẻ hướng vào chủ thể (Leader Line Callout Card) */
  leader_line?: {
    enabled?: boolean;
    target_x?: number;
    target_y?: number;
    style?: "curved" | "straight" | "corner";
    color?: string;
  };
  /** video chèn (B-roll): url = bản xem VP9 trong app, src_url = file gốc để xuất */ video?: boolean; src_url?: string | null;
  /** xuất: bản H.264 của video chèn */ render_url?: string;
  /** Căn chỉnh ảnh/video bên trong khung (Crop / Pan / Zoom trong khung) */
  crop?: {
    x?: number; // 0% đến 100% (mặc định 50%)
    y?: number; // 0% đến 100% (mặc định 50%, số nhỏ dịch lên trên lấy đầu/mặt, số lớn dịch xuống)
    zoom?: number; // 1.0 đến 3.0 (mặc định 1.0)
    fit?: "cover" | "contain"; // "cover" (lấp đầy khung) hoặc "contain" (vừa vặn trọn ảnh)
  };
  /** thẻ minh họa tự vẽ (không cần ảnh): biểu tượng + cụm từ khóa */ card?: { icon: string; text: string; color?: string } | null;
  /** Chuyển động Ken Burns & Keyframe (Pan & Zoom, Easing, Focus) */
  motion?: {
    type?: "zoom_in" | "zoom_out" | "pan_left" | "pan_right" | "pan_up" | "pan_down" | "diagonal" | "custom";
    focus?: [number, number];
    zoom_start?: number;
    zoom_end?: number;
    pan_x?: number;
    pan_y?: number;
    easing?: "cubic" | "quad" | "linear" | "spring";
    rotate?: number;
  };
  keyframes?: Array<{
    t: number;
    scale?: number;
    x?: number;
    y?: number;
    opacity?: number;
    rotation?: number;
  }>;
};
export type SfxItem = { id: string; at: number; code: string; variant?: number; vol?: number; locked?: boolean; from?: string;
  /** độ dài phát (giây, sau cắt). Dài hơn file -> lặp lại */ dur?: number; /** cắt bỏ phần đầu của file (giây) */ off?: number };
export type AudioSettings = {
  video_mute?: boolean;
  video_vol?: number; // 0..100 (%)
  music_mute?: boolean;
  music_vol?: number; // 0..100 (%)
  sfx_mute?: boolean;
  sfx_vol?: number;   // 0..100 (%)
};
export type Plan = {
  version: number; template: string; preset: string;
  rev?: number;
  source: { url: string; proxy_url: string; voice_url: string; width: number; height: number; fps: number; duration: number };
  outputs: { aspect: string; fill: string; width?: number; height?: number }[];
  framing: { centers: { t: number; x: number; y: number }[]; manual: { s: number; e: number; x: number; y: number; zoom?: number }[] };
  cut_zoom: { enabled: boolean; level: number };
  lut: string;
  color_grade?: { saturation?: number; brightness?: number; contrast?: number; warmth?: number };
  face_beauty?: { enabled?: boolean; smooth?: number; brighten?: number; rosy?: number; clarity?: number };
  audio_settings?: AudioSettings;
  scene_theme?: string;
  /** Thứ tự các dòng/làn trên timeline (dòng trên đè lên dòng dưới) */
  lane_order?: string[];
  words: Word[];
  cuts: [number, number][];
  /** điểm tách (giây gốc) do ✂ cắt tại đầu đọc */
  splits?: number[];
  subtitles: { enabled: boolean; style: string; color: string; accent: string; size: number; y: number; box?: boolean; locked?: boolean; font?: string; weight?: number | string; italic?: boolean; z_index?: number };
  hook: TextItem | null;
  emphasis_text: TextItem[];
  video_effects: VideoFx[];
  images: ImageItem[];
  transitions: Transition[];
  sfx: SfxItem[];
  music: { enabled: boolean; track: string | null; volume: number; ducking: boolean; locked?: boolean;
    /** nhạc chạy từ giây… đến giây… (thời gian sau cắt); bỏ trống = cả video */ from?: number; to?: number };
  /** Ghi chú tổng thể cho AI trước khi dựng video (AutoSocial style) */
  ai_note?: string;
  /** Ghi chú theo từng phân cảnh cho AI (Per-shot AI Notes - Mike Editor style) */
  shot_notes?: Record<string, string>;
  title?: string; caption?: string; hashtags?: string[];
  /** Hinton Reels: thanh tiến trình dưới đáy + nút kêu gọi cuối video */
  progress_bar?: boolean; cta?: { text: string; sec?: number } | null;
  label_illustration?: boolean; image_style?: string;
};
export type CompProps = {
  plan: Plan; width: number; height: number; fill: string; fps: number;
  base: string; useSource: boolean; editor: boolean;
  /** xuất: bản trung gian H.264 của video gốc (engine tạo bằng FFmpeg) -> dựng bằng <Video>, không cần remotion.exe */ renderSrc?: string;
  sfxLib?: Record<string, string[]>;
  sfxDur?: Record<string, number[]>;
  /** Trình sửa: 1 file xem trước liền mạch (hình + giọng đã cắt) khi đã dựng xong cho đúng đoạn cắt hiện tại */
  previewUrl?: string | null;
  /** Trình sửa: video thật làm đồng hồ, Remotion chỉ vẽ lớp phủ */
  nativeClock?: boolean;
};

/**
 * Tính toán thứ tự lớp (z-index) thống nhất cho toàn bộ hệ thống Hinton:
 * - Nguyên tắc: Số càng cao thì càng đè lên trên ("Cái nào ở trên thì cái đấy ở trên").
 * - Nếu người dùng đã gán z_index thủ công thì tôn trọng tuyệt đối giá trị đó.
 * - Mặc định:
 *   + Video nền: 1
 *   + FX / Flash: 15
 *   + Ảnh chèn / B-roll: 10 - row * 2 (Lớp dưới cùng)
 *   + Phụ đề: 20
 *   + Cảnh đồ họa (SceneFx): 30 - row * 2
 *   + Chữ nhấn (EmphasisText): 40 - row * 2
 *   + Hook (Tiêu đề đầu): 45 - row * 2
 *   + Khi người dùng chọn "Đè lên chữ": z_index = 60
 */
export function computeZ(item: any, kind: "image" | "text" | "scene" | "hook" | "subtitles" | "fx"): number {
  if (item && item.z_index !== undefined && item.z_index !== null) {
    return Number(item.z_index);
  }
  const row = Math.max(0, item?.row ?? 0);
  switch (kind) {
    case "image":
      return Math.max(1, 10 - row * 2);
    case "fx":
      return 15;
    case "subtitles":
      return 20;
    case "scene":
      return Math.max(1, 30 - row * 2);
    case "text":
      return Math.max(1, 40 - row * 2);
    case "hook":
      return Math.max(1, 45 - row * 2);
    default:
      return 10;
  }
}
