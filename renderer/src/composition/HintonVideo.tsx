import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";



import {



  AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, Video,



  continueRender, delayRender, spring, useCurrentFrame, useVideoConfig, Easing,



} from "remotion";



import { computeZ, type CompProps, type ImageItem, type Plan, type TextItem } from "./types";



import { centerFor, hashStr, Keep, keepsOf, mapSpan, mapTNext, sfxNatural, sfxUrl, speechSpans, sentenceCase, subtitleChunks } from "./timeline";



import { computeMotion } from "./motion";



import { fxExtra, FxOverlay } from "./fx";



import { BlurCard, SceneFx, activeSceneInfo, focusAmount, pipAmount, themeOf, getSceneLayout } from "./scenes";







export const BRAND = { navy: "#1F3864", orange: "#C55A11" };



export const FONT = "Phudu";



const SUB_LEAD = 0.08;



const LUT: Record<string, string> = {



  none: "",



  sang: "contrast(1.06) saturate(1.08) sepia(0.08) brightness(1.02)",



  nang_dong: "contrast(1.1) saturate(1.25)",



  toi_gian: "saturate(0.85) contrast(0.97) brightness(1.03)",



  dien_anh: "contrast(1.12) saturate(0.9) sepia(0.12)",



  am_ap: "contrast(1.05) saturate(1.12) sepia(0.14) brightness(1.02)",



  lanh: "contrast(1.06) saturate(1.04) hue-rotate(190deg) brightness(1.02)",



  trang_den: "grayscale(1) contrast(1.15) brightness(1.04)",



};







const abs = (base: string, u?: string | null) => (!u ? "" : /^https?:|^data:|^blob:/.test(u) ? u : `${base}${u}`);



const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));







function useFonts(base: string) {



  const [handle] = useState(() => delayRender("fonts"));



  useEffect(() => {



    const faces = [



      new FontFace(FONT, `url(${base}/fonts/Phudu_900Black.ttf)`, { weight: "900" }),



      new FontFace(FONT, `url(${base}/fonts/Phudu_800ExtraBold.ttf)`, { weight: "800" }),



      new FontFace(FONT, `url(${base}/fonts/Phudu_600SemiBold.ttf)`, { weight: "600" }),



      new FontFace(FONT, `url(${base}/fonts/Phudu_400Regular.ttf)`, { weight: "400" }),



      new FontFace("Be Vietnam Pro", `url(${base}/fonts/BeVietnamPro_400Regular.ttf)`, { weight: "400" }),



      new FontFace("Be Vietnam Pro", `url(${base}/fonts/BeVietnamPro_500Medium.ttf)`, { weight: "500" }),



      new FontFace("Be Vietnam Pro", `url(${base}/fonts/BeVietnamPro_600SemiBold.ttf)`, { weight: "600" }),



      new FontFace("Be Vietnam Pro", `url(${base}/fonts/BeVietnamPro_700Bold.ttf)`, { weight: "700 900" }),



      // bộ giao diện cảnh (scenes.tsx): chữ có chân in nghiêng + chữ kiểu lập trình — Google Fonts, OFL



      new FontFace("Playfair Display", `url(${base}/fonts/PlayfairDisplay-Italic-VF.ttf)`, { weight: "400 900", style: "italic" }),



      new FontFace("JetBrains Mono", `url(${base}/fonts/JetBrainsMono-VF.ttf)`, { weight: "100 800" }),



      new FontFace("Playfair Display", `url(${base}/fonts/PlayfairDisplay-VF.ttf)`, { weight: "400 900", style: "normal" }),



      new FontFace("iCiel Crocante", `url(${base}/fonts/ICIEL-Crocante.otf)`),



      new FontFace("iCielCrocante", `url(${base}/fonts/ICIEL-Crocante.otf)`),



    ];



    Promise.all(faces.map((f) => f.load().then((x) => (document.fonts as any).add(x)).catch(() => null)))



      .finally(() => continueRender(handle));



  }, [base, handle]);



}







/** Hook có con số: số chạy lên tới giá trị thật trong ~0,7 s ("95 → 100 triệu"); số ≥ 10 chạy từ 90%, số nhỏ chạy từ 0. */



function countUp(text: string, t: number) {



  const m = text.match(/(\d+(?:[.,]\d+)?)/);



  if (!m) return text;



  const raw = m[1], dec = /[.,]/.test(raw) ? raw.split(/[.,]/)[1].length : 0;



  const val = parseFloat(raw.replace(",", "."));



  if (!isFinite(val) || val <= 0) return text;



  const p = Easing.out(Easing.cubic)(clamp(t / 0.7));



  const from = val >= 10 ? val * 0.9 : 0;



  let cur = (from + (val - from) * p).toFixed(dec);



  if (raw.includes(",")) cur = cur.replace(".", ",");



  return text.replace(raw, cur);



}







/** Nảy kiểu spring: 0 -> hơi vượt -> 1 */



function pop(frame: number, fps: number, delay = 0) {



  return spring({ frame: frame - delay, fps, config: { damping: 11, stiffness: 180, mass: 0.6 } });



}







// ------------------------------------------------------------------ TRÌNH SỬA: VIDEO LÀM ĐỒNG HỒ



/** Trình sửa giữ 1 thẻ <video> thật (bản xem liền mạch có giọng). Video tự phát, KHÔNG bị trình phát Remotion tua lại;



 *  Remotion chỉ vẽ chữ/ảnh/hiệu ứng theo đúng video.currentTime -> hết giật lùi, phụ đề khớp lời. */



export const editorMedia: { video: HTMLVideoElement | null } = { video: null };







const NativeVideo: React.FC<{ style: React.CSSProperties }> = ({ style }) => {



  const ref = useRef<HTMLDivElement>(null);



  const attach = useCallback((d: HTMLDivElement | null) => {



    (ref as any).current = d;



    const v = editorMedia.video;



    if (v && d && v.parentElement !== d) {



      v.style.cssText = "width:100%;height:100%;object-fit:fill;display:block";



      d.appendChild(v);



    }



  }, []);



  useEffect(() => {



    const v = editorMedia.video, d = ref.current;



    if (v && d && v.parentElement !== d) {



      v.style.cssText = "width:100%;height:100%;object-fit:fill;display:block";



      d.appendChild(v);



    }



  });



  return <div ref={attach} style={style} />;



};







/** Video minh họa trong TRÌNH SỬA: chạy theo đồng hồ video chính — bấm dừng thì dừng, tua thì tua theo



 *  (thẻ <video loop autoPlay> cũ cứ tự chạy vòng dù đã dừng). t = giây tính từ lúc clip xuất hiện. */



const BrollVideo: React.FC<{ src: string; t: number; style: React.CSSProperties }> = ({ src, t, style }) => {



  const ref = useRef<HTMLVideoElement>(null);



  useEffect(() => {



    const v = ref.current, main = editorMedia.video;



    if (!v) return;



    const d = v.duration > 0 ? v.duration : 0;



    const want = d ? t % d : t;



    const playing = main ? !main.paused : false;



    if (Math.abs(v.currentTime - want) > (playing ? 0.35 : 0.04)) { try { v.currentTime = want; } catch { /* chưa tải xong */ } }



    if (playing && v.paused) v.play().catch(() => {});



    else if (!playing && !v.paused) v.pause();



  });



  return <video ref={ref} src={src} muted loop playsInline preload="auto" style={style} />;



};







// ------------------------------------------------------------------ VIDEO NỀN



// offthread = OffthreadVideo (cần remotion.exe — Windows Smart App Control chặn) chỉ khi KHÔNG có bản trung gian H.264



const SourceVideo: React.FC<{ src: string; startFrom: number; offthread: boolean; style: React.CSSProperties }> = ({ src, startFrom, offthread, style }) =>



  offthread



    ? <OffthreadVideo src={src} startFrom={startFrom} muted style={style} />



    : <Video src={src} startFrom={startFrom} muted style={style} pauseWhenBuffering={false} />;







function fxTransform(plan: Plan, keeps: Keep[], t: number, ki: number, fps: number, W: number, H: number) {



  let scale = 1, tx = 0, ty = 0, blur = 0;



  let gray = 0, rot = 0, bright = 1, sat = 1;



  if (plan.cut_zoom?.enabled && ki % 2 === 1) scale *= plan.cut_zoom.level || 1.1;



  for (const fx of plan.video_effects || []) {



    const at = mapTNext(keeps, fx.at);



    if (at === null) continue;



    const d = t - at;



    if (d < -0.05 || d > fx.dur + 0.4) continue;



    const dur = Math.max(0.2, fx.dur || 0.6);







    if (fx.effect === "crash_zoom") {



      // 💥 Crash Zoom giật sét đánh: vọt 1.68x cực đại trong 0.08s, nảy dội lò xo, motion blur & chớp sáng



      const inn = clamp(d / 0.08);



      const out = clamp((d - Math.max(0.18, dur - 0.22)) / 0.22);



      const p = Easing.out(Easing.back(2.2))(inn) * (1 - Easing.in(Easing.cubic)(out));



      scale *= 1 + 0.68 * p;



      if (d < 0.14) {



        blur = Math.max(blur, 12 * (1 - d / 0.14));



        bright *= 1 + 0.45 * (1 - d / 0.14);



      }



    } else if (fx.effect === "quake_hit") {



      // 🌋 Rung chấn cực mạnh: biên độ giật 7.5% W, xoay 4.5 độ, chớp sáng va đập



      if (d >= 0 && d <= dur) {



        const k = Math.exp(-3.2 * (d / dur)) * (1 - d / dur);



        scale *= 1 + 0.16 * k;



        tx += Math.sin(d * 140) * W * 0.075 * k;



        ty += Math.cos(d * 120) * H * 0.055 * k;



        rot += Math.sin(d * 95) * 4.5 * k;



        if (d < 0.16) {



          blur = Math.max(blur, 8 * (1 - d / 0.16));



          bright *= 1 + 0.4 * (1 - d / 0.16);



        }



      }



    } else if (fx.effect === "zoom_punch") {



      // 🥊 Zoom nhấn nảy mạnh: tăng vọt 1.45x, dội nảy lò xo, kèm nháy sáng nhẹ



      const inn = clamp(d / 0.1);



      const out = clamp((d - 0.1) / Math.max(0.15, dur - 0.1));



      const p = Easing.out(Easing.back(1.85))(inn) * (1 - Easing.in(Easing.cubic)(out));



      scale *= 1 + 0.45 * p;



      if (d < 0.12) {



        blur = Math.max(blur, 6 * (1 - d / 0.12));



        bright *= 1 + 0.18 * (1 - d / 0.12);



      }



    } else if (fx.effect === "recoil_kick") {



      // 🚀 Giật lùi phản lực: sụt lùi 0.82x trong 0.08s rồi bung nổ 1.40x



      if (d >= 0 && d <= dur) {



        if (d < 0.08) {



          scale *= 1 - 0.18 * Easing.out(Easing.cubic)(d / 0.08);



          ty += H * 0.025 * (d / 0.08);



        } else {



          const p = clamp((d - 0.08) / (dur - 0.08));



          const bounce = Easing.out(Easing.back(2.0))(clamp((d - 0.08) / 0.14)) * (1 - Easing.in(Easing.cubic)(p));



          scale *= 1 + 0.40 * bounce;



          ty += H * 0.035 * (1 - p);



          if (d - 0.08 < 0.12) bright *= 1 + 0.25 * (1 - (d - 0.08) / 0.12);



        }



      }



    } else if (fx.effect === "spin_punch") {



      // 🌀 Xoay vặn giật góc (Dutch tilt): xoay nghiêng 15 độ + zoom 1.45x



      const inn = clamp(d / 0.12);



      const out = clamp((d - Math.max(0.18, dur - 0.22)) / 0.22);



      const p = Easing.out(Easing.back(1.6))(inn) * (1 - Easing.in(Easing.cubic)(out));



      scale *= 1 + 0.45 * p;



      rot += 15.0 * p;



      if (d < 0.14) blur = Math.max(blur, 8 * (1 - d / 0.14));



    } else if (fx.effect === "rgb_glitch") {



      // ⚡ Nhiễu sóng Glitch & Tách RGB: giật ngang xé hình



      if (d >= 0 && d <= dur) {



        const step = Math.floor(d * 22);



        const rVal = Math.sin(step * 12.9898 + (fx.at || 1)) * 43758.5453;



        const rndVal = rVal - Math.floor(rVal);



        scale *= 1 + 0.09;



        tx += (rndVal - 0.5) * W * 0.075;



        ty += ((rndVal * 5) % 1 - 0.5) * H * 0.04;



        rot += (rndVal - 0.5) * 2.8;



        if (rndVal > 0.65) bright *= 1.35;



      }



    } else if (fx.effect === "strobe_flash") {



      // 💡 Chớp sáng giật nhịp liên hoàn: 3 nhịp strobe



      if (d >= 0 && d <= dur) {



        const period = 0.12;



        const cycle = (d % period) / period;



        if (d < period * 3) {



          bright *= 1 + 1.25 * (1 - cycle);



          scale *= 1 + 0.20 * (1 - cycle);



        }



      }



    } else if (fx.effect === "shockwave") {



      // 🌊 Sóng xung kích chấn động: nảy dội dồn dập



      if (d >= 0 && d <= dur) {



        const p = clamp(d / dur);



        scale *= 1 + 0.36 * Math.sin(p * Math.PI);



        bright *= 1 + 0.3 * (1 - p);



      }



    } else if (fx.effect === "face_zoom") {



      const inn = clamp(d / 0.32);



      const out = clamp((d - Math.max(0.35, dur - 0.35)) / 0.35);



      const p = Easing.out(Easing.back(1.5))(inn) * (1 - Easing.in(Easing.cubic)(out));



      scale *= 1 + 0.58 * p;



      ty += H * 0.04 * p;



    } else if (fx.effect === "slow_zoom") {



      scale *= 1 + 0.32 * clamp(d / Math.max(dur, 0.1));



    } else if (fx.effect === "shake" && d >= 0 && d <= dur) {



      const k = Math.exp(-2.2 * (d / dur)) * (1 - d / dur);



      scale *= 1 + 0.12 * k;



      tx += Math.sin(d * 55) * W * 0.048 * k;



      ty += Math.cos(d * 42) * H * 0.038 * k;



      rot += Math.sin(d * 38) * 3.2 * k;



    } else if (fx.effect === "bw_flash" && d >= 0 && d <= dur) {



      gray = 1;



      scale *= 1 + 0.18 * Math.sin(clamp(d / dur) * Math.PI);



      bright *= 1.3;



    } else if (fx.effect === "blur_bg" && d >= 0 && d <= dur) {



      blur = Math.max(blur, 22 * Math.min(1, d / 0.15, (dur - d) / 0.15));



    }



  }



  for (const tr of plan.transitions || []) {



    const at = mapTNext(keeps, tr.at);



    if (at === null) continue;



    const d = t - at;



    if (tr.effect === "whoosh_slide" && d > -0.14 && d < 0.16) {



      const p = d < 0 ? (d + 0.14) / 0.14 : 1 - d / 0.16;



      tx += (d < 0 ? -1 : 1) * W * 0.09 * p; blur = Math.max(blur, 10 * p);



    }



    if (tr.effect === "glitch" && d >= 0 && d < 0.22) {



      tx += (Math.sin(t * 400) > 0 ? 1 : -1) * W * 0.015;



    }



  }



  for (const it of plan.emphasis_text || []) {



    const m = mapSpan(keeps, it.start, it.end);



    if (!m || t < m[0] || t >= m[1]) continue;



    if ((it as any).bw_video || it.effect === "scene_strike" || (it as any).status === "error" || ((it as any).data && (it as any).data.status === "error")) {



      gray = Math.max(gray, 1.0);



    }



  }



  const x = fxExtra(plan, keeps, t, W, H);   // chuyển cảnh + hiệu ứng tự viết (fx.tsx)



  return { scale: scale * x.scale, tx: tx + x.tx, ty: ty + x.ty, blur: Math.max(blur, x.blur), gray: Math.max(gray, x.gray),



           rot: rot + x.rot, bright: bright * x.bright, sat: sat * x.sat };



}







