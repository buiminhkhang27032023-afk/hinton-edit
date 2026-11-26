import React from "react";
import { AbsoluteFill, Easing, useCurrentFrame, useVideoConfig } from "remotion";
import type { Plan } from "./types";
import { Keep, mapTNext } from "./timeline";

// Bộ chuyển cảnh + hiệu ứng TỰ VIẾT của Hinton (không dùng tài sản của bên thứ ba).
// Tác động lên khung hình quanh mốc (chuyển cảnh: quanh điểm cắt; hiệu ứng: trong [at, at+dur]) — chạy như nhau ở trình sửa
// (video thật làm đồng hồ) và khi xuất, vì chỉ cần 1 khung hình tại mỗi thời điểm.

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const eo = Easing.out(Easing.cubic), ei = Easing.in(Easing.cubic);

/** p: 0 -> 1 khi tới sát điểm cắt (pha ra, d<0), 1 -> 0 sau điểm cắt (pha vào). */
const around = (d: number, a: number, b: number) =>
  d < 0 ? (d >= -a ? ei((d + a) / a) : 0) : (d <= b ? 1 - eo(d / b) : 0);
const bell = (d: number, dur: number, edge = 0.3) => (d < 0 || d > dur ? 0 : Math.min(1, d / edge, (dur - d) / edge));

// số ngẫu nhiên cố định theo hạt giống (mỗi khung hình vẽ ra giống nhau khi xuất)
const rnd = (seed: number) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export type Extra = { scale: number; tx: number; ty: number; blur: number; rot: number; bright: number; sat: number; gray: number };

export function fxExtra(plan: Plan, keeps: Keep[], t: number, W: number, H: number): Extra {
  const o: Extra = { scale: 1, tx: 0, ty: 0, blur: 0, rot: 0, bright: 1, sat: 1, gray: 0 };
  for (const tr of plan.transitions || []) {
    const at = mapTNext(keeps, tr.at);
    if (at === null) continue;
    const d = t - at;
    if (d < -0.4 || d > 0.6) continue;
    switch (tr.effect) {
      case "zoom_blur": {          // phóng vào nhòe -> cắt -> từ nhòe phóng ra
        const p = around(d, 0.16, 0.22);
        o.scale *= 1 + 0.35 * p; o.blur = Math.max(o.blur, 16 * p);
        break;
      }
      case "spin_blur": {          // xoay nhanh có nhòe
        const p = around(d, 0.16, 0.22);
        o.rot += (d < 0 ? 1 : -1) * 16 * p; o.scale *= 1 + 0.28 * p; o.blur = Math.max(o.blur, 12 * p);
        break;
      }
      case "whip_up": {            // lia dọc: hình trôi lên, cảnh sau từ dưới lên
        const p = around(d, 0.14, 0.18);
        o.ty += (d < 0 ? -1 : 1) * H * 0.12 * p; o.blur = Math.max(o.blur, 12 * p); o.scale *= 1 + 0.06 * p;
        break;
      }
      case "flash_zoom": {         // chớp trắng + giật phóng (lớp trắng vẽ ở FxOverlay)
        if (d >= 0 && d < 0.32) o.scale *= 1 + 0.18 * (1 - eo(d / 0.32));
        break;
      }
      case "light_leak": {         // vệt sáng ấm tràn qua, hình sáng lên
        o.bright *= 1 + 0.30 * around(d, 0.20, 0.42);
        break;
      }
      case "streak": {             // vệt sáng lướt toàn màn hình, bừng sáng điểm cắt
        o.bright *= 1 + 0.25 * around(d, 0.15, 0.25);
        break;
      }
    }
  }
  for (const fx of plan.video_effects || []) {
    const at = mapTNext(keeps, fx.at);
    if (at === null) continue;
    const d = t - at, dur = Math.max(0.2, fx.dur || 1);
    if (d < 0 || d > dur) continue;
    switch (fx.effect) {
      case "face_zoom": {
        const inn = clamp(d / 0.12);
        const out = clamp((d - Math.max(0.2, dur - 0.22)) / 0.22);
        const p = Easing.out(Easing.back(1.4))(inn) * (1 - Easing.in(Easing.cubic)(out));
        o.scale *= 1 + 0.52 * p;
        o.ty += H * 0.04 * p;
        break;
      }
      case "handheld": {           // rung nhẹ như máy cầm tay (phóng 3% để không lộ mép)
        const k = bell(d, dur, 0.4);
        o.scale *= 1 + 0.03 * k;
        o.tx += W * 0.006 * k * (Math.sin(t * 2.1) + 0.5 * Math.sin(t * 5.3));
        o.ty += H * 0.004 * k * (Math.cos(t * 1.7) + 0.5 * Math.sin(t * 4.1));
        o.rot += 0.4 * k * Math.sin(t * 1.3);
        break;
      }
      case "bw_to_color": {        // đen trắng (kể chuyện cũ) rồi bừng màu
        const turn = dur * 0.6;
        o.gray = Math.max(o.gray, d < turn ? 1 : 1 - eo(clamp((d - turn) / 0.35)));
        if (d >= turn) o.sat *= 1 + 0.5 * (1 - clamp((d - turn - 0.35) / 0.6));
        break;
      }
      case "pulse": {              // 3 nhịp phóng nhẹ (nhấn theo nhịp)
        const per = dur / 3, k = (d % per) / per;
        o.scale *= 1 + 0.07 * Math.exp(-k * 7);
        break;
      }
      case "glow_pop": {           // sáng + rực màu 1 nhịp (cao trào)
        const k = bell(d, dur, 0.25);
        o.bright *= 1 + 0.15 * k; o.sat *= 1 + 0.35 * k;
        break;
      }
      case "vignette_focus": {     // tối viền, dồn mắt vào người nói
        o.scale *= 1 + 0.04 * eo(clamp(d / dur));
        break;
      }
    }
  }
  return o;
}

