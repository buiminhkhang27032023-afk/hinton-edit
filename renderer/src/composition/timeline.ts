import type { Plan, Word } from "./types";

export type Keep = { s: number; e: number; off: number }; // off = thời điểm bắt đầu trên video đã cắt

function merge(r: [number, number][]): [number, number][] {
  const a = r.filter(([s, e]) => e - s > 1e-3).map(([s, e]) => [s, e] as [number, number]).sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const [s, e] of a) {
    if (out.length && s <= out[out.length - 1][1] + 1e-3) out[out.length - 1][1] = Math.max(out[out.length - 1][1], e);
    else out.push([s, e]);
  }
  return out;
}

/** Giống engine/plan.py keeps_of: phần bù của cuts + chữ bị xóa. */
export function keepsOf(plan: Plan): Keep[] {
  const dur = plan.source.duration;
  const removed: [number, number][] = [...(plan.cuts || [])];
  for (const w of plan.words || []) {
    if (w.del) removed.push(w.e - w.s > 0.1 ? [w.s + 0.02, w.e - 0.02] : [w.s, w.e]);
  }
  const m = merge(removed);
  const raw: [number, number][] = [];
  let t = 0;
  for (const [s, e] of m) {
    if (s > t + 1e-3 && s - t >= 0.12) raw.push([t, s]);
    t = Math.max(t, e);
  }
  if (dur - t > 1e-3 && dur - t >= 0.12) raw.push([t, dur]);
  // bỏ mẩu "giữ" vụn không có lời (< 1,5 s) — PHẢI khớp keeps_of() ở engine/plan.py (lệch -> bản xem mượt không bao giờ khớp)
  const live = (plan.words || []).filter((w) => !w.del).map((w) => (w.s + w.e) / 2);
  const hasWord = (s: number, e: number) => {
    let lo = 0, hi = live.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (live[mid] < s) lo = mid + 1; else hi = mid; }
    return lo < live.length && live[lo] <= e;
  };
  const keeps: Keep[] = [];
  let off = 0;
  for (const [s, e] of raw) {
    if (live.length && e - s < 1.5 && !hasWord(s, e)) continue;
    keeps.push({ s, e, off }); off += e - s;
  }
  const pts = [...((plan as any).splits || [])].sort((x: number, y: number) => x - y);
  if (!pts.length) return keeps;
  // điểm tách (✂): chia đoạn thành các đoạn liền nhau — phải khớp split_keeps() ở engine/plan.py
  const out: Keep[] = [];
  for (const k of keeps) {
    let cur = k.s;
    for (const p of pts) if (cur + 0.05 < p && p < k.e - 0.05) { out.push({ s: cur, e: p, off: k.off + (cur - k.s) }); cur = p; }
    out.push({ s: cur, e: k.e, off: k.off + (cur - k.s) });
  }
  return out;
}

/** Sửa khoảng [a,b] (giây gốc) thành GIỮ (keep=true: bỏ đoạn cắt + bỏ xóa chữ trong khoảng) hoặc CẮT. Sửa trực tiếp q. */
export function setRange(q: Plan, a: number, b: number, keep: boolean): void {
  if (b - a < 1e-3) return;
  if (keep) {
    const out: [number, number][] = [];
    for (const [cs, ce] of q.cuts || []) {
      if (ce <= a || cs >= b) { out.push([cs, ce]); continue; }
      if (cs < a) out.push([cs, a]);
      if (ce > b) out.push([b, ce]);
    }
    q.cuts = out.filter(([x, y]) => y - x > 0.01);
    for (const w of q.words || []) if (w.del && w.e > a + 0.01 && w.s < b - 0.01) w.del = false;
  } else {
    q.cuts = merge([...(q.cuts || []), [a, b]]) as [number, number][];
  }
}

export function totalOf(keeps: Keep[]): number {
  return keeps.reduce((a, k) => a + (k.e - k.s), 0);
}

/** gốc -> đã cắt; null nếu thời điểm nằm trong đoạn bị cắt */
export function mapT(keeps: Keep[], t: number): number | null {
  for (const k of keeps) if (t >= k.s - 1e-6 && t <= k.e + 1e-6) return k.off + (t - k.s);
  return null;
}

/** gốc -> đã cắt, nếu rơi vào đoạn cắt thì lấy điểm giữ lại kế tiếp */
export function mapTNext(keeps: Keep[], t: number): number | null {
  for (const k of keeps) {
    if (t <= k.e + 1e-6) return k.off + Math.max(0, t - k.s);
  }
  return null;
}

