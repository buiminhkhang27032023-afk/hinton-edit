# -*- coding: utf-8 -*-
"""Nâng cấp Home.tsx với tính năng Prompt-to-Video từ 1 câu ý tưởng."""
from pathlib import Path

home_p = Path(r"E:\HintonEdit\renderer\src\app\Home.tsx")
code = home_p.read_text(encoding="utf-8")

# 1. Khai báo state
old_state = '''  const [over, setOver] = useState(false);
  const [creationMode, setCreationMode] = useState<"upload" | "script">("upload");
  const [scriptText, setScriptText] = useState("");
  const [scriptTitle, setScriptTitle] = useState("");
  const [scriptVoice, setScriptVoice] = useState("af_sarah");
  const [scriptLoading, setScriptLoading] = useState(false);'''

new_state = '''  const [over, setOver] = useState(false);
  const [creationMode, setCreationMode] = useState<"idea" | "upload" | "script">("idea");
  const [ideaText, setIdeaText] = useState("");
  const [ideaTpl, setIdeaTpl] = useState("dao_tao_nang_dong");
  const [ideaVoice, setIdeaVoice] = useState("af_sarah");
  const [ideaLoading, setIdeaLoading] = useState(false);
  const [ideaStep, setIdeaStep] = useState("");
  const [scriptText, setScriptText] = useState("");
  const [scriptTitle, setScriptTitle] = useState("");
  const [scriptVoice, setScriptVoice] = useState("af_sarah");
  const [scriptLoading, setScriptLoading] = useState(false);'''

if old_state in code:
    code = code.replace(old_state, new_state, 1)

# 2. Thêm hàm createFromIdea
old_fn = '''  const createFromScript = async () => {'''
new_fn = '''  const createFromIdea = async () => {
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

  const createFromScript = async () => {'''

if old_fn in code and "const createFromIdea =" not in code:
    code = code.replace(old_fn, new_fn, 1)

# 3. Nâng cấp thanh Tab và UI Khối 1
old_ui_tabs = '''            {!proj && (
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
            )}'''

new_ui_tabs = '''            {!proj && (
              <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
                <button
                  type="button"
                  style={{
                    padding: "8px 16px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 700,
                    background: creationMode === "idea" ? "var(--orange, #c55a11)" : "rgba(255,255,255,0.06)",
                    color: "#fff", transition: "all .15s", boxShadow: creationMode === "idea" ? "0 4px 12px rgba(197,90,17,.35)" : "none"
                  }}
                  onClick={() => setCreationMode("idea")}
                >
                  ✨ Nói ý tưởng → Làm video (Prompt to Video)
                </button>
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
                  📝 Nhập kịch bản sẵn
                </button>
              </div>
            )}
            {!proj && creationMode === "idea" && (
              <div style={{ background: "rgba(255,255,255,0.03)", padding: 18, borderRadius: 12, border: "1px solid rgba(197,90,17,0.3)", boxShadow: "0 8px 30px rgba(0,0,0,.35)" }}>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", marginBottom: 6, fontSize: 13, fontWeight: 700, color: "var(--orange, #c55a11)" }}>
                    💡 Nhập ý tưởng hoặc chủ đề bạn muốn làm video:
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Ví dụ: 3 sai lầm khiến căn hộ chung cư mãi không bán được giá cao, hoặc 5 bí quyết quản lý dòng tiền cho chủ doanh nghiệp..."
                    value={ideaText}
                    onChange={(e) => setIdeaText(e.target.value)}
                    style={{ width: "100%", padding: "12px", borderRadius: 8, background: "#111", border: "1px solid rgba(255,255,255,0.18)", color: "#fff", fontFamily: "inherit", fontSize: 14, resize: "vertical", boxSizing: "border-box" }}
                  />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                  <div>
                    <label style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 700 }}>Phong cách dựng</label>
                    <select
                      value={ideaTpl}
                      onChange={(e) => setIdeaTpl(e.target.value)}
                      style={{ width: "100%", padding: "10px", borderRadius: 8, background: "#111", border: "1px solid rgba(255,255,255,0.15)", color: "#fff" }}
                    >
                      <option value="dao_tao_nang_dong">⚡ Đào tạo · Năng động</option>
                      <option value="bds_sang_trong">🏢 Bất động sản · Sang trọng</option>
                      <option value="review_ban_hang">🛍️ Review · Bán hàng</option>
                      <option value="ca_nhan_truyen_cam_hung">✨ Truyền cảm hứng</option>
                      <option value="toi_gian">🌿 Tối giản</option>
                      <option value="hinton_reels">🔥 Hinton Reels (Nhịp gắt)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 700 }}>Giọng đọc thuyết minh (TTS)</label>
                    <select
                      value={ideaVoice}
                      onChange={(e) => setIdeaVoice(e.target.value)}
                      style={{ width: "100%", padding: "10px", borderRadius: 8, background: "#111", border: "1px solid rgba(255,255,255,0.15)", color: "#fff" }}
                    >
                      <option value="af_sarah">👩 Sarah (Nữ truyền cảm)</option>
                      <option value="af_bella">👧 Bella (Nữ trẻ trung)</option>
                      <option value="am_michael">👨 Michael (Nam trầm ấm)</option>
                      <option value="am_adam">👨 Adam (Nam chuyên nghiệp)</option>
                      <option value="bf_alice">👩 Alice (Nữ giọng Anh - UK)</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={ideaLoading || !ideaText.trim()}
                  onClick={createFromIdea}
                  style={{
                    width: "100%", padding: "14px", borderRadius: 10, border: "none", cursor: ideaLoading ? "not-allowed" : "pointer",
                    background: "var(--orange, #c55a11)", color: "#fff", fontWeight: 800, fontSize: 15, transition: "opacity .2s",
                    boxShadow: "0 4px 15px rgba(197,90,17,.4)", opacity: (ideaLoading || !ideaText.trim()) ? 0.6 : 1
                  }}
                >
                  {ideaLoading ? `⏳ ${ideaStep || "Đang tạo video bằng AI..."}` : "🚀 Bấm để AI làm video ngay"}
                </button>
              </div>
            )}'''

if old_ui_tabs in code:
    code = code.replace(old_ui_tabs, new_ui_tabs, 1)

home_p.write_text(code, encoding="utf-8")
print("Updated Home.tsx with Prompt-to-Video feature!")
