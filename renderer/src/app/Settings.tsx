import { FONTS_LIST } from "./Inspector";
import { ShortcutModal } from "./ShortcutModal";
import React, { useEffect, useState } from "react";
import { api } from "./api";

const CLOUD_MODELS: Record<string, { value: string; label: string }[]> = {
  gemini: [
    { value: "", label: "Mặc định (Tự dò mới nhất — ưu tiên Gemini 4 Hydrogen / 3.8 Flash)" },
    { value: "gemini-4-hydrogen", label: "gemini-4-hydrogen (Gemini 4 — nhanh, hỗ trợ gói miễn phí)" },
    { value: "gemini-4-neon", label: "gemini-4-neon (Gemini 4 — thông minh cao cấp, nhanh)" },
    { value: "gemini-4-argon", label: "gemini-4-argon (Gemini 4 — tư duy sâu hiệu quả)" },
    { value: "gemini-4-carbon", label: "gemini-4-carbon (Gemini 4 — mạnh nhất, tác vụ phức tạp)" },
    { value: "gemini-3.8-flash", label: "gemini-3.8-flash (Thế hệ 3.8 — siêu nhanh)" },
    { value: "gemini-3.7-flash", label: "gemini-3.7-flash (Thế hệ 3.7)" },
    { value: "gemini-3.6-flash", label: "gemini-3.6-flash (Thế hệ 3.6)" },
    { value: "gemini-3.5-flash", label: "gemini-3.5-flash (Thế hệ 3.5)" },
    { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Siêu nhẹ 3.5, nhiều lượt miễn phí)" },
    { value: "gemini-3.1-flash-lite", label: "gemini-3.1-flash-lite (Siêu nhẹ 3.1)" },
    { value: "gemini-3.1-pro-preview", label: "gemini-3.1-pro-preview (Pro 3.1 Preview)" },
    { value: "gemini-3-flash-preview", label: "gemini-3-flash-preview (Flash 3.0 Preview)" },
    { value: "gemini-2.5-flash", label: "gemini-2.5-flash (Bản 2.5 ổn định)" },
    { value: "gemini-2.5-pro", label: "gemini-2.5-pro (Bản 2.5 Pro)" },
    { value: "gemini-2.5-flash-lite", label: "gemini-2.5-flash-lite (Siêu nhẹ 2.5)" },
    { value: "gemini-flash-latest", label: "gemini-flash-latest (Luôn dùng Flash mới nhất)" },
    { value: "gemini-flash-lite-latest", label: "gemini-flash-lite-latest (Luôn dùng Flash Lite mới nhất)" },
    { value: "gemini-pro-latest", label: "gemini-pro-latest (Luôn dùng Pro mới nhất)" },
  ],
  claude: [
    { value: "", label: "Mặc định (claude-sonnet-5-5)" },
    { value: "claude-sonnet-5-5", label: "claude-sonnet-5-5 (Sonnet 5.5 — khuyên dùng)" },
    { value: "claude-3-7-sonnet-latest", label: "claude-3-7-sonnet-latest (Sonnet 3.7)" },
    { value: "claude-3-5-sonnet-latest", label: "claude-3-5-sonnet-latest (Sonnet 3.5)" },
    { value: "claude-3-5-haiku-latest", label: "claude-3-5-haiku-latest (Haiku — nhanh & tiết kiệm)" },
    { value: "claude-3-opus-latest", label: "claude-3-opus-latest (Opus — bản lớn)" },
  ],
  openai: [
    { value: "", label: "Mặc định (gpt-4.1-mini)" },
    { value: "gpt-5.6-sol", label: "gpt-5.6-sol (Thế hệ mới — chuẩn Codex)" },
    { value: "gpt-4.1-mini", label: "gpt-4.1-mini (Khuyên dùng — tốc độ cao)" },
    { value: "gpt-4.1", label: "gpt-4.1 (Bản đầy đủ)" },
    { value: "gpt-4o-mini", label: "gpt-4o-mini (Phổ biến, nhanh & rẻ)" },
    { value: "gpt-4o", label: "gpt-4o (Bản cao cấp)" },
    { value: "o3-mini", label: "o3-mini (Tư duy lý luận)" },
    { value: "o1-mini", label: "o1-mini (Tư duy logic & toán)" },
  ],
  muse: [
    { value: "", label: "Mặc định (muse-spark-1.3)" },
    { value: "muse-spark-1.3", label: "muse-spark-1.3 (Mặc định)" },
    { value: "muse-spark-fast", label: "muse-spark-fast (Nhanh)" },
    { value: "muse-omni-1.0", label: "muse-omni-1.0 (Đa phương tiện)" },
  ],
};