export function mapSpan(keeps: Keep[], s: number, e: number): [number, number] | null {
  let a: number | null = null, b: number | null = null;
  for (const k of keeps) {
    const x = Math.max(s, k.s), y = Math.min(e, k.e);
    if (y > x) { if (a === null) a = k.off + (x - k.s); b = k.off + (y - k.s); }
  }
  return a === null || b === null ? null : [a, b];
}

/** đã cắt -> gốc */
export function unmapT(keeps: Keep[], t: number): number {
  for (const k of keeps) if (t <= k.off + (k.e - k.s) + 1e-6) return k.s + Math.max(0, t - k.off);
  const last = keeps[keeps.length - 1];
  return last ? last.e : 0;
}

export type Chunk = { words: { t: string; s: number; e: number; id: number; cap?: boolean }[]; s: number; e: number };

// Whisper viết HOA chữ đầu câu mới (kể cả giữa dòng: "thì Một trong những cách") -> dùng để ngắt dòng phụ đề theo câu.
// Tên riêng (CRM, TikTok, Facebook, MISA…) cũng viết hoa: chữ tiếng Việt thường có dấu, còn lại tra danh sách chữ không dấu hay gặp.
const VI_MARK = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const VI_PLAIN = new Set(("anh em cho con khi hay trong nhanh tin sinh xanh hoa mua ban theo sao nhau thi tim cao giao nay ngay tay say bay may " +
  "hai ba bao nao vao lam nam gia xe ta no bi ra da ma ai thanh hang tranh sang nhin minh chinh tinh danh doanh can tan mai").split(" "));
const LINKS = new Set("là thì mà và của để như từ cho với rằng nhưng hoặc hay bởi vì nên khi nếu các những một cái".split(" "));
const OPENERS = new Set(("để và thì mà của như từ cho với rằng nhưng hoặc hay bởi vì nên khi nếu có đã đang sẽ không được bị ở trên " +
  "trong là các những một cái này đó chỉ cũng rất").split(" "));
