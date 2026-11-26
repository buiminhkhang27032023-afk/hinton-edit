import React, { useState } from "react";
import type { Plan } from "../composition/types";
import { api } from "./api";

/** Dựng lại bản nháp ngay trong trình sửa: đổi phong cách → bộ não lập lại hook, chữ nhấn, hiệu ứng, nhạc.
 *  Bản đang sửa được tự lưu thành phiên bản "Trước khi dựng lại" nên luôn quay về được. */
export const RebuildDialog: React.FC<{ pid: string; plan: Plan; catalog: any; close: () => void; done: () => void }> = ({ pid, plan, catalog, close, done }) => {
  const tpls = catalog?.templates || {};
  const [template, setTemplate] = useState(plan.template || "dao_tao_nang_dong");
  const [denoise, setDenoise] = useState(true);
  const [cmode, setCmode] = useState<"keep" | "condense">("keep");
  const [target, setTarget] = useState("auto");
  const [images, setImages] = useState(true);
  const [aiNote, setAiNote] = useState(plan.ai_note || "");
  const [job, setJob] = useState<any>(null);
  const running = job?.status === "dang_chay";

  const addChip = (chip: string) => {
    setAiNote((prev) => {
      const cur = prev.trim();
      if (!cur) return chip;
      if (cur.toLowerCase().includes(chip.toLowerCase())) return cur;
      return `${cur}, ${chip.charAt(0).toLowerCase() + chip.slice(1)}`;
    });
  };

  const start = async () => {
    try {
      const j = await api(`/api/projects/${pid}/analyze`, {
        body: {
          template,
          outputs: plan.outputs,
          mode: (plan as any).mode || "auto",
          options: {
            denoise,
            condense: { mode: cmode, target: target === "auto" ? "auto" : +target },
            auto_images: true,
            ...(aiNote.trim() ? { ai_note: aiNote.trim() } : {}),
          },
        },
      });
      setJob(j);
      const t = setInterval(async () => {
        const s = await api(`/api/projects/${pid}/job/analyze`);
        setJob(s);
        if (["xong", "loi", "huy"].includes(s.status)) { clearInterval(t); if (s.status === "xong") setTimeout(done, 400); }
      }, 1000);
    } catch (e: any) { alert(e.message); }
  };

  return (
    <div className="modal" onPointerDown={(e) => e.target === e.currentTarget && !running && close()}>
      <div className="dlg ask-dlg">
        <div className="row"><h2>Dựng lại bản nháp</h2><div className="grow" />{!running && <button className="ghost sm" onClick={close}>Đóng</button>}</div>
        <div className="hint">App lập lại toàn bộ: cắt lặng, hook, chữ nhấn, hiệu ứng, SFX, nhạc theo phong cách bạn chọn.
          Không cần nghe lại chữ nên nhanh hơn lần đầu. <b>Bản đang sửa được tự lưu thành phiên bản</b> “Trước khi dựng lại” — quay về được ở ô Phiên bản.</div>
        <div className="label">Phong cách</div>
        <div className="tpls">
          {Object.entries(tpls)
            .filter(([, v]: any) => !v?.mode || v.mode === "upload")
            .map(([k, v]: any) => (
            <button key={k} disabled={running} className={`tpl ${template === k ? "on" : ""}`} onClick={() => setTemplate(k)}>
              <b>{v.label}</b><small>{catalog.presets?.[v.preset]}</small>
            </button>
          ))}
        </div>
        <div className="label">Nội dung</div>
        <label className={`askopt ${cmode === "keep" ? "on" : ""}`}><input type="radio" checked={cmode === "keep"} disabled={running} onChange={() => setCmode("keep")} />
          <div><b>Giữ nguyên nội dung</b><small>Vẫn cắt câu nói lại, tiếng ờ/ừm/à — không bỏ ý nào</small></div></label>
        <label className={`askopt ${cmode === "condense" ? "on" : ""}`}><input type="radio" checked={cmode === "condense"} disabled={running} onChange={() => setCmode("condense")} />
          <div><b>✂ Rút gọn — chỉ giữ nội dung chính</b><small>Đọc cả bài rồi mới bỏ phần thừa trong câu chuyện</small>
            {cmode === "condense" && <div className="seg four" onClick={(e) => e.preventDefault()}>
              {[["auto", "Tự động"], ["60", "~60 giây"], ["90", "~90 giây"], ["180", "~3 phút"]].map(([v, t]) =>
                <button key={v} className={target === v ? "on" : ""} onClick={() => setTarget(v)}>{t}</button>)}</div>}
          </div></label>
        <div className="hint">🖼 Luôn tự chèn ảnh: dùng ảnh/video đã tải vào dự án trước, thiếu thì app tự tạo. Luôn cắt câu nói lại, tiếng ờ/ừm/à.</div>
        <div className="ai-note-box">
          <div className="ai-note-header">
            <b>📝 Ghi chú cho AI</b>
            <small>không bắt buộc</small>
          </div>
          <textarea
            className="ai-note-textarea"
            rows={2}
            disabled={running}
            placeholder="Bạn muốn edit video thế nào? (không bắt buộc) — ví dụ: giữ đoạn mở đầu, nhấn mạnh 3 bước, chữ nhấn màu cam, nhạc sôi động hơn..."
            value={aiNote}
            onChange={(e) => setAiNote(e.target.value)}
          />
          <div className="ai-note-chips">
            {["Giữ đoạn mở đầu", "Nhấn mạnh các con số", "Chữ nhấn to hơn, màu cam", "Nhạc sôi động hơn", "Bớt hiệu ứng nửa sau"].map((c) => (
              <button key={c} type="button" disabled={running} className="ai-note-chip" onClick={() => addChip(c)}>+ {c}</button>
            ))}
          </div>
        </div>
        <label className="tog rb-opt"><input type="checkbox" checked={denoise} disabled={running} onChange={(e) => setDenoise(e.target.checked)} /> Lọc ồn giọng nói</label>
        {!job && <button className="go" onClick={start}>⟳ Dựng lại</button>}
        {job && <div className="pbox">
          <div className="ptop"><span>{job.status === "xong" ? "Xong — đang mở bản mới…" : job.message}</span><span className="pct">{Math.round((job.progress || 0) * 100)}%</span></div>
          <div className="bar big"><div style={{ width: `${(job.progress || 0) * 100}%` }} /></div>
          <ul className="steps">{(job.steps || []).map((s: any) => <li key={s.key} className={s.state}><span className="ic" /><span>{s.label}{s.message && <small>{s.message}</small>}</span></li>)}</ul>
          {running && <button className="ghost sm" onClick={() => api(`/api/projects/${pid}/cancel/analyze`, { method: "POST" })}>Hủy</button>}
          {job.error && <div className="err">Lỗi: {job.error}</div>}
          {["loi", "huy"].includes(job.status) && <button className="go sm" onClick={() => setJob(null)}>Thử lại</button>}
        </div>}
      </div>
    </div>
  );
};