/** Khi có thẻ ảnh kiểu card_focus: thu nhỏ người nói xuống nửa dưới, bo góc, nền tối phía sau. */



const VideoLayer: React.FC<{ p: CompProps; keeps: Keep[] }> = ({ p, keeps }) => {



  const frame = useCurrentFrame();



  const { fps } = useVideoConfig();



  const t = frame / fps;



  const { plan, width: W, height: H } = p;



  let f = 0;



  for (const im of plan.images) if (im.layout === "card_focus" || im.layout === "pointing_showcase" || im.layout === "leader_card") {



    const m = mapSpan(keeps, im.start, im.end);



    if (m) f = Math.max(f, Math.min(clamp((t - m[0]) / 0.25), clamp((m[1] - t) / 0.2)));



  }



  const ff = f > 0 ? 0 : focusAmount(plan, (a: number, b: number) => mapSpan(keeps, a, b), t);



  const scInfo = (f > 0 || ff > 0) ? { active: false, amount: 0, layout: "fullscreen" as const } : activeSceneInfo(plan, (a: number, b: number) => mapSpan(keeps, a, b), t);



  if (scInfo.active && scInfo.amount > 0) {



    const th = themeOf(plan);



    const e2 = Easing.out(Easing.cubic)(scInfo.amount), u = Math.min(W, H);



    const userGlobalBg = (plan as any).bg || (plan as any).scene_bg || (plan as any).video_bg;
    const sceneCustomBg = (scInfo.scene as any)?.card_bg || (scInfo.scene as any)?.data?.card_bg || (scInfo.scene as any)?.bg;
    const effectiveBg = sceneCustomBg || userGlobalBg;

    const bgGrad = effectiveBg
      ? (effectiveBg.startsWith("linear") || effectiveBg.startsWith("radial") || effectiveBg.startsWith("#") || effectiveBg.startsWith("rgb")
          ? effectiveBg
          : `linear-gradient(165deg, ${effectiveBg} 0%, #030813 100%)`)
      : (th.bg && (th.bg.startsWith("linear") || th.bg.startsWith("radial")))
      ? th.bg
      : th.key === "realestate"
      ? "radial-gradient(ellipse 90% 70% at 50% 40%, #0A2822 0%, #051814 50%, #020A08 100%)"
      : th.key === "hinton_reels"
      ? "linear-gradient(165deg, #0B0E14 0%, #05070A 100%)"
      : th.key === "dossier"
      ? "radial-gradient(ellipse 95% 75% at 50% 40%, #0F1318 0%, #080A0D 70%, #020304 100%)"
      : "linear-gradient(165deg, #071526 0%, #030813 100%)";







    // 1. TOÀN MÀN HÌNH (Fullscreen): Cảnh chiếm 100% màn hình, video nền mờ điện ảnh phía sau



    if (scInfo.layout === "fullscreen") {



      return (



        <AbsoluteFill style={{ background: bgGrad }}>



          <AbsoluteFill style={{ opacity: 1 - 0.78 * e2, filter: `blur(${16 * e2}px) brightness(${1 - 0.55 * e2})` }}>



            <VideoLayerInner p={p} keeps={keeps} />



          </AbsoluteFill>



        </AbsoluteFill>



      );



    }







    // 2. CHIA NỬA TRÊN / NỬA DƯỚI (Split Half: Người nói nửa trên 50%, hoạt ảnh nửa dưới 50%)



    if (scInfo.layout === "split_half") {



      const vidScale = 1 - 0.42 * e2;



      return (



        <AbsoluteFill style={{ background: bgGrad }}>



          <AbsoluteFill



            style={{



              transform: `translate(0px, ${-H * 0.255 * e2}px) scale(${vidScale})`,



              transformOrigin: "50% 40%",



              borderRadius: u * 0.04 * e2,



              overflow: "hidden",



              border: `${Math.max(2, u * 0.005)}px solid ${th.accent || "rgba(0,229,255,0.85)"}`,



              boxShadow: `0 ${u * 0.02}px ${u * 0.05}px rgba(0,0,0,${0.6 * e2}), 0 0 ${u * 0.03 * e2}px ${th.accent || "#00E5FF"}44`,



            }}



          >



            <VideoLayerInner p={p} keeps={keeps} />



          </AbsoluteFill>



        </AbsoluteFill>



      );



    }







    // 3. CHIA NỬA TRÁI / NỬA PHẢI (Split Side: Người nói nửa trái, hoạt ảnh nửa phải)



    if (scInfo.layout === "split_side") {



      const vidScale = 1 - 0.38 * e2;



      return (



        <AbsoluteFill style={{ background: bgGrad }}>



          <AbsoluteFill



            style={{



              transform: `translate(${-W * 0.24 * e2}px, 0px) scale(${vidScale})`,



              transformOrigin: "40% 50%",



              borderRadius: u * 0.04 * e2,



              overflow: "hidden",



              border: `${Math.max(2, u * 0.005)}px solid ${th.accent || "rgba(0,229,255,0.85)"}`,



              boxShadow: `0 ${u * 0.02}px ${u * 0.05}px rgba(0,0,0,${0.6 * e2}), 0 0 ${u * 0.03 * e2}px ${th.accent || "#00E5FF"}44`,



            }}



          >



            <VideoLayerInner p={p} keeps={keeps} />



          </AbsoluteFill>



        </AbsoluteFill>



      );



    }







    // 4. LỚP PHỦ TRỰC TIẾP (Overlay): Người nói full màn hình 100%, đồ họa nổi phía trên



    if (scInfo.layout === "overlay") {



      return (



        <AbsoluteFill>



          <AbsoluteFill style={{ filter: `brightness(${1 - 0.15 * e2})` }}>



            <VideoLayerInner p={p} keeps={keeps} />



          </AbsoluteFill>



        </AbsoluteFill>



      );



    }







    // 5. GÓC NHỎ (PiP Corner): Khi chủ đích muốn kiểu góc nhỏ



    if (scInfo.layout === "pip") {



      const sc = 1 - 0.7 * e2;



      return (



        <AbsoluteFill style={{ background: bgGrad }}>



          <AbsoluteFill



            style={{



              transform: `translate(${-W * 0.29 * e2}px, ${-H * 0.255 * e2}px) scale(${sc})`,



              transformOrigin: "50% 50%",



              borderRadius: u * 0.05 * e2 / sc,



              overflow: "hidden",



              border: `${u * 0.006 * e2 / sc}px solid ${th.accent || "rgba(0,229,255,0.85)"}`,



              boxShadow: `0 ${u * 0.02}px ${u * 0.06}px rgba(0,0,0,${0.5 * e2}), 0 0 ${u * 0.04 * e2}px ${th.accent || "#00E5FF"}44`,



            }}



          >



            <VideoLayerInner p={p} keeps={keeps} />



          </AbsoluteFill>



        </AbsoluteFill>



      );



    }



  }







  if (ff > 0) {



    const th = themeOf(plan), e2 = Easing.out(Easing.cubic)(ff), u = Math.min(W, H);



    const dark = th.key === "realestate" ? "#06221D" : th.key === "pastel" ? "#F6EEF8" : th.key === "dark" ? "#120909" : "#2B2E2B";



    return <AbsoluteFill style={{ background: dark }}>



      <AbsoluteFill style={{ transform: `translateY(${-H * 0.1 * e2}px) scale(${1 - 0.46 * e2})`, transformOrigin: "50% 45%",



        borderRadius: u * 0.07 * e2, overflow: "hidden", border: `${u * 0.008 * e2}px solid ${th.accent}`,



        boxShadow: `0 0 ${u * 0.06 * e2}px ${th.accent}` }}>



        <VideoLayerInner p={p} keeps={keeps} />



      </AbsoluteFill>



    </AbsoluteFill>;



  }



  if (f <= 0) return <VideoLayerInner p={p} keeps={keeps} />;



  const e = Easing.out(Easing.cubic)(f);



  return <AbsoluteFill style={{ background: "radial-gradient(90% 60% at 50% 40%, #3a3a3a 0%, #0b0b0b 100%)" }}>



    <AbsoluteFill style={{ transform: `translateY(${H * 0.2 * e}px) scale(${1 - 0.36 * e})`, transformOrigin: "50% 100%",



      borderRadius: W * 0.06 * e, overflow: "hidden", boxShadow: `0 0 ${W * 0.04}px rgba(0,0,0,${0.6 * e})` }}>



      <VideoLayerInner p={p} keeps={keeps} />



    </AbsoluteFill>



  </AbsoluteFill>;



};







const VideoLayerInner: React.FC<{ p: CompProps; keeps: Keep[] }> = ({ p, keeps }) => {



  const frame = useCurrentFrame();



  const { fps } = useVideoConfig();



  const { plan, width: W, height: H, fill } = p;



  const t = frame / fps;



  const src = abs(p.base, p.useSource ? (p.renderSrc || plan.source.url) : plan.source.proxy_url);



  const offthread = p.useSource && !p.renderSrc;



  const sa = plan.source.width / plan.source.height;



  const ki = Math.max(0, keeps.findIndex((k) => t < k.off + (k.e - k.s)));



  const fxx = fxTransform(plan, keeps, t, ki, fps, W, H);



  const cg = plan.color_grade || {};



  const cgSat = typeof cg.saturation === "number" ? cg.saturation / 100 : 1;



  const cgBri = typeof cg.brightness === "number" ? cg.brightness / 100 : 1;



  const cgCon = typeof cg.contrast === "number" ? cg.contrast / 100 : 1;



  const cgWarm = typeof cg.warmth === "number" ? cg.warmth : 0;



  const cgFilter = [



    cgSat !== 1 ? `saturate(${cgSat.toFixed(2)})` : "",



    cgBri !== 1 ? `brightness(${cgBri.toFixed(2)})` : "",



    cgCon !== 1 ? `contrast(${cgCon.toFixed(2)})` : "",



    cgWarm > 0 ? `sepia(${(cgWarm * 0.005).toFixed(2)})` : cgWarm < 0 ? `hue-rotate(${(cgWarm * 1.2).toFixed(1)}deg)` : "",



  ].filter(Boolean).join(" ");







  // Chỉnh da mặt & làm đẹp khuôn mặt (Face Beauty & Retouch)



  const fb = plan.face_beauty || {};



  const fbEnabled = fb.enabled ?? ((fb.smooth ?? 0) > 0 || (fb.brighten ?? 0) > 0 || (fb.rosy ?? 0) !== 0);



  const fbSmooth = fbEnabled ? clamp(fb.smooth ?? 0, 0, 100) : 0;



  const fbBrighten = fbEnabled ? clamp(fb.brighten ?? 0, 0, 100) : 0;



  const fbRosy = fbEnabled ? clamp(fb.rosy ?? 0, -50, 50) : 0;



  const fbClarity = fbEnabled ? clamp(fb.clarity ?? 50, 0, 100) : 50;







  const fbBri = fbBrighten > 0 ? 1 + (fbBrighten / 100) * 0.08 : 1;



  const fbCon = fbSmooth > 0 ? 1 - (fbSmooth / 100) * 0.02 : 1;



  const fbSep = fbRosy > 0 ? (fbRosy * 0.002) : 0;



  const fbHue = fbRosy < 0 ? (fbRosy * 0.25) : 0;



  const fbSat = fbRosy > 0 ? 1 + (fbRosy / 50) * 0.05 : 1;







  const fbColorFilter = [



    fbBri !== 1 ? `brightness(${fbBri.toFixed(3)})` : "",



    fbCon !== 1 ? `contrast(${fbCon.toFixed(3)})` : "",



    fbSep > 0 ? `sepia(${fbSep.toFixed(3)})` : "",



    fbHue !== 0 ? `hue-rotate(${fbHue.toFixed(1)}deg)` : "",



    fbSat !== 1 ? `saturate(${fbSat.toFixed(3)})` : "",



  ].filter(Boolean).join(" ");







  const filter = [



    LUT[plan.lut] || "",



    cgFilter,



    fbColorFilter,



    fbSmooth > 0 ? "url(#hinton-face-beauty-filter)" : "",



    fxx.gray ? `grayscale(${fxx.gray.toFixed(2)})` : "",



    fxx.blur ? `blur(${fxx.blur.toFixed(1)}px)` : "",



    fxx.bright !== 1 ? `brightness(${fxx.bright.toFixed(3)})` : "",



    fxx.sat !== 1 ? `saturate(${fxx.sat.toFixed(3)})` : "",



  ].filter(Boolean).join(" ").trim();



  const rot = fxx.rot ? ` rotate(${fxx.rot.toFixed(2)}deg)` : "";







  const blurDev = (fbSmooth / 100) * 2.2 + 0.8;



  const smoothRatio = (fbSmooth / 100) * 0.45;



  const sourceRatio = 1 - smoothRatio;



  const clarityMult = 1.0 + (fbClarity / 100) * 0.6;







  const beautySvg = fbEnabled && fbSmooth > 0 ? (



    <svg style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }} aria-hidden="true">



      <defs>



        <filter id="hinton-face-beauty-filter" colorInterpolationFilters="sRGB">



          <feGaussianBlur in="SourceGraphic" stdDeviation={blurDev.toFixed(2)} result="blur" />



          <feComposite in="SourceGraphic" in2="blur" operator="arithmetic" k2="1" k3="-1" result="highpass" />



          <feComposite in="blur" in2="SourceGraphic" operator="arithmetic" k1="0" k2={smoothRatio.toFixed(3)} k3={sourceRatio.toFixed(3)} result="smoothed" />



          <feComposite in="highpass" in2="smoothed" operator="arithmetic" k1="0" k2={clarityMult.toFixed(2)} k3="1" result="finalBeauty" />



        </filter>



      </defs>



    </svg>



  ) : null;







  const renderBeautyGlow = (originStr: string) => {



    if (!fbEnabled || (fbBrighten <= 0 && fbSmooth <= 0 && fbRosy === 0)) return null;



    return (



      <>



        {(fbBrighten > 0 || fbSmooth > 0) && (



          <AbsoluteFill



            style={{



              pointerEvents: "none",



              background: `radial-gradient(ellipse ${Math.round(W * 0.4)}px ${Math.round(H * 0.3)}px at ${originStr}, rgba(255, 245, 240, ${(fbBrighten * 0.0022 + fbSmooth * 0.0012).toFixed(3)}) 0%, rgba(255, 248, 245, ${(fbBrighten * 0.0008).toFixed(3)}) 40%, transparent 72%)`,



              mixBlendMode: "screen",



            }}



          />



        )}



        {fbRosy > 0 && (



          <AbsoluteFill



            style={{



              pointerEvents: "none",



              background: `radial-gradient(ellipse ${Math.round(W * 0.34)}px ${Math.round(H * 0.25)}px at ${originStr}, rgba(255, 175, 180, ${(fbRosy * 0.0018).toFixed(3)}) 0%, transparent 70%)`,



              mixBlendMode: "soft-light",



            }}



          />



        )}



      </>



    );



  };







  if (p.previewUrl && keeps.length) {



    // Trình sửa: phát 1 file liền mạch (đã cắt sẵn, có giọng) -> không tua giữa các đoạn, tiếng khớp hình



    const k = keeps[ki];



    const st = frameStyles(plan, k, W, H, sa);



    return (



      <AbsoluteFill style={{ backgroundColor: fill === "fit_color" ? BRAND.navy : "#000", overflow: "hidden" }}>



        {beautySvg}



        <AbsoluteFill style={{ transform: `translate(${fxx.tx}px, ${fxx.ty}px) scale(${fxx.scale})${rot}`, transformOrigin: st.origin, filter }}>



          {p.nativeClock ? <NativeVideo style={fill === "crop" ? st.cover : st.contain} /> : <>



            {fill === "fit_blur" && <Video src={p.previewUrl} muted style={{ ...st.cover, filter: "blur(40px) brightness(0.8)", transform: "scale(1.15)" }} />}



            <Video src={p.previewUrl} style={fill === "crop" ? st.cover : st.contain} />



          </>}



        </AbsoluteFill>



        {renderBeautyGlow(st.origin)}



      </AbsoluteFill>



    );



  }



  return (



    <AbsoluteFill style={{ backgroundColor: fill === "fit_color" ? BRAND.navy : "#000", overflow: "hidden" }}>



      {keeps.map((k, i) => {



        const from = Math.round(k.off * fps);



        const dur = Math.max(1, Math.round((k.off + (k.e - k.s)) * fps) - from);



        const c = centerFor(plan, k);



        let cover: React.CSSProperties;



        const z = c.zoom || 1;



        if (sa > W / H) {



          const h = H * z, w = h * sa;



          cover = { position: "absolute", height: h, width: w, top: (H - h) / 2, left: clamp(W / 2 - c.x * w, W - w, 0) };



        } else {



          const w = W * z, h = w / sa;



          cover = { position: "absolute", width: w, height: h, left: (W - w) / 2, top: clamp(H * 0.38 - c.y * h, H - h, 0) };



        }



        let contain: React.CSSProperties;



        if (sa > W / H) { const w = W, h = w / sa; contain = { position: "absolute", width: w, height: h, left: 0, top: (H - h) / 2 }; }



        else { const h = H, w = h * sa; contain = { position: "absolute", width: w, height: h, top: 0, left: (W - w) / 2 }; }



        const origin = `${(c.x * 100).toFixed(1)}% ${(c.y * 100).toFixed(1)}%`;



        return (



          <Sequence key={`${k.s}-${i}`} from={from} durationInFrames={dur} layout="none">



            <AbsoluteFill style={{ transform: `translate(${fxx.tx}px, ${fxx.ty}px) scale(${fxx.scale})${rot}`, transformOrigin: origin, filter }}>



              {fill === "fit_blur" && (



                <SourceVideo src={src} startFrom={Math.round(k.s * fps)} offthread={offthread}



                  style={{ ...cover, filter: "blur(40px) brightness(0.8)", transform: "scale(1.15)" }} />



              )}



              <SourceVideo src={src} startFrom={Math.round(k.s * fps)} offthread={offthread}



                style={fill === "crop" ? cover : contain} />



            </AbsoluteFill>



            {renderBeautyGlow(origin)}



          </Sequence>



        );



      })}



    </AbsoluteFill>



  );



};