const bare = (w: string) => w.trim().replace(/^["'“”‘’(\[]+|["'“”‘’)\].,!?;:…]+$/g, "");
/** Chữ thường của tiếng Việt bị viết hoa chữ cái đầu (đầu câu) — không phải tên riêng / viết tắt */
export const isCommonCap = (raw: string) => {
  const w = bare(raw);
  if (!w || w[0] === w[0].toLocaleLowerCase("vi") || w.slice(1) !== w.slice(1).toLocaleLowerCase("vi")) return false;
  const low = w.toLocaleLowerCase("vi");
  return VI_MARK.test(low) || VI_PLAIN.has(low);
};
/** Chữ hiện trên phụ đề viết như câu thường: đầu câu viết hoa, giữa câu viết thường, giữ hoa tên riêng / viết tắt */
export const sentenceCase = (raw: string, first: boolean) => {
  const w = raw.trim();
  if (first) return w.charAt(0).toLocaleUpperCase("vi") + w.slice(1);
  return isCommonCap(w) ? w.charAt(0).toLocaleLowerCase("vi") + w.slice(1) : w;
};

const clean =(w: string) => w.trim().replace(/^["'“”‘’(\[]+|["'“”‘’)\].,!?;:…]+$/g, "").toUpperCase();

/** Phụ đề 1–3 chữ mỗi dòng (6.4b-D), theo thời gian đã cắt */
export function subtitleChunks(words: Word[], keeps: Keep[], maxWords = 3, maxChars = 14): Chunk[] {
  const mapped: { t: string; s: number; e: number; id: number; punct: boolean; end: boolean; cap: boolean }[] = [];
  for (const w of words) {
    if (w.del) continue;
    const t = clean(w.w);
    if (!t) continue;
    const sp = mapSpan(keeps, w.s, w.e);
    if (!sp) continue;
    mapped.push({ t, s: sp[0], e: Math.max(sp[1], sp[0] + 0.08), id: w.id, punct: /[.,!?;:…]$/.test(w.w.trim()),
      end: !!w.eos || /[.!?…]$/.test(w.w.trim()), cap: isCommonCap(w.w) });
  }
  // 1) chia thành CÂU: dấu câu / eos / nghỉ > 0,45 s / chữ đầu câu Whisper viết hoa. Whisper hay viết hoa nhầm giữa câu
  //    ("Dẫn đến là Thất thoát data", "Thì Một trong những cách") -> chữ hoa chỉ tính là đầu câu khi câu đang dở đã có
  //    ≥ 3 chữ và không dừng ở chữ nối (là, thì, mà, và, của, để…)
  const sents: (typeof mapped)[] = [];
  let cur: typeof mapped = [];
  for (const w of mapped) {
    const last = cur[cur.length - 1];
    const gap = last && w.s - last.e > 0.45;
    const capBreak = last && w.cap && cur.length >= 3 && !LINKS.has(bare(last.t).toLocaleLowerCase("vi"));
    if (last && (gap || last.end || capBreak)) { sents.push(cur); cur = []; }
    w.cap = !cur.length;
    cur.push(w);
  }
  if (cur.length) sents.push(cur);
  // 2) mỗi câu chia ĐỀU thành các dòng (không để dòng cuối còn 1 chữ lẻ "này", "mềm"); ngắt thêm sau dấu phẩy
  const chunks: Chunk[] = [];
  for (const sw of sents) {
    const parts: (typeof mapped)[] = [[]];
    for (const w of sw) { parts[parts.length - 1].push(w); if (w.punct && w !== sw[sw.length - 1]) parts.push([]); }
    for (const part of parts.filter((x) => x.length)) {
      const chars = part.map((x) => x.t).join(" ").length;
      const n = Math.max(Math.ceil(part.length / maxWords), Math.ceil(chars / maxChars));
      const per = chars / n;
      // xuống dòng ưu tiên TRƯỚC chữ mở cụm (để, và, thì, có, đã…) -> ít tách đôi từ ghép ("kết | nối", "quản | lý")
      const opener = (i: number) => i < part.length && OPENERS.has(bare(part[i].t).toLocaleLowerCase("vi"));
      let start = 0, done = 0, i = 0, acc = 0;
      while (i < part.length) {
        acc += part[i].t.length + 1;
        const len = i - start + 1, left = part.length - i - 1;
        if (left >= 2 && done < n - 1 && (acc >= per || len >= maxWords)) {
          let cut = i;                                        // cắt SAU chữ i
          if (!opener(i + 1)) {
            if (opener(i + 2) && len + 1 <= maxWords + 1 && left >= 3) cut = i + 1;
            else if (opener(i) && len >= 3) cut = i - 1;
          }
          chunks.push(toChunk(part.slice(start, cut + 1)));
          start = cut + 1; i = cut; acc = 0; done++;
          for (let k = start; k <= i; k++) acc += part[k].t.length + 1;
        }
        i++;
      }
      if (start < part.length) chunks.push(toChunk(part.slice(start)));
    }
  }
  for (let i = 0; i < chunks.length; i++) {
    const nx = i + 1 < chunks.length ? chunks[i + 1].s : chunks[i].e + 0.6;
    let end = Math.min(chunks[i].e + 0.25, nx);
    if (nx - end < 0.3) end = nx;
    chunks[i].e = end;
  }
  return chunks;
}
function toChunk(ws: { t: string; s: number; e: number; id: number; cap?: boolean }[]): Chunk {
  return { words: ws.map(({ t, s, e, id, cap }) => ({ t, s, e, id, cap })), s: ws[0].s, e: ws[ws.length - 1].e };
}

/** Tâm khung (mặt) cho 1 đoạn giữ lại: ưu tiên khung chỉnh tay, rồi trung vị điểm mặt */
export function centerFor(plan: Plan, k: Keep): { x: number; y: number; zoom: number } {
  const man = (plan.framing?.manual || []).find((m) => m.s <= k.s + 1e-3 && m.e >= k.s);
  if (man) return { x: man.x, y: man.y, zoom: man.zoom ?? 1 };
  const pts = (plan.framing?.centers || []).filter((c) => c.t >= k.s - 0.3 && c.t <= k.e + 0.3);
  const src = pts.length ? pts : plan.framing?.centers || [];
  if (!src.length) return { x: 0.5, y: 0.42, zoom: 1 };
  const med = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  return { x: med(src.map((c) => c.x)), y: med(src.map((c) => c.y)), zoom: 1 };
}

/** Thời điểm người đang nói (để hạ nhạc - ducking), theo thời gian đã cắt */
export function speechSpans(words: Word[], keeps: Keep[]): [number, number][] {
  const sp: [number, number][] = [];
  for (const w of words) {
    if (w.del) continue;
    const m = mapSpan(keeps, w.s, w.e);
    if (!m) continue;
    if (sp.length && m[0] - sp[sp.length - 1][1] < 0.35) sp[sp.length - 1][1] = m[1];
    else sp.push([m[0], m[1]]);
  }
  return sp;
}

export function sfxUrl(base: string, lib: Record<string, string[]> | undefined, code: string, variant: number): string | null {
  const files = lib?.[code];
  if (!files || !files.length) return null;
  return `${base}/assets/sfx/${code}/${files[Math.abs(variant) % files.length]}`;
}

/** Độ dài tự nhiên (giây) của file SFX được chọn cho (code, variant). */
export function sfxNatural(dur: Record<string, number[]> | undefined, code: string, variant: number): number {
  const ds = dur?.[code];
  if (!ds || !ds.length) return 1;
  return ds[Math.abs(variant) % ds.length] || 1;
}

export function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
