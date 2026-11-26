import React, { useEffect, useRef, useState } from "react";

import { hashStr, mapSpan, mapT, mapTNext, setRange, sfxNatural, unmapT, type Keep } from "../composition/timeline";

import { computeZ, type Plan, type Word } from "../composition/types";

import type { Ctx } from "./Editor";

import { api, fmtShort, uid } from "./api";



const DEFAULT_LANES = [

  { key: "video", label: "Video" },

  { key: "broll", label: "Video chèn" },

  { key: "text", label: "Chữ" },

  { key: "scene", label: "Hoạt ảnh" },

  { key: "image", label: "Ảnh" },

  { key: "fx", label: "Hiệu ứng" },

  { key: "tr", label: "Chuyển cảnh" },

  { key: "music", label: "Nhạc" },

  { key: "sfx", label: "SFX" },

];



type DragS = {

  id: string;

  kind: string;

  mode: "move" | "l" | "r";

  x0: number;

  y0: number;

  s0: number;

  e0: number;

  point: boolean;

  lane0: string;

  row0: number;

  curDy?: number;

  targetRow?: number;

  base?: any;

  ks?: number;

  ke?: number;

  lo?: number;

  hi?: number;

} | null;





const WAVEFORM_CACHE = new Map<string, Float32Array>();



const VideoWaveform: React.FC<{

  plan: Plan;

  keep: Keep;

  width: number;

  height: number;

  peaks?: Float32Array;

}> = ({ plan, keep, width, height, peaks }) => {

  const canvasRef = useRef<HTMLCanvasElement>(null);



  useEffect(() => {

    const canvas = canvasRef.current;

    if (!canvas || width < 4) return;

    const ctx = canvas.getContext("2d");

    if (!ctx) return;



    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.floor(width * dpr);

    canvas.height = Math.floor(height * dpr);

    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, width, height);



    const midY = height / 2;

    const barWidth = 2;

    const barGap = 1.5;

    const step = barWidth + barGap;

    const numBars = Math.floor(width / step);

    if (numBars <= 0) return;



    const keepDur = Math.max(0.01, keep.e - keep.s);

    const audioDur = plan.source?.duration || keepDur;



    const grad = ctx.createLinearGradient(0, 0, 0, height);

    grad.addColorStop(0, "rgba(0, 229, 255, 0.75)");

    grad.addColorStop(0.5, "rgba(56, 189, 248, 0.95)");

    grad.addColorStop(1, "rgba(0, 229, 255, 0.75)");

    ctx.fillStyle = grad;



    for (let i = 0; i < numBars; i++) {

      const curT = keep.s + (i / numBars) * keepDur;

      let amp = 0.12;



      if (peaks && peaks.length > 0) {

        const peakIdx = Math.floor((curT / audioDur) * peaks.length);

        if (peakIdx >= 0 && peakIdx < peaks.length) {

          amp = peaks[peakIdx];

        }

      } else if (plan.words && plan.words.length > 0) {

        const isSpeaking = plan.words.some((w: any) => curT >= w.s && curT <= w.e);

        if (isSpeaking) {

          const hash = Math.sin(curT * 45) * 0.22 + Math.cos(curT * 95) * 0.14;

          amp = Math.min(0.95, Math.max(0.35, 0.65 + hash));

        } else {

          amp = 0.06;

        }

      }



      const barH = Math.max(2, amp * (height * 0.8));

      const x = i * step;

      const y = midY - barH / 2;



      ctx.beginPath();

      if ((ctx as any).roundRect) {

        (ctx as any).roundRect(x, y, barWidth, barH, 1);

      } else {

        ctx.rect(x, y, barWidth, barH);

      }

      ctx.fill();

    }

  }, [plan, keep, width, height, peaks]);



  return (

    <canvas

      ref={canvasRef}

      style={{

        position: "absolute",

        left: 0,

        top: 0,

        width: "100%",

        height: "100%",

        pointerEvents: "none",

        opacity: 0.85,

      }}

    />

  );

};



export function clonePlanForDrag(plan: Plan, kind: string, id?: string): { next: Plan; item: any } {
  const next: any = { ...plan };
  if (kind === "subtitles") {
    next.subtitles = { ...plan.subtitles };
    return { next, item: next.subtitles };
  }
  if (kind === "hook") {
    next.hook = plan.hook ? { ...plan.hook } : null;
    return { next, item: next.hook };
  }
  const arr = (plan as any)[kind];
  if (Array.isArray(arr)) {
    const idx = arr.findIndex((x: any) => x.id === id);
    if (idx >= 0) {
      const copyArr = [...arr];
      const copyItem = { ...arr[idx] };
      copyArr[idx] = copyItem;
      next[kind] = copyArr;
      return { next, item: copyItem };
    }
  }
  return { next, item: null };
}


