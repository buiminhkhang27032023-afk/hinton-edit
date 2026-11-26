import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Player, PlayerRef } from "@remotion/player";

import { HintonVideo, editorMedia, soundEvents, musicVolumeAt, musicRange, sfxPlay, sfxUrl, hashStr, speechSpans } from "../composition/HintonVideo";

import { computeZ, type Plan } from "../composition/types";

import { themeOf, getSceneLayout } from "../composition/scenes";

import { centerFor, keepsOf, mapSpan, mapTNext, setRange, totalOf, unmapT } from "../composition/timeline";

import { api, ASPECTS, dims, FILLS, fmt } from "./api";

import { applyPatch, Op, replay } from "./patch";

import { Timeline, clonePlanForDrag } from "./Timeline";

import { Inspector } from "./Inspector";

import { Library } from "./Library";

import { Transcript } from "./Transcript";

import { Chat, AiChange } from "./Chat";

import { RebuildDialog } from "./Rebuild";

import { ExportDialog } from "./ExportDialog";

import { ShortcutModal } from "./ShortcutModal";

import { HintonLogo } from "./HintonLogo";

import { isActionTriggered, loadShortcuts } from "./shortcuts";

import { FONTS_LIST } from "./Inspector";



export type Sel = { kind: string; id?: string } | null;

export const FPS = 30;



export type Ctx = {

  pid: string; plan: Plan; catalog: any;

  set: (p: Plan, opts?: { lock?: string; coalesce?: string }) => void;

  sel: Sel; select: (s: Sel) => void;

  time: number; srcTime: number; seek: (cutT: number) => void;

  keeps: ReturnType<typeof keepsOf>; total: number; highlight: Set<string>;

  toggleLeftPanel?: () => void;

  leftCollapsed?: boolean;

  playing?: boolean;

  pause?: () => void;

  play?: () => void;

};



/** Khóa phần tử người dùng vừa sửa tay (CLAUDE.md 6.5b) */

function lockItem(p: Plan, id: string): Plan {

  const q: any = p;

  if (q.hook && q.hook.id === id) q.hook.locked = true;

  for (const k of ["emphasis_text", "images", "video_effects", "transitions", "sfx"]) for (const it of q[k] || []) if (it.id === id) it.locked = true;

  if (id === "subtitles") q.subtitles.locked = true;

  if (id === "music") q.music.locked = true;

  return p;

}



const TimeDisplay: React.FC<{ time: number; total: number }> = ({ time, total }) => {

  const spanRef = useRef<HTMLSpanElement>(null);

  const totalRef = useRef(total);

  totalRef.current = total;



  useEffect(() => {

    const el = spanRef.current;

    if (!el) return;

    const onT = (e: any) => {

      const curT = typeof e.detail === "number" ? e.detail : (e.detail?.t ?? 0);

      el.textContent = `${fmt(curT)} / ${fmt(totalRef.current)}`;

    };

    window.addEventListener("hinton-t", onT);

    return () => window.removeEventListener("hinton-t", onT);

  }, []);



  return (

    <span ref={spanRef} className="tc">

      {fmt(time)} / {fmt(total)}

    </span>

  );

};