/** Lớp phủ vẽ trên video, dưới chữ: rèm, khẩu độ tròn, vệt sáng, hạt sáng, pháo giấy, tối viền… */
export const FxOverlay: React.FC<{ plan: Plan; keeps: Keep[]; accent?: string }> = ({ plan, keeps, accent }) => {
  const frame = useCurrentFrame();
  const { fps, width: W, height: H } = useVideoConfig();
  const t = frame / fps;
  const u = Math.min(W, H);
  const out: React.ReactNode[] = [];
  for (const tr of plan.transitions || []) {
    const at = mapTNext(keeps, tr.at);
    if (at === null) continue;
    const d = t - at;
    if (d < -0.4 || d > 0.6) continue;
    const key = `tr-${tr.id}`;
    if (tr.effect === "flash_zoom" && d >= -0.04 && d < 0.22) {
      out.push(<AbsoluteFill key={key} style={{ background: "#fff", opacity: 0.9 * (d < 0 ? (d + 0.04) / 0.04 : 1 - d / 0.22) }} />);
    } else if (tr.effect === "dip_black") {
      const p = around(d, 0.2, 0.25);
      if (p > 0) out.push(<AbsoluteFill key={key} style={{ background: "#000", opacity: p }} />);
    } else if (tr.effect === "shutter") {        // rèm đen khép lại rồi mở ra
      const p = around(d, 0.12, 0.16);
      if (p > 0) out.push(<AbsoluteFill key={key}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: H * 0.5 * p, background: "#000" }} />
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: H * 0.5 * p, background: "#000" }} />
      </AbsoluteFill>);
    } else if (tr.effect === "iris") {           // khẩu độ tròn thu lại rồi mở
      const p = around(d, 0.18, 0.22);
      if (p > 0) {
        const r = Math.hypot(W, H) * 0.6 * (1 - p);
        out.push(<AbsoluteFill key={key} style={{ background: `radial-gradient(circle at 50% 42%, transparent ${r}px, #000 ${r + 2}px)` }} />);
      }
    } else if (tr.effect === "light_leak") {
      // Vệt sáng ấm tràn toàn màn hình (Full-screen Warm Light Leak):
      // Quầng sáng cam vàng ấm áp bao trùm toàn bộ khung hình, chuyển tiếp mượt mà
      const p = around(d, 0.22, 0.42);
      if (p > 0) {
        const prog = clamp((d + 0.22) / 0.64);
        out.push(
          <AbsoluteFill key={key} style={{ mixBlendMode: "screen", pointerEvents: "none", overflow: "hidden" }}>
            {/* Lớp tràn sáng cam vàng chính toàn màn hình */}
            <div style={{
              position: "absolute", inset: 0,
              background: `radial-gradient(ellipse 140% 120% at ${15 + 75 * prog}% ${35 + 20 * Math.sin(prog * Math.PI)}%, rgba(255, 235, 170, 0.98) 0%, rgba(255, 150, 40, 0.85) 35%, rgba(255, 60, 20, 0.5) 65%, transparent 85%)`,
              opacity: p
            }} />
            {/* Quầng sáng thứ 2 tạo chiều sâu quang học */}
            <div style={{
              position: "absolute", inset: 0,
              background: `radial-gradient(circle 90% at ${85 - 60 * prog}% 65%, rgba(255, 120, 40, 0.65) 0%, rgba(255, 200, 70, 0.3) 45%, transparent 75%)`,
              opacity: p * 0.8
            }} />
            {/* Lõi lóa trắng tự nhiên của thấu kính máy quay */}
            <div style={{
              position: "absolute", inset: 0,
              background: `radial-gradient(circle 50% at ${25 + 65 * prog}% 42%, rgba(255, 255, 255, 0.9) 0%, rgba(255, 220, 130, 0.5) 30%, transparent 60%)`,
              opacity: p * 0.85
            }} />
          </AbsoluteFill>
        );
      }
    } else if (tr.effect === "streak") {
      // Vệt sáng lướt toàn màn hình (Full-screen Anamorphic Lens Streak):
      // Quét xéo qua toàn bộ chiều cao màn hình từ trái qua phải, lóe sáng điểm cắt
      const k = clamp((d + 0.16) / 0.36);
      if (k > 0 && k < 1) {
        const op = Math.sin(k * Math.PI);
        const sweepX = (k * 2.4 - 0.7) * W;
        out.push(
          <AbsoluteFill key={key} style={{ mixBlendMode: "screen", pointerEvents: "none", overflow: "hidden" }}>
            {/* Lớp lóe sáng nền toàn khung hình */}
            <div style={{
              position: "absolute", inset: 0,
              background: `radial-gradient(ellipse 100% 100% at ${k * 100}% 50%, rgba(255,255,255,0.45) 0%, rgba(0,229,255,0.25) 45%, transparent 80%)`,
              opacity: op * 0.85
            }} />
            {/* Vệt sáng chém xéo quét toàn màn hình (100% chiều cao) */}
            <div style={{
              position: "absolute",
              top: -H * 0.15,
              bottom: -H * 0.15,
              left: sweepX,
              width: W * 0.85,
              background: "linear-gradient(90deg, transparent 0%, rgba(0,229,255,0.2) 20%, rgba(255,255,255,0.95) 50%, rgba(0,229,255,0.3) 80%, transparent 100%)",
              transform: "skewX(-18deg)",
              filter: `blur(${u * 0.015}px) drop-shadow(0 0 25px rgba(0,229,255,0.9))`,
              opacity: op
            }} />
            {/* Tia laser lõi trắng rực quét tâm */}
            <div style={{
              position: "absolute",
              top: -H * 0.2,
              bottom: -H * 0.2,
              left: sweepX + W * 0.425 - 6,
              width: Math.max(8, u * 0.015),
              background: "linear-gradient(180deg, rgba(255,255,255,0.7) 0%, #FFFFFF 50%, rgba(255,255,255,0.7) 100%)",
              transform: "skewX(-18deg)",
              boxShadow: "0 0 20px #FFFFFF, 0 0 45px #00E5FF",
              opacity: op * 1.2
            }} />
          </AbsoluteFill>
        );
      }
    }
  }
  for (const fx of plan.video_effects || []) {
    const at = mapTNext(keeps, fx.at);
    if (at === null) continue;
    const d = t - at, dur = Math.max(0.2, fx.dur || 1);
    if (d < 0 || d > dur) continue;
    const key = `fx-${fx.id}`;
    if (fx.effect === "crash_zoom" && d >= 0 && d < 0.16) {
      out.push(<AbsoluteFill key={key} style={{ background: "#fff", opacity: 0.85 * (1 - d / 0.16), pointerEvents: "none" }} />);
    } else if (fx.effect === "quake_hit" && d >= 0 && d < 0.20) {
      out.push(<AbsoluteFill key={key} style={{
        mixBlendMode: "screen",
        pointerEvents: "none",
        opacity: 0.85 * (1 - d / 0.20),
        background: "radial-gradient(ellipse at center, rgba(255,255,255,0.95) 0%, rgba(255,160,50,0.6) 50%, transparent 80%)"
      }} />);
    } else if (fx.effect === "rgb_glitch" && d >= 0 && d < dur) {
      const step = Math.floor(d * 22);
      const r = Math.sin(step * 37.1) * 43758.5453;
      const rndVal = r - Math.floor(r);
      const offX = (rndVal - 0.5) * 26;
      out.push(
        <AbsoluteFill key={key} style={{ pointerEvents: "none", overflow: "hidden", mixBlendMode: "screen" }}>
          <div style={{ position: "absolute", inset: 0, transform: `translateX(${-offX}px)`, background: "rgba(0,240,255,0.25)", mixBlendMode: "screen" }} />
          <div style={{ position: "absolute", inset: 0, transform: `translateX(${offX}px)`, background: "rgba(255,20,120,0.25)", mixBlendMode: "screen" }} />
          <div style={{
            position: "absolute", top: `${(rndVal * 100).toFixed(1)}%`, left: 0, right: 0, height: 4 + rndVal * 14,
            background: "rgba(255,255,255,0.7)", boxShadow: "0 0 12px rgba(0,255,255,0.9)"
          }} />
        </AbsoluteFill>
      );
    } else if (fx.effect === "strobe_flash" && d >= 0 && d < 0.36) {
      const period = 0.12;
      const cycle = (d % period) / period;
      out.push(<AbsoluteFill key={key} style={{ background: "#fff", opacity: 0.88 * (1 - cycle), pointerEvents: "none" }} />);
    } else if (fx.effect === "shockwave" && d >= 0 && d < dur) {
      const p = clamp(d / dur);
      const radius = Math.hypot(W, H) * 0.75 * p;
      out.push(
        <AbsoluteFill key={key} style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
          <div style={{
            position: "absolute", left: W / 2 - radius, top: H / 2 - radius, width: radius * 2, height: radius * 2,
            borderRadius: "50%", border: `${Math.max(2, 9 * (1 - p))}px solid rgba(255,255,255,${0.95 * (1 - p)})`,
            boxShadow: `0 0 ${35 * (1 - p)}px ${12 * (1 - p)}px #00E5FF`,
            opacity: 1 - p
          }} />
        </AbsoluteFill>
      );
    }
    if (fx.effect === "vignette_focus") {
      const k = bell(d, dur, 0.4);
      out.push(<AbsoluteFill key={key} style={{ background: `radial-gradient(ellipse 70% 60% at 50% 42%, transparent 40%, rgba(0,0,0,${0.7 * k}) 100%)` }} />);
    } else if (fx.effect === "light_sweep") {    // ánh quét chéo bóng loáng
      const k = clamp(d / Math.min(0.8, dur));
      if (k < 1) out.push(<AbsoluteFill key={key} style={{ mixBlendMode: "screen", overflow: "hidden" }}>
        <div style={{ position: "absolute", top: -H * 0.2, height: H * 1.4, width: W * 0.22, left: (k * 1.5 - 0.35) * W,
          transform: "rotate(20deg)", background: "linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent)" }} />
      </AbsoluteFill>);
    } else if (fx.effect === "sparkle") {        // hạt sáng lấp lánh bay lên quanh khung
      const k = bell(d, dur, 0.3);
      out.push(<AbsoluteFill key={key} style={{ mixBlendMode: "screen", pointerEvents: "none" }}>
        {Array.from({ length: 26 }, (_, i) => {
          const x = rnd(i + 1), sp = 0.08 + 0.12 * rnd(i + 50), tw = 0.5 + 0.5 * Math.sin(t * (6 + 6 * rnd(i + 9)) + i);
          const y = ((rnd(i + 20) - d * sp) % 1 + 1) % 1;
          const edge = x < 0.5 ? x * 0.5 : 0.75 + (x - 0.5) * 0.5;   // dồn hai bên, chừa giữa cho mặt người
          const s = u * (0.006 + 0.012 * rnd(i + 70));
          return <div key={i} style={{ position: "absolute", left: edge * W, top: y * H, width: s, height: s, borderRadius: "50%",
            background: i % 3 ? "#fff" : accent || "#FFC400", opacity: k * tw, boxShadow: `0 0 ${s * 3}px ${s}px ${i % 3 ? "rgba(255,255,255,.7)" : accent || "#FFC400"}` }} />;
        })}
      </AbsoluteFill>);
    } else if (fx.effect === "confetti") {       // pháo giấy rơi (chúc mừng / kết quả / lời kêu gọi cuối)
      const cols = [accent || "#FFC400", "#ffffff", "#C55A11", "#2EC4F1", "#FF4F8B"];
      const fade = clamp((dur - d) / 0.4);
      out.push(<AbsoluteFill key={key} style={{ pointerEvents: "none", overflow: "hidden" }}>
        {Array.from({ length: 60 }, (_, i) => {
          const delay = rnd(i + 3) * 0.5, tt = d - delay;
          if (tt < 0) return null;
          const x0 = rnd(i + 11), vx = (rnd(i + 31) - 0.5) * 0.25;
          const y = -0.05 + tt * (0.25 + 0.3 * rnd(i + 41)) + 0.35 * tt * tt;
          const x = x0 + vx * tt + 0.02 * Math.sin(tt * 6 + i);
          const w = u * (0.012 + 0.012 * rnd(i + 61));
          return <div key={i} style={{ position: "absolute", left: x * W, top: y * H, width: w, height: w * 0.45, background: cols[i % cols.length],
            transform: `rotate(${tt * 400 * (rnd(i + 5) - 0.5)}deg) scaleY(${Math.cos(tt * 9 + i)})`, opacity: fade }} />;
        })}
      </AbsoluteFill>);
    }
  }
  return out.length ? <>{out}</> : null;
}
