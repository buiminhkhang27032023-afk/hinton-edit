import React, { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { HtmlPreviewPlayer } from "./PreviewPlayer";

interface Test3Scene {
  id: string;
  style: string;
  badge: string;
  title: string;
  subtitle: string;
  items: string[];
  narration: string;
  duration: number;
  word_times?: number[][];
}

interface Test3Template {
  id: string;
  name: string;
  skills: string;
  desc: string;
  badge: string;
  default_title: string;
  default_sub: string;
  default_items: string[];
  default_accent: string;
  default_bg: string;
  default_text: string;
}

interface HookScoreResult {
  score: number;
  grade: string;
  word_count: number;
  matched_keywords: string[];
  feedback: string;
}

interface RenderItem {
  name: string;
  title?: string;
  url: string;
  clip_name?: string;
  size_mb: number;
  mtime: number;
  is_draft?: boolean;
  project?: any;
}

const fmtClock = (ms: number) => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export const Test3View: React.FC<{
  back?: () => void;
  embedded?: boolean;
  openFull?: () => void;
}> = ({ back, embedded = false, openFull }) => {
  const [subMode, setSubMode] = useState<"clip" | "single">("clip");
  const [templates, setTemplates] = useState<Record<string, Test3Template>>({});
  const [voicesList, setVoicesList] = useState<Array<{ id: string; name: string }>>([
    { id: "vi_female", name: "Hoài My (Nữ Việt Nam)" },
    { id: "vi_male", name: "Nam Minh (Nam Việt Nam)" },
    { id: "none", name: "🔇 Không giọng đọc" },
  ]);
  const [musicList, setMusicList] = useState<Array<{ id: string; name: string }>>([
    { id: "toi_gian", name: "🍃 Tối giản & Editorial" },
    { id: "truyen_cam_hung", name: "✨ Truyền cảm hứng" },
    { id: "nang_dong", name: "🔥 Năng động" },
    { id: "none", name: "🔇 Không nhạc nền" },
  ]);

  // --- Shared Style / Output Settings ---
  const [accent, setAccent] = useState("#3EA7DA");
  const [bg, setBg] = useState("#F6F4EE");
  const [textColor, setTextColor] = useState("#1A1A1A");
  const [aspect, setAspect] = useState("9:16");
  const [fps, setFps] = useState(24);
  const [voice, setVoice] = useState("vi_female");
  const [musicMood, setMusicMood] = useState("toi_gian");

  // --- Multi-Scene Clip Mode ---
  const [idea, setIdea] = useState("");
  const [numScenes, setNumScenes] = useState(4);
  const [genLoading, setGenLoading] = useState(false);
  const [hookScore, setHookScore] = useState<HookScoreResult | null>(null);
  const [scenes, setScenes] = useState<Test3Scene[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [clipHtml, setClipHtml] = useState("");
  const [previewKey, setPreviewKey] = useState(0);

  // Audio + Preview Sync for Multi-Scene Clip
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerWrapRef = useRef<HTMLDivElement>(null);
  const voiceRef = useRef<HTMLAudioElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(true);
  const [curMs, setCurMs] = useState(0);
  const [totMs, setTotMs] = useState(26000);
  const [fullscreen, setFullscreen] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [voiceUrl, setVoiceUrl] = useState("");
  const [voiceSig, setVoiceSig] = useState("");
  const [voiceLoading, setVoiceLoading] = useState(false);
  const prevMsRef = useRef(0);

  // --- Quick Single-Scene Mode ---
  const [selectedTpl, setSelectedTpl] = useState("editorial_clean_tech");
  const [title, setTitle] = useState("TƯƠNG LAI CỦA SÁNG TẠO NỘI DUNG");
  const [subtitle, setSubtitle] = useState("Đồ họa tối giản cao cấp, kết hợp nhịp điệu biên tập chuẩn mực và màu sắc ấm áp");
  const [badge, setBadge] = useState("EDITORIAL MOTION AESTHETIC");
  const [items, setItems] = useState<string[]>([
    "Bảng màu kem ấm #F6F4EE tạo cảm giác tin cậy",
    "Chữ Serif nghiêng nhấn mạnh các từ khóa chính",
    "Dải highlight dạ quang Pastel Blue mềm mại",
    "Card nổi đổ bóng mịn tạo chiều sâu tinh tế",
  ]);
  const [duration, setDuration] = useState(6.0);
  const [singleHtml, setSingleHtml] = useState("");

  // --- Render & Library ---
  const [rendering, setRendering] = useState(false);
  const [jobInfo, setJobInfo] = useState<{ progress: number; message: string } | null>(null);
  const [renders, setRenders] = useState<RenderItem[]>([]);
  const [clipsList, setClipsList] = useState<RenderItem[]>([]);
  const [projectsList, setProjectsList] = useState<RenderItem[]>([]);
  const [outDir, setOutDir] = useState("E:\\HintonEdit\\test3_renders\\clips");
  const [projectsDir, setProjectsDir] = useState("E:\\HintonEdit\\test3_renders\\projects");
  const [activeProjName, setActiveProjName] = useState("");
  const [watchModal, setWatchModal] = useState<{ title: string; url: string } | null>(null);
  const watchVideoRef = useRef<HTMLVideoElement>(null);
  const defaultScenesRef = useRef<Test3Scene[]>([]);
  const togglePlayRef = useRef<() => void>(() => {});
  const subModeRef = useRef(subMode);
  subModeRef.current = subMode;
  const watchModalRef = useRef(watchModal);
  watchModalRef.current = watchModal;

  const loadRenders = async () => {
    try {
      const res = await api<any>("/api/test3/renders");
      if (res?.renders) setRenders(res.renders);
      if (Array.isArray(res?.clips)) setClipsList(res.clips);
      if (Array.isArray(res?.projects)) setProjectsList(res.projects);
      if (res?.clips_dir || res?.dir) setOutDir(res.clips_dir || res.dir);
      if (res?.projects_dir) setProjectsDir(res.projects_dir);
    } catch { /* */ }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setWatchModal(null);
        return;
      }
      if (e.code === "Space" || e.key === " ") {
        const ae = document.activeElement as HTMLElement | null;
        const tag = (ae?.tagName || "").toUpperCase();
        const inputType = (ae as HTMLInputElement | null)?.type?.toLowerCase();
        if (tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && inputType !== "range" && inputType !== "button")) {
          return;
        }
        if (watchModalRef.current && watchVideoRef.current) {
          e.preventDefault();
          e.stopPropagation();
          if (ae && typeof ae.blur === "function") ae.blur();
          if (e.repeat) return;
          const v = watchVideoRef.current;
          if (v.paused) v.play().catch(() => {});
          else v.pause();
          return;
        }
        if (subModeRef.current === "clip" && iframeRef.current?.contentWindow) {
          e.preventDefault();
          e.stopPropagation();
          if (ae && typeof ae.blur === "function") ae.blur();
          if (!e.repeat) togglePlayRef.current();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      const ae = document.activeElement as HTMLElement | null;
      const tag = (ae?.tagName || "").toUpperCase();
      const inputType = (ae as HTMLInputElement | null)?.type?.toLowerCase();
      if (tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && inputType !== "range" && inputType !== "button")) {
        return;
      }
      if (watchModalRef.current || (subModeRef.current === "clip" && iframeRef.current?.contentWindow)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, []);

  const TEST3_AUTOSAVE_KEY = "hinton_test3_autosave_v1";

  useEffect(() => {
    api<any>("/api/test3/meta")
      .then((res) => {
        if (res?.templates) setTemplates(res.templates);
        if (res?.voices) setVoicesList([...res.voices, { id: "none", name: "🔇 Không giọng đọc" }]);
        if (res?.music_moods) setMusicList(res.music_moods);
        if (Array.isArray(res?.default_scenes) && res.default_scenes.length) {
          defaultScenesRef.current = res.default_scenes;
        }
        let restored = false;
        try {
          const rawSaved = localStorage.getItem(TEST3_AUTOSAVE_KEY);
          if (rawSaved) {
            const sv = JSON.parse(rawSaved);
            if (Array.isArray(sv?.scenes) && sv.scenes.length > 0) {
              setScenes(sv.scenes);
              if (typeof sv.idea === "string") setIdea(sv.idea);
              if (sv.num_scenes) setNumScenes(Number(sv.num_scenes) || sv.scenes.length);
              if (sv.accent) setAccent(sv.accent);
              if (sv.bg) setBg(sv.bg);
              if (sv.text_color) setTextColor(sv.text_color);
              if (sv.aspect) setAspect(sv.aspect);
              if (sv.voice) setVoice(sv.voice);
              if (sv.music_mood) setMusicMood(sv.music_mood);
              if (sv.fps) setFps(Number(sv.fps) || 24);
              if (typeof sv.active_proj === "string") setActiveProjName(sv.active_proj);
              restored = true;
            }
          }
        } catch { /* */ }
        if (!restored && Array.isArray(res?.default_scenes) && res.default_scenes.length) {
          setScenes(res.default_scenes);
        }
        if (res?.clips_dir || res?.dir) setOutDir(res.clips_dir || res.dir);
        if (res?.projects_dir) setProjectsDir(res.projects_dir);
      })
      .catch(() => {});
    loadRenders();
  }, []);

  // Compose Multi-Scene Clip HTML
  const composeClip = async (scArg?: Test3Scene[]): Promise<string> => {
    const list = scArg ?? scenes;
    if (!list.length) return "";
    const res = await api<{ html: string }>("/api/test3/compose-clip", {
      method: "POST",
      body: { scenes: list, accent_color: accent, bg_color: bg, text_color: textColor, aspect, auto_play: true },
    });
    if (res?.html) setClipHtml(res.html);
    return res?.html || "";
  };

  useEffect(() => {
    if (subMode !== "clip" || !scenes.length) return;
    try {
      localStorage.setItem(TEST3_AUTOSAVE_KEY, JSON.stringify({
        idea, num_scenes: numScenes, scenes, accent, bg, text_color: textColor,
        aspect, voice, music_mood: musicMood, fps, active_proj: activeProjName,
      }));
    } catch { /* */ }
    const t = setTimeout(() => {
      composeClip().catch((e) => console.error("Test 3 clip compose error:", e));
    }, 240);
    return () => clearTimeout(t);
  }, [subMode, scenes, accent, bg, textColor, aspect, idea, numScenes, voice, musicMood, fps, activeProjName]);

  // Compose Quick Single-Scene HTML
  const composeSingle = async (overrides?: Partial<{
    template: string; title: string; subtitle: string; badge: string; items: string[];
    accent: string; bg: string; text_color: string; aspect: string; duration: number;
  }>) => {
    const res = await api<{ html: string }>("/api/test3/compose", {
      method: "POST",
      body: {
        template: overrides?.template ?? selectedTpl,
        title: overrides?.title ?? title,
        subtitle: overrides?.subtitle ?? subtitle,
        badge: overrides?.badge ?? badge,
        items: (overrides?.items ?? items).filter((x) => x.trim()),
        accent: overrides?.accent ?? accent,
        bg: overrides?.bg ?? bg,
        text_color: overrides?.text_color ?? textColor,
        aspect: overrides?.aspect ?? aspect,
        duration: overrides?.duration ?? duration,
      },
    });
    if (res?.html) setSingleHtml(res.html);
    return res?.html || "";
  };

  useEffect(() => {
    if (subMode !== "single") return;
    const t = setTimeout(() => {
      composeSingle().catch((e) => console.error("Test 3 single compose error:", e));
    }, 220);
    return () => clearTimeout(t);
  }, [subMode, selectedTpl, title, subtitle, badge, items, accent, bg, textColor, aspect, duration]);

  // Audio helpers for Multi-Scene Clip
  const curAudioSig = () => JSON.stringify({ v: voice, n: scenes.map((s) => s.narration || "") });

  const syncAudioElements = (shouldPlay: boolean, seekSec?: number) => {
    const muted = audioMuted || subMode !== "clip";
    const va = voiceRef.current;
    const ma = musicRef.current;
    if (va && voiceUrl) {
      if (typeof seekSec === "number" && isFinite(seekSec)) {
        try { va.currentTime = Math.min(va.duration || 9999, Math.max(0, seekSec)); } catch { /* */ }
      }
      va.muted = muted;
      if (shouldPlay && !muted) va.play().catch(() => {});
      else va.pause();
    } else if (va) {
      va.pause();
    }
    if (ma && musicMood !== "none") {
      ma.volume = voiceUrl ? 0.16 : 0.36;
      ma.muted = muted;
      if (shouldPlay && !muted) ma.play().catch(() => {});
      else ma.pause();
    } else if (ma) {
      ma.pause();
    }
  };

  useEffect(() => {
    if (subMode !== "clip") {
      syncAudioElements(false);
      return;
    }
    syncAudioElements(playing);
    const va = voiceRef.current;
    const hasSyncedVoice = Boolean(voiceUrl && voiceSig === curAudioSig() && va);
    try {
      const win = iframeRef.current?.contentWindow as any;
      if (win?.__setExternalClock) win.__setExternalClock(hasSyncedVoice && !audioMuted);
    } catch { /* */ }
    if (!hasSyncedVoice || !playing || audioMuted) return;

    let raf = 0;
    const pump = () => {
      const a = voiceRef.current;
      const w = iframeRef.current?.contentWindow as any;
      if (a && w?.__seekTo && !a.paused) {
        const ms = (a.currentTime || 0) * 1000;
        w.__seekTo(ms);
        setCurMs(ms);
      }
      raf = requestAnimationFrame(pump);
    };
    raf = requestAnimationFrame(pump);
    return () => cancelAnimationFrame(raf);
  }, [subMode, playing, audioMuted, musicMood, voiceUrl, clipHtml]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e?.data?.type === "test3-space") {
        togglePlayRef.current();
        return;
      }
      if (e?.data?.type === "test3-player") {
        const nextMs = Number(e.data.currentMs) || 0;
        const isLoop = prevMsRef.current - nextMs > 2000;
        prevMsRef.current = nextMs;
        setCurMs(nextMs);
        setTotMs(Math.max(1000, Number(e.data.totalMs) || 26000));
        setPlaying(Boolean(e.data.playing));
        if (isLoop && voiceRef.current?.src) {
          try {
            voiceRef.current.currentTime = nextMs / 1000;
            if (e.data.playing && !voiceRef.current.muted) voiceRef.current.play().catch(() => {});
          } catch { /* */ }
        }
      }
    };
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement && playerWrapRef.current && document.fullscreenElement === playerWrapRef.current));
    window.addEventListener("message", onMsg);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("message", onMsg);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);

  const loadAndPlayVoice = async () => {
    if (voice === "none") {
      setAudioMuted((m) => !m);
      return;
    }
    const sig = curAudioSig();
    if (voiceUrl && voiceSig === sig) {
      setAudioMuted(false);
      syncAudioElements(true, curMs / 1000);
      return;
    }
    setVoiceLoading(true);
    try {
      const res = await api<any>("/api/test3/tts-preview", {
        method: "POST",
        body: { scenes, voice, speed: 1.0 },
      });
      const synced = scenes.map((sc, i) => ({
        ...sc,
        duration: res?.durations?.[i] ?? sc.duration,
        word_times: res?.word_timings?.[i] ?? sc.word_times,
      }));
      setScenes(synced);
      await composeClip(synced);
      if (res?.audio_url) {
        setVoiceUrl(res.audio_url);
        setVoiceSig(sig);
        setAudioMuted(false);
        setPlaying(true);
        setTimeout(() => {
          try {
            const win = iframeRef.current?.contentWindow as any;
            win?.__setExternalClock?.(true);
            win?.__scrubTo?.(0);
            syncAudioElements(true, 0);
          } catch { /* */ }
        }, 180);
      }
    } catch (e: any) {
      alert("Lỗi tạo giọng đọc xem trước test 3: " + e.message);
    } finally {
      setVoiceLoading(false);
    }
  };

  const togglePlay = () => {
    try {
      const win = iframeRef.current?.contentWindow as any;
      if (win?.__togglePlay) {
        const nowPlay = Boolean(win.__togglePlay());
        setPlaying(nowPlay);
        syncAudioElements(nowPlay);
      }
    } catch { /* */ }
  };
  togglePlayRef.current = togglePlay;

  const scrubPreview = (ms: number) => {
    setCurMs(ms);
    try {
      const win = iframeRef.current?.contentWindow as any;
      win?.__scrubTo?.(ms);
      syncAudioElements(playing, ms / 1000);
    } catch { /* */ }
  };

  const jumpScene = (idx: number) => {
    setActiveIdx(idx);
    const startSec = scenes.slice(0, idx).reduce((acc, s) => acc + Math.max(2, Number(s.duration) || 5), 0);
    try {
      const win = iframeRef.current?.contentWindow as any;
      win?.__jumpScene?.(idx);
      syncAudioElements(playing, startSec);
    } catch { /* */ }
  };

  const toggleFullscreen = async () => {
    const el = playerWrapRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) await document.exitFullscreen();
      else if (el.requestFullscreen) await el.requestFullscreen();
      else setFullscreen((v) => !v);
    } catch {
      setFullscreen((v) => !v);
    }
  };

  // --- Storyboard Handlers ---
  const generateStoryboard = async () => {
    setGenLoading(true);
    try {
      const res = await api<any>("/api/test3/storyboard", {
        method: "POST",
        body: { idea, num_scenes: numScenes },
      });
      if (res?.scenes?.length) {
        setScenes(res.scenes);
        setActiveIdx(0);
        setVoiceUrl("");
        setVoiceSig("");
        setPreviewKey((k) => k + 1);
      }
      if (res?.hook_score) setHookScore(res.hook_score);
    } catch (e: any) {
      alert("Lỗi chia phân cảnh Test 3: " + e.message);
    } finally {
      setGenLoading(false);
    }
  };

  const updateScene = (idx: number, patch: Partial<Test3Scene>) => {
    setScenes((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const addScene = () => {
    const idx = scenes.length + 1;
    const keys = ["editorial_clean_tech", "amaiteam_matrix_hook", "warm_minimalist_bento", "kinetic_serif_quote"];
    setScenes((prev) => [
      ...prev,
      {
        id: `t3_sc_${Date.now()}`,
        style: keys[(idx - 1) % keys.length],
        badge: `0${idx} · PHÂN CẢNH ${idx}`,
        title: `NỘI DUNG PHÂN CẢNH ${idx}`,
        subtitle: "Trình bày tinh gọn theo phong cách Editorial Clean Tech",
        items: ["Điểm nhấn 1 rõ ràng", "Số liệu trực quan thuyết phục", "Thông điệp dễ ghi nhớ"],
        narration: `Đây là lời thoại cho phân cảnh thứ ${idx} trong video hoàn chỉnh.`,
        duration: 5.5,
      },
    ]);
    setActiveIdx(scenes.length);
  };

  const removeScene = (idx: number) => {
    if (scenes.length <= 1) {
      alert("Video cần ít nhất 1 phân cảnh.");
      return;
    }
    setScenes((prev) => prev.filter((_, i) => i !== idx));
    setActiveIdx((cur) => Math.max(0, cur >= idx ? cur - 1 : cur));
  };

  // --- Render Complete Video (Multi-Scene CDP + TTS + Auto-Ducking BGM) ---
  const renderFullClip = async () => {
    if (!scenes.length) return;
    setPlaying(false);
    syncAudioElements(false);
    setRendering(true);
    setJobInfo({ progress: 2, message: "Đang khởi tạo tiến trình xuất video hoàn chỉnh Test 3..." });
    try {
      const { job_id } = await api<any>("/api/test3/render-clip", {
        method: "POST",
        body: {
          scenes,
          accent_color: accent,
          bg_color: bg,
          text_color: textColor,
          aspect,
          voice,
          speed: 1.0,
          music_mood: musicMood,
          fps,
        },
      });
      while (true) {
        await new Promise((r) => setTimeout(r, 750));
        const st = await api<any>(`/api/test3/job/${job_id}`);
        setJobInfo({ progress: st.progress || 0, message: st.message || "Đang xử lý..." });
        if (st.status === "done") {
          const r = st.result;
          if (r?.filename) setActiveProjName(r.filename);
          loadRenders();
          if (r?.url) {
            setWatchModal({ title: r.filename || "Video Test 3", url: r.url });
          } else {
            alert(`🎉 Đã xuất video hoàn chỉnh Test 3: ${r.filename}\nThời lượng: ${r.duration}s (${r.scenes_count} phân cảnh) · ${r.size_mb} MB`);
          }
          break;
        }
        if (st.status === "error") throw new Error(st.error || st.message || "Render thất bại");
      }
    } catch (e: any) {
      alert("Lỗi xuất video Test 3: " + e.message);
    } finally {
      setRendering(false);
    }
  };

  const renderSingleVideo = async () => {
    setRendering(true);
    setJobInfo({ progress: 20, message: "Đang render video 1 cảnh bằng CDP..." });
    try {
      const html = singleHtml || (await composeSingle());
      const res = await api<any>("/api/test3/render", {
        method: "POST",
        body: { html, aspect, duration },
      });
      if (res?.filename) setActiveProjName(res.filename);
      loadRenders();
      if (res?.url) {
        setWatchModal({ title: res.filename || "Video 1 cảnh Test 3", url: res.url });
      } else {
        alert(`🎉 Đã xuất MP4: ${res.filename} (${res.size_mb} MB)`);
      }
    } catch (e: any) {
      alert("Lỗi render Test 3: " + e.message);
    } finally {
      setRendering(false);
      setJobInfo(null);
    }
  };

  const saveDraft = async () => {
    try {
      const res = await api<any>("/api/test3/projects/save", {
        method: "POST",
        body: { scenes, accent_color: accent, bg_color: bg, text_color: textColor, aspect, voice, speed: 1.0, music_mood: musicMood, fps },
      });
      if (res?.name) setActiveProjName(res.name);
      loadRenders();
    } catch (e: any) {
      alert("Lỗi lưu dự án Test 3: " + e.message);
    }
  };

  const createNewProject = () => {
    voiceRef.current?.pause();
    musicRef.current?.pause();
    setPlaying(false);
    setSubMode("clip");
    setActiveProjName("");
    setIdea("");
    setHookScore(null);
    if (defaultScenesRef.current.length) {
      setScenes(defaultScenesRef.current.map((s) => ({ ...s, items: [...(s.items || [])] })));
    }
    setActiveIdx(0);
    setVoiceUrl("");
    setVoiceSig("");
    setPreviewKey((k) => k + 1);
  };

  const loadProjectData = (projData: any, projName?: string) => {
    if (!projData) return;
    voiceRef.current?.pause();
    musicRef.current?.pause();
    setSubMode("clip");
    if (projName) setActiveProjName(projName);
    if (Array.isArray(projData.scenes) && projData.scenes.length) setScenes(projData.scenes);
    if (projData.accent_color) setAccent(projData.accent_color);
    if (projData.bg_color) setBg(projData.bg_color);
    if (projData.text_color) setTextColor(projData.text_color);
    if (projData.aspect) setAspect(projData.aspect);
    if (projData.voice) setVoice(projData.voice);
    if (projData.music_mood) setMusicMood(projData.music_mood);
    if (projData.fps) setFps(Number(projData.fps) || 24);
    setActiveIdx(0);
    setVoiceUrl("");
    setVoiceSig("");
    setPreviewKey((k) => k + 1);
  };

  const deleteRender = async (filename: string) => {
    if (!confirm(`Bạn có chắc muốn xóa ${filename}?`)) return;
    try {
      await api(`/api/test3/renders/${encodeURIComponent(filename)}`, { method: "DELETE" });
      loadRenders();
    } catch (e: any) {
      alert("Lỗi xóa: " + e.message);
    }
  };

  const openOutputFolder = (target: "clips" | "projects" = "clips") => {
    api<any>(`/api/test3/open-folder?target=${encodeURIComponent(target)}`, { method: "POST" })
      .then((r) => {
        if (!r?.path) return;
        if (target === "projects") setProjectsDir(r.path);
        else setOutDir(r.path);
      })
      .catch(() => {});
  };

  const applySingleTemplate = (t: Test3Template) => {
    setSelectedTpl(t.id);
    setTitle(t.default_title);
    setSubtitle(t.default_sub);
    setBadge(t.badge);
    setAccent(t.default_accent);
    setBg(t.default_bg);
    setTextColor(t.default_text);
    setItems([...t.default_items]);
  };

  const totalEstSec = scenes.reduce((a, b) => a + (Number(b.duration) || 5.5), 0);

  const controlsBody = (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
      {/* Header switches */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 260px" }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: "#3EA7DA", display: "flex", alignItems: "center", gap: 8 }}>
            <span>🎨</span> Chế độ test 3 — Editorial Clean Tech & AI Content Factory
          </h3>
          <small style={{ color: "#9AA0B2", display: "block", marginTop: 3, lineHeight: 1.4 }}>
            Hoạt động độc lập 100%: Chia phân cảnh từ ý tưởng · Chấm điểm Hook · 4 kiểu hoạt ảnh riêng · Giọng đọc AI + Nhạc Auto-Ducking · Xuất MP4 từng frame.
          </small>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setSubMode("clip")}
            style={{
              padding: "5px 10px", borderRadius: 7, fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
              background: subMode === "clip" ? "rgba(62, 167, 218, 0.22)" : "rgba(255,255,255,0.04)",
              border: `1px solid ${subMode === "clip" ? "#3EA7DA" : "rgba(255,255,255,0.12)"}`,
              color: subMode === "clip" ? "#3EA7DA" : "#94A3B8",
            }}
          >
            🎬 Video hoàn chỉnh
          </button>
          <button
            type="button"
            onClick={() => setSubMode("single")}
            style={{
              padding: "5px 10px", borderRadius: 7, fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
              background: subMode === "single" ? "rgba(62, 167, 218, 0.22)" : "rgba(255,255,255,0.04)",
              border: `1px solid ${subMode === "single" ? "#3EA7DA" : "rgba(255,255,255,0.12)"}`,
              color: subMode === "single" ? "#3EA7DA" : "#94A3B8",
            }}
          >
            🎨 Nhanh 1 cảnh
          </button>
          {embedded && openFull && (
            <button
              type="button"
              onClick={openFull}
              title="Mở Studio Test 3 toàn màn hình"
              style={{
                background: "rgba(62, 167, 218, 0.14)", border: "1px solid rgba(62, 167, 218, 0.35)",
                color: "#3EA7DA", fontSize: 11.5, fontWeight: 700, padding: "5px 10px", borderRadius: 7, cursor: "pointer", whiteSpace: "nowrap",
              }}
            >
              🔍 Mở rộng ↗
            </button>
          )}
        </div>
      </div>

      {/* Hidden audio elements for Multi-Scene Voice + Music sync */}
      <audio
        ref={voiceRef}
        src={voiceUrl || undefined}
        preload="auto"
        onEnded={() => {
          setPlaying(false);
          syncAudioElements(false);
        }}
        style={{ display: "none" }}
      />
      <audio
        ref={musicRef}
        src={musicMood !== "none" ? `/api/test3/music-preview/${encodeURIComponent(musicMood)}` : undefined}
        loop
        preload="auto"
        style={{ display: "none" }}
      />

      {subMode === "clip" ? (
        <>
          {/* 1. Idea + Hook Scorer */}
          <div style={{ padding: 12, borderRadius: 10, background: "rgba(62, 167, 218, 0.07)", border: "1px solid rgba(62, 167, 218, 0.24)", minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 8, flexWrap: "wrap" }}>
              <label style={{ fontWeight: 800, fontSize: 12.5, color: "#E2E8F0", marginBottom: 0 }}>
                1. Nhập Ý tưởng hoặc Dán kịch bản dài (AI tự chia cảnh & chấm điểm Hook):
              </label>
              {hookScore && (
                <span style={{
                  background: hookScore.score >= 80 ? "rgba(16,185,129,0.2)" : "rgba(245,158,11,0.2)",
                  color: hookScore.score >= 80 ? "#34D399" : "#FBBF24",
                  padding: "2px 8px", borderRadius: 6, fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap", flexShrink: 0,
                }}>
                  Hook: {hookScore.score}/100 ({hookScore.grade})
                </span>
              )}
            </div>
            <textarea
              rows={2}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder="Ví dụ: 3 sai lầm khi tự edit video tốn tiền mà không có view — chỉ cần tối giản nội dung và giữ chân 3s đầu..."
              style={{ width: "100%", padding: "8px 10px", borderRadius: 8, background: "#0B1018", border: "1px solid #2A3548", color: "#FFF", fontSize: 12.5, boxSizing: "border-box", marginBottom: 8 }}
            />
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <select
                value={String(numScenes)}
                onChange={(e) => setNumScenes(Number(e.target.value))}
                style={{ width: "auto", minWidth: 150, flexShrink: 0, padding: "8px 12px", borderRadius: 8, background: "#141B29", border: "1px solid #2D384D", color: "#FFF", fontSize: 12.5 }}
              >
                <option value="3">3 cảnh (~18s)</option>
                <option value="4">4 cảnh (~26s)</option>
                <option value="5">5 cảnh (~32s)</option>
                <option value="6">6 cảnh (~38s)</option>
                <option value="8">8 cảnh (~50s)</option>
              </select>
              <button
                type="button"
                disabled={genLoading}
                onClick={generateStoryboard}
                style={{
                  flex: "1 1 210px", minWidth: 200, padding: "9px 14px", borderRadius: 8, border: "none",
                  background: "linear-gradient(135deg, #3EA7DA 0%, #1D4ED8 100%)", color: "#FFF",
                  fontWeight: 800, fontSize: 12.5, whiteSpace: "nowrap", cursor: genLoading ? "not-allowed" : "pointer",
                }}
              >
                {genLoading ? "⏳ Đang phân tích kịch bản..." : "✨ Chia phân cảnh & Chấm điểm Hook"}
              </button>
            </div>
            {hookScore && (
              <div style={{ marginTop: 8, fontSize: 11.5, color: "#CBD5E1" }}>
                💡 {hookScore.feedback}
              </div>
            )}
          </div>

          {/* 2. Scene Timeline Tabs & Editor */}
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 8 }}>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: "#E2E8F0" }}>
                2. Chuỗi phân cảnh ({scenes.length} cảnh · Tổng ~{totalEstSec.toFixed(0)}s):
              </span>
              <button
                type="button"
                onClick={addScene}
                style={{ background: "rgba(62,167,218,0.16)", border: "1px solid rgba(62,167,218,0.35)", color: "#3EA7DA", fontSize: 11.5, fontWeight: 800, padding: "4px 10px", borderRadius: 6, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}
              >
                ➕ Thêm cảnh
              </button>
            </div>

            <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 8, maxWidth: "100%", minWidth: 0 }}>
              {scenes.map((sc, idx) => (
                <button
                  key={sc.id || idx}
                  type="button"
                  onClick={() => jumpScene(idx)}
                  style={{
                    flexShrink: 0, padding: "6px 10px", borderRadius: 8, cursor: "pointer", fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap",
                    background: activeIdx === idx ? "rgba(62, 167, 218, 0.22)" : "rgba(255,255,255,0.04)",
                    border: `1.5px solid ${activeIdx === idx ? "#3EA7DA" : "rgba(255,255,255,0.1)"}`,
                    color: activeIdx === idx ? "#3EA7DA" : "#CBD5E1",
                  }}
                >
                  Cảnh {idx + 1} · {sc.duration}s
                </button>
              ))}
            </div>

            {scenes[activeIdx] && (() => {
              const sc = scenes[activeIdx];
              const idx = activeIdx;
              return (
                <div style={{ padding: 12, borderRadius: 10, background: "rgba(0,0,0,0.32)", border: "1px solid rgba(255,255,255,0.1)", minWidth: 0 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 12, fontWeight: 900, color: "#3EA7DA", whiteSpace: "nowrap", flexShrink: 0 }}>Cảnh {idx + 1}:</span>
                    <select
                      value={sc.style}
                      onChange={(e) => updateScene(idx, { style: e.target.value })}
                      style={{ flex: "1 1 200px", width: "auto", minWidth: 180, padding: "6px 10px", borderRadius: 6, background: "#1A1D24", border: "1px solid #333946", color: "#FFF", fontSize: 12 }}
                    >
                      <option value="editorial_clean_tech">✨ Editorial Clean Tech (Dạ quang + Check)</option>
                      <option value="amaiteam_matrix_hook">🚀 Amaiteam Matrix (Đồng hồ Hook 96/100)</option>
                      <option value="warm_minimalist_bento">🍱 Minimalist Bento (Số liệu KPI + Thanh %)</option>
                      <option value="kinetic_serif_quote">📖 Kinetic Serif Quote (Chữ nhảy từng từ)</option>
                    </select>
                    <input
                      type="number" min={2} max={30} step={0.5} value={sc.duration}
                      onChange={(e) => updateScene(idx, { duration: Number(e.target.value) || 5 })}
                      style={{ width: 58, flexShrink: 0, padding: "5px 6px", borderRadius: 6, background: "#11141A", border: "1px solid #2B303C", color: "#FFF", fontSize: 12, textAlign: "center" }}
                    />
                    <span style={{ fontSize: 11, color: "#94A3B8", flexShrink: 0 }}>giây</span>
                    <button
                      type="button"
                      onClick={() => removeScene(idx)}
                      style={{ background: "rgba(239,68,68,0.16)", border: "1px solid rgba(239,68,68,0.4)", color: "#F87171", borderRadius: 6, padding: "4px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}
                    >
                      Xóa
                    </button>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 2fr)", gap: 8, marginBottom: 8 }}>
                    <input
                      type="text" value={sc.badge} placeholder="Nhãn badge"
                      onChange={(e) => updateScene(idx, { badge: e.target.value })}
                      style={{ width: "100%", minWidth: 0, boxSizing: "border-box", padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#3EA7DA", fontSize: 12, fontWeight: 700 }}
                    />
                    <input
                      type="text" value={sc.title} placeholder="Tiêu đề lớn"
                      onChange={(e) => updateScene(idx, { title: e.target.value })}
                      style={{ width: "100%", minWidth: 0, boxSizing: "border-box", padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#FFF", fontSize: 12.5, fontWeight: 800 }}
                    />
                  </div>

                  <input
                    type="text" value={sc.subtitle} placeholder="Phụ đề mô tả..."
                    onChange={(e) => updateScene(idx, { subtitle: e.target.value })}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#CBD5E1", fontSize: 12, boxSizing: "border-box", marginBottom: 8 }}
                  />

                  <textarea
                    rows={2}
                    value={(sc.items || []).join("\n")}
                    placeholder="Gạch đầu dòng / chỉ số (mỗi dòng 1 ý)..."
                    onChange={(e) => updateScene(idx, { items: e.target.value.split("\n") })}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#E2E8F0", fontSize: 12, boxSizing: "border-box", marginBottom: 8 }}
                  />

                  <label style={{ fontSize: 11.5, color: "#FFC400", fontWeight: 700, display: "block", marginBottom: 4 }}>
                    🎙️ Lời thoại AI đọc & Phụ đề đồng bộ cho Cảnh {idx + 1}:
                  </label>
                  <textarea
                    rows={2}
                    value={sc.narration}
                    placeholder="Nhập câu thoại AI đọc trong cảnh này..."
                    onChange={(e) => updateScene(idx, { narration: e.target.value })}
                    style={{ width: "100%", padding: "7px 10px", borderRadius: 7, background: "#11141A", border: "1px solid rgba(255,196,0,0.35)", color: "#FFF", fontSize: 12.5, boxSizing: "border-box" }}
                  />
                </div>
              );
            })()}
          </div>

          {/* 3. Voice, Music, Palette, Ratio */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>🎙️ Giọng đọc AI:</label>
              <select
                value={voice}
                onChange={(e) => {
                  voiceRef.current?.pause();
                  setVoiceUrl("");
                  setVoiceSig("");
                  setVoice(e.target.value);
                }}
                style={{ width: "100%", minWidth: 0, padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFF", fontSize: 12.5 }}
              >
                {voicesList.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </div>
            <div style={{ minWidth: 0 }}>
              <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>🎵 Nhạc nền (Auto-Ducking):</label>
              <select
                value={musicMood}
                onChange={(e) => setMusicMood(e.target.value)}
                style={{ width: "100%", minWidth: 0, padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFF", fontSize: 12.5 }}
              >
                {musicList.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Bảng màu chủ đạo:</label>
              <select
                value={bg}
                onChange={(e) => {
                  const v = e.target.value;
                  setBg(v);
                  const dark = v === "#0B1120";
                  setTextColor(dark ? "#F8FAFC" : "#1A1A1A");
                  setAccent(dark ? "#38BDF8" : "#3EA7DA");
                }}
                style={{ width: "100%", minWidth: 0, padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFF", fontSize: 12.5 }}
              >
                <option value="#F6F4EE">📄 Kem ấm (Warm Paper)</option>
                <option value="#FAF8F5">🥛 Trắng ngà (Soft Ivory)</option>
                <option value="#0B1120">🌑 Tối sâu (Studio Dark)</option>
              </select>
            </div>
            <div style={{ minWidth: 0 }}>
              <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Tỉ lệ khung hình:</label>
              <select
                value={aspect}
                onChange={(e) => setAspect(e.target.value)}
                style={{ width: "100%", minWidth: 0, padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFF", fontSize: 12.5 }}
              >
                <option value="9:16">📱 9:16 (TikTok · Reels)</option>
                <option value="16:9">💻 16:9 (YouTube)</option>
                <option value="1:1">⬛ 1:1 (Vuông)</option>
              </select>
            </div>
            <div style={{ minWidth: 0 }}>
              <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Độ mượt Render:</label>
              <select
                value={String(fps)}
                onChange={(e) => setFps(Number(e.target.value))}
                style={{ width: "100%", minWidth: 0, padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFF", fontSize: 12.5 }}
              >
                <option value="24">24 FPS (Nhanh)</option>
                <option value="30">30 FPS (Mượt)</option>
              </select>
            </div>
          </div>

          {/* Embedded Preview in Home mode */}
          {embedded && clipHtml && (
            <div>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#3EA7DA", display: "block", marginBottom: 6 }}>
                👁️ Trình xem trước Video hoàn chỉnh (Đa phân cảnh + Phụ đề):
              </span>
              <div
                ref={playerWrapRef}
                style={{
                  width: "100%",
                  height: fullscreen ? "100vh" : "auto",
                  borderRadius: fullscreen ? 0 : 10,
                  overflow: "hidden",
                  border: fullscreen ? "none" : "1px solid rgba(62, 167, 218, 0.35)",
                  background: "#05070B",
                  display: "flex",
                  flexDirection: "column",
                  position: fullscreen && !document.fullscreenElement ? "fixed" : "relative",
                  inset: fullscreen && !document.fullscreenElement ? 0 : undefined,
                  zIndex: fullscreen ? 9999 : undefined,
                }}
              >
                <div style={{ flex: fullscreen ? 1 : undefined, width: "100%", height: fullscreen ? "calc(100vh - 50px)" : (aspect === "16:9" ? 220 : 340), display: "flex", justifyContent: "center", alignItems: "center", background: bg, overflow: "hidden" }}>
                  <iframe
                    ref={iframeRef}
                    key={previewKey}
                    title="Preview clip test 3"
                    srcDoc={clipHtml}
                    style={{ width: fullscreen ? "100%" : (aspect === "16:9" ? "100%" : aspect === "1:1" ? 340 : 191), height: "100%", border: "none" }}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", background: "rgba(10,15,26,0.96)", borderTop: "1px solid rgba(255,255,255,0.1)", height: 48, minWidth: 0 }}>
                  <button type="button" onClick={(e) => { e.currentTarget.blur(); togglePlay(); }} style={{ background: "rgba(62,167,218,0.18)", border: "1px solid rgba(62,167,218,0.45)", color: "#3EA7DA", borderRadius: 6, padding: "4px 10px", fontSize: 12, fontWeight: 800, cursor: "pointer", minWidth: 70, whiteSpace: "nowrap", flexShrink: 0 }}>
                    {playing ? "⏸ Dừng" : "▶ Phát"}
                  </button>
                  <input type="range" min={0} max={totMs} step={50} value={Math.min(totMs, curMs)} onChange={(e) => scrubPreview(Number(e.target.value))} onPointerUp={(e) => e.currentTarget.blur()} onMouseUp={(e) => e.currentTarget.blur()} style={{ flex: 1, minWidth: 60, accentColor: "#3EA7DA", cursor: "pointer" }} />
                  <span style={{ fontSize: 11.5, fontFamily: "monospace", color: "#CBD5E1", minWidth: 78, textAlign: "right", whiteSpace: "nowrap", flexShrink: 0 }}>{fmtClock(curMs)} / {fmtClock(totMs)}</span>
                  {voice !== "none" && (!voiceUrl || voiceSig !== curAudioSig()) ? (
                    <button type="button" disabled={voiceLoading} onClick={(e) => { e.currentTarget.blur(); loadAndPlayVoice(); }} style={{ background: "rgba(255,196,0,0.16)", border: "1px solid rgba(255,196,0,0.45)", color: "#FFC400", borderRadius: 6, padding: "4px 9px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                      {voiceLoading ? "⏳..." : "🔊 Nghe giọng"}
                    </button>
                  ) : (
                    <button type="button" onClick={(e) => { e.currentTarget.blur(); setAudioMuted((m) => !m); }} style={{ background: audioMuted ? "rgba(239,68,68,0.16)" : "rgba(16,185,129,0.16)", border: `1px solid ${audioMuted ? "rgba(239,68,68,0.4)" : "rgba(16,185,129,0.45)"}`, color: audioMuted ? "#F87171" : "#34D399", borderRadius: 6, padding: "4px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                      {audioMuted ? "🔇 Tắt" : "🔊 Tiếng"}
                    </button>
                  )}
                  <button type="button" onClick={(e) => { e.currentTarget.blur(); toggleFullscreen(); }} style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.2)", color: "#FFF", borderRadius: 6, padding: "4px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                    {fullscreen ? "✕ Thu nhỏ" : "⛶ Toàn màn"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Render Buttons */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={rendering}
              onClick={renderFullClip}
              style={{
                flex: "1 1 220px", minWidth: 200, padding: "12px 16px", borderRadius: 9, border: "none",
                background: rendering ? "rgba(62,167,218,0.3)" : "linear-gradient(135deg, #3EA7DA 0%, #1D4ED8 100%)",
                color: "#FFF", fontWeight: 900, fontSize: 13.5, cursor: rendering ? "not-allowed" : "pointer",
                boxShadow: "0 4px 14px rgba(62,167,218,0.35)", whiteSpace: "nowrap",
              }}
            >
              {rendering ? `⏳ ${jobInfo?.message || "Đang xuất video..."} (${jobInfo?.progress || 0}%)` : "🎬 Xuất Video Hoàn Chỉnh (MP4 · test 3)"}
            </button>
            <button type="button" onClick={saveDraft} style={{ padding: "10px 14px", borderRadius: 9, background: "rgba(62,167,218,0.12)", border: "1px solid rgba(62,167,218,0.3)", color: "#3EA7DA", fontWeight: 700, fontSize: 12.5, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
              💾 Lưu dự án
            </button>
            <button type="button" onClick={() => openOutputFolder("clips")} style={{ padding: "10px 14px", borderRadius: 9, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.15)", color: "#CBD5E1", fontWeight: 700, fontSize: 12.5, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
              🎬 Folder Clip
            </button>
          </div>

          {rendering && jobInfo && (
            <div style={{ padding: "8px 12px", borderRadius: 8, background: "rgba(62,167,218,0.08)", border: "1px solid rgba(62,167,218,0.25)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#3EA7DA", fontWeight: 700, marginBottom: 4 }}>
                <span>{jobInfo.message}</span>
                <span>{jobInfo.progress}%</span>
              </div>
              <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${jobInfo.progress}%`, background: "linear-gradient(90deg, #3EA7DA, #10B981)", transition: "width 0.3s ease" }} />
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Quick Single-Scene Mode */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
            {Object.values(templates).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => applySingleTemplate(t)}
                style={{
                  padding: "9px 12px", borderRadius: 9, textAlign: "left", cursor: "pointer",
                  background: selectedTpl === t.id ? "rgba(62, 167, 218, 0.18)" : "rgba(255, 255, 255, 0.04)",
                  border: `1.5px solid ${selectedTpl === t.id ? "#3EA7DA" : "rgba(255, 255, 255, 0.08)"}`,
                  color: selectedTpl === t.id ? "#FFF" : "#9AA0B2",
                }}
              >
                <div style={{ fontWeight: 800, fontSize: 12.5, color: selectedTpl === t.id ? "#3EA7DA" : "#D0D6E4" }}>{t.name}</div>
                <div style={{ fontSize: 11, marginTop: 2, opacity: 0.8 }}>{t.desc}</div>
              </button>
            ))}
          </div>
          <input type="text" value={badge} onChange={(e) => setBadge(e.target.value)} placeholder="Nhãn Badge" style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#11141A", border: "1px solid #2B303C", color: "#3EA7DA", fontSize: 12.5, boxSizing: "border-box" }} />
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tiêu đề chính" style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#11141A", border: "1px solid #2B303C", color: "#FFF", fontSize: 13, fontWeight: 700, boxSizing: "border-box" }} />
          <input type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Phụ đề mô tả" style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#11141A", border: "1px solid #2B303C", color: "#CBD5E1", fontSize: 12.5, boxSizing: "border-box" }} />
          <textarea rows={3} value={items.join("\n")} onChange={(e) => setItems(e.target.value.split("\n"))} style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#11141A", border: "1px solid #2B303C", color: "#FFF", fontSize: 12.5, boxSizing: "border-box" }} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            <select value={aspect} onChange={(e) => setAspect(e.target.value)} style={{ width: "100%", minWidth: 0, padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFF", fontSize: 12.5 }}>
              <option value="9:16">📱 9:16 (TikTok · Reels)</option>
              <option value="16:9">💻 16:9 (YouTube)</option>
              <option value="1:1">⬛ 1:1 (Vuông)</option>
            </select>
            <select value={String(duration)} onChange={(e) => setDuration(Number(e.target.value))} style={{ width: "100%", minWidth: 0, padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFF", fontSize: 12.5 }}>
              <option value="5">5 giây</option>
              <option value="6">6 giây</option>
              <option value="10">10 giây</option>
              <option value="15">15 giây</option>
            </select>
          </div>
          {embedded && singleHtml && (
            <HtmlPreviewPlayer
              html={singleHtml}
              aspect={aspect}
              durationSec={duration}
              accent={accent}
              bg={bg}
              title="Preview test 3"
              previewKey={previewKey}
              onReload={() => setPreviewKey((k) => k + 1)}
            />
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" disabled={rendering} onClick={renderSingleVideo} style={{ flex: 1, padding: "11px 16px", borderRadius: 9, border: "none", background: "linear-gradient(135deg, #3EA7DA 0%, #1D4ED8 100%)", color: "#FFF", fontWeight: 900, fontSize: 13.5, cursor: "pointer" }}>
              {rendering ? "⏳ Đang render MP4..." : "🚀 Render Video MP4 (1 cảnh nhanh)"}
            </button>
            <button type="button" onClick={() => openOutputFolder("clips")} style={{ padding: "11px 14px", borderRadius: 9, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)", color: "#FFF", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
              🎬 Folder Clip
            </button>
          </div>
        </>
      )}

      {/* Separate Folders: Projects & Completed Clips */}
      <div style={{ paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
        {/* 1. Folder Dự án */}
        <div style={{ padding: 10, borderRadius: 10, background: "rgba(62, 167, 218, 0.05)", border: "1px solid rgba(62, 167, 218, 0.22)", minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12.5, color: "#3EA7DA", fontWeight: 800 }}>
              📁 Folder Dự án ({projectsList.length}):
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={createNewProject}
                title="Tạo dự án mới mặc định"
                style={{
                  background: "rgba(62, 167, 218, 0.14)", border: "1px solid rgba(62, 167, 218, 0.4)",
                  color: "#3EA7DA", borderRadius: 6, padding: "3px 9px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
                }}
              >
                ＋ Dự án mới
              </button>
              <button
                type="button"
                onClick={() => openOutputFolder("projects")}
                title="Mở thư mục chứa file dự án trên máy"
                style={{
                  background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)",
                  color: "#CBD5E1", borderRadius: 6, padding: "3px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
                }}
              >
                📂 Mở folder
              </button>
              <button
                type="button"
                onClick={loadRenders}
                title="Quét lại thư mục Dự án & Clip"
                style={{
                  background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)",
                  color: "#CBD5E1", borderRadius: 6, padding: "3px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
                }}
              >
                🔄
              </button>
            </div>
          </div>
          <div style={{ fontSize: 11, color: "#64748B", fontFamily: "monospace", marginBottom: 8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {projectsDir}
          </div>

          {projectsList.length === 0 ? (
            <div style={{ padding: "8px 10px", borderRadius: 7, background: "rgba(0,0,0,0.22)", border: "1px dashed rgba(255,255,255,0.12)", color: "#94A3B8", fontSize: 12 }}>
              Chưa có dự án nào. Bấm <b>💾 Lưu dự án</b> để lưu kịch bản riêng vào folder này.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {projectsList.slice(0, 12).map((p, i) => {
                const isCurrent = !!activeProjName && (activeProjName === p.name || (!!p.clip_name && activeProjName === p.clip_name));
                return (
                  <div
                    key={p.name || i}
                    onClick={() => p.project && loadProjectData(p.project, p.name)}
                    title="Bấm để mở lại dự án này chỉnh sửa & xem trước"
                    style={{
                      display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 10px",
                      background: isCurrent ? "rgba(62, 167, 218, 0.14)" : "rgba(0,0,0,0.3)",
                      border: isCurrent ? "1px solid rgba(62, 167, 218, 0.55)" : "1px solid rgba(255,255,255,0.06)",
                      borderRadius: 7, fontSize: 12, gap: 8, cursor: "pointer", minWidth: 0,
                    }}
                  >
                    <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                      <span>📝</span>
                      <span style={{ color: isCurrent ? "#3EA7DA" : "#E2E8F0", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis" }}>
                        {p.title || p.name}
                      </span>
                      {isCurrent && (
                        <span style={{ fontSize: 10, background: "#3EA7DA", color: "#061018", padding: "1px 6px", borderRadius: 99, fontWeight: 900, flexShrink: 0 }}>
                          Đang mở
                        </span>
                      )}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => p.project && loadProjectData(p.project, p.name)}
                        style={{
                          background: isCurrent ? "#3EA7DA" : "rgba(62,167,218,0.16)",
                          border: "1px solid rgba(62,167,218,0.4)",
                          color: isCurrent ? "#061018" : "#3EA7DA",
                          borderRadius: 5, padding: "3px 8px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
                        }}
                      >
                        {isCurrent ? "✓ Đang chọn" : "📂 Chọn mở"}
                      </button>
                      {p.url && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlaying(false);
                            syncAudioElements(false);
                            setWatchModal({ title: p.title || p.clip_name || p.name, url: p.url });
                          }}
                          style={{
                            background: "rgba(16, 185, 129, 0.16)", border: "1px solid rgba(16, 185, 129, 0.4)",
                            color: "#34D399", borderRadius: 5, padding: "3px 8px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
                          }}
                        >
                          ▶ Xem MP4
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteRender(p.name)}
                        style={{ background: "rgba(239,68,68,0.14)", border: "1px solid rgba(239,68,68,0.35)", color: "#F87171", borderRadius: 5, padding: "3px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}
                      >
                        🗑️ Xóa
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Folder Clip hoàn thành */}
        <div style={{ padding: 10, borderRadius: 10, background: "rgba(16, 185, 129, 0.05)", border: "1px solid rgba(16, 185, 129, 0.24)", minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12.5, color: "#34D399", fontWeight: 800 }}>
              🎬 Folder Clip hoàn thành ({clipsList.length}):
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => openOutputFolder("clips")}
                title="Mở thư mục chứa file MP4 hoàn thành trên máy"
                style={{
                  background: "rgba(16, 185, 129, 0.14)", border: "1px solid rgba(16, 185, 129, 0.35)",
                  color: "#34D399", borderRadius: 6, padding: "3px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
                }}
              >
                📂 Mở folder
              </button>
              <button
                type="button"
                onClick={loadRenders}
                title="Quét lại danh sách clip MP4"
                style={{
                  background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)",
                  color: "#CBD5E1", borderRadius: 6, padding: "3px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
                }}
              >
                🔄
              </button>
            </div>
          </div>
          <div style={{ fontSize: 11, color: "#64748B", fontFamily: "monospace", marginBottom: 8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {outDir}
          </div>

          {clipsList.length === 0 ? (
            <div style={{ padding: "8px 10px", borderRadius: 7, background: "rgba(0,0,0,0.22)", border: "1px dashed rgba(255,255,255,0.12)", color: "#94A3B8", fontSize: 12 }}>
              Chưa có clip MP4 nào hoàn thành. Bấm <b>🎬 Xuất Video Hoàn Chỉnh</b> để render ra file MP4.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {clipsList.slice(0, 12).map((c, i) => (
                <div
                  key={c.name || i}
                  onClick={() => {
                    setPlaying(false);
                    syncAudioElements(false);
                    setWatchModal({ title: c.title || c.name, url: c.url });
                  }}
                  title="Bấm để xem trực tiếp clip MP4 hoàn thành"
                  style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 10px",
                    background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.06)",
                    borderRadius: 7, fontSize: 12, gap: 8, cursor: "pointer", minWidth: 0,
                  }}
                >
                  <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                    <span>🎬</span>
                    <span style={{ color: "#E2E8F0", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {c.title || c.name}
                    </span>
                    <span style={{ color: "#64748B", fontSize: 11, flexShrink: 0 }}>({c.size_mb} MB)</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                    {c.project && (
                      <button
                        type="button"
                        onClick={() => loadProjectData(c.project, c.name)}
                        style={{
                          background: "rgba(62,167,218,0.16)", border: "1px solid rgba(62,167,218,0.4)",
                          color: "#3EA7DA", borderRadius: 5, padding: "3px 8px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
                        }}
                      >
                        📝 Sửa kịch bản
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        syncAudioElements(false);
                        setWatchModal({ title: c.title || c.name, url: c.url });
                      }}
                      style={{
                        background: "rgba(16, 185, 129, 0.16)", border: "1px solid rgba(16, 185, 129, 0.4)",
                        color: "#34D399", borderRadius: 5, padding: "3px 9px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
                      }}
                    >
                      ▶ Xem MP4
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRender(c.name)}
                      style={{ background: "rgba(239,68,68,0.14)", border: "1px solid rgba(239,68,68,0.35)", color: "#F87171", borderRadius: 5, padding: "3px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}
                    >
                      🗑️ Xóa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const watchModalEl = watchModal ? (
    <div
      className="modal"
      style={{ zIndex: 10000 }}
      onPointerDown={(e) => e.target === e.currentTarget && setWatchModal(null)}
    >
      <div className="dlg" style={{ maxWidth: 860, width: "92vw", padding: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, gap: 10 }}>
          <b style={{ color: "#3EA7DA", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            🎬 {watchModal.title}
          </b>
          <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            <button type="button" className="ghost sm" onClick={() => openOutputFolder("clips")}>
              📂 Mở folder Clip
            </button>
            <button type="button" className="ghost sm" onClick={() => setWatchModal(null)}>
              ✕ Đóng
            </button>
          </div>
        </div>
        <video
          ref={watchVideoRef}
          src={watchModal.url}
          controls
          autoPlay
          onPointerUp={(e) => e.currentTarget.blur()}
          style={{ width: "100%", maxHeight: "76vh", borderRadius: 10, background: "#000000", display: "block" }}
        />
      </div>
    </div>
  ) : null;

  if (embedded) {
    return (
      <div className="home-pane" style={{ border: "1.5px solid rgba(62, 167, 218, 0.4)", background: "rgba(6, 12, 20, 0.4)", borderRadius: 14, padding: 18, minWidth: 0, maxWidth: "100%", boxSizing: "border-box" }}>
        {controlsBody}
        {watchModalEl}
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0D111A", color: "#F8FAFC", display: "flex", flexDirection: "column" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 28px", background: "rgba(15, 23, 42, 0.95)", borderBottom: "1.5px solid rgba(62, 167, 218, 0.25)", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {back && (
            <button type="button" className="ghost sm" onClick={back} style={{ fontWeight: 700, padding: "5px 12px" }}>
              ← Quay về chính
            </button>
          )}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ background: "linear-gradient(135deg, #3EA7DA 0%, #1E5A80 100%)", color: "#FFF", padding: "2px 8px", borderRadius: 6, fontWeight: 900, fontSize: 11 }}>
                SONG SONG ĐỘC LẬP
              </span>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#FFF" }}>
                🎨 Studio Chế độ test 3 · Video Hoàn Chỉnh Editorial & Content Factory
              </h2>
            </div>
          </div>
        </div>
      </header>

      <div style={{ flex: 1, display: "grid", gridTemplateColumns: "minmax(420px, 520px) minmax(0, 1fr)", gap: 24, padding: "22px 28px" }}>
        <div style={{ overflowY: "auto", maxHeight: "calc(100vh - 100px)", paddingRight: 6 }}>{controlsBody}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#94A3B8" }}>XEM TRƯỚC THỜI GIAN THỰC</span>
          {subMode === "clip" ? (
            clipHtml ? (
              <div ref={playerWrapRef} style={{ flex: 1, borderRadius: fullscreen ? 0 : 16, overflow: "hidden", border: fullscreen ? "none" : "1px solid rgba(62,167,218,0.3)", background: "#05070B", display: "flex", flexDirection: "column", position: fullscreen && !document.fullscreenElement ? "fixed" : "relative", inset: fullscreen && !document.fullscreenElement ? 0 : undefined, zIndex: fullscreen ? 9999 : undefined }}>
                <div style={{ flex: 1, minHeight: 540, display: "flex", justifyContent: "center", alignItems: "center", background: bg }}>
                  <iframe ref={iframeRef} key={previewKey} title="Test 3 Studio Preview" srcDoc={clipHtml} style={{ width: fullscreen ? "100%" : (aspect === "16:9" ? "100%" : aspect === "1:1" ? 480 : 310), height: fullscreen ? "100%" : (aspect === "16:9" ? 380 : aspect === "1:1" ? 480 : 550), border: "none" }} />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", background: "rgba(10,15,26,0.96)", borderTop: "1px solid rgba(255,255,255,0.1)", height: 50, minWidth: 0 }}>
                  <button type="button" onClick={(e) => { e.currentTarget.blur(); togglePlay(); }} style={{ background: "rgba(62,167,218,0.18)", border: "1px solid rgba(62,167,218,0.45)", color: "#3EA7DA", borderRadius: 6, padding: "4px 12px", fontSize: 12, fontWeight: 800, cursor: "pointer", minWidth: 74, whiteSpace: "nowrap", flexShrink: 0 }}>
                    {playing ? "⏸ Dừng" : "▶ Phát"}
                  </button>
                  <input type="range" min={0} max={totMs} step={50} value={Math.min(totMs, curMs)} onChange={(e) => scrubPreview(Number(e.target.value))} onPointerUp={(e) => e.currentTarget.blur()} onMouseUp={(e) => e.currentTarget.blur()} style={{ flex: 1, minWidth: 60, accentColor: "#3EA7DA", cursor: "pointer" }} />
                  <span style={{ fontSize: 12, fontFamily: "monospace", color: "#CBD5E1", minWidth: 84, textAlign: "right", whiteSpace: "nowrap", flexShrink: 0 }}>{fmtClock(curMs)} / {fmtClock(totMs)}</span>
                  {voice !== "none" && (!voiceUrl || voiceSig !== curAudioSig()) ? (
                    <button type="button" disabled={voiceLoading} onClick={(e) => { e.currentTarget.blur(); loadAndPlayVoice(); }} style={{ background: "rgba(255,196,0,0.16)", border: "1px solid rgba(255,196,0,0.45)", color: "#FFC400", borderRadius: 6, padding: "4px 10px", fontSize: 12, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                      {voiceLoading ? "⏳ Nạp tiếng..." : "🔊 Nghe giọng"}
                    </button>
                  ) : (
                    <button type="button" onClick={(e) => { e.currentTarget.blur(); setAudioMuted((m) => !m); }} style={{ background: audioMuted ? "rgba(239,68,68,0.16)" : "rgba(16,185,129,0.16)", border: `1px solid ${audioMuted ? "rgba(239,68,68,0.4)" : "rgba(16,185,129,0.45)"}`, color: audioMuted ? "#F87171" : "#34D399", borderRadius: 6, padding: "4px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                      {audioMuted ? "🔇 Tắt tiếng" : "🔊 Tiếng"}
                    </button>
                  )}
                  <button type="button" onClick={(e) => { e.currentTarget.blur(); toggleFullscreen(); }} style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.2)", color: "#FFF", borderRadius: 6, padding: "4px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                    {fullscreen ? "✕ Thu nhỏ" : "⛶ Toàn màn"}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", background: "#070B13", borderRadius: 16, color: "#64748B" }}>Đang tải xem trước...</div>
            )
          ) : singleHtml ? (
            <HtmlPreviewPlayer html={singleHtml} aspect={aspect} durationSec={duration} accent={accent} bg={bg} title="Test 3 Studio Preview" viewportHeight={aspect === "16:9" ? 360 : aspect === "1:1" ? 460 : 540} previewKey={previewKey} onReload={() => setPreviewKey((k) => k + 1)} />
          ) : (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", background: "#070B13", borderRadius: 16, color: "#64748B" }}>Đang tải xem trước...</div>
          )}
        </div>
      </div>
      {watchModalEl}
    </div>
  );
};