function frameStyles(plan: Plan, k: Keep, W: number, H: number, sa: number) {



  const c = centerFor(plan, k);



  const z = c.zoom || 1;



  let cover: React.CSSProperties, contain: React.CSSProperties;



  if (sa > W / H) { const h = H * z, w = h * sa; cover = { position: "absolute", height: h, width: w, top: (H - h) / 2, left: clamp(W / 2 - c.x * w, W - w, 0) }; }



  else { const w = W * z, h = w / sa; cover = { position: "absolute", width: w, height: h, left: (W - w) / 2, top: clamp(H * 0.38 - c.y * h, H - h, 0) }; }



  if (sa > W / H) { const w = W, h = w / sa; contain = { position: "absolute", width: w, height: h, left: 0, top: (H - h) / 2 }; }



  else { const h = H, w = h * sa; contain = { position: "absolute", width: w, height: h, top: 0, left: (W - w) / 2 }; }



  return { cover, contain, origin: `${(c.x * 100).toFixed(1)}% ${(c.y * 100).toFixed(1)}%` };



}







// ------------------------------------------------------------------ CHỮ



const stroke = (px: number, color = "#000") => ({



  WebkitTextStroke: `${px}px ${color}`, paintOrder: "stroke fill" as any,



  textShadow: `0 ${px * 0.8}px ${px * 1.6}px rgba(0,0,0,.45)`,



});







const Subtitles: React.FC<{ p: CompProps; keeps: Keep[] }> = ({ p, keeps }) => {



  const frame = useCurrentFrame();



  const { fps } = useVideoConfig();



  const { plan, width: W, height: H } = p;



  const s = plan.subtitles;



  const chunks = useMemo(() => subtitleChunks(plan.words, keeps), [plan.words, keeps]);



  if (!s?.enabled) return null;



  const currentSec = frame / fps;
  const t = currentSec + SUB_LEAD;  // hiện sớm hơn lời ~0,08s để mắt kịp đọc

  // 1. TẮT HOÀN TOÀN PHỤ ĐỀ KHI ĐANG CHIẾU BẤT KỲ CẢNH HOẠT ẢNH/ĐỒ HỌA NÀO (scene_*)
  // Cảnh hoạt ảnh đã thể hiện chữ và thẻ đồ hoạ trực quan -> Ẩn toàn bộ phụ đề để không bao giờ bị đè chữ
  for (let idx = 0; idx < plan.emphasis_text.length; idx++) {
    const it = plan.emphasis_text[idx];
    if (it.effect?.startsWith("scene_") && !it.hidden) {
      const m = mapSpan(keeps, it.start, it.end);
      if (m && ((currentSec >= m[0] - 0.2 && currentSec <= m[1] + 0.2) || (t >= m[0] - 0.2 && t <= m[1] + 0.2))) {
        return null;
      }
    }
  }

  // 2. Tắt phụ đề khi đang chiếu Hook mở đầu
  if (plan.hook && !plan.hook.hidden) {
    const m = mapSpan(keeps, plan.hook.start, plan.hook.end);
    if (m && ((currentSec >= m[0] - 0.1 && currentSec <= m[1] + 0.1) || (t >= m[0] - 0.1 && t <= m[1] + 0.1))) return null;
  }

  // 3. Tắt phụ đề khi đang chiếu Chữ Nhấn (emphasis_text) ở khu vực nửa dưới màn hình để không bao giờ bị đè 2 lớp chữ
  for (const it of plan.emphasis_text) if (!it.hidden && !it.effect?.startsWith("scene_")) {
    const m = mapSpan(keeps, it.start, it.end);
    if (m && ((currentSec >= m[0] - 0.1 && currentSec <= m[1] + 0.1) || (t >= m[0] - 0.1 && t <= m[1] + 0.1))) {
      const ey = it.y ?? 0.72;
      if (ey >= 0.40) return null;
    }
  }

  // Tự động né/tránh đè lên ảnh hoặc video:
  const activeBottomImg = (plan.images || []).find((im) => {
    if (im.hidden) return false;
    const m = mapSpan(keeps, im.start, im.end);
    if (!m || t < m[0] || t >= m[1]) return false;
    if (im.layout === "full" || im.layout === "broll_full") return true;
    const iy = im.y ?? 0.5;
    return iy >= 0.52;
  });

  if (activeBottomImg && (activeBottomImg.layout === "full" || activeBottomImg.layout === "broll_full")) return null;

  const targetSubY = activeBottomImg
    ? 0.20
    : ((s.y !== undefined && s.y !== null && (s.y <= 0.22 || s.y >= 0.68)) ? s.y : 0.76);







  if (s.style === "serif_line") return <SerifLineSub p={p} keeps={keeps} t={t} targetY={targetSubY} />;



  if (s.style === "keyword_big") return <KeywordSub p={p} keeps={keeps} t={t} targetY={targetSubY} />;



  const c = chunks.find((x) => t >= x.s && t < x.e);



  if (!c) return null;



  const vertical = H / W > 1.3;



  const fs = Math.min(W, H) * (vertical ? 0.1 : 0.075) * (s.size || 1);



  const appear = clamp((t - c.s) / 0.08);



  return (



    <AbsoluteFill style={{ pointerEvents: "none" }}>



      <div style={{



        position: "absolute", left: W * 0.07, right: W * (vertical ? 0.13 : 0.07), top: H * targetSubY,



        transform: `translateY(-50%) scale(${0.92 + 0.08 * appear})`, textAlign: "center",



        fontFamily: s.font || FONT, fontWeight: s.weight ?? 900, fontStyle: s.italic ? "italic" : "normal", fontSize: fs, lineHeight: 1.34, color: s.color, letterSpacing: fs * 0.01,



      }}>



        <span style={s.style === "box" ? { background: "rgba(0,0,0,.72)", padding: `${fs * 0.08}px ${fs * 0.25}px`, borderRadius: fs * 0.15 } : {}}>



          {c.words.map((w, i) => {



            const active = s.style !== "plain" && t >= w.s && (i === c.words.length - 1 || t < c.words[i + 1].s);



            // Hiệu ứng chữ nổi 3D chạy theo lời nói phong cách Bùi Hữu Thắng (vàng nổi bật + viền đen dập nổi)



            const activeShadow = `0 4px 0 #000, 0 6px 0 #000, 0 8px 16px rgba(0,0,0,0.85), 0 0 24px ${s.accent || "#FFD400"}99`;



            const normalShadow = s.style === "box" ? undefined : `0 3px 0 #000, 0 5px 12px rgba(0,0,0,0.8)`;



            return (



              <span key={i} style={{



                display: "inline-block",



                margin: `0 ${fs * 0.12}px`,



                color: active ? (s.accent || "#FFD400") : (s.color || "#FFFFFF"),



                transform: active ? "translateY(-4px) scale(1.14)" : "none",



                transition: "transform 0.08s ease-out, color 0.08s ease-out",



                WebkitTextStroke: active ? `${Math.max(2, fs * 0.085)}px #000` : `${Math.max(1.5, fs * 0.07)}px #000`,



                paintOrder: "stroke fill" as any,



                textShadow: active ? activeShadow : normalShadow,



              }}>{w.t}</span>



            );



          })}



        </span>



      </div>



    </AbsoluteFill>



  );



};







// ---- Phụ đề 2 tầng kiểu Hinton Reels: chữ nhỏ trắng + CỤM TỪ KHÓA TO màu nhấn



const SUB_STOP = new Set("và là thì mà của có được này nó cho các những một như để với cái bây giờ đã sẽ đang em anh chị mình rất lại cũng khi nếu vì nên ra vào nhé nha ạ ơi ở trong đi thế đấy đó luôn rồi không chưa hay hoặc thật".split(" "));



function keyIndex(ws: { t: string }[]): [number, number] {



  let best = 0, bs = -99;



  ws.forEach((w, i) => {



    const x = w.t.toLowerCase();



    let sc = SUB_STOP.has(x) ? -5 : x.length * 0.35;



    if (/\d/.test(x)) sc += 5;



    if (/^[A-ZĐ]{2,}$/.test(w.t) || /^(ai|app|crm|kpi|web)$/i.test(x)) sc += 4;



    if (sc > bs) { bs = sc; best = i; }



  });



  // cụm 2 từ (từ ghép): "doanh nghiệp", "quản trị", "câu lệnh"



  const nx = ws[best + 1];



  if (nx && !SUB_STOP.has(nx.t.toLowerCase()) && (ws[best].t + nx.t).length <= 13) return [best, best + 1];



  return [best, best];



}



const KeywordSub: React.FC<{ p: CompProps; keeps: Keep[]; t: number; targetY?: number }> = ({ p, keeps, t, targetY }) => {



  const { fps } = useVideoConfig();



  const { plan, width: W, height: H } = p;



  const s = plan.subtitles;



  const chunks = useMemo(() => subtitleChunks(plan.words, keeps, 4, 24), [plan.words, keeps]);



  const c = chunks.find((x) => t >= x.s && t < x.e);



  if (!c) return null;



  const [a, b] = keyIndex(c.words);



  const big = Math.min(W, H) * 0.115 * (s.size || 1), small = big * 0.42;



  const pre = c.words.slice(0, a).map((w) => w.t).join(" "), key = c.words.slice(a, b + 1).map((w) => w.t).join(" "),



    post = c.words.slice(b + 1).map((w) => w.t).join(" ");



  const sp = spring({ frame: Math.round((t - c.s) * fps), fps, config: { damping: 12, stiffness: 210, mass: 0.5 } });



  const subFont = s.font || FONT;



  const subWeight = s.weight ?? 900;



  const line = (txt: string, size: number, color: string, extra: React.CSSProperties = {}) => txt ? (



    <div style={{ fontFamily: subFont, fontWeight: subWeight, fontStyle: s.italic ? "italic" : "normal", fontSize: size, lineHeight: 1.30, margin: `${size * 0.08}px 0`, color, ...stroke(size * 0.07), ...extra }}>{txt}</div>) : null;



  return (



    <AbsoluteFill style={{ pointerEvents: "none" }}>



      <div style={{ position: "absolute", left: W * 0.06, right: W * 0.06, top: H * (targetY ?? s.y ?? 0.7), transform: "translateY(-50%)", textAlign: "center" }}>



        {line(pre, small, s.color, { fontWeight: 600, fontFamily: "Be Vietnam Pro" })}



        {line(key, big, s.accent, { transform: `scale(${0.7 + 0.3 * sp})`, textShadow: "0 6px 18px rgba(0,0,0,.45)",



          ...(themeOf(plan).keyword ? { fontFamily: themeOf(plan).keyword, fontStyle: themeOf(plan).keywordStyle, textTransform: "lowercase" as const } : {}) })}



        {line(post, small, s.color, { fontWeight: 600, fontFamily: "Be Vietnam Pro" })}



      </div>



    </AbsoluteFill>



  );



};







// ---- Phụ đề Editorial: chữ có chân, 1 dòng ≤ 6 chữ, chữ đang đọc đổi màu nhấn



