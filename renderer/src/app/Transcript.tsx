import React, { useMemo, useState } from "react";
import type { Ctx } from "./Editor";
import { mapTNext } from "../composition/timeline";
import { uid } from "./api";

/** Sửa bằng lời thoại (6.5b): xóa chữ = cắt video, bấm đúp = sửa chính tả phụ đề, bôi chọn = làm chữ nhấn */
export const Transcript: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const { plan, keeps, time, seek } = ctx;
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  const words = plan.words;
  const lo = a === null ? null : Math.min(a, b ?? a), hi = a === null ? null : Math.max(a, b ?? a);
  const inSel = (i: number) => lo !== null && hi !== null && i >= lo && i <= hi;

  const paras = useMemo(() => {
    const out: number[][] = [];
    let cur: number[] = [];
    words.forEach((w, i) => {
      cur.push(i);
      const gap = i + 1 < words.length ? words[i + 1].s - w.e : 9;
      if (/[.!?…]$/.test(w.w) || gap > 1.0 || cur.length > 40) { out.push(cur); cur = []; }
    });
    if (cur.length) out.push(cur);
    return out;
  }, [words]);

  const cur = words.findIndex((w) => { const t = mapTNext(keeps, w.s); return t !== null && !w.del && t <= time && time < t + (w.e - w.s) + 0.05; });

  const setDel = (v: boolean) => {
    if (lo === null || hi === null) return;
    const p: any = structuredClone(plan);
    for (let i = lo; i <= hi; i++) p.words[i].del = v;
    ctx.set(p);
  };
  const makeEmphasis = () => {
    if (lo === null || hi === null) return;
    const ws = words.slice(lo, hi + 1).filter((w) => !w.del);
    if (!ws.length) return;
    const p: any = structuredClone(plan);
    const id = uid("em");
    p.emphasis_text.push({ id, start: ws[0].s, end: Math.max(ws[ws.length - 1].e + 0.6, ws[0].s + 1.2),
      text: ws.map((w) => w.w).join(" ").replace(/[,.;:!?…]+$/, "").toUpperCase(), effect: "pop_big", sfx: /\d/.test(ws.map((w) => w.w).join("")) ? "ting" : "pop",
      color: "#C55A11", size: 1, x: 0.5, y: 0.34, locked: true });
    ctx.set(p); ctx.select({ kind: "emphasis_text", id });
  };
  const makeHook = () => {
    if (lo === null || hi === null) return;
    const ws = words.slice(lo, hi + 1).filter((w) => !w.del);
    const p: any = structuredClone(plan);
    const start = keeps[0]?.s ?? 0;
    p.hook = { ...(p.hook || { id: uid("hook"), effect: "pop_big", sfx: "whoosh" }), text: ws.map((w) => w.w).join(" ").replace(/[,.;:!?…]+$/, "").toUpperCase(),
      start, end: start + 3, locked: true };
    ctx.set(p); ctx.select({ kind: "hook", id: p.hook.id });
  };
  const cutSilences = () => {
    const p: any = structuredClone(plan);
    const live = p.words.filter((w: any) => !w.del);
    const extra: [number, number][] = [];
    for (let i = 1; i < live.length; i++) if (live[i].s - live[i - 1].e > 0.3) extra.push([live[i - 1].e + 0.1, live[i].s - 0.08]);
    p.cuts = [...p.cuts, ...extra];
    ctx.set(p);
  };
  const delCount = words.filter((w) => w.del).length;

  return (
    <div className="tx">
      <div className="txbar">
        {lo !== null ? <>
          <span className="hint">Đã chọn {hi! - lo + 1} chữ</span>
          <button className="danger sm" onClick={() => setDel(true)}>✂ Cắt</button>
          <button className="ghost sm" onClick={() => setDel(false)}>↺ Giữ lại</button>
          <button className="ghost sm" onClick={makeEmphasis}>★ Làm chữ nhấn</button>
          <button className="ghost sm" onClick={makeHook}>Làm hook</button>
          <button className="ghost sm" onClick={() => { setA(null); setB(null); }}>✕</button>
        </> : <span className="hint">Bấm 1 chữ để tua · Shift+bấm để chọn đoạn · bấm đúp để sửa chính tả. Chữ gạch đỏ = đã cắt ({delCount}).</span>}
      </div>
      <div className="txbody">
        {paras.map((pi, k) => (
          <p key={k}>{pi.map((i) => {
            const w = words[i];
            if (edit === i) return <input key={i} className="wedit" autoFocus defaultValue={w.w}
              onBlur={(e) => { const p: any = structuredClone(plan); p.words[i].w = e.target.value.trim() || w.w; ctx.set(p); setEdit(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEdit(null); }} />;
            return <span key={i} className={`w ${w.del ? "del" : ""} ${i === cur ? "cur" : ""} ${inSel(i) ? "sel" : ""} ${(w.p ?? 1) < 0.5 ? "low" : ""}`}
              title={(w.p ?? 1) < 0.5 ? "Máy nghe chưa chắc — kiểm tra lại chữ này" : ""}
              onClick={(e) => { if (e.shiftKey && a !== null) setB(i); else { setA(i); setB(null); const t = mapTNext(keeps, w.s); if (t !== null) seek(t); } }}
              onDoubleClick={() => setEdit(i)}>{w.w} </span>;
          })}</p>
        ))}
        {!words.length && <div className="hint">Video không có lời thoại.</div>}
      </div>
      <div className="txfoot"><button className="ghost sm" onClick={cutSilences}>Cắt sát mọi khoảng lặng &gt; 0,3s</button></div>
    </div>
  );
};
