import React, { useEffect, useState } from "react";
import type { Plan } from "../composition/types";
import { api, ASPECTS, FILLS } from "./api";

const RES_OPTIONS = [
  { v: 360, label: "360p", desc: "Siêu nhẹ · Cực nhanh" },
  { v: 480, label: "480p", desc: "Tiết kiệm dung lượng" },
  { v: 720, label: "720p HD", desc: "Chuẩn nét mạng XH" },
  { v: 1080, label: "1080p Full HD", desc: "⭐ Khuyên dùng · Nét nhất" },
  { v: 1440, label: "2K (1440p)", desc: "Siêu nét QHD" },
  { v: 2160, label: "4K (2160p)", desc: "Cực nét UHD" },
];

const FPS_OPTIONS = [
  { v: 24, label: "24 fps", desc: "Điện ảnh (Film)" },
  { v: 25, label: "25 fps", desc: "Chuẩn PAL" },
  { v: 30, label: "30 fps", desc: "Tiêu chuẩn (Mặc định)" },
  { v: 50, label: "50 fps", desc: "Mượt mà 50p" },
  { v: 60, label: "60 fps", desc: "Siêu mượt (60 fps)" },
  { v: 120, label: "120 fps", desc: "Cực mượt (120 fps)" },
];

function getAspectDims(aspect: string, res: number, src: { width: number; height: number }, cw: number, ch: number) {
  if (aspect === "custom") {
    const scale = res / Math.max(1, Math.min(cw, ch));
    return { w: Math.round((cw * scale) / 2) * 2, h: Math.round((ch * scale) / 2) * 2 };
  }
  if (aspect === "goc") {
    const scale = res / Math.max(1, Math.min(src.width, src.height));
    return { w: Math.round((src.width * scale) / 2) * 2, h: Math.round((src.height * scale) / 2) * 2 };
  }
  const baseMap: Record<string, [number, number]> = {
    "9:16": [1080, 1920],
    "16:9": [1920, 1080],
    "1:1": [1080, 1080],
    "4:5": [1080, 1350],
    "3:4": [1080, 1440],
  };
  const base = baseMap[aspect] || [1080, 1920];
  const scale = res / 1080;
  return { w: Math.round((base[0] * scale) / 2) * 2, h: Math.round((base[1] * scale) / 2) * 2 };
}