const SerifLineSub: React.FC<{ p: CompProps; keeps: Keep[]; t: number; targetY?: number }> = ({ p, keeps, t, targetY }) => {



  const { plan, width: W, height: H } = p;



  const s = plan.subtitles;



  const chunks = useMemo(() => subtitleChunks(plan.words, keeps, 6, 30), [plan.words, keeps]);



  const c = chunks.find((x) => t >= x.s && t < x.e);



  if (!c) return null;



  const fs = Math.min(W, H) * 0.046 * (s.size || 1);



  return <AbsoluteFill style={{ pointerEvents: "none" }}>



    <div style={{ position: "absolute", left: W * 0.08, right: W * 0.08, top: H * (targetY ?? s.y ?? 0.77), transform: "translateY(-50%)", textAlign: "center",



      fontFamily: s.font || "Playfair Display", fontWeight: s.weight ?? 700, fontStyle: s.italic ? "italic" : "normal", fontSize: fs, color: s.color || "#F4EFEA", textShadow: `0 0 ${fs * 0.08}px rgba(0,0,0,.95), 0 ${fs * 0.05}px ${fs * 0.14}px rgba(0,0,0,.9), 0 0 ${fs * 0.45}px rgba(0,0,0,.75)`,



      WebkitTextStroke: `${Math.max(1, fs * 0.025)}px rgba(0,0,0,.55)`, paintOrder: "stroke fill" as any }}>



      {c.words.map((w, i) => {



        const active = t >= w.s && (i === c.words.length - 1 || t < c.words[i + 1].s);



        // chữ GỐC viết như câu thường: đầu câu hoa, giữa câu thường, giữ hoa tên riêng (chunk mặc định in hoa cho phụ đề Phudu)



        const raw = sentenceCase(plan.words[w.id]?.w || w.t, i === 0 && !!w.cap);



        return <span key={i} style={{ color: active ? s.accent : undefined, margin: `0 ${fs * 0.12}px` }}>{raw}</span>;



      })}



    </div>



  </AbsoluteFill>;



};







// ---- Editorial: vạch nhấn nhỏ góc trên-trái + nhãn cố định ở đỉnh (vd "VIDEO NÀY ĐƯỢC EDIT 100% BẰNG AI")



const EditorialChrome: React.FC<{ p: CompProps }> = ({ p }) => {



  const { plan, width: W, height: H } = p;



  const th = themeOf(plan);



  if (!th.dash) return null;



  const u = Math.min(W, H);



  const badge = "";   // Thắng 30/10: bỏ nhãn cố định ở đỉnh ("VIDEO NÀY ĐƯỢC EDIT 100% BẰNG AI")



  return <AbsoluteFill style={{ pointerEvents: "none" }}>



    <div style={{ position: "absolute", left: W * 0.06, top: H * 0.022, width: u * 0.05, height: Math.max(2, u * 0.004), background: th.accent }} />



    {badge && <div style={{ position: "absolute", left: 0, right: 0, top: H * 0.03, textAlign: "center", fontFamily: "Be Vietnam Pro", fontWeight: 700,



      fontSize: u * 0.022, letterSpacing: u * 0.002, color: th.accent, textTransform: "uppercase", lineHeight: 1.25,



      padding: `0 ${W * 0.2}px`, textShadow: "0 0 3px rgba(0,0,0,.95), 0 1px 8px rgba(0,0,0,.85)" }}>{badge}</div>}



  </AbsoluteFill>;



};







// ---- Thanh tiến trình + nút kêu gọi cuối video



const ReelsChrome: React.FC<{ p: CompProps; total: number }> = ({ p, total }) => {



  const frame = useCurrentFrame();



  const { fps } = useVideoConfig();



  const t = frame / fps;



  const { plan, width: W, height: H } = p;



  const ac = plan.subtitles?.accent || "#FFC400";



  const u = Math.min(W, H);



  const cta = plan.cta;



  const ctaStart = cta ? Math.max(0, total - (cta.sec ?? 4)) : 1e9;



  const k = spring({ frame: frame - Math.round(ctaStart * fps), fps, config: { damping: 12, stiffness: 180, mass: 0.6 } });



  return <AbsoluteFill style={{ pointerEvents: "none" }}>



    {plan.progress_bar && <div style={{ position: "absolute", left: 0, bottom: 0, height: Math.max(3, H * 0.005), width: `${clamp(t / Math.max(total, 0.1)) * 100}%`, background: ac }} />}



    {cta && t >= ctaStart && <div style={{ position: "absolute", left: "50%", top: H * 0.86, transform: `translate(-50%,-50%) scale(${k})`, whiteSpace: "nowrap",



      background: ac, color: "#111", fontFamily: "Be Vietnam Pro", fontWeight: 700, fontSize: u * 0.038, padding: `${u * 0.016}px ${u * 0.04}px`,



      borderRadius: 999, boxShadow: "0 8px 24px rgba(0,0,0,.35)" }}>{cta.text}</div>}



  </AbsoluteFill>;



};







export const TextFx: React.FC<{ item: TextItem; W: number; H: number; dur: number; hook?: boolean; ed?: string }> = ({ item, W, H, dur, hook, ed }) => {



  const frame = useCurrentFrame();



  const { fps } = useVideoConfig();



  const t = frame / fps;



  if (ed) {



    // Editorial: hook / câu nổi bật bằng chữ có chân, viết như câu thường; câu nổi bật có nền tô màu nhấn quét ngang



    const u = Math.min(W, H), k = pop(frame, fps), out2 = clamp((dur - t) / 0.15);



    const low = item.text.toLocaleLowerCase("vi");



    let txt = low.charAt(0).toLocaleUpperCase("vi") + low.slice(1);



    if (hook) txt = countUp(txt, t);



    const sweep = Easing.out(Easing.cubic)(clamp((t - 0.15) / 0.4));



    return <div style={{ position: "absolute", left: (item.x ?? 0.5) * W, top: (item.y ?? (hook ? 0.3 : 0.36)) * H, width: W * 0.84,



      transform: `translate(-50%,-50%) scale(${0.9 + 0.1 * k})`, opacity: out2 * clamp(k * 1.5), textAlign: "center",



      fontFamily: item.font || "Playfair Display", fontWeight: item.weight ?? 700, fontStyle: item.italic ? "italic" : "normal", fontSize: u * (hook ? 0.1 : 0.075) * (item.size || 1), lineHeight: 1.18, color: "#F4EFEA",



      textShadow: "0 0 6px rgba(0,0,0,.9), 0 4px 18px rgba(0,0,0,.75)" }}>



      {hook ? (



        <div>



          {(item as any).topic && (



            <div style={{



              display: "inline-block", padding: "4px 14px", borderRadius: 999,



              background: (item as any).badge_bg || "linear-gradient(135deg, #FF3B30, #FF9500)", color: "#FFFFFF",



              fontFamily: "Be Vietnam Pro", fontWeight: 800, fontSize: u * 0.034,



              letterSpacing: 0.5, marginBottom: u * 0.016, boxShadow: "0 4px 16px rgba(255, 59, 48, 0.45)"



            }}>



              {(item as any).topic}



            </div>



          )}



          <div>{txt}</div>



        </div>



      ) : <span style={{ backgroundImage: `linear-gradient(${ed}d9, ${ed}d9)`, backgroundRepeat: "no-repeat",



        backgroundSize: `${sweep * 100}% 86%`, backgroundPosition: "0 62%", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone",



        padding: `0 ${u * 0.012}px`, textShadow: "none" } as React.CSSProperties}>{txt}</span>}



    </div>;



  }



  const base = Math.min(W, H) * (hook ? 0.095 : 0.13) * (item.size || 1);



  const out = clamp((dur - t) / 0.15);



  let transform = "", opacity = out, text = item.text;



  if (item.effect === "pop_big") {



    const s = pop(frame, fps);



    transform = `scale(${s})`;



  } else if (item.effect === "slide_in") {



    const p = Easing.out(Easing.cubic)(clamp(t / 0.3));



    transform = `translateX(${(1 - p) * -W * 0.25}px)`; opacity *= p;



  } else if (item.effect === "typewriter") {



    const n = Math.ceil(text.length * clamp(t / Math.max(0.25, Math.min(0.8, text.length * 0.04))));



    text = text.slice(0, n);



  } else if (item.effect === "pop_3d") {          // chữ khối 3D: nảy + nghiêng nhẹ rồi về thẳng



    const s = pop(frame, fps);



    transform = `perspective(${W}px) rotateX(${(1 - clamp(t / 0.35)) * 25}deg) scale(${s})`;



  } else if (item.effect === "text_behind_head") {



    opacity *= 0.92 * clamp(t / 0.25);



    transform = `scale(${1 + 0.05 * t})`;



  }



  if (hook) text = countUp(text, t);



  const big = item.effect === "text_behind_head";



  const defY = hook ? 0.16 : (big ? 0.23 : 0.72);



  let yNorm = item.y ?? defY;



  // QUY TẮC BẤT DI BẤT DỊCH: CHỮ KHÔNG BAO GIỜ ĐƯỢC CHE MẶT NGƯỜI NÓI (khoảng 0.22 - 0.68)



  if (!big && !hook && yNorm > 0.22 && yNorm < 0.68) {



    yNorm = 0.72;



  }



  const x = (item.x ?? 0.5) * W, y = yNorm * H;



  return (



    <div style={{



      position: "absolute", left: x, top: y, transform: `translate(-50%, -50%) ${transform}`, opacity,



      width: W * 0.9, textAlign: "center", fontFamily: item.font || FONT, fontWeight: item.weight ?? 900, fontStyle: item.italic ? "italic" : "normal",



      fontSize: big ? base * 1.9 : base, lineHeight: 1.02, color: hook ? (item.color || "#FFFFFF") : item.color || BRAND.orange,



      maskImage: big && !item.cutout_url ? "linear-gradient(to bottom, #fff 0%, #fff 40%, rgba(255,255,255,0.7) 65%, transparent 95%)" : undefined,



      WebkitMaskImage: big && !item.cutout_url ? "linear-gradient(to bottom, #fff 0%, #fff 40%, rgba(255,255,255,0.7) 65%, transparent 95%)" : undefined,



    }}>



      {hook ? (() => {



        const parts = text.includes("|") ? text.split("|").map(s => s.trim()).filter(Boolean) : null;



        if (parts && parts.length >= 2) {



          const lead = parts[0];



          const mid = parts[1];



          const tag = parts[2] || (item as any).topic;



          return (



            <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: base * 0.08 }}>



              {lead && (



                <div style={{



                  fontFamily: "Playfair Display, serif", fontStyle: "italic", fontWeight: 700,



                  fontSize: base * 0.55, color: "#F4EFEA", textShadow: "0 2px 10px rgba(0,0,0,0.85)"



                }}>



                  {lead}



                </div>



              )}



              <div style={{



                fontFamily: item.font || "Phudu, sans-serif", fontWeight: item.weight ?? 900,



                fontSize: base * 1.35, color: item.color || "#00E5FF", textTransform: "uppercase",



                letterSpacing: "0.04em", lineHeight: 1.05,



                textShadow: `0 2px 0 #008899, 0 4px 0 #007788, 0 6px 0 #005566, 0 8px 20px rgba(0,0,0,0.9), 0 0 28px ${item.color || "#00E5FF"}99`



              }}>



                {mid}



              </div>



              {tag && (



                <div style={{



                  display: "inline-block", padding: `${base * 0.08}px ${base * 0.26}px`, borderRadius: 999,



                  background: "rgba(6, 28, 24, 0.90)", border: "1.5px solid rgba(0, 229, 255, 0.65)",



                  boxShadow: "0 4px 18px rgba(0, 229, 255, 0.35)", color: "#FFFFFF",



                  fontFamily: "Be Vietnam Pro, sans-serif", fontWeight: 900, fontSize: base * 0.42,



                  letterSpacing: 1.2, textTransform: "uppercase"



                }}>



                  {tag}



                </div>



              )}



            </div>



          );



        }



        return (



          <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center" }}>



            {(item as any).topic && (



              <div style={{



                display: "inline-block", padding: `${base * 0.08}px ${base * 0.22}px`, borderRadius: 999,



                background: (item as any).badge_bg || "linear-gradient(135deg, #00E5FF, #007799)", color: "#FFFFFF",



                fontFamily: "Be Vietnam Pro", fontWeight: 800, fontSize: base * 0.4,



                letterSpacing: 0.5, marginBottom: base * 0.14, boxShadow: "0 4px 16px rgba(0, 229, 255, 0.45)",



                border: "1px solid rgba(255, 255, 255, 0.35)"



              }}>



                {(item as any).topic}



              </div>



            )}



            <span style={{



              background: "rgba(10, 16, 30, 0.94)", border: "1.5px solid rgba(0, 229, 255, 0.55)",



              boxShadow: `0 ${base * 0.1}px ${base * 0.25}px rgba(0, 0, 0, 0.75), 0 0 25px rgba(0, 229, 255, 0.3)`,



              padding: `${base * 0.12}px ${base * 0.32}px`, borderRadius: base * 0.15,



              boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone", lineHeight: 1.32,



              color: item.color || "#00E5FF", fontFamily: item.font || "Phudu", fontWeight: 900,



              textShadow: "0 2px 0 #007788, 0 4px 12px rgba(0,0,0,0.85)"



            }}>{text}</span>



          </div>



        );



      })() : (



        item.effect === "pop_3d"



          ? <span style={{ color: item.color || BRAND.orange, WebkitTextStroke: `${base * 0.02}px #fff`, paintOrder: "stroke fill" as any,



              textShadow: Array.from({ length: 8 }, (_, i) => `0 ${(i + 1) * base * 0.012}px 0 rgba(0,0,0,${0.55 - i * 0.03})`).join(", ")



                + `, 0 ${base * 0.16}px ${base * 0.22}px rgba(0,0,0,.55)` }}>{text}</span>



          : <span style={{ ...stroke(base * (big ? 0.03 : 0.07), big ? "rgba(0,0,0,.5)" : "#fff"), color: item.color || BRAND.orange }}>{text}</span>



      )}



    </div>



  );



};







// ------------------------------------------------------------------ ẢNH (12 kiểu, 6.4b-B)