export const Timeline: React.FC<{ ctx: Ctx }> = ({ ctx }) => {

  const { plan, keeps, total, time, seek, sel, select, catalog, highlight, playing, pause, play } = ctx;

  const [snapInfo, setSnapInfo] = useState<{ x: number; label: string } | null>(null);



  const [audioPeaks, setAudioPeaks] = useState<Float32Array | undefined>(() => {

    const audioUrl = plan.source?.voice_url || plan.source?.proxy_url || plan.source?.url;

    return audioUrl ? WAVEFORM_CACHE.get(audioUrl) : undefined;

  });



  useEffect(() => {

    const audioUrl = plan.source?.voice_url || plan.source?.proxy_url || plan.source?.url;

    if (!audioUrl) return;

    if (WAVEFORM_CACHE.has(audioUrl)) {

      setAudioPeaks(WAVEFORM_CACHE.get(audioUrl));

      return;

    }



    let cancelled = false;

    (async () => {

      try {

        const res = await fetch(audioUrl);

        if (!res.ok) return;

        const arrayBuffer = await res.arrayBuffer();

        if (cancelled) return;



        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();

        const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

        audioCtx.close();



        if (cancelled) return;



        const rawData = audioBuffer.getChannelData(0);

        const sampleRate = 100;

        const totalPeaks = Math.floor(audioBuffer.duration * sampleRate);

        if (totalPeaks <= 0) return;

        const blockSize = Math.floor(rawData.length / totalPeaks);

        const peaks = new Float32Array(totalPeaks);



        for (let i = 0; i < totalPeaks; i++) {

          const start = i * blockSize;

          let sum = 0;

          for (let j = 0; j < blockSize; j++) {

            sum += Math.abs(rawData[start + j] || 0);

          }

          peaks[i] = Math.min(1, (sum / blockSize) * 4.2);

        }



        WAVEFORM_CACHE.set(audioUrl, peaks);

        if (!cancelled) setAudioPeaks(peaks);

      } catch (err) {

        // Fallback to word-based waveform

      }

    })();



    return () => { cancelled = true; };

  }, [plan.source?.voice_url, plan.source?.proxy_url, plan.source?.url]);



  const snapTimelineT = (rawT: number): { t: number; label?: string } => {

    const pixelThreshold = 7;

    const tThreshold = pixelThreshold / Math.max(10, ppsRef.current);



    // 1. Mép các đoạn cắt video (Keep boundaries)

    for (const k of keeps) {

      if (Math.abs(rawT - k.off) <= tThreshold) return { t: k.off, label: "Đầu đoạn cắt" };

      const kEnd = k.off + (k.e - k.s);

      if (Math.abs(rawT - kEnd) <= tThreshold) return { t: kEnd, label: "Đuôi đoạn cắt" };

    }



    // 2. Nam châm từ ngữ (Word boundaries)

    if (plan.words && plan.words.length > 0) {

      for (const w of plan.words) {

        const wtS = mapT(keeps, w.s);

        if (wtS !== null && Math.abs(rawT - wtS) <= tThreshold) {

          return { t: wtS, label: `Từ: "${w.w}"` };

        }

        const wtE = mapT(keeps, w.e);

        if (wtE !== null && Math.abs(rawT - wtE) <= tThreshold) {

          return { t: wtE, label: `Hết từ: "${w.w}"` };

        }

      }

    }

    return { t: rawT };

  };



  const [pps, setPps] = useState(60); // pixel mỗi giây



  // Các làn cố định chuẩn studio (Video -> Chữ -> Hoạt ảnh -> Ảnh -> Hiệu ứng -> Chuyển cảnh -> Nhạc -> SFX)

  const LANES = DEFAULT_LANES;

  const [dragState, setDragState] = useState<{ id: string; dt: number; dy: number; targetRow?: number } | null>(null);

  const [dragOverLane, setDragOverLane] = useState<string | null>(null);

  const [dragOverTime, setDragOverTime] = useState<number | null>(null);

  const body = useRef<HTMLDivElement>(null);

  const scrollAreaRef = useRef<HTMLDivElement>(null);




  const drag = useRef<DragS>(null);
  const tlRaf = useRef<number | null>(null);
  const pendingTlMove = useRef<{ clientX: number; clientY: number } | null>(null);

  const scrubbing = useRef(false);   // đang kéo trên thước thời gian

  const wasPlayingRef = useRef(false);



  const startScrub = (e: React.PointerEvent) => {

    e.preventDefault();

    e.stopPropagation();



    // 1. Nhớ trạng thái trước khi kéo: nếu đang phát -> tạm dừng ngay!

    const wasPlaying = !!playing;

    wasPlayingRef.current = wasPlaying;

    if (wasPlaying) {

      if (pause) pause();

      else window.dispatchEvent(new CustomEvent("hinton-pause"));

    }

    scrubbing.current = true;



    // 2. Nhảy đầu đọc tới vị trí chuột ngay lập tức (kèm nam châm từ vựng)

    const rawTargetT = toT(e.clientX);

    const snapT = snapTimelineT(rawTargetT);

    seek(snapT.t);

    const targetX = snapT.t * ppsRef.current;

    if (phRef.current) {

      phRef.current.style.transform = `translateX(${targetX}px)`;

    }

    setSnapInfo(snapT.label ? { x: targetX, label: snapT.label } : null);



    // 3. Kéo theo chuột mượt mà

    const onMove = (ev: PointerEvent) => {

      const rawCurT = toT(ev.clientX);

      const curSnap = snapTimelineT(rawCurT);

      seek(curSnap.t);

      const curX = curSnap.t * ppsRef.current;

      if (phRef.current) {

        phRef.current.style.transform = `translateX(${curX}px)`;

      }

      setSnapInfo(curSnap.label ? { x: curX, label: curSnap.label } : null);

    };



    // 4. Khi buông chuột: xóa vạch nam châm, tiếp tục phát nếu trước đó đang chạy

    const onUp = () => {

      scrubbing.current = false;

      setSnapInfo(null);

      window.removeEventListener("pointermove", onMove);

      window.removeEventListener("pointerup", onUp);

      if (wasPlayingRef.current) {

        if (play) play();

        else window.dispatchEvent(new CustomEvent("hinton-play"));

      }

    };



    window.addEventListener("pointermove", onMove);

    window.addEventListener("pointerup", onUp);

  };

  const W = Math.max(600, total * pps + 80);

  const X = (t: number) => t * pps;

  // Vạch đầu đọc: cập nhật thẳng vào DOM mỗi khung hình (60 fps) -> chạy mượt, không nhảy cóc

  const phRef = React.useRef<HTMLDivElement>(null);

  const ppsRef = React.useRef(pps); ppsRef.current = pps;

  // Thanh thời gian ĐUỔI THEO đầu đọc: chạm ~92% bề ngang (hoặc ra ngoài vùng đang thấy) -> lật trang, đầu đọc về ~8%.

  // Không tự cuộn khi đang kéo khối / kéo thước (kẻo giật dưới tay).

  // Thanh thời gian ĐUỔI THEO đầu đọc: chỉ tự cuộn khi ĐANG PHÁT (playing).

  // Khi tạm dừng hoặc soi timeline: không tự cuộn đè vị trí nhìn của người dùng!

  const follow = (x: number) => {

    const b = body.current;

    if (!b || drag.current || scrubbing.current || !playing) return;

    const w = b.clientWidth;

    if (x > b.scrollLeft + w * 0.92 || x < b.scrollLeft) b.scrollLeft = Math.max(0, x - w * 0.08);

  };

  React.useEffect(() => {

    if (playing) follow(time * pps);

  }, [time, playing]);

  React.useEffect(() => {

    const on = (e: any) => {

      if (scrubbing.current) return; // Đang kéo đầu đọc: không để frame-update đè vị trí tay người dùng!

      const x = e.detail * ppsRef.current;

      const el = phRef.current; if (el) el.style.transform = `translateX(${x}px)`;

      follow(x);

    };

    window.addEventListener("hinton-t", on);

    return () => window.removeEventListener("hinton-t", on);

  }, []);



  const toT = (clientX: number) => {

    const r = body.current!.getBoundingClientRect();

    return Math.max(0, Math.min(total, (clientX - r.left + body.current!.scrollLeft - 0) / pps));

  };



  const items: { id: string; kind: string; lane: string; s: number; e: number; label: string; point?: boolean; locked?: boolean; color: string; z_index?: number; row?: number }[] = [];

  const span = (s: number, e: number) => mapSpan(keeps, s, e);

  if (plan.hook) { const m = span(plan.hook.start, plan.hook.end); m && items.push({ id: plan.hook.id, kind: "hook", lane: "text", s: m[0], e: m[1], label: "HOOK · " + plan.hook.text, locked: plan.hook.locked, color: "hook", z_index: plan.hook.z_index, row: plan.hook.row }); }

  for (const it of plan.emphasis_text) { const m = span(it.start, it.end); m && items.push({ id: it.id, kind: "emphasis_text", lane: it.effect?.startsWith("scene_") ? "scene" : "text", s: m[0], e: m[1], label: it.text, locked: it.locked, color: it.effect?.startsWith("scene_") ? "scene" : "text", z_index: (it as any).z_index, row: (it as any).row }); }

  for (const it of plan.images) {

    const isVid = !!(it as any).video;

    const m = span(it.start, it.end);

    const rawLabel = catalog?.image_layouts?.[it.layout] || it.layout;

    const label = isVid ? (it.layout === "broll_full" ? "Video toàn màn hình" : rawLabel) : rawLabel;

    m && items.push({

      id: it.id,

      kind: "images",

      lane: isVid ? "broll" : "image",

      s: m[0],

      e: m[1],

      label: (isVid ? "🎬 " : "") + label,

      locked: it.locked,

      color: isVid ? "video" : "image",

      z_index: it.z_index,

      row: it.row

    });

  }

  for (const it of plan.video_effects) { const a = mapTNext(keeps, it.at); a !== null && items.push({ id: it.id, kind: "video_effects", lane: "fx", s: a, e: a + it.dur, label: catalog?.video_effects?.[it.effect] || it.effect, locked: it.locked, color: "fx", z_index: it.z_index, row: it.row }); }

  for (const it of plan.transitions) { const a = mapTNext(keeps, it.at); a !== null && items.push({ id: it.id, kind: "transitions", lane: "tr", s: a, e: a + 0.3, label: "⇄ " + (catalog?.transitions?.[it.effect] || it.effect), point: true, locked: it.locked, color: "tr" }); }

  const natOf = (it: any) => sfxNatural(catalog?.sfx_dur, it.code, hashStr(it.id + (it.variant ?? "")));

  for (const it of plan.sfx) {

    const a = mapTNext(keeps, it.at);

    if (a === null) continue;

    const len = it.dur ?? Math.max(0.05, natOf(it) - (it.off ?? 0));

    items.push({ id: it.id, kind: "sfx", lane: "sfx", s: a, e: Math.min(total, a + len), locked: it.locked, color: "sfx",

      row: (it as any).row, z_index: (it as any).z_index,

      label: "♪ " + ((catalog?.sfx_user || []).find((u: any) => u.code === it.code)?.name || it.code) + (it.dur && it.dur > natOf(it) - (it.off ?? 0) + 0.05 ? " ⟳" : "") });

  }

  // SFX gắn theo phần tử: chỉ hiện dấu chấm

  const attached: { t: number; code: string; id: string }[] = [];

  for (const k of ["emphasis_text", "images", "video_effects", "transitions"] as const) for (const it of (plan as any)[k]) if (it.sfx) {

    const a = mapTNext(keeps, it.start ?? it.at); a !== null && attached.push({ t: a, code: it.sfx, id: it.id });

  }

  if (plan.hook?.sfx) { const a = mapTNext(keeps, plan.hook.start); a !== null && attached.push({ t: a, code: plan.hook.sfx, id: plan.hook.id }); }



  // Tự động xếp tầng cho các khối bị đè lên nhau trong cùng một làn:

  // Khối nào trùng thời gian sẽ tự động chuyển xuống dòng dưới (subRow)

  const ROW_H = 24;

  const ROW_GAP = 3;



  // Layout ổn định: trong lúc đang kéo thả khối bằng chuột thì giữ nguyên số tầng và chiều cao các làn,

  // tuyệt đối không co giãn / nhảy số tầng liên tục làm giật nảy màn hình ("nhảy lung tung").

  const layoutCache = useRef<Record<string, { assigned: Map<string, number>; numRows: number; laneHeight: number }>>({});



  const laneLayouts: Record<string, { assigned: Map<string, number>; numRows: number; laneHeight: number }> = {};

  for (const l of LANES) {

    const laneItems = items.filter((it) => it.lane === l.key);

    // Hỗ trợ chia tầng (multi-row) cho tất cả các làn có nhiều khối chồng chéo

    const canMultiRow = l.key === "text" || l.key === "image" || l.key === "scene" || l.key === "fx" || l.key === "broll" || l.key === "sfx";



    if (!canMultiRow || laneItems.length <= 1) {

      const assigned = new Map<string, number>();

      for (const it of laneItems) assigned.set(it.id, it.row ?? 0);

      const maxR = laneItems.length ? Math.max(1, ...laneItems.map((it) => (it.row ?? 0) + 1)) : 1;

      const calcH = maxR * ROW_H + (maxR + 1) * ROW_GAP;

      const prevH = layoutCache.current[l.key]?.laneHeight ?? calcH;

      laneLayouts[l.key] = { assigned, numRows: maxR, laneHeight: drag.current ? Math.max(prevH, calcH) : calcH };

      continue;

    }



    // Sắp xếp các khối theo ưu tiên:

    // 1. Nếu người dùng chọn row (it.row): số row nhỏ hơn (Row 0) được ưu tiên xếp trước

    // 2. z_index cao hơn (lớp nằm trên) được ưu tiên xếp trước

    // 3. Thời gian bắt đầu sớm hơn

    const sorted = [...laneItems].sort((a, b) => {

      const ra = a.row !== undefined ? a.row : 999;

      const rb = b.row !== undefined ? b.row : 999;

      if (ra !== rb) return ra - rb;

      const za = a.z_index ?? (a.kind === "hook" ? 35 : 30);

      const zb = b.z_index ?? (b.kind === "hook" ? 35 : 30);

      if (za !== zb) return zb - za;

      return a.s - b.s || (b.e - b.s) - (a.e - a.s);

    });



    const rowsIntervals: { s: number; e: number }[][] = [];

    const assigned = new Map<string, number>();



    // Bất kỳ giao nhau nào > 2ms (0.002s) đều coi là trùng thời gian -> BẮT BUỘC xuống tầng khác, KHÔNG BAO GIỜ đè lên nhau!

    const canFit = (rowIdx: number, s: number, e: number) => {

      if (rowIdx >= rowsIntervals.length) return true;

      for (const inv of rowsIntervals[rowIdx]) {

        if (Math.max(s, inv.s) < Math.min(e, inv.e) - 0.002) return false;

      }

      return true;

    };



    for (const it of sorted) {

      let placedRow = -1;

      const prefRow = it.row;

      if (prefRow !== undefined && prefRow >= 0 && canFit(prefRow, it.s, it.e)) {

        placedRow = prefRow;

      }

      if (placedRow === -1) {

        for (let r = 0; ; r++) {

          if (canFit(r, it.s, it.e)) {

            placedRow = r;

            break;

          }

        }

      }



      while (rowsIntervals.length <= placedRow) rowsIntervals.push([]);

      rowsIntervals[placedRow].push({ s: it.s, e: it.e });

      assigned.set(it.id, placedRow);

    }

    const numRows = Math.max(1, rowsIntervals.length);

    const calcH = numRows * ROW_H + (numRows + 1) * ROW_GAP;

    // Khi đang kéo: chiều cao làn không bao giờ thu nhỏ làm giật màn hình, chỉ mở rộng thêm nếu cần

    const prevH = layoutCache.current[l.key]?.laneHeight ?? calcH;

    const finalH = drag.current ? Math.max(prevH, calcH) : calcH;

    laneLayouts[l.key] = { assigned, numRows: Math.max(numRows, Math.round((finalH - ROW_GAP) / (ROW_H + ROW_GAP))), laneHeight: finalH };

  }



  if (!drag.current) {

    layoutCache.current = laneLayouts;

  }



  // ---- kéo thả khối

  const down = (e: React.PointerEvent, it: (typeof items)[number], mode: "move" | "l" | "r") => {

    e.stopPropagation();

    select(it.kind === "music" ? { kind: "music" } : { kind: it.kind, id: it.id });

    const r0 = laneLayouts[it.lane]?.assigned.get(it.id) ?? 0;

    drag.current = {

      id: it.id,

      kind: it.kind,

      mode,

      x0: e.clientX,

      y0: e.clientY,

      s0: it.s,

      e0: it.e,

      point: !!it.point,

      lane0: it.lane,

      row0: r0,

      curDy: 0,

      targetRow: r0,

    };

    setDragState({ id: it.id, dt: 0, dy: 0, targetRow: r0 });

    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch {}



    const onWinMove = (ev: PointerEvent) => {

      move(ev as any);

    };

    const onWinUp = (ev: PointerEvent) => {

      window.removeEventListener("pointermove", onWinMove);

      window.removeEventListener("pointerup", onWinUp);

      window.removeEventListener("pointercancel", onWinUp);

      up();

    };

    window.addEventListener("pointermove", onWinMove);

    window.addEventListener("pointerup", onWinUp);

    window.addEventListener("pointercancel", onWinUp);

  };

  // ---- kéo 2 mép đoạn video (thời gian gốc): mép phải = dài ra / ngắn lại, mép trái = cắt bớt đầu đoạn

  const downKeep = (e: React.PointerEvent, i: number, mode: "l" | "r") => {

    e.stopPropagation();

    select({ kind: "keep", id: String(i) });

    const k = keeps[i];

    drag.current = { id: String(i), kind: "keep", mode, x0: e.clientX, y0: e.clientY, lane0: "video", row0: 0, s0: k.off, e0: k.off + (k.e - k.s), point: false,

      base: structuredClone(plan), ks: k.s, ke: k.e, lo: i > 0 ? keeps[i - 1].e : 0, hi: i < keeps.length - 1 ? keeps[i + 1].s : plan.source.duration };

    (e.target as HTMLElement).setPointerCapture(e.pointerId);

  };

  const processTimelineMove = (clientX: number, clientY: number) => {
    const d = drag.current; if (!d) return;
    const dt = (clientX - d.x0) / pps;
    const dy = clientY - (d.y0 ?? clientY);
    d.curDy = dy;
    if (d.kind === "keep") {
      const q: any = structuredClone(d.base);
      const r3k = (v: number) => Math.round(v * 1000) / 1000;
      if (d.mode === "r") {
        const ne = r3k(Math.max(d.ks! + 0.15, Math.min(d.hi!, d.ke! + dt)));
        if (ne < d.ke!) setRange(q, ne, d.ke!, false); else setRange(q, d.ke!, ne, true);
      } else {
        const ns = r3k(Math.max(d.lo!, Math.min(d.ke! - 0.15, d.ks! + dt)));
        if (ns > d.ks!) setRange(q, d.ks!, ns, false); else setRange(q, ns, d.ks!, true);
      }
      ctx.set(q, { coalesce: `keep-${d.id}-${d.mode}` });
      return;
    }

    let s = d.s0, en = d.e0;
    if (d.mode === "move") {
      s = Math.max(0, Math.min(total - 0.1, d.s0 + dt));
      en = s + (d.e0 - d.s0);
      const layout = laneLayouts[d.lane0] || { numRows: 1 };
      const rowDelta = Math.round(dy / (ROW_H + ROW_GAP));
      const maxTargetRow = Math.max(layout.numRows, d.row0 + 1);
      const targetRow = Math.max(0, Math.min(maxTargetRow, d.row0 + rowDelta));
      d.targetRow = targetRow;
      const minY = -d.row0 * (ROW_H + ROW_GAP);
      const maxY = (maxTargetRow - d.row0) * (ROW_H + ROW_GAP);
      const clampedDy = Math.max(minY, Math.min(maxY, dy));
      d.curDy = clampedDy;
      setDragState({ id: d.id, dt, dy: clampedDy, targetRow });
    }
    else if (d.mode === "l") s = Math.max(0, Math.min(d.e0 - 0.05, d.s0 + dt));
    else en = Math.max(d.s0 + 0.05, Math.min(total, d.e0 + dt));

    const { next: q, item: it } = clonePlanForDrag(plan, d.kind, d.id);
    if (!q) return;
    const r3m = (v: number) => Math.round(v * 1000) / 1000;
    if (d.kind === "music") {
      q.music = { ...plan.music };
      if (d.mode === "move") { q.music.from = r3m(s); q.music.to = r3m(Math.min(total, en)); }
      else if (d.mode === "l") q.music.from = r3m(s);
      else q.music.to = r3m(en);
      ctx.set(q, { lock: "music", coalesce: `tl-music-${d.mode}` });
      return;
    }
    if (!it) return;
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    if (d.kind === "sfx") {
      if (d.mode === "l") it.off = r3(Math.max(0, (it.off ?? 0) + (s - d.s0)));
      it.at = r3(unmapT(keeps, s));
      if (d.mode !== "move") it.dur = r3(Math.max(0.05, en - s));
    } else if ("start" in it) { it.start = r3(unmapT(keeps, s)); it.end = r3(unmapT(keeps, Math.min(total, en))); }
    else { it.at = r3(unmapT(keeps, s)); if (d.kind === "video_effects") it.dur = r3(Math.max(0.1, en - s)); }
    ctx.set(q, { lock: d.id, coalesce: `tl-${d.id}-${d.mode}` });
  };

  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    pendingTlMove.current = { clientX: e.clientX, clientY: e.clientY };
    if (tlRaf.current == null) {
      tlRaf.current = requestAnimationFrame(() => {
        tlRaf.current = null;
        if (drag.current && pendingTlMove.current) {
          processTimelineMove(pendingTlMove.current.clientX, pendingTlMove.current.clientY);
        }
      });
    }
  };

  const up = () => {
    if (tlRaf.current != null) {
      cancelAnimationFrame(tlRaf.current);
      tlRaf.current = null;
    }

    const d = drag.current;

    if (!d) return;

    try {

      const q: any = structuredClone(plan);

      const span = (s: number, e: number) => mapSpan(keeps, s, e);



      // Thu thập toàn bộ item trong lane d.lane0 từ q để phân bổ tầng triệt để, không đè nhau

      type LaneEntry = { item: any; kind: string; s: number; e: number };

      const laneEntries: LaneEntry[] = [];



      if (d.lane0 === "text") {

        if (q.hook) {

          const m = span(q.hook.start, q.hook.end);

          if (m) laneEntries.push({ item: q.hook, kind: "hook", s: m[0], e: m[1] });

        }

        for (const it of q.emphasis_text || []) {

          if (!it.effect?.startsWith("scene_")) {

            const m = span(it.start, it.end);

            if (m) laneEntries.push({ item: it, kind: "emphasis_text", s: m[0], e: m[1] });

          }

        }

      } else if (d.lane0 === "scene") {

        for (const it of q.emphasis_text || []) {

          if (it.effect?.startsWith("scene_")) {

            const m = span(it.start, it.end);

            if (m) laneEntries.push({ item: it, kind: "emphasis_text", s: m[0], e: m[1] });

          }

        }

      } else if (d.lane0 === "image") {

        for (const it of q.images || []) {

          if (!it.video) {

            const m = span(it.start, it.end);

            if (m) laneEntries.push({ item: it, kind: "images", s: m[0], e: m[1] });

          }

        }

      } else if (d.lane0 === "broll") {

        for (const it of q.images || []) {

          if (it.video) {

            const m = span(it.start, it.end);

            if (m) laneEntries.push({ item: it, kind: "images", s: m[0], e: m[1] });

          }

        }

      } else if (d.lane0 === "fx") {

        for (const it of q.video_effects || []) {

          const a = mapTNext(keeps, it.at);

          if (a !== null) laneEntries.push({ item: it, kind: "video_effects", s: a, e: a + (it.dur || 1.2) });

        }

      } else if (d.lane0 === "sfx") {

        const natOf = (it: any) => sfxNatural(catalog?.sfx_dur, it.code, hashStr(it.id + (it.variant ?? "")));

        for (const it of q.sfx || []) {

          const a = mapTNext(keeps, it.at);

          if (a !== null) {

            const len = it.dur ?? Math.max(0.05, natOf(it) - (it.off ?? 0));

            laneEntries.push({ item: it, kind: "sfx", s: a, e: a + len });

          }

        }

      }



      if (laneEntries.length > 0) {

        const targetRow = d.targetRow !== undefined ? d.targetRow : d.row0;



        // Ưu tiên khối vừa kéo thả đặt đúng targetRow, các khối khác giữ nguyên row nếu không đè

        const sorted = [...laneEntries].sort((a, b) => {

          if (a.item.id === d.id) return -1;

          if (b.item.id === d.id) return 1;

          const ra = a.item.row !== undefined ? a.item.row : 999;

          const rb = b.item.row !== undefined ? b.item.row : 999;

          if (ra !== rb) return ra - rb;

          return a.s - b.s;

        });



        const rowsIntervals: { s: number; e: number }[][] = [];

        const canFit = (rowIdx: number, s: number, e: number) => {

          if (rowIdx >= rowsIntervals.length) return true;

          for (const inv of rowsIntervals[rowIdx]) {

            if (Math.max(s, inv.s) < Math.min(e, inv.e) - 0.002) return false;

          }

          return true;

        };



        for (const entry of sorted) {

          const pref = entry.item.id === d.id ? targetRow : (entry.item.row ?? 0);

          let assigned = -1;

          if (canFit(pref, entry.s, entry.e)) {

            assigned = pref;

          } else {

            for (let r = 0; ; r++) {

              if (canFit(r, entry.s, entry.e)) {

                assigned = r;

                break;

              }

            }

          }

          while (rowsIntervals.length <= assigned) rowsIntervals.push([]);

          rowsIntervals[assigned].push({ s: entry.s, e: entry.e });

          entry.item.row = assigned;



          // Cập nhật z_index theo tầng (dòng trên = lớp trên)

          if (d.lane0 !== "sfx") {

            const zKind = entry.kind === "hook" ? "hook" : (entry.kind === "emphasis_text" ? (entry.item.effect?.startsWith("scene_") ? "scene" : "text") : (entry.kind === "images" ? "image" : "fx"));

            entry.item.z_index = computeZ(entry.item, zKind as any);

          }

        }

      }

      ctx.set(q);

    } catch (err) {

      console.error("Lỗi hoàn tất kéo thả thanh thời gian:", err);

    } finally {

      // Đảm bảo TUYỆT ĐỐI luôn giải phóng chuột, không bao giờ bị dính chuột

      drag.current = null;

      setDragState(null);

    }

  };



  // ---- thả từ thư viện hoặc file ngoài vào thanh thời gian

  const onDrop = (e: React.DragEvent, lane: string) => {

    e.preventDefault();

    setDragOverLane(null);

    setDragOverTime(null);



    // Kéo thả file trực tiếp từ máy tính vào

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {

      const file = e.dataTransfer.files[0];

      const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|mkv|webm)$/i.test(file.name);

      const isAudio = file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name);

      const isImg = file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);

      const tlT = toT(e.clientX);

      const at = unmapT(keeps, tlT);



      if (isVideo) {

        const fd = new FormData(); fd.append("file", file);

        api(`/api/projects/${ctx.pid}/videos`, { form: fd }).then((r) => {

          window.dispatchEvent(new CustomEvent("hinton-add", { detail: { type: "image", video: true, layout: "broll_full", url: r.url, src_url: r.src_url, duration: r.duration, source: "user", at, seekT: tlT, lane: "broll" } }));

        }).catch((err) => alert("Lỗi tải video: " + err.message));

        return;

      } else if (isAudio) {

        const fd = new FormData(); fd.append("file", file);

        api("/api/music/upload", { form: fd }).then((r) => {

          window.dispatchEvent(new CustomEvent("hinton-add", { detail: { type: "music", track: r.track, at, seekT: tlT } }));

        }).catch((err) => alert("Lỗi tải nhạc: " + err.message));

        return;

      } else if (isImg) {

        const fd = new FormData(); fd.append("file", file);

        api(`/api/projects/${ctx.pid}/images`, { form: fd }).then(() => {

          api(`/api/projects/${ctx.pid}/images`).then((imgs) => {

            const last = imgs[imgs.length - 1];

            if (last) window.dispatchEvent(new CustomEvent("hinton-add", { detail: { type: "image", url: last.url, source: "user", at, seekT: tlT } }));

          });

        }).catch((err) => alert("Lỗi tải ảnh: " + err.message));

        return;

      }

    }



    const raw = e.dataTransfer.getData("application/x-hinton") || e.dataTransfer.getData("text/plain");

    if (!raw) return;

    try {

      const data = JSON.parse(raw);

      const tlT = toT(e.clientX);

      const at = unmapT(keeps, tlT);

      const targetLane = (data.video || data.type === "video") ? "broll" : (lane === "auto" ? (data.type === "image" && data.video ? "broll" : "image") : lane);

      window.dispatchEvent(new CustomEvent("hinton-add", { detail: { ...data, at, seekT: tlT, lane: targetLane } }));

    } catch (err) {

      console.error("Timeline onDrop parse error:", err);

    }

  };



  const ticks: number[] = [];

  const step = pps > 90 ? 1 : pps > 40 ? 2 : pps > 20 ? 5 : 10;

  for (let t = 0; t <= total; t += step) ticks.push(t);



  return (

    <div className="timeline">

      <div className="tlhead">

        <b>Thanh thời gian</b>

        <div style={{ display: "inline-flex", alignItems: "center", gap: 5, marginLeft: 10 }}>

          <button

            type="button"

            className="ghost sm cutbtn"

            style={{ padding: "2px 7px", fontSize: 11 }}

            onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", code: "KeyC", bubbles: true }))}

            title="Cắt ngang video tại đầu đọc (phím C hoặc S)"

          >

            ✂ Cắt (C)

          </button>

          <button

            type="button"

            className="ghost sm"

            style={{ padding: "2px 7px", fontSize: 11 }}

            onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "q", code: "KeyQ", bubbles: true }))}

            title="Gọt bỏ phần trước đầu đọc (phím Q)"

          >

            ⏪ Gọt trước (Q)

          </button>

          <button

            type="button"

            className="ghost sm"

            style={{ padding: "2px 7px", fontSize: 11 }}

            onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "w", code: "KeyW", bubbles: true }))}

            title="Gọt bỏ phần sau đầu đọc (phím W)"

          >

            ⏩ Gọt sau (W)

          </button>

          <button

            type="button"

            className="ghost sm"

            style={{ padding: "2px 7px", fontSize: 11, color: "#FF453A", borderColor: "rgba(255, 69, 58, 0.4)", fontWeight: 700 }}

            onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", code: "Delete", bubbles: true }))}

            title="Xóa đoạn đang chọn hoặc tại đầu đọc (phím Delete / D)"

          >

            🗑 Xóa

          </button>

        </div>

        <div className="grow" />

        <span className="hint" style={{ fontSize: 11 }}>Thu/phóng</span>

        <input type="range" min={12} max={200} value={pps} onChange={(e) => setPps(+e.target.value)} />

      </div>

      <div className="tl-scroll-area" ref={scrollAreaRef}>

        <div className="tlgrid">

          <div className="lanes-l">

          <div className="ruler-l" />

          {LANES.map((l) => {

            const isAudio = l.key === "video" || l.key === "sfx" || l.key === "music";

            const isMuted =

              l.key === "video"

                ? !!plan.audio_settings?.video_mute

                : l.key === "sfx"

                ? !!plan.audio_settings?.sfx_mute

                : l.key === "music"

                ? !!(plan.audio_settings?.music_mute || !plan.music?.enabled)

                : false;



            const toggleMute = (e: React.MouseEvent) => {

              e.stopPropagation();

              const q: any = structuredClone(plan);

              if (l.key === "video") {

                q.audio_settings = { ...(q.audio_settings || {}), video_mute: !isMuted };

              } else if (l.key === "sfx") {

                q.audio_settings = { ...(q.audio_settings || {}), sfx_mute: !isMuted };

              } else if (l.key === "music") {

                q.audio_settings = { ...(q.audio_settings || {}), music_mute: !isMuted };

                q.music = { ...(q.music || { volume: 0.4, ducking: true }), enabled: isMuted };

              }

              ctx.set(q);

            };



            const layout = laneLayouts[l.key] || { assigned: new Map(), numRows: 1, laneHeight: 30 };

            const laneHeight = layout.laneHeight;



            return (

              <div

                key={l.key}

                className="lane-l"

                style={{

                  minHeight: laneHeight,

                  height: laneHeight,

                  boxSizing: "border-box",

                  display: "flex",

                  justifyContent: "space-between",

                  alignItems: layout.numRows > 1 ? "flex-start" : "center",

                  padding: layout.numRows > 1 ? "5px 6px 4px 8px" : "0 6px 0 8px",

                  color: isMuted ? "#FF453A" : undefined,

                  userSelect: "none",

                }}

              >

                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>

                  <span

                    onClick={() => {

                      if (l.key === "video") ctx.select({ kind: "video" });

                      else if (l.key === "music") ctx.select({ kind: "music" });

                      else if (l.key === "subtitles") ctx.select({ kind: "subtitles" });

                    }}

                    style={{ cursor: (l.key === "video" || l.key === "music" || l.key === "subtitles") ? "pointer" : "default", display: "inline-flex", alignItems: "center", gap: 3, fontWeight: 600 }}

                    title={l.key === "video" ? "Bấm để mở chỉnh sửa Video & Mặt" : undefined}

                  >

                    {l.label}

                    {layout.numRows > 1 && (

                      <span style={{ fontSize: 9.5, opacity: 0.75, background: "rgba(255,255,255,0.12)", padding: "1px 4px", borderRadius: 3, fontWeight: 700 }} title={`Có ${layout.numRows} tầng xếp chồng: Dòng trên là lớp nằm trên`}>

                        {layout.numRows}L

                      </span>

                    )}

                  </span>

                </div>

                {isAudio && (

                  <button

                    type="button"

                    onClick={toggleMute}

                    title={isMuted ? `Bật lại âm thanh ${l.label}` : `Tắt âm thanh ${l.label}`}

                    style={{

                      background: isMuted ? "rgba(255,69,58,0.2)" : "transparent",

                      border: 0,

                      borderRadius: 4,

                      cursor: "pointer",

                      padding: "1px 4px",

                      fontSize: 11,

                      lineHeight: "14px",

                      color: isMuted ? "#FF453A" : "var(--muted)",

                      transition: "all 0.15s ease",

                    }}

                  >

                    {isMuted ? "🔇" : "🔊"}

                  </button>

                )}

              </div>

            );

          })}

        </div>

        <div

          className="tlbody"

          ref={body}

          onPointerMove={move}

          onPointerUp={up}

          onWheel={(e) => {

            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && scrollAreaRef.current) {

              scrollAreaRef.current.scrollTop += e.deltaY;

            }

          }}

          onDragOver={(e) => {

            e.preventDefault();

            e.dataTransfer.dropEffect = "copy";

            setDragOverTime(toT(e.clientX));

          }}

          onDragLeave={(e) => {

            if (!body.current?.contains(e.relatedTarget as Node)) {

              setDragOverLane(null);

              setDragOverTime(null);

            }

          }}

          onDrop={(e) => {

            onDrop(e, "auto");

          }}

        >

          <div style={{ width: W, position: "relative" }}>

            {dragOverTime !== null && (

              <div className="tl-ghost-cursor" style={{ left: X(dragOverTime) }}>

                <div className="tl-ghost-badge">{fmtShort(dragOverTime)}</div>

              </div>

            )}

            <div className="ruler" onPointerDown={startScrub}>

              {ticks.map((t) => <span key={t} style={{ left: X(t) }}>{fmtShort(t)}</span>)}

            </div>

            {LANES.map((l) => {

              const layout = laneLayouts[l.key] || { assigned: new Map(), numRows: 1, laneHeight: 30 };

              const laneHeight = layout.laneHeight;

              return (

              <div

                key={l.key}

                className={`lane lane-${l.key} ${dragOverLane === l.key ? "lane-drag-over" : ""}`}

                style={{ minHeight: laneHeight, height: laneHeight, boxSizing: "border-box" }}

                onDragOver={(e) => {

                  e.preventDefault();

                  e.stopPropagation();

                  e.dataTransfer.dropEffect = "copy";

                  setDragOverLane(l.key);

                  setDragOverTime(toT(e.clientX));

                }}

                onDragLeave={() => {

                  if (dragOverLane === l.key) setDragOverLane(null);

                }}

                onDrop={(e) => {

                  e.stopPropagation();

                  onDrop(e, l.key);

                }}

                onPointerDown={(e) => { if (e.target === e.currentTarget) { select(null); startScrub(e); } }}>

                {l.key === "video" && keeps.map((k, i) => {

                  const segW = Math.max(2, X(k.e - k.s) - 1);

                  return (

                    <div key={i} className={`seg vseg ${i % 2 ? "b" : ""} ${sel?.kind === "keep" && sel.id === String(i) ? "on" : ""}`}

                      style={{ left: X(k.off), width: segW, position: "absolute", overflow: "hidden" }}

                      title={`Đoạn ${i + 1}: ${fmtShort(k.s)}–${fmtShort(k.e)} (gốc) · kéo 2 mép để dài/ngắn · Delete để xóa đoạn`}

                      onPointerDown={(e) => { select({ kind: "keep", id: String(i) }); startScrub(e); }}>

                      <VideoWaveform plan={plan} keep={k} width={segW} height={laneHeight} peaks={audioPeaks} />

                      {plan.shot_notes?.[`${i}`] && <span className="shot-note-marker" title={`Ghi chú AI: ${plan.shot_notes[`${i}`]}`}>📝</span>}

                      <span className="eh l" onPointerDown={(e) => downKeep(e, i, "l")} />

                      <span className="eh r" onPointerDown={(e) => downKeep(e, i, "r")} />

                    </div>

                  );

                })}

                {l.key === "music" && plan.music?.track && (() => {

                  const ma = Math.max(0, Math.min(total, plan.music.from ?? 0)), mb = Math.max(ma + 0.1, Math.min(total, plan.music.to ?? total));

                  const mi = { id: "music", kind: "music", lane: "music", s: ma, e: mb, label: "", color: "music" };

                  return <div className={`blk music ${sel?.kind === "music" ? "on" : ""} ${plan.music.enabled ? "" : "off"}`} style={{ left: X(ma), width: Math.max(8, X(mb - ma)) }}

                    onPointerDown={(e) => down(e, mi, "move")} title="Kéo 2 đầu để nhạc bắt đầu/kết thúc ở đâu">

                    <span className="eh l" onPointerDown={(e) => down(e, mi, "l")} />

                    <span className="bl">♫ {plan.music.track.split("/").pop()} {plan.music.enabled ? "" : "(tắt)"} {plan.music.ducking ? "· tự hạ khi nói" : ""}</span>

                    <span className="eh r" onPointerDown={(e) => down(e, mi, "r")} />

                  </div>;

                })()}

                {l.key === "sfx" && attached.map((a, i) => <span key={i} className="dot" style={{ left: X(a.t) }} title={`${a.code} (gắn theo phần tử)`} />)}

                {items.filter((it) => it.lane === l.key).map((it) => {

                  const isDraggingThis = dragState?.id === it.id;

                  const assignedRow = isDraggingThis && dragState?.targetRow !== undefined

                    ? dragState.targetRow

                    : (layout.assigned.get(it.id) ?? 0);

                  const top = ROW_GAP + assignedRow * (ROW_H + ROW_GAP);

                  return (

                    <div

                      key={it.id}

                      className={`blk ${it.color} ${sel?.id === it.id ? "on" : ""} ${highlight.has(it.id) ? "ai" : ""} ${it.point ? "pt" : ""} ${isDraggingThis ? "is-dragging" : ""}`}

                      style={{

                        left: X(it.s),

                        width: Math.max(it.point ? 18 : 22, X(it.e - it.s)),

                        minWidth: it.point ? 18 : 22,

                        top,

                        height: ROW_H,

                        bottom: "auto",

                        zIndex: isDraggingThis ? 999 : (assignedRow === 0 ? 12 : 6),

                        cursor: "grab",

                        transition: isDraggingThis ? "none" : "top 0.15s ease",

                      }}

                      onPointerDown={(e) => down(e, it, "move")}

                      title={`${it.label} · Kéo lên/xuống để đổi lớp: Dòng trên là lớp nằm trên`}

                    >

                      {!it.point && <span className="eh l" onPointerDown={(e) => down(e, it, "l")} />}

                      <span className="bl">{it.locked ? "🔒 " : ""}{it.label}</span>

                      {!it.point && <span className="eh r" onPointerDown={(e) => down(e, it, "r")} />}

                    </div>

                  );

                })}

              </div>

            );})}

            {/* Chỉ báo nam châm thông minh khi tua (Magnetic Snapping) */}

            {snapInfo && (

              <div className="snap-guide" style={{ left: snapInfo.x }}>

                <span className="snap-label">🧲 {snapInfo.label}</span>

              </div>

            )}

            {/* Đầu đọc thời gian (playhead) đặt sau cùng để luôn hiển thị nổi lên trên tất cả các khối */}

            <div

              ref={phRef}

              className="playhead"

              style={{ left: 0, transform: `translateX(${X(time)}px)` }}

              onPointerDown={startScrub}

              title="Kéo để tua video (giữ chuột để dừng, buông chuột để tiếp tục phát)"

            />

          </div>

        </div>

      </div>

      </div>

    </div>

  );

};



