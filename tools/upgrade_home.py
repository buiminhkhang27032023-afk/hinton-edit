# -*- coding: utf-8 -*-
"""Nâng cấp Home.tsx với tab Nhập kịch bản (Kokoro TTS Offline) sinh video tự động."""
from pathlib import Path

home_p = Path(r"E:\HintonEdit\renderer\src\app\Home.tsx")
code = home_p.read_text(encoding="utf-8")

# 1. Thêm state cho chế độ kịch bản
state_target = '  const [over, setOver] = useState(false);'
state_replacement = '''  const [over, setOver] = useState(false);
  const [creationMode, setCreationMode] = useState<"upload" | "script">("upload");
  const [scriptText, setScriptText] = useState("");
  const [scriptTitle, setScriptTitle] = useState("");
  const [scriptVoice, setScriptVoice] = useState("af_sarah");
  const [scriptLoading, setScriptLoading] = useState(false);'''

if "const [creationMode, setCreationMode]" not in code:
    code = code.replace(state_target, state_replacement, 1)

# 2. Thêm hàm createFromScript
fn_target = '  const upload = (f: File, rest: File[] = []) => {'
fn_add = '''  const createFromScript = async () => {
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

  const upload = (f: File, rest: File[] = []) => {'''

if "const createFromScript = async () => {" not in code:
    code = code.replace(fn_target, fn_add, 1)

# 3. Thêm giao diện chuyển tab và form nhập kịch bản
ui_target = '''            {!proj ? (
              <div className={`drop ${over ? "over" : ""}`} onClick={() => fileRef.current?.click()}'''

ui_replacement = '''            {!proj && (
              <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                <button
                  type="button"
                  style={{
                    padding: "8px 16px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 700,
                    background: creationMode === "upload" ? "var(--orange, #c55a11)" : "rgba(255,255,255,0.06)",
                    color: "#fff", transition: "all .15s"
                  }}
                  onClick={() => setCreationMode("upload")}
                >
                  📁 Tải video / file ghi âm
                </button>
                <button
                  type="button"
                  style={{
                    padding: "8px 16px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 700,
                    background: creationMode === "script" ? "var(--orange, #c55a11)" : "rgba(255,255,255,0.06)",
                    color: "#fff", transition: "all .15s"
                  }}
                  onClick={() => setCreationMode("script")}
                >
                  🎙️ Nhập kịch bản (AI đọc TTS Offline)
                </button>
              </div>
            )}
            {!proj && creationMode === "script" ? (
              <div style={{ background: "rgba(255,255,255,0.03)", padding: 18, borderRadius: 12, border: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "block", marginBottom: 6, fontSize: 13, fontWeight: 700 }}>Tiêu đề dự án (tùy chọn)</label>
                  <input
                    type="text"
                    placeholder="Ví dụ: 3 Bước Tự Động Hóa Doanh Nghiệp"
                    value={scriptTitle}
                    onChange={(e) => setScriptTitle(e.target.value)}
                    style={{ width: "100%", padding: "10px 12px", borderRadius: 8, background: "#111", border: "1px solid rgba(255,255,255,0.15)", color: "#fff", boxSizing: "border-box" }}
                  />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "block", marginBottom: 6, fontSize: 13, fontWeight: 700 }}>Giọng đọc thuyết minh (Kokoro 100% Offline)</label>
                  <select
                    value={scriptVoice}
                    onChange={(e) => setScriptVoice(e.target.value)}
                    style={{ width: "100%", padding: "10px 12px", borderRadius: 8, background: "#111", border: "1px solid rgba(255,255,255,0.15)", color: "#fff" }}
                  >
                    <option value="af_sarah">👩 Sarah (Nữ tự nhiên, truyền cảm)</option>
                    <option value="af_bella">👧 Bella (Nữ trẻ trung, năng động)</option>
                    <option value="af_nicole">👩 Nicole (Nữ thanh lịch)</option>
                    <option value="am_michael">👨 Michael (Nam trầm ấm, tự tin)</option>
                    <option value="am_adam">👨 Adam (Nam chuyên nghiệp, thương mại)</option>
                    <option value="bf_alice">👩 Alice (Nữ giọng Anh - British)</option>
                  </select>
                </div>
                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: "block", marginBottom: 6, fontSize: 13, fontWeight: 700 }}>Nội dung kịch bản</label>
                  <textarea
                    rows={6}
                    placeholder="Nhập hoặc dán nội dung kịch bản văn bản vào đây. AI sẽ tự động đọc thành tiếng, căn nhịp từng từ và tự động chèn B-roll hình ảnh phủ kín video..."
                    value={scriptText}
                    onChange={(e) => setScriptText(e.target.value)}
                    style={{ width: "100%", padding: "12px", borderRadius: 8, background: "#111", border: "1px solid rgba(255,255,255,0.15)", color: "#fff", fontFamily: "inherit", resize: "vertical", boxSizing: "border-box" }}
                  />
                </div>
                <button
                  type="button"
                  disabled={scriptLoading || !scriptText.trim()}
                  onClick={createFromScript}
                  style={{
                    width: "100%", padding: "14px", borderRadius: 10, border: "none", cursor: scriptLoading ? "not-allowed" : "pointer",
                    background: "var(--orange, #c55a11)", color: "#fff", fontWeight: 800, fontSize: 15, transition: "opacity .2s",
                    opacity: (scriptLoading || !scriptText.trim()) ? 0.6 : 1
                  }}
                >
                  {scriptLoading ? "⏳ Đang sinh giọng đọc AI & khởi tạo dự án..." : "🎙️ Sinh giọng đọc & Tự động dựng video"}
                </button>
              </div>
            ) : !proj ? (
              <div className={`drop ${over ? "over" : ""}`} onClick={() => fileRef.current?.click()}'''

if "🎙️ Nhập kịch bản (AI đọc TTS Offline)" not in code:
    code = code.replace(ui_target, ui_replacement, 1)
    home_p.write_text(code, encoding="utf-8")
    print("Updated Home.tsx with Script TTS UI!")
else:
    print("Home.tsx already updated.")