const ImageFx: React.FC<{ item: ImageItem; W: number; H: number; dur: number; base: string; illus: boolean; render?: boolean; accent?: string }> = ({ item, W, H, dur, base, illus, render, accent }) => {



  // Căn chỉnh vị trí & thu phóng ảnh/video bên trong khung (Crop / Pan / Zoom trong khung)



  const cropX = item.crop?.x ?? 50;



  const cropY = item.crop?.y ?? 50;



  const cropZoom = item.crop?.zoom ?? 1;



  const cropFit = item.crop?.fit ?? "cover";







  // Video chèn (B-roll): dùng chung 12 kiểu chèn của ảnh; không tiếng (giọng người nói vẫn chạy)



  // Media là HÀM gọi thẳng, KHÔNG phải component lồng: component khai báo trong component bị React gỡ/tạo lại mỗi



  // khung hình -> thẻ <video> tải lại liên tục, ảnh/clip nháy qua lại.



  const Media = ({ src: sMedia, style }: { src: string; style?: React.CSSProperties }) => {



    if (item.card && (!sMedia || sMedia === "card")) {



      // Thẻ minh họa tự vẽ (khi chưa có ảnh/video thật): nền tối sang + quầng màu nhấn chuyển động,



      // biểu tượng lơ lửng, từ khóa nảy vào, vệt sáng quét qua — "động", không phải ảnh tĩnh.



      const ac = item.card.color || accent || "#FFC400", u = Math.min(W, H);



      const { width: _w, height: _h, objectFit: _o, ...rest } = (style || {}) as any;



      const full = _h === "100%";



      const ft = frame / fps;



      const gx = 30 + 25 * Math.sin(ft * 0.9), gy = 25 + 15 * Math.cos(ft * 0.7);



      const bob = Math.sin(ft * 3) * u * 0.008;



      const kIn = spring({ frame: frame - 5, fps, config: { damping: 11, stiffness: 160 } });



      const sweep = ((ft % 2.6) / 2.6) * 260 - 80;



      return <div style={{ ...rest, position: "relative", width: "100%", height: full ? "100%" : undefined, aspectRatio: full ? undefined : "4 / 3", display: "flex",



        flexDirection: "column", alignItems: "center", justifyContent: "center", gap: u * 0.02, overflow: "hidden",



        background: `radial-gradient(70% 60% at ${gx}% ${gy}%, ${ac}AA 0%, ${ac}33 40%, transparent 70%), linear-gradient(160deg, #1b1b1f 0%, #0b0b0d 100%)` }}>



        <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px)", backgroundSize: `${u * 0.03}px ${u * 0.03}px` }} />



        <div style={{ position: "absolute", top: 0, bottom: 0, left: `${sweep}%`, width: "22%", transform: "skewX(-18deg)",



          background: "linear-gradient(90deg, transparent, rgba(255,255,255,.12), transparent)" }} />



        <div style={{ fontSize: u * (full ? 0.26 : 0.15), lineHeight: 1, transform: `translateY(${bob}px) scale(${0.6 + 0.4 * kIn})`,



          filter: `drop-shadow(0 0 ${u * 0.03}px ${ac}88)` }}>{item.card.icon}</div>



        <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: u * (full ? 0.09 : 0.06), color: ac, textAlign: "center", padding: `0 ${u * 0.04}px`,



          lineHeight: 1.02, letterSpacing: "0.01em", transform: `scale(${kIn})`, textShadow: "0 4px 18px rgba(0,0,0,.6)" }}>{item.card.text}</div>



      </div>;



    }



    const effFit = item.crop?.fit || cropFit || "cover";
    const effX = item.crop?.x ?? cropX ?? 50;
    const effY = item.crop?.y ?? cropY ?? 50;
    const effZoom = item.crop?.zoom ?? cropZoom ?? 1;

    // Pan offset: khi người dùng dịch chuyển vị trí (effX, effY)
    const panX = (50 - effX) * 0.5 * Math.max(0.6, effZoom - 0.3);
    const panY = (50 - effY) * 0.5 * Math.max(0.6, effZoom - 0.3);
    const cropTf = `translate(${panX}%, ${panY}%) scale(${effZoom})`;

    const finalStyle: React.CSSProperties = {
      ...style,
      objectFit: effFit,
      objectPosition: `${effX}% ${effY}%`,
      transform: style?.transform ? `${style.transform} ${cropTf}` : cropTf,
      transformOrigin: `${effX}% ${effY}%`,
    };

    if (!item.video) return <Img src={sMedia} style={finalStyle} />;



    const st: React.CSSProperties = finalStyle;



    // Trình sửa: <video> thường tự chạy vòng (không bị tua theo từng khung hình như <Video> của Remotion -> hết giật/lag);



    // Xuất file: bản H.264 engine chuẩn bị (render_url) bằng <Video>; thiếu thì OffthreadVideo từ bản gốc.



    return render



      ? (item.render_url ? <Video src={abs(base, item.render_url)} muted loop style={st} pauseWhenBuffering={false} />



        : <OffthreadVideo src={abs(base, item.src_url || item.url)} muted style={st} />)



      : <BrollVideo src={sMedia} t={t} style={st} />;



  };



  const frame = useCurrentFrame();



  const { fps } = useVideoConfig();



  const t = frame / fps;



  const files = (item.files && item.files.length ? item.files : [item.url || item.file || ""]).map((f) => abs(base, f));



  const src = (item.url || item.file || (item.files && item.files.length) ? files[0] : "") || (item.card ? "card" : "");



  if (!src) return null;



  const inP = clamp(t / 0.3), outP = clamp((dur - t) / 0.2);



  const anim = item.anim || "pop";



  let enter = "", op = outP;



  if (anim === "pop") enter = `scale(${pop(frame, fps)})`;



  else if (anim === "slide") enter = `translateX(${(1 - Easing.out(Easing.cubic)(inP)) * W * 0.6}px)`;



  else if (anim === "whip") enter = `translateX(${(1 - Easing.out(Easing.exp)(clamp(t / 0.18))) * W}px)`;



  else if (anim === "fade") op *= inP;



  else if (anim === "drop") enter = `translateY(${(1 - pop(frame, fps)) * -H * 0.5}px) rotate(${(1 - inP) * -8}deg)`;



  const cw = (item.w ?? (item.video ? 0.72 : 0.6)) * W, cx = (item.x ?? 0.5) * W, cy = (item.y ?? (item.video ? 0.62 : 0.60)) * H;



  const r = Math.min(W, H) * 0.03;



  const label = (item.label ?? illus) && item.source !== "user"



    ? <div style={{ position: "absolute", left: 8, bottom: 6, fontFamily: "Be Vietnam Pro", fontWeight: 600, fontSize: Math.min(W, H) * 0.022,



        color: "#fff", background: "rgba(0,0,0,.45)", padding: "2px 8px", borderRadius: 6 }}>Ảnh minh họa</div> : null;



  const full: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };



  // thẻ ảnh: khung đứng yên, ảnh bên trong chuyển động (Ken Burns mặc định zoom_in), thẻ trôi nhẹ cho khỏi "đơ"



  const mot = computeMotion(item.motion, item.keyframes, t, dur, "zoom_in");



  const parseAspect = (asp?: string) => {



    if (!asp) return 16 / 9;



    const parts = asp.split(":").map(Number);



    if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) return parts[0] / parts[1];



    return 16 / 9;



  };



  const vAspect = parseAspect(item.aspect || (item.video ? "16:9" : "4:3"));



  const drift = item.video ? "" : `translateY(${Math.sin(t * 1.3) * H * 0.004}px)`;



  const card = (extra: React.CSSProperties = {}, inner?: React.ReactNode) => (



    <div style={{ position: "absolute", left: cx, top: cy, width: cw, transform: `translate(-50%,-50%) ${enter} ${inner ? "" : drift}`, opacity: op, ...extra }}>



      {inner ?? (src === "card" ? Media({ src: src, style: { width: "100%", display: "block" } })



        : <div style={{ width: "100%", aspectRatio: `${vAspect}`, overflow: "hidden", borderRadius: r, border: `${W * 0.006}px solid #fff`,



            boxShadow: "0 18px 50px rgba(0,0,0,.45)", background: "#000" }}>



            {Media({ src: src, style: { width: "100%", height: "100%", objectFit: "cover", display: "block", transform: mot.transform, transformOrigin: mot.transformOrigin } })}



          </div>)}



      {label}



    </div>



  );







  switch (item.layout) {



    case "video_overlay": {



      const vh = cw / vAspect;



      return (



        <div



          style={{



            position: "absolute",



            left: cx,



            top: cy,



            width: cw,



            height: vh,



            transform: `translate(-50%, -50%) ${enter}`,



            opacity: op,



            borderRadius: r,



            overflow: "hidden",



            border: `${Math.max(1.5, W * 0.0035)}px solid rgba(255,255,255,0.4)`,



            boxShadow: "0 16px 45px rgba(0,0,0,0.65)",



            background: "#000",



            zIndex: 10,



          }}



        >



          {Media({



            src,



            style: { width: "100%", height: "100%", objectFit: "cover", display: "block" },



          })}



          {label}



        </div>



      );



    }



    case "pointing_showcase": {



      const u = Math.min(W, H);



      const ac = item.leader_line?.color || item.card?.color || accent || "#00E5FF";



      const cw = (item.w ?? 0.93) * W;



      const cx = (item.x ?? 0.5) * W;



      const cy = (item.y ?? 0.165) * H;



      const ch = H * 0.295;



      const tx = (item.leader_line?.target_x ?? 0.64) * W;



      const ty = (item.leader_line?.target_y ?? 0.42) * H;



      const ex = clamp(tx, cx - cw * 0.36, cx + cw * 0.36);



      const ey = cy + ch / 2;



      const pathD = `M ${tx} ${ty} C ${tx} ${ty - (ty - ey) * 0.5}, ${ex} ${ey + (ty - ey) * 0.35}, ${ex} ${ey}`;



      const approxLen = Math.hypot(ex - tx, ey - ty) * 1.4;



      const pDraw = Easing.out(Easing.cubic)(clamp(t / 0.32));



      const kCard = spring({ frame, fps, config: { damping: 14, stiffness: 175, mass: 0.65 } });



      const dotPulse = Math.sin(t * 8) * 0.18 + 1.0;



      const cardTitle = item.card?.text || (item as any).tag || "BẢNG GIAO DIỆN HỆ THỐNG";



      const cardIcon = item.card?.icon || "⚡";



      const kb = 1 + 0.035 * Math.sin(t * 1.2);



      const beamProg = (t * 1.8) % 1;



      const bx = tx + (ex - tx) * beamProg;



      const by = ty + (ey - ty) * beamProg;



      const progBar = clamp(t / Math.max(dur, 0.5)) * 100;







      const fixedSrc = src.startsWith("images/") && typeof window !== "undefined"



        ? `/media/${(window as any).__PID || "20261030-091325-ff28a0"}/${src}`



        : src;







      // Nhận diện loại bảng giao diện động dựa trên url hoặc tiêu đề



      const isCrmUi = fixedSrc.includes("ui_bang_crm") || cardTitle.includes("CRM");



      const isCostUi = fixedSrc.includes("ui_chi_phi") || cardTitle.includes("100K");



      const isModUi = fixedSrc.includes("ui_thiet_ke_module") || cardTitle.includes("MÔ-ĐUN");



      const isDeployUi = fixedSrc.includes("ui_dong_bo_fanpage") || cardTitle.includes("FANPAGE");



      const isCustomUserMedia = !isCrmUi && !isCostUi && !isModUi && !isDeployUi;







      // Tỷ lệ co giãn theo chiều rộng cửa sổ do người dùng chỉnh (mặc định w ~ 0.93)



      const cardScale = Math.max(0.55, Math.min(1.2, (item.w ?? 0.93) / 0.93));



      const su = u * cardScale;







      const renderLiveDashboard = () => {



        if (isModUi) {



          const mods = [



            { code: "MÔ-ĐUN 01", icon: "👥", name: "THÊM & QUẢN LÝ KHÁCH", val: `+${Math.round(1240 * clamp(t / 1.2))} Khách`, sub: "Lưu SĐT, phân nhóm VIP", col: "#00E5FF" },



            { code: "MÔ-ĐUN 02", icon: "🎯", name: "QUẢN LÝ KPI NHÂN SỰ", val: `Đạt ${(94.8 * clamp((t - 0.25) / 1.2)).toFixed(1)}%`, sub: "Chấm điểm tự động", col: "#10B981" },



            { code: "MÔ-ĐUN 03", icon: "📈", name: "DOANH THU & LỢI NHUẬN", val: `${(1.85 * clamp((t - 0.5) / 1.2)).toFixed(2)} Tỷ VNĐ`, sub: "Báo cáo lãi lỗ Real-time", col: "#F59E0B" },



            { code: "MÔ-ĐUN 04", icon: "🛡️", name: "KIỂM SOÁT CHI PHÍ", val: `-${Math.round(45 * clamp((t - 0.75) / 1.2))} Triệu/tháng`, sub: "Tối ưu ngân sách vận hành", col: "#A855F7" },



          ];



          return (



            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "1fr 1fr", gap: su * 0.014, padding: su * 0.016, width: "100%", height: "100%", boxSizing: "border-box" }}>



              {mods.map((m, idx) => {



                const mk = spring({ frame: frame - idx * 6, fps, config: { damping: 13, stiffness: 180 } });



                const bProg = clamp((t - idx * 0.25) / 1.4) * 100;



                const activeHighlight = Math.floor((t * 1.2) % 4) === idx;



                return (



                  <div key={idx} style={{



                    background: activeHighlight ? `linear-gradient(135deg, #162647, ${m.col}22)` : "#111D35",



                    border: `2px solid ${activeHighlight ? m.col : m.col + "77"}`,



                    borderRadius: su * 0.018, padding: `${su * 0.012}px ${su * 0.016}px`,



                    display: "flex", flexDirection: "column", justifyContent: "space-between",



                    transform: `scale(${0.85 + 0.15 * mk})`, opacity: clamp(mk),



                    boxShadow: activeHighlight ? `0 0 18px ${m.col}44` : "none",



                    textAlign: "left"



                  }}>



                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>



                      <span style={{ fontFamily: "Be Vietnam Pro", fontWeight: 800, fontSize: su * 0.017, color: m.col, background: `${m.col}22`, padding: "2px 7px", borderRadius: 6, border: `1px solid ${m.col}66`, whiteSpace: "nowrap" }}>



                        {m.icon} {m.code}



                      </span>



                      <span style={{ fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: su * 0.015, color: "#34D399", whiteSpace: "nowrap" }}>● ACTIVE</span>



                    </div>



                    <div style={{ fontFamily: "Be Vietnam Pro", fontWeight: 900, fontSize: su * 0.021, color: "#FFFFFF", lineHeight: 1.15, whiteSpace: "nowrap" }}>



                      {m.name}



                    </div>



                    <div style={{ fontFamily: "Phudu, Be Vietnam Pro", fontWeight: 900, fontSize: su * 0.028, color: m.col, lineHeight: 1.05, whiteSpace: "nowrap" }}>



                      {m.val}



                    </div>



                    <div style={{ width: "100%", height: 5, background: "rgba(255,255,255,0.12)", borderRadius: 4, overflow: "hidden" }}>



                      <div style={{ width: `${bProg}%`, height: "100%", background: m.col, borderRadius: 4 }} />



                    </div>



                  </div>



                );



              })}



            </div>



          );



        }







        if (isCrmUi) {



          const rows = [



            { name: "Nguyễn Minh Tuấn · 0988.xxx", ch: "📘 Facebook", chCol: "#3B82F6", sale: "Sale Minh Anh", st: "✓ ĐÃ CHỐT ĐƠN", stCol: "#10B981" },



            { name: "Trần Thị Hương · 0912.xxx", ch: "💬 Zalo OA", chCol: "#00E5FF", sale: "Sale Hoàng Nam", st: "⚡ ĐANG TƯ VẤN", stCol: "#00E5FF" },



            { name: "Lê Văn Hùng · 0903.xxx", ch: "🎵 TikTok", chCol: "#F43F5E", sale: "Sale Thu Trang", st: "✓ ĐÃ CHỐT ĐƠN", stCol: "#10B981" },



            { name: "Phạm Hoàng Yến · 0977.xxx", ch: "🌐 Website", chCol: "#10B981", sale: "AI Tự động chia", st: "🔥 KHÁCH MỚI", stCol: "#F59E0B" },



          ];



          return (



            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: su * 0.016, width: "100%", height: "100%", boxSizing: "border-box", gap: su * 0.01 }}>



              {/* 3 KPI row */}



              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: su * 0.012 }}>



                <div style={{ background: "#132240", border: "1.5px solid #00E5FF88", borderRadius: su * 0.014, padding: `${su * 0.008}px ${su * 0.014}px`, textAlign: "left" }}>



                  <div style={{ fontSize: su * 0.015, color: "#93C5FD", fontWeight: 700, whiteSpace: "nowrap" }}>TỔNG DATA GOM VỀ</div>



                  <div style={{ fontSize: su * 0.027, color: "#FFFFFF", fontWeight: 900, whiteSpace: "nowrap" }}>{Math.round(14820 * clamp(t / 1.0)).toLocaleString()}</div>



                </div>



                <div style={{ background: "#132240", border: "1.5px solid #3B82F688", borderRadius: su * 0.014, padding: `${su * 0.008}px ${su * 0.014}px`, textAlign: "left" }}>



                  <div style={{ fontSize: su * 0.015, color: "#93C5FD", fontWeight: 700, whiteSpace: "nowrap" }}>KÊNH ĐỒNG BỘ</div>



                  <div style={{ fontSize: su * 0.022, color: "#00E5FF", fontWeight: 900, whiteSpace: "nowrap" }}>FB · TikTok · Zalo</div>



                </div>



                <div style={{ background: "#132240", border: "1.5px solid #10B98188", borderRadius: su * 0.014, padding: `${su * 0.008}px ${su * 0.014}px`, textAlign: "left" }}>



                  <div style={{ fontSize: su * 0.015, color: "#6EE7B7", fontWeight: 700, whiteSpace: "nowrap" }}>THẤT THOÁT DATA</div>



                  <div style={{ fontSize: su * 0.027, color: "#34D399", fontWeight: 900, whiteSpace: "nowrap" }}>0% TUYỆT ĐỐI</div>



                </div>



              </div>



              {/* Rows */}



              <div style={{ display: "flex", flexDirection: "column", gap: su * 0.008, flex: 1, justifyContent: "center" }}>



                {rows.map((r, i) => {



                  const rk = clamp((t - i * 0.22) / 0.35);



                  return (



                    <div key={i} style={{



                      display: "grid", gridTemplateColumns: "1.4fr 0.9fr 0.9fr 1fr", alignItems: "center",



                      background: "#111D35", border: "1px solid rgba(255,255,255,0.12)", borderRadius: su * 0.012,



                      padding: `${su * 0.009}px ${su * 0.014}px`, opacity: rk, transform: `translateX(${(1 - rk) * -18}px)`,



                      fontFamily: "Be Vietnam Pro", fontSize: su * 0.0175, color: "#FFF", textAlign: "left", whiteSpace: "nowrap"



                    }}>



                      <span style={{ fontWeight: 800 }}>👤 {r.name}</span>



                      <span style={{ color: r.chCol, fontWeight: 800 }}>{r.ch}</span>



                      <span style={{ color: "#CBD5E1", fontWeight: 600 }}>{r.sale}</span>



                      <span style={{ color: r.stCol, fontWeight: 800, textAlign: "right" }}>{r.st}</span>



                    </div>



                  );



                })}



              </div>



            </div>



          );



        }







        if (isCostUi) {



          return (



            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: su * 0.016, padding: su * 0.016, width: "100%", height: "100%", boxSizing: "border-box" }}>



              {/* Left: AI Code Terminal */}



              <div style={{ background: "#060B16", border: "2px solid #00E5FF88", borderRadius: su * 0.018, padding: su * 0.016, textAlign: "left", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>



                <div style={{ fontFamily: "Be Vietnam Pro", fontWeight: 800, fontSize: su * 0.0185, color: "#00E5FF", whiteSpace: "nowrap" }}>🤖 AI TỰ ĐỘNG CODE PHẦN MỀM:</div>



                <div style={{ fontFamily: "JetBrains Mono", fontSize: su * 0.0165, color: "#E2E8F0", lineHeight: 1.55 }}>



                  <div style={{ whiteSpace: "nowrap" }}>&gt; Tạo bảng CRM quản trị đa kênh</div>



                  <div style={{ whiteSpace: "nowrap" }}>&gt; Kết nối Facebook, TikTok, Zalo</div>



                  <div style={{ whiteSpace: "nowrap" }}>&gt; Phân quyền nhân sự &amp; KPI</div>



                  <div style={{ color: "#34D399", fontWeight: 800, marginTop: 4, whiteSpace: "nowrap" }}>✓ Đã biên dịch thành công 100%!</div>



                </div>



                <div style={{ background: "#064E3B", border: "1.5px solid #10B981", borderRadius: su * 0.012, padding: `${su * 0.008}px`, textAlign: "center", fontFamily: "Be Vietnam Pro", fontWeight: 900, fontSize: su * 0.018, color: "#FFF", whiteSpace: "nowrap" }}>



                  🚀 SỞ HỮU TRỌN ĐỜI MÃ NGUỒN



                </div>



              </div>



              {/* Right: Cost Comparison */}



              <div style={{ display: "flex", flexDirection: "column", gap: su * 0.012, justifyContent: "space-between" }}>



                <div style={{ flex: 1, background: "linear-gradient(135deg, #0D2E28, #064E3B)", border: "2px solid #10B981", borderRadius: su * 0.018, padding: `${su * 0.012}px ${su * 0.016}px`, textAlign: "left", display: "flex", flexDirection: "column", justifyContent: "center" }}>



                  <div style={{ fontSize: su * 0.016, color: "#6EE7B7", fontWeight: 800, whiteSpace: "nowrap" }}>CHI PHÍ TỰ LÀM BẰNG AI:</div>



                  <div style={{ fontFamily: "Phudu, Be Vietnam Pro", fontSize: su * 0.034, color: "#FFD400", fontWeight: 900, lineHeight: 1.15, whiteSpace: "nowrap", margin: "4px 0", letterSpacing: 0.5 }}>



                    100K&nbsp;–&nbsp;200K



                  </div>



                  <div style={{ fontSize: su * 0.015, color: "#FFF", fontWeight: 700, whiteSpace: "nowrap" }}>✓ Không tốn phí thuê bao tháng</div>



                </div>



                <div style={{ background: "#2A1218", border: "1.5px solid #EF4444", borderRadius: su * 0.016, padding: `${su * 0.01}px ${su * 0.014}px`, textAlign: "left" }}>



                  <div style={{ fontSize: su * 0.015, color: "#FCA5A5", fontWeight: 800, whiteSpace: "nowrap" }}>THUÊ PHẦN MỀM NGOÀI (CŨ):</div>



                  <div style={{ fontSize: su * 0.019, color: "#EF4444", fontWeight: 900, whiteSpace: "nowrap", marginTop: 2 }}>



                    ✘ Tốn 30&nbsp;–&nbsp;100 Triệu / năm



                  </div>



                </div>



              </div>



            </div>



          );



        }







        // Default / Deploy UI (Đồng bộ 12 Fanpage & Tiết kiệm hàng chục triệu)



        return (



          <div style={{ display: "grid", gridTemplateColumns: "0.9fr 1.2fr", gap: su * 0.014, padding: su * 0.016, width: "100%", height: "100%", boxSizing: "border-box" }}>



            <div style={{ background: "#111C33", border: "1.5px solid #00E5FF77", borderRadius: su * 0.016, padding: su * 0.012, display: "flex", flexDirection: "column", justifyContent: "space-between", textAlign: "left" }}>



              <div style={{ fontSize: su * 0.017, color: "#00E5FF", fontWeight: 800, whiteSpace: "nowrap" }}>ĐỒNG BỘ 12 FANPAGE &amp; ZALO</div>



              {["📘 Fanpage Chính (38 tin)", "📘 Page Chi Nhánh (19 tin)", "💬 Zalo OA Công Ty (24 tin)", "🎵 TikTok Shop (42 tin)"].map((p, idx) => (



                <div key={idx} style={{ background: "#17284A", border: "1px solid #3B82F688", borderRadius: 8, padding: `${su * 0.006}px ${su * 0.01}px`, fontSize: su * 0.016, color: "#FFF", fontWeight: 700, whiteSpace: "nowrap" }}>



                  {p}



                </div>



              ))}



            </div>



            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: su * 0.01 }}>



              <div style={{ background: "#064E3B", border: "1.5px solid #10B981", borderRadius: su * 0.016, padding: su * 0.012, textAlign: "left" }}>



                <div style={{ fontSize: su * 0.016, color: "#6EE7B7", fontWeight: 800, whiteSpace: "nowrap" }}>⚡ HỘI THOẠI TẬP TRUNG 1 MÀN HÌNH</div>



                <div style={{ fontSize: su * 0.0175, color: "#FFF", fontWeight: 700, marginTop: 4, whiteSpace: "nowrap" }}>✓ Sale phản hồi tức thì · Không sót khách</div>



                <div style={{ fontSize: su * 0.0175, color: "#34D399", fontWeight: 700, whiteSpace: "nowrap" }}>✓ Tự động lưu 100% SĐT &amp; Lịch sử Chat</div>



              </div>



              <div style={{ flex: 1, background: "linear-gradient(135deg, #3B2506, #1F1404)", border: "2px solid #FFD400", borderRadius: su * 0.016, padding: su * 0.012, display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "center" }}>



                <div style={{ fontSize: su * 0.016, color: "#FEF08A", fontWeight: 800, whiteSpace: "nowrap" }}>HIỆU QUẢ TRIỂN KHAI THỰC TẾ:</div>



                <div style={{ fontFamily: "Phudu, Be Vietnam Pro", fontSize: su * 0.028, color: "#FFD400", fontWeight: 900, whiteSpace: "nowrap" }}>TIẾT KIỆM HÀNG CHỤC TRIỆU / NĂM</div>



              </div>



            </div>



          </div>



        );



      };







      return (



        <AbsoluteFill style={{ pointerEvents: "none", opacity: op }}>



          {/* Tia chỉ dẫn phát sáng (mặc định tắt chấm tròn, người nói chỉ tay là thấy rõ) */}



          {(item.leader_line?.enabled === true) && (



            <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", zIndex: 2 }}>



              <defs>



                <filter id={`pt_glow_${item.id}`} x="-30%" y="-30%" width="160%" height="160%">



                  <feGaussianBlur stdDeviation="4" result="blur" />



                  <feComposite in="SourceGraphic" in2="blur" operator="over" />



                </filter>



              </defs>



              <circle cx={tx} cy={ty} r={u * 0.024 * dotPulse} fill={ac} opacity={0.28} />



              <circle cx={tx} cy={ty} r={u * 0.015} stroke={ac} strokeWidth={2.5} fill="rgba(0,0,0,0.5)" />



              <circle cx={tx} cy={ty} r={u * 0.007} fill="#FFFFFF" />



              <path



                d={pathD}



                stroke={ac}



                strokeWidth={Math.max(3, u * 0.0055)}



                strokeLinecap="round"



                strokeDasharray={approxLen}



                strokeDashoffset={approxLen * (1 - pDraw)}



                fill="none"



                filter={`url(#pt_glow_${item.id})`}



              />



              {pDraw > 0.5 && (



                <circle cx={bx} cy={by} r={u * 0.01} fill="#FFFFFF" filter={`url(#pt_glow_${item.id})`} />



              )}



              <circle cx={ex} cy={ey} r={u * 0.009} fill={ac} />



            </svg>



          )}







          {/* Màn hình lớn (rộng 93% khung hình) nằm gọn phía trên đầu người nói */}



          <div



            style={{



              position: "absolute",



              left: cx,



              top: cy,



              width: cw,



              height: ch,



              transform: `translate(-50%, -50%) scale(${0.88 + 0.12 * kCard})`,



              transformOrigin: `${((ex - (cx - cw / 2)) / cw) * 100}% 100%`,



              background: "linear-gradient(165deg, #0B1528 0%, #070D19 100%)",



              borderRadius: u * 0.026,



              border: `2.5px solid ${ac}`,



              boxShadow: `0 20px 55px rgba(0,0,0,0.82), 0 0 30px ${ac}55`,



              overflow: "hidden",



              display: "flex",



              flexDirection: "column",



              zIndex: 3,



            }}



          >



            {/* Thanh tiêu đề cửa sổ 1 dòng gọn gàng */}



            <div



              style={{



                height: su * 0.044,



                background: "linear-gradient(90deg, #132342 0%, #0C172E 100%)",



                borderBottom: `1.5px solid ${ac}66`,



                display: "flex",



                alignItems: "center",



                justifyContent: "space-between",



                padding: `0 ${su * 0.02}px`,



                gap: su * 0.012,



                flexShrink: 0,



              }}



            >



              <div style={{ display: "flex", alignItems: "center", gap: su * 0.01, minWidth: 0, flex: 1 }}>



                <span style={{ fontSize: su * 0.024, flexShrink: 0 }}>{cardIcon}</span>



                <span style={{



                  fontFamily: "Be Vietnam Pro", fontWeight: 800, fontSize: su * 0.021,



                  color: "#FFFFFF", letterSpacing: 0.3, textTransform: "uppercase",



                  whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"



                }}>



                  {cardTitle}



                </span>



              </div>



              <span style={{



                padding: "2px 8px", borderRadius: 999, background: `${ac}25`,



                border: `1px solid ${ac}`, color: ac, fontFamily: "JetBrains Mono",



                fontWeight: 800, fontSize: su * 0.016, whiteSpace: "nowrap", flexShrink: 0



              }}>



                ● LIVE



              </span>



            </div>







            {/* Nội dung bảng Dashboard động (hoặc ảnh/video tùy chọn của người dùng) */}



            <div style={{ flex: 1, position: "relative", width: "100%", overflow: "hidden", background: "#091122" }}>
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transform: `translate(${(50 - (item.crop?.x ?? 50)) * 0.45 * Math.max(0.6, (item.crop?.zoom ?? 1) - 0.3)}%, ${(50 - (item.crop?.y ?? 50)) * 0.45 * Math.max(0.6, (item.crop?.zoom ?? 1) - 0.3)}%) scale(${item.crop?.zoom ?? 1})`,
                  transformOrigin: `${item.crop?.x ?? 50}% ${item.crop?.y ?? 50}%`,
                  padding: item.crop?.fit === "contain" ? "4%" : "0px",
                  boxSizing: "border-box",
                }}
              >
              {isCustomUserMedia ? (



                Media({



                  src: fixedSrc,



                  style: {



                    width: "100%",



                    height: "100%",



                    objectFit: "cover",



                    display: "block",



                    transform: `scale(${kb})`,



                    transformOrigin: "50% 50%",



                  },



                })



              ) : (



                renderLiveDashboard()



              )}
              </div>



              {/* Thanh tiến độ chạy dưới đáy khung */}



              <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, background: "rgba(255,255,255,0.12)" }}>



                <div style={{ width: `${progBar}%`, height: "100%", background: `linear-gradient(90deg, ${ac}, #3EE07F)` }} />



              </div>



            </div>



          </div>



        </AbsoluteFill>



      );



    }



    case "leader_card": {



      const u = Math.min(W, H);



      const ac = item.leader_line?.color || item.card?.color || accent || "#00E5FF";



      const cx = (item.x ?? 0.72) * W, cy = (item.y ?? 0.28) * H;



      const cw = (item.w ?? 0.42) * W;



      const tx = (item.leader_line?.target_x ?? 0.45) * W;



      const ty = (item.leader_line?.target_y ?? 0.35) * H;



      const ex = cx >= tx ? cx - cw / 2 : cx + cw / 2;



      const ey = cy;



      const dx = ex - tx;



      const pathD = `M ${tx} ${ty} C ${tx + dx * 0.5} ${ty}, ${tx + dx * 0.5} ${ey}, ${ex} ${ey}`;



      const approxLen = Math.hypot(ex - tx, ey - ty) * 1.35;



      const pDraw = Easing.out(Easing.cubic)(clamp(t / 0.35));



      const kCard = spring({ frame, fps, config: { damping: 14, mass: 0.7 } });



      const dotPulse = Math.sin(t * 8) * 0.15 + 1.0;



      const cardText = item.card?.text || item.query_or_prompt || "OPENAI";



      const cardIcon = item.card?.icon || "🌐";



      return (



        <AbsoluteFill style={{ pointerEvents: "none", opacity: op }}>



          {(item.leader_line?.enabled !== false) && (



            <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>



              <defs>



                <filter id={`glow_${item.id}`} x="-20%" y="-20%" width="140%" height="140%">



                  <feGaussianBlur stdDeviation="3" result="blur" />



                  <feComposite in="SourceGraphic" in2="blur" operator="over" />



                </filter>



              </defs>



              <circle cx={tx} cy={ty} r={u * 0.02 * dotPulse} fill={ac} opacity={0.35} />



              <circle cx={tx} cy={ty} r={u * 0.012} stroke={ac} strokeWidth={2} fill="none" />



              <circle cx={tx} cy={ty} r={u * 0.007} fill="#ffffff" />



              <path



                d={pathD}



                stroke={ac}



                strokeWidth={Math.max(2, u * 0.005)}



                strokeLinecap="round"



                fill="none"



                strokeDasharray={approxLen}



                strokeDashoffset={approxLen * (1 - pDraw)}



                filter={`url(#glow_${item.id})`}



              />



            </svg>



          )}



          <div



            style={{



              position: "absolute",



              left: cx,



              top: cy,



              width: cw,



              transform: `translate(-50%, -50%) scale(${kCard})`,



              transformOrigin: cx >= tx ? "0% 50%" : "100% 50%",



              background: "rgba(15, 17, 23, 0.90)",



              backdropFilter: "blur(18px)",



              WebkitBackdropFilter: "blur(18px)",



              border: `1.5px solid ${ac}`,



              borderRadius: u * 0.02,



              padding: `${u * 0.014}px ${u * 0.022}px`,



              boxShadow: `0 14px 40px rgba(0,0,0,0.6), 0 0 20px ${ac}40`,



              display: "flex",



              alignItems: "center",



              gap: u * 0.02,



              boxSizing: "border-box",



            }}



          >



            <div



              style={{



                fontSize: u * 0.06,



                lineHeight: 1,



                padding: `${u * 0.008}px ${u * 0.014}px`,



                background: `${ac}22`,



                borderRadius: u * 0.012,



                border: `1px solid ${ac}44`,



                display: "grid",



                placeItems: "center",



                flexShrink: 0,



              }}



            >



              {cardIcon}



            </div>



            <div style={{ flex: 1, minWidth: 0 }}>



              <div



                style={{



                  fontFamily: FONT,



                  fontWeight: 900,



                  fontSize: u * 0.046,



                  color: "#FFFFFF",



                  textTransform: "uppercase",



                  letterSpacing: "0.02em",



                  whiteSpace: "nowrap",



                  overflow: "hidden",



                  textOverflow: "ellipsis",



                  textShadow: "0 2px 10px rgba(0,0,0,0.8)",



                }}



              >



                {cardText}



              </div>



              <div



                style={{



                  fontSize: u * 0.022,



                  color: ac,



                  fontWeight: 700,



                  letterSpacing: "0.06em",



                  textTransform: "uppercase",



                  marginTop: 2,



                }}



              >



                THẺ CHỈ DẪN



              </div>



            </div>



          </div>



        </AbsoluteFill>



      );



    }



    case "card_focus": {



      // Hinton Reels: người nói thu nhỏ xuống dưới (VideoLayer lo), thẻ ảnh/màn hình có nhãn ở nửa trên



      const u = Math.min(W, H), k = pop(frame, fps);



      const tag = ((item as any).tag || item.card?.text || "").trim();   // nhãn = từ khóa tiếng Việt đang nói (không hiện truy vấn tiếng Anh)



      const real = src !== "card";



      const kb = 1 + 0.12 * clamp(t / Math.max(dur, 1));                  // ảnh thật: zoom chậm (Ken Burns) cho động



      return <div style={{ position: "absolute", left: W / 2, top: H * 0.035, width: W * 0.7, transform: `translateX(-50%) scale(${k})`, transformOrigin: "50% 0%", opacity: outP }}>



        <div style={{ position: "relative", borderRadius: u * 0.03, padding: u * 0.012, background: "#111", border: `${u * 0.006}px solid ${accent || "#FFC400"}`,



          boxShadow: "0 18px 50px rgba(0,0,0,.5)" }}>



          {tag && <div style={{ position: "absolute", left: u * 0.02, top: -u * 0.03, background: accent || "#FFC400", color: "#111", fontFamily: "Be Vietnam Pro",



            fontWeight: 800, fontSize: u * 0.026, padding: `${u * 0.006}px ${u * 0.018}px`, borderRadius: u * 0.01, textTransform: "uppercase", whiteSpace: "nowrap" }}>• {tag}</div>}



          {real



            ? <div style={{ width: "100%", aspectRatio: "4 / 3", maxHeight: H * 0.36, overflow: "hidden", borderRadius: u * 0.02, background: "#000" }}>



                {Media({ src: src, style: { width: "100%", height: "100%", display: "block", objectFit: "cover", transform: `scale(${kb})` } })}



              </div>



            : <div style={{ borderRadius: u * 0.02, overflow: "hidden" }}>{Media({ src: src, style: { width: "100%", display: "block" } })}</div>}



        </div>



      </div>;



    }



    case "broll_full": {



      const mot = computeMotion(item.motion, item.keyframes, t, dur, "zoom_in");



      const tf = (item.motion || item.keyframes) ? mot.transform : `scale(${1.04 + 0.04 * t / Math.max(dur, 1)})`;



      const to = item.motion?.focus ? mot.transformOrigin : "50% 50%";



      return <AbsoluteFill style={{ opacity: op * (anim === "fade" ? 1 : clamp(t / 0.12)) * mot.opacity, overflow: "hidden" }}>



        {Media({ src: src, style: { ...full, transform: tf, transformOrigin: to } })}{label}</AbsoluteFill>;



    }



    case "ken_burns": {



      const mot = computeMotion(item.motion, item.keyframes, t, dur, "zoom_in");



      return <AbsoluteFill style={{ opacity: op * clamp(t / 0.25) * mot.opacity, overflow: "hidden" }}>



        {Media({ src: src, style: { ...full, transform: mot.transform, transformOrigin: mot.transformOrigin } })}{label}</AbsoluteFill>;



    }



    case "split_top":



      return <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H * 0.5, overflow: "hidden", opacity: op,



        transform: `translateY(${(1 - Easing.out(Easing.cubic)(inP)) * -H * 0.5}px)`, borderBottom: `${H * 0.006}px solid ${BRAND.orange}` }}>



        {Media({ src: src, style: full })}{label}</div>;



    case "behind_head":



      // Chưa có tách nền người: đặt ảnh ở nửa trên, mờ dần xuống để không che mặt



      return <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H * 0.48, opacity: op * clamp(t / 0.3),



        WebkitMaskImage: "linear-gradient(#000 55%, transparent)", maskImage: "linear-gradient(#000 55%, transparent)" }}>



        {Media({ src: src, style: full })}</div>;



    case "cutout_sticker":



      return card({ transform: `translate(-50%,-50%) ${enter} rotate(-3deg)` },



        Media({ src: src, style: { width: "100%", display: "block", filter: `drop-shadow(0 0 ${W * 0.006}px #fff) drop-shadow(0 0 ${W * 0.006}px #fff) drop-shadow(0 10px 18px rgba(0,0,0,.5))` } }));



    case "polaroid_drop":



      return card({ background: "#fff", padding: `${cw * 0.04}px ${cw * 0.04}px ${cw * 0.16}px`, boxShadow: "0 20px 50px rgba(0,0,0,.5)",



        transform: `translate(-50%,-50%) ${enter} rotate(${-4 + 2 * inP}deg)` }, Media({ src: src, style: { width: "100%", display: "block" } }));



    case "stack_list": {



      const n = files.length, per = dur / Math.max(n, 1);



      return <>{files.map((f, i) => {



        const tt = t - i * per;



        if (tt < 0) return null;



        const s = spring({ frame: frame - Math.round(i * per * fps), fps, config: { damping: 12 } });



        return <div key={i} style={{ position: "absolute", left: cx + (i - (n - 1) / 2) * cw * 0.18, top: cy + i * H * 0.02, width: cw * 0.8,



          transform: `translate(-50%,-50%) scale(${s}) rotate(${(i % 2 ? 4 : -4)}deg)`, opacity: op }}>



          {Media({ src: f, style: { width: "100%", borderRadius: r, border: `${W * 0.006}px solid #fff`, boxShadow: "0 14px 40px rgba(0,0,0,.45)" } })}



          <div style={{ position: "absolute", top: -W * 0.03, left: -W * 0.03, width: W * 0.08, height: W * 0.08, borderRadius: "50%",



            background: BRAND.orange, color: "#fff", fontFamily: FONT, fontWeight: 900, fontSize: W * 0.05, display: "grid", placeItems: "center" }}>{i + 1}</div>



        </div>;



      })}</>;



    }



    case "proof_zoom": {



      const z = 1 + 0.8 * Easing.inOut(Easing.cubic)(clamp((t - 0.4) / 0.8));



      const fx = item.x ?? 0.5, fy = item.y ?? 0.5;



      return <div style={{ position: "absolute", left: W * 0.06, top: H * 0.12, width: W * 0.88, height: H * 0.5, overflow: "hidden",



        borderRadius: r, border: `${W * 0.006}px solid #fff`, boxShadow: "0 18px 50px rgba(0,0,0,.45)", opacity: op, transform: enter }}>



        {Media({ src: src, style: { ...full, objectFit: "contain", background: "#fff", transform: `scale(${z})`, transformOrigin: `${fx * 100}% ${fy * 100}%` } })}



        <div style={{ position: "absolute", left: `${fx * 100 - 18}%`, top: `${fy * 100 - 10}%`, width: "36%", height: "20%",



          border: `${W * 0.007}px solid ${BRAND.orange}`, borderRadius: 12, opacity: clamp((t - 1.2) / 0.2) }} />



      </div>;



    }



    case "before_after": {



      const after = files[1] || files[0];



      const wipe = Easing.inOut(Easing.cubic)(clamp((t - 0.5) / Math.max(0.6, dur * 0.5)));



      return <div style={{ position: "absolute", left: W * 0.05, top: cy - H * 0.2, width: W * 0.9, height: H * 0.4, overflow: "hidden",



        borderRadius: r, border: `${W * 0.006}px solid #fff`, opacity: op, transform: enter }}>



        {Media({ src: src, style: full })}



        <div style={{ position: "absolute", inset: 0, clipPath: `inset(0 0 0 ${(1 - wipe) * 100}%)` }}>{Media({ src: after, style: full })}</div>



        <div style={{ position: "absolute", top: 0, bottom: 0, left: `${(1 - wipe) * 100}%`, width: W * 0.008, background: "#fff" }} />



        {["TRƯỚC", "SAU"].map((l, i) => <div key={l} style={{ position: "absolute", top: 10, [i ? "right" : "left"]: 10, fontFamily: FONT,



          fontWeight: 900, fontSize: W * 0.045, color: "#fff", background: i ? BRAND.orange : BRAND.navy, padding: "2px 12px", borderRadius: 8 }}>{l}</div>)}



      </div>;



    }



    case "mask_reveal": {



      const rad = Easing.out(Easing.cubic)(clamp(t / 0.6)) * 120;



      return <AbsoluteFill style={{ clipPath: `circle(${rad}% at ${(item.x ?? 0.5) * 100}% ${(item.y ?? 0.4) * 100}%)`, opacity: op }}>



        {Media({ src: src, style: full })}{label}</AbsoluteFill>;



    }



    case "zoom_through": {



      const s = 0.55 + 2.6 * Easing.in(Easing.cubic)(clamp(t / Math.max(dur, 0.5)));



      return <AbsoluteFill style={{ opacity: clamp((dur - t) / 0.35) * clamp(t / 0.15) }}>



        {Media({ src: src, style: { position: "absolute", left: "50%", top: "45%", width: W * 0.7, transform: `translate(-50%,-50%) scale(${s})`,



          borderRadius: r, boxShadow: "0 18px 50px rgba(0,0,0,.45)" } })}</AbsoluteFill>;



    }



    default: // pip_card



      return card();



  }



};