export function addItem(ctx: Ctx, d: any) {

  const { plan, catalog } = ctx;

  const q: any = structuredClone(plan);

  const at = d.at ?? ctx.srcTime;

  const r3 = (v: number) => Math.round(v * 1000) / 1000;

  // âm thanh đi kèm là khối SFX RIÊNG trên làn SFX (không gắn chết vào hiệu ứng)

  const snd = (code: string | null | undefined, from: string) => {

    if (code) q.sfx.push({ id: uid("sfx"), at: r3(at), code, variant: Math.floor(Math.random() * 5), vol: 0.6, locked: true, from });

    return null;

  };

  let id = "";



  if (d.type === "triple_hook") {

    api(`/api/projects/${ctx.pid}/triple-hook`, { method: "POST", body: { style: d.style || "shock" } }).then((res) => {

      if (res && res.plan) {

        ctx.set(res.plan);

        if (res.hook) ctx.seek(res.hook.speech_start);

      }

    }).catch((e: any) => alert("Lỗi tạo Hook: " + e.message));

    return;

  }



  if (d.type === "text") {

    id = uid("em");

    const isBehind = (d.effect || "pop_big") === "text_behind_head";

    q.emphasis_text.push({ id, start: r3(at), end: r3(at + (d.dur || 1.6)), text: d.text || "CHỮ NHẤN", effect: d.effect || "pop_big",

      sfx: snd(catalog?.default_sfx?.[d.effect || "pop_big"] ?? "pop", id), color: "#C55A11", size: 1, x: d.x ?? 0.5, y: d.y ?? (isBehind ? 0.23 : 0.34), locked: true });

    ctx.set(q); ctx.select({ kind: "emphasis_text", id });

    if (d.seekT !== undefined) ctx.seek(d.seekT);

    if (isBehind) {

      api(`/api/projects/${ctx.pid}/emphasis/${id}/cutout`, { method: "POST", body: { start: r3(at), end: r3(at + (d.dur || 1.6)) } })

        .then((res: any) => {

          if (res?.cutout_url) {

            const nextPlan: any = structuredClone(ctx.plan);

            const target = nextPlan.emphasis_text.find((x: any) => x.id === id);

            if (target) {

              target.cutout_url = res.cutout_url;

              ctx.set(nextPlan);

            }

          }

        })

        .catch(() => {});

    }

    return;

  }

  if (d.type === "hook") {

    id = uid("hook");

    q.hook = { id, start: r3(at), end: r3(at + 2.5), text: d.text || "HOOK CỦA BẠN", effect: "pop_big", sfx: snd("whoosh", id), locked: true,

      ...(d.x !== undefined ? { x: d.x, y: d.y ?? 0.28 } : {}) };

    ctx.set(q); ctx.select({ kind: "hook", id });

    if (d.seekT !== undefined) ctx.seek(d.seekT);

    return;

  }

  if (d.type === "leader_card") {

    id = uid("img");

    q.images.push({

      id,

      start: r3(at),

      end: r3(at + 2.5),

      layout: "leader_card",

      source: "card",

      card: {

        icon: d.icon || "🌐",

        text: d.text || "OPENAI",

        color: d.color || "#00E5FF",

      },

      leader_line: {

        enabled: true,

        target_x: d.target_x ?? (d.x ? Math.max(0.1, d.x - 0.2) : 0.45),

        target_y: d.target_y ?? (d.y ?? 0.35),

        style: "curved",

        color: d.color || "#00E5FF",

      },

      anim: "pop",

      sfx: snd("pop", id),

      x: d.x ?? 0.72,

      y: d.y ?? 0.28,

      w: 0.45,

      locked: true,

    });

    ctx.set(q);

    ctx.select({ kind: "images", id });

    if (d.seekT !== undefined) ctx.seek(d.seekT);

    return;

  }

  if (d.type === "image") {

    if (d.stock_full) {

      api(`/api/projects/${ctx.pid}/images/from-url`, { body: { url: d.stock_full, name: d.stock_id || "stock" } })

        .then((res) => {

          addItem(ctx, { ...d, url: res.url, stock_full: undefined });

        })

        .catch((e: any) => alert("Lỗi tải ảnh stock: " + e.message));

      return;

    }

    if (d.replace && ctx.sel?.kind === "images") {

      const it = q.images.find((x: any) => x.id === ctx.sel!.id);

      if (it) { it.url = d.url; it.file = null; it.files = []; it.source = d.source || "user"; it.locked = true; ctx.set(q); return; }

    }

    id = uid("img");

    const isVid = !!d.video;

    const len = isVid ? Math.max(1, Math.min(8, d.duration || 3.5)) : 2.5;

    q.images.push({

      id,

      start: r3(at),

      end: r3(at + len),

      source: d.source || "user",

      url: d.url,

      layout: d.layout || (isVid ? "broll_full" : "pip_card"),

      anim: isVid ? "fade" : "pop",

      sfx: isVid ? null : snd("swoosh", id),

      x: d.x ?? 0.5,

      y: d.y ?? (isVid ? 0.35 : 0.3),

      w: d.w ?? (isVid ? 0.72 : 0.62),

      aspect: d.aspect || (isVid ? "16:9" : undefined),

      locked: true,

      ...(isVid ? { video: true, src_url: d.src_url || null } : {})

    });

    ctx.set(q); ctx.select({ kind: "images", id });

    if (d.seekT !== undefined) ctx.seek(d.seekT);

    return;

  }

  // độ dài mặc định khi kéo hiệu ứng vào (giây)

  const FX_DUR: Record<string, number> = {

    face_zoom: 2.0, shake: 1.0, zoom_punch: 1.0, crash_zoom: 1.0, slow_zoom: 3.0, bw_flash: 1.2,

    rgb_glitch: 0.8, quake_hit: 1.0, recoil_kick: 1.0, spin_punch: 1.2, strobe_flash: 1.0, shockwave: 1.2,

    light_sweep: 1.2, pulse: 1.8, glow_pop: 1.5, sparkle: 2.5, confetti: 2.5, handheld: 4, bw_to_color: 3, vignette_focus: 2.5

  };

  if (d.type === "fx") {

    id = uid("fx");

    q.video_effects.push({ id, at: r3(at), dur: FX_DUR[d.effect] ?? 1.2, effect: d.effect,

      sfx: snd(catalog?.default_sfx?.[d.effect], id), locked: true });

    ctx.set(q); ctx.select({ kind: "video_effects", id });

    if (d.seekT !== undefined) ctx.seek(d.seekT);

    return;

  }

  if (d.type === "transition") {

    id = uid("tr");

    q.transitions.push({ id, at: r3(at), effect: d.effect, sfx: snd(catalog?.default_sfx?.[d.effect], id), locked: true });

    ctx.set(q); ctx.select({ kind: "transitions", id });

    if (d.seekT !== undefined) ctx.seek(d.seekT);

    return;

  }

  if (d.type === "sfx") {

    id = uid("sfx");

    q.sfx.push({ id, at: r3(at), code: d.code, variant: Math.floor(Math.random() * 5), vol: 0.8, locked: true });

    ctx.set(q); ctx.select({ kind: "sfx", id });

    if (d.seekT !== undefined) ctx.seek(d.seekT);

    return;

  }

  if (d.type === "music") {

    q.music = { ...q.music, track: d.track, enabled: true, locked: true };

    ctx.set(q); ctx.select({ kind: "music" });

    return;

  }

  if (d.type === "preset") {

    q.preset = d.preset;

    ctx.set(q);

    return;

  }

}