export const Settings: React.FC<{ close: () => void }> = ({ close }) => {
  const [s, setS] = useState<any>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [keys, setKeys] = useState<any>({ pexels_key: "", pixabay_key: "", freesound_key: "", gemini_key: "", openai_key: "", anthropic_key: "", muse_key: "" });
  const [customModel, setCustomModel] = useState<boolean>(false);
  const [bt, setBt] = useState<any>(null);
  const [links, setLinks] = useState<any[]>([]);
  const [linkMsg, setLinkMsg] = useState<Record<string, any>>({});
  useEffect(() => { api("/api/ai_links").then(setLinks).catch(() => {}); }, []);
  const doLink = async (id: string) => {
    setLinkMsg({ ...linkMsg, [id]: { wait: true } });
    const r = await api(`/api/ai_links/${id}`, { method: "POST" }).catch((e) => ({ ok: false, error: e.message }));
    setLinkMsg((m) => ({ ...m, [id]: r }));
    api("/api/ai_links").then(setLinks).catch(() => {});
  };
  const [health, setHealth] = useState<any>(null);
  const [ai, setAi] = useState<any>(null);
  const [testMuseRes, setTestMuseRes] = useState<any>(null);
  useEffect(() => { api("/api/settings").then(setS); api("/api/health").then(setHealth); api("/api/ollama").then(setAi).catch(() => {}); }, []);
  useEffect(() => {
    if (ai?.status !== "dang_chay") return;
    const t = setInterval(() => api("/api/ollama").then(setAi).catch(() => {}), 1500);
    return () => clearInterval(t);
  }, [ai?.status]);
  if (!s) return null;
  const testMuse = async () => {
    setTestMuseRes({ wait: true });
    if (keys.muse_key) {
      await api("/api/settings", { body: { ...s, muse_key: keys.muse_key } }).then(setS);
      setKeys((k: any) => ({ ...k, muse_key: "" }));
    }
    const r = await api("/api/muse/test", { method: "POST", body: { key: keys.muse_key } }).catch((e) => ({ ok: false, error: e.message }));
    setTestMuseRes(r);
  };
  const save = async () => { setS(await api("/api/settings", { body: { ...s, ...keys } })); setKeys({ pexels_key: "", pixabay_key: "", freesound_key: "", gemini_key: "", openai_key: "", anthropic_key: "", muse_key: "" }); close(); };
  const testBrain = async () => {
    setBt({ wait: true });
    await api("/api/settings", { body: { ...s, ...keys } }).then(setS);
    setKeys({ ...keys, gemini_key: "", openai_key: "", anthropic_key: "" });
    setBt(await api("/api/brain/test", { method: "POST" }).catch((e) => ({ ok: false, error: e.message })));
  };
  const PROV: [string, string, string, string][] = [
    ["auto", "Tự động", "", "Tự nhận: AI nào đã nhập key thì dùng (Claude → ChatGPT → Gemini → Muse AI); chưa có key nào thì dùng Ollama trên máy; không có Ollama thì dùng luật có sẵn"],
    ["gemini", "Gemini", "gemini_key", "Google — có gói miễn phí · key: aistudio.google.com/apikey"],
    ["claude", "Claude", "anthropic_key", "Anthropic — tính phí theo lượt · key: console.anthropic.com"],
    ["openai", "ChatGPT", "openai_key", "OpenAI — tính phí theo lượt · key: platform.openai.com/api-keys"],
    ["muse", "Muse AI", "muse_key", "Muse AI (Meta Model API / Muse Spark) · key: api.meta.ai"],
    ["none", "Tắt AI", "", "Chỉ dùng luật tiếng Việt có sẵn"],
  ];
  const cur = PROV.find((p) => p[0] === (s.brain_provider || "auto")) || PROV[0];
  const curModels = CLOUD_MODELS[cur[0]] || [];
  const currentModelVal = s.cloud_model || "";
  const isPredefined = curModels.some((m) => m.value === currentModelVal);
  const showCustom = customModel || (!isPredefined && currentModelVal !== "");
  const selectVal = showCustom ? "__custom__" : currentModelVal;
  const K = (k: string, label: string, link: string) => (
    <div className="field"><label>{label} {s[k + "_set"] ? <span className="okb">đã nhập</span> : <span className="nob">chưa có</span>}</label>
      <input className="inp" type="password" placeholder={s[k + "_set"] ? "•••••• (để trống = giữ nguyên)" : "Dán key vào đây"} value={keys[k]} onChange={(e) => setKeys({ ...keys, [k]: e.target.value })} />
      <small className="hint">Đăng ký miễn phí: {link}</small></div>
  );
  return (
    <div className="modal" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dlg">
        <div className="row"><h2>Cài đặt</h2><div className="grow" /><button className="ghost sm" onClick={close}>Đóng</button></div>
        <div className="label">Trạng thái</div>
        <div className="pills">
          <span className={`pill ${health?.ffmpeg ? "" : "o"}`}>FFmpeg {health?.ffmpeg ? "✓" : "✗"}</span>
          <span className={`pill ${health?.node ? "" : "o"}`}>Node.js {health?.node ? "✓" : "✗"}</span>
          <span className={`pill ${health?.renderer ? "" : "o"}`}>Bộ dựng Remotion {health?.renderer ? "✓" : "✗"}</span>
          <span className="pill">Bản {health?.version}</span>
        </div>
        <div className="label" style={{ marginTop: 16 }}>Phím tắt & Phông chữ mặc định</div>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", background: "rgba(255,255,255,0.04)", padding: "10px 14px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.08)", marginTop: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 220 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#FFC400" }}>🔤 Phông chữ mặc định:</span>
            <select
              style={{ flex: 1, background: "#1a1a1a", color: "#fff", border: "1px solid #444", borderRadius: 6, padding: "5px 8px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
              value={s.default_font || "Phudu"}
              onChange={(e) => setS({ ...s, default_font: e.target.value })}
            >
              {FONTS_LIST.map((f) => (
                <option key={f.id} value={f.id} style={{ background: "#222", color: "#fff", fontFamily: f.id }}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="ghost sm"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, borderColor: "rgba(255,196,0,0.5)", color: "#FFC400", padding: "6px 12px", fontWeight: 700 }}
            onClick={() => setShowShortcuts(true)}
            title="Cài đặt phím tắt tự chọn (Cắt, Xóa, Gọt Q/W...)"
          >
            ⌨️ Cài đặt phím tắt
          </button>
        </div>

        <div className="label" style={{ marginTop: 14 }}>Công cụ bóc băng lời thoại (Nghe chữ ra phụ đề)</div>
        <div className="seg two">
          <button
            type="button"
            className={(!s.transcribe_provider || s.transcribe_provider === "whisper") ? "on" : ""}
            onClick={() => setS({ ...s, transcribe_provider: "whisper" })}
          >
            <b>💻 Whisper (Trên máy)</b>
            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>Offline · Chuẩn từng chữ · Tự cắt khoảng lặng</div>
          </button>
          <button
            type="button"
            className={s.transcribe_provider === "muse" ? "on" : ""}
            onClick={() => setS({ ...s, transcribe_provider: "muse" })}
          >
            <b>☁️ Muse.ai Cloud (Đám mây)</b>
            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>Nhẹ máy · Xử lý trên server · Cần API key</div>
          </button>
        </div>
        <small className="hint">
          {s.transcribe_provider === "muse"
            ? "Đang chọn Muse.ai: Khi nạp video, âm thanh sẽ được gửi lên Muse.ai để bóc băng đám mây (không tốn card đồ họa/CPU máy). Hãy đảm bảo đã nhập Muse.ai Key ở bên dưới."
            : "Đang chọn Whisper: Xử lý 100% trên máy tính của bạn, chuẩn từng mili-giây cho phụ đề và cắt khoảng lặng."}
        </small>

        <div className="label" style={{ marginTop: 14 }}>Ảnh & âm thanh miễn phí (key miễn phí, lưu trên máy bạn)</div>
        {K("pixabay_key", "Pixabay API key", "pixabay.com/api/docs")}
        {K("freesound_key", "Freesound API key (SFX CC0)", "freesound.org/apiv2/apply")}

        <div className="label" style={{ marginTop: 14 }}>Lưu trữ & Trình phát video đám mây (Muse.ai)</div>
        {K("muse_key", "Muse.ai API Key", "muse.ai/settings")}
        <div className="row" style={{ gap: 10, alignItems: "center", marginTop: 4 }}>
          <button type="button" className="ghost sm" onClick={testMuse} disabled={testMuseRes?.wait}>
            {testMuseRes?.wait ? "Đang kiểm tra…" : "⚡ Lưu & kiểm tra kết nối Muse.ai"}
          </button>
          {testMuseRes && !testMuseRes.wait && (
            testMuseRes.ok ? <span className="okb">✓ {testMuseRes.message || "Đã kết nối"}</span> : <span className="nob">✗ {testMuseRes.error}</span>
          )}
        </div>
        <div className="label" style={{ marginTop: 14 }}>Liên kết AI (bộ não rút gọn, viết hook, sửa bằng lời)</div>
        <div className="seg" style={{ gridTemplateColumns: "repeat(6, minmax(0, 1fr))" }}>{PROV.map(([k, t]) => <button key={k} className={cur[0] === k ? "on" : ""} onClick={() => { setS({ ...s, brain_provider: k, cloud_model: "" }); setBt(null); setCustomModel(false); }}>{t}</button>)}</div>
        <small className="hint">{cur[3]}</small>
        {cur[0] === "auto" && <>
          {K("anthropic_key", "Claude API key (nếu có)", "console.anthropic.com")}
          {K("openai_key", "ChatGPT API key (nếu có)", "platform.openai.com/api-keys")}
          {K("gemini_key", "Gemini API key (nếu có — miễn phí)", "aistudio.google.com/apikey")}
          {K("muse_key", "Muse AI API key (nếu có)", "api.meta.ai")}
        </>}
        {cur[2] && <>
          {K(cur[2], `API key ${cur[1]}`, cur[3].split("key: ")[1] || "")}
          <div className="field">
            <label>Model (chọn từ danh sách hoặc để mặc định)</label>
            <select
              className="inp"
              value={selectVal}
              onChange={(e) => {
                const val = e.target.value;
                if (val === "__custom__") {
                  setCustomModel(true);
                } else {
                  setCustomModel(false);
                  setS({ ...s, cloud_model: val });
                }
              }}
            >
              {curModels.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
              <option value="__custom__">⚙️ Nhập tên model khác (Tùy chỉnh)...</option>
            </select>
            {showCustom && (
              <input
                className="inp"
                style={{ marginTop: 6 }}
                placeholder={cur[0] === "gemini" ? "vd: gemini-4-hydrogen" : cur[0] === "claude" ? "vd: claude-sonnet-5-5" : "vd: tên-model"}
                value={s.cloud_model || ""}
                onChange={(e) => setS({ ...s, cloud_model: e.target.value })}
                autoFocus
              />
            )}
            <small className="hint">
              {selectVal === ""
                ? "Đang dùng model tối ưu mặc định của nhà cung cấp."
                : `Model đang chọn: ${s.cloud_model || "Mặc định"}`}
            </small>
          </div>
        </>}
        <div className="row" style={{ gap: 10, alignItems: "center" }}>
          <button className="ghost sm" onClick={testBrain} disabled={bt?.wait}>{bt?.wait ? "Đang kiểm tra…" : "⚡ Lưu & kiểm tra kết nối"}</button>
          {bt && !bt.wait && (bt.ok ? <span className="okb">✓ Đã kết nối: {bt.label}</span> : <span className="nob">✗ {bt.label ? bt.label + ": " : ""}{bt.error}</span>)}
        </div>
        <div className="label" style={{ marginTop: 14 }}>Nối với AI của bạn — KHÔNG cần key (MCP)</div>
        <small className="hint">Bấm Nối 1 lần → tắt hẳn AI đó rồi mở lại → chat "rút gọn video mới nhất trong Hinton Edit còn ~2 phút". Dùng tài khoản AI bạn đang đăng nhập, không tốn phí API. File cấu hình cũ được sao lưu .bak.</small>
        <div className="links">
          {links.map((l) => {
            const m = linkMsg[l.id];
            return (
              <div key={l.id} className="linkrow">
                <div><b>{l.label}</b><small>{l.note}</small>
                  {m && !m.wait && (m.ok ? <small className="okb">✓ Đã nối — {m.next}</small> : <small className="nob">✗ {m.error}</small>)}</div>
                {!l.installed ? <span className="nob">chưa cài</span>
                  : <button className={l.linked ? "ghost sm" : "go sm"} disabled={m?.wait} onClick={() => doLink(l.id)}>
                      {m?.wait ? "Đang nối…" : l.linked ? "✓ Đã nối · nối lại" : "Nối"}</button>}
              </div>
            );
          })}
        </div>
        <div className="label" style={{ marginTop: 14 }}>Bộ não chạy trên máy (0đ)</div>
        {ai?.hw?.label && <small className="hint">💻 {ai.hw.label} — nghe chữ bằng {ai.hw.whisper_model} ({ai.hw.whisper_device === "cuda" ? "card đồ họa" : "CPU"})</small>}
        <div className="aibox">
          {ai?.ready ? <div><b>✓ AI đọc hiểu đã sẵn sàng</b><small>{ai.models.join(", ")} — dùng khi rút gọn, viết hook, sửa bằng lời</small></div>
            : ai?.status === "dang_chay" ? <div style={{ width: "100%" }}><b>{ai.step}</b>
                <div className="bar big"><div style={{ width: `${(ai.progress || 0) * 100}%` }} /></div><small>Cứ dùng app bình thường, tải xong tự bật.</small></div>
            : <div><b>Chưa có AI đọc hiểu</b><small>Bấm 1 lần: app tự cài Ollama + bộ não {ai?.model || "qwen2.5"} vừa sức máy này (~{ai?.size || "2–5 GB"}, miễn phí, chạy trên máy).
                {ai?.hw && !ai.hw.ollama_model && " Máy ít RAM: AI trên máy sẽ rất chậm — nên dùng Nối AI (Claude Desktop…) hoặc key Gemini miễn phí ở trên."}</small>
                {ai?.error && <div className="err">{ai.error}</div>}
                <button className="go sm" onClick={() => api("/api/ollama/install", { method: "POST" }).then(setAi).catch((e) => alert(e.message))}>⬇ Cài AI đọc hiểu</button></div>}
        </div>
        <div className="field">
          <label>Mô hình Ollama (để trống = tự chọn)</label>
          {ai?.models && ai.models.length > 0 ? (
            <select
              className="inp"
              value={s.ollama_model || ""}
              onChange={(e) => setS({ ...s, ollama_model: e.target.value })}
            >
              <option value="">Tự động chọn theo cấu hình máy</option>
              {ai.models.map((m: string) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          ) : (
            <input className="inp" placeholder="vd: qwen2.5:7b" value={s.ollama_model || ""} onChange={(e) => setS({ ...s, ollama_model: e.target.value })} />
          )}
          <small className="hint">Không có AI thì app dùng bộ luật tiếng Việt có sẵn.</small>
        </div>
        <button className="go" onClick={save}>Lưu cài đặt</button>
      </div>
          {showShortcuts && <ShortcutModal close={() => setShowShortcuts(false)} />}
    </div>
  );
};
