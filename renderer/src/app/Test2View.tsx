import React, { useEffect, useState } from "react";
import { api } from "./api";
import { HtmlPreviewPlayer } from "./PreviewPlayer";

interface Test2Template {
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
}

interface RenderItem {
  name: string;
  url: string;
  size_mb: number;
  mtime: number;
}

export const Test2View: React.FC<{ back: () => void }> = ({ back }) => {
  const [templates, setTemplates] = useState<Record<string, Test2Template>>({});
  const [selectedTpl, setSelectedTpl] = useState<string>("agent_harness_flow");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [badge, setBadge] = useState("");
  const [accent, setAccent] = useState("#00E5FF");
  const [animStyle, setAnimStyle] = useState("auto");
  const [items, setItems] = useState<string[]>(["", "", "", ""]);
  const [aspect, setAspect] = useState<string>("9:16");
  const [duration, setDuration] = useState<number>(6.0);

  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [renderMsg, setRenderMsg] = useState("");
  const [renders, setRenders] = useState<RenderItem[]>([]);
  const [previewKey, setPreviewKey] = useState<number>(0);

  // Load templates & renders on mount
  useEffect(() => {
    api<{ templates: Record<string, Test2Template> }>("/api/test2/templates")
      .then((res) => {
        if (res?.templates) {
          setTemplates(res.templates);
          const firstKey = Object.keys(res.templates)[0] || "agent_harness_flow";
          applyTemplate(res.templates[firstKey] || Object.values(res.templates)[0]);
        }
      })
      .catch(() => {});

    loadRenders();
  }, []);

  const loadRenders = () => {
    api<{ renders: RenderItem[] }>("/api/test2/renders")
      .then((res) => {
        if (res?.renders) setRenders(res.renders);
      })
      .catch(() => {});
  };

  const applyTemplate = (t: Test2Template) => {
    if (!t) return;
    setSelectedTpl(t.id);
    setTitle(t.default_title);
    setSubtitle(t.default_sub);
    setBadge(t.badge);
    setAccent(t.default_accent);
    setItems([...t.default_items]);
    updatePreview(t.id, t.default_title, t.default_sub, t.badge, t.default_accent, t.default_items, aspect, duration, animStyle);
  };

  const updatePreview = async (
    tId = selectedTpl,
    ti = title,
    sub = subtitle,
    bd = badge,
    acc = accent,
    it = items,
    asp = aspect,
    dur = duration,
    anim = animStyle
  ) => {
    setLoadingPreview(true);
    try {
      const res = await api<{ html: string }>("/api/test2/compose", {
        method: "POST",
        body: {
          template: tId,
          title: ti,
          subtitle: sub,
          badge: bd,
          accent_color: acc,
          items: it.filter((x) => x.trim()),
          aspect: asp,
          duration: dur,
          anim_style: anim,
        },
      });
      if (res?.html) {
        setPreviewHtml(res.html);
      }
    } catch (e: any) {
      console.error("Error composing test2 preview:", e);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleRender = async () => {
    if (!previewHtml) {
      alert("Chưa có nội dung xem thử.");
      return;
    }
    setRendering(true);
    setRenderMsg("Đang chuẩn bị Chromium headless & render MP4...");
    try {
      const res = await api<any>("/api/test2/render", {
        method: "POST",
        body: {
          html: previewHtml,
          aspect,
          duration,
          fps: 30,
        },
      });
      setRenderMsg(`✓ Xuất video thành công: ${res.filename} (${res.size_mb} MB)`);
      loadRenders();
    } catch (e: any) {
      setRenderMsg(`✕ Lỗi khi render: ${e.message || e}`);
    } finally {
      setRendering(false);
    }
  };

  const openOutputFolder = () => {
    api("/api/test2/open-folder", { method: "POST" }).catch(() => {});
  };

  return (
    <div style={{ minHeight: "100vh", background: "#060A12", color: "#F8FAFC", display: "flex", flexDirection: "column" }}>
      {/* Header bar */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 28px",
          background: "rgba(10, 16, 28, 0.95)",
          borderBottom: "1.5px solid rgba(0, 229, 255, 0.2)",
          backdropFilter: "blur(12px)",
          position: "sticky",
          top: 0,
          zIndex: 100,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <button
            type="button"
            className="ghost sm"
            onClick={back}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700, padding: "5px 12px" }}
          >
            ← Quay về chính
          </button>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  background: "linear-gradient(135deg, #00E5FF 0%, #3B82F6 100%)",
                  color: "#030816",
                  padding: "2px 8px",
                  borderRadius: 6,
                  fontWeight: 900,
                  fontSize: 11,
                  letterSpacing: "0.08em",
                }}
              >
                SONG SONG ĐỘC LẬP
              </span>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#FFF" }}>
                ⚡ Chế độ test 2 · Agentic & High-Speed Suite
              </h2>
            </div>
            <small style={{ color: "#94A3B8", fontSize: 11.5 }}>
              Tự do sáng tạo video motion graphics, AI Agent Harness, LPU speed & Bento Grid — không ảnh hưởng bản dựng chính
            </small>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="ghost sm"
            onClick={openOutputFolder}
            title="Mở thư mục test2_renders trên máy"
            style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 12px", fontSize: 12 }}
          >
            📁 Thư mục xuất (test2_renders)
          </button>
          <button
            type="button"
            className="go sm"
            onClick={handleRender}
            disabled={rendering}
            style={{
              background: rendering ? "#475569" : "linear-gradient(135deg, #00E5FF 0%, #0284C7 100%)",
              color: "#030816",
              fontWeight: 800,
              padding: "6px 16px",
              boxShadow: "0 4px 14px rgba(0,229,255,0.35)",
            }}
          >
            {rendering ? "⏳ Đang xuất MP4…" : "🚀 Xuất video MP4 (Render)"}
          </button>
        </div>
      </header>

      {/* Main Workspace: 2 Columns */}
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: "460px 1fr", gap: 24, padding: "24px 28px" }}>
        {/* Left Column: Form Controls & Templates */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18, overflowY: "auto", maxHeight: "calc(100vh - 120px)" }}>
          {/* 1. Template selection */}
          <div style={{ background: "#0B1322", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 16 }}>
            <b style={{ color: "#00E5FF", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 12 }}>
              1. Chọn phong cách test 2 ({Object.keys(templates).length})
            </b>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {Object.values(templates).map((t) => (
                <div
                  key={t.id}
                  onClick={() => applyTemplate(t)}
                  style={{
                    padding: "10px 14px",
                    borderRadius: 10,
                    background: selectedTpl === t.id ? "rgba(0, 229, 255, 0.12)" : "rgba(255,255,255,0.03)",
                    border: selectedTpl === t.id ? `1.5px solid ${t.default_accent || "#00E5FF"}` : "1px solid rgba(255,255,255,0.06)",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <b style={{ fontSize: 13, color: selectedTpl === t.id ? (t.default_accent || "#00E5FF") : "#F1F5F9" }}>
                      {t.name}
                    </b>
                    <span style={{ fontSize: 10, color: "#94A3B8", background: "rgba(255,255,255,0.06)", padding: "2px 6px", borderRadius: 4 }}>
                      {t.skills}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: "#94A3B8", marginTop: 4, lineHeight: 1.35 }}>{t.desc}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 1b. Motion Animation Style */}
          <div style={{ background: "#0B1322", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 14 }}>
            <b style={{ color: "#38BDF8", fontSize: 12.5, textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 8 }}>
              Kiểu hoạt ảnh chuyển động
            </b>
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
                    setAnimStyle(a.id);
                    updatePreview(selectedTpl, title, subtitle, badge, accent, items, aspect, duration, a.id);
                  }}
                  style={{
                    padding: "5px 10px",
                    borderRadius: 7,
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: "pointer",
                    background: animStyle === a.id ? `${accent || "#00E5FF"}28` : "rgba(255,255,255,0.04)",
                    border: `1.5px solid ${animStyle === a.id ? (accent || "#00E5FF") : "rgba(255,255,255,0.1)"}`,
                    color: animStyle === a.id ? "#FFFFFF" : "#94A3B8",
                  }}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Content Customization */}
          <div style={{ background: "#0B1322", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
            <b style={{ color: "#38BDF8", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              2. Nội dung & Thông điệp
            </b>

            <div>
              <label style={{ fontSize: 11.5, color: "#94A3B8", display: "block", marginBottom: 4 }}>Thẻ Badge trên cùng:</label>
              <input
                type="text"
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                style={{ width: "100%", background: "#050811", border: "1px solid rgba(255,255,255,0.12)", color: "#FFF", borderRadius: 8, padding: "8px 12px", fontSize: 13 }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11.5, color: "#94A3B8", display: "block", marginBottom: 4 }}>Tiêu đề lớn (Headline):</label>
              <textarea
                rows={2}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                style={{ width: "100%", background: "#050811", border: "1px solid rgba(255,255,255,0.12)", color: "#FFF", borderRadius: 8, padding: "8px 12px", fontSize: 13, resize: "vertical" }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11.5, color: "#94A3B8", display: "block", marginBottom: 4 }}>Mô tả phụ (Subtitle):</label>
              <textarea
                rows={2}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                style={{ width: "100%", background: "#050811", border: "1px solid rgba(255,255,255,0.12)", color: "#FFF", borderRadius: 8, padding: "8px 12px", fontSize: 12.5, resize: "vertical" }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11.5, color: "#94A3B8", display: "block", marginBottom: 6 }}>4 Điểm nổi bật / Tính năng:</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {items.map((it, idx) => (
                  <div key={idx} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 11, color: accent, fontWeight: 800, width: 22 }}>0{idx + 1}</span>
                    <input
                      type="text"
                      value={it}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = e.target.value;
                        setItems(next);
                      }}
                      placeholder={`Nội dung tính năng ${idx + 1}...`}
                      style={{ flex: 1, background: "#050811", border: "1px solid rgba(255,255,255,0.12)", color: "#FFF", borderRadius: 8, padding: "6px 10px", fontSize: 12 }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Colors & Settings */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
              <div>
                <label style={{ fontSize: 11.5, color: "#94A3B8", display: "block", marginBottom: 4 }}>Màu chủ đạo:</label>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="color"
                    value={accent}
                    onChange={(e) => setAccent(e.target.value)}
                    style={{ width: 34, height: 34, borderRadius: 8, border: "none", cursor: "pointer", background: "transparent" }}
                  />
                  <span style={{ fontSize: 12, color: accent, fontWeight: 800 }}>{accent}</span>
                </div>
              </div>

              <div>
                <label style={{ fontSize: 11.5, color: "#94A3B8", display: "block", marginBottom: 4 }}>Tỉ lệ khung hình:</label>
                <select
                  value={aspect}
                  onChange={(e) => setAspect(e.target.value)}
                  style={{ width: "100%", background: "#050811", border: "1px solid rgba(255,255,255,0.12)", color: "#FFF", borderRadius: 8, padding: "6px 8px", fontSize: 12 }}
                >
                  <option value="9:16">9:16 (Dọc Shorts/Reels)</option>
                  <option value="16:9">16:9 (Ngang YouTube)</option>
                  <option value="1:1">1:1 (Vuông Feed)</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              className="ghost"
              onClick={() => updatePreview()}
              disabled={loadingPreview}
              style={{
                width: "100%",
                padding: "8px 14px",
                borderColor: "#00E5FF",
                color: "#00E5FF",
                fontWeight: 800,
                fontSize: 12.5,
                marginTop: 4,
              }}
            >
              {loadingPreview ? "Đang cập nhật..." : "🔄 Cập nhật bản xem thử (Live Preview)"}
            </button>
          </div>
        </div>

        {/* Right Column: Live Motion Canvas & Render History */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Canvas Box */}
          <div
            style={{
              flex: 1,
              background: "#03060C",
              border: "1.5px solid rgba(255,255,255,0.08)",
              borderRadius: 16,
              padding: 16,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 520,
              position: "relative",
            }}
          >
            {loadingPreview && (
              <div style={{ position: "absolute", top: 12, right: 16, fontSize: 11.5, color: "#00E5FF" }}>
                ● Đang biên soạn...
              </div>
            )}

            {previewHtml ? (
              <div style={{ width: "100%" }}>
                <HtmlPreviewPlayer
                  html={previewHtml}
                  aspect={aspect}
                  durationSec={duration}
                  accent={accent || "#00E5FF"}
                  bg="#000000"
                  title="test2-preview"
                  viewportHeight={aspect === "16:9" ? 360 : aspect === "1:1" ? 440 : 520}
                  onReload={() => { updatePreview(); setPreviewKey((k) => k + 1); }}
                />
              </div>
            ) : (
              <div style={{ color: "#64748B", fontSize: 13 }}>Đang tải bản xem trước...</div>
            )}

            {renderMsg && (
              <div
                style={{
                  marginTop: 12,
                  padding: "6px 14px",
                  borderRadius: 8,
                  background: renderMsg.startsWith("✓") ? "rgba(16, 185, 129, 0.15)" : renderMsg.startsWith("✕") ? "rgba(239, 68, 68, 0.15)" : "rgba(0, 229, 255, 0.1)",
                  color: renderMsg.startsWith("✓") ? "#34D399" : renderMsg.startsWith("✕") ? "#F87171" : "#38BDF8",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {renderMsg}
              </div>
            )}
          </div>

          {/* Render List Box */}
          <div style={{ background: "#0B1322", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <b style={{ color: "#F1F5F9", fontSize: 13 }}>
                🎬 Video test 2 đã xuất ({renders.length})
              </b>
              <button type="button" className="ghost sm" onClick={loadRenders} style={{ fontSize: 11, padding: "2px 8px" }}>
                ↻ Làm mới
              </button>
            </div>

            {renders.length === 0 ? (
              <div style={{ color: "#64748B", fontSize: 12, padding: "10px 0" }}>
                Chưa có video nào được render. Bấm "Xuất video MP4" ở trên để tạo file đầu tiên.
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10, maxHeight: 150, overflowY: "auto" }}>
                {renders.map((r) => (
                  <div
                    key={r.name}
                    style={{
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      borderRadius: 8,
                      padding: "8px 12px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, marginRight: 8 }}>
                      <div style={{ fontSize: 12, color: "#E2E8F0", fontWeight: 600 }}>{r.name}</div>
                      <small style={{ color: "#94A3B8", fontSize: 10.5 }}>{r.size_mb} MB</small>
                    </div>
                    <a
                      href={r.url}
                      download={r.name}
                      style={{
                        padding: "3px 8px",
                        borderRadius: 6,
                        background: "#00E5FF",
                        color: "#020817",
                        fontSize: 11,
                        fontWeight: 800,
                        textDecoration: "none",
                      }}
                    >
                      Tải MP4
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