export const ExportDialog: React.FC<{ pid: string; plan: Plan; defAspect: string; defFill: string; close: () => void }> = ({ pid, plan, defAspect, defFill, close }) => {
  const [aspects, setAspects] = useState<string[]>([defAspect]);
  const [fill, setFill] = useState(defFill);
  const [cw, setCw] = useState(1080), [ch, setCh] = useState(1920);
  const [res, setRes] = useState<number>(1080);
  const [fps, setFps] = useState<number>(() => {
    const srcFps = Math.round(plan?.source?.fps || 30);
    return srcFps >= 90 ? 120 : srcFps >= 45 ? 60 : 30;
  });
  const [job, setJob] = useState<any>(null);
  const [outs, setOuts] = useState<any[]>([]);

  // Đa kênh caption & post state
  const [captionData, setCaptionData] = useState<any>({
    title: (plan as any).title || "",
    caption: (plan as any).caption || "",
    hashtags: (plan as any).hashtags || [],
    platforms: (plan as any).platforms || {},
  });
  const [platform, setPlatform] = useState<"tiktok" | "facebook" | "linkedin" | "x">("tiktok");
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [loadingCap, setLoadingCap] = useState(false);
  const [uploadingMuse, setUploadingMuse] = useState<string | null>(null);
  const [museToast, setMuseToast] = useState<string | null>(null);

  const uploadToMuse = async (file: string) => {
    setUploadingMuse(file);
    try {
      const res = await api(`/api/projects/${pid}/outputs/${file}/upload-muse`, { method: "POST" });
      if (res?.ok) {
        await loadOuts();
        setMuseToast("✓ Đã tải video lên Muse.ai thành công!");
        setTimeout(() => setMuseToast(null), 3500);
      }
    } catch (err: any) {
      alert(err.message || "Không thể tải lên Muse.ai. Vui lòng kiểm tra lại Muse.ai API Key trong Cài đặt.");
    } finally {
      setUploadingMuse(null);
    }
  };

  const copyText = (text: string, msg: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      setMuseToast(msg);
      setTimeout(() => setMuseToast(null), 2500);
    });
  };

  const loadOuts = () => api(`/api/projects/${pid}/outputs`).then(setOuts).catch(() => {});

  useEffect(() => {
    loadOuts();
    api(`/api/projects/${pid}/job/export`).then((j) => { if (j.status === "dang_chay") { setJob(j); poll(); } }).catch(() => {});
    // Nếu chưa có caption/title, tự gọi AI sinh luôn
    if (!captionData.caption) {
      setLoadingCap(true);
      api(`/api/projects/${pid}/ai-caption`, { method: "POST" })
        .then((res) => {
          if (res) {
            setCaptionData({
              title: res.title || "",
              caption: res.caption || "",
              hashtags: res.hashtags || [],
              platforms: res.platforms || {},
            });
          }
        })
        .catch(() => {})
        .finally(() => setLoadingCap(false));
    }
  }, [pid]);

  const poll = () => {
    const t = setInterval(async () => {
      const j = await api(`/api/projects/${pid}/job/export`);
      setJob(j);
      if (["xong", "loi", "huy"].includes(j.status)) { clearInterval(t); loadOuts(); }
    }, 1200);
  };

  const start = async () => {
    if (starting || running) return;
    setStarting(true);
    const outputs = aspects.map((a) => {
      const d = getAspectDims(a, res, plan.source, cw, ch);
      return {
        aspect: a,
        fill,
        width: d.w,
        height: d.h,
        res,
        fps,
      };
    });
    try {
      setJob({
        id: "starting",
        kind: "export",
        status: "dang_chay",
        progress: 0.02,
        message: "Đang khởi tạo tiến trình xuất video...",
        steps: [
          { key: "chuan_bi", label: "Chuẩn bị tài nguyên", state: "dang_chay" },
          { key: "dung", label: "Dựng video & render", state: "cho" }
        ]
      } as any);
      const resJob = await api(`/api/projects/${pid}/export`, { body: { outputs, options: { res, fps } } });
      setJob(resJob);
      poll();
    } catch (e: any) {
      alert(e.message);
      setJob(null);
    } finally {
      setStarting(false);
    }
  };

  const running = job?.status === "dang_chay";

  // Chuẩn bị nội dung bài viết theo nền tảng đang chọn
  const tagsStr = (captionData.hashtags || []).join(" ");
  const currentPost =
    captionData.platforms?.[platform] ||
    (platform === "tiktok"
      ? `${captionData.caption || ""}\n\n${tagsStr}`
      : platform === "facebook"
      ? `${captionData.title ? `${captionData.title}\n\n` : ""}${captionData.caption || ""}\n\n${tagsStr}`
      : platform === "linkedin"
      ? `${captionData.title ? `${captionData.title}\n\n` : ""}${captionData.caption || ""}\n\n${tagsStr}`
      : `${(captionData.title || captionData.caption || "").slice(0, 200)}\n\n${tagsStr}`);

  const copyPost = () => {
    if (!currentPost) return;
    navigator.clipboard?.writeText(currentPost).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    });
  };

  const platformNames: Record<string, string> = {
    tiktok: "TikTok / Reels",
    facebook: "Facebook Reels",
    linkedin: "LinkedIn",
    x: "X (Twitter)",
  };

  return (
    <div className="modal" onPointerDown={(e) => e.target === e.currentTarget && !running && close()}>
      <div className="dlg" style={{ maxWidth: 700, maxHeight: "92vh", overflowY: "auto" }}>
        <div className="row">
          <h2>Xuất video & Bài đăng</h2>
          <div className="grow" />
          <button className="ghost sm" onClick={close}>Đóng</button>
        </div>

        <div className="label">1. Kích thước & Tỷ lệ khung hình · chọn được nhiều</div>
        <div className="chips">
          {ASPECTS.map((a) => {
            const d = getAspectDims(a.v, res, plan.source, cw, ch);
            return (
              <button
                key={a.v}
                className={`chip ${aspects.includes(a.v) ? "on" : ""}`}
                onClick={() => setAspects((s) => (s.includes(a.v) ? (s.length > 1 ? s.filter((x) => x !== a.v) : s) : [...s, a.v]))}
              >
                <b>{a.v === "goc" ? `Gốc (${d.w}×${d.h})` : a.t}</b>
                <small>{a.s} · {d.w}×{d.h}</small>
              </button>
            );
          })}
        </div>

        {aspects.includes("custom") && (
          <div className="row" style={{ marginTop: 6 }}>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>Tùy chỉnh:</span>
            <input type="number" value={cw} onChange={(e) => setCw(+e.target.value)} style={{ width: 80 }} /> ×{" "}
            <input type="number" value={ch} onChange={(e) => setCh(+e.target.value)} style={{ width: 80 }} /> px
          </div>
        )}

        <div className="label" style={{ marginTop: 14 }}>
          2. Độ phân giải video · {res}p ({RES_OPTIONS.find((r) => r.v === res)?.label})
        </div>
        <div className="chips" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(105px, 1fr))" }}>
          {RES_OPTIONS.map((r) => (
            <button
              key={r.v}
              className={`chip ${res === r.v ? "on" : ""}`}
              onClick={() => setRes(r.v)}
            >
              <b>{r.label}</b>
              <small>{r.desc}</small>
            </button>
          ))}
        </div>

        <div className="label" style={{ marginTop: 14 }}>
          3. Tốc độ khung hình (FPS) · {fps} fps
        </div>
        <div className="seg" style={{ gridTemplateColumns: "repeat(6, minmax(0, 1fr))" }}>
          {FPS_OPTIONS.map((f) => (
            <button
              key={f.v}
              className={fps === f.v ? "on" : ""}
              onClick={() => setFps(f.v)}
              title={f.desc}
            >
              <b>{f.label}</b>
              <div style={{ fontSize: 10, color: fps === f.v ? "inherit" : "var(--muted)", marginTop: 2 }}>{f.desc}</div>
            </button>
          ))}
        </div>

        <div className="label" style={{ marginTop: 14 }}>4. Khi đổi tỷ lệ, lấp khung bằng</div>
        <div className="seg">
          {FILLS.map((f) => (
            <button key={f.v} className={fill === f.v ? "on" : ""} onClick={() => setFill(f.v)}>
              {f.t}
            </button>
          ))}
        </div>

        <div className="hint" style={{ marginTop: 12 }}>
          💡 Video xuất với độ phân giải <b>{res}p</b> ({fps} fps). Kèm sẵn tiêu đề và nội dung bài viết mạng xã hội.
        </div>

        {!running && (
          <button className="go" onClick={start} style={{ marginTop: 10, padding: "12px 18px", fontSize: 15, fontWeight: 700 }}>
            🚀 Bắt đầu xuất {aspects.length} video ({res}p · {fps} fps)
          </button>
        )}

        {job && (
          <div className="pbox">
            <div className="ptop">
              <span>{job.message}</span>
              <span className="pct">{Math.round((job.progress || 0) * 100)}%</span>
            </div>
            <div className="bar big">
              <div style={{ width: `${(job.progress || 0) * 100}%` }} />
            </div>
            {running && (
              <button className="ghost sm" onClick={() => api(`/api/projects/${pid}/cancel/export`, { method: "POST" })}>
                Hủy
              </button>
            )}
            {job.status === "loi" && <div className="err">{job.error}</div>}
          </div>
        )}

        {outs.length > 0 && (
          <>
            <div className="row" style={{ marginTop: 16 }}>
              <div className="label" style={{ margin: 0 }}>Video đã xuất ({outs.length})</div>
              <div className="grow" />
              <button
                className="go sm"
                onClick={() => api(`/api/projects/${pid}/open-folder`, { method: "POST" })}
                title="Mở thư mục chứa file MP4 và file bài viết trên máy tính"
              >
                📂 Mở thư mục video & bài viết
              </button>
            </div>
            {museToast && (
              <div style={{ marginTop: 8, padding: "7px 12px", background: "rgba(62,224,127,0.15)", border: "1px solid rgba(62,224,127,0.4)", borderRadius: 6, color: "#3EE07F", fontSize: 12.5, fontWeight: 700 }}>
                {museToast}
              </div>
            )}
            <div className="outs">
              {outs.map((o) => (
                <div key={o.file} className="out" style={{ alignItems: "flex-start" }}>
                  <video src={o.url + "?t=" + Math.round(o.time)} controls preload="metadata" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b>{o.file.replace("hinton_", "").replace(".mp4", "")}</b>
                    <small>{o.size_mb} MB · {new Date(o.time * 1000).toLocaleTimeString("vi")}</small>
                    <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <a className="go sm" href={`/api/projects/${pid}/download/${o.file}`} download={o.file}>
                        ⬇ Tải về
                      </a>
                      {o.muse ? (
                        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                          <span style={{ fontSize: 11.5, color: "#3EE07F", fontWeight: 700, background: "rgba(62,224,127,0.12)", padding: "3px 8px", borderRadius: 4, border: "1px solid rgba(62,224,127,0.3)" }}>
                            ✓ Đã lên Muse.ai
                          </span>
                          <button
                            type="button"
                            className="ghost sm"
                            onClick={() => copyText(o.muse.url, "✓ Đã sao chép liên kết xem Muse.ai!")}
                            title="Sao chép link xem trực tiếp trên Muse.ai"
                          >
                            🔗 Copy link
                          </button>
                          <button
                            type="button"
                            className="ghost sm"
                            onClick={() => copyText(o.muse.iframe, "✓ Đã sao chép mã nhúng iframe!")}
                            title="Sao chép mã nhúng HTML iframe để gắn vào website"
                          >
                            📋 Mã nhúng
                          </button>
                          <a
                            className="ghost sm"
                            href={o.muse.url}
                            target="_blank"
                            rel="noreferrer"
                            title="Mở xem video trực tiếp trên trình phát Muse.ai"
                            style={{ textDecoration: "none" }}
                          >
                            ↗ Mở xem
                          </a>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="ghost sm"
                          style={{ color: "#38bdf8", borderColor: "rgba(56, 189, 248, 0.45)", fontWeight: 700 }}
                          disabled={uploadingMuse === o.file}
                          onClick={() => uploadToMuse(o.file)}
                          title="Tải video này lên lưu trữ đám mây Muse.ai, nhận link CDN siêu mượt và mã nhúng iframe"
                        >
                          {uploadingMuse === o.file ? "⏳ Đang tải lên Muse.ai…" : "☁️ Đẩy lên Muse.ai"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Khối nội dung bài viết tự động đi kèm */}
        <div style={{ marginTop: 16, background: "rgba(255, 196, 0, 0.05)", border: "1px solid rgba(255, 196, 0, 0.25)", borderRadius: 10, padding: "12px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <b style={{ color: "#FFC400", fontSize: 13.5 }}>📝 Tiêu đề & Bài viết đi kèm (AI đã soạn sẵn)</b>
              {loadingCap && <small style={{ color: "var(--dm)" }}>Đang tạo bằng AI…</small>}
            </div>
            <span style={{ fontSize: 11.5, color: "#3EE07F", fontWeight: 600 }}>✓ Kèm file .txt trong thư mục xuất</span>
          </div>

          {captionData.title && (
            <div style={{ fontSize: 12.5, color: "#fff", marginBottom: 8, fontWeight: 700 }}>
              Tiêu đề: <span style={{ color: "#FFC400" }}>{captionData.title}</span>
            </div>
          )}

          <div className="seg mini" style={{ marginBottom: 8, display: "flex" }}>
            {(["tiktok", "facebook", "linkedin", "x"] as const).map((p) => (
              <button key={p} className={platform === p ? "on" : ""} onClick={() => setPlatform(p)}>
                {p === "tiktok" ? "🎵 TikTok" : p === "facebook" ? "📘 FB Reels" : p === "linkedin" ? "💼 LinkedIn" : "🐦 X"}
              </button>
            ))}
          </div>

          <textarea
            readOnly
            value={currentPost || "Đang chuẩn bị nội dung bài viết..."}
            style={{
              width: "100%",
              height: 100,
              background: "#121214",
              color: "#eee",
              border: "1px solid #333",
              borderRadius: 6,
              padding: "8px 10px",
              fontSize: 12.5,
              lineHeight: 1.45,
              fontFamily: "inherit",
              resize: "none",
              boxSizing: "border-box",
            }}
          />

          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button
              className="go sm"
              onClick={copyPost}
              style={{ flex: 1, padding: "7px 12px", fontSize: 12.5 }}
            >
              {copied ? "✓ Đã sao chép vào khay nhớ tạm!" : `📋 Sao chép bài đăng ${platformNames[platform]}`}
            </button>
            <a
              className="ghost sm"
              href={`/api/projects/${pid}/download/bai_viet_dang_mang_xa_hoi.txt`}
              download="bai_viet_dang_mang_xa_hoi.txt"
              style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
              title="Tải riêng file bài viết .txt về máy"
            >
              📄 Tải file .txt
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