// ------------------------------------------------------------------ CHUYỂN CẢNH PHỦ



const FlashLayer: React.FC<{ plan: Plan; keeps: Keep[] }> = ({ plan, keeps }) => {



  const frame = useCurrentFrame();



  const { fps } = useVideoConfig();



  const t = frame / fps;



  let white = 0, glitch = 0;



  for (const tr of plan.transitions || []) {



    const at = mapTNext(keeps, tr.at);



    if (at === null) continue;



    const d = t - at;



    if (tr.effect === "white_flash" && d > -0.06 && d < 0.25) white = Math.max(white, d < 0 ? (d + 0.06) / 0.06 : 1 - d / 0.25);



    if (tr.effect === "glitch" && d >= 0 && d < 0.22) glitch = 1;



  }



  return <>



    {white > 0 && <AbsoluteFill style={{ background: "#fff", opacity: white * 0.85 }} />}



    {glitch > 0 && <AbsoluteFill style={{ mixBlendMode: "screen" }}>



      {[0, 1, 2, 3].map((i) => <div key={i} style={{ position: "absolute", left: 0, right: 0, top: `${((frame * 37 + i * 23) % 90)}%`, height: "4%",



        background: i % 2 ? "rgba(255,0,80,.45)" : "rgba(0,220,255,.45)", transform: `translateX(${(i % 2 ? 1 : -1) * 3}%)` }} />)}



    </AbsoluteFill>}



  </>;



};







