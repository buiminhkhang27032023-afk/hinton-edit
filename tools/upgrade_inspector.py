# -*- coding: utf-8 -*-
"""Nâng cấp Inspector.tsx với nút Tách nền AI và bộ chỉnh chuyển động Ken Burns."""
from pathlib import Path

p = Path(r"E:\HintonEdit\renderer\src\app\Inspector.tsx")
code = p.read_text(encoding="utf-8")

# 1. Thêm state cutting
if "const [cutting, setCutting] = useState(false);" not in code:
    code = code.replace(
        "export const Inspector: React.FC<{ ctx: Ctx; remove: () => void; aspect: string }> = ({ ctx, remove, aspect }) => {\n",
        "export const Inspector: React.FC<{ ctx: Ctx; remove: () => void; aspect: string }> = ({ ctx, remove, aspect }) => {\n  const [cutting, setCutting] = useState(false);\n"
    )

# 2. Thêm hàm handleCutout và UI
target_snippet = '''      {!item.video && <button className="ghost sm" onClick={() => flowPrompt(ctx.pid, item.id)}>🎨 Tạo ảnh bằng Google Flow</button>}
      <div className="field"><label>Kiểu chèn (12 kiểu)</label>
        <select value={item.layout} onChange={(e) => upd({ layout: e.target.value })}>
          {Object.entries(cat?.image_layouts || {}).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></div>'''

replacement_snippet = '''      <div className="row" style={{ gap: 6, margin: "6px 0" }}>
        {!item.video && (
          <button
            className="ghost sm"
            style={{ background: "rgba(197, 90, 17, 0.15)", border: "1px solid var(--orange, #c55a11)", color: "var(--orange, #c55a11)", fontWeight: 700 }}
            disabled={cutting}
            onClick={async () => {
              if (cutting) return;
              setCutting(true);
              try {
                const res = await api<{ status: string; url: string; layout: string }>(
                  `/api/projects/${ctx.pid}/images/${item.id}/cutout`,
                  { method: "POST" }
                );
                upd({ url: res.url, layout: res.layout });
              } catch (e: any) {
                alert("Lỗi tách nền: " + e.message);
              } finally {
                setCutting(false);
              }
            }}
          >
            {cutting ? "⏳ Đang tách nền AI..." : "🪄 Tách nền AI (Offline)"}
          </button>
        )}
        {!item.video && <button className="ghost sm" onClick={() => flowPrompt(ctx.pid, item.id)}>🎨 Tạo ảnh Google Flow</button>}
      </div>
      <div className="field"><label>Kiểu chèn (12 kiểu)</label>
        <select value={item.layout} onChange={(e) => upd({ layout: e.target.value })}>
          {Object.entries(cat?.image_layouts || {}).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div className="field">
        <label>Chuyển động Ken Burns & Keyframe</label>
        <select
          value={item.motion?.type || (item.layout === "ken_burns" ? "zoom_in" : "none")}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "none") {
              upd({ motion: undefined });
            } else {
              upd({
                motion: {
                  ...(item.motion || {}),
                  type: v,
                  zoom_start: item.motion?.zoom_start ?? 1.0,
                  zoom_end: item.motion?.zoom_end ?? 1.2,
                  focus: item.motion?.focus ?? [0.5, 0.5],
                  easing: item.motion?.easing ?? "cubic",
                },
              });
            }
          }}
        >
          <option value="none">Tĩnh (Không chuyển động)</option>
          <option value="zoom_in">🔍 Phóng to chậm (Zoom In)</option>
          <option value="zoom_out">🔎 Thu nhỏ dần (Zoom Out)</option>
          <option value="pan_left">⬅️ Lia máy sang trái (Pan Left)</option>
          <option value="pan_right">➡️ Lia máy sang phải (Pan Right)</option>
          <option value="pan_up">⬆️ Lia máy lên trên (Pan Up)</option>
          <option value="pan_down">⬇️ Lia máy xuống dưới (Pan Down)</option>
          <option value="diagonal">↗️ Chuyển động chéo góc</option>
        </select>
      </div>
      {item.motion && (
        <div className="field" style={{ background: "rgba(255,255,255,0.03)", padding: "8px 10px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.08)" }}>
          <div className="field">
            <label>Độ phóng kết thúc · {Math.round((item.motion.zoom_end ?? 1.2) * 100)}%</label>
            <input
              type="range"
              min={1.05}
              max={1.6}
              step={0.02}
              value={item.motion.zoom_end ?? 1.2}
              onChange={(e) => upd({ motion: { ...item.motion, zoom_end: +e.target.value } }, "motion")}
            />
          </div>
          <div className="field">
            <label>Tâm điểm lấy nét (Focus)</label>
            <div className="row">
              <span style={{ fontSize: 12 }}>Ngang</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={item.motion.focus?.[0] ?? 0.5}
                onChange={(e) => upd({ motion: { ...item.motion, focus: [+e.target.value, item.motion.focus?.[1] ?? 0.5] } }, "focus")}
              />
            </div>
            <div className="row">
              <span style={{ fontSize: 12 }}>Dọc</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={item.motion.focus?.[1] ?? 0.5}
                onChange={(e) => upd({ motion: { ...item.motion, focus: [item.motion.focus?.[0] ?? 0.5, +e.target.value] } }, "focus")}
              />
            </div>
          </div>
          <div className="field">
            <label>Đường cong Easing</label>
            <div className="chips2">
              {[["cubic", "Mượt (Cubic)"], ["quad", "Nhẹ (Quad)"], ["linear", "Đều (Linear)"]].map(([k, v]) => (
                <button
                  key={k}
                  className={(item.motion.easing || "cubic") === k ? "on" : ""}
                  onClick={() => upd({ motion: { ...item.motion, easing: k } })}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}'''

if "🪄 Tách nền AI (Offline)" not in code:
    code = code.replace(target_snippet, replacement_snippet)
    p.write_text(code, encoding="utf-8")
    print("Updated Inspector.tsx with Cutout and Ken Burns controls!")
else:
    print("Inspector.tsx already updated.")
