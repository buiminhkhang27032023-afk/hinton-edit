import React, { useEffect, useRef, useState } from "react";
import { api, ASPECTS, FILLS, fmtShort } from "./api";
import { HtmlPreviewPlayer } from "./PreviewPlayer";
import { Test3View } from "./Test3View";

type Info = { width: number; height: number; duration: number; aspect_label: string; orientation: string; has_audio: boolean };
type Project = { project: string; name: string; info: Info; has_plan: boolean; thumb: string | null };
type Step = { key: string; label: string; state: string; message: string };

export const Home: React.FC<{ catalog: any; open: (pid: string) => void; openSettings: () => void; initialTemplate?: string | null; openStyles: () => void; openTest2?: () => void; openTest3?: () => void }> = ({ catalog, open, openSettings, initialTemplate, openStyles, openTest2, openTest3 }) => {
  const [recent, setRecent] = useState<Project[]>([]);
  const [proj, setProj] = useState<Project | null>(null);
  const projRef = useRef<Project | null>(null); projRef.current = proj;
  const [up, setUp] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [creationMode, setCreationMode] = useState<"upload" | "test1" | "test2" | "test3">("upload");
  const [test1Idea, setTest1Idea] = useState("");
  const [test1NumScenes, setTest1NumScenes] = useState(5);
  const [test1GenLoading, setTest1GenLoading] = useState(false);
  const [test1Scenes, setTest1Scenes] = useState<Array<{
    id: string;
    style: string;
    badge: string;
    title: string;
    subtitle: string;
    items: string[];
    narration: string;
    duration: number;
  }>>([]);
  const [test1ActiveIdx, setTest1ActiveIdx] = useState<number>(0);
  const [test1Voice, setTest1Voice] = useState("vi_female");
  const [test1Music, setTest1Music] = useState("nang_dong");
  const [test1VoicesList, setTest1VoicesList] = useState<Array<{ id: string; name: string }>>([
    { id: "vi_female", name: "Hoài My (Nữ Việt Nam · Truyền cảm)" },
    { id: "vi_male", name: "Nam Minh (Nam Việt Nam · Trầm ấm)" },
    { id: "none", name: "🔇 Không giọng đọc (Chỉ nhạc/hình)" },
  ]);
  const [test1MusicList, setTest1MusicList] = useState<Array<{ id: string; name: string }>>([
    { id: "nang_dong", name: "⚡ Năng động / Công nghệ" },
    { id: "quang_cao", name: "🚀 Quảng cáo / Ra mắt sản phẩm" },
    { id: "truyen_cam_hung", name: "✨ Truyền cảm hứng" },
    { id: "vlog_chill", name: "☕ Vlog Chill" },
    { id: "none", name: "🔇 Không nhạc nền" },
  ]);
  const [test1Fps, setTest1Fps] = useState(24);
  const [test1Color, setTest1Color] = useState("#00E5FF");
  const [test1Aspect, setTest1Aspect] = useState("9:16");
  const [test1Html, setTest1Html] = useState("");
  const [test1PreviewKey, setTest1PreviewKey] = useState(0);
  const [test1Rendering, setTest1Rendering] = useState(false);
  const [test1JobInfo, setTest1JobInfo] = useState<{ progress: number; message: string } | null>(null);
  const [test1Renders, setTest1Renders] = useState<any[]>([]);
  const [test1ClipsList, setTest1ClipsList] = useState<any[]>([]);
  const [test1ProjectsList, setTest1ProjectsList] = useState<any[]>([]);
  const [test1Dir, setTest1Dir] = useState("E:\\HintonEdit\\test1_renders\\clips");
  const [test1ProjectsDir, setTest1ProjectsDir] = useState("E:\\HintonEdit\\test1_renders\\projects");
  const [test1ActiveProjName, setTest1ActiveProjName] = useState("");
  const [watchClipModal, setWatchClipModal] = useState<{ title: string; url: string } | null>(null);
  const test1IframeRef = useRef<HTMLIFrameElement>(null);
  const test1PlayerWrapRef = useRef<HTMLDivElement>(null);
  const [test1Playing, setTest1Playing] = useState(true);
  const [test1CurMs, setTest1CurMs] = useState(0);
  const [test1TotMs, setTest1TotMs] = useState(30000);
  const [test1Fullscreen, setTest1Fullscreen] = useState(false);
  const [test1AudioMuted, setTest1AudioMuted] = useState(false);
  const [test1VoiceUrl, setTest1VoiceUrl] = useState("");
  const [test1VoiceSig, setTest1VoiceSig] = useState("");
  const [test1VoiceLoading, setTest1VoiceLoading] = useState(false);
  const test1VoiceRef = useRef<HTMLAudioElement>(null);
  const test1MusicRef = useRef<HTMLAudioElement>(null);

  // State chế độ test 2 (Agentic, Groq Speed & Cloudflare Edge — Độc lập hoàn toàn)
  const [test2SubMode, setTest2SubMode] = useState<"clip" | "single">("clip");
  const [test2Idea, setTest2Idea] = useState("");
  const [test2NumScenes, setTest2NumScenes] = useState(5);
  const [test2GenLoading, setTest2GenLoading] = useState(false);
  const [test2Scenes, setTest2Scenes] = useState<Array<{
    id: string;
    template: string;
    anim_style: string;
    badge: string;
    title: string;
    subtitle: string;
    items: string[];
    narration: string;
    duration: number;
    word_times?: Array<[string, number, number]>;
  }>>([]);
  const [test2ActiveIdx, setTest2ActiveIdx] = useState<number>(0);
  const [test2Voice, setTest2Voice] = useState("vi_female");
  const [test2Music, setTest2Music] = useState("nang_dong");
  const [test2VoicesList, setTest2VoicesList] = useState<Array<{ id: string; name: string }>>([
    { id: "vi_female", name: "Hoài My (Nữ Việt Nam · Truyền cảm)" },
    { id: "vi_male", name: "Nam Minh (Nam Việt Nam · Trầm ấm)" },
    { id: "none", name: "🔇 Không giọng đọc (Chỉ nhạc/hình)" },
  ]);
  const [test2MusicList, setTest2MusicList] = useState<Array<{ id: string; name: string }>>([
    { id: "nang_dong", name: "⚡ Năng động / Công nghệ" },
    { id: "quang_cao", name: "🚀 Quảng cáo / Ra mắt sản phẩm" },
    { id: "truyen_cam_hung", name: "✨ Truyền cảm hứng" },
    { id: "vlog_chill", name: "☕ Vlog Chill" },
    { id: "none", name: "🔇 Không nhạc nền" },
  ]);
  const [test2Fps, setTest2Fps] = useState(24);
  const [test2JobInfo, setTest2JobInfo] = useState<{ progress: number; message: string } | null>(null);
  const [test2ClipHtml, setTest2ClipHtml] = useState("");
  const test2IframeRef = useRef<HTMLIFrameElement>(null);
  const test2PlayerWrapRef = useRef<HTMLDivElement>(null);
  const [test2Playing, setTest2Playing] = useState(true);
  const [test2CurMs, setTest2CurMs] = useState(0);
  const [test2TotMs, setTest2TotMs] = useState(28000);
  const [test2Fullscreen, setTest2Fullscreen] = useState(false);
  const [test2AudioMuted, setTest2AudioMuted] = useState(false);
  const [test2VoiceUrl, setTest2VoiceUrl] = useState("");
  const [test2VoiceSig, setTest2VoiceSig] = useState("");
  const [test2VoiceLoading, setTest2VoiceLoading] = useState(false);
  const test2VoiceRef = useRef<HTMLAudioElement>(null);
  const test2MusicRef = useRef<HTMLAudioElement>(null);

  // State tạo nhanh 1 cảnh của chế độ test 2
  const [test2Tpl, setTest2Tpl] = useState("agent_harness_flow");
  const [test2Title, setTest2Title] = useState("KIẾN TRÚC AI AGENT TỰ HÀNH");
  const [test2Sub, setTest2Sub] = useState("Tối ưu hóa context, phân tách Sub-Agents và kiểm soát độ chính xác tuyệt đối");
  const [test2Badge, setTest2Badge] = useState("200LAB AGENT HARNESS");
  const [test2Items, setTest2Items] = useState("Harness kiểm soát luồng suy nghĩ & công cụ\nĐo lường chất lượng Evals trước khi Release\nTích hợp MCP Server kết nối trực tiếp dữ liệu\nTiết kiệm 70% token với Sub-Agent chuyên biệt");
  const [test2Color, setTest2Color] = useState("#F59E0B");
  const [test2Palette, setTest2Palette] = useState("editorial_gold");
  const [test2Anim, setTest2Anim] = useState("auto");
  const [test2Aspect, setTest2Aspect] = useState("9:16");
  const [test2Duration, setTest2Duration] = useState(6.0);
  const [test2Html, setTest2Html] = useState("");
  const [test2PreviewKey, setTest2PreviewKey] = useState(0);
  const [test2Rendering, setTest2Rendering] = useState(false);
  const [test2Renders, setTest2Renders] = useState<any[]>([]);
  const [test2ActiveProjName, setTest2ActiveProjName] = useState("");
  const [test2Dir, setTest2Dir] = useState("E:\\HintonEdit\\test2_renders\\clips");
  const [test2ProjectsDir, setTest2ProjectsDir] = useState("E:\\HintonEdit\\test2_renders\\projects");
  const [clipperSource, setClipperSource] = useState("");
  const [clipperLoading, setClipperLoading] = useState(false);
  const [clipperStep, setClipperStep] = useState("");
  const [clipperCandidates, setClipperCandidates] = useState<any[]>([]);
  const [clipperSourceFile, setClipperSourceFile] = useState<string>("");
  const [clipperCreatingId, setClipperCreatingId] = useState<string>("");
  const clipperFileRef = useRef<HTMLInputElement>(null);
  const [ideaText, setIdeaText] = useState("");
  const [ideaTpl, setIdeaTpl] = useState("dao_tao_nang_dong");
  const [ideaVoice, setIdeaVoice] = useState("vi_female");
  const [ideaLoading, setIdeaLoading] = useState(false);
  const [ideaStep, setIdeaStep] = useState("");
  const [scriptText, setScriptText] = useState("");
  const [scriptTitle, setScriptTitle] = useState("");
  const [scriptVoice, setScriptVoice] = useState("vi_female");
  const [scriptLoading, setScriptLoading] = useState(false);
  const [template, setTemplate] = useState(initialTemplate && catalog?.templates?.[initialTemplate] ? initialTemplate : "st_hoat_anh_explainer");
  const [aspects, setAspects] = useState<string[]>(["goc"]);
  const [fill, setFill] = useState("crop");
  const [mode, setMode] = useState<"auto" | "agent">("auto");
  const [brain, setBrain] = useState("");
  useEffect(() => { api("/api/brain").then((r) => setBrain(r.label)).catch(() => {}); }, []);
  const [opts, setOpts] = useState({ denoise: true });
  const [aiNote, setAiNote] = useState("");
  const addAiNoteChip = (chip: string) => {
    setAiNote((prev) => {
      const cur = prev.trim();
      if (!cur) return chip;
      if (cur.toLowerCase().includes(chip.toLowerCase())) return cur;
      return `${cur}, ${chip.charAt(0).toLowerCase() + chip.slice(1)}`;
    });
  };
  const [job, setJob] = useState<{ status: string; progress: number; message: string; steps: Step[]; error?: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const extraRef = useRef<HTMLInputElement>(null);

  useEffect(() => { api<Project[]>("/api/projects").then(setRecent).catch(() => {}); }, []);
  const [showAll, setShowAll] = useState(false);
  const delProject = async (r: Project) => {
    if (!confirm(`Xóa dự án "${r.name}"?\n(Chuyển vào thư mục projects\\_da_xoa — vẫn khôi phục được)`)) return;
    try { await api(`/api/projects/${r.project}`, { method: "DELETE" }); setRecent((x) => x.filter((y) => y.project !== r.project)); }
    catch (e: any) { alert(e.message); }
  };
  // Phong cách mặc định + tự dựng khi thả video
  const [auto, setAuto] = useState(false);
  const [defTpl, setDefTpl] = useState("");
  useEffect(() => {
    api("/api/settings").then((st) => {
      setAuto(!!st.auto_build); setDefTpl(st.default_template || "");
      if (!initialTemplate && st.default_template && catalog?.templates?.[st.default_template]) setTemplate(st.default_template);
    }).catch(() => {});
  }, []);
  const saveDef = (fields: any) => api("/api/settings", { body: fields }).then((st) => { setAuto(!!st.auto_build); setDefTpl(st.default_template || ""); }).catch(() => {});
  const autoRef = useRef(false); autoRef.current = auto;

  // Thả NHIỀU file 1 lần: video lớn nhất = video quay thô; ảnh + video còn lại = tư liệu chèn vào (ưu tiên dùng trước ảnh tự tạo)
  const [extras, setExtras] = useState<{ n: number; note: string }>({ n: 0, note: "" });
  const [extraFiles, setExtraFiles] = useState<Array<{ name: string; type: "image" | "video"; url: string; thumb?: string }>>([]);

  const loadExtras = async (pid: string) => {
    try {
      const [imgs, vids] = await Promise.all([
        api<Array<{ name: string; url: string }>>(`/api/projects/${pid}/images`).catch(() => []),
        api<Array<{ name: string; url: string; thumb?: string }>>(`/api/projects/${pid}/videos`).catch(() => []),
      ]);
      const list: Array<{ name: string; type: "image" | "video"; url: string; thumb?: string }> = [
        ...(imgs || []).map((x) => ({ name: x.name, type: "image" as const, url: x.url })),
        ...(vids || []).map((x) => ({ name: x.name, type: "video" as const, url: x.url, thumb: x.thumb })),
      ];
      setExtraFiles(list);
      setExtras({ n: list.length, note: "" });
    } catch {
      //
    }
  };

  useEffect(() => {
    if (proj?.project) {
      loadExtras(proj.project);
    } else {
      setExtraFiles([]);
    }
  }, [proj?.project]);

  const removeExtra = async (item: { name: string; type: "image" | "video" }) => {
    if (!proj) return;
    if (!confirm(`Xóa tư liệu "${item.name}"?`)) return;
    try {
      await api(`/api/projects/${proj.project}/${item.type === "image" ? "images" : "videos"}/${encodeURIComponent(item.name)}`, { method: "DELETE" });
      await loadExtras(proj.project);
    } catch (e: any) {
      alert("Lỗi xóa: " + e.message);
    }
  };
  const isVid = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|mkv|mts|m4v|webm|avi)$/i.test(f.name);
  const isImg = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|gif)$/i.test(f.name);
  // file GHI ÂM (không có hình) -> chế độ Giọng đọc + hình minh họa phủ kín
  const isAud = (f: File) => f.type.startsWith("audio/") || /\.(mp3|m4a|wav|aac|ogg|opus|flac|wma)$/i.test(f.name);
  const uploadExtraFile = (pid: string, f: File, onProgress: (pct: number) => void): Promise<any> => {
    return new Promise((resolve, reject) => {
      const fd = new FormData();
      fd.append("file", f);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `/api/projects/${pid}/${isImg(f) ? "images" : "videos"}`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) {
          onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            resolve({ ok: true });
          }
        } else {
          reject(new Error(xhr.responseText || `Lỗi tải lên (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error("Lỗi kết nối khi tải file tư liệu"));
      xhr.send(fd);
    });
  };

  const addExtras = async (pid: string, fs: File[]) => {
    let n = 0;
    for (const [i, f] of fs.entries()) {
      setExtras((e) => ({ ...e, note: `Đang tải ${f.name} (0%) — ${i + 1}/${fs.length}` }));
      try {
        await uploadExtraFile(pid, f, (pct) => {
          setExtras((e) => ({ ...e, note: `Đang tải ${f.name} (${pct}%) — ${i + 1}/${fs.length}` }));
        });
        n++;
      } catch (e: any) {
        alert(`${f.name}: ${e.message}`);
      }
    }
    setExtras((e) => ({ n: e.n + n, note: "" }));
    await loadExtras(pid);
  };
  const uploadAll = (list: FileList | File[]) => {
    const all = Array.from(list);
    const fs = all.filter((f) => isVid(f) || isImg(f));
    const auds = all.filter(isAud);
    if (!fs.length && !auds.length) return;
    if (projRef.current) { addExtras(projRef.current.project, fs); return; }
    const vids = fs.filter(isVid);
    // có file ghi âm -> ghi âm là chính (video/ảnh kèm theo thành tư liệu chèn); không thì video lớn nhất là chính
    if (!vids.length && !auds.length) { alert("Hãy thả kèm 1 video quay thô hoặc 1 file ghi âm giọng đọc (ảnh sẽ được dùng để chèn vào)."); return; }
    const main = auds.length ? auds.reduce((a, b) => (b.size > a.size ? b : a)) : vids.reduce((a, b) => (b.size > a.size ? b : a));
    upload(main, fs.filter((f) => f !== main));
  };
  const createFromIdea = async () => {
    if (!ideaText.trim()) { alert("Vui lòng nhập ý tưởng video."); return; }
    setIdeaLoading(true);
    setIdeaStep("Đang viết kịch bản bằng AI...");
    try {
      const res = await api("/api/projects/from-idea", {
        method: "POST",
        body: {
          idea: ideaText,
          template: ideaTpl || template || "dao_tao_nang_dong",
          voice: ideaVoice,
          speed: 1.0,
          aspect: aspects[0] || "9:16"
        }
      });
      setProj(res); setJob(null); setExtras({ n: 0, note: "" });
      setIdeaStep("Đang tự động dựng video...");
      setTimeout(() => build(res), 50);
    } catch (e: any) {
      alert("Lỗi tạo video từ ý tưởng: " + e.message);
    } finally {
      setIdeaLoading(false);
      setIdeaStep("");
    }
  };

  const analyzeClipper = async () => {
    if (!clipperSource.trim()) {
      alert("Vui lòng dán link video (YouTube, Facebook, TikTok) hoặc đường dẫn file.");
      return;
    }
    setClipperLoading(true);
    setClipperStep("Đang tải & quét lời thoại bằng AI Whisper...");
    setClipperCandidates([]);
    try {
      const res = await api<{ ok: boolean; source_video: string; duration: number; candidates: any[] }>(
        "/api/clipper/analyze",
        { method: "POST", body: { source: clipperSource.trim(), max_clips: 4 } }
      );
      setClipperSourceFile(res.source_video);
      setClipperCandidates(res.candidates);
      setClipperStep("");
    } catch (e: any) {
      alert("Lỗi quét video: " + e.message);
      setClipperStep("");
    } finally {
      setClipperLoading(false);
    }
  };

  const uploadLongVideo = async (f: File) => {
    setClipperLoading(true);
    setClipperStep(`Đang tải lên ${f.name} & nhận diện các đoạn Viral...`);
    setClipperCandidates([]);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const res = await api<{ ok: boolean; source_video: string; duration: number; candidates: any[] }>(
        "/api/clipper/upload",
        { form: fd }
      );
      setClipperSourceFile(res.source_video);
      setClipperCandidates(res.candidates);
      setClipperStep("");
    } catch (e: any) {
      alert("Lỗi phân tích video: " + e.message);
      setClipperStep("");
    } finally {
      setClipperLoading(false);
    }
  };

  const createShortProject = async (cand: any) => {
    setClipperCreatingId(cand.id);
    try {
      const res = await api<{ project: string; name: string }>(
        "/api/clipper/create-project",
        {
          method: "POST",
          body: {
            source_video: clipperSourceFile,
            start: cand.start,
            end: cand.end,
            title: cand.title,
            template: template || "hinton_reels",
            aspect: "9:16"
          }
        }
      );
      setProj(res as any);
      setJob(null);
      setTimeout(() => build(res as any), 50);
    } catch (e: any) {
      alert("Lỗi tạo dự án video ngắn: " + e.message);
      setClipperCreatingId("");
    }
  };

  // --- HANDLERS TEST 1 FULL-CLIP STORYBOARD ---
  const TEST1_AUTOSAVE_KEY = "hinton_test1_autosave_v1";

  const initTest1Meta = async () => {
    try {
      const res = await api<any>("/api/test1/meta");
      if (res?.music_moods) setTest1MusicList(res.music_moods);
      if (res?.voices) setTest1VoicesList(res.voices);
      if (test1Scenes.length === 0) {
        let restored = false;
        try {
          const rawSaved = localStorage.getItem(TEST1_AUTOSAVE_KEY);
          if (rawSaved) {
            const sv = JSON.parse(rawSaved);
            if (Array.isArray(sv?.scenes) && sv.scenes.length > 0) {
              setTest1Scenes(sv.scenes);
              if (typeof sv.idea === "string") setTest1Idea(sv.idea);
              if (sv.num_scenes) setTest1NumScenes(Number(sv.num_scenes) || sv.scenes.length);
              if (sv.accent_color) setTest1Color(sv.accent_color);
              if (sv.aspect) setTest1Aspect(sv.aspect);
              if (sv.voice) setTest1Voice(sv.voice);
              if (sv.music_mood) setTest1Music(sv.music_mood);
              if (sv.fps) setTest1Fps(Number(sv.fps) || 24);
              if (typeof sv.active_proj === "string") setTest1ActiveProjName(sv.active_proj);
              restored = true;
            }
          }
        } catch { /* */ }
        if (!restored && res?.default_scenes) {
          setTest1Scenes(res.default_scenes);
        }
      }
    } catch (e) { /* */ }
  };

  const composeTest1ClipPreview = async (scenesArg?: typeof test1Scenes): Promise<string> => {
    const scList = scenesArg ?? test1Scenes;
    if (!scList || scList.length === 0) return "";
    const res = await api<any>("/api/test1/compose-clip", {
      method: "POST",
      body: {
        scenes: scList,
        accent_color: test1Color,
        aspect: test1Aspect,
      }
    });
    const html = res?.html || "";
    if (html) setTest1Html(html);
    return html;
  };

  const updateTest1Preview = async () => {
    try {
      await composeTest1ClipPreview();
    } catch (e: any) {
      console.error("Preview error:", e);
    }
  };

  useEffect(() => {
    if (creationMode !== "test1") return;
    if (test1Scenes.length === 0) {
      initTest1Meta();
      return;
    }
    try {
      localStorage.setItem(TEST1_AUTOSAVE_KEY, JSON.stringify({
        idea: test1Idea,
        num_scenes: test1NumScenes,
        scenes: test1Scenes,
        accent_color: test1Color,
        aspect: test1Aspect,
        voice: test1Voice,
        music_mood: test1Music,
        fps: test1Fps,
        active_proj: test1ActiveProjName,
      }));
    } catch { /* */ }
    const t = setTimeout(() => {
      updateTest1Preview();
    }, 320);
    return () => clearTimeout(t);
  }, [creationMode, test1Scenes, test1Color, test1Aspect, test1Idea, test1NumScenes, test1Voice, test1Music, test1Fps, test1ActiveProjName]);

  const generateTest1Storyboard = async () => {
    setTest1GenLoading(true);
    try {
      const res = await api<any>("/api/test1/storyboard", {
        method: "POST",
        body: { idea: test1Idea, num_scenes: test1NumScenes }
      });
      if (res?.scenes && res.scenes.length > 0) {
        if (test1VoiceRef.current) test1VoiceRef.current.pause();
        setTest1VoiceUrl("");
        setTest1VoiceSig("");
        setTest1CurMs(0);
        setTest1Scenes(res.scenes);
        setTest1ActiveIdx(0);
        await composeTest1ClipPreview(res.scenes);
        setTest1PreviewKey((k) => k + 1);
        setTest1Playing(true);
      }
    } catch (e: any) {
      alert("Lỗi tạo kịch bản phân cảnh: " + e.message);
    } finally {
      setTest1GenLoading(false);
    }
  };

  const updateTest1Scene = (idx: number, patch: Partial<(typeof test1Scenes)[number]>) => {
    setTest1Scenes((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const addTest1Scene = () => {
    const idx = test1Scenes.length + 1;
    const styles = ["ghost_kinetic", "chapter_editorial", "bento_grid", "orbital_pillars", "versus_split", "hyperframes_3d", "split_showcase", "quote_spotlight", "big_stat_counter", "browser_mockup", "cyber_viral"];
    setTest1Scenes((prev) => [
      ...prev,
      {
        id: `sc_${Date.now()}`,
        style: styles[(idx - 1) % styles.length],
        badge: `0${idx} · PHÂN CẢNH ${idx}`,
        title: `Ý CHÍNH PHÂN CẢNH ${idx}`,
        subtitle: "Mô tả ngắn gọn cho phân cảnh này",
        items: ["Điểm nổi bật 1", "Điểm nổi bật 2"],
        narration: `Đây là lời thoại cho phân cảnh thứ ${idx} trong video của bạn.`,
        duration: 5.5,
      }
    ]);
    setTest1ActiveIdx(test1Scenes.length);
  };

  const removeTest1Scene = (idx: number) => {
    if (test1Scenes.length <= 1) { alert("Clip cần ít nhất 1 phân cảnh."); return; }
    setTest1Scenes((prev) => prev.filter((_, i) => i !== idx));
    setTest1ActiveIdx((cur) => Math.max(0, cur >= idx ? cur - 1 : cur));
  };

  const jumpTest1PreviewScene = (idx: number) => {
    setTest1ActiveIdx(idx);
    const startSec = test1Scenes.slice(0, idx).reduce((acc, s) => acc + Math.max(2, Number(s.duration) || 5), 0);
    try {
      const win = test1IframeRef.current?.contentWindow as any;
      if (win && win.__jumpScene) win.__jumpScene(idx);
      syncTest1AudioElements(test1Playing, startSec);
    } catch { /* */ }
  };

  const prevTest1MsRef = useRef(0);
  const toggleTest1PlayRef = useRef<() => void>(() => {});
  const scrubTest1Ref = useRef<(ms: number) => void>(() => {});
  const test1ModeRef = useRef(creationMode);
  test1ModeRef.current = creationMode;

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e?.data?.type === "test1-toggle-req") {
        toggleTest1PlayRef.current();
        return;
      }
      if (e?.data?.type === "test1-player") {
        const nextMs = Number(e.data.currentMs) || 0;
        const isLoopRestart = prevTest1MsRef.current - nextMs > 2000;
        prevTest1MsRef.current = nextMs;
        setTest1CurMs(nextMs);
        setTest1TotMs(Math.max(1000, Number(e.data.totalMs) || 30000));
        setTest1Playing(Boolean(e.data.playing));
        if (isLoopRestart && test1VoiceRef.current && test1VoiceRef.current.src) {
          try {
            test1VoiceRef.current.currentTime = nextMs / 1000;
            if (e.data.playing && !test1VoiceRef.current.muted) {
              test1VoiceRef.current.play().catch(() => {});
            }
          } catch { /* */ }
        }
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (watchClipRef.current) return;
      if (test1ModeRef.current !== "test1") return;
      const tgt = (document.activeElement as HTMLElement | null) || (e.target as HTMLElement | null);
      const tag = tgt?.tagName || "";
      const itype = (tgt as HTMLInputElement | null)?.type || "";
      if (tag === "VIDEO" || tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && itype !== "range" && itype !== "button" && itype !== "checkbox")) {
        if (e.code === "Escape") setWatchClipModal(null);
        return;
      }
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        if (tgt && (tag === "BUTTON" || tag === "INPUT" || tag === "A") && typeof tgt.blur === "function") tgt.blur();
        if (!e.repeat) toggleTest1PlayRef.current();
      } else if (e.code === "Escape") {
        setWatchClipModal(null);
        setTest1Fullscreen(false);
      } else if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
        if (tag === "INPUT" && itype === "range") return;
        e.preventDefault();
        const win = test1IframeRef.current?.contentWindow as any;
        const cur = win?.__getCurrentMs ? Number(win.__getCurrentMs()) : prevTest1MsRef.current;
        scrubTest1Ref.current(Math.max(0, cur + (e.code === "ArrowRight" ? 3000 : -3000)));
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (watchClipRef.current) return;
      if (test1ModeRef.current !== "test1") return;
      const tgt = (document.activeElement as HTMLElement | null) || (e.target as HTMLElement | null);
      const tag = tgt?.tagName || "";
      const itype = (tgt as HTMLInputElement | null)?.type || "";
      if (tag === "VIDEO" || tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && itype !== "range" && itype !== "button" && itype !== "checkbox")) {
        return;
      }
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onFs = () => {
      setTest1Fullscreen(Boolean(document.fullscreenElement && test1PlayerWrapRef.current && document.fullscreenElement === test1PlayerWrapRef.current));
    };
    window.addEventListener("message", onMsg);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("message", onMsg);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);

  const curTest1AudioSig = () => JSON.stringify({ v: test1Voice, n: test1Scenes.map((s) => s.narration || "") });

  const syncTest1AudioElements = (shouldPlay: boolean, seekSec?: number) => {
    const muted = test1AudioMuted || creationMode !== "test1";
    const va = test1VoiceRef.current;
    const ma = test1MusicRef.current;
    if (va && test1VoiceUrl) {
      if (typeof seekSec === "number" && isFinite(seekSec)) {
        try { va.currentTime = Math.min(va.duration || 9999, Math.max(0, seekSec)); } catch { /* */ }
      }
      va.muted = muted;
      if (shouldPlay && !muted) va.play().catch(() => {});
      else va.pause();
    } else if (va) {
      va.pause();
    }
    if (ma && test1Music !== "none") {
      ma.volume = test1VoiceUrl ? 0.18 : 0.40;
      ma.muted = muted;
      if (shouldPlay && !muted) ma.play().catch(() => {});
      else ma.pause();
    } else if (ma) {
      ma.pause();
    }
  };

  useEffect(() => {
    if (creationMode !== "test1") {
      syncTest1AudioElements(false);
      return;
    }
    syncTest1AudioElements(test1Playing);
    const va = test1VoiceRef.current;
    const hasSyncedVoice = Boolean(test1VoiceUrl && test1VoiceSig === curTest1AudioSig() && va);
    try {
      const win = test1IframeRef.current?.contentWindow as any;
      if (win && win.__setExternalClock) {
        win.__setExternalClock(hasSyncedVoice && !test1AudioMuted);
      }
    } catch { /* */ }
    if (!hasSyncedVoice || !test1Playing || test1AudioMuted) return;

    let raf = 0;
    const pump = () => {
      const a = test1VoiceRef.current;
      const w = test1IframeRef.current?.contentWindow as any;
      if (a && w && w.__seekTo && !a.paused) {
        const ms = (a.currentTime || 0) * 1000;
        w.__seekTo(ms);
        setTest1CurMs(ms);
      }
      raf = requestAnimationFrame(pump);
    };
    raf = requestAnimationFrame(pump);
    return () => cancelAnimationFrame(raf);
  }, [creationMode, test1Playing, test1AudioMuted, test1Music, test1VoiceUrl, test1Html]);

  const loadAndPlayTest1Voice = async () => {
    if (test1Voice === "none") {
      setTest1AudioMuted((m) => !m);
      return;
    }
    const sig = curTest1AudioSig();
    if (test1VoiceUrl && test1VoiceSig === sig) {
      setTest1AudioMuted(false);
      syncTest1AudioElements(true, test1CurMs / 1000);
      return;
    }
    setTest1VoiceLoading(true);
    try {
      const res = await api<any>("/api/test1/tts-preview", {
        method: "POST",
        body: { scenes: test1Scenes, voice: test1Voice, speed: 1.0 }
      });
      const syncedScenes = test1Scenes.map((sc, i) => ({
        ...sc,
        duration: res?.durations?.[i] ?? sc.duration,
        word_times: res?.word_timings?.[i] ?? (sc as any).word_times,
      }));
      setTest1Scenes(syncedScenes);
      await composeTest1ClipPreview(syncedScenes);
      if (res?.audio_url) {
        setTest1VoiceUrl(res.audio_url);
        setTest1VoiceSig(sig);
        setTest1AudioMuted(false);
        setTest1Playing(true);
        setTimeout(() => {
          try {
            const win = test1IframeRef.current?.contentWindow as any;
            if (win && win.__setExternalClock) win.__setExternalClock(true);
            if (win && win.__scrubTo) win.__scrubTo(0);
            syncTest1AudioElements(true, 0);
          } catch { /* */ }
        }, 180);
      }
    } catch (e: any) {
      alert("Lỗi tạo âm thanh xem trước: " + e.message);
    } finally {
      setTest1VoiceLoading(false);
    }
  };

  const toggleTest1Play = () => {
    try {
      const win = test1IframeRef.current?.contentWindow as any;
      if (win && win.__togglePlay) {
        const nowPlay = Boolean(win.__togglePlay());
        setTest1Playing(nowPlay);
        syncTest1AudioElements(nowPlay);
      }
    } catch { /* */ }
  };
  toggleTest1PlayRef.current = toggleTest1Play;

  const scrubTest1Preview = (ms: number) => {
    setTest1CurMs(ms);
    try {
      const win = test1IframeRef.current?.contentWindow as any;
      if (win && win.__scrubTo) win.__scrubTo(ms);
      syncTest1AudioElements(test1Playing, ms / 1000);
    } catch { /* */ }
  };
  scrubTest1Ref.current = scrubTest1Preview;

  const toggleTest1Fullscreen = async () => {
    const el = test1PlayerWrapRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        setTest1Fullscreen((v) => !v);
      }
    } catch {
      setTest1Fullscreen((v) => !v);
    }
  };

  const fmtMsClock = (ms: number) => {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const loadTest1Renders = async () => {
    try {
      const res = await api<any>("/api/test1/renders");
      if (res && res.renders) setTest1Renders(res.renders);
      if (Array.isArray(res?.clips)) setTest1ClipsList(res.clips);
      if (Array.isArray(res?.projects)) setTest1ProjectsList(res.projects);
      if (res?.clips_dir || res?.dir) setTest1Dir(res.clips_dir || res.dir);
      if (res?.projects_dir) setTest1ProjectsDir(res.projects_dir);
    } catch (e) { /* */ }
  };

  const deleteTest1Render = async (filename: string) => {
    try {
      await api(`/api/test1/renders/${encodeURIComponent(filename)}`, { method: "DELETE" });
      loadTest1Renders();
    } catch (e: any) {
      alert("Lỗi xóa video: " + e.message);
    }
  };

  const renderTest1Video = async () => {
    if (!test1Scenes.length) { alert("Chưa có phân cảnh nào để render."); return; }
    setTest1Playing(false);
    syncTest1AudioElements(false);
    setTest1Rendering(true);
    setTest1JobInfo({ progress: 2, message: "Đang khởi tạo tiến trình dựng clip dài..." });
    try {
      const { job_id } = await api<any>("/api/test1/render-clip", {
        method: "POST",
        body: {
          scenes: test1Scenes,
          accent_color: test1Color,
          aspect: test1Aspect,
          voice: test1Voice,
          speed: 1.0,
          music_mood: test1Music,
          fps: test1Fps,
        }
      });
      while (true) {
        await new Promise((r) => setTimeout(r, 750));
        const st = await api<any>(`/api/test1/job/${job_id}`);
        setTest1JobInfo({ progress: st.progress || 0, message: st.message || "Đang xử lý..." });
        if (st.status === "done") {
          const r = st.result;
          setTest1ActiveProjName(r.filename || "");
          alert(`🎉 Đã xuất clip hoàn chỉnh: ${r.filename}\nThời lượng: ${r.duration}s (${r.scenes_count} phân cảnh) · Dung lượng: ${r.size_mb} MB`);
          loadTest1Renders();
          break;
        }
        if (st.status === "error") {
          throw new Error(st.error || st.message || "Render thất bại");
        }
      }
    } catch (e: any) {
      alert("Lỗi render clip: " + e.message);
    } finally {
      setTest1Rendering(false);
    }
  };

  const saveTest1Draft = async () => {
    try {
      const res = await api<any>("/api/test1/projects/save", {
        method: "POST",
        body: {
          scenes: test1Scenes,
          accent_color: test1Color,
          aspect: test1Aspect,
          voice: test1Voice,
          speed: 1.0,
          music_mood: test1Music,
          fps: test1Fps,
        }
      });
      if (res?.name) setTest1ActiveProjName(res.name);
      loadTest1Renders();
    } catch (e: any) {
      alert("Lỗi lưu dự án test 1: " + e.message);
    }
  };

  const loadTest1ProjectData = async (projData: any, projName?: string) => {
    if (!projData) return;
    if (test1VoiceRef.current) test1VoiceRef.current.pause();
    setTest1VoiceUrl("");
    setTest1VoiceSig("");
    setTest1CurMs(0);
    if (Array.isArray(projData.scenes) && projData.scenes.length) setTest1Scenes(projData.scenes);
    if (projData.accent_color) setTest1Color(projData.accent_color);
    if (projData.aspect) setTest1Aspect(projData.aspect);
    if (projData.voice) setTest1Voice(projData.voice);
    if (projData.music_mood) setTest1Music(projData.music_mood);
    if (projData.fps) setTest1Fps(Number(projData.fps) || 24);
    if (projName !== undefined) setTest1ActiveProjName(projName);
    setTest1ActiveIdx(0);
    if (Array.isArray(projData.scenes) && projData.scenes.length) {
      try {
        await composeTest1ClipPreview(projData.scenes);
      } catch { /* */ }
    }
    setTest1PreviewKey((k) => k + 1);
    setTest1Playing(true);
  };

  const createNewTest1Project = async () => {
    setTest1Idea("");
    setTest1ActiveProjName("");
    try {
      const res = await api<any>("/api/test1/meta");
      if (res?.default_scenes?.length) {
        await loadTest1ProjectData({ scenes: res.default_scenes, accent_color: "#00E5FF", aspect: "9:16", voice: "vi_female", music_mood: "nang_dong", fps: 24 }, "");
      }
    } catch { /* */ }
  };

  const openTest1Folder = async (target: "clips" | "projects" = "clips") => {
    try {
      const res = await api<any>(`/api/test1/open-folder?target=${target}`, { method: "POST" });
      if (res?.path) {
        if (target === "projects") setTest1ProjectsDir(res.path);
        else setTest1Dir(res.path);
      }
    } catch (e: any) {
      alert("Lỗi mở thư mục: " + e.message);
    }
  };

  // --- HANDLERS TEST 2 ENGINE (ĐỘC LẬP HOÀN TOÀN) ---
  const initTest2Meta = async () => {
    try {
      const res = await api<any>("/api/test2/meta");
      if (res?.default_scenes && test2Scenes.length === 0) {
        setTest2Scenes(res.default_scenes);
      }
      if (res?.music_moods) setTest2MusicList(res.music_moods);
      if (res?.voices) setTest2VoicesList(res.voices);
    } catch { /* */ }
  };

  const composeTest2ClipPreview = async (scenesArg?: typeof test2Scenes): Promise<string> => {
    const scList = scenesArg ?? test2Scenes;
    if (!scList || scList.length === 0) return "";
    const res = await api<any>("/api/test2/compose-clip", {
      method: "POST",
      body: {
        scenes: scList,
        accent_color: test2Color,
        palette: test2Palette,
        aspect: test2Aspect,
      }
    });
    const html = res?.html || "";
    if (html) setTest2ClipHtml(html);
    return html;
  };

  const composeTest2Html = async (overrides?: {
    template?: string;
    title?: string;
    subtitle?: string;
    badge?: string;
    items?: string;
    accent_color?: string;
    anim_style?: string;
    aspect?: string;
    duration?: number;
  }): Promise<string> => {
    const rawItems = overrides?.items ?? test2Items;
    const lines = rawItems.split("\n").map((s) => s.trim()).filter(Boolean);
    const res = await api<any>("/api/test2/compose", {
      method: "POST",
      body: {
        template: overrides?.template ?? test2Tpl,
        title: overrides?.title ?? test2Title,
        subtitle: overrides?.subtitle ?? test2Sub,
        badge: overrides?.badge ?? test2Badge,
        items: lines,
        accent_color: overrides?.accent_color ?? test2Color,
        palette: test2Palette,
        anim_style: overrides?.anim_style ?? test2Anim,
        aspect: overrides?.aspect ?? test2Aspect,
        duration: overrides?.duration ?? test2Duration,
      }
    });
    const html = res?.html || "";
    if (html) setTest2Html(html);
    return html;
  };

  const updateTest2Preview = async (overrideTpl?: string) => {
    try {
      if (test2SubMode === "clip") {
        await composeTest2ClipPreview();
      } else {
        await composeTest2Html(overrideTpl ? { template: overrideTpl } : undefined);
      }
    } catch (e: any) {
      console.error("Test 2 preview error:", e);
    }
  };

  useEffect(() => {
    if (creationMode !== "test2") return;
    if (test2SubMode === "clip") {
      if (test2Scenes.length === 0) {
        initTest2Meta();
        return;
      }
      const t = setTimeout(() => {
        composeTest2ClipPreview().catch((e) => console.error("Test 2 clip preview error:", e));
      }, 300);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      composeTest2Html().catch((e) => console.error("Test 2 single preview error:", e));
    }, 220);
    return () => clearTimeout(t);
  }, [creationMode, test2SubMode, test2Scenes, test2Tpl, test2Title, test2Sub, test2Badge, test2Items, test2Color, test2Palette, test2Anim, test2Aspect, test2Duration]);

  const generateTest2Storyboard = async () => {
    setTest2GenLoading(true);
    try {
      const res = await api<any>("/api/test2/storyboard", {
        method: "POST",
        body: { idea: test2Idea, num_scenes: test2NumScenes }
      });
      if (res?.scenes && res.scenes.length > 0) {
        setTest2Scenes(res.scenes);
        setTest2ActiveIdx(0);
        setTest2VoiceUrl("");
        setTest2VoiceSig("");
        setTest2PreviewKey((k) => k + 1);
      }
    } catch (e: any) {
      alert("Lỗi tạo kịch bản test 2: " + e.message);
    } finally {
      setTest2GenLoading(false);
    }
  };

  const updateTest2Scene = (idx: number, patch: Partial<(typeof test2Scenes)[number]>) => {
    setTest2Scenes((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const addTest2Scene = () => {
    const idx = test2Scenes.length + 1;
    const tpls = ["agent_harness_flow", "groq_speed_counter", "cloudflare_edge_card", "viral_code_terminal", "cyber_bento_metrics"];
    const anims = ["kinetic_pop", "whip_slide", "flip_3d", "glitch_cyber", "type_stream"];
    setTest2Scenes((prev) => [
      ...prev,
      {
        id: `t2sc_${Date.now()}`,
        template: tpls[(idx - 1) % tpls.length],
        anim_style: anims[(idx - 1) % anims.length],
        badge: `0${idx} · BƯỚC ${idx}`,
        title: `PHÂN CẢNH CÔNG NGHỆ ${idx}`,
        subtitle: "Triển khai tự động với tốc độ siêu việt trên hạ tầng Agentic",
        items: ["Kết nối MCP thời gian thực", "Hiệu năng vượt trội x10"],
        narration: `Đây là lời thoại cho phân cảnh thứ ${idx} trong video hoàn chỉnh của chế độ test 2.`,
        duration: 5.5,
      }
    ]);
    setTest2ActiveIdx(test2Scenes.length);
  };

  const removeTest2Scene = (idx: number) => {
    if (test2Scenes.length <= 1) { alert("Clip cần ít nhất 1 phân cảnh."); return; }
    setTest2Scenes((prev) => prev.filter((_, i) => i !== idx));
    setTest2ActiveIdx((cur) => Math.max(0, cur >= idx ? cur - 1 : cur));
  };

  const curTest2AudioSig = () => JSON.stringify({ v: test2Voice, n: test2Scenes.map((s) => s.narration || "") });

  const syncTest2AudioElements = (shouldPlay: boolean, seekSec?: number) => {
    const muted = test2AudioMuted || creationMode !== "test2" || test2SubMode !== "clip";
    const va = test2VoiceRef.current;
    const ma = test2MusicRef.current;
    if (va && test2VoiceUrl) {
      if (typeof seekSec === "number" && isFinite(seekSec)) {
        try { va.currentTime = Math.min(va.duration || 9999, Math.max(0, seekSec)); } catch { /* */ }
      }
      va.muted = muted;
      if (shouldPlay && !muted) va.play().catch(() => {});
      else va.pause();
    } else if (va) {
      va.pause();
    }
    if (ma && test2Music !== "none") {
      ma.volume = test2VoiceUrl ? 0.18 : 0.40;
      ma.muted = muted;
      if (shouldPlay && !muted) ma.play().catch(() => {});
      else ma.pause();
    } else if (ma) {
      ma.pause();
    }
  };

  const jumpTest2PreviewScene = (idx: number) => {
    setTest2ActiveIdx(idx);
    const startSec = test2Scenes.slice(0, idx).reduce((acc, s) => acc + Math.max(2, Number(s.duration) || 5), 0);
    try {
      const win = test2IframeRef.current?.contentWindow as any;
      if (win && win.__jumpScene) win.__jumpScene(idx);
      syncTest2AudioElements(test2Playing, startSec);
    } catch { /* */ }
  };

  const prevTest2MsRef = useRef(0);
  const toggleTest2PlayRef = useRef<() => void>(() => {});
  const scrubTest2Ref = useRef<(ms: number) => void>(() => {});
  const test2ModeRef = useRef(creationMode);
  const test2SubModeRef = useRef(test2SubMode);
  const watchClipRef = useRef<{ title: string; url: string } | null>(null);
  const watchVideoRef = useRef<HTMLVideoElement>(null);
  watchClipRef.current = watchClipModal;
  test2ModeRef.current = creationMode;
  test2SubModeRef.current = test2SubMode;

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e?.data?.type === "test2-toggle-req") {
        toggleTest2PlayRef.current();
        return;
      }
      if (e?.data?.type === "test2-player") {
        const nextMs = Number(e.data.currentMs) || 0;
        const isLoopRestart = prevTest2MsRef.current - nextMs > 2000;
        prevTest2MsRef.current = nextMs;
        setTest2CurMs(nextMs);
        setTest2TotMs(Math.max(1000, Number(e.data.totalMs) || 28000));
        setTest2Playing(Boolean(e.data.playing));
        if (isLoopRestart && test2VoiceRef.current && test2VoiceRef.current.src) {
          try {
            test2VoiceRef.current.currentTime = nextMs / 1000;
            if (e.data.playing && !test2VoiceRef.current.muted) {
              test2VoiceRef.current.play().catch(() => {});
            }
          } catch { /* */ }
        }
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (watchClipRef.current) return;
      if (test2ModeRef.current !== "test2" || test2SubModeRef.current !== "clip") return;
      const tgt = (document.activeElement as HTMLElement | null) || (e.target as HTMLElement | null);
      const tag = tgt?.tagName || "";
      const itype = (tgt as HTMLInputElement | null)?.type || "";
      if (tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && itype !== "range" && itype !== "button" && itype !== "checkbox")) {
        return;
      }
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        if (tgt && (tag === "BUTTON" || tag === "INPUT" || tag === "A") && typeof tgt.blur === "function") tgt.blur();
        if (!e.repeat) toggleTest2PlayRef.current();
      } else if (e.code === "Escape") {
        setTest2Fullscreen(false);
      } else if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
        if (tag === "INPUT" && itype === "range") return;
        e.preventDefault();
        const win = test2IframeRef.current?.contentWindow as any;
        const cur = win?.__getCurrentMs ? Number(win.__getCurrentMs()) : prevTest2MsRef.current;
        scrubTest2Ref.current(Math.max(0, cur + (e.code === "ArrowRight" ? 3000 : -3000)));
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (watchClipRef.current) {
        if (e.code === "Space" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (test2ModeRef.current !== "test2" || test2SubModeRef.current !== "clip") return;
      const tgt = (document.activeElement as HTMLElement | null) || (e.target as HTMLElement | null);
      const tag = tgt?.tagName || "";
      const itype = (tgt as HTMLInputElement | null)?.type || "";
      if (tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && itype !== "range" && itype !== "button" && itype !== "checkbox")) {
        return;
      }
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onFs = () => {
      setTest2Fullscreen(Boolean(document.fullscreenElement && test2PlayerWrapRef.current && document.fullscreenElement === test2PlayerWrapRef.current));
    };
    const onWatchKey = (e: KeyboardEvent) => {
      if (!watchClipRef.current) return;
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        const ae = document.activeElement as HTMLElement | null;
        if (ae && typeof ae.blur === "function") ae.blur();
        if (e.repeat) return;
        const v = watchVideoRef.current;
        if (v) {
          if (v.paused) v.play().catch(() => {});
          else v.pause();
        }
      } else if (e.code === "Escape") {
        e.preventDefault();
        setWatchClipModal(null);
      }
    };
    window.addEventListener("message", onMsg);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keydown", onWatchKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("message", onMsg);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keydown", onWatchKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);

  useEffect(() => {
    setTest1Fullscreen(false);
    setTest2Fullscreen(false);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, [creationMode, test2SubMode]);

  useEffect(() => {
    if (creationMode !== "test2" || test2SubMode !== "clip") {
      syncTest2AudioElements(false);
      return;
    }
    syncTest2AudioElements(test2Playing);
    const va = test2VoiceRef.current;
    const hasSyncedVoice = Boolean(test2VoiceUrl && test2VoiceSig === curTest2AudioSig() && va);
    try {
      const win = test2IframeRef.current?.contentWindow as any;
      if (win && win.__setExternalClock) {
        win.__setExternalClock(hasSyncedVoice && !test2AudioMuted);
      }
    } catch { /* */ }
    if (!hasSyncedVoice || !test2Playing || test2AudioMuted) return;

    let raf = 0;
    const pump = () => {
      const a = test2VoiceRef.current;
      const w = test2IframeRef.current?.contentWindow as any;
      if (a && w && w.__seekTo && !a.paused) {
        const ms = (a.currentTime || 0) * 1000;
        w.__seekTo(ms);
        setTest2CurMs(ms);
      }
      raf = requestAnimationFrame(pump);
    };
    raf = requestAnimationFrame(pump);
    return () => cancelAnimationFrame(raf);
  }, [creationMode, test2SubMode, test2Playing, test2AudioMuted, test2Music, test2VoiceUrl, test2ClipHtml]);

  const loadAndPlayTest2Voice = async () => {
    if (test2Voice === "none") {
      setTest2AudioMuted((m) => !m);
      return;
    }
    const sig = curTest2AudioSig();
    if (test2VoiceUrl && test2VoiceSig === sig) {
      setTest2AudioMuted(false);
      syncTest2AudioElements(true, test2CurMs / 1000);
      return;
    }
    setTest2VoiceLoading(true);
    try {
      const res = await api<any>("/api/test2/tts-preview", {
        method: "POST",
        body: { scenes: test2Scenes, voice: test2Voice, speed: 1.0 }
      });
      const syncedScenes = test2Scenes.map((sc, i) => ({
        ...sc,
        duration: res?.durations?.[i] ?? sc.duration,
        word_times: res?.word_timings?.[i] ?? sc.word_times,
      }));
      setTest2Scenes(syncedScenes);
      await composeTest2ClipPreview(syncedScenes);
      if (res?.audio_url) {
        setTest2VoiceUrl(res.audio_url);
        setTest2VoiceSig(sig);
        setTest2AudioMuted(false);
        setTest2Playing(true);
        setTimeout(() => {
          try {
            const win = test2IframeRef.current?.contentWindow as any;
            if (win && win.__setExternalClock) win.__setExternalClock(true);
            if (win && win.__scrubTo) win.__scrubTo(0);
            syncTest2AudioElements(true, 0);
          } catch { /* */ }
        }, 180);
      }
    } catch (e: any) {
      alert("Lỗi tạo giọng đọc xem trước test 2: " + e.message);
    } finally {
      setTest2VoiceLoading(false);
    }
  };

  const toggleTest2Play = () => {
    try {
      const win = test2IframeRef.current?.contentWindow as any;
      if (win && win.__togglePlay) {
        const nowPlay = Boolean(win.__togglePlay());
        setTest2Playing(nowPlay);
        syncTest2AudioElements(nowPlay);
      }
    } catch { /* */ }
  };
  toggleTest2PlayRef.current = toggleTest2Play;

  const scrubTest2Preview = (ms: number) => {
    setTest2CurMs(ms);
    try {
      const win = test2IframeRef.current?.contentWindow as any;
      if (win && win.__scrubTo) win.__scrubTo(ms);
      syncTest2AudioElements(test2Playing, ms / 1000);
    } catch { /* */ }
  };
  scrubTest2Ref.current = scrubTest2Preview;

  const toggleTest2Fullscreen = async () => {
    const el = test2PlayerWrapRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        setTest2Fullscreen((v) => !v);
      }
    } catch {
      setTest2Fullscreen((v) => !v);
    }
  };

  const loadTest2Renders = async () => {
    try {
      const res = await api<any>("/api/test2/renders");
      if (res && res.renders) setTest2Renders(res.renders);
      if (res && res.dir) setTest2Dir(res.dir);
      if (res && res.projects_dir) setTest2ProjectsDir(res.projects_dir);
    } catch (e: any) {
      console.error("Load test 2 renders error:", e);
    }
  };

  const renderTest2ClipVideo = async () => {
    if (!test2Scenes.length) { alert("Chưa có phân cảnh nào để render."); return; }
    setTest2Playing(false);
    syncTest2AudioElements(false);
    setTest2Rendering(true);
    setTest2JobInfo({ progress: 2, message: "Đang khởi tạo tiến trình dựng clip dài test 2..." });
    try {
      const { job_id } = await api<any>("/api/test2/render-clip", {
        method: "POST",
        body: {
          scenes: test2Scenes,
          accent_color: test2Color,
          palette: test2Palette,
          aspect: test2Aspect,
          voice: test2Voice,
          speed: 1.0,
          music_mood: test2Music,
          fps: test2Fps,
        }
      });
      while (true) {
        await new Promise((r) => setTimeout(r, 750));
        const st = await api<any>(`/api/test2/job/${job_id}`);
        setTest2JobInfo({ progress: st.progress || 0, message: st.message || "Đang xử lý..." });
        if (st.status === "done") {
          const r = st.result;
          alert(`🎉 Đã xuất clip hoàn chỉnh test 2: ${r.filename}\nThời lượng: ${r.duration}s (${r.scenes_count} phân cảnh) · Dung lượng: ${r.size_mb} MB`);
          loadTest2Renders();
          break;
        }
        if (st.status === "error") {
          throw new Error(st.error || st.message || "Render thất bại");
        }
      }
    } catch (e: any) {
      alert("Lỗi render clip test 2: " + e.message);
    } finally {
      setTest2Rendering(false);
    }
  };

  const saveTest2Draft = async () => {
    try {
      const res = await api<any>("/api/test2/projects/save", {
        method: "POST",
        body: {
          scenes: test2Scenes,
          accent_color: test2Color,
          palette: test2Palette,
          aspect: test2Aspect,
          voice: test2Voice,
          speed: 1.0,
          music_mood: test2Music,
          fps: test2Fps,
        }
      });
      if (res?.name) setTest2ActiveProjName(res.name);
      loadTest2Renders();
    } catch (e: any) {
      alert("Lỗi lưu dự án test 2: " + e.message);
    }
  };

  const loadTest2ProjectData = (projData: any, projName?: string) => {
    if (!projData) return;
    setTest2SubMode("clip");
    if (Array.isArray(projData.scenes) && projData.scenes.length) setTest2Scenes(projData.scenes);
    if (projData.accent_color) setTest2Color(projData.accent_color);
    if (projData.palette) setTest2Palette(projData.palette);
    if (projData.aspect) setTest2Aspect(projData.aspect);
    if (projData.voice) setTest2Voice(projData.voice);
    if (projData.music_mood) setTest2Music(projData.music_mood);
    if (projData.fps) setTest2Fps(Number(projData.fps) || 24);
    setTest2ActiveProjName(projName || "");
    setTest2ActiveIdx(0);
    setTest2VoiceUrl("");
    setTest2VoiceSig("");
    setTest2PreviewKey((k) => k + 1);
  };

  const createNewTest2Project = async () => {
    setTest2ActiveProjName("");
    setTest2Idea("");
    setTest2VoiceUrl("");
    setTest2VoiceSig("");
    setTest2ActiveIdx(0);
    try {
      const res = await api<any>("/api/test2/meta");
      if (res?.default_scenes?.length) setTest2Scenes(res.default_scenes);
    } catch { /* */ }
    setTest2PreviewKey((k) => k + 1);
  };

  const renderTest2Video = async () => {
    setTest2Rendering(true);
    try {
      const html = await composeTest2Html();
      const res = await api<any>("/api/test2/render", {
        method: "POST",
        body: {
          html: html || test2Html,
          aspect: test2Aspect,
          duration: test2Duration,
          fps: 30
        }
      });
      alert(`🎉 Render video test 2 thành công: ${res.filename} (${res.size_mb} MB)`);
      loadTest2Renders();
    } catch (e: any) {
      alert("Lỗi render test 2: " + e.message);
    } finally {
      setTest2Rendering(false);
    }
  };

  const openTest2Folder = async (kind: "clips" | "projects" = "clips") => {
    try {
      const res = await api<any>(`/api/test2/open-folder?kind=${kind}`, { method: "POST" });
      if (res?.path) {
        if (kind === "projects") setTest2ProjectsDir(res.path);
        else setTest2Dir(res.path);
      }
    } catch (e: any) {
      alert("Lỗi mở thư mục test 2: " + e.message);
    }
  };

  const deleteTest2Render = async (filename: string) => {
    if (!confirm(`Bạn có chắc muốn xóa mục ${filename} không?`)) return;
    try {
      await api(`/api/test2/renders/${encodeURIComponent(filename)}`, { method: "DELETE" });
      loadTest2Renders();
    } catch (e: any) {
      alert("Lỗi xóa file: " + e.message);
    }
  };

  const createFromScript = async () => {
    if (!scriptText.trim()) { alert("Vui lòng nhập nội dung kịch bản."); return; }
    setScriptLoading(true);
    try {
      const res = await api("/api/projects/from-script", {
        method: "POST",
        body: { text: scriptText, voice: scriptVoice, speed: 1.0, title: scriptTitle }
      });
      setProj(res); setJob(null); setExtras({ n: 0, note: "" });
      setTimeout(() => build(res), 50);
    } catch (e: any) {
      alert("Lỗi tạo dự án từ kịch bản: " + e.message);
    } finally {
      setScriptLoading(false);
    }
  };

  const upload = (f: File, rest: File[] = []) => {
    const fd = new FormData(); fd.append("file", f);
    const x = new XMLHttpRequest();
    x.open("POST", "/api/upload");
    x.upload.onprogress = (e) => e.lengthComputable && setUp(e.loaded / e.total);
    x.onload = () => {
      setUp(null);
      let r: any = {}; try { r = JSON.parse(x.responseText); } catch { /* */ }
      if (x.status !== 200) {
        let errorMsg = "Không tải được video.";
        if (x.status === 0) {
          errorMsg = "Mất kết nối tới máy chủ khi tải file (file có thể quá lớn hoặc tiến trình app bị đóng). Vui lòng thử lại.";
        } else if (r && r.detail) {
          errorMsg = Array.isArray(r.detail)
            ? r.detail.map((d: any) => d.msg || JSON.stringify(d)).join("\n")
            : typeof r.detail === "string"
              ? r.detail
              : JSON.stringify(r.detail);
        } else if (x.responseText) {
          errorMsg = x.responseText;
        }
        alert(errorMsg);
        return;
      }
      setProj(r); setJob(null); setExtras({ n: 0, note: "" });
      const go = () => { if (autoRef.current) setTimeout(() => build(r), 50); }; // ⚡ thả video là tự dựng
      if (rest.length) addExtras(r.project, rest).then(go); else go();
    };
    x.onerror = () => { setUp(null); alert("Mất kết nối tới app (Vui lòng kiểm tra cửa sổ chạy Hinton Edit)."); };
    setUp(0); x.send(fd);
  };

  // theo dõi tiến trình dựng (dùng chung: vừa bấm Dựng / tự dựng khi thả video / mở lại dự án đang dựng dở)
  const pollRef = useRef<any>(null);
  const jobCard = useRef<HTMLElement>(null);
  const follow = (pid: string) => {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const s = await api(`/api/projects/${pid}/job/analyze`);
        setJob(s);
        if (["xong", "loi", "huy"].includes(s.status)) { clearInterval(pollRef.current); if (s.status === "xong") setTimeout(() => open(pid), 500); }
      } catch { /* */ }
    }, 1000);
    setTimeout(() => jobCard.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  };
  useEffect(() => () => clearInterval(pollRef.current), []);
  // chọn lại 1 dự án đang dựng dở -> hiện luôn tiến trình
  useEffect(() => {
    if (!proj) return;
    api(`/api/projects/${proj.project}/job/analyze`).then((s) => { if (s?.status === "dang_chay") { setJob(s); follow(proj.project); } }).catch(() => {});
  }, [proj?.project]);
  // HỎI TRƯỚC KHI DỰNG: giữ nguyên hay rút gọn nội dung chính, có tự chèn ảnh minh họa không
  const [ask, setAsk] = useState<{ p: Project; mode: "keep" | "condense"; target: string; images: boolean } | null>(null);
  const build = (pp?: Project) => {
    const p = pp || projRef.current;
    if (!p) return;
    const long = (p.info?.duration || 0) > 120;
    setAsk({ p, mode: long ? "condense" : "keep", target: "auto", images: true });
  };
  const doBuild = async (proj: Project, choice: { mode: string; target: string; images: boolean }) => {
    setAsk(null);
    const outputs = aspects.map((a) => ({ aspect: a, fill }));
    const options = { ...opts, condense: { mode: choice.mode, target: choice.target === "auto" ? "auto" : +choice.target }, auto_images: true, ...(aiNote.trim() ? { ai_note: aiNote.trim() } : {}) };
    try {
      const j = await api(`/api/projects/${proj.project}/analyze`, { body: { template, outputs, mode, options } });
      setJob(j);
    } catch (e: any) {
      if (e.status !== 409) { alert(e.message); return; }   // 409 = đang dựng rồi -> chỉ cần theo dõi
    }
    follow(proj.project);
  };

  const allTpls = catalog?.templates || {};
  const modeTpls = Object.entries(allTpls).filter(([, v]: any) => (v?.mode || "upload") === creationMode);
  useEffect(() => {
    const keys = modeTpls.map(([k]) => k);
    if (keys.length && !keys.includes(template)) {
      setTemplate(keys[0]);
    }
  }, [creationMode, catalog]);
  const running = job && job.status === "dang_chay";
  return (
    <div className="home">
      <section className="hero">
        <div className="wrap">
          <div className="home-hero-badge">
            <span className="badge-dot" />
            <span>HINTON AI STUDIO · BIÊN TẬP TỰ ĐỘNG CHUYÊN NGHIỆP</span>
          </div>
          <h1>Thả video thô. <em>Nhận bản đăng ngay.</em></h1>
          <p>Hinton Edit nhận diện giọng nói chính xác, cắt sạch khoảng lặng, tự tạo Hook mở đầu, chữ nhấn bắt mắt, SFX & nhạc nền viral. Sửa trực quan hoặc giao AI làm thay, hỗ trợ mọi tỷ lệ.</p>
          <div className="flow"><span><i>1</i> Chọn chế độ & tải file</span><span><i>2</i> Chọn phong cách dựng</span><span><i>3</i> AI tự động hoàn thiện</span></div>
        </div>
      </section>
      <main className="wrap grid2">
        <section className="card">
          <div className="card-h">
            <span className="num">1</span>
            <h2>{proj ? "Video đã chọn" : creationMode === "test1" ? "Chế độ: test 1 (HyperFrames & Remotion)" : creationMode === "test2" ? "Chế độ: test 2 (Agent Harness, Groq Speed & Edge)" : creationMode === "test3" ? "Chế độ: test 3 (Editorial Clean Tech & AI Factory)" : "Tải file lên (Video / File ghi âm)"}</h2>
          </div>
          <div className="card-b">
            {!proj && (
              <div className="home-mode-tabs" style={{ gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
                <button
                  type="button"
                  className={`home-mode-tab ${creationMode === "upload" ? "active" : ""}`}
                  onClick={() => setCreationMode("upload")}
                  style={{
                    borderColor: creationMode === "upload" ? "#FFC400" : "transparent",
                    background: creationMode === "upload" ? "rgba(255, 196, 0, 0.12)" : "rgba(255, 255, 255, 0.025)"
                  }}
                >
                  <span className="tab-icon">📁</span>
                  <div className="tab-meta">
                    <span className="tab-title" style={{ color: creationMode === "upload" ? "#FFC400" : undefined }}>Tải file lên</span>
                    <span className="tab-desc">Video quay thô / File ghi âm</span>
                  </div>
                </button>
                <button
                  type="button"
                  className={`home-mode-tab ${creationMode === "test1" ? "active" : ""}`}
                  onClick={() => {
                    setCreationMode("test1");
                    initTest1Meta();
                    loadTest1Renders();
                  }}
                  style={{
                    borderColor: creationMode === "test1" ? "#00E5FF" : "transparent",
                    background: creationMode === "test1" ? "rgba(0, 229, 255, 0.12)" : "rgba(255, 255, 255, 0.025)"
                  }}
                >
                  <span className="tab-icon">⚡</span>
                  <div className="tab-meta">
                    <span className="tab-title" style={{ color: creationMode === "test1" ? "#00E5FF" : undefined }}>test 1</span>
                    <span className="tab-desc">HyperFrames · Remotion · Skillry Engine</span>
                  </div>
                </button>
                <button
                  type="button"
                  className={`home-mode-tab ${creationMode === "test2" ? "active" : ""}`}
                  onClick={() => {
                    setCreationMode("test2");
                    initTest2Meta();
                    loadTest2Renders();
                    if (test2SubMode === "single" && !test2Html) updateTest2Preview();
                  }}
                  style={{
                    borderColor: creationMode === "test2" ? "#00E5FF" : "transparent",
                    background: creationMode === "test2" ? "rgba(0, 229, 255, 0.12)" : "rgba(255, 255, 255, 0.025)"
                  }}
                  title="Chế độ test 2 — Agentic, Groq Speed & Cloudflare Edge (chạy song song độc lập)"
                >
                  <span className="tab-icon">⚡</span>
                  <div className="tab-meta">
                    <span className="tab-title" style={{ color: creationMode === "test2" ? "#00E5FF" : undefined }}>test 2</span>
                    <span className="tab-desc">Agentic · Groq Speed · Cloudflare Edge</span>
                  </div>
                </button>
                <button
                  type="button"
                  className={`home-mode-tab ${creationMode === "test3" ? "active" : ""}`}
                  onClick={() => {
                    setCreationMode("test3");
                  }}
                  style={{
                    borderColor: creationMode === "test3" ? "#3EA7DA" : "transparent",
                    background: creationMode === "test3" ? "rgba(62, 167, 218, 0.15)" : "rgba(255, 255, 255, 0.025)"
                  }}
                  title="Chế độ test 3 — Editorial Clean Tech & AI Content Factory (chạy song song độc lập)"
                >
                  <span className="tab-icon">🎨</span>
                  <div className="tab-meta">
                    <span className="tab-title" style={{ color: creationMode === "test3" ? "#3EA7DA" : undefined }}>test 3</span>
                    <span className="tab-desc">Editorial Clean Tech · Content Factory</span>
                  </div>
                </button>
              </div>
            )}

            {!proj ? (
              creationMode === "test1" ? (
                <div className="home-pane" style={{ border: "1.5px solid rgba(0, 229, 255, 0.4)", background: "rgba(5, 15, 25, 0.45)", borderRadius: 14, padding: 18 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 10, flexWrap: "wrap" }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 900, color: "#00E5FF", display: "flex", alignItems: "center", gap: 8 }}>
                        <span>⚡</span> Chế độ test 1 — Full-Clip Studio (HyperFrames · Remotion · Ghost-Editor · Skillry)
                      </h3>
                      <small style={{ color: "#9AA0B2", display: "block", marginTop: 4, lineHeight: 1.5 }}>
                        Tạo trọn vẹn <b>clip dài đa phân cảnh (20s–90s+)</b>: AI chia cảnh + Chuyển cảnh 3D + Giọng đọc TTS + Phụ đề chạy chữ + Nhạc nền.
                      </small>
                    </div>
                  </div>

                  {/* 1. AI TẠO KỊCH BẢN & CHIA PHÂN CẢNH CLIP DÀI */}
                  <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, background: "rgba(0, 229, 255, 0.06)", border: "1px solid rgba(0, 229, 255, 0.22)" }}>
                    <label style={{ display: "block", marginBottom: 6, fontWeight: 800, fontSize: 12.5, color: "#00E5FF" }}>
                      1. Nhập chủ đề / ý tưởng (hoặc dán kịch bản dài) để AI chia phân cảnh:
                    </label>
                    <textarea
                      rows={2}
                      value={test1Idea}
                      onChange={(e) => setTest1Idea(e.target.value)}
                      placeholder="VD: 5 công cụ AI giúp dân văn phòng tiết kiệm 3 tiếng mỗi ngày năm 2026..."
                      style={{ width: "100%", padding: "8px 12px", borderRadius: 8, background: "#0F131B", border: "1px solid #2B3445", color: "#FFFFFF", fontSize: 13, lineHeight: 1.4, boxSizing: "border-box", marginBottom: 8 }}
                    />
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <select
                        value={String(test1NumScenes)}
                        onChange={(e) => setTest1NumScenes(Number(e.target.value))}
                        style={{ padding: "8px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12.5 }}
                      >
                        <option value="4">4 phân cảnh (~25s)</option>
                        <option value="5">5 phân cảnh (~35s)</option>
                        <option value="7">7 phân cảnh (~50s)</option>
                        <option value="8">8 phân cảnh (~60s+)</option>
                      </select>
                      <button
                        type="button"
                        disabled={test1GenLoading}
                        onClick={generateTest1Storyboard}
                        style={{
                          flex: 1,
                          padding: "8px 14px",
                          borderRadius: 8,
                          background: "linear-gradient(135deg, #00E5FF 0%, #0284C7 100%)",
                          border: "none",
                          color: "#05101A",
                          fontWeight: 900,
                          fontSize: 13,
                          cursor: "pointer"
                        }}
                      >
                        {test1GenLoading ? "⏳ AI đang viết kịch bản & chia cảnh..." : "🤖 AI Viết kịch bản & Chia phân cảnh"}
                      </button>
                    </div>
                  </div>

                  {/* 2. TIMELINE CÁC PHÂN CẢNH */}
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 800, color: "#E2E8F0" }}>
                        2. Chuỗi phân cảnh ({test1Scenes.length} cảnh · Tổng ước tính ~{test1Scenes.reduce((a, b) => a + (Number(b.duration) || 5), 0).toFixed(0)} giây):
                      </span>
                      <button
                        type="button"
                        onClick={addTest1Scene}
                        style={{ background: "rgba(0,229,255,0.14)", border: "1px solid rgba(0,229,255,0.35)", color: "#00E5FF", fontSize: 11.5, fontWeight: 800, padding: "4px 10px", borderRadius: 6, cursor: "pointer" }}
                      >
                        ➕ Thêm cảnh
                      </button>
                    </div>

                    {/* Thanh chọn nhanh từng cảnh */}
                    <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 8 }}>
                      {test1Scenes.map((sc, idx) => (
                        <button
                          key={sc.id || idx}
                          type="button"
                          onClick={() => jumpTest1PreviewScene(idx)}
                          style={{
                            flexShrink: 0,
                            padding: "6px 10px",
                            borderRadius: 8,
                            cursor: "pointer",
                            fontSize: 11.5,
                            fontWeight: 800,
                            background: test1ActiveIdx === idx ? "rgba(0, 229, 255, 0.22)" : "rgba(255,255,255,0.04)",
                            border: `1.5px solid ${test1ActiveIdx === idx ? "#00E5FF" : "rgba(255,255,255,0.1)"}`,
                            color: test1ActiveIdx === idx ? "#00E5FF" : "#CBD5E1",
                          }}
                        >
                          Cảnh {idx + 1} · {sc.duration}s
                        </button>
                      ))}
                    </div>

                    {/* Khung sửa chi tiết phân cảnh đang chọn */}
                    {test1Scenes[test1ActiveIdx] && (() => {
                      const sc = test1Scenes[test1ActiveIdx];
                      const idx = test1ActiveIdx;
                      return (
                        <div style={{ padding: 12, borderRadius: 10, background: "rgba(0,0,0,0.32)", border: "1px solid rgba(255,255,255,0.1)" }}>
                          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 12, fontWeight: 900, color: "#00E5FF" }}>Đang sửa Cảnh {idx + 1}:</span>
                            <select
                              value={sc.style}
                              onChange={(e) => updateTest1Scene(idx, { style: e.target.value })}
                              style={{ flex: 1, padding: "5px 8px", borderRadius: 6, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12 }}
                            >
                              <option value="ghost_kinetic">⚡ Ghost-Editor Kinetic (Chữ nổ Hook)</option>
                              <option value="chapter_editorial">📖 Chương Số Lớn Editorial & Thẻ Dọc</option>
                              <option value="bento_grid">📊 Skillry Bento Grid & Thẻ Điểm Nhấn</option>
                              <option value="orbital_pillars">🌐 Tâm Điểm Vòng Xoay & Thẻ Trụ Cột</option>
                              <option value="versus_split">⚔️ So Sánh Đối Đầu (Hạn chế vs Khác biệt)</option>
                              <option value="hyperframes_3d">🎬 HyperFrames Thẻ Kính 3D</option>
                              <option value="split_showcase">🎞️ Bảng Trưng Bày Editorial & Thanh Sáng</option>
                              <option value="quote_spotlight">✨ Spotlight & Con Trỏ Bấm CTA</option>
                              <option value="big_stat_counter">🎯 Vòng Tròn & Số Liệu Nhảy Live</option>
                              <option value="browser_mockup">💻 Khung Trưng Bày App / Showcase</option>
                              <option value="cyber_viral">🔮 Cyber HUD & Sóng Âm</option>
                            </select>
                            <input
                              type="number"
                              min={2}
                              max={30}
                              step={0.5}
                              value={sc.duration}
                              onChange={(e) => updateTest1Scene(idx, { duration: Number(e.target.value) || 4 })}
                              title="Thời lượng khi không dùng giọng đọc (khi bật giọng đọc AI tự khớp theo câu)"
                              style={{ width: 64, padding: "5px 6px", borderRadius: 6, background: "#11141A", border: "1px solid #2B303C", color: "#FFFFFF", fontSize: 12, textAlign: "center" }}
                            />
                            <span style={{ fontSize: 11, color: "#94A3B8" }}>giây</span>
                            <button
                              type="button"
                              onClick={() => removeTest1Scene(idx)}
                              style={{ background: "rgba(239,68,68,0.16)", border: "1px solid rgba(239,68,68,0.4)", color: "#F87171", borderRadius: 6, padding: "4px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}
                            >
                              Xóa cảnh
                            </button>
                          </div>

                          <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 8, marginBottom: 8 }}>
                            <input
                              type="text"
                              value={sc.badge}
                              placeholder="Nhãn trên cùng"
                              onChange={(e) => updateTest1Scene(idx, { badge: e.target.value })}
                              style={{ padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#00E5FF", fontSize: 12, fontWeight: 700 }}
                            />
                            <input
                              type="text"
                              value={sc.title}
                              placeholder="Tiêu đề lớn hiển thị trên hình..."
                              onChange={(e) => updateTest1Scene(idx, { title: e.target.value })}
                              style={{ padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#FFFFFF", fontSize: 12.5, fontWeight: 800 }}
                            />
                          </div>

                          <input
                            type="text"
                            value={sc.subtitle}
                            placeholder="Mô tả phụ trên hình..."
                            onChange={(e) => updateTest1Scene(idx, { subtitle: e.target.value })}
                            style={{ width: "100%", padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#CBD5E1", fontSize: 12, boxSizing: "border-box", marginBottom: 8 }}
                          />

                          <textarea
                            rows={2}
                            value={(sc.items || []).join("\n")}
                            placeholder="Các gạch đầu dòng trên thẻ (mỗi dòng 1 ý)..."
                            onChange={(e) => updateTest1Scene(idx, { items: e.target.value.split("\n") })}
                            style={{ width: "100%", padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#E2E8F0", fontSize: 12, boxSizing: "border-box", marginBottom: 8 }}
                          />

                          <label style={{ fontSize: 11.5, color: "#FFC400", fontWeight: 700, display: "block", marginBottom: 4 }}>
                            🎙️ Lời thoại AI đọc & chạy phụ đề Kinetic cho Cảnh {idx + 1}:
                          </label>
                          <textarea
                            rows={2}
                            value={sc.narration}
                            placeholder="Nhập câu thoại AI sẽ đọc trong cảnh này..."
                            onChange={(e) => updateTest1Scene(idx, { narration: e.target.value })}
                            style={{ width: "100%", padding: "7px 10px", borderRadius: 7, background: "#11141A", border: "1px solid rgba(255,196,0,0.35)", color: "#FFFFFF", fontSize: 12.5, lineHeight: 1.4, boxSizing: "border-box" }}
                          />
                        </div>
                      );
                    })()}
                  </div>

                  {/* 3. CẤU HÌNH GIỌNG ĐỌC, NHẠC NỀN, MÀU & TỈ LỆ */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                    <div>
                      <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>🎙️ Giọng đọc AI (tự khớp độ dài cảnh):</label>
                      <select
                        value={test1Voice}
                        onChange={(e) => {
                          if (test1VoiceRef.current) test1VoiceRef.current.pause();
                          setTest1VoiceUrl("");
                          setTest1VoiceSig("");
                          setTest1Voice(e.target.value);
                        }}
                        style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12.5 }}
                      >
                        {test1VoicesList.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>🎵 Nhạc nền:</label>
                      <select
                        value={test1Music}
                        onChange={(e) => setTest1Music(e.target.value)}
                        style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12.5 }}
                      >
                        {test1MusicList.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 12 }}>
                    <div>
                      <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Tỉ lệ khung hình:</label>
                      <select
                        value={test1Aspect}
                        onChange={(e) => setTest1Aspect(e.target.value)}
                        style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12.5 }}
                      >
                        <option value="9:16">📱 9:16 (TikTok · Reels)</option>
                        <option value="16:9">💻 16:9 (YouTube · Ngang)</option>
                        <option value="1:1">⬛ 1:1 (Vuông)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Độ mượt Render:</label>
                      <select
                        value={String(test1Fps)}
                        onChange={(e) => setTest1Fps(Number(e.target.value))}
                        style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12.5 }}
                      >
                        <option value="24">24 FPS (Nhanh, chuẩn phim)</option>
                        <option value="30">30 FPS (Siêu mượt)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Màu chủ đạo:</label>
                      <div style={{ display: "flex", gap: 6, alignItems: "center", height: 32 }}>
                        {["#00E5FF", "#FFC400", "#10B981", "#EC4899", "#8B5CF6"].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setTest1Color(c)}
                            style={{ width: 26, height: 26, borderRadius: 7, background: c, border: test1Color === c ? "2px solid #FFFFFF" : "none", cursor: "pointer" }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 4. TRÌNH XEM TRƯỚC LIÊN HOÀN ĐA PHÂN CẢNH */}
                  {test1Html && (
                    <div style={{ marginBottom: 14 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: "#00E5FF" }}>👁️ Xem trước liên hoàn cả clip (Cảnh 1 → Cảnh {test1Scenes.length}):</span>
                      </div>
                      <audio ref={test1VoiceRef} src={test1VoiceUrl || undefined} loop preload="auto" style={{ display: "none" }} />
                      <audio
                        ref={test1MusicRef}
                        src={test1Music !== "none" ? `/api/test1/music-preview/${encodeURIComponent(test1Music)}` : undefined}
                        loop
                        preload="auto"
                        style={{ display: "none" }}
                      />
                      <div
                        ref={test1PlayerWrapRef}
                        data-player-fullscreen={test1Fullscreen ? "true" : "false"}
                        style={{
                          width: "100%",
                          height: test1Fullscreen ? "100vh" : "auto",
                          borderRadius: test1Fullscreen ? 0 : 10,
                          overflow: "hidden",
                          border: test1Fullscreen ? "none" : "1px solid rgba(0, 229, 255, 0.3)",
                          background: "#05070B",
                          display: "flex",
                          flexDirection: "column",
                          position: test1Fullscreen && !document.fullscreenElement ? "fixed" : "relative",
                          inset: test1Fullscreen && !document.fullscreenElement ? 0 : undefined,
                          zIndex: test1Fullscreen ? 9999 : undefined,
                        }}
                      >
                        <div style={{
                          flex: test1Fullscreen ? 1 : undefined,
                          width: "100%",
                          height: test1Fullscreen ? "calc(100vh - 54px)" : (test1Aspect === "16:9" ? 220 : 340),
                          display: "flex",
                          justifyContent: "center",
                          alignItems: "center",
                          background: "#000000",
                          overflow: "hidden",
                        }}>
                          <iframe
                            ref={test1IframeRef}
                            key={test1PreviewKey}
                            title="Preview test 1"
                            srcDoc={test1Html}
                            style={{
                              width: test1Fullscreen
                                ? "100%"
                                : (test1Aspect === "16:9" ? "100%" : test1Aspect === "1:1" ? 340 : 191),
                              height: "100%",
                              border: "none",
                              transformOrigin: "center center"
                            }}
                          />
                        </div>

                        {/* Thanh điều khiển: Dừng/Phát + Tua thời gian + Âm thanh + Toàn màn hình */}
                        <div style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "8px 12px",
                          background: "rgba(10, 15, 26, 0.96)",
                          borderTop: "1px solid rgba(255,255,255,0.1)",
                          height: 48,
                          boxSizing: "border-box",
                        }}>
                          <button
                            type="button"
                            onClick={(e) => { e.currentTarget.blur(); toggleTest1Play(); }}
                            title={test1Playing ? "Tạm dừng (Space)" : "Phát tiếp (Space)"}
                            style={{
                              background: "rgba(0, 229, 255, 0.16)",
                              border: "1px solid rgba(0, 229, 255, 0.45)",
                              color: "#00E5FF",
                              borderRadius: 6,
                              padding: "4px 10px",
                              fontSize: 12,
                              fontWeight: 800,
                              cursor: "pointer",
                              flexShrink: 0,
                              minWidth: 70,
                            }}
                          >
                            {test1Playing ? "⏸ Dừng" : "▶ Phát"}
                          </button>

                          <input
                            type="range"
                            min={0}
                            max={test1TotMs}
                            step={50}
                            value={Math.min(test1TotMs, test1CurMs)}
                            onChange={(e) => scrubTest1Preview(Number(e.target.value))}
                            onPointerUp={(e) => e.currentTarget.blur()}
                            title="Kéo để tua tới vị trí bất kỳ"
                            style={{
                              flex: 1,
                              minWidth: 48,
                              accentColor: "#00E5FF",
                              cursor: "pointer",
                              height: 5,
                            }}
                          />

                          <span style={{ fontSize: 11.5, fontFamily: "monospace", color: "#CBD5E1", flexShrink: 0, minWidth: 82, textAlign: "right" }}>
                            {fmtMsClock(test1CurMs)} / {fmtMsClock(test1TotMs)}
                          </span>

                          {test1Voice !== "none" && (!test1VoiceUrl || test1VoiceSig !== curTest1AudioSig()) ? (
                            <button
                              type="button"
                              disabled={test1VoiceLoading}
                              onClick={(e) => { e.currentTarget.blur(); loadAndPlayTest1Voice(); }}
                              title="Tạo giọng đọc AI để nghe thử trực tiếp trong khung xem trước"
                              style={{
                                background: "rgba(255, 196, 0, 0.16)",
                                border: "1px solid rgba(255, 196, 0, 0.45)",
                                color: "#FFC400",
                                borderRadius: 6,
                                padding: "4px 9px",
                                fontSize: 11.5,
                                fontWeight: 800,
                                cursor: "pointer",
                                flexShrink: 0,
                              }}
                            >
                              {test1VoiceLoading ? "⏳ Nạp tiếng..." : "🔊 Nghe giọng"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => { e.currentTarget.blur(); setTest1AudioMuted((m) => !m); }}
                              title={test1AudioMuted ? "Bật âm thanh xem trước" : "Tắt âm thanh xem trước"}
                              style={{
                                background: test1AudioMuted ? "rgba(239, 68, 68, 0.15)" : "rgba(16, 185, 129, 0.16)",
                                border: `1px solid ${test1AudioMuted ? "rgba(239, 68, 68, 0.4)" : "rgba(16, 185, 129, 0.45)"}`,
                                color: test1AudioMuted ? "#F87171" : "#34D399",
                                borderRadius: 6,
                                padding: "4px 8px",
                                fontSize: 11.5,
                                fontWeight: 700,
                                cursor: "pointer",
                                flexShrink: 0,
                              }}
                            >
                              {test1AudioMuted ? "🔇 Tắt tiếng" : "🔊 Tiếng"}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={(e) => { e.currentTarget.blur(); toggleTest1Fullscreen(); }}
                            title={test1Fullscreen ? "Thu nhỏ (Esc)" : "Xem toàn màn hình"}
                            style={{
                              background: "rgba(255, 255, 255, 0.08)",
                              border: "1px solid rgba(255, 255, 255, 0.2)",
                              color: "#FFFFFF",
                              borderRadius: 6,
                              padding: test1Fullscreen ? "4px 10px" : "4px 8px",
                              fontSize: test1Fullscreen ? 12 : 14,
                              lineHeight: 1.1,
                              fontWeight: 700,
                              cursor: "pointer",
                              flexShrink: 0,
                            }}
                          >
                            {test1Fullscreen ? "✕ Thu nhỏ" : "⛶"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 5. NÚT RENDER CLIP DÀI & THANH TIẾN TRÌNH */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="home-primary-btn"
                      disabled={test1Rendering}
                      onClick={renderTest1Video}
                      style={{
                        flex: 1,
                        minWidth: 240,
                        background: "linear-gradient(135deg, #00B4D8 0%, #0077B6 100%)",
                        color: "#FFFFFF",
                        fontWeight: 900,
                        fontSize: 14.5,
                        padding: "13px 20px",
                        border: "none",
                        boxShadow: "0 4px 16px rgba(0, 180, 216, 0.4)"
                      }}
                    >
                      {test1Rendering
                        ? `⏳ ${test1JobInfo?.message || "Đang dựng clip dài..."} (${test1JobInfo?.progress || 0}%)`
                        : `🚀 Render Clip Dài Hoàn Chỉnh (${test1Scenes.length} cảnh · Hình + Tiếng + Nhạc)`}
                    </button>
                    <button
                      type="button"
                      onClick={saveTest1Draft}
                      title="Lưu kịch bản các phân cảnh vào thư mục riêng của test 1"
                      style={{
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "rgba(0, 229, 255, 0.1)",
                        border: "1px solid rgba(0, 229, 255, 0.3)",
                        color: "#00E5FF",
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                    >
                      💾 Lưu dự án
                    </button>
                    <button
                      type="button"
                      onClick={() => openTest1Folder("clips")}
                      title={test1Dir}
                      style={{
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "rgba(16, 185, 129, 0.12)",
                        border: "1px solid rgba(16, 185, 129, 0.3)",
                        color: "#34D399",
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                    >
                      🎬 Mở folder Clip
                    </button>
                    <button
                      type="button"
                      onClick={() => openTest1Folder("projects")}
                      title={test1ProjectsDir}
                      style={{
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "rgba(255,255,255,0.06)",
                        border: "1px solid rgba(255,255,255,0.14)",
                        color: "#CBD5E1",
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                    >
                      📁 Mở folder Dự án
                    </button>
                  </div>

                  {test1Rendering && test1JobInfo && (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
                        <div style={{ width: `${test1JobInfo.progress}%`, height: "100%", background: "linear-gradient(90deg, #00E5FF, #FFC400)", transition: "width 0.3s ease" }} />
                      </div>
                    </div>
                  )}

                  {/* 6. CHIA RIÊNG 2 THƯ MỤC: DỰ ÁN (projects/) VÀ CLIP HOÀN THÀNH (clips/) */}
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", gap: 12 }}>
                    {/* KHỐI A: DỰ ÁN */}
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 12.5, color: "#00E5FF", fontWeight: 800 }}>
                          📁 Thư mục Dự án ({test1ProjectsList.length}) · <span style={{ fontSize: 11, color: "#64748B", fontFamily: "monospace", fontWeight: 500 }}>{test1ProjectsDir}</span>
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <button
                            type="button"
                            onClick={createNewTest1Project}
                            title="Tạo một dự án mới trống/mặc định"
                            style={{ background: "rgba(0, 229, 255, 0.12)", border: "1px solid rgba(0, 229, 255, 0.35)", color: "#00E5FF", borderRadius: 6, padding: "3px 9px", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}
                          >
                            ＋ Dự án mới
                          </button>
                          <button
                            type="button"
                            onClick={() => openTest1Folder("projects")}
                            style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)", color: "#CBD5E1", borderRadius: 6, padding: "3px 8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                          >
                            Mở folder
                          </button>
                        </div>
                      </div>
                      {test1ProjectsList.length === 0 ? (
                        <div style={{ padding: "8px 12px", borderRadius: 8, background: "rgba(0,0,0,0.22)", border: "1px dashed rgba(255,255,255,0.12)", color: "#94A3B8", fontSize: 12 }}>
                          Chưa có dự án nào trong <code>projects\</code>. Bấm <b>💾 Lưu dự án</b> hoặc render clip để lưu.
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {test1ProjectsList.slice(0, 12).map((r, idx) => {
                            const isCurrent = test1ActiveProjName && test1ActiveProjName === r.name;
                            return (
                              <div
                                key={r.name || idx}
                                onClick={() => r.project && loadTest1ProjectData(r.project, r.name)}
                                title="Bấm để mở dự án này chỉnh sửa & xem trước"
                                style={{
                                  display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 10px",
                                  background: isCurrent ? "rgba(0, 229, 255, 0.12)" : "rgba(0,0,0,0.3)",
                                  border: isCurrent ? "1px solid rgba(0, 229, 255, 0.55)" : "1px solid rgba(255,255,255,0.06)",
                                  borderRadius: 7, fontSize: 12, gap: 10, cursor: "pointer",
                                }}
                              >
                                <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6 }}>
                                  <span>📝</span>
                                  <span style={{ color: isCurrent ? "#00E5FF" : "#E0E6F0", fontWeight: 700 }}>{r.title || r.name}</span>
                                  {isCurrent && <span style={{ fontSize: 10, background: "#00E5FF", color: "#061018", padding: "1px 6px", borderRadius: 99, fontWeight: 900 }}>Đang mở</span>}
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                                  {r.project && (
                                    <button
                                      type="button"
                                      onClick={() => loadTest1ProjectData(r.project, r.name)}
                                      style={{ background: isCurrent ? "#00E5FF" : "rgba(0, 229, 255, 0.14)", border: "1px solid rgba(0, 229, 255, 0.4)", color: isCurrent ? "#05101A" : "#00E5FF", borderRadius: 5, padding: "3px 8px", fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}
                                    >
                                      {isCurrent ? "✓ Đang chọn" : "📂 Chọn mở"}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => deleteTest1Render(r.name)}
                                    style={{ background: "rgba(239, 68, 68, 0.14)", border: "1px solid rgba(239, 68, 68, 0.35)", color: "#F87171", borderRadius: 5, padding: "3px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}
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

                    {/* KHỐI B: CLIP HOÀN THÀNH */}
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 12.5, color: "#34D399", fontWeight: 800 }}>
                          🎬 Thư mục Clip hoàn thành ({test1ClipsList.length}) · <span style={{ fontSize: 11, color: "#64748B", fontFamily: "monospace", fontWeight: 500 }}>{test1Dir}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => openTest1Folder("clips")}
                          style={{ background: "rgba(16, 185, 129, 0.12)", border: "1px solid rgba(16, 185, 129, 0.32)", color: "#34D399", borderRadius: 6, padding: "3px 8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                        >
                          Mở folder
                        </button>
                      </div>
                      {test1ClipsList.length === 0 ? (
                        <div style={{ padding: "8px 12px", borderRadius: 8, background: "rgba(0,0,0,0.22)", border: "1px dashed rgba(255,255,255,0.12)", color: "#94A3B8", fontSize: 12 }}>
                          Chưa có clip MP4 hoàn thành trong <code>clips\</code>. Bấm <b>🚀 Render Clip Dài Hoàn Chỉnh</b> để xuất video.
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {test1ClipsList.slice(0, 12).map((r, idx) => (
                            <div
                              key={r.name || idx}
                              onClick={() => {
                                if (r.url) {
                                  if (test1Playing) toggleTest1Play();
                                  setWatchClipModal({ title: r.title || r.name, url: r.url });
                                }
                              }}
                              title="Bấm để xem trực tiếp clip MP4 đã hoàn thành"
                              style={{
                                display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 10px",
                                background: "rgba(0,0,0,0.3)", border: "1px solid rgba(16, 185, 129, 0.22)",
                                borderRadius: 7, fontSize: 12, gap: 10, cursor: "pointer",
                              }}
                            >
                              <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6 }}>
                                <span>🎬</span>
                                <span style={{ color: "#E0E6F0", fontWeight: 700 }}>{r.title || r.name}</span>
                                <span style={{ color: "#64748B", fontSize: 11 }}>({r.size_mb} MB)</span>
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                                {r.url && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (test1Playing) toggleTest1Play();
                                      setWatchClipModal({ title: r.title || r.name, url: r.url });
                                    }}
                                    style={{ background: "rgba(16, 185, 129, 0.16)", border: "1px solid rgba(16, 185, 129, 0.4)", color: "#34D399", borderRadius: 5, padding: "3px 9px", fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}
                                  >
                                    ▶ Xem MP4
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => deleteTest1Render(r.name)}
                                  style={{ background: "rgba(239, 68, 68, 0.14)", border: "1px solid rgba(239, 68, 68, 0.35)", color: "#F87171", borderRadius: 5, padding: "3px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}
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
              ) : creationMode === "test2" ? (
                <div className="home-pane" style={{ border: "1.5px solid rgba(0, 229, 255, 0.4)", background: "rgba(5, 15, 25, 0.4)", borderRadius: 14, padding: 18 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 900, color: "#00E5FF", display: "flex", alignItems: "center", gap: 8 }}>
                        <span>⚡</span> Chế độ test 2 — Agentic, Groq Speed & Cloudflare Edge Studio
                      </h3>
                      <small style={{ color: "#9AA0B2", display: "block", marginTop: 4, lineHeight: 1.5 }}>
                        Động cơ độc lập: Tạo clip hoàn chỉnh đa phân cảnh (Kịch bản AI + 5 bố cục công nghệ + 6 kiểu hoạt ảnh + Giọng đọc & Nhạc nền + Phụ đề Kinetic).
                      </small>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => setTest2SubMode("clip")}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 7,
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: "pointer",
                          background: test2SubMode === "clip" ? "rgba(0, 229, 255, 0.22)" : "rgba(255,255,255,0.04)",
                          border: `1px solid ${test2SubMode === "clip" ? "#00E5FF" : "rgba(255,255,255,0.12)"}`,
                          color: test2SubMode === "clip" ? "#00E5FF" : "#94A3B8",
                        }}
                      >
                        🎬 Clip dài đa cảnh
                      </button>
                      <button
                        type="button"
                        onClick={() => setTest2SubMode("single")}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 7,
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: "pointer",
                          background: test2SubMode === "single" ? "rgba(0, 229, 255, 0.22)" : "rgba(255,255,255,0.04)",
                          border: `1px solid ${test2SubMode === "single" ? "#00E5FF" : "rgba(255,255,255,0.12)"}`,
                          color: test2SubMode === "single" ? "#00E5FF" : "#94A3B8",
                        }}
                      >
                        ⚡ Nhanh 1 cảnh
                      </button>
                      {openTest2 && (
                        <button
                          type="button"
                          onClick={openTest2}
                          title="Mở sang giao diện Studio Test 2 toàn màn hình"
                          style={{
                            background: "rgba(0, 229, 255, 0.12)",
                            border: "1px solid rgba(0, 229, 255, 0.35)",
                            color: "#00E5FF",
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: "5px 10px",
                            borderRadius: 7,
                            cursor: "pointer",
                          }}
                        >
                          🔍 Mở rộng ↗
                        </button>
                      )}
                    </div>
                  </div>

                  {test2SubMode === "clip" ? (
                    <>
                      {/* 1. AI TẠO KỊCH BẢN & CHIA PHÂN CẢNH TEST 2 */}
                      <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, background: "rgba(0, 229, 255, 0.06)", border: "1px solid rgba(0, 229, 255, 0.2)" }}>
                        <label style={{ display: "block", marginBottom: 6, fontWeight: 800, fontSize: 13, color: "#E0E6F0" }}>
                          1. Nhập chủ đề / ý tưởng (AI tự viết kịch bản & xoay tua 5 mẫu đồ họa Agentic):
                        </label>
                        <textarea
                          rows={2}
                          value={test2Idea}
                          onChange={(e) => setTest2Idea(e.target.value)}
                          placeholder="Ví dụ: Kiến trúc AI Agent tự hành kết nối MCP Server và chạy trên Groq 1.250 TPS kết hợp Cloudflare Edge..."
                          style={{ width: "100%", padding: "8px 12px", borderRadius: 8, background: "#0B1018", border: "1px solid #2A3548", color: "#FFFFFF", fontSize: 13, lineHeight: 1.4, boxSizing: "border-box", marginBottom: 8 }}
                        />
                        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                          <select
                            value={String(test2NumScenes)}
                            onChange={(e) => setTest2NumScenes(Number(e.target.value))}
                            style={{ width: "auto", minWidth: 168, flexShrink: 0, padding: "8px 12px", borderRadius: 8, background: "#141B29", border: "1px solid #2D384D", color: "#FFFFFF", fontSize: 12.5 }}
                          >
                            <option value="4">4 phân cảnh (~22s)</option>
                            <option value="5">5 phân cảnh (~28s)</option>
                            <option value="6">6 phân cảnh (~35s)</option>
                            <option value="7">7 phân cảnh (~42s)</option>
                            <option value="8">8 phân cảnh (~50s)</option>
                          </select>
                          <button
                            type="button"
                            disabled={test2GenLoading}
                            onClick={generateTest2Storyboard}
                            style={{
                              flex: 1,
                              minWidth: 220,
                              padding: "9px 14px",
                              borderRadius: 8,
                              background: "linear-gradient(135deg, #00E5FF 0%, #0284C7 100%)",
                              border: "none",
                              color: "#05101A",
                              fontWeight: 900,
                              fontSize: 13,
                              whiteSpace: "nowrap",
                              cursor: test2GenLoading ? "not-allowed" : "pointer"
                            }}
                          >
                            {test2GenLoading ? "⏳ AI đang viết kịch bản & chia cảnh test 2..." : "🤖 AI Viết kịch bản & Chia phân cảnh"}
                          </button>
                        </div>
                      </div>

                      {/* 2. TIMELINE CÁC PHÂN CẢNH */}
                      <div style={{ marginBottom: 14 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 800, color: "#E2E8F0" }}>
                            2. Chuỗi phân cảnh ({test2Scenes.length} cảnh · Tổng ước tính ~{test2Scenes.reduce((a, b) => a + (Number(b.duration) || 5), 0).toFixed(0)} giây):
                          </span>
                          <button
                            type="button"
                            onClick={addTest2Scene}
                            style={{ background: "rgba(0,229,255,0.14)", border: "1px solid rgba(0,229,255,0.35)", color: "#00E5FF", fontSize: 11.5, fontWeight: 800, padding: "4px 10px", borderRadius: 6, cursor: "pointer" }}
                          >
                            ➕ Thêm cảnh
                          </button>
                        </div>

                        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 8 }}>
                          {test2Scenes.map((sc, idx) => (
                            <button
                              key={sc.id || idx}
                              type="button"
                              onClick={() => jumpTest2PreviewScene(idx)}
                              style={{
                                flexShrink: 0,
                                padding: "6px 10px",
                                borderRadius: 8,
                                cursor: "pointer",
                                fontSize: 11.5,
                                fontWeight: 800,
                                background: test2ActiveIdx === idx ? "rgba(0, 229, 255, 0.22)" : "rgba(255,255,255,0.04)",
                                border: `1.5px solid ${test2ActiveIdx === idx ? "#00E5FF" : "rgba(255,255,255,0.1)"}`,
                                color: test2ActiveIdx === idx ? "#00E5FF" : "#CBD5E1",
                              }}
                            >
                              Cảnh {idx + 1} · {sc.duration}s
                            </button>
                          ))}
                        </div>

                        {test2Scenes[test2ActiveIdx] && (() => {
                          const sc = test2Scenes[test2ActiveIdx];
                          const idx = test2ActiveIdx;
                          return (
                            <div style={{ padding: 12, borderRadius: 10, background: "rgba(0,0,0,0.32)", border: "1px solid rgba(255,255,255,0.1)" }}>
                              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" }}>
                                <span style={{ fontSize: 12, fontWeight: 900, color: "#00E5FF" }}>Đang sửa Cảnh {idx + 1}:</span>
                                <select
                                  value={sc.template}
                                  onChange={(e) => updateTest2Scene(idx, { template: e.target.value })}
                                  style={{ flex: 1, width: "auto", minWidth: 165, padding: "5px 8px", borderRadius: 6, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12 }}
                                >
                                  <option value="media_studio_reel">🎬 Media Studio & Production Reel</option>
                                  <option value="brand_spotlight_pillars">🏛️ Thương hiệu & Giá trị cốt lõi</option>
                                  <option value="social_viral_campaign">📣 Chiến dịch Viral & Độ phủ</option>
                                  <option value="cinema_storyboard_steps">🎞️ Lộ trình & Quy trình Chuyên nghiệp</option>
                                  <option value="cyber_bento_metrics">📊 Modern Bento Grid UI</option>
                                  <option value="agent_harness_flow">🤖 AI Agent Harness Swarm</option>
                                  <option value="groq_speed_counter">⚡ Groq Ultra-Speed 1000+ TPS</option>
                                  <option value="cloudflare_edge_card">☁️ Cloudflare Workers & Edge</option>
                                  <option value="viral_code_terminal">💻 Dev Terminal & Live MCP</option>
                                </select>
                                <select
                                  value={sc.anim_style || "auto"}
                                  onChange={(e) => updateTest2Scene(idx, { anim_style: e.target.value })}
                                  title="Kiểu hoạt ảnh chuyển động cho cảnh này"
                                  style={{ width: "auto", minWidth: 155, padding: "5px 8px", borderRadius: 6, background: "#1A1D24", border: "1px solid #333946", color: "#00E5FF", fontSize: 12, fontWeight: 700 }}
                                >
                                  <option value="auto">🎯 Hoạt ảnh tự động</option>
                                  <option value="apple_editorial">✨ Sang trọng Apple Keynote</option>
                                  <option value="cinema_focus">🎥 Điện ảnh & Thu phóng</option>
                                  <option value="bounce_social">🎯 Bật nảy Viral Social</option>
                                  <option value="elegant_wipe">🪟 Mở màn lụa Editorial</option>
                                  <option value="kinetic_pop">💥 Chữ nhảy từng từ</option>
                                  <option value="whip_slide">⚡ Lia trượt tốc độ</option>
                                  <option value="flip_3d">🧊 Lật khối 3D</option>
                                  <option value="glitch_cyber">🔮 Glitch Neon</option>
                                  <option value="type_stream">⌨️ Quét sáng gõ chữ</option>
                                </select>
                                <input
                                  type="number"
                                  min={2}
                                  max={30}
                                  step={0.5}
                                  value={sc.duration}
                                  onChange={(e) => updateTest2Scene(idx, { duration: Number(e.target.value) || 4 })}
                                  title="Thời lượng khi không dùng giọng đọc (khi bật giọng đọc AI tự khớp theo câu)"
                                  style={{ width: 60, padding: "5px 6px", borderRadius: 6, background: "#11141A", border: "1px solid #2B303C", color: "#FFFFFF", fontSize: 12, textAlign: "center" }}
                                />
                                <span style={{ fontSize: 11, color: "#94A3B8" }}>giây</span>
                                <button
                                  type="button"
                                  onClick={() => removeTest2Scene(idx)}
                                  style={{ background: "rgba(239,68,68,0.16)", border: "1px solid rgba(239,68,68,0.4)", color: "#F87171", borderRadius: 6, padding: "4px 8px", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}
                                >
                                  Xóa cảnh
                                </button>
                              </div>

                              <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 8, marginBottom: 8 }}>
                                <input
                                  type="text"
                                  value={sc.badge}
                                  placeholder="Nhãn badge trên cùng"
                                  onChange={(e) => updateTest2Scene(idx, { badge: e.target.value })}
                                  style={{ padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#00E5FF", fontSize: 12, fontWeight: 700 }}
                                />
                                <input
                                  type="text"
                                  value={sc.title}
                                  placeholder="Tiêu đề lớn hiển thị trên hình..."
                                  onChange={(e) => updateTest2Scene(idx, { title: e.target.value })}
                                  style={{ padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#FFFFFF", fontSize: 12.5, fontWeight: 800 }}
                                />
                              </div>

                              <input
                                type="text"
                                value={sc.subtitle}
                                placeholder="Mô tả phụ trên hình..."
                                onChange={(e) => updateTest2Scene(idx, { subtitle: e.target.value })}
                                style={{ width: "100%", padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#CBD5E1", fontSize: 12, boxSizing: "border-box", marginBottom: 8 }}
                              />

                              <textarea
                                rows={2}
                                value={(sc.items || []).join("\n")}
                                placeholder="Các gạch đầu dòng / chỉ số (mỗi dòng 1 ý)..."
                                onChange={(e) => updateTest2Scene(idx, { items: e.target.value.split("\n") })}
                                style={{ width: "100%", padding: "6px 10px", borderRadius: 7, background: "#11141A", border: "1px solid #2B303C", color: "#E2E8F0", fontSize: 12, boxSizing: "border-box", marginBottom: 8 }}
                              />

                              <label style={{ fontSize: 11.5, color: "#FFC400", fontWeight: 700, display: "block", marginBottom: 4 }}>
                                🎙️ Lời thoại AI đọc & chạy phụ đề Kinetic cho Cảnh {idx + 1}:
                              </label>
                              <textarea
                                rows={2}
                                value={sc.narration}
                                placeholder="Nhập câu thoại AI sẽ đọc trong cảnh này..."
                                onChange={(e) => updateTest2Scene(idx, { narration: e.target.value })}
                                style={{ width: "100%", padding: "7px 10px", borderRadius: 7, background: "#11141A", border: "1px solid rgba(255,196,0,0.35)", color: "#FFFFFF", fontSize: 12.5, lineHeight: 1.4, boxSizing: "border-box" }}
                              />
                            </div>
                          );
                        })()}
                      </div>

                      {/* 3. CẤU HÌNH GIỌNG ĐỌC, NHẠC NỀN, MÀU & TỈ LỆ */}
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                        <div>
                          <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>🎙️ Giọng đọc AI (tự khớp độ dài cảnh):</label>
                          <select
                            value={test2Voice}
                            onChange={(e) => {
                              if (test2VoiceRef.current) test2VoiceRef.current.pause();
                              setTest2VoiceUrl("");
                              setTest2VoiceSig("");
                              setTest2Voice(e.target.value);
                            }}
                            style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12.5 }}
                          >
                            {test2VoicesList.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>🎵 Nhạc nền:</label>
                          <select
                            value={test2Music}
                            onChange={(e) => setTest2Music(e.target.value)}
                            style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12.5 }}
                          >
                            {test2MusicList.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                          </select>
                        </div>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                        <div>
                          <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Tỉ lệ khung hình:</label>
                          <select
                            value={test2Aspect}
                            onChange={(e) => setTest2Aspect(e.target.value)}
                            style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12.5 }}
                          >
                            <option value="9:16">📱 9:16 (TikTok · Reels)</option>
                            <option value="16:9">💻 16:9 (YouTube · Ngang)</option>
                            <option value="1:1">⬛ 1:1 (Vuông)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Độ mượt Render:</label>
                          <select
                            value={String(test2Fps)}
                            onChange={(e) => setTest2Fps(Number(e.target.value))}
                            style={{ width: "100%", padding: "7px 10px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 12.5 }}
                          >
                            <option value="24">24 FPS (Nhanh, chuẩn phim)</option>
                            <option value="30">30 FPS (Siêu mượt)</option>
                          </select>
                        </div>
                      </div>
                      <div style={{ marginBottom: 12 }}>
                        <label style={{ fontSize: 11.5, color: "#A0A8B8", marginBottom: 6, display: "block" }}>🎨 Bảng phối màu Studio chuyên nghiệp (Nền Mesh đa tầng + Gradient 2 sắc):</label>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                          {[
                            { id: "editorial_gold", label: "✨ Luxury Gold", c1: "#F59E0B", c2: "#FDE68A", bg: "#1A1208" },
                            { id: "warm_cream", label: "🤍 Cream Sáng", c1: "#2563EB", c2: "#F97316", bg: "#F7F4EC" },
                            { id: "ocean_aurora", label: "🌌 Aurora Cyan", c1: "#22D3EE", c2: "#818CF8", bg: "#0D192E" },
                            { id: "sunset_crimson", label: "🌅 Sunset Coral", c1: "#FB7185", c2: "#FBBF24", bg: "#230B1D" },
                            { id: "emerald_mint", label: "🌿 Emerald Pro", c1: "#10B981", c2: "#2DD4BF", bg: "#08221B" },
                            { id: "apple_titanium", label: "🩶 Titanium Pro", c1: "#60A5FA", c2: "#E2E8F0", bg: "#171E2C" },
                          ].map((p) => {
                            const active = test2Palette === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => { setTest2Palette(p.id); setTest2Color(p.c1); }}
                                style={{
                                  display: "flex", alignItems: "center", gap: 7, padding: "6px 9px", borderRadius: 8, cursor: "pointer",
                                  background: active ? `${p.c1}24` : "rgba(255,255,255,0.035)",
                                  border: `1.5px solid ${active ? p.c1 : "rgba(255,255,255,0.1)"}`,
                                  color: active ? "#FFFFFF" : "#CBD5E1", fontSize: 11.5, fontWeight: 700, textAlign: "left"
                                }}
                              >
                                <span style={{ width: 18, height: 18, borderRadius: 6, flexShrink: 0, background: `linear-gradient(135deg, ${p.c1}, ${p.c2})`, border: "1px solid rgba(255,255,255,0.35)", boxShadow: `0 0 8px ${p.c1}55` }} />
                                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 4. TRÌNH XEM TRƯỚC LIÊN HOÀN ĐA PHÂN CẢNH TEST 2 */}
                      {test2ClipHtml && (
                        <div style={{ marginBottom: 14 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                            <span style={{ fontSize: 12.5, fontWeight: 700, color: "#00E5FF" }}>👁️ Xem trước liên hoàn cả clip test 2 (Cảnh 1 → Cảnh {test2Scenes.length}):</span>
                          </div>
                          <audio ref={test2VoiceRef} src={test2VoiceUrl || undefined} loop preload="auto" style={{ display: "none" }} />
                          <audio
                            ref={test2MusicRef}
                            src={test2Music !== "none" ? `/api/test2/music-preview/${encodeURIComponent(test2Music)}` : undefined}
                            loop
                            preload="auto"
                            style={{ display: "none" }}
                          />
                          <div
                            ref={test2PlayerWrapRef}
                            data-player-fullscreen={test2Fullscreen ? "true" : "false"}
                            style={{
                              width: "100%",
                              height: test2Fullscreen ? "100vh" : "auto",
                              borderRadius: test2Fullscreen ? 0 : 10,
                              overflow: "hidden",
                              border: test2Fullscreen ? "none" : "1px solid rgba(0, 229, 255, 0.3)",
                              background: "#05070B",
                              display: "flex",
                              flexDirection: "column",
                              position: test2Fullscreen && !document.fullscreenElement ? "fixed" : "relative",
                              inset: test2Fullscreen && !document.fullscreenElement ? 0 : undefined,
                              zIndex: test2Fullscreen ? 9999 : undefined,
                            }}
                          >
                            <div style={{
                              flex: test2Fullscreen ? 1 : undefined,
                              width: "100%",
                              height: test2Fullscreen ? "calc(100vh - 54px)" : (test2Aspect === "16:9" ? 220 : 340),
                              display: "flex",
                              justifyContent: "center",
                              alignItems: "center",
                              background: "#000000",
                              overflow: "hidden",
                            }}>
                              <iframe
                                ref={test2IframeRef}
                                key={test2PreviewKey}
                                title="Preview clip test 2"
                                srcDoc={test2ClipHtml}
                                style={{
                                  width: test2Fullscreen
                                    ? "100%"
                                    : (test2Aspect === "16:9" ? "100%" : test2Aspect === "1:1" ? 340 : 191),
                                  height: "100%",
                                  border: "none",
                                  transformOrigin: "center center"
                                }}
                              />
                            </div>

                            <div style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              padding: "8px 12px",
                              background: "rgba(10, 15, 26, 0.96)",
                              borderTop: "1px solid rgba(255,255,255,0.1)",
                              height: 48,
                              boxSizing: "border-box",
                            }}>
                              <button
                                type="button"
                                onClick={(e) => { e.currentTarget.blur(); toggleTest2Play(); }}
                                title={test2Playing ? "Tạm dừng (Space)" : "Phát tiếp (Space)"}
                                style={{
                                  background: "rgba(0, 229, 255, 0.16)",
                                  border: "1px solid rgba(0, 229, 255, 0.45)",
                                  color: "#00E5FF",
                                  borderRadius: 6,
                                  padding: "4px 10px",
                                  fontSize: 12,
                                  fontWeight: 800,
                                  cursor: "pointer",
                                  flexShrink: 0,
                                  minWidth: 70,
                                }}
                              >
                                {test2Playing ? "⏸ Dừng" : "▶ Phát"}
                              </button>

                              <input
                                type="range"
                                min={0}
                                max={test2TotMs}
                                step={50}
                                value={Math.min(test2TotMs, test2CurMs)}
                                onChange={(e) => scrubTest2Preview(Number(e.target.value))}
                                onPointerUp={(e) => e.currentTarget.blur()}
                                title="Kéo để tua tới vị trí bất kỳ"
                                style={{
                                  flex: 1,
                                  minWidth: 48,
                                  accentColor: "#00E5FF",
                                  cursor: "pointer",
                                  height: 5,
                                }}
                              />

                              <span style={{ fontSize: 11.5, fontFamily: "monospace", color: "#CBD5E1", flexShrink: 0, minWidth: 82, textAlign: "right" }}>
                                {fmtMsClock(test2CurMs)} / {fmtMsClock(test2TotMs)}
                              </span>

                              {test2Voice !== "none" && (!test2VoiceUrl || test2VoiceSig !== curTest2AudioSig()) ? (
                                <button
                                  type="button"
                                  disabled={test2VoiceLoading}
                                  onClick={(e) => { e.currentTarget.blur(); loadAndPlayTest2Voice(); }}
                                  title="Tạo giọng đọc AI để nghe thử trực tiếp trong khung xem trước"
                                  style={{
                                    background: "rgba(255, 196, 0, 0.16)",
                                    border: "1px solid rgba(255, 196, 0, 0.45)",
                                    color: "#FFC400",
                                    borderRadius: 6,
                                    padding: "4px 9px",
                                    fontSize: 11.5,
                                    fontWeight: 800,
                                    cursor: "pointer",
                                    flexShrink: 0,
                                  }}
                                >
                                  {test2VoiceLoading ? "⏳ Nạp tiếng..." : "🔊 Nghe giọng"}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => { e.currentTarget.blur(); setTest2AudioMuted((m) => !m); }}
                                  title={test2AudioMuted ? "Bật âm thanh xem trước" : "Tắt âm thanh xem trước"}
                                  style={{
                                    background: test2AudioMuted ? "rgba(239, 68, 68, 0.15)" : "rgba(16, 185, 129, 0.16)",
                                    border: `1px solid ${test2AudioMuted ? "rgba(239, 68, 68, 0.4)" : "rgba(16, 185, 129, 0.45)"}`,
                                    color: test2AudioMuted ? "#F87171" : "#34D399",
                                    borderRadius: 6,
                                    padding: "4px 8px",
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    flexShrink: 0,
                                  }}
                                >
                                  {test2AudioMuted ? "🔇 Tắt tiếng" : "🔊 Tiếng"}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={(e) => { e.currentTarget.blur(); toggleTest2Fullscreen(); }}
                                title={test2Fullscreen ? "Thu nhỏ (Esc)" : "Xem toàn màn hình"}
                                style={{
                                  background: "rgba(255, 255, 255, 0.08)",
                                  border: "1px solid rgba(255, 255, 255, 0.2)",
                                  color: "#FFFFFF",
                                  borderRadius: 6,
                                  padding: test2Fullscreen ? "4px 10px" : "4px 8px",
                                  fontSize: test2Fullscreen ? 12 : 14,
                                  lineHeight: 1.1,
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  flexShrink: 0,
                                }}
                              >
                                {test2Fullscreen ? "✕ Thu nhỏ" : "⛶"}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* 5. NÚT RENDER CLIP DÀI & LƯU NHÁP TEST 2 */}
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="home-primary-btn"
                          disabled={test2Rendering}
                          onClick={renderTest2ClipVideo}
                          style={{
                            flex: 1,
                            minWidth: 240,
                            background: "linear-gradient(135deg, #00E5FF 0%, #0077B6 100%)",
                            color: "#05101A",
                            fontWeight: 900,
                            border: "none",
                            cursor: test2Rendering ? "not-allowed" : "pointer",
                            opacity: test2Rendering ? 0.7 : 1,
                          }}
                        >
                          {test2Rendering ? `⏳ ${test2JobInfo?.message || "Đang xuất clip hoàn chỉnh..."} (${test2JobInfo?.progress || 0}%)` : "🎬 Xuất Video Clip Hoàn Chỉnh (test 2 Engine)"}
                        </button>
                        <button
                          type="button"
                          onClick={saveTest2Draft}
                          title="Lưu bộ phân cảnh hiện tại để mở sửa lại sau"
                          style={{
                            padding: "10px 14px",
                            borderRadius: 9,
                            background: "rgba(0,229,255,0.12)",
                            border: "1px solid rgba(0,229,255,0.3)",
                            color: "#00E5FF",
                            fontWeight: 700,
                            fontSize: 13,
                            cursor: "pointer",
                          }}
                        >
                          💾 Lưu nháp
                        </button>
                        <button
                          type="button"
                          onClick={() => openTest2Folder("clips")}
                          style={{
                            padding: "10px 14px",
                            borderRadius: 9,
                            background: "rgba(255,255,255,0.06)",
                            border: "1px solid rgba(255,255,255,0.15)",
                            color: "#CBD5E1",
                            fontWeight: 700,
                            fontSize: 13,
                            cursor: "pointer",
                          }}
                        >
                          📂 Mở thư mục Clip
                        </button>
                      </div>

                      {test2Rendering && test2JobInfo && (
                        <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 8, background: "rgba(0, 229, 255, 0.08)", border: "1px solid rgba(0, 229, 255, 0.25)" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#00E5FF", fontWeight: 700, marginBottom: 4 }}>
                            <span>{test2JobInfo.message}</span>
                            <span>{test2JobInfo.progress}%</span>
                          </div>
                          <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
                            <div style={{ height: "100%", width: `${test2JobInfo.progress}%`, background: "linear-gradient(90deg, #00E5FF, #10B981)", transition: "width 0.3s ease" }} />
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      {/* CHẾ ĐỘ TẠO NHANH 1 CẢNH TEST 2 */}
                      <div style={{ marginBottom: 14 }}>
                        <label style={{ display: "block", marginBottom: 6, fontWeight: 700, fontSize: 13, color: "#E0E6F0" }}>
                          1. Chọn mẫu chuyển động Test 2 (9 bố cục Doanh nghiệp/Media & Công nghệ):
                        </label>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
                          {[
                            { id: "media_studio_reel", label: "🎬 Media Studio & Production Reel", desc: "Khung máy quay REC 4K, sóng âm & thẻ dịch vụ media", color: "#F59E0B", badge: "CREATIVE MEDIA PRODUCTION", title: "SẢN XUẤT NỘI DUNG CHUYÊN NGHIỆP", sub: "Biến câu chuyện thương hiệu thành những thước phim thu hút hàng triệu lượt xem", items: "Định hướng sáng tạo & kịch bản viral độc quyền\nQuay dựng TVC, Reels & Shorts chuẩn điện ảnh 4K\nMotion Graphics hiện đại tăng tỷ lệ giữ chân\nĐồng hành xây dựng hình ảnh thương hiệu dài hạn" },
                            { id: "brand_spotlight_pillars", label: "🏛️ Thương hiệu & Giá trị cốt lõi", desc: "Hào quang thương hiệu tỏa tia sáng sang trọng tới các cột trụ", color: "#38BDF8", badge: "BRAND IDENTITY & CORE VALUES", title: "NÂNG TẦM VỊ THẾ THƯƠNG HIỆU", sub: "Kết hợp tư duy chiến lược, thẩm mỹ tinh tế và công nghệ truyền thông mới", items: "Tư duy chiến lược bám sát mục tiêu tăng trưởng\nThiết kế nhận diện đồng bộ và khác biệt\nĐội ngũ sáng tạo trẻ trung giàu thực chiến\nCam kết chất lượng trên từng khung hình xuất bản" },
                            { id: "social_viral_campaign", label: "📣 Chiến dịch Viral & Độ phủ", desc: "Sóng lan tỏa đa kênh + bộ đếm Reach & ROI truyền thông", color: "#EC4899", badge: "OMNICHANNEL VIRAL CAMPAIGN", title: "PHỦ SÓNG THƯƠNG HIỆU ĐA NỀN TẢNG", sub: "Chạm đúng tệp khách hàng mục tiêu trên TikTok, Facebook Reels & YouTube", items: "Triển khai chiến dịch đa kênh đồng bộ nhất quán\nTối ưu hook 3 giây đầu giữ chân người xem\nPhân tích dữ liệu lượt xem & tỷ lệ chuyển đổi\nChuyển hóa người xem thành khách hàng trung thành" },
                            { id: "cinema_storyboard_steps", label: "🎞️ Lộ trình & Quy trình Chuyên nghiệp", desc: "Dòng thời gian đứng phát sáng nối liền 4 bước triển khai", color: "#10B981", badge: "STRATEGIC WORKFLOW PROCESS", title: "QUY TRÌNH TRIỂN KHAI BÀI BẢN", sub: "Từ ý tưởng sơ khai đến sản phẩm truyền thông hoàn chỉnh đúng tiến độ", items: "Bước 1: Nghiên cứu thương hiệu & chân dung khách hàng\nBước 2: Lên concept sáng tạo & kịch bản phân cảnh\nBước 3: Sản xuất tiền kỳ, hậu kỳ & Motion Graphic\nBước 4: Phân phối đa kênh & tối ưu hiệu quả thực tế" },
                            { id: "agent_harness_flow", label: "🤖 AI Agent Harness Swarm", desc: "Sơ đồ mạng node + hạt dữ liệu chạy dây SVG", color: "#00E5FF", badge: "200LAB AGENT HARNESS", title: "KIẾN TRÚC AI AGENT TỰ HÀNH", sub: "Tối ưu hóa context, phân tách Sub-Agents và kiểm soát độ chính xác tuyệt đối", items: "Harness kiểm soát luồng suy nghĩ & công cụ\nĐo lường chất lượng Evals trước khi Release\nTích hợp MCP Server kết nối trực tiếp dữ liệu\nTiết kiệm 70% token với Sub-Agent chuyên biệt" },
                            { id: "groq_speed_counter", label: "⚡ Groq Ultra-Speed 1000+ TPS", desc: "Đồng hồ đếm tốc độ 1,250 TPS + thanh đua x10", color: "#F59E0B", badge: "GROQ LPU INFERENCE 1000+ TPS", title: "TỐC ĐỘ XỬ LÝ PHÁ KỶ LỤC", sub: "Phản hồi tức thì không độ trễ cho ứng dụng Real-time & Voice AI", items: "1.250 Tokens/giây xử lý thời gian thực\nHạn mức 1.000 requests/ngày hoàn toàn miễn phí\nTối ưu độ trễ dưới 80ms cho mọi câu trả lời\nHỗ trợ trọn vẹn Llama 3.3, Qwen 2.5 & Mixtral" },
                            { id: "cloudflare_edge_card", label: "☁️ Cloudflare Workers & Edge", desc: "Radar quét 360° + các điểm Edge bật sáng + lật 3D", color: "#F97316", badge: "CLOUDFLARE WORKERS AI", title: "DEPLOY FULLSTACK TRÊN EDGE", sub: "Hạ tầng phân tán toàn cầu, độ trễ cực thấp, không lo bảo trì server", items: "Chạy AI inference trực tiếp tại hơn 300 thành phố\nKhông sử dụng dữ liệu khách hàng để train model\nHạn mức Neurons miễn phí cấp mới mỗi ngày\nMở rộng tự động từ 0 đến hàng triệu người dùng" },
                            { id: "viral_code_terminal", label: "💻 Dev Terminal & Live MCP", desc: "Terminal gõ lệnh từng ký tự + log chạy MCP", color: "#10B981", badge: "MODEL CONTEXT PROTOCOL (MCP)", title: "KẾT NỐI AGENT TRONG 1 DÒNG LỆNH", sub: "Đưa toàn bộ kho kiến thức & API doanh nghiệp vào Claude, Codex và Cursor", items: "Giao thức mở Model Context Protocol chuẩn quốc tế\nTự động tra cứu tài liệu và sinh code chuẩn xác\nĐồng bộ thời gian thực với database và hệ thống nội bộ\nChạy an toàn trong môi trường sandbox cô lập" },
                            { id: "cyber_bento_metrics", label: "📊 Modern Bento Grid UI", desc: "Lưới Bento KPI nhảy số + biểu đồ + vòng tròn %", color: "#8B5CF6", badge: "HIGH-PERFORMANCE TECH BENTO", title: "CHUYỂN ĐỔI SỐ TOÀN DIỆN 2026", sub: "Đột phá doanh số và tối ưu chi phí vận hành với giải pháp AI chuyên sâu", items: "Tăng trưởng 350% hiệu suất làm việc đội ngũ\nTự động hóa 90% các quy trình thủ công lặp lại\nBảo mật cấp doanh nghiệp chuẩn mã hóa đa lớp\nHỗ trợ kỹ thuật 24/7 đồng hành trọn đời dự án" },
                          ].map((t, _idx, arr) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                const isDefaultTitle = arr.some((x) => x.title === test2Title);
                                const isDefaultSub = arr.some((x) => x.sub === test2Sub);
                                const isDefaultItems = arr.some((x) => x.items === test2Items);
                                setTest2Tpl(t.id);
                                setTest2Color(t.color);
                                setTest2Badge(t.badge);
                                if (isDefaultTitle) setTest2Title(t.title);
                                if (isDefaultSub) setTest2Sub(t.sub);
                                if (isDefaultItems) setTest2Items(t.items);
                                setTest2PreviewKey((k) => k + 1);
                              }}
                              style={{
                                padding: "9px 12px", borderRadius: 9, textAlign: "left", cursor: "pointer",
                                background: test2Tpl === t.id ? "rgba(0, 229, 255, 0.18)" : "rgba(255, 255, 255, 0.04)",
                                border: `1.5px solid ${test2Tpl === t.id ? "#00E5FF" : "rgba(255, 255, 255, 0.08)"}`,
                                color: test2Tpl === t.id ? "#FFFFFF" : "#9AA0B2",
                                transition: "all 0.15s ease"
                              }}
                            >
                              <div style={{ fontWeight: 800, fontSize: 13, color: test2Tpl === t.id ? "#00E5FF" : "#D0D6E4" }}>{t.label}</div>
                              <div style={{ fontSize: 11, marginTop: 2, opacity: 0.85 }}>{t.desc}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div style={{ marginBottom: 16 }}>
                        <label style={{ display: "block", marginBottom: 6, fontWeight: 700, fontSize: 12.5, color: "#E0E6F0" }}>
                          2. Kiểu hoạt ảnh chuyển động (Motion Style):
                        </label>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {[
                            { id: "auto", label: "🎯 Tự động theo mẫu" },
                            { id: "apple_editorial", label: "✨ Sang trọng Keynote" },
                            { id: "cinema_focus", label: "🎥 Điện ảnh Thu phóng" },
                            { id: "bounce_social", label: "🎯 Bật nảy Viral Social" },
                            { id: "elegant_wipe", label: "🪟 Mở màn lụa" },
                            { id: "kinetic_pop", label: "💥 Chữ nhảy từng từ" },
                            { id: "whip_slide", label: "⚡ Lia trượt tốc độ" },
                            { id: "flip_3d", label: "🧊 Lật khối 3D" },
                            { id: "glitch_cyber", label: "🔮 Glitch Neon" },
                            { id: "type_stream", label: "⌨️ Quét sáng gõ chữ" },
                          ].map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => {
                                setTest2Anim(a.id);
                                setTest2PreviewKey((k) => k + 1);
                              }}
                              style={{
                                padding: "6px 10px",
                                borderRadius: 7,
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: "pointer",
                                background: test2Anim === a.id ? `${test2Color || "#00E5FF"}28` : "rgba(255,255,255,0.04)",
                                border: `1.5px solid ${test2Anim === a.id ? (test2Color || "#00E5FF") : "rgba(255,255,255,0.1)"}`,
                                color: test2Anim === a.id ? "#FFFFFF" : "#94A3B8",
                              }}
                            >
                              {a.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div style={{ marginBottom: 14 }}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                          <div>
                            <label style={{ fontSize: 12, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Nhãn Badge trên cùng:</label>
                            <input
                              type="text"
                              value={test2Badge}
                              onChange={(e) => setTest2Badge(e.target.value)}
                              style={{ width: "100%", padding: "8px 12px", borderRadius: 8, background: "#11141A", border: "1px solid #2B303C", color: "#FFFFFF", fontSize: 13, boxSizing: "border-box" }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 12, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Bảng phối màu Studio:</label>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              {[
                                { id: "editorial_gold", label: "Luxury Gold", c1: "#F59E0B", c2: "#FDE68A" },
                                { id: "warm_cream", label: "Cream Sáng", c1: "#2563EB", c2: "#F97316" },
                                { id: "ocean_aurora", label: "Aurora", c1: "#22D3EE", c2: "#818CF8" },
                                { id: "sunset_crimson", label: "Sunset", c1: "#FB7185", c2: "#FBBF24" },
                                { id: "emerald_mint", label: "Emerald", c1: "#10B981", c2: "#2DD4BF" },
                                { id: "apple_titanium", label: "Titanium", c1: "#60A5FA", c2: "#E2E8F0" },
                              ].map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  title={p.label}
                                  onClick={() => { setTest2Palette(p.id); setTest2Color(p.c1); }}
                                  style={{ width: 32, height: 32, borderRadius: 8, background: `linear-gradient(135deg, ${p.c1}, ${p.c2})`, border: test2Palette === p.id ? "2px solid #FFFFFF" : "1px solid rgba(255,255,255,0.2)", cursor: "pointer" }}
                                />
                              ))}
                            </div>
                          </div>
                        </div>

                        <div style={{ marginBottom: 10 }}>
                          <label style={{ fontSize: 12, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Tiêu đề chính (Headline):</label>
                          <input
                            type="text"
                            value={test2Title}
                            onChange={(e) => setTest2Title(e.target.value)}
                            style={{ width: "100%", padding: "8px 12px", borderRadius: 8, background: "#11141A", border: "1px solid #2B303C", color: "#FFFFFF", fontSize: 13.5, fontWeight: 700, boxSizing: "border-box" }}
                          />
                        </div>

                        <div style={{ marginBottom: 10 }}>
                          <label style={{ fontSize: 12, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Mô tả phụ (Subtitle):</label>
                          <input
                            type="text"
                            value={test2Sub}
                            onChange={(e) => setTest2Sub(e.target.value)}
                            style={{ width: "100%", padding: "8px 12px", borderRadius: 8, background: "#11141A", border: "1px solid #2B303C", color: "#D1D5DB", fontSize: 13, boxSizing: "border-box" }}
                          />
                        </div>

                        <div style={{ marginBottom: 10 }}>
                          <label style={{ fontSize: 12, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Các điểm nổi bật (Feature cards, mỗi dòng 1 ý):</label>
                          <textarea
                            rows={3}
                            value={test2Items}
                            onChange={(e) => setTest2Items(e.target.value)}
                            style={{ width: "100%", padding: "8px 12px", borderRadius: 8, background: "#11141A", border: "1px solid #2B303C", color: "#FFFFFF", fontSize: 13, lineHeight: 1.4, boxSizing: "border-box" }}
                          />
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
                          <div>
                            <label style={{ fontSize: 12, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Tỉ lệ khung hình:</label>
                            <select
                              value={test2Aspect}
                              onChange={(e) => setTest2Aspect(e.target.value)}
                              style={{ width: "100%", padding: "8px 12px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 13 }}
                            >
                              <option value="9:16">📱 9:16 (TikTok · Reels)</option>
                              <option value="16:9">💻 16:9 (YouTube · Ngang)</option>
                              <option value="1:1">⬛ 1:1 (Vuông Instagram)</option>
                            </select>
                          </div>
                          <div>
                            <label style={{ fontSize: 12, color: "#A0A8B8", marginBottom: 4, display: "block" }}>Thời lượng (giây):</label>
                            <select
                              value={String(test2Duration)}
                              onChange={(e) => setTest2Duration(Number(e.target.value))}
                              style={{ width: "100%", padding: "8px 12px", borderRadius: 8, background: "#1A1D24", border: "1px solid #333946", color: "#FFFFFF", fontSize: 13 }}
                            >
                              <option value="5">5 giây (Teaser)</option>
                              <option value="6">6 giây (Chuẩn)</option>
                              <option value="10">10 giây (Story)</option>
                              <option value="15">15 giây (Giới thiệu đầy đủ)</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {test2Html && (
                        <div style={{ marginBottom: 14 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                            <span style={{ fontSize: 12.5, fontWeight: 700, color: "#00E5FF" }}>👁️ Trình xem trước Test 2 (1 cảnh):</span>
                          </div>
                          <HtmlPreviewPlayer
                            html={test2Html}
                            aspect={test2Aspect}
                            durationSec={test2Duration}
                            accent={test2Color || "#00E5FF"}
                            bg="#000000"
                            title="Preview test 2"
                            previewKey={test2PreviewKey}
                            onReload={() => { updateTest2Preview(); setTest2PreviewKey((k) => k + 1); }}
                          />
                        </div>
                      )}

                      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10 }}>
                        <button
                          type="button"
                          disabled={test2Rendering}
                          onClick={renderTest2Video}
                          style={{
                            flex: 1,
                            padding: "12px 18px",
                            background: test2Rendering ? "rgba(0, 229, 255, 0.3)" : "linear-gradient(135deg, #00E5FF 0%, #0077B6 100%)",
                            color: "#000000",
                            fontWeight: 900,
                            fontSize: 14,
                            borderRadius: 9,
                            border: "none",
                            cursor: test2Rendering ? "not-allowed" : "pointer",
                            boxShadow: "0 4px 14px rgba(0, 229, 255, 0.35)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 8
                          }}
                        >
                          {test2Rendering ? "⏳ Đang render video MP4 bằng test 2 Engine..." : "🚀 Render Video MP4 (1 cảnh nhanh)"}
                        </button>

                        <button
                          type="button"
                          onClick={() => openTest2Folder("clips")}
                          title="Mở thư mục test2_renders\\clips trên máy"
                          style={{
                            padding: "12px 14px",
                            background: "rgba(255,255,255,0.06)",
                            border: "1px solid rgba(255,255,255,0.12)",
                            color: "#FFFFFF",
                            borderRadius: 9,
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 6
                          }}
                        >
                          📂 Mở thư mục
                        </button>
                      </div>
                    </>
                  )}

                  {/* DANH SÁCH DỰ ÁN & VIDEO ĐÃ TẠO TRONG CHẾ ĐỘ TEST 2 (TÁCH BIỆT) */}
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12.5, color: "#00E5FF", fontWeight: 800 }}>
                        📂 Chọn Dự án & Video đã tạo ({test2Renders.length}):
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          onClick={createNewTest2Project}
                          title="Tạo một dự án mới mặc định"
                          style={{
                            background: "rgba(0, 229, 255, 0.12)",
                            border: "1px solid rgba(0, 229, 255, 0.35)",
                            color: "#00E5FF",
                            borderRadius: 6,
                            padding: "3px 9px",
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: "pointer"
                          }}
                        >
                          ＋ Dự án mới
                        </button>
                        <button
                          type="button"
                          onClick={() => openTest2Folder("projects")}
                          title={test2ProjectsDir}
                          style={{
                            background: "rgba(255,255,255,0.05)",
                            border: "1px solid rgba(255,255,255,0.14)",
                            color: "#CBD5E1",
                            borderRadius: 6,
                            padding: "3px 8px",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer"
                          }}
                        >
                          📁 Dự án (projects\)
                        </button>
                        <button
                          type="button"
                          onClick={() => openTest2Folder("clips")}
                          title={test2Dir}
                          style={{
                            background: "rgba(16, 185, 129, 0.12)",
                            border: "1px solid rgba(16, 185, 129, 0.32)",
                            color: "#34D399",
                            borderRadius: 6,
                            padding: "3px 8px",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer"
                          }}
                        >
                          🎬 Clip (clips\)
                        </button>
                      </div>
                    </div>
                    {test2Renders.length === 0 ? (
                      <div style={{ padding: "10px 12px", borderRadius: 8, background: "rgba(0,0,0,0.22)", border: "1px dashed rgba(255,255,255,0.12)", color: "#94A3B8", fontSize: 12 }}>
                        Chưa có dự án hoặc clip nào trong thư mục riêng. Bấm <b>💾 Lưu nháp</b> hoặc <b>🎬 Xuất Video Clip Hoàn Chỉnh</b> để lưu vào đây.
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {test2Renders.slice(0, 20).map((r, idx) => {
                          const isCurrent = Boolean(test2ActiveProjName && test2ActiveProjName === r.name);
                          return (
                            <div
                              key={r.name || idx}
                              onClick={() => {
                                if (r.project) {
                                  loadTest2ProjectData(r.project, r.name);
                                } else if (r.url) {
                                  if (test2Playing) toggleTest2Play();
                                  setWatchClipModal({ title: r.title || r.name, url: r.url });
                                }
                              }}
                              title={r.project ? "Bấm để mở dự án này chỉnh sửa & xem trước" : (r.url ? "Bấm để phát video đã render" : "")}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                padding: "7px 10px",
                                background: isCurrent ? "rgba(0, 229, 255, 0.12)" : "rgba(0,0,0,0.3)",
                                border: isCurrent ? "1px solid rgba(0, 229, 255, 0.55)" : "1px solid rgba(255,255,255,0.06)",
                                borderRadius: 7,
                                fontSize: 12,
                                gap: 10,
                                cursor: (r.project || r.url) ? "pointer" : "default",
                              }}
                            >
                              <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6 }}>
                                <span>{r.is_draft ? "📝" : "🎬"}</span>
                                <span style={{ color: isCurrent ? "#00E5FF" : "#E0E6F0", fontWeight: 700 }}>{r.title || r.name}</span>
                                {isCurrent && (
                                  <span style={{ fontSize: 10, background: "#00E5FF", color: "#061018", padding: "1px 6px", borderRadius: 99, fontWeight: 900 }}>Đang mở</span>
                                )}
                                <span style={{ color: "#64748B", fontSize: 11 }}>
                                  {r.is_draft ? "(Bản nháp)" : `(${r.size_mb} MB)`}
                                </span>
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                                {r.project && (
                                  <button
                                    type="button"
                                    onClick={() => loadTest2ProjectData(r.project, r.name)}
                                    title="Nạp lại toàn bộ phân cảnh và nội dung của dự án này để sửa & xem trước"
                                    style={{
                                      background: isCurrent ? "#00E5FF" : "rgba(0, 229, 255, 0.14)",
                                      border: "1px solid rgba(0, 229, 255, 0.4)",
                                      color: isCurrent ? "#05101A" : "#00E5FF",
                                      borderRadius: 5,
                                      padding: "3px 8px",
                                      fontSize: 11.5,
                                      fontWeight: 800,
                                      cursor: "pointer"
                                    }}
                                  >
                                    {isCurrent ? "✓ Đang chọn" : "📂 Chọn mở"}
                                  </button>
                                )}
                                {r.url && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (test2Playing) toggleTest2Play();
                                      setWatchClipModal({ title: r.title || r.name, url: r.url });
                                    }}
                                    title="Phát trực tiếp file MP4 đã có sẵn trong thư mục"
                                    style={{
                                      background: "rgba(16, 185, 129, 0.16)",
                                      border: "1px solid rgba(16, 185, 129, 0.4)",
                                      color: "#34D399",
                                      borderRadius: 5,
                                      padding: "3px 9px",
                                      fontSize: 11.5,
                                      fontWeight: 800,
                                      cursor: "pointer"
                                    }}
                                  >
                                    ▶ Xem MP4
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => deleteTest2Render(r.name)}
                                  title={`Xóa ${r.name}`}
                                  style={{
                                    background: "rgba(239, 68, 68, 0.14)",
                                    border: "1px solid rgba(239, 68, 68, 0.35)",
                                    color: "#F87171",
                                    borderRadius: 5,
                                    padding: "3px 8px",
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    cursor: "pointer"
                                  }}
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
                </div>
              ) : creationMode === "test3" ? (
                <Test3View back={() => setCreationMode("upload")} embedded openFull={openTest3} />
              ) : (
                <div className={`drop ${over ? "over" : ""}`} onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
                  onDrop={(e) => { e.preventDefault(); setOver(false); uploadAll(e.dataTransfer.files); }}>
                  <div className="big">{up !== null ? `Đang tải lên ${Math.round(up * 100)}%` : "Kéo thả video vào đây"}</div>
                  <small>Thả được NHIỀU file 1 lần: video quay thô + ảnh / video tư liệu để chèn vào · MP4, MOV, JPG, PNG…<br />
                    Chỉ có <b>file ghi âm giọng đọc</b> (MP3, M4A, WAV)? Thả vào — app tự tìm hình phủ kín theo từng câu, ghép thành video hoàn chỉnh.</small>
                  <input ref={fileRef} type="file" multiple accept="video/*,image/*,audio/*,.mkv,.mts" hidden onChange={(e) => { const f = e.target.files; f && uploadAll(f); e.target.value = ""; }} />
                  {up !== null && <div className="bar"><div style={{ width: `${up * 100}%` }} /></div>}
                </div>
              )
            ) : (
              <div>
                <div className={`drop mini ${over ? "over" : ""}`} onClick={() => extraRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
                  onDrop={(e) => { e.preventDefault(); setOver(false); uploadAll(e.dataTransfer.files); }}>
                  <b>＋ Thả thêm ảnh / video tư liệu</b> <small>{extras.note || (extras.n ? `Đã thêm ${extras.n} tư liệu (không giới hạn, bấm để thêm tiếp) — app dùng trước, thiếu thì tự tạo ảnh` : "Không giới hạn số lượng: app dùng trước tư liệu của bạn, thiếu thì tự tạo ảnh minh họa")}</small>
                  {extras.note && (
                    <div style={{ marginTop: 6, height: 3, background: "rgba(255,255,255,0.12)", borderRadius: 2, overflow: "hidden", width: "100%" }}>
                      <div style={{
                        height: "100%",
                        background: "#FFC400",
                        width: extras.note.match(/(\d+)%/) ? `${extras.note.match(/(\d+)%/)?.[1]}%` : "100%",
                        transition: "width 0.2s ease"
                      }} />
                    </div>
                  )}
                  <input ref={extraRef} type="file" multiple accept="video/*,image/*" hidden onChange={(e) => { const f = e.target.files; f && uploadAll(f); e.target.value = ""; }} />
                </div>
                {extraFiles.length > 0 && (
                  <div className="extras-gallery">
                    <div className="extras-header">
                      <b>📂 Danh sách tư liệu đã thêm ({extraFiles.length})</b>
                      <small>Ảnh & video này sẽ được AI ưu tiên chèn vào đúng bối cảnh</small>
                    </div>
                    <div className="extras-grid">
                      {extraFiles.map((f, i) => (
                        <div key={i} className="extra-item" title={f.name}>
                          <div className="extra-thumb">
                            {f.type === "image" ? (
                              <img src={f.url} alt={f.name} />
                            ) : (
                              <div className="extra-vid">
                                {f.thumb ? <img src={f.thumb} alt={f.name} /> : <div className="vid-ph">▶</div>}
                                <span className="extra-tag">Video</span>
                              </div>
                            )}
                            <button
                              type="button"
                              className="extra-del"
                              title={`Xóa ${f.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                removeExtra(f);
                              }}
                            >
                              ✕
                            </button>
                          </div>
                          <span className="extra-name">{f.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="srcbox">
                  {proj.thumb ? <img src={proj.thumb} /> : <div className="ph" />}
                  <div>
                    <b>{proj.name}</b>
                    <div className="pills">
                      <span className="pill">{proj.info.width}×{proj.info.height}</span>
                      <span className="pill o">{proj.info.aspect_label} · {({ doc: "Dọc", ngang: "Ngang", vuong: "Vuông" } as any)[proj.info.orientation]}</span>
                      <span className="pill">{fmtShort(proj.info.duration)}</span>
                    </div>
                    <button className="link" onClick={() => { setProj(null); setJob(null); setExtras({ n: 0, note: "" }); }}>↺ Chọn video khác</button>
                  </div>
                </div>
              </div>
            )}

            {creationMode === "upload" && recent.length > 0 && !proj && (
              <>
                <div className="label" style={{ marginTop: 18 }}>Dự án gần đây (Tải file lên · projects/)</div>
                <div className="recent">
                  {recent.slice(0, showAll ? 999 : 8).map((r) => (
                    <div key={r.project} className="rc-wrap">
                      <button className="rc" onClick={() => (r.has_plan ? open(r.project) : setProj(r))}>
                        {r.thumb ? <img src={r.thumb} /> : <div className="ph" />}
                        <span>{r.name}</span><small>{r.has_plan ? "Mở bản nháp" : "Chưa dựng"}</small>
                      </button>
                      <button className="rc-del" title="Xóa dự án" onClick={() => delProject(r)}>✕</button>
                    </div>
                  ))}
                </div>
                {recent.length > 8 && <button className="link" onClick={() => setShowAll(!showAll)}>{showAll ? "Thu gọn" : `Xem tất cả (${recent.length})`}</button>}
              </>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-h"><span className="num">2</span><h2>Phong cách & kích thước</h2>
            <button className="ghost sm" style={{ marginLeft: "auto" }} onClick={openSettings}>⚙ Cài đặt</button></div>
          <div className="card-b">
            <label className="opt auto-opt"><div><b>⚡ Thả video là tự dựng</b><small>Theo phong cách mặc định: <b>{catalog?.templates?.[defTpl]?.label || "chưa chọn"}</b></small></div>
              <input type="checkbox" className="sw" checked={auto} onChange={(e) => saveDef({ auto_build: e.target.checked, default_template: defTpl || template })} /></label>
            <div className="row" style={{ justifyContent: "space-between" }}><div className="label">Template</div>
              {template !== defTpl && catalog?.templates?.[template] && <button className="link" onClick={() => saveDef({ default_template: template })}>★ Đặt “{catalog?.templates?.[template]?.label}” làm mặc định</button>}</div>
            <div className="tpls">
              {modeTpls.map(([k, v]: any) => (
                <button key={k} className={`tpl ${template === k ? "on" : ""}`} onClick={() => setTemplate(k)}>
                  <b>{v.label}</b><small>{v.user ? (v.desc || "Phong cách tự học") : catalog.presets[v.preset]}</small>
                </button>
              ))}
              {creationMode === "upload" && (
                <button className="tpl add" onClick={openStyles}><b>＋ Học phong cách mới</b><small>Dán link video mẫu</small></button>
              )}
            </div>
            <div className="label" style={{ marginTop: 14 }}>Kích thước xuất (đổi lại được trong bản nháp)</div>
            <div className="chips">
              {ASPECTS.filter((a) => a.v !== "custom").map((a) => (
                <button key={a.v} className={`chip ${aspects[0] === a.v ? "on" : ""}`}
                  onClick={() => setAspects([a.v])}>
                  <b>{a.v === "goc" && proj ? `Gốc ${proj.info.aspect_label}` : a.t}</b><small>{a.s}</small>
                </button>
              ))}
            </div>
            <div className="label" style={{ marginTop: 14 }}>Khi đổi tỷ lệ, lấp khung bằng</div>
            <div className="seg">{FILLS.map((f) => <button key={f.v} className={fill === f.v ? "on" : ""} onClick={() => setFill(f.v)}>{f.t}</button>)}</div>
            <div className="ai-note-box">
              <div className="ai-note-header">
                <b>📝 Ghi chú cho AI</b>
                <small>không bắt buộc</small>
              </div>
              <textarea
                className="ai-note-textarea"
                rows={2}
                placeholder="Bạn muốn edit video thế nào? (không bắt buộc) — ví dụ: giữ đoạn mở đầu, nhấn mạnh 3 bước, chữ nhấn màu cam, nhạc sôi động..."
                value={aiNote}
                onChange={(e) => setAiNote(e.target.value)}
              />
              <div className="ai-note-chips">
                {["Giữ đoạn mở đầu", "Nhấn mạnh các con số", "Chữ nhấn to hơn, màu cam", "Nhạc sôi động hơn", "Bớt hiệu ứng nửa sau"].map((c) => (
                  <button key={c} type="button" className="ai-note-chip" onClick={() => addAiNoteChip(c)}>+ {c}</button>
                ))}
              </div>
            </div>
            <label className="opt"><div><b>Lọc ồn & chuẩn âm lượng</b><small>Giọng rõ, to đều theo chuẩn mạng xã hội</small></div>
              <input type="checkbox" className="sw" checked={opts.denoise} onChange={(e) => setOpts({ ...opts, denoise: e.target.checked })} /></label>
            <button className="go" disabled={!proj || !!running} onClick={() => build()}>{running ? "⏳ Đang dựng bản nháp…" : "🚀 Dựng bản nháp ngay"}</button>
          </div>
        </section>

        {job && (
          <section className="card span2" ref={jobCard as any}>
            <div className="card-h"><span className="num">3</span><h2>{job.status === "xong" ? "Bản nháp xong — đang mở…" : job.status === "loi" ? "Có lỗi" : "Đang dựng bản nháp"}</h2></div>
            <div className="card-b">
              <div className="ptop"><span>{job.message}</span><span className="pct">{Math.round(job.progress * 100)}%</span></div>
              <div className="bar big"><div style={{ width: `${job.progress * 100}%` }} /></div>
              <ul className="steps">{job.steps.map((s) => <li key={s.key} className={s.state}><span className="ic" /><span>{s.label}{s.message && <small>{s.message}</small>}</span></li>)}</ul>
              {job.status === "dang_chay" && <button className="ghost" onClick={() => api(`/api/projects/${proj!.project}/cancel/analyze`, { method: "POST" })}>Hủy</button>}
              {job.error && <div className="err">Lỗi: {job.error}</div>}
            </div>
          </section>
        )}
      </main>
      {ask && (
        <div className="modal" onPointerDown={(e) => e.target === e.currentTarget && setAsk(null)}>
          <div className="dlg ask-dlg">
            <h2>Trước khi dựng</h2>
            <div className="hint">“{ask.p.name}” · dài {fmtShort(ask.p.info?.duration || 0)}</div>
            <div className="label">Nội dung video</div>
            <label className={`askopt ${ask.mode === "keep" ? "on" : ""}`}><input type="radio" checked={ask.mode === "keep"} onChange={() => setAsk({ ...ask, mode: "keep" })} />
              <div><b>Giữ nguyên nội dung</b><small>Vẫn cắt khoảng lặng, câu nói lại / vấp, tiếng ờ ừm à — không bỏ ý nào</small></div></label>
            <label className={`askopt ${ask.mode === "condense" ? "on" : ""}`}><input type="radio" checked={ask.mode === "condense"} onChange={() => setAsk({ ...ask, mode: "condense" })} />
              <div><b>✂ Rút gọn — chỉ giữ nội dung chính</b><small>Đọc cả bài theo từng ý rồi mới bỏ phần thừa trong câu chuyện (lan man, lạc đề, lặp ý, đoạn thao tác chờ); luôn giữ mở đầu, ý chính và lời kêu gọi cuối. Phần bị bỏ hiện gạch ngang ở tab Lời thoại — bấm để lấy lại.</small>
                {ask.mode === "condense" && <div className="seg four" onClick={(e) => e.preventDefault()}>
                  {[["auto", "Tự động"], ["60", "~60 giây"], ["90", "~90 giây"], ["180", "~3 phút"]].map(([v, t]) =>
                    <button key={v} className={ask.target === v ? "on" : ""} onClick={() => setAsk({ ...ask, target: v })}>{t}</button>)}
                </div>}
              </div></label>
            <div className="hint">🖼 Ảnh minh họa: luôn tự chèn — dùng ảnh/video bạn gửi trước{extras.n ? ` (${extras.n} tư liệu)` : ""}, thiếu thì app tự tạo. Luôn cắt câu nói lại, tiếng ờ/ừm/à.</div>
            <div className="ai-note-box">
              <div className="ai-note-header">
                <b>📝 Ghi chú cho AI</b>
                <small>không bắt buộc</small>
              </div>
              <textarea
                className="ai-note-textarea"
                rows={2}
                placeholder="Bạn muốn edit video thế nào? (không bắt buộc) — ví dụ: giữ đoạn mở đầu, nhấn mạnh 3 bước, chữ nhấn màu cam, nhạc sôi động..."
                value={aiNote}
                onChange={(e) => setAiNote(e.target.value)}
              />
              <div className="ai-note-chips">
                {["Giữ đoạn mở đầu", "Nhấn mạnh các con số", "Chữ nhấn to hơn, màu cam", "Nhạc sôi động hơn", "Bớt hiệu ứng nửa sau"].map((c) => (
                  <button key={c} type="button" className="ai-note-chip" onClick={() => addAiNoteChip(c)}>+ {c}</button>
                ))}
              </div>
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="ghost" onClick={() => setAsk(null)}>Hủy</button>
              <button className="go" style={{ flex: 1, margin: 0 }} onClick={() => doBuild(ask.p, ask)}>Dựng bản nháp</button>
            </div>
          </div>
        </div>
      )}
      {watchClipModal && (
        <div
          className="modal"
          style={{ zIndex: 10000 }}
          onPointerDown={(e) => e.target === e.currentTarget && setWatchClipModal(null)}
        >
          <div className="dlg" style={{ maxWidth: 860, width: "92vw", padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, gap: 10 }}>
              <b style={{ color: "#00E5FF", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                🎬 {watchClipModal.title}
              </b>
              <button
                type="button"
                className="ghost sm"
                onClick={() => setWatchClipModal(null)}
              >
                ✕ Đóng
              </button>
            </div>
            <video
              ref={watchVideoRef}
              src={watchClipModal.url}
              controls
              autoPlay
              onPointerUp={(e) => e.currentTarget.blur()}
              style={{ width: "100%", maxHeight: "76vh", borderRadius: 10, background: "#000000", display: "block" }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