// ------------------------------------------------------------------ ÂM THANH



export type SoundEvent = { at: number; code: string; vol: number; seed: string; dur?: number; off?: number };



export function soundEvents(plan: Plan, keeps: Keep[]): SoundEvent[] {



  const events: SoundEvent[] = [];



  const add = (srcT: number | null, code: string | null | undefined, vol: number, seed: string) => {



    if (code && srcT !== null) events.push({ at: srcT, code, vol, seed });



  };



  if (plan.hook) add(mapTNext(keeps, plan.hook.start), plan.hook.sfx, 0.5, plan.hook.id);



  for (const it of plan.emphasis_text) { const m = mapSpan(keeps, it.start, it.end); add(m ? m[0] : null, it.sfx, 0.55, it.id); }



  for (const it of plan.images) { const m = mapSpan(keeps, it.start, it.end); add(m ? m[0] : null, it.sfx, 0.5, it.id); }



  for (const it of plan.video_effects) add(mapTNext(keeps, it.at), it.sfx, 0.55, it.id);



  for (const it of plan.transitions) add(mapTNext(keeps, it.at), it.sfx, 0.5, it.id);



  for (const it of plan.sfx) {



    const a = mapTNext(keeps, it.at);



    if (a !== null) events.push({ at: a, code: it.code, vol: it.vol ?? 0.8, seed: it.id + (it.variant ?? ""), dur: it.dur, off: it.off });



  }



  return events;



}



