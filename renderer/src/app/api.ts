/** Phiên bản giao diện — phải khớp FastAPI(version=…) trong engine/api.py; lệch = engine chưa khởi động lại sau cập nhật. */
export const APP_BUILD = "0.8.7";

export async function api<T = any>(path: string, opts: { method?: string; body?: any; form?: FormData } = {}): Promise<T> {
  const isBodyStr = typeof opts.body === "string";
  const r = await fetch(path, {
    method: opts.method || (opts.body || opts.form ? "POST" : "GET"),
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.form ? opts.form : opts.body ? (isBodyStr ? opts.body : JSON.stringify(opts.body)) : undefined,
  });
  const txt = await r.text();
  let data: any = null;
  try { data = txt ? JSON.parse(txt) : null; } catch { data = txt; }
  if (!r.ok) {
    const msg = r.status === 404 && path.startsWith("/api/") && data?.detail === "Not Found"
      ? "Chức năng này cần khởi động lại app: bấm “Khởi động lại app” ở thanh vàng phía trên (hoặc đóng cửa sổ đen rồi mở lại)."
      : (data && data.detail) || `Lỗi ${r.status}`;
    const e: any = new Error(msg); e.status = r.status; throw e;
  }
  return data as T;
}

export const fmt = (s: number) => {
  if (!isFinite(s)) return "0:00";
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r < 10 ? "0" : ""}${r.toFixed(1)}`;
};
export const fmtShort = (s: number) => { const m = Math.floor(s / 60), r = Math.round(s - m * 60); return `${m}:${String(r).padStart(2, "0")}`; };
export const uid = (p: string) => `${p}_${Math.random().toString(16).slice(2, 8)}`;

export const ASPECTS = [
  { v: "goc", t: "Giữ như gốc", s: "Theo video" },
  { v: "9:16", t: "9:16", s: "TikTok · Reels", w: 1080, h: 1920 },
  { v: "16:9", t: "16:9", s: "YouTube", w: 1920, h: 1080 },
  { v: "1:1", t: "1:1", s: "Feed vuông", w: 1080, h: 1080 },
  { v: "4:5", t: "4:5", s: "Feed FB/IG", w: 1080, h: 1350 },
  { v: "3:4", t: "3:4", s: "Feed dọc", w: 1080, h: 1440 },
  { v: "custom", t: "Tùy chỉnh", s: "Nhập kích thước" },
];
export const FILLS = [{ v: "crop", t: "Cắt, bám mặt" }, { v: "fit_blur", t: "Nền mờ" }, { v: "fit_color", t: "Nền màu" }];

export function dims(aspect: string, src: { width: number; height: number }, custom?: { w: number; h: number }) {
  const a = ASPECTS.find((x) => x.v === aspect);
  if (aspect === "custom" && custom) return { w: Math.round(custom.w / 2) * 2, h: Math.round(custom.h / 2) * 2 };
  if (a && a.w) return { w: a.w, h: a.h! };
  const sc = Math.min(1, 1920 / Math.max(src.width, src.height));
  return { w: Math.round((src.width * sc) / 2) * 2, h: Math.round((src.height * sc) / 2) * 2 };
}