export const Editor: React.FC<{ pid: string; catalog: any; home: () => void; openSettings: () => void }> = ({ pid, catalog, home, openSettings }) => {

  const [plan, setPlan] = useState<Plan | null>(null);

  const [past, setPast] = useState<Plan[]>([]);

  const [future, setFuture] = useState<Plan[]>([]);

  const [sel, setSel] = useState<Sel>(null);

  const [time, setTime] = useState(0);

  const [playing, setPlaying] = useState(false);

  const [aspect, setAspect] = useState("goc");

  const [fill, setFill] = useState("crop");

  const [safe, setSafe] = useState(false);

  const [showFaceZone, setShowFaceZone] = useState(false);

  const [isFullscreen, setIsFullscreen] = useState(false);



  const toggleFullscreen = useCallback(() => {

    setIsFullscreen((prev) => {

      const next = !prev;

      if (document.activeElement && typeof (document.activeElement as HTMLElement).blur === "function") {

        (document.activeElement as HTMLElement).blur();

      }

      if (next) {

        setSel(null);

      }

      setTimeout(() => {

        try {

          if (next && !document.fullscreenElement) {

            document.documentElement.requestFullscreen?.().catch(() => {});

          } else if (!next && document.fullscreenElement) {

            document.exitFullscreen?.().catch(() => {});

          }

        } catch {}

        window.dispatchEvent(new Event("resize"));

      }, 30);

      return next;

    });

  }, []);



  useEffect(() => {

    const onFsChange = () => {

      if (!document.fullscreenElement) setIsFullscreen(false);

    };

    document.addEventListener("fullscreenchange", onFsChange);

    return () => document.removeEventListener("fullscreenchange", onFsChange);

  }, []);



  useEffect(() => {

    const handleApplyNotes = (e: any) => {

      const prompt = e.detail;

      if (prompt) {

        setRightTab("ai");

        setTimeout(() => {

          window.dispatchEvent(new CustomEvent("hinton-trigger-ai", { detail: prompt }));

        }, 120);

      }

    };

    window.addEventListener("hinton-apply-notes", handleApplyNotes);

    return () => window.removeEventListener("hinton-apply-notes", handleApplyNotes);

  }, []);

  const [rightTab, setRightTab] = useState<"prop" | "ai" | "text">("prop");

  const [saving, setSaving] = useState<"" | "dang" | "da" | "loi">("");

  const [saveError, setSaveError] = useState<string>("");

  const [versions, setVersions] = useState<{ id: string; name: string }[]>([]);

  const [showExport, setShowExport] = useState(false);

  const [showRebuild, setShowRebuild] = useState(false);

  const [showShortcuts, setShowShortcuts] = useState(false);

  const [showToolsMenu, setShowToolsMenu] = useState(false);

  const [draggingSplitter, setDraggingSplitter] = useState<string | null>(null);

  const [showColorPanel, setShowColorPanel] = useState(false);

  const [showBeautyPanel, setShowBeautyPanel] = useState(false);

  const [showAudioPanel, setShowAudioPanel] = useState(false);

  const [showSubtitlePanel, setShowSubtitlePanel] = useState(false);

  const [showImagePanel, setShowImagePanel] = useState(false);

  const [layoutMode, setLayoutMode] = useState<"capcut" | "video-left" | "video-right" | "standard">(() => {

    return (localStorage.getItem("hinton_layout_mode") as any) || "capcut";

  });

  const updateLayout = (mode: "capcut" | "video-left" | "video-right" | "standard") => {

    setLayoutMode(mode);

    localStorage.setItem("hinton_layout_mode", mode);

    setToast(

      mode === "capcut"

        ? "🎬 Đã bật bố cục Video bên phải (full dọc)"

        : mode === "video-left"

        ? "⬅ Đã bật bố cục Video bên trái"

        : mode === "video-right"

        ? "📐 Đã bật bố cục Video bên phải (Timeline rộng)"

        : "⬌ Đã về bố cục mặc định (Video ở giữa)"

    );

    setTimeout(() => window.dispatchEvent(new Event("resize")), 60);

  };

    // Splitter widths and heights state



  const [libWidth, setLibWidth] = useState(() => {

    const s = localStorage.getItem("hinton_lib_width");

    return s ? Math.max(200, Math.min(460, parseInt(s, 10))) : 260;

  });

  const [videoWidth, setVideoWidth] = useState(() => {

    const s = localStorage.getItem("hinton_video_width");

    return s ? Math.max(360, Math.min(1200, parseInt(s, 10))) : 520;

  });

  const [tlHeight, setTlHeight] = useState(() => {

    const s = localStorage.getItem("hinton_tl_height");

    return s ? Math.max(140, Math.min(600, parseInt(s, 10))) : 230;

  });



    const onStartResize = (type: "lib" | "video" | "tl", e: React.PointerEvent) => {

    e.preventDefault();

    e.stopPropagation();

    setDraggingSplitter(type);

    const startX = e.clientX;

    const startY = e.clientY;

    const startLibW = libWidth;

    const startVideoW = videoWidth;

    const startTlH = tlHeight;



    const handlePointerMove = (ev: PointerEvent) => {

      if (type === "lib") {

        const delta = ev.clientX - startX;

        if (startLibW + delta < 160) {

          setLeftCollapsed(true);

          localStorage.setItem("hinton_left_collapsed", "1");

        } else {

          setLeftCollapsed(false);

          localStorage.setItem("hinton_left_collapsed", "0");

          const nw = Math.max(200, Math.min(500, startLibW + delta));

          setLibWidth(nw);

          localStorage.setItem("hinton_lib_width", String(nw));

        }

      } else if (type === "video") {

        const delta = layoutMode === "video-left" ? (ev.clientX - startX) : (startX - ev.clientX);

        const nw = Math.max(340, Math.min(window.innerWidth * 0.85, startVideoW + delta));

        setVideoWidth(nw);

        localStorage.setItem("hinton_video_width", String(nw));

      } else if (type === "tl") {

        const delta = startY - ev.clientY;

        const nh = Math.max(120, Math.min(window.innerHeight * 0.65, startTlH + delta));

        setTlHeight(nh);

        localStorage.setItem("hinton_tl_height", String(nh));

      }

      window.dispatchEvent(new Event("resize"));

    };



    const handlePointerUp = () => {

      setDraggingSplitter(null);

      window.removeEventListener("pointermove", handlePointerMove);

      window.removeEventListener("pointerup", handlePointerUp);

      window.dispatchEvent(new Event("resize"));

    };



    window.addEventListener("pointermove", handlePointerMove);

    window.addEventListener("pointerup", handlePointerUp);

  };

  const isDraggingSplitter = useRef<string | null>(null);



  const startDragSplitter = (type: "lib" | "video" | "tl", e: React.PointerEvent) => {

    e.preventDefault();

    isDraggingSplitter.current = type;

    const startX = e.clientX;

    const startY = e.clientY;

    const initialLibW = libWidth;

    const initialVideoW = videoWidth;

    const initialTlH = tlHeight;



    const onPointerMove = (ev: PointerEvent) => {

      if (!isDraggingSplitter.current) return;

      if (isDraggingSplitter.current === "lib") {

        const delta = ev.clientX - startX;

        if (initialLibW + delta < 160) {

          setLeftCollapsed(true);

          localStorage.setItem("hinton_left_collapsed", "1");

        } else {

          setLeftCollapsed(false);

          localStorage.setItem("hinton_left_collapsed", "0");

          const newW = Math.max(200, Math.min(480, initialLibW + delta));

          setLibWidth(newW);

          localStorage.setItem("hinton_lib_width", String(newW));

        }

      } else if (isDraggingSplitter.current === "video") {

        const delta = layoutMode === "video-left" ? (ev.clientX - startX) : (startX - ev.clientX);

        const newW = Math.max(340, Math.min(window.innerWidth * 0.75, initialVideoW + delta));

        setVideoWidth(newW);

        localStorage.setItem("hinton_video_width", String(newW));

      } else if (isDraggingSplitter.current === "tl") {

        const delta = startY - ev.clientY;

        const newH = Math.max(140, Math.min(window.innerHeight * 0.65, initialTlH + delta));

        setTlHeight(newH);

        localStorage.setItem("hinton_tl_height", String(newH));

      }

      window.dispatchEvent(new Event("resize"));

    };



    const onPointerUp = () => {

      isDraggingSplitter.current = null;

      window.removeEventListener("pointermove", onPointerMove);

      window.removeEventListener("pointerup", onPointerUp);

      window.dispatchEvent(new Event("resize"));

    };



    window.addEventListener("pointermove", onPointerMove);

    window.addEventListener("pointerup", onPointerUp);

  };



  const [stageAlign, setStageAlign] = useState<"left" | "center">(() => {

    return (localStorage.getItem("hinton_stage_align") as any) || "left";

  });

  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(() => {

    return localStorage.getItem("hinton_left_collapsed") === "1";

  });



  const closeAllPanels = () => {

    setShowToolsMenu(false);

    setShowColorPanel(false);

    setShowBeautyPanel(false);

    setShowAudioPanel(false);

    setShowSubtitlePanel(false);

    setShowImagePanel(false);

  };

  const [customShortcuts, setCustomShortcuts] = useState<Record<string, string[]>>(() => loadShortcuts());



  useEffect(() => {

    const handleShortcutsChanged = (e: any) => {

      setCustomShortcuts(e.detail || loadShortcuts());

    };

    window.addEventListener("hinton-shortcuts-changed", handleShortcutsChanged);

    return () => window.removeEventListener("hinton-shortcuts-changed", handleShortcutsChanged);

  }, []);



  // Tự động đóng các popover thanh công cụ khi bấm ra ngoài

  useEffect(() => {

    if (!showColorPanel && !showBeautyPanel && !showAudioPanel && !showSubtitlePanel && !showImagePanel) return;

    const onPointerDown = (e: PointerEvent) => {

      const target = e.target as HTMLElement | null;

      if (target && target.closest(".toolbar-popover, .toolbar-popover-btn")) return;

      closeAllPanels();

    };

    window.addEventListener("pointerdown", onPointerDown);

    return () => window.removeEventListener("pointerdown", onPointerDown);

  }, [showColorPanel, showBeautyPanel, showAudioPanel, showSubtitlePanel, showImagePanel]);

  const rebuilding = useRef(false);

  useEffect(() => { rebuilding.current = showRebuild; }, [showRebuild]);

  const [toast, setToast] = useState<string>("");

  const [aiBase, setAiBase] = useState<{ base: Plan; changes: (AiChange & { kept: boolean; undone: boolean })[] } | null>(null);

  const [pendingExport, setPendingExport] = useState<any>(null);

  const [projName, setProjName] = useState("");

  const [preview, setPreview] = useState<{ keeps: number[][]; url: string | null; ready: boolean; building: boolean; error?: string } | null>(null);

  const player = useRef<PlayerRef>(null);

  const saveTimer = useRef<any>(null);

  const coalesceKey = useRef<string>("");

  const dirty = useRef(false);



  // ---- tải bản nháp

  const currentRev = useRef<number>(0);

  const load = useCallback(async () => {

    try {

      const p = await api<Plan>(`/api/projects/${pid}/plan`);

      if (typeof (p as any).rev === "number") currentRev.current = (p as any).rev;

      setPlan(p);

      setSaving("da");

      setSaveError("");

      const o = p.outputs?.[0];

      if (o) { setAspect(o.aspect); setFill(o.fill || "crop"); }

      return p;

    } catch (e: any) {

      setSaving("loi");

      setSaveError(e.message || "Không thể tải bản nháp");

      return null;

    }

  }, [pid]);

  useEffect(() => {

    load();

    api(`/api/projects/${pid}`).then((d) => setProjName(d.name)).catch(() => {});

    api(`/api/projects/${pid}/versions`).then(setVersions).catch(() => {});

  }, [pid, load]);



  // ---- lưu tự động chống xung đột

  const save = useCallback((p: Plan) => {

    clearTimeout(saveTimer.current);

    dirty.current = true;

    setSaving("dang");

    setSaveError("");

    saveTimer.current = setTimeout(async () => {

      try {

        const payload: any = { ...p };

        const baseRev = Math.max((p as any).rev || 0, currentRev.current, (latest.current as any)?.rev || 0);

        if (baseRev > 0) payload.rev = baseRev;

        const r = await api<Plan>(`/api/projects/${pid}/plan`, { method: "PUT", body: payload });

        dirty.current = false;

        const newRev = (r as any).rev;

        if (typeof newRev === "number") currentRev.current = newRev;

        setPlan((cur) => (cur ? { ...cur, rev: newRev } as any : cur));

        setSaving("da");

        setSaveError("");

      } catch (e: any) {

        if (e.status === 409) {

          try {

            const revRes = await api<{ rev: number }>(`/api/projects/${pid}/plan/rev`);

            if (revRes && typeof revRes.rev === "number") {

              currentRev.current = revRes.rev;

              const retryPayload = { ...p, rev: revRes.rev };

              const r2 = await api<Plan>(`/api/projects/${pid}/plan`, { method: "PUT", body: retryPayload });

              dirty.current = false;

              const newRev2 = (r2 as any).rev;

              if (typeof newRev2 === "number") currentRev.current = newRev2;

              setPlan((cur) => (cur ? { ...cur, rev: newRev2 } as any : cur));

              setSaving("da");

              setSaveError("");

              return;

            }

          } catch {

            await load();

            setToast("⚠️ Bản nháp đã được đồng bộ lại từ máy chủ");

            return;

          }

        }

        setSaving("loi");

        setSaveError(e.message || "Lỗi lưu bản nháp");

        setToast(`⚠️ Lỗi lưu: ${e.message || "Không thể lưu bản nháp"}`);

      }

    }, 600);

  }, [pid, load]);



  const latest = useRef<Plan | null>(null);

  useEffect(() => { latest.current = plan; }, [plan]);

  const flush = useCallback(async () => {

    if (!dirty.current || !latest.current) return;

    clearTimeout(saveTimer.current);

    try { await api(`/api/projects/${pid}/plan`, { method: "PUT", body: latest.current }); dirty.current = false; setSaving("da"); }

    catch { /* bản trên máy mới hơn */ }

  }, [pid]);

  const exit = async () => { await flush(); home(); };

  const rebuilt = async () => {

    clearTimeout(saveTimer.current); dirty.current = false;

    setShowRebuild(false); setSel(null); setAiBase(null); setPast([]); setFuture([]);

    await load();

    setVersions(await api(`/api/projects/${pid}/versions`));

    setToast("Đã dựng lại bản nháp. Bản trước nằm trong ô Phiên bản.");

  };



  const set = useCallback((p: Plan, opts: { lock?: string; coalesce?: string } = {}) => {

    const next = opts.lock ? lockItem(structuredClone(p), opts.lock) : p;

    setPlan((cur) => {

      if (!cur) return next;

      if (!opts.coalesce || opts.coalesce !== coalesceKey.current) setPast((h) => [...h.slice(-99), cur]);

      coalesceKey.current = opts.coalesce || "";

      setFuture([]);

      return next;

    });

    save(next);

  }, [save]);



  const undo = useCallback(() => {

    setPast((h) => {

      if (!h.length || !plan) return h;

      const prev = h[h.length - 1];

      setFuture((f) => [plan, ...f]); setPlan(prev); save(prev); coalesceKey.current = "";

      return h.slice(0, -1);

    });

  }, [plan, save]);

  const redo = useCallback(() => {

    setFuture((f) => {

      if (!f.length || !plan) return f;

      const nx = f[0];

      setPast((h) => [...h, plan]); setPlan(nx); save(nx); coalesceKey.current = "";

      return f.slice(1);

    });

  }, [plan, save]);



  // ---- theo dõi Claude/AI agent sửa từ bên ngoài (MCP)

  useEffect(() => {

    const t = setInterval(async () => {

      try {

        const r = await api(`/api/projects/${pid}/plan/rev`);

        setPendingExport(r.pending_export || null);

        if (r.preview) setPreview(r.preview);

        if (plan && !dirty.current && !rebuilding.current && r.rev > ((plan as any).rev || 0)) {

          const p = await api<Plan>(`/api/projects/${pid}/plan`);

          setPast((h) => [...h.slice(-99), plan]); setPlan(p);

          setToast(`Claude vừa sửa bản nháp${(p as any).last_ai?.label ? `: ${(p as any).last_ai.label}` : ""}`);

        }

      } catch { /* */ }

    }, 1500);

    return () => clearInterval(t);

  }, [pid, plan]);

  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 4500); return () => clearTimeout(t); } }, [toast]);



  // ---- phím tắt

  useEffect(() => {

    const onKey = (e: KeyboardEvent) => {

      const target = e.target as HTMLElement;

      const tag = target?.tagName;

      const isTextInput =

        (tag === "INPUT" && (target as HTMLInputElement).type !== "range" && (target as HTMLInputElement).type !== "checkbox" && (target as HTMLInputElement).type !== "radio") ||

        tag === "TEXTAREA" ||

        target?.isContentEditable;



      // Không can thiệp nếu người dùng đang gõ chữ trong ô nhập liệu

      if (isTextInput || tag === "SELECT") return;



      // Phím Space để phát / dừng (được ưu tiên xử lý đặc biệt, kể cả khi đang ở Toàn màn hình)

      if (e.key === " " || e.code === "Space" || isActionTriggered("play_pause", e, customShortcuts)) {

        e.preventDefault();

        e.stopPropagation();

        if (target && typeof target.blur === "function") {

          target.blur();

        }

        toggle();

        return;

      }



      if (isActionTriggered("undo", e, customShortcuts)) {

        e.preventDefault();

        undo();

      } else if (isActionTriggered("redo", e, customShortcuts)) {

        e.preventDefault();

        redo();

      } else if (isActionTriggered("split", e, customShortcuts)) {

        e.preventDefault();

        splitHere();

      } else if (isActionTriggered("ripple_left", e, customShortcuts)) {

        e.preventDefault();

        rippleLeft();

      } else if (isActionTriggered("ripple_right", e, customShortcuts)) {

        e.preventDefault();

        rippleRight();

      } else if (isActionTriggered("delete_word", e, customShortcuts)) {

        e.preventDefault();

        deleteCurrentWord();

      } else if (isActionTriggered("delete", e, customShortcuts)) {

        e.preventDefault();

        handleDeleteAction();

      } else if (isActionTriggered("seek_left", e, customShortcuts)) {

        e.preventDefault();

        seek(Math.max(0, time - 1));

      } else if (isActionTriggered("seek_right", e, customShortcuts)) {

        e.preventDefault();

        seek(Math.min(total, time + 1));

      } else if (e.key === "Escape" && isFullscreen) {

        e.preventDefault();

        setIsFullscreen(false);

        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});

      } else if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) {

        e.preventDefault();

        toggleFullscreen();

      }

    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);

  });



  const keeps = useMemo(() => (plan ? keepsOf(plan) : []), [plan?.cuts, plan?.words, plan?.source.duration]);

  const total = useMemo(() => totalOf(keeps), [keeps]);



  // ---- bản xem liền mạch khớp đoạn cắt hiện tại?

  const pvMatch = !!preview?.ready && !!preview.url && preview.keeps.length === keeps.length &&

    preview.keeps.every((k, i) => Math.abs(k[0] - keeps[i].s) < 0.02 && Math.abs(k[1] - keeps[i].e) < 0.02);

  const nativeUrl = pvMatch ? preview!.url! : null;



  // ---- ĐỒNG HỒ PHÁT: khi có bản xem liền mạch, thẻ <video> thật là đồng hồ chuẩn.

  // Video + giọng tự phát (không bị tua lại); Remotion chỉ vẽ lớp phủ theo video.currentTime; nhạc + SFX phát theo cùng đồng hồ.

  const isPlayingIntent = useRef(false);

  const timeRef = useRef(0);

  const media = useRef<{ v: HTMLVideoElement; music: HTMLAudioElement; raf: number; lastT: number; lastUi: number; pool: Map<string, HTMLAudioElement>; active: Set<HTMLAudioElement> } | null>(null);

  if (!media.current && typeof document !== "undefined") {

    const v = document.createElement("video");

    v.playsInline = true; v.preload = "auto";

    const music = new Audio(); music.loop = true; music.preload = "auto";

    media.current = { v, music, raf: 0, lastT: 0, lastUi: 0, pool: new Map(), active: new Set() };

    editorMedia.video = v;

  }

  if (media.current && editorMedia.video !== media.current.v) {

    editorMedia.video = media.current.v;

  }

  const live = useRef<any>({});

  live.current = { plan, keeps, total, nativeUrl, catalog };

  useEffect(() => {

    const m = media.current!;

    if (!nativeUrl && !m.v.paused) {   // bản xem đang dựng lại (vừa sửa đoạn cắt) -> dừng hẳn, không để tiếng chạy ngầm

      cancelAnimationFrame(m.raf); m.v.pause(); m.music.pause(); m.active.forEach((a) => a.pause()); m.active.clear(); setPlaying(false);

      isPlayingIntent.current = false;

    }

    if (nativeUrl && !m.v.src.endsWith(nativeUrl)) {

      const wasT = m.v.currentTime || 0;

      const wasPlaying = isPlayingIntent.current || !m.v.paused || playing;

      cancelAnimationFrame(m.raf);

      m.v.pause();

      m.music.pause();

      setPlaying(false);

      m.v.src = nativeUrl;

      m.v.preload = "auto";

      m.v.load();

      editorMedia.video = m.v;



      const onCanPlay = () => {

        m.v.removeEventListener("canplay", onCanPlay);

        try {

          if (m.v.duration && wasT > 0) {

            m.v.currentTime = Math.min(wasT, m.v.duration);

          }

        } catch { /* */ }

        player.current?.seekTo(Math.round((m.v.currentTime || wasT) * FPS));

        if (wasPlaying && isPlayingIntent.current) {

          playAll();

        }

      };



      if (m.v.readyState >= 2) {

        onCanPlay();

      } else {

        m.v.addEventListener("canplay", onCanPlay, { once: true });

        setTimeout(() => {

          player.current?.seekTo(Math.round(wasT * FPS));

        }, 50);

      }

    }

  }, [nativeUrl]);

  useEffect(() => () => { const m = media.current; if (m) { m.v.pause(); m.music.pause(); cancelAnimationFrame(m.raf); } editorMedia.video = null; }, []);

  useEffect(() => {

    const m = media.current;

    if (!m) return;

    const aSet = plan?.audio_settings || {};

    const vMuted = !!aSet.video_mute;

    const vVol = (aSet.video_vol !== undefined ? aSet.video_vol : 100) / 100;

    if (m.v) {

      m.v.muted = vMuted || vVol <= 0;

      m.v.volume = vMuted ? 0 : Math.max(0, Math.min(1, vVol));

    }

    const mMuted = !!(aSet.music_mute || !plan?.music?.enabled);

    const mVolMult = (aSet.music_vol !== undefined ? aSet.music_vol : 100) / 100;

    if (m.music) {

      if (mMuted || mVolMult <= 0) m.music.pause();

    }

  }, [plan?.audio_settings, plan?.music]);

  const musicSrc = plan?.music?.enabled && plan.music.track ? `/assets/music/${plan.music.track}` : "";

  useEffect(() => { const m = media.current!; if (!musicSrc) { m.music.pause(); m.music.removeAttribute("src"); } else if (!m.music.src.endsWith(musicSrc)) m.music.src = musicSrc; }, [musicSrc]);



  const tick = useCallback(() => {

    const m = media.current!; const L = live.current;

    if (m.v.paused) return;

    if (m.v.seeking) {
      m.raf = requestAnimationFrame(tick);
      return;
    }

    const t = m.v.currentTime;
    timeRef.current = t;

    const f = Math.round(t * FPS);

    if (player.current && player.current.getCurrentFrame() !== f) player.current.seekTo(f);

    // Xử lý âm lượng và tắt tiếng theo cấu hình audio_settings

    const aSet = L.plan.audio_settings || {};

    const vMuted = !!aSet.video_mute;

    const vVol = (aSet.video_vol !== undefined ? aSet.video_vol : 100) / 100;

    if (m.v) {

      m.v.muted = vMuted || vVol <= 0;

      m.v.volume = vMuted ? 0 : Math.max(0, Math.min(1, vVol));

    }



    // nhạc nền + SFX theo cùng đồng hồ

    const speech = speechSpans(L.plan.words, L.keeps);

    const mMuted = !!(aSet.music_mute || !L.plan.music?.enabled);

    const mVolMult = (aSet.music_vol !== undefined ? aSet.music_vol : 100) / 100;

    if (m.music.src && !mMuted && mVolMult > 0) {

      const [ma, mb] = musicRange(L.plan.music, L.total);

      if (t >= ma && t < mb) {

        if (m.music.paused) { const dd = m.music.duration || 0; m.music.currentTime = dd ? (t - ma) % dd : 0; m.music.play().catch(() => {}); }

        const baseVol = musicVolumeAt(L.plan.music, speech, t, L.total);

        m.music.volume = Math.max(0, Math.min(1, baseVol * mVolMult));

      } else if (!m.music.paused) m.music.pause();

    } else if (!m.music.paused) {

      m.music.pause();

    }



    const sMuted = !!aSet.sfx_mute;

    const sVolMult = (aSet.sfx_vol !== undefined ? aSet.sfx_vol : 100) / 100;

    if (!sMuted && sVolMult > 0 && t > m.lastT && t - m.lastT < 0.5) {

      for (const e of soundEvents(L.plan, L.keeps)) {

        if (e.at > m.lastT && e.at <= t) {

          const u = sfxUrl("", L.catalog?.sfx, e.code, hashStr(e.seed));

          if (!u) continue;

          let base = m.pool.get(u); if (!base) { base = new Audio(u); m.pool.set(u, base); }

          const sp = sfxPlay(e, L.catalog?.sfx_dur);

          const a = base.cloneNode() as HTMLAudioElement; a.volume = Math.max(0, Math.min(1, e.vol * sVolMult)); a.loop = sp.loop;

          try { a.currentTime = sp.off; } catch { /* */ }

          a.play().catch(() => {}); m.active.add(a);

          setTimeout(() => { a.pause(); m.active.delete(a); }, Math.max(50, (sp.len - (t - e.at)) * 1000));

        }

      }

    }

    m.lastT = t;

    const now = performance.now();

    window.dispatchEvent(new CustomEvent("hinton-t", { detail: t })); // vạch đầu đọc chạy mượt từng khung hình (không render lại React)

    if (now - m.lastUi > 160) { m.lastUi = now; setTime(t); }

    if (m.v.ended || t >= L.total - 0.03) { pauseAll(); setTime(Math.min(t, L.total)); return; }

    m.raf = requestAnimationFrame(tick);

  }, []);



  // DỪNG = dừng TẤT CẢ (video thật, giọng, nhạc, SFX, trình phát Remotion) — bất kể đang ở chế độ phát nào

  const pauseAll = useCallback(() => {

    isPlayingIntent.current = false;

    const m = media.current!;

    const wasNative = !m.v.paused;

    cancelAnimationFrame(m.raf);

    try { m.v.pause(); } catch { /* */ }

    try { m.music.pause(); } catch { /* */ }

    m.active.forEach((a) => { try { a.pause(); } catch { /* */ } });

    m.active.clear();

    try { player.current?.pause(); } catch { /* */ }

    setPlaying(false);

    if (wasNative || live.current.nativeUrl) {
      const curT = (wasNative && m.v.currentTime > 0) ? m.v.currentTime : timeRef.current;
      timeRef.current = curT;
      setTime(curT);
      window.dispatchEvent(new CustomEvent("hinton-t", { detail: curT }));
    }

  }, []);



  const playAll = useCallback(() => {

    const m = media.current!;

    const L = live.current;

    isPlayingIntent.current = true;



    // Chế độ không có bản xem liền mạch (chạy trực tiếp bằng Remotion)

    if (!L.nativeUrl) {

      try {

        player.current?.play();

        setPlaying(true);

      } catch { /* */ }

      return;

    }



    if (editorMedia.video !== m.v) editorMedia.video = m.v;

    let t = timeRef.current;
    if (t >= L.total - 0.05) {
      t = 0;
      timeRef.current = 0;
    }

    // Chế độ không có bản xem liền mạch (chạy trực tiếp bằng Remotion)
    if (!L.nativeUrl) {
      try {
        player.current?.seekTo(Math.round(t * FPS));
        player.current?.play();
        setPlaying(true);
      } catch { /* */ }
      return;
    }

    if (editorMedia.video !== m.v) editorMedia.video = m.v;

    const startPlayback = () => {
      if (!isPlayingIntent.current) return;
      try {
        if (m.v.readyState >= 1 && Math.abs(m.v.currentTime - t) > 0.04) {
          m.v.currentTime = t;
        }
      } catch { /* */ }
      m.lastT = m.v.currentTime || t;
      player.current?.seekTo(Math.round(m.lastT * FPS));



      const p = m.v.play();

      if (p !== undefined) {

        p.then(() => {

          if (!isPlayingIntent.current) {

            m.v.pause();

            return;

          }

          setPlaying(true);

          cancelAnimationFrame(m.raf);

          m.raf = requestAnimationFrame(tick);

        }).catch((err: any) => {

          // Nếu bị ngắt (AbortError do load video), tự động retry một lần khi canplay

          if (err.name === "AbortError" && isPlayingIntent.current) {

            const onRetry = () => {

              m.v.removeEventListener("canplay", onRetry);

              if (isPlayingIntent.current) {

                m.v.play().then(() => {

                  setPlaying(true);

                  cancelAnimationFrame(m.raf);

                  m.raf = requestAnimationFrame(tick);

                }).catch(() => {});

              }

            };

            m.v.addEventListener("canplay", onRetry, { once: true });

            return;

          }

          console.warn("m.v.play err:", err);

          // Fallback an toàn: nếu m.v không phát được, chuyển sang Remotion player để không bao giờ bị đơ

          try {

            player.current?.play();

            setPlaying(true);

          } catch { /* */ }

        });

      }

    };



    if (m.v.readyState >= 2) {

      startPlayback();

    } else {

      let started = false;

      const onReady = () => {

        if (started) return;

        started = true;

        m.v.removeEventListener("canplay", onReady);

        m.v.removeEventListener("loadeddata", onReady);

        startPlayback();

      };

      m.v.addEventListener("canplay", onReady, { once: true });

      m.v.addEventListener("loadeddata", onReady, { once: true });

      setTimeout(onReady, 250);

    }

  }, [tick]);



  const toggle = useCallback(() => {

    const m = media.current!;

    if (playing || !m.v.paused || player.current?.isPlaying()) {

      pauseAll();

    } else {

      playAll();

    }

  }, [playing, pauseAll, playAll]);

  useEffect(() => {

    const hPause = () => pauseAll();

    const hPlay = () => playAll();

    window.addEventListener("hinton-pause", hPause);

    window.addEventListener("hinton-play", hPlay);

    return () => {

      window.removeEventListener("hinton-pause", hPause);

      window.removeEventListener("hinton-play", hPlay);

    };

  }, [pauseAll, playAll]);



  // Chế độ dự phòng (bản xem liền mạch chưa dựng xong): dùng đồng hồ của Remotion

  useEffect(() => {

    const p = player.current;

    if (!p) return;

    let last = 0;

    const onF = (e: any) => {
      if (live.current.nativeUrl) return;
      const t = e.detail.frame / FPS;
      timeRef.current = t;
      const now = performance.now();
      window.dispatchEvent(new CustomEvent("hinton-t", { detail: t }));
      if (!p.isPlaying() || now - last > 160) { last = now; setTime(t); }
    };

    const onPlay = () => { if (!live.current.nativeUrl) setPlaying(true); };

    const onPause = () => {
      if (!live.current.nativeUrl) {
        setPlaying(false);
        const t = p.getCurrentFrame() / FPS;
        timeRef.current = t;
        setTime(t);
      }
    };

    p.addEventListener("frameupdate", onF); p.addEventListener("play", onPlay); p.addEventListener("pause", onPause);

    return () => { p.removeEventListener("frameupdate", onF); p.removeEventListener("play", onPlay); p.removeEventListener("pause", onPause); };

  }, [plan !== null]);

  const seek = useCallback((t: number) => {
    const m = media.current!; const L = live.current;
    t = Math.max(0, Math.min(L.total, t));
    timeRef.current = t;
    player.current?.seekTo(Math.round(t * FPS)); setTime(t);

    window.dispatchEvent(new CustomEvent("hinton-t", { detail: t }));

    if (L.nativeUrl) {

      try { m.v.currentTime = t; } catch { /* */ }

      m.lastT = t;

      if (m.music.src && m.music.duration) { const [ma] = musicRange(L.plan.music, L.total); m.music.currentTime = Math.max(0, t - ma) % m.music.duration; }

    }

  }, []);



  // ---- ＋ Thêm chữ nhanh ngay tại đầu đọc (Mike Editor style)

  function addQuickText() {

    if (!plan) return;

    const q: any = structuredClone(plan);

    const st = srcTime;

    const ed = Math.min(src.duration, st + 2.0);

    const id = `em_${Math.random().toString(36).slice(2, 8)}`;

    const newText = {

      id,

      start: Math.round(st * 1000) / 1000,

      end: Math.round(ed * 1000) / 1000,

      text: "CHỮ MỚI",

      effect: "pop_big",

      color: "#FFD400",

      size: 1.1,

      x: 0.5,

      y: 0.32,

      weight: 900,

      font: plan.subtitles?.font || "Phudu",

    };

    q.emphasis_text = [...(q.emphasis_text || []), newText];

    set(q, { lock: id });

    setSel({ kind: "emphasis_text", id });

    setToast("＋ Đã thêm chữ nhấn mới tại đầu đọc");

  }



  // ---- ✂ cắt ngang tại đầu đọc: chia đoạn video làm 2 để kéo giãn / xóa riêng

  // Hít nam châm thông minh: tự động hút vết cắt vào khoảng lặng giữa 2 từ hoặc mép từ
  function findMagneticSnapT(rawT: number): number {
    if (!plan?.words) return rawT;
    const words = plan.words.filter((w: any) => !w.del);
    for (let i = 0; i < words.length - 1; i++) {
      const w1 = words[i];
      const w2 = words[i + 1];
      const gapMid = (w1.e + w2.s) / 2;
      if (Math.abs(rawT - gapMid) <= 0.12) {
        return Math.round(gapMid * 1000) / 1000;
      }
    }
    for (const w of words) {
      if (Math.abs(rawT - w.s) <= 0.08) return w.s;
      if (Math.abs(rawT - w.e) <= 0.08) return w.e;
    }
    return rawT;
  }
  function splitHere() {

    if (!plan) return;

    const rawT = unmapT(keeps, time);
    const t = findMagneticSnapT(rawT);
    const k = keeps.find((x) => t > x.s + 0.05 && t < x.e - 0.05);

    if (!k) { setToast("Đặt đầu đọc vào giữa một đoạn video để cắt"); return; }

    const q: any = structuredClone(plan);

    q.splits = [...(q.splits || []), Math.round(t * 1000) / 1000];

    set(q);

    setToast("✂ Đã cắt (phím S / C) — kéo mép hoặc bấm Delete để xóa đoạn");

  }



  // ---- ⏪ Gọt bỏ phần trước đầu đọc (Ripple Trim Left - phím Q)

  function rippleLeft() {

    if (!plan) return;

    const rawT = unmapT(keeps, time);
    const t = findMagneticSnapT(rawT);
    const k = keeps.find((x) => t > x.s + 0.05 && t <= x.e);

    if (!k) { setToast("Đặt đầu đọc vào trong đoạn video để gọt bỏ phần trước"); return; }

    const q: any = structuredClone(plan);

    setRange(q, k.s, t, false);

    set(q);

    seek(k.off);

    setToast("⏪ Đã gọt bỏ phần trước đầu đọc (phím Q)");

  }



  // ---- ⏩ Gọt bỏ phần sau đầu đọc (Ripple Trim Right - phím W)

  function rippleRight() {

    if (!plan) return;

    const rawT = unmapT(keeps, time);
    const t = findMagneticSnapT(rawT);
    const k = keeps.find((x) => t >= x.s && t < x.e - 0.05);

    if (!k) { setToast("Đặt đầu đọc vào trong đoạn video để gọt bỏ phần sau"); return; }

    const q: any = structuredClone(plan);

    setRange(q, t, k.e, false);

    set(q);

    setToast("⏩ Đã gọt bỏ phần sau đầu đọc (phím W)");

  }



  // ---- 🔤 Xóa từ phụ đề tại đầu đọc (phím X)

  function deleteCurrentWord() {

    if (!plan) return;

    const t = unmapT(keeps, time);

    const wi = plan.words.findIndex((w) => t >= w.s && t <= w.e && !w.del);

    if (wi === -1) { setToast("Không có từ phụ đề nào tại đầu đọc để xóa"); return; }

    const q: any = structuredClone(plan);

    q.words[wi] = { ...q.words[wi], del: true };

    set(q);

    setToast(`🔤 Đã xóa từ "${plan.words[wi].w}" (phím X)`);

  }



  // ---- 🗑 Xóa nhanh: xóa phần tử đang chọn hoặc đoạn video tại đầu đọc

  function handleDeleteAction() {

    if (!plan) return;

    if (sel?.id) {

      removeSel();

      return;

    }

    const t = unmapT(keeps, time);

    const k = keeps.find((x) => t >= x.s && t <= x.e);

    if (k && keeps.length > 1) {

      const q: any = structuredClone(plan);

      setRange(q, k.s, k.e, false);

      set(q);

      setSel(null);

      setToast("🗑 Đã xóa đoạn video tại đầu đọc (Ctrl+Z để lấy lại)");

    } else {

      setToast("Không có đoạn video để xóa");

    }

  }



  if (!plan) return <div className="loading">Đang mở bản nháp…</div>;



  const src = plan.source;

  const d = dims(aspect, src);

  const srcTime = unmapT(keeps, time);

  const highlight = new Set<string>((aiBase?.changes || []).filter((c) => !c.kept && !c.undone).flatMap((c) => c.ids));

  const ki = Math.max(0, keeps.findIndex((k) => time < k.off + (k.e - k.s)));

  const curKeep = keeps[ki];

  const faceCenter = curKeep ? centerFor(plan, curKeep) : { x: 0.5, y: 0.42, zoom: 1 };

  const faceBox = {

    x1: faceCenter.x - 0.16 * (faceCenter.zoom || 1),

    y1: faceCenter.y - 0.18 * (faceCenter.zoom || 1),

    x2: faceCenter.x + 0.16 * (faceCenter.zoom || 1),

    y2: faceCenter.y + 0.22 * (faceCenter.zoom || 1),

  };



  let isFaceColliding = false;

  if (showFaceZone && sel?.id && plan) {

    let it: any = null;

    if (sel.kind === "hook") it = plan.hook;

    else if (sel.kind === "emphasis_text") it = plan.emphasis_text.find((x: any) => x.id === sel.id);

    else if (sel.kind === "images") it = plan.images.find((x: any) => x.id === sel.id);



    const isFullscreenScene = it && it.effect?.startsWith("scene_") && (it as any).data?.fullscreen !== false;

    const isIntroCard = sel.kind === "hook" && (plan as any).intro_card;



    if (it && !it.hidden && !isFullscreenScene && !isIntroCard && it.effect !== "text_behind_head" && it.layout !== "behind_head") {

      const elW = (sel.kind === "images" ? (it.w ?? 0.6) : (it.size ?? 1) * 0.55);

      const elH = (sel.kind === "images" ? elW * 0.7 : (it.size ?? 1) * 0.18);

      const elX = it.x ?? 0.5;

      const elY = it.y ?? (sel.kind === "hook" ? 0.16 : 0.34);

      const bx1 = elX - elW / 2;

      const by1 = elY - elH / 2;

      const bx2 = elX + elW / 2;

      const by2 = elY + elH / 2;

      isFaceColliding = !(bx2 < faceBox.x1 || bx1 > faceBox.x2 || by2 < faceBox.y1 || by1 > faceBox.y2);

    }

  }



  const toggleLeftPanel = () => {

    const next = !leftCollapsed;

    setLeftCollapsed(next);

    localStorage.setItem("hinton_left_collapsed", next ? "1" : "0");

    setTimeout(() => window.dispatchEvent(new Event("resize")), 50);

  };



  const ctx: Ctx = { pid, plan, catalog, set, sel, select: setSel, time, srcTime, seek, keeps, total, highlight, toggleLeftPanel, leftCollapsed, playing, pause: pauseAll, play: playAll };



  function removeSel() {

    if (!sel?.id || !plan) return;

    const q: any = structuredClone(plan);

    if (sel.kind === "keep") {

      const k = keeps[+sel.id];

      if (!k || keeps.length <= 1) return;

      setRange(q, k.s, k.e, false); set(q); setSel(null); setToast("Đã xóa đoạn video (Ctrl+Z để lấy lại)"); return;

    }

    if (sel.kind === "hook") q.hook = null;

    else q[sel.kind] = q[sel.kind].filter((x: any) => x.id !== sel.id);

    set(q); setSel(null);

  }



  // ---- AI

  const onAi = (res: { changes: AiChange[] }) => {

    if (!res.changes.length) return;

    const base = plan;

    const next = replay(base, res.changes);

    setPast((h) => [...h.slice(-99), base]); setFuture([]);

    setPlan(next); save(next);

    setAiBase({ base, changes: res.changes.map((c) => ({ ...c, kept: false, undone: false })) });

  };

  const aiUndo = (i: number) => {

    if (!aiBase) return;

    const ch = aiBase.changes.map((c, j) => (j === i ? { ...c, undone: true } : c));

    const next = replay(aiBase.base, ch.filter((c) => !c.undone));

    setAiBase({ ...aiBase, changes: ch }); setPlan(next); save(next);

  };

  const aiKeep = (i: number | "all") => {

    if (!aiBase) return;

    const ch = aiBase.changes.map((c, j) => (i === "all" || j === i ? { ...c, kept: true } : c));

    setAiBase(ch.every((c) => c.kept || c.undone) ? null : { ...aiBase, changes: ch });

  };



  const comp = { plan, width: d.w, height: d.h, fill: aspect === "goc" ? "crop" : fill, fps: FPS, base: "", useSource: false, editor: true,

    sfxLib: catalog?.sfx, sfxDur: catalog?.sfx_dur, previewUrl: pvMatch ? preview!.url : null, nativeClock: !!nativeUrl };

  const durF = Math.max(1, Math.round(total * FPS));



  return (

    <div

      className={`editor layout-${layoutMode} ${leftCollapsed ? "left-collapsed" : ""}`}

      style={{

        "--lib-w": `${leftCollapsed ? 0 : libWidth}px`,

        "--video-w": `${videoWidth}px`,

        "--tl-h": `${tlHeight}px`,

      } as any}>

      <div className="etop">

        <header className="ebar">

          <button className="ghost sm exit" onClick={exit} title="Lưu và về trang chủ">← Thoát</button>

          <HintonLogo onClick={exit} />

          <span className="pname" title={projName}>{projName}</span>

          <div className="sep" />

          <button className="ghost sm" disabled={!past.length} onClick={undo} title="Hoàn tác (Ctrl+Z)">↶ Hoàn tác</button>

          <button className="ghost sm" disabled={!future.length} onClick={redo} title="Làm lại (Ctrl+Y)">↷ Làm lại</button>

          <span

            className={`saved ${saving}`}

            title={saveError ? `${saveError} (Bấm để thử lưu lại)` : saving === "dang" ? "Đang lưu lên máy chủ…" : saving === "da" ? "Đã lưu bản nháp" : ""}

            style={{ cursor: saving === "loi" ? "pointer" : "default", userSelect: "none" }}

            onClick={() => {

              if (saving === "loi") {

                if (latest.current) save(latest.current);

                else load();

              }

            }}

          >

            {saving === "dang" ? "Đang lưu…" : saving === "da" ? "Đã lưu" : saving === "loi" ? "⚠️ Lỗi lưu (Bấm thử lại)" : ""}

          </span>

          <div className="sep" />

          <button

            type="button"

            className={`ebar-lib-btn ${leftCollapsed ? "off" : "on"}`}

            onClick={toggleLeftPanel}

            title={leftCollapsed ? "Mở bảng Thư viện (Chữ, Hoạt ảnh, Ảnh, Nhạc...)" : "Giấu / Ẩn bảng Thư viện để rộng màn hình"}

          >

            <span>📂 Thư viện</span>

            <span className="badge">{leftCollapsed ? "▶ Hiện" : "◀ Ẩn"}</span>

          </button>

          <div className="grow" />



          {/* BỘ CHỌN BỐ CỤC THU GỌN - TIẾT KIỆM 240PX ĐỂ KHÔNG BAO GIỜ CẮT NÚT XUẤT */}

          <select

            className="sm ebar-layout-select"

            value={layoutMode}

            onChange={(e) => updateLayout(e.target.value as any)}

            title="Đổi kiểu bố cục giao diện"

          >

            <option value="capcut">🎬 Bố cục Video phải</option>

            <option value="video-left">⬅ Bố cục Video trái</option>

            <option value="video-right">📐 Bố cục TL rộng</option>

            <option value="standard">⬌ Bố cục Ở giữa</option>

          </select>



          <select className="sm" value="" onChange={async (e) => {

            const v = e.target.value;

            if (v === "__save") { const name = prompt("Tên phiên bản:", `Nháp ${versions.length + 1}`); if (name !== null) { await api(`/api/projects/${pid}/versions`, { body: { name } }); setVersions(await api(`/api/projects/${pid}/versions`)); setToast("Đã lưu phiên bản"); } }

            else if (v) { if (confirm("Quay về phiên bản này? (bản hiện tại vẫn hoàn tác được)")) { setPast((h) => [...h, plan]); const p = await api(`/api/projects/${pid}/versions/${v}/restore`, { method: "POST" }); setPlan(p); } }

          }}>

            <option value="">Phiên bản ({versions.length})</option>

            <option value="__save">＋ Lưu phiên bản hiện tại</option>

            {versions.map((v) => <option key={v.id} value={v.id}>↺ {v.name}</option>)}

          </select>

          <button className="ghost sm" onClick={async () => { await flush(); setShowRebuild(true); }} title="Dựng lại bản nháp (đổi phong cách được)">⟳ Dựng lại</button>

          <button className="ghost sm ebar-settings-btn" onClick={openSettings} title="Cài đặt dự án">⚙</button>

          <div className="sep" style={{ margin: "0 6px", height: 22 }} />

          <button className="go sm" onClick={() => setShowExport(true)} style={{ flexShrink: 0, marginLeft: 6 }}>Xuất video</button>

        </header>



        {pendingExport && (

          <div className="banner">Claude muốn <b>xuất video</b> ({pendingExport.outputs.map((o: any) => o.aspect).join(", ")}). Bạn đồng ý?

            <button className="go sm" onClick={async () => { await api(`/api/projects/${pid}/export`, { body: { outputs: pendingExport.outputs } }); setPendingExport(null); setShowExport(true); }}>Đồng ý xuất</button>

            <button className="ghost sm" onClick={async () => { await api(`/api/projects/${pid}/export-request/dismiss`, { method: "POST" }); setPendingExport(null); }}>Không</button>

          </div>

        )}

      </div>



      <div className={`ebody ${leftCollapsed ? "left-collapsed" : ""}`}>

        <aside className="left">

          <Library ctx={ctx} />

          {!leftCollapsed && (

            <div

              className={`resizer-drag-line resizer-col-left ${draggingSplitter === "lib" ? "dragging" : ""}`}

              onPointerDown={(e) => onStartResize("lib", e)}

              title="Kéo sang trái/phải để chỉnh độ rộng Thư viện"

            />

          )}

        </aside>

        



        

        <section className={`center ${isFullscreen ? "fullscreen-mode" : ""}`}>



          {!isFullscreen && (

            <div className="stagebar">

              {/* 1. Chọn tỉ lệ màn hình (tự co giãn / dồn dòng) */}

              <select className="sm" value={aspect} onChange={(e) => setAspect(e.target.value)} style={{ height: 26, fontSize: 11, padding: "0 6px", minWidth: 90, flexShrink: 0 }}>

                {ASPECTS.filter((a) => a.v !== "custom").map((a) => <option key={a.v} value={a.v}>{a.v === "goc" ? `Gốc ${src.width}×${src.height}` : `${a.t} · ${a.s}`}</option>)}

              </select>

              {aspect !== "goc" && <div className="seg mini">{FILLS.map((f) => <button key={f.v} className={fill === f.v ? "on" : ""} onClick={() => setFill(f.v)} style={{ padding: "1px 5px", fontSize: 10.5 }}>{f.t}</button>)}</div>}



              {/* 2. Mục gom TẤT CẢ chức năng vào một nơi (theo đúng ý người dùng: cho vào mục nữa) */}

              <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>

                <button

                  type="button"

                  className={`sm ${showToolsMenu ? "on" : "ghost"}`}

                  onClick={() => { const next = !showToolsMenu; closeAllPanels(); if (next) setShowToolsMenu(true); }}

                  style={{

                    display: "inline-flex",

                    alignItems: "center",

                    gap: 4,

                    fontWeight: 800,

                    padding: "2px 8px",

                    background: showToolsMenu ? "rgba(255, 196, 0, 0.25)" : "rgba(255, 255, 255, 0.08)",

                    color: showToolsMenu ? "#FFC400" : "#FFF",

                    borderColor: showToolsMenu ? "#FFC400" : "rgba(255,255,255,0.2)",

                    borderRadius: 6,

                    fontSize: 11.5,

                    height: 26,

                    flexShrink: 0

                  }}

                  title="Mở toàn bộ mục chức năng: Màu sắc, Da mặt, Phụ đề, Ảnh, Âm thanh, Thư viện, Phím tắt..."

                >

                  🛠️ Chức năng ▾

                </button>



                {showToolsMenu && (

                  <div className="stage-tools-menu" onPointerDown={(e) => e.stopPropagation()}>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: 6 }}>

                      <b style={{ color: "#FFC400", fontSize: 12 }}>🛠️ CÁC MỤC CHỨC NĂNG VIDEO</b>

                      <button type="button" className="ghost sm" onClick={() => setShowToolsMenu(false)} style={{ padding: "1px 5px", fontSize: 11 }}>✕</button>

                    </div>



                    <div className="stage-tools-item" onClick={() => { closeAllPanels(); setShowColorPanel(true); }}>
                      <span>🎨 Sắc độ màu & Tone LUT</span>
                      <small style={{ color: "#FFC400" }}>{plan.lut && plan.lut !== "none" ? "Đang bật" : "Mặc định"}</small>
                    </div>

                    <div className="stage-tools-item" onClick={() => { closeAllPanels(); setShowBeautyPanel(true); }}>
                      <span>✨ Làm đẹp da mặt người nói</span>
                      <small style={{ color: "#F472B6" }}>{(plan.face_beauty?.smooth ?? 0) > 0 ? `${plan.face_beauty?.smooth}%` : "Tắt"}</small>
                    </div>

                    <div className="stage-tools-item" onClick={() => { closeAllPanels(); setShowSubtitlePanel(true); }}>
                      <span>💬 Cài đặt phụ đề & kiểu chữ</span>
                      <small style={{ color: "#00E5FF" }}>{plan.subtitles?.enabled !== false ? "Đang hiện" : "Tắt"}</small>
                    </div>

                    <div className="stage-tools-item" onClick={() => { closeAllPanels(); setShowImagePanel(true); }}>
                      <span>🖼️ Lớp ảnh minh họa & Video B-roll</span>
                      <small style={{ color: "#34D399" }}>{plan.images?.length || 0} phần tử</small>
                    </div>

                    <div className="stage-tools-item" onClick={() => { closeAllPanels(); setShowAudioPanel(true); }}>
                      <span>🔊 Âm thanh (Video, Nhạc, SFX)</span>
                      <small style={{ color: "#FFF" }}>Chi tiết ➔</small>
                    </div>

                    <div className="stage-tools-item" onClick={() => { closeAllPanels(); setShowShortcuts(true); }}>

                      <span>⌨️ Cài đặt phím tắt tự chọn</span>

                      <small style={{ color: "#FFC400" }}>Xem ➔</small>

                    </div>



                    <div style={{ display: "flex", gap: 6, paddingTop: 6, borderTop: "1px solid rgba(255,255,255,0.08)" }}>

                      <label className="tog" style={{ fontSize: 11, flex: 1, margin: 0 }}>

                        <input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} /> 🛡️ An toàn

                      </label>

                      <label className="tog" style={{ fontSize: 11, flex: 1, margin: 0, color: showFaceZone ? "#00E5FF" : undefined }}>

                        <input type="checkbox" checked={showFaceZone} onChange={(e) => setShowFaceZone(e.target.checked)} /> 👤 Vùng mặt

                      </label>

                    </div>

                  </div>

                )}

              </div>



                            



              {/* 3. Tự dồn xuống hoặc đẩy lên khi kéo ra kéo vào */}

              <div className="grow" />



              <span className={`pvstate ${pvMatch ? "ok" : ""}`} title={preview?.error ? `Lỗi bản xem: ${preview.error}` : "Bản xem liền mạch"} style={{ fontSize: 10.5, flexShrink: 0 }}>

                {pvMatch ? "● Mượt" : preview?.error ? "● Lỗi" : "● Cập nhật…"}

              </span>

              <button

                className={`ghost sm fs-btn ${isFullscreen ? "on" : ""}`}

                onClick={toggleFullscreen}

                title="Phóng to xem video toàn màn hình (Phím F)"

                style={{ padding: "2px 7px", fontSize: 11, height: 26, flexShrink: 0 }}

              >

                ⛶ Toàn màn

              </button>



              {/* Popovers Panels */}

              {showSubtitlePanel && (

                  <div

                    className="toolbar-popover"

                    style={{

                      position: "absolute",

                      top: "calc(100% + 8px)",

                      left: (layoutMode === "standard" && stageAlign === "left") ? 340 : 0,

                      zIndex: 9999,

                      background: "#181818",

                      border: "1.5px solid #00E5FF",

                      borderRadius: 12,

                      padding: "16px 18px",

                      width: 360,

                      maxWidth: "calc(100vw - 32px)",

                      boxSizing: "border-box",

                      boxShadow: "0 16px 44px rgba(0,0,0,0.85)",

                      color: "#FFF",

                      fontSize: 13,

                      textAlign: "left"

                    }}

                  >

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>

                      <b style={{ fontSize: 13.5, color: "#00E5FF", display: "flex", alignItems: "center", gap: 6 }}>

                        💬 Chỉnh phụ đề video

                      </b>

                      <button

                        type="button"

                        className="ghost sm"

                        style={{ padding: "2px 6px", fontSize: 12 }}

                        onClick={() => setShowSubtitlePanel(false)}

                      >

                        ✕

                      </button>

                    </div>



                    {/* Bật/Tắt phụ đề */}

                    <div style={{ marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>

                      <label className="tog" style={{ fontSize: 12.5, fontWeight: 700, margin: 0 }}>

                        <input

                          type="checkbox"

                          checked={plan.subtitles?.enabled !== false}

                          onChange={(e) => {

                            const q: any = structuredClone(plan);

                            q.subtitles = { ...(q.subtitles || {}), enabled: e.target.checked };

                            set(q);

                          }}

                        />

                        Hiển thị phụ đề trên video

                      </label>

                    </div>



                    {/* Phông chữ */}

                    <div style={{ marginBottom: 10 }}>

                      <label style={{ display: "block", fontSize: 11, color: "#AAA", fontWeight: 700, marginBottom: 4 }}>

                        PHÔNG CHỮ PHỤ ĐỀ

                      </label>

                      <select

                        style={{ width: "100%", background: "#222", color: "#FFF", border: "1px solid #444", borderRadius: 6, padding: "5px 8px", fontSize: 12.5, fontWeight: 700 }}

                        value={plan.subtitles?.font || "Phudu"}

                        onChange={(e) => {

                          const q: any = structuredClone(plan);

                          q.subtitles = { ...(q.subtitles || {}), font: e.target.value };

                          set(q);

                        }}

                      >

                        {FONTS_LIST.map((f) => (

                          <option key={f.id} value={f.id} style={{ fontFamily: f.id }}>

                            {f.name}

                          </option>

                        ))}

                      </select>

                    </div>



                    {/* Cỡ chữ */}

                    <div style={{ marginBottom: 10 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#AAA", fontWeight: 700, marginBottom: 4 }}>

                        <span>CỠ CHỮ PHỤ ĐỀ</span>

                        <b style={{ color: "#FFC400" }}>{Math.round((plan.subtitles?.size || 1) * 100)}%</b>

                      </div>

                      <input

                        type="range"

                        min={0.5}

                        max={2.2}

                        step={0.05}

                        value={plan.subtitles?.size || 1}

                        onChange={(e) => {

                          const q: any = structuredClone(plan);

                          q.subtitles = { ...(q.subtitles || {}), size: +e.target.value };

                          set(q, { coalesce: "subtitles_size" });

                        }}

                        style={{ width: "100%" }}

                      />

                      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>

                        {[0.8, 1, 1.2, 1.4, 1.6].map((s) => (

                          <button

                            key={s}

                            type="button"

                            className={`ghost sm ${Math.abs((plan.subtitles?.size || 1) - s) < 0.05 ? "active" : ""}`}

                            style={{

                              flex: 1,

                              padding: "2px 0",

                              fontSize: 10.5,

                              fontWeight: 700,

                              background: Math.abs((plan.subtitles?.size || 1) - s) < 0.05 ? "rgba(0, 229, 255, 0.2)" : "rgba(255, 255, 255, 0.05)",

                              color: Math.abs((plan.subtitles?.size || 1) - s) < 0.05 ? "#00E5FF" : "#888",

                              border: Math.abs((plan.subtitles?.size || 1) - s) < 0.05 ? "1px solid #00E5FF" : "1px solid rgba(255, 255, 255, 0.1)",

                              borderRadius: 4

                            }}

                            onClick={() => {

                              const q: any = structuredClone(plan);

                              q.subtitles = { ...(q.subtitles || {}), size: s };

                              set(q);

                            }}

                          >

                            {Math.round(s * 100)}%

                          </button>

                        ))}

                      </div>

                    </div>



                    {/* Vị trí dọc (Y) */}

                    <div style={{ marginBottom: 10 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#AAA", fontWeight: 700, marginBottom: 4 }}>

                        <span>VỊ TRÍ DỌC (CAO / THẤP)</span>

                        <b style={{ color: "#3EE07F" }}>{Math.round((plan.subtitles?.y ?? 0.72) * 100)}%</b>

                      </div>

                      <input

                        type="range"

                        min={0.1}

                        max={0.92}

                        step={0.01}

                        value={plan.subtitles?.y ?? 0.72}

                        onChange={(e) => {

                          const q: any = structuredClone(plan);

                          q.subtitles = { ...(q.subtitles || {}), y: +e.target.value };

                          set(q, { coalesce: "subtitles_y" });

                        }}

                        style={{ width: "100%" }}

                      />

                    </div>



                    {/* Kiểu hiển thị */}

                    <div style={{ marginBottom: 12 }}>

                      <label style={{ display: "block", fontSize: 11, color: "#AAA", fontWeight: 700, marginBottom: 6 }}>

                        KIỂU HIỂN THỊ

                      </label>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6, boxSizing: "border-box" }}>

                        {[

                          { id: "highlight_word", name: "Đổi màu khi đọc" },

                          { id: "plain", name: "Không đổi màu" },

                          { id: "box", name: "Nền hộp bo góc" },

                          { id: "serif_line", name: "Chữ có chân (Editorial)" },

                          { id: "keyword_big", name: "Từ khóa to 2 tầng (Reels)" },

                        ].map(({ id: k, name: v }) => (

                          <button

                            key={k}

                            type="button"

                            className={plan.subtitles?.style === k ? "on sm" : "ghost sm"}

                            style={{

                              fontSize: 11,

                              lineHeight: 1.25,

                              padding: "6px 8px",

                              textAlign: "center",

                              whiteSpace: "normal",

                              wordBreak: "break-word",

                              boxSizing: "border-box",

                              width: "100%",

                              minHeight: 38,

                              display: "flex",

                              alignItems: "center",

                              justifyContent: "center",

                              fontWeight: plan.subtitles?.style === k ? 800 : 500,

                              borderColor: plan.subtitles?.style === k ? "#00E5FF" : "rgba(255,255,255,0.12)",

                              background: plan.subtitles?.style === k ? "rgba(0, 229, 255, 0.2)" : "rgba(255,255,255,0.04)",

                              color: plan.subtitles?.style === k ? "#00E5FF" : "#E2E8F0",

                              borderRadius: 6,

                            }}

                            onClick={() => {

                              const q: any = structuredClone(plan);

                              q.subtitles = { ...(q.subtitles || {}), style: k };

                              set(q);

                            }}

                          >

                            {v}

                          </button>

                        ))}

                      </div>

                    </div>



                    {/* Màu chữ đang đọc (Accent) */}

                    <div style={{ marginBottom: 12 }}>

                      <label style={{ display: "block", fontSize: 11, color: "#AAA", fontWeight: 700, marginBottom: 5 }}>

                        MÀU CHỮ NỔI KHI ĐỌC

                      </label>

                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>

                        {["#FFD400", "#00E5FF", "#3EE07F", "#FF3366", "#FFFFFF", "#F59E0B"].map((c) => (

                          <button

                            key={c}

                            type="button"

                            style={{

                              width: 20,

                              height: 20,

                              borderRadius: "50%",

                              background: c,

                              border: (plan.subtitles?.accent || "#FFD400") === c ? "2px solid #FFF" : "1px solid rgba(0,0,0,0.5)",

                              boxShadow: (plan.subtitles?.accent || "#FFD400") === c ? `0 0 8px ${c}` : "none",

                              transform: (plan.subtitles?.accent || "#FFD400") === c ? "scale(1.15)" : "scale(1)",

                              cursor: "pointer",

                              padding: 0

                            }}

                            onClick={() => {

                              const q: any = structuredClone(plan);

                              q.subtitles = { ...(q.subtitles || {}), accent: c };

                              set(q);

                            }}

                          />

                        ))}

                        <input

                          type="color"

                          value={plan.subtitles?.accent || "#FFD400"}

                          onChange={(e) => {

                            const q: any = structuredClone(plan);

                            q.subtitles = { ...(q.subtitles || {}), accent: e.target.value };

                            set(q);

                          }}

                          style={{ width: 22, height: 22, padding: 0, border: 0, background: "transparent", cursor: "pointer", borderRadius: "50%" }}

                        />

                      </div>

                    </div>



                    {/* Nút mở chi tiết bên phải */}

                    <button

                      type="button"

                      className="ghost sm full"

                      style={{ color: "#00E5FF", borderColor: "rgba(0, 229, 255, 0.4)", fontWeight: 700, padding: "6px 8px" }}

                      onClick={() => {

                        closeAllPanels();

                        ctx.select({ kind: "subtitles" });

                        if (setRightTab) setRightTab("prop");

                      }}

                    >

                      Mở chỉnh sửa đầy đủ ở bảng bên phải ➔

                    </button>

                  </div>

                )}

              {showColorPanel && (

                  <div

                    className="toolbar-popover"

                    style={{

                      position: "absolute",

                      top: "calc(100% + 8px)",

                      left: (layoutMode === "standard" && stageAlign === "left") ? 340 : 0,

                      zIndex: 9999,

                      background: "#181818",

                      border: "1.5px solid #333",

                      borderRadius: 12,

                      padding: "16px 18px",

                      width: 320,

                      boxShadow: "0 16px 44px rgba(0,0,0,0.85)",

                      color: "#FFF",

                      fontSize: 13,

                      textAlign: "left"

                    }}

                  >

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>

                      <b style={{ fontSize: 13.5, color: "#FFC400", display: "flex", alignItems: "center", gap: 6 }}>

                        🎨 Chỉnh sắc độ & màu video

                      </b>

                      <button

                        type="button"

                        className="ghost sm"

                        style={{ padding: "2px 6px", fontSize: 12 }}

                        onClick={() => setShowColorPanel(false)}

                      >

                        ✕

                      </button>

                    </div>



                    {/* Tone màu LUT */}

                    <div style={{ marginBottom: 12 }}>

                      <label style={{ display: "block", fontSize: 11, color: "#AAA", fontWeight: 700, marginBottom: 5 }}>

                        TONE MÀU PHIM (LUT)

                      </label>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>

                        {Object.entries((catalog.luts as any) || {

                          none: "Không (Gốc)",

                          sang: "Sang trọng ấm",

                          nang_dong: "Rực rỡ sắc nét",

                          toi_gian: "Dịu nhẹ",

                          dien_anh: "Điện ảnh",

                          am_ap: "Ấm áp",

                          lanh: "Trong trẻo lạnh",

                          trang_den: "Trắng đen"

                        }).map(([k, v]: any) => (

                          <button

                            key={k}

                            type="button"

                            className={plan.lut === k ? "on sm" : "ghost sm"}

                            style={{

                              fontSize: 11,

                              padding: "5px 6px",

                              textAlign: "center",

                              fontWeight: plan.lut === k ? 800 : 500,

                              borderColor: plan.lut === k ? "#FFC400" : "rgba(255,255,255,0.12)",

                              background: plan.lut === k ? "rgba(255,196,0,0.25)" : "rgba(255,255,255,0.04)"

                            }}

                            onClick={() => {

                              const q: any = structuredClone(plan);

                              q.lut = k;

                              set(q);

                              setToast(`Đã chọn tone màu: ${v}`);

                            }}

                          >

                            {v}

                          </button>

                        ))}

                      </div>

                    </div>



                    {/* Sắc độ (Saturation) */}

                    <div style={{ marginBottom: 9 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>

                        <span style={{ fontWeight: 700 }}>Sắc độ (Độ tươi màu):</span>

                        <b style={{ color: "#00E5FF" }}>{plan.color_grade?.saturation ?? 100}%</b>

                      </div>

                      <input

                        type="range"

                        min={0}

                        max={200}

                        step={2}

                        value={plan.color_grade?.saturation ?? 100}

                        onChange={(e) => {

                          const v = +e.target.value;

                          const q: any = structuredClone(plan);

                          q.color_grade = { ...(q.color_grade || {}), saturation: v };

                          set(q, { coalesce: "color_grade" });

                        }}

                        style={{ width: "100%", accentColor: "#00E5FF" }}

                      />

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9.5, color: "#888" }}>

                        <span>0% (Đen trắng)</span>

                        <span>100% (Chuẩn)</span>

                        <span>200% (Rực rỡ)</span>

                      </div>

                    </div>



                    {/* Độ sáng (Brightness) */}

                    <div style={{ marginBottom: 9 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>

                        <span style={{ fontWeight: 700 }}>Độ sáng:</span>

                        <b style={{ color: "#FFD400" }}>{plan.color_grade?.brightness ?? 100}%</b>

                      </div>

                      <input

                        type="range"

                        min={70}

                        max={130}

                        step={1}

                        value={plan.color_grade?.brightness ?? 100}

                        onChange={(e) => {

                          const v = +e.target.value;

                          const q: any = structuredClone(plan);

                          q.color_grade = { ...(q.color_grade || {}), brightness: v };

                          set(q, { coalesce: "color_grade" });

                        }}

                        style={{ width: "100%", accentColor: "#FFD400" }}

                      />

                    </div>



                    {/* Độ tương phản (Contrast) */}

                    <div style={{ marginBottom: 9 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>

                        <span style={{ fontWeight: 700 }}>Độ tương phản:</span>

                        <b style={{ color: "#3EE07F" }}>{plan.color_grade?.contrast ?? 100}%</b>

                      </div>

                      <input

                        type="range"

                        min={70}

                        max={140}

                        step={1}

                        value={plan.color_grade?.contrast ?? 100}

                        onChange={(e) => {

                          const v = +e.target.value;

                          const q: any = structuredClone(plan);

                          q.color_grade = { ...(q.color_grade || {}), contrast: v };

                          set(q, { coalesce: "color_grade" });

                        }}

                        style={{ width: "100%", accentColor: "#3EE07F" }}

                      />

                    </div>



                    {/* Tông nhiệt độ màu (Warmth) */}

                    <div style={{ marginBottom: 12 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>

                        <span style={{ fontWeight: 700 }}>Nhiệt độ màu (Ấm/Lạnh):</span>

                        <b style={{ color: (plan.color_grade?.warmth ?? 0) > 0 ? "#FFA726" : (plan.color_grade?.warmth ?? 0) < 0 ? "#29B6F6" : "#FFF" }}>

                          {(plan.color_grade?.warmth ?? 0) > 0 ? `+${plan.color_grade?.warmth} (Ấm)` : (plan.color_grade?.warmth ?? 0) < 0 ? `${plan.color_grade?.warmth} (Lạnh)` : "0 (Chuẩn)"}

                        </b>

                      </div>

                      <input

                        type="range"

                        min={-50}

                        max={50}

                        step={2}

                        value={plan.color_grade?.warmth ?? 0}

                        onChange={(e) => {

                          const v = +e.target.value;

                          const q: any = structuredClone(plan);

                          q.color_grade = { ...(q.color_grade || {}), warmth: v };

                          set(q, { coalesce: "color_grade" });

                        }}

                        style={{ width: "100%", accentColor: "#FFA726" }}

                      />

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9.5, color: "#888" }}>

                        <span>Lạnh (Xanh trong)</span>

                        <span>Chuẩn</span>

                        <span>Ấm (Cam vàng)</span>

                      </div>

                    </div>



                    {/* Nút đặt lại */}

                    <button

                      type="button"

                      className="ghost sm"

                      style={{ width: "100%", padding: "6px", borderRadius: 8, textAlign: "center", fontWeight: 700, borderColor: "rgba(255,255,255,0.2)" }}

                      onClick={() => {

                        const q: any = structuredClone(plan);

                        q.lut = "none";

                        q.color_grade = { saturation: 100, brightness: 100, contrast: 100, warmth: 0 };

                        set(q);

                        setToast("Đã đặt lại màu video về mặc định");

                      }}

                    >

                      ↺ Đặt lại màu gốc

                    </button>

                  </div>

                )}

              {showBeautyPanel && (

                  <div

                    className="toolbar-popover"

                    style={{

                      position: "absolute",

                      top: "calc(100% + 8px)",

                      left: (layoutMode === "standard" && stageAlign === "left") ? 340 : 0,

                      zIndex: 9999,

                      background: "#181818",

                      border: "1.5px solid #F472B6",

                      borderRadius: 12,

                      padding: "16px 18px",

                      width: 320,

                      boxShadow: "0 16px 44px rgba(0,0,0,0.85)",

                      color: "#FFF",

                      fontSize: 13,

                      textAlign: "left"

                    }}

                  >

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>

                      <b style={{ fontSize: 13.5, color: "#F472B6", display: "flex", alignItems: "center", gap: 6 }}>

                        ✨ Chỉnh da mặt & Làm đẹp

                      </b>

                      <button

                        type="button"

                        className="ghost sm"

                        style={{ padding: "2px 6px", fontSize: 12 }}

                        onClick={() => setShowBeautyPanel(false)}

                      >

                        ✕

                      </button>

                    </div>



                    {/* Gợi ý kiểu */}

                    <div style={{ marginBottom: 12 }}>

                      <label style={{ display: "block", fontSize: 11, color: "#AAA", fontWeight: 700, marginBottom: 5 }}>

                        GỢI Ý PHONG CÁCH

                      </label>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>

                        <button

                          type="button"

                          className="ghost sm"

                          style={{ fontSize: 11.5, padding: "4px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}

                          onClick={() => {

                            const q: any = structuredClone(plan);

                            q.face_beauty = { enabled: true, smooth: 35, brighten: 15, rosy: 10, clarity: 70 };

                            set(q);

                            setToast("Đã áp dụng: 🌸 Da tự nhiên");

                          }}

                        >

                          🌸 Tự nhiên

                        </button>

                        <button

                          type="button"

                          className="ghost sm"

                          style={{ fontSize: 11.5, padding: "4px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}

                          onClick={() => {

                            const q: any = structuredClone(plan);

                            q.face_beauty = { enabled: true, smooth: 60, brighten: 25, rosy: 20, clarity: 80 };

                            set(q);

                            setToast("Đã áp dụng: 💖 Trắng hồng");

                          }}

                        >

                          💖 Trắng hồng

                        </button>

                        <button

                          type="button"

                          className="ghost sm"

                          style={{ fontSize: 11.5, padding: "4px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}

                          onClick={() => {

                            const q: any = structuredClone(plan);

                            q.face_beauty = { enabled: true, smooth: 25, brighten: 10, rosy: 5, clarity: 85 };

                            set(q);

                            setToast("Đã áp dụng: 💼 Nam tính");

                          }}

                        >

                          💼 Nam tính

                        </button>

                        <button

                          type="button"

                          className="ghost sm"

                          style={{ fontSize: 11.5, padding: "4px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}

                          onClick={() => {

                            const q: any = structuredClone(plan);

                            q.face_beauty = { enabled: true, smooth: 75, brighten: 35, rosy: 20, clarity: 75 };

                            set(q);

                            setToast("Đã áp dụng: 🌟 Mịn sứ Glow");

                          }}

                        >

                          🌟 Mịn sứ Glow

                        </button>

                      </div>

                    </div>



                    {/* Mịn da */}

                    <div style={{ marginBottom: 10 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>

                        <span style={{ fontSize: 12 }}>🌸 Mịn da (Mờ lỗ chân lông/thâm)</span>

                        <b style={{ color: "#F472B6" }}>{plan.face_beauty?.smooth ?? 0}%</b>

                      </div>

                      <input

                        type="range"

                        min={0}

                        max={100}

                        step={1}

                        value={plan.face_beauty?.smooth ?? 0}

                        onChange={(e) => {

                          const v = +e.target.value;

                          const q: any = structuredClone(plan);

                          q.face_beauty = { ...(q.face_beauty || {}), enabled: true, smooth: v };

                          set(q, { coalesce: "face_beauty" });

                        }}

                        style={{ width: "100%", accentColor: "#F472B6" }}

                      />

                    </div>



                    {/* Sáng da */}

                    <div style={{ marginBottom: 10 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>

                        <span style={{ fontSize: 12 }}>☀️ Sáng da (Nâng tông trong trẻo)</span>

                        <b style={{ color: "#FBBF24" }}>{plan.face_beauty?.brighten ?? 0}%</b>

                      </div>

                      <input

                        type="range"

                        min={0}

                        max={100}

                        step={1}

                        value={plan.face_beauty?.brighten ?? 0}

                        onChange={(e) => {

                          const v = +e.target.value;

                          const q: any = structuredClone(plan);

                          q.face_beauty = { ...(q.face_beauty || {}), enabled: true, brighten: v };

                          set(q, { coalesce: "face_beauty" });

                        }}

                        style={{ width: "100%", accentColor: "#FBBF24" }}

                      />

                    </div>



                    {/* Hồng hào */}

                    <div style={{ marginBottom: 10 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>

                        <span style={{ fontSize: 12 }}>🍑 Hồng hào (Tông da tự nhiên)</span>

                        <b style={{ color: (plan.face_beauty?.rosy ?? 0) > 0 ? "#FB923C" : (plan.face_beauty?.rosy ?? 0) < 0 ? "#38BDF8" : "#FFF" }}>

                          {(plan.face_beauty?.rosy ?? 0) > 0 ? `+${plan.face_beauty?.rosy} (Hồng)` : (plan.face_beauty?.rosy ?? 0) < 0 ? `${plan.face_beauty?.rosy} (Trắng lạnh)` : "0 (Chuẩn)"}

                        </b>

                      </div>

                      <input

                        type="range"

                        min={-50}

                        max={50}

                        step={2}

                        value={plan.face_beauty?.rosy ?? 0}

                        onChange={(e) => {

                          const v = +e.target.value;

                          const q: any = structuredClone(plan);

                          q.face_beauty = { ...(q.face_beauty || {}), enabled: true, rosy: v };

                          set(q, { coalesce: "face_beauty" });

                        }}

                        style={{ width: "100%", accentColor: "#FB923C" }}

                      />

                    </div>



                    {/* Giữ nét chi tiết */}

                    <div style={{ marginBottom: 12 }}>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>

                        <span style={{ fontSize: 12 }}>👁️ Giữ nét chi tiết (Mắt/môi/tóc)</span>

                        <b style={{ color: "#22D3EE" }}>{plan.face_beauty?.clarity ?? 50}%</b>

                      </div>

                      <input

                        type="range"

                        min={0}

                        max={100}

                        step={2}

                        value={plan.face_beauty?.clarity ?? 50}

                        onChange={(e) => {

                          const v = +e.target.value;

                          const q: any = structuredClone(plan);

                          q.face_beauty = { ...(q.face_beauty || {}), enabled: true, clarity: v };

                          set(q, { coalesce: "face_beauty" });

                        }}

                        style={{ width: "100%", accentColor: "#22D3EE" }}

                      />

                    </div>



                    <button

                      type="button"

                      className="ghost sm full"

                      style={{ color: "#EF4444", borderColor: "rgba(239, 68, 68, 0.4)" }}

                      onClick={() => {

                        const q: any = structuredClone(plan);

                        q.face_beauty = { enabled: false, smooth: 0, brighten: 0, rosy: 0, clarity: 50 };

                        set(q);

                        setToast("Đã tắt làm đẹp da mặt (Trở về gốc)");

                      }}

                    >

                      ↺ Tắt làm đẹp (Trở về gốc)

                    </button>

                  </div>

                )}

              {showImagePanel && (

                  <div

                    className="toolbar-popover"

                    style={{

                      position: "absolute",

                      top: "calc(100% + 8px)",

                      right: 0,

                      zIndex: 9999,

                      background: "#181818",

                      border: "1.5px solid #34D399",

                      borderRadius: 12,

                      padding: "16px 18px",

                      width: 340,

                      boxShadow: "0 16px 44px rgba(0,0,0,0.85)",

                      color: "#FFF",

                      fontSize: 13,

                      textAlign: "left"

                    }}

                  >

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>

                      <b style={{ fontSize: 13.5, color: "#34D399", display: "flex", alignItems: "center", gap: 6 }}>

                        🖼️ Chỉnh lớp ảnh & B-roll ({plan.images.length})

                      </b>

                      <button

                        type="button"

                        className="ghost sm"

                        style={{ padding: "2px 6px", fontSize: 12 }}

                        onClick={() => setShowImagePanel(false)}

                      >

                        ✕

                      </button>

                    </div>



                    {/* Phần 1: Ảnh tại thời điểm hiện tại */}

                    {(() => {

                      const curImg = plan.images.find((im: any) => {

                        const m = mapSpan(keeps, im.start, im.end);

                        return m && time >= m[0] && time <= m[1];

                      });

                      if (curImg) {

                        return (

                          <div style={{ padding: "10px 12px", background: "rgba(52, 211, 153, 0.08)", border: "1px solid rgba(52, 211, 153, 0.3)", borderRadius: 8, marginBottom: 12 }}>

                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>

                              <span style={{ fontSize: 11, fontWeight: 800, color: "#34D399" }}>📍 ĐANG HIỆN TẠI ĐẦU ĐỌC</span>

                              <span style={{ fontSize: 10.5, color: "#AAA" }}>{fmt(curImg.start)} - {fmt(curImg.end)}</span>

                            </div>

                            <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 8 }}>

                              {curImg.video ? (

                                <video src={curImg.url || ""} style={{ width: 56, height: 38, objectFit: "cover", borderRadius: 4, background: "#000" }} muted />

                              ) : (

                                <img src={curImg.url || curImg.file || ""} style={{ width: 56, height: 38, objectFit: "cover", borderRadius: 4, background: "#000" }} />

                              )}

                              <div style={{ flex: 1, minWidth: 0 }}>

                                <div style={{ fontWeight: 700, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>

                                  {curImg.file ? curImg.file.split(/[\/\\]/).pop() : (curImg.video ? "Video B-roll" : "Ảnh chèn")}

                                </div>

                                <div style={{ fontSize: 10.5, color: "#AAA", marginTop: 2 }}>

                                  {curImg.layout === "broll_full" ? "B-roll toàn màn" : "Thẻ nổi"}

                                </div>

                              </div>

                            </div>

                            {/* Kích thước */}

                            <div style={{ marginBottom: 6 }}>

                              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: "#AAA" }}>

                                <span>Kích thước</span>

                                <b style={{ color: "#FFF" }}>{Math.round((curImg.w ?? (curImg.video ? 0.72 : 0.6)) * 100)}%</b>

                              </div>

                              <input

                                type="range"

                                min={0.2}

                                max={1}

                                step={0.02}

                                value={curImg.w ?? (curImg.video ? 0.72 : 0.6)}

                                onChange={(e) => {

                                  const q: any = structuredClone(plan);

                                  const target = q.images.find((x: any) => x.id === curImg.id);

                                  if (target) {

                                    target.w = +e.target.value;

                                    set(q, { coalesce: `img_w_${curImg.id}` });

                                  }

                                }}

                                style={{ width: "100%" }}

                              />

                            </div>

                            {/* Thứ tự lớp hiển thị */}

                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, padding: "5px 0", borderTop: "1px solid rgba(255,255,255,0.08)" }}>

                              <span style={{ fontSize: 11, color: "var(--dm)" }}>Thứ tự lớp:</span>

                              <div style={{ display: "inline-flex", gap: 5 }}>

                                <button

                                  type="button"

                                  className={`sm ${computeZ(curImg, "image") >= 50 ? "on" : "ghost"}`}

                                  style={{

                                    fontSize: 10.5,

                                    padding: "2px 8px",

                                    color: computeZ(curImg, "image") >= 50 ? "#FFC400" : "#34D399",

                                    borderColor: computeZ(curImg, "image") >= 50 ? "#FFC400" : "rgba(52, 211, 153, 0.4)",

                                    background: computeZ(curImg, "image") >= 50 ? "rgba(255,196,0,0.2)" : "transparent",

                                    fontWeight: 700

                                  }}

                                  onClick={() => {

                                    const q: any = structuredClone(plan);

                                    const target = q.images.find((x: any) => x.id === curImg.id);

                                    if (target) {

                                      target.z_index = computeZ(target, "image") >= 50 ? 10 : 60;

                                      set(q);

                                      setToast(target.z_index >= 50 ? "▲ Ảnh đã chuyển lên ĐÈ LÊN CHỮ" : "▼ Ảnh đã chuyển xuống DƯỚI CHỮ");

                                    }

                                  }}

                                >

                                  {computeZ(curImg, "image") >= 50 ? "▲ Đang đè lên chữ" : "▼ Nằm dưới chữ"}

                                </button>

                              </div>

                            </div>

                            <button

                              type="button"

                              className="ghost sm full"

                              style={{ color: "#34D399", borderColor: "rgba(52, 211, 153, 0.4)", fontWeight: 700, padding: "5px 8px", fontSize: 11.5 }}

                              onClick={() => {

                                closeAllPanels();

                                ctx.select({ kind: "images", id: curImg.id });

                                if (setRightTab) setRightTab("prop");

                              }}

                            >

                              🔍 Sửa chi tiết ảnh này ở bảng bên phải ➔

                            </button>

                          </div>

                        );

                      }

                      return (

                        <div style={{ padding: "10px 12px", background: "rgba(255,255,255,0.03)", border: "1px dashed rgba(255,255,255,0.15)", borderRadius: 8, marginBottom: 12, textAlign: "center" }}>

                          <div style={{ fontSize: 11.5, color: "#888", marginBottom: 6 }}>

                            Không có ảnh chèn tại giây {fmt(time)}

                          </div>

                          <button

                            type="button"

                            className="ghost sm"

                            style={{ color: "#34D399", borderColor: "rgba(52, 211, 153, 0.4)", fontWeight: 700, fontSize: 11.5 }}

                            onClick={() => {

                              closeAllPanels();

                              setToast("Mở tab Ảnh bên trái để chọn ảnh chèn vào vị trí này");

                            }}

                          >

                            ＋ Chọn ảnh từ Thư viện để chèn

                          </button>

                        </div>

                      );

                    })()}



                    {/* Phần 2: Danh sách tất cả ảnh trong video */}

                    <div style={{ marginBottom: 10 }}>

                      <label style={{ display: "block", fontSize: 11, color: "#AAA", fontWeight: 700, marginBottom: 6 }}>

                        TẤT CẢ ẢNH & B-ROLL TRONG VIDEO ({plan.images.length})

                      </label>

                      <div style={{ maxHeight: 160, overflowY: "auto", display: "flex", flexDirection: "column", gap: 5, paddingRight: 4 }}>

                        {plan.images.length === 0 ? (

                          <div style={{ fontSize: 11.5, color: "#666", textAlign: "center", padding: "12px 0" }}>Chưa có ảnh nào trong video.</div>

                        ) : (

                          plan.images.map((im: any) => {

                            const fileName = im.file ? im.file.split(/[\/\\]/).pop() : (im.video ? "Video B-roll" : "Ảnh chèn");

                            return (

                              <div

                                key={im.id}

                                style={{

                                  display: "flex",

                                  alignItems: "center",

                                  justifyContent: "space-between",

                                  gap: 8,

                                  padding: "5px 8px",

                                  borderRadius: 6,

                                  background: "rgba(255,255,255,0.04)",

                                  border: "1px solid rgba(255,255,255,0.07)",

                                  cursor: "pointer"

                                }}

                                onClick={() => {

                                  closeAllPanels();

                                  seek(im.start);

                                  ctx.select({ kind: "images", id: im.id });

                                  if (setRightTab) setRightTab("prop");

                                }}

                              >

                                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flex: 1 }}>

                                  {im.video ? (

                                    <span style={{ fontSize: 12 }}>🎬</span>

                                  ) : (

                                    <span style={{ fontSize: 12 }}>🖼️</span>

                                  )}

                                  <div style={{ minWidth: 0 }}>

                                    <div style={{ fontSize: 11.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>

                                      {fileName}

                                    </div>

                                    <div style={{ fontSize: 10, color: "#888" }}>

                                      [{fmt(im.start)}] · {im.layout === "broll_full" ? "Toàn màn" : "Thẻ nổi"}

                                    </div>

                                  </div>

                                </div>

                                <span style={{ fontSize: 11, color: "#34D399", fontWeight: 700 }}>Sửa ➔</span>

                              </div>

                            );

                          })

                        )}

                      </div>

                    </div>



                    {/* Nút mở quản lý ở bảng bên phải */}

                    <button

                      type="button"

                      className="ghost sm full"

                      style={{ color: "#34D399", borderColor: "rgba(52, 211, 153, 0.4)", fontWeight: 700, padding: "6px 8px" }}

                      onClick={() => {

                        closeAllPanels();

                        ctx.select({ kind: "images" });

                        if (setRightTab) setRightTab("prop");

                      }}

                    >

                      Mở quản lý toàn bộ Lớp ảnh ở bảng bên phải ➔

                    </button>

                  </div>

                )}

              {showAudioPanel && (() => {

                        const aSet = plan.audio_settings || {};

                        return (

                        <div

                          className="toolbar-popover"

                          style={{

                            position: "absolute",

                            top: "calc(100% + 8px)",

                            right: 0,

                            zIndex: 9999,

                            background: "#181818",

                            border: "1.5px solid #333",

                            borderRadius: 12,

                            padding: "16px 18px",

                            width: 330,

                            boxShadow: "0 16px 44px rgba(0,0,0,0.85)",

                            color: "#FFF",

                            fontSize: 13,

                            textAlign: "left",

                          }}

                        >

                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>

                            <b style={{ fontSize: 13.5, color: "#FFC400", display: "flex", alignItems: "center", gap: 6 }}>

                              🔊 Âm thanh theo loại

                            </b>

                            <button

                              type="button"

                              className="ghost sm"

                              style={{ padding: "2px 6px", fontSize: 12 }}

                              onClick={() => setShowAudioPanel(false)}

                            >

                              ✕

                            </button>

                          </div>



                          {/* 1. Tiếng Video / Giọng nói */}

                          <div style={{ marginBottom: 12, padding: "10px 12px", background: "rgba(255,255,255,0.03)", border: "1px solid #2a2a2a", borderRadius: 8 }}>

                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>

                              <span style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>

                                <span>🎙️</span>

                                <span>Tiếng video & giọng</span>

                              </span>

                              <button

                                type="button"

                                className="ghost sm"

                                style={{

                                  padding: "3px 8px",

                                  fontSize: 11.5,

                                  fontWeight: 700,

                                  color: aSet.video_mute ? "#FF453A" : "#3EE07F",

                                  borderColor: aSet.video_mute ? "#FF453A" : "#3EE07F",

                                  background: aSet.video_mute ? "rgba(255,69,58,0.15)" : "rgba(62,224,127,0.15)",

                                }}

                                onClick={() => {

                                  const q: any = structuredClone(plan);

                                  q.audio_settings = { ...(q.audio_settings || {}), video_mute: !aSet.video_mute };

                                  set(q);

                                  setToast(q.audio_settings.video_mute ? "🔇 Đã tắt tiếng video gốc" : "🔊 Đã bật tiếng video gốc");

                                }}

                              >

                                {aSet.video_mute ? "🔇 ĐÃ TẮT" : "🔊 ĐANG BẬT"}

                              </button>

                            </div>

                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--dm)", marginBottom: 4 }}>

                              <span>Âm lượng tiếng video</span>

                              <b style={{ color: aSet.video_mute ? "var(--muted)" : "#3EE07F" }}>

                                {aSet.video_mute ? "0%" : `${aSet.video_vol ?? 100}%`}

                              </b>

                            </div>

                            <input

                              type="range"

                              min={0}

                              max={100}

                              step={1}

                              disabled={!!aSet.video_mute}

                              value={aSet.video_vol ?? 100}

                              onChange={(e) => {

                                const v = +e.target.value;

                                const q: any = structuredClone(plan);

                                q.audio_settings = { ...(q.audio_settings || {}), video_vol: v };

                                set(q, { coalesce: "audio_settings" });

                              }}

                              style={{ width: "100%", accentColor: "#3EE07F" }}

                            />

                          </div>



                          {/* 2. Nhạc nền (BGM) */}

                          <div style={{ marginBottom: 12, padding: "10px 12px", background: "rgba(255,255,255,0.03)", border: "1px solid #2a2a2a", borderRadius: 8 }}>

                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>

                              <span style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>

                                <span>🎵</span>

                                <span>Nhạc nền (BGM)</span>

                              </span>

                              <button

                                type="button"

                                className="ghost sm"

                                style={{

                                  padding: "3px 8px",

                                  fontSize: 11.5,

                                  fontWeight: 700,

                                  color: (aSet.music_mute || !plan.music?.enabled) ? "#FF453A" : "#00C8FF",

                                  borderColor: (aSet.music_mute || !plan.music?.enabled) ? "#FF453A" : "#00C8FF",

                                  background: (aSet.music_mute || !plan.music?.enabled) ? "rgba(255,69,58,0.15)" : "rgba(0,200,255,0.15)",

                                }}

                                onClick={() => {

                                  const q: any = structuredClone(plan);

                                  const isMuted = !!(aSet.music_mute || !plan.music?.enabled);

                                  q.audio_settings = { ...(q.audio_settings || {}), music_mute: !isMuted };

                                  q.music = { ...(q.music || { volume: 0.4, ducking: true }), enabled: isMuted };

                                  set(q);

                                  setToast(!isMuted ? "🔇 Đã tắt nhạc nền" : "🎵 Đã bật nhạc nền");

                                }}

                              >

                                {(aSet.music_mute || !plan.music?.enabled) ? "🔇 ĐÃ TẮT" : "🔊 ĐANG BẬT"}

                              </button>

                            </div>

                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--dm)", marginBottom: 4 }}>

                              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 200 }}>

                                {plan.music?.track ? `Bài: ${plan.music.track.split("/").pop()}` : "Chưa chọn bài"}

                              </span>

                              <b style={{ color: (aSet.music_mute || !plan.music?.enabled) ? "var(--muted)" : "#00C8FF" }}>

                                {(aSet.music_mute || !plan.music?.enabled) ? "0%" : `${aSet.music_vol ?? Math.round((plan.music?.volume ?? 0.4) * 100)}%`}

                              </b>

                            </div>

                            <input

                              type="range"

                              min={0}

                              max={100}

                              step={1}

                              disabled={!!(aSet.music_mute || !plan.music?.enabled)}

                              value={aSet.music_vol ?? Math.round((plan.music?.volume ?? 0.4) * 100)}

                              onChange={(e) => {

                                const v = +e.target.value;

                                const q: any = structuredClone(plan);

                                q.audio_settings = { ...(q.audio_settings || {}), music_vol: v };

                                q.music = { ...(q.music || { enabled: true, ducking: true }), volume: v / 100 };

                                set(q, { coalesce: "audio_settings" });

                              }}

                              style={{ width: "100%", accentColor: "#00C8FF" }}

                            />

                          </div>



                          {/* 3. Hiệu ứng âm thanh (SFX) */}

                          <div style={{ marginBottom: 14, padding: "10px 12px", background: "rgba(255,255,255,0.03)", border: "1px solid #2a2a2a", borderRadius: 8 }}>

                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>

                              <span style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>

                                <span>🔔</span>

                                <span>Hiệu ứng âm thanh (SFX)</span>

                              </span>

                              <button

                                type="button"

                                className="ghost sm"

                                style={{

                                  padding: "3px 8px",

                                  fontSize: 11.5,

                                  fontWeight: 700,

                                  color: aSet.sfx_mute ? "#FF453A" : "#FFC400",

                                  borderColor: aSet.sfx_mute ? "#FF453A" : "#FFC400",

                                  background: aSet.sfx_mute ? "rgba(255,69,58,0.15)" : "rgba(255,196,0,0.15)",

                                }}

                                onClick={() => {

                                  const q: any = structuredClone(plan);

                                  q.audio_settings = { ...(q.audio_settings || {}), sfx_mute: !aSet.sfx_mute };

                                  set(q);

                                  setToast(q.audio_settings.sfx_mute ? "🔇 Đã tắt âm thanh hiệu ứng (SFX)" : "🔔 Đã bật âm thanh hiệu ứng (SFX)");

                                }}

                              >

                                {aSet.sfx_mute ? "🔇 ĐÃ TẮT" : "🔊 ĐANG BẬT"}

                              </button>

                            </div>

                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--dm)", marginBottom: 4 }}>

                              <span>Whoosh, Pop, Hit, Gõ phím...</span>

                              <b style={{ color: aSet.sfx_mute ? "var(--muted)" : "#FFC400" }}>

                                {aSet.sfx_mute ? "0%" : `${aSet.sfx_vol ?? 100}%`}

                              </b>

                            </div>

                            <input

                              type="range"

                              min={0}

                              max={100}

                              step={1}

                              disabled={!!aSet.sfx_mute}

                              value={aSet.sfx_vol ?? 100}

                              onChange={(e) => {

                                const v = +e.target.value;

                                const q: any = structuredClone(plan);

                                q.audio_settings = { ...(q.audio_settings || {}), sfx_vol: v };

                                set(q, { coalesce: "audio_settings" });

                              }}

                              style={{ width: "100%", accentColor: "#FFC400" }}

                            />

                          </div>



                          {/* Footer actions */}

                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 8, borderTop: "1px solid #282828" }}>

                            <button

                              type="button"

                              className="ghost sm"

                              style={{ fontSize: 12, color: "#3EE07F" }}

                              onClick={() => {

                                const q: any = structuredClone(plan);

                                q.audio_settings = { video_mute: false, video_vol: 100, music_mute: false, music_vol: 50, sfx_mute: false, sfx_vol: 100 };

                                if (q.music) q.music.enabled = true;

                                set(q);

                                setToast("🔊 Đã bật lại tất cả âm thanh");

                              }}

                            >

                              ↺ Bật tất cả

                            </button>

                            <button

                              type="button"

                              className="go sm"

                              style={{ padding: "4px 12px", fontSize: 12 }}

                              onClick={() => setShowAudioPanel(false)}

                            >

                              Xong

                            </button>

                          </div>

                        </div>

                        );

                      })()}

            </div>

          )}

          <Stage ctx={ctx} comp={comp} durF={durF} player={player} W={d.w} H={d.h} safe={safe} aspect={aspect} showFaceZone={showFaceZone} faceBox={faceBox} isFaceColliding={isFaceColliding} isFullscreen={isFullscreen} toggleFullscreen={toggleFullscreen} setRightTab={setRightTab} stageAlign={stageAlign} layoutMode={layoutMode} toggle={toggle} playing={playing} />

          <div className="transport">

            {isFullscreen ? (

              <div className="transport-row fs-centered-bar">

                <button className="play" onClick={toggle} title={playing ? "Dừng video (Space)" : "Phát video (Space)"}>{playing ? "❚❚" : "▶"}</button>

                <TimeDisplay time={time} total={total} />

                <input

                  type="range"

                  className="fs-scrubber"

                  min={0}

                  max={Math.max(0.1, total)}

                  step={0.02}

                  value={Math.min(time, total)}

                  onChange={(e) => seek(+e.target.value)}

                  onKeyDown={(e) => {

                    if (e.key === " " || e.code === "Space") {

                      e.preventDefault();

                      e.stopPropagation();

                      (e.target as HTMLElement)?.blur();

                      toggle();

                    }

                  }}

                  title="Kéo thanh này để tua video"

                />

                <button

                  className="ghost sm fs-btn on"

                  onClick={toggleFullscreen}

                  onKeyDown={(e) => {

                    if (e.key === " " || e.code === "Space") {

                      e.preventDefault();

                      e.stopPropagation();

                      (e.target as HTMLElement)?.blur();

                      toggle();

                    }

                  }}

                  title="Thu nhỏ về giao diện chỉnh sửa (Esc hoặc F)"

                  style={{ marginLeft: 12 }}

                >

                  ✕ Thu nhỏ (Esc)

                </button>

              </div>

            ) : (

              <>

                {/* Hàng 1: Điều khiển phát, thời gian & NÚT XÓA ĐOẠN ĐẶT NGAY ĐÂY KHÔNG BAO GIỜ BỊ MẤT */}

                <div className="transport-row top" style={{ display: "flex", alignItems: "center", gap: 6, width: "100%" }}>

                  <button className="play" onClick={toggle} title={playing ? "Dừng video (Space)" : "Phát video (Space)"} style={{ width: 28, height: 28, fontSize: 12, flexShrink: 0 }}>

                    {playing ? "❚❚" : "▶"}

                  </button>

                  <TimeDisplay time={time} total={total} />

                  <button className="ghost sm" onClick={() => seek(Math.max(0, time - 1))} style={{ padding: "1px 5px", fontSize: 10.5, flexShrink: 0 }}>−1s</button>

                  <button className="ghost sm" onClick={() => seek(Math.min(total, time + 1))} style={{ padding: "1px 5px", fontSize: 10.5, flexShrink: 0 }}>+1s</button>

                  <div className="grow" />

                  {sel?.kind === "keep" ? (

                    <button className="ghost sm" onClick={removeSel} title="Xóa đoạn đang chọn (Delete / D)" style={{ padding: "2px 8px", fontSize: 11, color: "#FF453A", borderColor: "rgba(255, 69, 58, 0.5)", background: "rgba(255, 69, 58, 0.12)", fontWeight: 700, flexShrink: 0 }}>

                      🗑 Xóa đoạn

                    </button>

                  ) : (

                    <button className="ghost sm" onClick={handleDeleteAction} title="Xóa đoạn video tại đầu đọc (Delete / D)" style={{ padding: "2px 8px", fontSize: 11, color: "#FF453A", borderColor: "rgba(255, 69, 58, 0.5)", background: "rgba(255, 69, 58, 0.12)", fontWeight: 700, flexShrink: 0 }}>

                      🗑 Xóa đoạn

                    </button>

                  )}

                </div>



                {/* Hàng 2: Các nút công cụ cắt gọt (Thêm chữ, Cắt, Gọt Q, Gọt W) */}

                <div className="transport-row bottom" style={{ display: "flex", alignItems: "center", gap: 5, width: "100%", flexWrap: "nowrap" }}>

                  <button className="add-quick-text-btn" onClick={addQuickText} title="Thêm chữ nhấn mới ngay tại đầu đọc" style={{ padding: "2px 7px", fontSize: 11, flexShrink: 0 }}>

                    ＋ Thêm chữ

                  </button>

                  <button className="ghost sm cutbtn" onClick={splitHere} title="Cắt ngang video tại đầu đọc (phím S hoặc C)" style={{ padding: "2px 7px", fontSize: 11, flexShrink: 0 }}>

                    ✂ Cắt (C)

                  </button>

                  <button className="ghost sm" onClick={rippleLeft} title="Gọt bỏ phần trước đầu đọc (phím Q)" style={{ padding: "2px 7px", fontSize: 11, flexShrink: 0 }}>

                    ⏪ Gọt trước (Q)

                  </button>

                  <button className="ghost sm" onClick={rippleRight} title="Gọt bỏ phần sau đầu đọc (phím W)" style={{ padding: "2px 7px", fontSize: 11, flexShrink: 0 }}>

                    ⏩ Gọt sau (W)

                  </button>

                  <div className="grow" />

                  <span className="hint" style={{ fontSize: 9.5, color: "var(--dm)", whiteSpace: "nowrap", flexShrink: 0 }}>Space: phát · Q/W: gọt</span>

                </div>

              </>

            )}

          </div>

          </section>



        <aside className="right">

          <div className="tabs">

            <button className={rightTab === "prop" ? "on" : ""} onClick={() => setRightTab("prop")}>Chỉnh sửa</button>

            <button className={rightTab === "ai" ? "on" : ""} onClick={() => setRightTab("ai")}>Nhờ AI sửa{aiBase ? " •" : ""}</button>

            <button className={rightTab === "text" ? "on" : ""} onClick={() => setRightTab("text")}>Lời thoại</button>

          </div>

          <div className="tabbody">

            {rightTab === "prop" && <Inspector ctx={ctx} remove={removeSel} aspect={aspect} isFaceColliding={isFaceColliding} />}

            {rightTab === "ai" && <Chat ctx={ctx} onResult={onAi} pending={aiBase?.changes || []} undo={aiUndo} keep={aiKeep} />}

            {rightTab === "text" && <Transcript ctx={ctx} />}

          </div>

        </aside>

      </div>



      

      <footer className="tl">

        <div

          className={`resizer-drag-line resizer-row-tl ${draggingSplitter === "tl" ? "dragging" : ""}`}

          onPointerDown={(e) => onStartResize("tl", e)}

          title="Kéo lên/xuống để chỉnh độ cao Timeline"

        />

        <Timeline ctx={ctx} />

      </footer>

      {showExport && <ExportDialog pid={pid} plan={plan} defAspect={aspect} defFill={fill} close={() => setShowExport(false)} />}

      {showRebuild && <RebuildDialog pid={pid} plan={plan} catalog={catalog} close={() => setShowRebuild(false)} done={rebuilt} />}

      {showShortcuts && <ShortcutModal close={() => setShowShortcuts(false)} />}

      {toast && <div className="toast">{toast}</div>}

    </div>

  );

};



// ------------------------------------------------------------------ SÂN KHẤU: player + lớp tương tác

type Box = { id: string; kind: string; x: number; y: number; w: number; h: number; z: number; cx?: number; cy?: number; fixed?: boolean; hidden?: boolean; full?: boolean; isVideo?: boolean };



const Stage: React.FC<{ ctx: Ctx; comp: any; durF: number; player: React.RefObject<PlayerRef>; W: number; H: number; safe: boolean; aspect: string;

  showFaceZone: boolean; faceBox: { x1: number; y1: number; x2: number; y2: number }; isFaceColliding: boolean; isFullscreen: boolean; toggleFullscreen: () => void; setRightTab?: (t: "prop" | "ai" | "text") => void; stageAlign?: "left" | "center"; layoutMode?: string; toggle: () => void; playing: boolean }> =

  ({ ctx, comp, durF, player, W, H, safe, aspect, showFaceZone, faceBox, isFaceColliding, isFullscreen, toggleFullscreen, setRightTab, stageAlign, layoutMode, toggle, playing }) => {

    const wrap = useRef<HTMLDivElement>(null);

    const [size, setSize] = useState({ w: 400, h: 600 });

    const [isDragOverStage, setIsDragOverStage] = useState(false);

    const [dropPos, setDropPos] = useState<{ x: number; y: number } | null>(null);
    const [cropModeId, setCropModeId] = useState<string | null>(null);

    useEffect(() => {
      if (!ctx.sel || ctx.sel.kind !== "images") {
        setCropModeId(null);
      }
    }, [ctx.sel]);

    const onCropWheel = (e: React.WheelEvent, bId: string) => {
      e.preventDefault();
      e.stopPropagation();
      const q: any = structuredClone(plan);
      const it = q.images?.find((x: any) => x.id === bId);
      if (!it) return;
      const curZ = it.crop?.zoom ?? 1;
      const delta = e.deltaY < 0 ? 0.05 : -0.05;
      const newZ = Math.round(Math.max(1, Math.min(3, curZ + delta)) * 100) / 100;
      it.crop = {
        ...(it.crop || {}),
        x: it.crop?.x ?? 50,
        y: it.crop?.y ?? 50,
        zoom: newZ,
        fit: it.crop?.fit || "cover",
      };
      ctx.set(q, { lock: bId, coalesce: `crop_zoom_${bId}` });
    };



    const onStageDragOver = (e: React.DragEvent) => {

      e.preventDefault();

      e.dataTransfer.dropEffect = "copy";

      setIsDragOverStage(true);

      const frameEl = wrap.current?.querySelector(".frame") as HTMLElement;

      const rect = frameEl ? frameEl.getBoundingClientRect() : wrap.current?.getBoundingClientRect();

      if (rect && rect.width > 0 && rect.height > 0) {

        const rx = Math.max(0.06, Math.min(0.94, (e.clientX - rect.left) / rect.width));

        const ry = Math.max(0.06, Math.min(0.94, (e.clientY - rect.top) / rect.height));

        setDropPos({ x: rx, y: ry });

      }

    };



    const onStageDragLeave = (e: React.DragEvent) => {

      if (!wrap.current?.contains(e.relatedTarget as Node)) {

        setIsDragOverStage(false);

        setDropPos(null);

      }

    };



    const onStageDrop = (e: React.DragEvent) => {

      e.preventDefault();

      setIsDragOverStage(false);

      setDropPos(null);



      // Kéo thả file trực tiếp từ máy tính vào màn hình video

      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {

        const file = e.dataTransfer.files[0];

        const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|mkv|webm)$/i.test(file.name);

        const isAudio = file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name);

        const isImg = file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);



        if (isVideo) {

          const fd = new FormData(); fd.append("file", file);

          api(`/api/projects/${ctx.pid}/videos`, { form: fd }).then((r) => {

            window.dispatchEvent(new CustomEvent("hinton-add", { detail: { type: "image", video: true, layout: "broll_full", url: r.url, src_url: r.src_url, duration: r.duration, source: "user", at: ctx.srcTime, seekT: ctx.time, lane: "broll" } }));

          }).catch((err) => alert("Lỗi tải video: " + err.message));

          return;

        } else if (isAudio) {

          const fd = new FormData(); fd.append("file", file);

          api("/api/music/upload", { form: fd }).then((r) => {

            window.dispatchEvent(new CustomEvent("hinton-add", { detail: { type: "music", track: r.track, at: ctx.srcTime, seekT: ctx.time } }));

          }).catch((err) => alert("Lỗi tải nhạc: " + err.message));

          return;

        } else if (isImg) {

          const fd = new FormData(); fd.append("file", file);

          api(`/api/projects/${ctx.pid}/images`, { form: fd }).then(() => {

            api(`/api/projects/${ctx.pid}/images`).then((imgs) => {

              const last = imgs[imgs.length - 1];

              if (last) window.dispatchEvent(new CustomEvent("hinton-add", { detail: { type: "image", url: last.url, source: "user", at: ctx.srcTime, seekT: ctx.time, x: dropPos?.x ?? 0.5, y: dropPos?.y ?? 0.3 } }));

            });

          }).catch((err) => alert("Lỗi tải ảnh: " + err.message));

          return;

        }

      }



      const raw = e.dataTransfer.getData("application/x-hinton") || e.dataTransfer.getData("text/plain");

      if (!raw) return;

      try {

        const data = JSON.parse(raw);

        const frameEl = wrap.current?.querySelector(".frame") as HTMLElement;

        const rect = frameEl ? frameEl.getBoundingClientRect() : wrap.current?.getBoundingClientRect();

        let x = 0.5;

        let y = 0.5;

        if (rect && rect.width > 0 && rect.height > 0) {

          x = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));

          y = Math.max(0.08, Math.min(0.92, (e.clientY - rect.top) / rect.height));

        }

        window.dispatchEvent(new CustomEvent("hinton-add", {

          detail: {

            ...data,

            at: ctx.srcTime,

            seekT: ctx.time,

            x: Math.round(x * 1000) / 1000,

            y: Math.round(y * 1000) / 1000,

          }

        }));

      } catch (err) {

        console.error("Stage onDrop parse error:", err);

      }

    };

    useEffect(() => {

      const el = wrap.current; if (!el) return;

      const ro = new ResizeObserver(() => {

        const r = el.getBoundingClientRect();

        const padX = isFullscreen ? 16 : 8;

        const padY = isFullscreen ? 70 : 8;

        const availW = Math.max(50, r.width - padX);

        const availH = Math.max(50, r.height - padY);

        // Khi toàn màn hình: phóng to tối đa 99% để xem sướng mắt

        const scaleFactor = isFullscreen ? 0.99 : 0.96;

        const sc = Math.min((availW * scaleFactor) / W, (availH * scaleFactor) / H);

        setSize({ w: Math.round(W * sc), h: Math.round(H * sc) });

      });

      ro.observe(el); return () => ro.disconnect();

    }, [W, H, isFullscreen]);

    const sc = size.w / W;

    const { plan, time, keeps, sel } = ctx;



    // Nguyên tắc: Cái nào ở trên thì cái đấy ở trên, z-index thống nhất qua computeZ()



    // hộp chọn của các phần tử đang hiện

    const boxes: Box[] = [];

    const vis = (s: number, e: number) => { const m = mapSpan(keeps, s, e); return m && time >= m[0] && time <= m[1]; };

    // hộp chọn phải trùng chữ THẬT: mỗi kiểu vẽ chữ (khung mở đầu nền mờ / Editorial / thường) có cỡ + vị trí mặc định riêng

    const u = Math.min(W, H);

    const ed = themeOf(plan).key === "editorial";

    const textBox = (it: any, kind: string, hook = false) => {

      const isScene = it.effect?.startsWith?.("scene_");

      const z = computeZ(it, hook ? "hook" : (isScene ? "scene" : "text"));

      if (isScene) {
        const scenes = (plan.emphasis_text || []).filter((x: any) => x.effect?.startsWith("scene_") && !x.hidden);
        const scIdx = Math.max(0, scenes.findIndex((x: any) => x.id === it.id));
        const layout = getSceneLayout(it, scIdx);
        const sz = it.size || 1;
        const offX = ((it.x ?? 0.5) - 0.5) * W;
        const offY = ((it.y ?? 0.5) - 0.5) * H;

        let bx: number, by: number, bw: number, bh: number;
        if (layout === "overlay") {
          bw = Math.min(W * 0.94, W * 0.93 * sz);
          bh = Math.min(H * 0.45, u * 0.40 * sz);
          bx = W * 0.035 + offX;
          by = H * 0.018 + offY;
        } else if (layout === "split_half") {
          bw = Math.min(W * 0.96, u * 0.94 * sz);
          bh = Math.min(H * 0.48, u * 0.50 * sz);
          bx = (W - bw) / 2 + offX;
          by = H * 0.47 + offY;
        } else if (layout === "split_side") {
          bw = Math.min(W * 0.52, u * 0.50 * sz);
          bh = Math.min(H * 0.82, u * 0.82 * sz);
          bx = W * 0.46 + offX;
          by = H * 0.08 + offY;
        } else {
          // fullscreen or pip
          bw = Math.min(W * 0.94, u * 0.92 * sz);
          bh = Math.min(H * 0.78, u * 0.75 * sz);
          const effY = (Math.abs((it.y ?? 0.5) - 0.72) < 0.02) ? 0.5 : (it.y ?? 0.5);
          bx = (it.x ?? 0.5) * W - bw / 2;
          by = effY * H - bh / 2;
        }

        boxes.push({ id: it.id, kind, x: bx, y: by, w: bw, h: bh, z, cx: 0.5, cy: 0.5, hidden: !!it.hidden });
        return;
      }

      const chars = Math.max(4, it.text.length);

      let fs: number, w: number, lines: number, lh: number, cy: number;

      if (hook && (plan as any).intro_card) {

        fs = u * 0.105 * (chars > 30 ? 0.85 : 1) * (it.size || 1);

        lines = Math.min(3, Math.ceil(chars / 14)); w = Math.min(W * 0.84, 14 * fs * 0.55) * (it.size || 1); lh = 1.08; cy = 0.5;

      } else if (ed) {

        fs = u * (hook ? 0.1 : 0.075) * (it.size || 1);

        w = Math.min(W * 0.84, chars * fs * 0.52); lines = Math.ceil((chars * fs * 0.52) / (W * 0.84)); lh = 1.18; cy = hook ? 0.3 : 0.36;

      } else {

        fs = u * (hook ? 0.095 : 0.13) * (it.size || 1) * (it.effect === "text_behind_head" ? 1.9 : 1);

        w = Math.min(W * 0.9, chars * fs * 0.55); lines = Math.ceil((chars * fs * 0.55) / (W * 0.9)); lh = 1.15; cy = hook ? 0.16 : 0.72;

      }

      const h = lines * fs * lh;

      let effY = it.y ?? cy;

      if (it.effect !== "text_behind_head" && !hook && effY > 0.22 && effY < 0.68) effY = 0.72;

      boxes.push({ id: it.id, kind, x: (it.x ?? 0.5) * W - w / 2, y: effY * H - h / 2, w, h, z, cx: 0.5, cy, hidden: !!it.hidden });

    };

    if (plan.hook && vis(plan.hook.start, plan.hook.end)) textBox(plan.hook, "hook", true);

    for (const it of plan.emphasis_text) {

      if (vis(it.start, it.end)) {

        if (plan.hook && !plan.hook.hidden && vis(plan.hook.start, plan.hook.end) && Math.max(it.start, plan.hook.start) < Math.min(it.end, plan.hook.end)) {

          continue;

        }

        textBox(it, "emphasis_text");

      }

    }

    for (const it of plan.images) if (vis(it.start, it.end)) {

      const isVideo = !!it.video;

      const isOverlay = it.layout === "video_overlay";

      const full = ["broll_full", "ken_burns", "mask_reveal", "zoom_through"].includes(it.layout);

      if (full && !isOverlay) {

        boxes.push({ id: it.id, kind: "images", x: 0, y: 0, w: W, h: H, z: computeZ(it, "image"), full: true, isVideo });

      } else if (it.layout === "split_top" || it.layout === "behind_head") {

        boxes.push({ id: it.id, kind: "images", x: 0, y: 0, w: W, h: H * 0.5, z: computeZ(it, "image"), isVideo });

      } else if (["before_after", "proof_zoom"].includes(it.layout)) {

        boxes.push({ id: it.id, kind: "images", x: W * 0.05, y: H * 0.12, w: W * 0.9, h: H * 0.5, z: computeZ(it, "image"), isVideo });

      } else {

        const aspectVal = it.aspect === "9:16" ? 9/16 : it.aspect === "1:1" ? 1 : it.aspect === "4:3" ? 4/3 : (isVideo ? 16/9 : 4/3);

        const w = (it.w ?? (isVideo ? 0.72 : 0.6)) * W;

        const h = w / aspectVal;

        boxes.push({ id: it.id, kind: "images", x: (it.x ?? 0.5) * W - w / 2, y: (it.y ?? (isVideo ? 0.35 : 0.3)) * H - h / 2, w, h, z: computeZ(it, "image"), hidden: !!it.hidden, isVideo });

      }

    }

    if (plan.subtitles?.enabled) {

      const fs = Math.min(W, H) * (H / W > 1.3 ? 0.1 : 0.075) * (plan.subtitles.size || 1);

      let subY = plan.subtitles.y ?? 0.76;

      if (subY > 0.22 && subY < 0.68) subY = 0.76;

      boxes.push({ id: "subtitles", kind: "subtitles", x: W * 0.07, y: subY * H - fs * 0.7, w: W * 0.86, h: fs * 1.4, z: computeZ(plan.subtitles, "subtitles") });

    }



    const drag = useRef<{ id: string; kind: string; mode: "move" | "size" | "leader_target" | "crop_pan"; sx: number; sy: number; ox: number; oy: number; ov: number } | null>(null);

    const pendingPointer = useRef<{ clientX: number; clientY: number } | null>(null);
    const dragRaf = useRef<number | null>(null);

    const startDrag = (e: React.PointerEvent, b: Box, mode: "move" | "size" | "crop_pan") => {
      e.stopPropagation();
      ctx.select({ kind: b.kind, id: b.kind === "subtitles" ? undefined : b.id });
      window.dispatchEvent(new Event("hinton-pause"));
      if (b.fixed) return;
      let it: any = b.kind === "hook" ? plan.hook : b.kind === "subtitles" ? plan.subtitles : (plan as any)[b.kind].find((x: any) => x.id === b.id);
      if (b.kind === "images" && it && it.video && it.layout === "broll_full") {
        return;
      }
      if (mode === "crop_pan") {
        const curCropX = it?.crop?.x ?? 50;
        const curCropY = it?.crop?.y ?? 50;
        drag.current = {
          id: b.id,
          kind: b.kind,
          mode: "crop_pan",
          sx: e.clientX,
          sy: e.clientY,
          ox: curCropX,
          oy: curCropY,
          ov: it?.crop?.zoom ?? 1,
        };
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        return;
      }
      drag.current = { id: b.id, kind: b.kind, mode, sx: e.clientX, sy: e.clientY, ox: it?.x ?? b.cx ?? 0.5, oy: it?.y ?? b.cy ?? (b.kind === "hook" ? 0.16 : (it?.video ? 0.35 : 0.34)),
        ov: b.kind === "images" ? it?.w ?? (it?.video ? 0.72 : 0.6) : it?.size ?? 1 };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    };

    const startDragTarget = (e: React.PointerEvent, it: any) => {

      e.stopPropagation();

      ctx.select({ kind: "images", id: it.id });

      window.dispatchEvent(new Event("hinton-pause"));

      const curTx = it.leader_line?.target_x ?? (it.layout === "pointing_showcase" ? 0.64 : 0.45);

      const curTy = it.leader_line?.target_y ?? (it.layout === "pointing_showcase" ? 0.42 : 0.35);

      drag.current = {

        id: it.id,

        kind: "images",

        mode: "leader_target",

        sx: e.clientX,

        sy: e.clientY,

        ox: curTx,

        oy: curTy,

        ov: 1

      };

      (e.target as HTMLElement).setPointerCapture(e.pointerId);

    };

        const processDragMove = (clientX: number, clientY: number) => {
      const dd = drag.current; if (!dd) return;
      const dx = (clientX - dd.sx) / sc / W, dy = (clientY - dd.sy) / sc / H;
      const { next: q, item: it } = clonePlanForDrag(plan, dd.kind, dd.id);
      if (!it) return;

      if (dd.mode === "crop_pan") {
        const boxW = Math.max(40, (it.w ?? (it.video ? 0.72 : 0.6)) * W * sc);
        const boxH = Math.max(40, boxW / (it.aspect === "9:16" ? 9/16 : it.aspect === "1:1" ? 1 : (it.video ? 16/9 : 4/3)));
        const deltaX = ((clientX - dd.sx) / boxW) * 80;
        const deltaY = ((clientY - dd.sy) / boxH) * 80;
        const newX = Math.round(Math.max(0, Math.min(100, dd.ox - deltaX)));
        const newY = Math.round(Math.max(0, Math.min(100, dd.oy - deltaY)));
        it.crop = {
          ...(it.crop || {}),
          x: newX,
          y: newY,
          zoom: dd.ov || 1,
          fit: it.crop?.fit || "cover",
        };
        ctx.set(q, { lock: dd.id, coalesce: `crop-pan-${dd.id}` });
        return;
      }

      if (dd.mode === "leader_target") {
        const newTx = Math.round(Math.max(0.02, Math.min(0.98, dd.ox + dx)) * 1000) / 1000;
        const newTy = Math.round(Math.max(0.02, Math.min(0.98, dd.oy + dy)) * 1000) / 1000;
        it.leader_line = {
          ...(it.leader_line || {}),
          target_x: newTx,
          target_y: newTy,
          enabled: it.leader_line?.enabled !== false
        };
        ctx.set(q, { lock: dd.id, coalesce: `drag-target-${dd.id}` });
        return;
      }

      if (dd.mode === "move") {
        if (dd.kind !== "subtitles") it.x = Math.round(Math.max(0, Math.min(1, dd.ox + dx)) * 1000) / 1000;
        it.y = Math.round(Math.max(0.05, Math.min(0.95, dd.oy + dy)) * 1000) / 1000;
        if (dd.kind === "subtitles") it.y = Math.round(Math.max(0.1, Math.min(0.92, (plan.subtitles.y ?? 0.72) + dy)) * 1000) / 1000;
      } else {
        const f = Math.max(0.3, 1 + dx * 2.2);
        if (dd.kind === "images") it.w = Math.round(Math.max(0.15, Math.min(1, dd.ov * f)) * 100) / 100;
        else if (dd.kind === "subtitles") it.size = Math.round(Math.max(0.5, Math.min(2.5, dd.ov * f)) * 100) / 100;
        else it.size = Math.round(Math.max(0.3, Math.min(3, dd.ov * f)) * 100) / 100;
      }
      ctx.set(q, { lock: dd.kind === "subtitles" ? "subtitles" : dd.id, coalesce: `drag-${dd.id}-${dd.mode}` });
    };

    const onMove = (e: React.PointerEvent) => {
      const dd = drag.current; if (!dd) return;
      pendingPointer.current = { clientX: e.clientX, clientY: e.clientY };
      if (dragRaf.current == null) {
        dragRaf.current = requestAnimationFrame(() => {
          dragRaf.current = null;
          if (pendingPointer.current && drag.current) {
            processDragMove(pendingPointer.current.clientX, pendingPointer.current.clientY);
          }
        });
      }
    };

    const endDrag = (e?: React.PointerEvent) => {
      if (dragRaf.current != null) {
        cancelAnimationFrame(dragRaf.current);
        dragRaf.current = null;
      }
      if (drag.current && e) {
        processDragMove(e.clientX, e.clientY);
      }
      drag.current = null;
      pendingPointer.current = null;
    };



    return (

      <div

        className={`stage ${(stageAlign === "left" && layoutMode === "standard") ? "stage-left" : ""} ${isDragOverStage ? "stage-drag-active" : ""}`}

        ref={wrap}

        onPointerDown={() => {

          if (isFullscreen) {

            toggle();

          } else {

            ctx.select(null);

          }

        }}

        onDoubleClick={() => toggleFullscreen()}

        onDragOver={onStageDragOver}

        onDragLeave={onStageDragLeave}

        onDrop={onStageDrop}

        style={{ cursor: isFullscreen ? "pointer" : "default" }}

      >

        <div

          className={`frame ${!isFullscreen && (sel?.kind === "video" || sel?.kind === "beauty" || sel?.kind === "color") ? "frame-selected-video" : ""}`}

          style={{ width: size.w, height: size.h }}

          onPointerDown={(e) => {

            if (isFullscreen) {

              e.stopPropagation();

              toggle();

              return;

            }

            if (e.target === e.currentTarget) {

              e.stopPropagation();

              ctx.select({ kind: "video" });

              if (setRightTab) setRightTab("prop");

            }

          }}

        >

          <Player ref={player} component={HintonVideo as any} inputProps={comp} durationInFrames={durF} fps={FPS}

            compositionWidth={W} compositionHeight={H} style={{ width: size.w, height: size.h }} acknowledgeRemotionLicense

            clickToPlay={false} doubleClickToFullscreen={false} spaceKeyToPlayOrPause={false} numberOfSharedAudioTags={0} key={`${W}x${H}`} />

          {!isFullscreen && (

            <div

            className="overlay"

            onPointerMove={onMove}

            onPointerUp={endDrag}

            onPointerDown={(e) => {

              if (e.target === e.currentTarget) {

                e.stopPropagation();

                ctx.select({ kind: "video" });

                if (setRightTab) setRightTab("prop");

              }

            }}

          >

            {(sel?.kind === "video" || sel?.kind === "beauty" || sel?.kind === "color") && (

              <div

                className="stage-video-toolbar"

                style={{

                  position: "absolute",

                  top: 10,

                  left: "50%",

                  transform: "translateX(-50%)",

                  zIndex: 35,

                  display: "flex",

                  alignItems: "center",

                  gap: 6,

                  background: "rgba(18, 18, 20, 0.94)",

                  backdropFilter: "blur(12px)",

                  border: "1.5px solid #FFC400",

                  borderRadius: 24,

                  padding: "4px 8px 4px 12px",

                  boxShadow: "0 8px 24px rgba(0,0,0,0.65)",

                  whiteSpace: "nowrap",

                }}

                onPointerDown={(e) => e.stopPropagation()}

              >

                <span style={{ fontSize: 12, fontWeight: 800, color: "#FFC400", display: "flex", alignItems: "center", gap: 5 }}>

                  🎬 Video chính

                </span>

                <div style={{ width: 1, height: 14, background: "rgba(255,255,255,0.2)" }} />

                <button

                  type="button"

                  className={`sm ${sel?.kind === "beauty" ? "on" : "ghost"}`}

                  style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 12, color: "#F472B6", border: "1px solid rgba(244, 114, 182, 0.4)" }}

                  onClick={() => { ctx.select({ kind: "beauty" }); if (setRightTab) setRightTab("prop"); }}

                  title="Chỉnh làm đẹp da mặt người nói"

                >

                  ✨ Da mặt {(plan.face_beauty?.smooth ?? 0) > 0 ? `(${plan.face_beauty?.smooth}%)` : ""}

                </button>

                <button

                  type="button"

                  className={`sm ${sel?.kind === "color" ? "on" : "ghost"}`}

                  style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 12, color: "#00E5FF", border: "1px solid rgba(0, 229, 255, 0.4)" }}

                  onClick={() => { ctx.select({ kind: "color" }); if (setRightTab) setRightTab("prop"); }}

                  title="Chỉnh sắc độ màu & LUT phim"

                >

                  🎨 Sắc độ màu {plan.lut && plan.lut !== "none" ? `(${(ctx.catalog?.luts as any)?.[plan.lut] || plan.lut})` : ""}

                </button>

                <button

                  type="button"

                  className={`sm ${sel?.kind === "video" ? "on" : "ghost"}`}

                  style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 12, color: "#FFD400", border: "1px solid rgba(255, 212, 0, 0.4)" }}

                  onClick={() => { ctx.select({ kind: "video" }); if (setRightTab) setRightTab("prop"); }}

                  title="Xem & thêm hiệu ứng hình ảnh"

                >

                  ⚡ Hiệu ứng

                </button>

                <button

                  type="button"

                  className={`sm ${(sel?.kind as string) === "subtitles" ? "on" : "ghost"}`}

                  style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 12, color: "#38BDF8", border: "1px solid rgba(56, 189, 248, 0.4)" }}

                  onClick={() => { ctx.select({ kind: "subtitles" }); if (setRightTab) setRightTab("prop"); }}

                  title="Chỉnh phông chữ, cỡ chữ & vị trí phụ đề"

                >

                  💬 Phụ đề

                </button>

                <button

                  type="button"

                  className={`sm ${(sel?.kind as string) === "images" ? "on" : "ghost"}`}

                  style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 12, color: "#34D399", border: "1px solid rgba(52, 211, 153, 0.4)" }}

                  onClick={() => { ctx.select({ kind: "images" }); if (setRightTab) setRightTab("prop"); }}

                  title="Quản lý lớp ảnh & B-roll"

                >

                  🖼️ Ảnh ({plan.images.length})

                </button>

                <button

                  type="button"

                  className="ghost sm"

                  style={{ fontSize: 11, padding: "2px 6px", borderRadius: "50%", color: "var(--muted)", marginLeft: 2 }}

                  onClick={() => ctx.select(null)}

                  title="Đóng / Bỏ chọn video"

                >

                  ✕

                </button>

              </div>

            )}

            {isDragOverStage && (

              <div

                style={{

                  position: "absolute",

                  inset: 0,

                  border: "3px dashed #00E5FF",

                  borderRadius: 6,

                  background: "rgba(0, 229, 255, 0.14)",

                  display: "flex",

                  flexDirection: "column",

                  alignItems: "center",

                  justifyContent: "center",

                  pointerEvents: "none",

                  zIndex: 100,

                  boxShadow: "inset 0 0 40px rgba(0, 229, 255, 0.35)",

                }}

              >

                <div

                  style={{

                    background: "rgba(10, 14, 26, 0.94)",

                    border: "1.5px solid #00E5FF",

                    padding: "10px 18px",

                    borderRadius: 24,

                    color: "#fff",

                    fontSize: 13,

                    fontWeight: 700,

                    display: "flex",

                    alignItems: "center",

                    gap: 8,

                    boxShadow: "0 8px 24px rgba(0,0,0,0.6)",

                  }}

                >

                  <span style={{ fontSize: 18 }}>🎯</span>

                  <span>Thả vào đây để chèn vào video tại <b>{fmt(time)}</b></span>

                </div>

                {dropPos && (

                  <div

                    style={{

                      position: "absolute",

                      left: `${dropPos.x * 100}%`,

                      top: `${dropPos.y * 100}%`,

                      transform: "translate(-50%, -50%)",

                      width: 38,

                      height: 38,

                      border: "2px solid #FFC400",

                      borderRadius: "50%",

                      boxShadow: "0 0 16px #FFC400",

                      pointerEvents: "none",

                    }}

                  >

                    <div style={{ position: "absolute", inset: "50% auto auto 50%", width: 6, height: 6, background: "#FFC400", borderRadius: "50%", transform: "translate(-50%, -50%)" }} />

                  </div>

                )}

              </div>

            )}

            {safe && aspect === "9:16" && <>

              <div className="safe" style={{ left: 0, right: 0, bottom: 0, height: size.h * 0.2 }}>Giao diện TikTok</div>

              <div className="safe" style={{ right: 0, top: size.h * 0.35, width: size.w * 0.14, bottom: size.h * 0.2 }} />

              <div className="safe" style={{ left: 0, right: 0, top: 0, height: size.h * 0.08 }} />

            </>}

            {showFaceZone && (

              <div

                className={`face-safe-box ${isFaceColliding ? "colliding" : ""}`}

                style={{

                  left: faceBox.x1 * size.w,

                  top: faceBox.y1 * size.h,

                  width: (faceBox.x2 - faceBox.x1) * size.w,

                  height: (faceBox.y2 - faceBox.y1) * size.h,

                }}

              >

                <span className="face-safe-tag">

                  👤 Vùng mặt & cổ {isFaceColliding ? "⚠️ Đang chạm!" : ""}

                </span>

              </div>

            )}

            {boxes.sort((a, b) => a.z - b.z).map((b) => {

              const on = sel && (sel.id === b.id || (b.kind === "subtitles" && sel.kind === "subtitles"));

              const layerLabel = b.z >= 50 ? " · Lớp trên cùng" : b.z <= 15 ? " · Lớp dưới" : " · Lớp giữa";

              const isCropping = cropModeId === b.id;

              return (

                <div key={b.id} className={`hit ${on ? "on" : ""} ${isCropping ? "crop-active" : ""} ${ctx.highlight.has(b.id) ? "ai" : ""} ${b.hidden ? "hidden-hit" : ""} ${on && isFaceColliding ? "colliding-hit" : ""} k-${b.kind}`}

                  style={{ left: b.x * sc, top: b.y * sc, width: b.w * sc, height: b.h * sc, zIndex: b.z }}

                  onPointerDown={(e) => startDrag(e, b, isCropping ? "crop_pan" : "move")}

                  onWheel={(e) => {

                    if (isCropping) onCropWheel(e, b.id);

                  }}

                  title={isCropping ? "Đang chỉnh ảnh trong khung: Kéo rê chuột để dời ảnh · Cuộn chuột để zoom" : "Kéo để di chuyển · bấm để sửa"}>

                  {on && !isCropping && (b.w < W || b.isVideo || b.kind === "subtitles" || b.kind === "emphasis_text" || b.kind === "hook") && <span className="handle" onPointerDown={(e) => startDrag(e, b, "size")} title="Kéo để phóng to/thu nhỏ cỡ chữ" />}

                  {on && (

                    <span className={`tag ${isFaceColliding ? "tag-collision" : ""}`} style={{ zIndex: b.z + 2 }}>

                      {b.isVideo ? "Video" : ({ hook: "Hook", emphasis_text: "Chữ nhấn", images: "Ảnh", subtitles: "Phụ đề" } as any)[b.kind]}

                      {layerLabel}

                      {b.hidden ? " (Ẩn)" : ""}

                      {isFaceColliding ? " ⚠️ Chạm mặt" : ""}

                    </span>

                  )}

                  {on && b.kind !== "subtitles" && (

                    <div

                      className="stage-item-quick-bar"

                      style={{

                        position: "absolute",

                        bottom: b.y * sc < 55 ? "auto" : "calc(100% + 6px)",

                        top: b.y * sc < 55 ? "calc(100% + 6px)" : "auto",

                        left: "50%",

                        transform: "translateX(-50%)",

                        display: "flex",

                        flexDirection: "column",

                        alignItems: "center",

                        gap: 5,

                        background: "rgba(18, 18, 22, 0.96)",

                        border: isCropping ? "1px solid rgba(255, 196, 0, 0.6)" : "1px solid rgba(255, 255, 255, 0.2)",

                        borderRadius: 16,

                        padding: isCropping ? "5px 10px" : "3px 8px",

                        boxShadow: "0 6px 18px rgba(0,0,0,0.75)",

                        pointerEvents: "auto",

                        whiteSpace: "nowrap",

                        zIndex: 110

                      }}

                      onPointerDown={(e) => e.stopPropagation()}

                    >

                      {isCropping && (

                        <div style={{

                          fontSize: 11,

                          fontWeight: 700,

                          color: "#FFC400",

                          padding: "2px 8px",

                          borderRadius: 99,

                          background: "rgba(255, 196, 0, 0.12)",

                          border: "1px solid rgba(255, 196, 0, 0.3)",

                          display: "flex",

                          alignItems: "center",

                          gap: 6,

                          userSelect: "none"

                        }}>

                          <span>🖐️ Kéo để dời ảnh</span>

                          <span style={{ color: "rgba(255,255,255,0.3)" }}>·</span>

                          <span>Cuộn chuột để zoom</span>

                        </div>

                      )}

                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>

                      <button

                        type="button"

                        className="ghost sm"

                        style={{ fontSize: 10.5, padding: "1px 6px", color: b.z >= 50 ? "#FFC400" : "#34D399", fontWeight: 700 }}

                        onClick={(e) => {

                          e.stopPropagation();

                          const q: any = structuredClone(plan);

                          const it = b.kind === "hook" ? q.hook : q[b.kind]?.find((x: any) => x.id === b.id);

                          if (it) {

                            it.z_index = b.z >= 50 ? 10 : 60;

                            ctx.set(q);

                          }

                        }}

                        title="Bấm để chuyển nhanh: Lên trên cùng hoặc Xuống dưới chữ"

                      >

                        {b.z >= 50 ? "▼ Cho xuống dưới chữ" : "▲ Đè lên trên chữ"}

                      </button>

                      {b.kind === "images" && (

                        <>

                          <button

                            type="button"

                            className={`sm ${isCropping ? "on" : "ghost"}`}

                            style={{

                              fontSize: 10.5,

                              padding: "1px 7px",

                              color: isCropping ? "#111" : "#FFC400",

                              background: isCropping ? "#FFC400" : "rgba(255,196,0,0.15)",

                              border: "1px solid #FFC400",

                              fontWeight: 800,

                              borderRadius: 12,

                            }}

                            onClick={(e) => {

                              e.stopPropagation();

                              setCropModeId(isCropping ? null : b.id);

                            }}

                            title={isCropping ? "Hoàn tất căn chỉnh ảnh trong khung" : "Chỉnh vị trí hoặc thu phóng ảnh bên trong khung"}

                          >

                            {isCropping ? "✓ Xong" : "🖼️ Chỉnh trong khung"}

                          </button>

                          {isCropping && (

                            <>

                              <button

                                type="button"

                                className="ghost sm"

                                style={{ fontSize: 10, padding: "1px 6px", color: "#FFF", background: "rgba(255,255,255,0.1)", borderRadius: 10 }}

                                onClick={(e) => {

                                  e.stopPropagation();

                                  const q: any = structuredClone(plan);

                                  const it = q.images?.find((x: any) => x.id === b.id);

                                  if (it) {

                                    it.crop = { ...(it.crop || {}), y: 15, x: 50 };

                                    ctx.set(q, { lock: b.id });

                                  }

                                }}

                                title="Kéo ảnh xuống để thấy trọn vẹn đầu & gương mặt"

                              >

                                ⬆ Lấy mặt

                              </button>

                              <button

                                type="button"

                                className="ghost sm"

                                style={{ fontSize: 10, padding: "1px 6px", color: "#FFF", background: "rgba(255,255,255,0.1)", borderRadius: 10 }}

                                onClick={(e) => {

                                  e.stopPropagation();

                                  const q: any = structuredClone(plan);

                                  const it = q.images?.find((x: any) => x.id === b.id);

                                  if (it) {

                                    it.crop = { ...(it.crop || {}), y: 50, x: 50 };

                                    ctx.set(q, { lock: b.id });

                                  }

                                }}

                                title="Căn ảnh về chính giữa khung"

                              >

                                🎯 Giữa

                              </button>

                              <button

                                type="button"

                                className="ghost sm"

                                style={{ fontSize: 10, padding: "1px 6px", color: "#38BDF8", background: "rgba(56,189,248,0.15)", borderRadius: 10 }}

                                onClick={(e) => {

                                  e.stopPropagation();

                                  const q: any = structuredClone(plan);

                                  const it = q.images?.find((x: any) => x.id === b.id);

                                  if (it) {

                                    const fit = it.crop?.fit === "contain" ? "cover" : "contain";

                                    it.crop = { ...(it.crop || {}), fit };

                                    ctx.set(q, { lock: b.id });

                                  }

                                }}

                                title="Chuyển chế độ lấp đầy khung hoặc vừa vặn trọn ảnh"

                              >

                                {(() => {

                                  const it = plan.images?.find((x: any) => x.id === b.id);

                                  return it?.crop?.fit === "contain" ? "Fit: Trọn ảnh" : "Fit: Đầy";

                                })()}

                              </button>

                            </>

                          )}

                        </>

                      )}

                      </div>

                    </div>

                  )}

                </div>

              );

            })}

            {/* Chấm chỉ dẫn tương tác trực tiếp (Leader Line Target Handle) */}
            {(() => {
              const curImg = (sel?.kind === "images") ? plan.images.find((x: any) => x.id === sel.id) : null;
              const isLeaderActive = curImg && (curImg.layout === "leader_card" || curImg.layout === "pointing_showcase" || (curImg.leader_line && curImg.leader_line.enabled !== false));
              if (!isLeaderActive || !curImg) return null;
              const tx = (curImg.leader_line?.target_x ?? (curImg.layout === "pointing_showcase" ? 0.64 : 0.45)) * size.w;
              const ty = (curImg.leader_line?.target_y ?? (curImg.layout === "pointing_showcase" ? 0.42 : 0.35)) * size.h;
              const ac = curImg.leader_line?.color || curImg.card?.color || "#FFD400";
              return (
                <div
                  key={`target_${curImg.id}`}
                  style={{
                    position: "absolute",
                    left: tx,
                    top: ty,
                    width: 32,
                    height: 32,
                    transform: "translate(-50%, -50%)",
                    zIndex: 9999,
                    cursor: "grab",
                    pointerEvents: "auto",
                    userSelect: "none"
                  }}
                  onPointerDown={(e) => startDragTarget(e, curImg)}
                  title="🎯 Chấm chỉ: Bấm và kéo để chỉnh vị trí điểm chỉ vào chủ thể mong muốn"
                >
                  {/* Vòng tròn tâm kéo: tâm nằm chính xác 100% tại (tx, ty) trùng khớp với tia chỉ Remotion */}
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      border: `2.5px solid ${ac}`,
                      background: "rgba(0, 0, 0, 0.45)",
                      boxShadow: `0 0 16px ${ac}, inset 0 0 8px ${ac}66`,
                      display: "grid",
                      placeItems: "center",
                      boxSizing: "border-box",
                    }}
                  >
                    <div
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: "50%",
                        background: "#FFFFFF",
                        boxShadow: "0 0 6px #FFFFFF",
                      }}
                    />
                  </div>
                  {/* Nhãn chữ nằm bên dưới vòng tròn, không làm lệch tâm kéo */}
                  <div
                    style={{
                      position: "absolute",
                      top: 36,
                      left: "50%",
                      transform: "translateX(-50%)",
                      background: "rgba(10, 14, 26, 0.94)",
                      color: ac,
                      border: `1px solid ${ac}88`,
                      fontSize: 10,
                      fontWeight: 800,
                      padding: "2px 7px",
                      borderRadius: 10,
                      whiteSpace: "nowrap",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.6)",
                      letterSpacing: 0.3,
                      pointerEvents: "none",
                    }}
                  >
                    🎯 Kéo chấm chỉ
                  </div>
                </div>
              );
            })()}

          </div>

          )}

        </div>

      </div>

    );

  };



export { mapTNext };