/** Âm lượng nhạc nền tại giây t (sau cắt): hạ khi có lời nói + fade đầu/cuối. */



/** Khoảng nhạc chạy (giây sau cắt). */



export function musicRange(m: Plan["music"], total: number): [number, number] {



  const a = Math.max(0, Math.min(total, m.from ?? 0));



  const b = Math.max(a + 0.1, Math.min(total, m.to ?? total));



  return [a, b];



}



/** Độ dài phát + có lặp không của 1 SFX. */



export function sfxPlay(e: SoundEvent, dur: Record<string, number[]> | undefined) {



  const nat = sfxNatural(dur, e.code, hashStr(e.seed));



  const off = Math.max(0, Math.min(nat - 0.05, e.off ?? 0));



  const len = e.dur ?? Math.max(0.05, nat - off);



  return { nat, off, len, loop: len > nat - off + 0.05 };



}



export function musicVolumeAt(m: Plan["music"], speech: [number, number][], t: number, total: number) {



  let d = 99;



  for (const [a, b] of speech) { if (t >= a && t <= b) { d = 0; break; } d = Math.min(d, Math.abs(t - a), Math.abs(t - b)); }



  const duck = m.ducking ? 0.38 + 0.62 * clamp((d - 0.05) / 0.35) : 1; // khi nói: nhạc hạ ~8 dB (vẫn nghe rõ, không lấn giọng)



  const [a, b] = musicRange(m, total);



  if (t < a || t > b) return 0;



  const fade = Math.min(clamp((t - a) / 0.6), clamp((b - t) / 1.2));



  return clamp((m.volume ?? 0.4) * duck * fade);



}



export { sfxUrl, hashStr, speechSpans, sfxNatural };







const SoundLayer: React.FC<{ p: CompProps; keeps: Keep[]; total: number }> = ({ p, keeps, total }) => {



  const { fps } = useVideoConfig();



  const { plan, base } = p;



  const voice = abs(base, plan.source.voice_url);



  const speech = useMemo(() => speechSpans(plan.words, keeps), [plan.words, keeps]);



  const events = soundEvents(plan, keeps);



  const m = plan.music;



  const audioSet = plan.audio_settings || {};



  const voiceMuted = !!audioSet.video_mute;



  const voiceVol = (audioSet.video_vol !== undefined ? audioSet.video_vol : 100) / 100;



  const musicMuted = !!(audioSet.music_mute || !m?.enabled);



  const musicVolMult = (audioSet.music_vol !== undefined ? audioSet.music_vol : 100) / 100;



  const sfxMuted = !!audioSet.sfx_mute;



  const sfxVolMult = (audioSet.sfx_vol !== undefined ? audioSet.sfx_vol : 100) / 100;







  const musicSrc = !musicMuted && musicVolMult > 0 && m?.enabled && m.track ? `${base}/assets/music/${m.track}` : null;



  const totalF = Math.round(total * fps);



  const musicVol = (f: number) => clamp(musicVolumeAt(m, speech as any, f / fps, total) * musicVolMult);



  if (p.nativeClock) return null; // trình sửa tự phát nhạc + SFX theo đồng hồ video



  return <>



    {!p.previewUrl && !voiceMuted && voiceVol > 0 && keeps.map((k, i) => {



      const from = Math.round(k.off * fps);



      const dur = Math.max(1, Math.round((k.off + (k.e - k.s)) * fps) - from);



      // nối âm mềm ~35 ms ở mỗi vết cắt (đoạn liền nhau do ✂ tách thì không) — giống bản xem trước (engine/preview.py)



      const nf = Math.max(1, Math.round(0.035 * fps));



      const fin = i > 0 && keeps[i - 1].e < k.s - 0.001, fout = i < keeps.length - 1 && keeps[i + 1].s > k.e + 0.001;



      const vol = (f: number) => (fin ? Math.min(1, (f + 1) / nf) : 1) * (fout ? Math.min(1, Math.max(0, dur - f) / nf) : 1) * voiceVol;



      return <Sequence key={i} from={from} durationInFrames={dur} layout="none">



        <Audio src={voice} startFrom={Math.round(k.s * fps)} volume={vol} />



      </Sequence>;



    })}



    {musicSrc && totalF > 0 && (() => {



      const [a, b] = musicRange(m, total);



      const from = Math.round(a * fps);



      return <Sequence from={from} durationInFrames={Math.max(1, Math.round(b * fps) - from)} layout="none">



        <Audio src={musicSrc} loop volume={(f) => musicVol(f + from)} />



      </Sequence>;



    })()}



    {!sfxMuted && sfxVolMult > 0 && events.map((e, i) => {



      const u = sfxUrl(base, p.sfxLib, e.code, hashStr(e.seed));



      if (!u) return null;



      const sp = sfxPlay(e, p.sfxDur);



      const lenF = Math.max(1, Math.round(sp.len * fps));



      const fadeF = Math.min(3, Math.floor(lenF / 3));



      return <Sequence key={`s${i}`} from={Math.max(0, Math.round(e.at * fps) - 1)} durationInFrames={lenF} layout="none">



        <Audio src={u} startFrom={Math.round(sp.off * fps)} loop={sp.loop}



          volume={(f) => clamp(e.vol * sfxVolMult) * (fadeF ? clamp((lenF - f) / fadeF) : 1)} />



      </Sequence>;



    })}



  </>;



};







const BehindCutoutVideo: React.FC<{



  src: string;



  p: CompProps;



  keeps: Keep[];



  atSec: number;



}> = ({ src, p, keeps, atSec }) => {



  const frame = useCurrentFrame();



  const { fps } = useVideoConfig();



  const { plan, width: W, height: H } = p;



  const t = atSec + frame / fps;



  const sa = plan.source.width / plan.source.height;



  const ki = Math.max(0, keeps.findIndex((k) => t < k.off + (k.e - k.s)));



  const k = keeps[ki] || keeps[0];



  const st = k ? frameStyles(plan, k, W, H, sa) : null;



  const fxx = fxTransform(plan, keeps, t, ki, fps, W, H);



  const rot = fxx.rot ? ` rotate(${fxx.rot.toFixed(2)}deg)` : "";







  return (



    <AbsoluteFill style={{ pointerEvents: "none" }}>



      <AbsoluteFill



        style={{



          transform: `translate(${fxx.tx}px, ${fxx.ty}px) scale(${fxx.scale})${rot}`,



          transformOrigin: st?.origin,



        }}



      >



        <Video



          src={src}



          muted



          pauseWhenBuffering={false}



          style={st ? (p.fill === "crop" ? st.cover : st.contain) : { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: (p.fill === "crop" ? "cover" : "contain") }}



        />



      </AbsoluteFill>



    </AbsoluteFill>



  );



};







// ------------------------------------------------------------------ GỐC



export const HintonVideo: React.FC<CompProps> = (p) => {



  useFonts(p.base);



  const { fps } = useVideoConfig();



  const plan = p.plan;



  const keeps = useMemo(() => keepsOf(plan), [plan.cuts, plan.words, plan.source.duration]);



  const total = keeps.reduce((a, k) => a + (k.e - k.s), 0);



  const W = p.width, H = p.height;



  const seq = (s: number, e: number) => {



    const m = mapSpan(keeps, s, e);



    if (!m) return null;



    const from = Math.round(m[0] * fps);



    return { from, dur: Math.max(1, Math.round(m[1] * fps) - from), sec: m[1] - m[0] };



  };







  // Nguyên tắc: Cái nào ở trên thì cái đấy ở trên, z-index thống nhất qua computeZ()



  const defFxZ = computeZ(null, "fx");







  return (



    <AbsoluteFill style={{ backgroundColor: "#000" }}>



      <VideoLayer p={p} keeps={keeps} />



      {plan.images.map((it) => {



        if (it.hidden) return null;



        // thẻ tự vẽ (biểu tượng + chữ, chưa có ảnh thật) không vẽ nữa — chỉ còn ở chế độ giọng đọc



        if (!(plan as any).voice_only && !it.url && !it.file && !(it.files && it.files.length) && !it.card && it.layout !== "leader_card") return null;



        const s = seq(it.start, it.end);



        return s && <Sequence key={it.id} from={s.from} durationInFrames={s.dur} layout="none">



          <div style={{ position: "absolute", inset: 0, zIndex: computeZ(it, "image"), pointerEvents: "none" }}>



            <ImageFx item={it} W={W} H={H} dur={s.sec} base={p.base} illus={!!plan.label_illustration} render={!p.editor} accent={plan.subtitles?.accent} />



          </div>



        </Sequence>;



      })}



      <div style={{ position: "absolute", inset: 0, zIndex: defFxZ, pointerEvents: "none" }}>



        <FlashLayer plan={plan} keeps={keeps} />



        <FxOverlay plan={plan} keeps={keeps} accent={plan.subtitles?.accent} />



      </div>



      <div style={{ position: "absolute", inset: 0, zIndex: computeZ(plan.subtitles, "subtitles"), pointerEvents: "none" }}>



        <Subtitles p={p} keeps={keeps} />



      </div>



      {plan.emphasis_text.map((it) => {



        if (it.hidden) return null;



        const s = seq(it.start, it.end);



        if (!s) return null;



        // Chỉ ẩn nếu nội dung chữ trùng hệt nhau với hook



        if (plan.hook && !plan.hook.hidden && it.text && plan.hook.text && it.text.trim().toLowerCase() === plan.hook.text.trim().toLowerCase()) {



          return null;



        }



        // Nếu là chữ thông thường nhưng trùng thời gian với SceneFx:



        // Hoạt ảnh đặt dưới chữ (defTextZ >= defSceneZ) thì chữ nổi lên trên hoạt ảnh!



        // Chỉ ẩn nếu chữ bị đặt dưới hoạt ảnh (defSceneZ > defTextZ).



        if (!it.effect.startsWith("scene_")) {



          const overlapsScene = plan.emphasis_text.find((other) =>



            other.effect.startsWith("scene_") && !other.hidden &&



            Math.max(it.start, other.start) < Math.min(it.end, other.end)



          );



          if (overlapsScene && computeZ(overlapsScene, "scene") > computeZ(it, "text")) {



            return null;



          }



          const overlapsPointing = (plan.images || []).find((im) =>



            !im.hidden && (im.layout === "pointing_showcase" || im.layout === "leader_card" || im.leader_line?.enabled) &&



            Math.max(it.start, im.start) < Math.min(it.end, im.end)



          );



          if (overlapsPointing) return null;



        }



        const isScene = it.effect.startsWith("scene_");



        const finalZ = computeZ(it, isScene ? "scene" : "text");



        return <Sequence key={it.id} from={s.from} durationInFrames={s.dur} layout="none">



          <div style={{ position: "absolute", inset: 0, zIndex: finalZ, pointerEvents: "none" }}>



            {it.effect.startsWith("scene_")



              ? <SceneFx item={it} W={W} H={H} dur={s.sec} plan={plan} />



              : <AbsoluteFill>



                  <TextFx item={it} W={W} H={H} dur={s.sec} ed={themeOf(plan).key === "editorial" ? themeOf(plan).accent : undefined} />



                  {it.effect === "text_behind_head" && it.cutout_url && (



                    <BehindCutoutVideo src={abs(p.base, it.cutout_url)} p={p} keeps={keeps} atSec={s.from / fps} />



                  )}



                </AbsoluteFill>}



          </div>



        </Sequence>;



      })}



      {plan.hook && !plan.hook.hidden && (() => {



        const s = seq(plan.hook.start, plan.hook.end);



        const isTripleHook = !!(plan.hook as any).topic || plan.hook.effect === "slam" || (plan.hook.text && plan.hook.text.includes("|")) || themeOf(plan).key === "realestate" || (plan as any).theme === "realestate";



        return s && <Sequence from={s.from} durationInFrames={s.dur} layout="none">



          <div style={{ position: "absolute", inset: 0, zIndex: computeZ(plan.hook, "hook"), pointerEvents: "none" }}>



            {(plan as any).intro_card && !isTripleHook



              ? <BlurCard plan={plan} W={W} H={H} dur={s.sec} text={plan.hook.text} intro x={plan.hook.x} y={plan.hook.y} color={plan.hook.color} size={plan.hook.size} />



              : <AbsoluteFill><TextFx item={plan.hook} W={W} H={H} dur={s.sec} hook ed={themeOf(plan).key === "editorial" && !isTripleHook ? themeOf(plan).accent : undefined} /></AbsoluteFill>}



          </div>



        </Sequence>;



      })()}



      {(plan as any).outro?.text && (() => {



        // khung kết: nền mờ + chữ kêu gọi, ~3,5 s cuối video (ẩn nếu đã có cảnh đồ hoạ scene_cta/scene_* ở cuối để không bị đè 2 lớp chữ)



        const o = (plan as any).outro, sec = Math.min(o.sec ?? 3.5, total), from = Math.max(0, Math.round((total - sec) * fps));



        const hasEndScene = plan.emphasis_text.some((it) => {



          if (!it.effect.startsWith("scene_") || it.hidden) return false;



          if (it.effect === "scene_cta") return true;



          const m = mapSpan(keeps, it.start, it.end);



          return m && m[1] > total - sec + 0.3;



        });



        if (hasEndScene) return null;



        return <Sequence from={from} durationInFrames={Math.max(1, Math.round(total * fps) - from)} layout="none">



          <BlurCard plan={plan} W={W} H={H} dur={sec} text={o.text} sub={o.sub} arrows />



        </Sequence>;



      })()}



      <ReelsChrome p={p} total={total} />



      <EditorialChrome p={p} />



      <SoundLayer p={p} keeps={keeps} total={total} />



    </AbsoluteFill>



  );



};







export function durationFrames(plan: Plan, fps: number) {



  const keeps = keepsOf(plan);



  return Math.max(1, Math.round(keeps.reduce((a, k) => a + (k.e - k.s), 0) * fps));



}



