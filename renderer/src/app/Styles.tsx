import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

type Ref = { id: string; url: string | null; title: string | null; status: string; message: string; uploader?: string; sheet: string | null; metrics?: any };
type Style = {
  id: string; name: string; desc: string; base_template: string; template_id: string; ready: boolean;
  learn: { status: string; message: string; progress: number }; refs: Ref[];
  metrics?: any; params?: any; auto_params?: any; notes?: string;
};

const MOODS: Record<string, string> = { nang_dong: "Năng động", sang_trong: "Sang trọng", truyen_cam_hung: "Truyền cảm hứng", toi_gian: "Tối giản" };
const PACES: [string, string][] = [["gat", "Gắt"], ["vua", "Vừa"], ["thoang", "Thoáng"]];
const ST_TXT: Record<string, string> = { cho: "Chờ học", dang_tai: "Đang tải", dang_phan_tich: "Đang phân tích", xong: "Đã học", loi: "Lỗi" };

export const Styles: React.FC<{ catalog: any; back: () => void; useStyle: (tpl: string) => void }> = ({ catalog, back, useStyle }) => {
  const [list, setList] = useState<Style[]>([]);
  const [cur, setCur] = useState<Style | null>(null);
  const [newName, setNewName] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const timer = useRef<any>(null);

  const loadList = useCallback(async () => { const l = await api<Style[]>("/api/styles"); setList(l); return l; }, []);
  const open = useCallback(async (id: string) => { setCur(await api<Style>(`/api/styles/${id}`)); }, []);
  useEffect(() => { loadList().then((l) => { if (l[0]) open(l[0].id); }); }, [loadList, open]);

  // theo dõi lúc đang học
  useEffect(() => {
    if (!cur || cur.learn?.status !== "dang_chay") return;
    const t = setInterval(async () => {
      const s = await api<Style>(`/api/styles/${cur.id}`);
      setCur(s);
      if (s.learn.status !== "dang_chay") { clearInterval(t); loadList(); }
    }, 1500);
    return () => clearInterval(t);
  }, [cur?.id, cur?.learn?.status, loadList]);

  const run = async (label: string, f: () => Promise<any>) => {
    setBusy(label);
    try { const r = await f(); if (r && r.id) setCur(r); } catch (e: any) { alert(e.message); }
    setBusy("");
  };

  const create = () => run("tao", async () => {
    const s = await api<Style>("/api/styles", { body: { name: newName.trim() } });
    setNewName(""); await loadList(); return s;
  });
  const save = (fields: any, debounce = 0) => {
    if (!cur) return;
    clearTimeout(timer.current);
    const go = async () => { const s = await api<Style>(`/api/styles/${cur.id}`, { method: "PUT", body: fields }); setCur(s); loadList(); };
    debounce ? (timer.current = setTimeout(go, debounce)) : go();
  };
  const setParam = (k: string, v: any) => {
    if (!cur?.params) return;
    setCur({ ...cur, params: { ...cur.params, [k]: v } });
    save({ params: { [k]: v } }, 400);
  };

  const addLink = () => cur && link.trim() && run("link", async () => {
    const s = await api<Style>(`/api/styles/${cur.id}/refs`, { body: { url: link.trim() } }); setLink(""); return s;
  });
  const addFile = (f: File) => cur && run("file", async () => {
    const fd = new FormData(); fd.append("file", f);
    return api<Style>(`/api/styles/${cur.id}/refs/upload`, { form: fd });
  });
  const learn = () => cur && run("hoc", () => api<Style>(`/api/styles/${cur.id}/learn`, { method: "POST" }));
  const copySkill = async () => {
    if (!cur) return;
    const t = await (await fetch(`/api/styles/${cur.id}/skill.md`)).text();
    try { await navigator.clipboard.writeText(t); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { alert(t); }
  };

  const p = cur?.params, m = cur?.metrics;
  const learning = cur?.learn?.status === "dang_chay";
  const tpls = catalog?.templates || {};

  return (
    <div className="styles-page">
      <aside className="st-list">
        <button className="ghost sm" onClick={back}>← Về trang chủ</button>
        <h2>Phong cách của tôi</h2>
        <p className="hint">Mỗi phong cách là 1 dự án riêng: dán link video mẫu → app học cách dựng → dùng như 1 template.</p>
        <div className="st-new">
          <input placeholder="Tên phong cách, vd: Kiểu Vhunter" value={newName} onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && create()} />
          <button className="go sm" disabled={!!busy} onClick={create}>＋ Tạo</button>
        </div>
        {list.map((s) => (
          <button key={s.id} className={`st-item ${cur?.id === s.id ? "on" : ""}`} onClick={() => open(s.id)}>
            <b>{s.name}</b>
            <small>{s.refs.length} video mẫu · {s.learn?.status === "dang_chay" ? "đang học…" : s.ready ? "đã học" : "chưa học"}</small>
          </button>
        ))}
        {!list.length && <div className="hint">Chưa có phong cách nào. Đặt tên rồi bấm Tạo.</div>}
      </aside>

      {cur ? (
        <main className="st-main">
          <div className="st-head">
            <input className="st-name" value={cur.name} onChange={(e) => setCur({ ...cur, name: e.target.value })} onBlur={() => save({ name: cur.name })} />
            {cur.ready && <button className="ghost" onClick={async () => { await api("/api/settings", { body: { default_template: cur.template_id, auto_build: true } }); alert(`Đã đặt "${cur.name}" làm mặc định.\nTừ giờ thả video thô vào trang Dựng video là app tự dựng theo phong cách này.`); }}>⚡ Đặt mặc định</button>}
            {cur.ready && <button className="go sm" onClick={() => useStyle(cur.template_id)}>Dựng video theo phong cách này →</button>}
          </div>
          <textarea className="st-desc" placeholder="Mô tả ngắn: dùng cho ai, kênh nào, cảm giác gì…" value={cur.desc || ""}
            onChange={(e) => setCur({ ...cur, desc: e.target.value })} onBlur={() => save({ desc: cur.desc })} />

          <section className="st-card">
            <h3><span className="num">1</span> Video mẫu</h3>
            <div className="st-add">
              <input placeholder="Dán link TikTok / YouTube / Facebook / Instagram…" value={link} onChange={(e) => setLink(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addLink()} />
              <button className="ghost" disabled={!!busy || !link.trim()} onClick={addLink}>Thêm link</button>
              <button className="ghost" disabled={!!busy} onClick={() => fileRef.current?.click()}>{busy === "file" ? "Đang tải lên…" : "Tải file lên"}</button>
              <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; f && addFile(f); }} />
            </div>
            <div className="hint">Nên đưa 2–5 video cùng một kiểu dựng. Video mẫu chỉ dùng để học, không đưa vào video của bạn.</div>
            <div className="refs">
              {cur.refs.map((r) => (
                <div key={r.id} className={`ref ${r.status}`}>
                  {r.sheet ? <img src={r.sheet} /> : <div className="ph">{ST_TXT[r.status] || r.status}</div>}
                  <div className="ref-b">
                    <b title={r.url || ""}>{r.title || r.url || "Video tải lên"}</b>
                    {r.uploader && <small>{r.uploader}</small>}
                    <span className={`rs ${r.status}`}>{ST_TXT[r.status] || r.status}</span>
                    <small>{r.message}</small>
                  </div>
                  <button className="x" title="Bỏ video mẫu" disabled={learning}
                    onClick={() => run("rm", () => api(`/api/styles/${cur.id}/refs/${r.id}`, { method: "DELETE" }))}>×</button>
                </div>
              ))}
            </div>
            <button className="go" disabled={learning || !cur.refs.length || !!busy} onClick={learn}>
              {learning ? "Đang học phong cách…" : cur.ready ? "Học lại (gồm video mới thêm)" : "Học phong cách"}</button>
            {(learning || cur.learn?.status === "loi" || cur.learn?.status === "xong") && (
              <div className="pbox">
                <div className="ptop"><span>{cur.learn.message}</span>{learning && <span className="pct">{Math.round(cur.learn.progress * 100)}%</span>}</div>
                {learning && <div className="bar big"><div style={{ width: `${cur.learn.progress * 100}%` }} /></div>}
              </div>
            )}
          </section>

          {p && m && (
            <section className="st-card">
              <h3><span className="num">2</span> Phong cách học được</h3>
              <div className="pills">
                <span className="pill o">{m.changes_per_min} lần đổi hình/phút</span>
                <span className="pill">nghỉ giữa câu ~{Number(m.pause_median || 0).toFixed(2)}s</span>
                <span className="pill">{m.music ? "có nhạc nền" : "không nhạc nền"}</span>
                <span className="pill">chữ trên màn hình {Math.round((m.text_ratio || 0) * 100)}%</span>
                {m.accent && <span className="pill"><i className="sw-dot" style={{ background: m.accent }} /> màu nhấn {m.accent}</span>}
                <span className="pill">{m.aspect === "doc" ? "video dọc" : m.aspect === "ngang" ? "video ngang" : "video vuông"}</span>
              </div>
              <div className="hint">Thông số dưới đây máy tự suy ra — chỉnh tay được, lưu ngay.</div>
              <div className="pgrid">
                <div className="pf"><label>Nhịp cắt</label>
                  <div className="seg">{PACES.map(([v, t]) => <button key={v} className={p.pace === v ? "on" : ""} onClick={() => setParam("pace", v)}>{t}</button>)}</div></div>
                <div className="pf"><label>Zoom xen kẽ ở vết cắt · {p.cut_zoom <= 1 ? "tắt" : `${Math.round(p.cut_zoom * 100)}%`}</label>
                  <input type="range" min={1} max={1.2} step={0.01} value={p.cut_zoom} onChange={(e) => setParam("cut_zoom", +e.target.value)} /></div>
                <div className="pf"><label>Điểm nhấn tối đa 1 lần mỗi · {p.accent_gap}s</label>
                  <input type="range" min={2} max={8} step={0.5} value={p.accent_gap} onChange={(e) => setParam("accent_gap", +e.target.value)} /></div>
                <div className="pf"><label>Hiệu ứng chữ nhấn</label>
                  <select value={p.text_effect} onChange={(e) => setParam("text_effect", e.target.value)}>
                    {Object.entries(catalog.text_effects).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="pf"><label className="row">Phụ đề <input type="checkbox" className="sw" checked={p.sub_enabled} onChange={(e) => setParam("sub_enabled", e.target.checked)} /></label>
                  <select value={p.sub_style} disabled={!p.sub_enabled} onChange={(e) => setParam("sub_style", e.target.value)}>
                    {Object.entries(catalog.subtitle_styles).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="pf"><label>Màu chữ · màu từ khóa</label>
                  <div className="row"><input type="color" value={p.sub_color} onChange={(e) => setParam("sub_color", e.target.value)} />
                    <input type="color" value={p.sub_accent} onChange={(e) => setParam("sub_accent", e.target.value)} /></div></div>
                <div className="pf"><label>Vị trí phụ đề · {Math.round(p.sub_y * 100)}% từ trên xuống</label>
                  <input type="range" min={0.1} max={0.9} step={0.01} value={p.sub_y} onChange={(e) => setParam("sub_y", +e.target.value)} /></div>
                <div className="pf"><label>Cỡ phụ đề · x{p.sub_size}</label>
                  <input type="range" min={0.6} max={1.8} step={0.05} value={p.sub_size} onChange={(e) => setParam("sub_size", +e.target.value)} /></div>
                <div className="pf"><label>Chuyển cảnh</label>
                  <select value={p.transition || ""} onChange={(e) => setParam("transition", e.target.value || null)}>
                    <option value="">Không — cắt thẳng</option>
                    {Object.entries(catalog.transitions).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="pf"><label className="row">Âm thanh SFX <input type="checkbox" className="sw" checked={p.sfx} onChange={(e) => setParam("sfx", e.target.checked)} /></label></div>
                <div className="pf"><label className="row">Nhạc nền <input type="checkbox" className="sw" checked={p.music} onChange={(e) => setParam("music", e.target.checked)} /></label>
                  <div className="row"><select value={p.music_mood} disabled={!p.music} onChange={(e) => setParam("music_mood", e.target.value)}>
                    {Object.entries(MOODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <input type="range" min={0.1} max={0.8} step={0.05} disabled={!p.music} value={p.music_volume} onChange={(e) => setParam("music_volume", +e.target.value)} /></div></div>
                <div className="pf"><label>Màu hình (LUT)</label>
                  <select value={p.lut} onChange={(e) => setParam("lut", e.target.value)}>
                    {Object.entries(catalog.luts).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="pf"><label>Kiểu ảnh minh họa theo template</label>
                  <select value={cur.base_template} onChange={(e) => save({ base_template: e.target.value })}>
                    {Object.entries(tpls).filter(([k]) => !k.startsWith("st_")).map(([k, v]: any) => <option key={k} value={k}>{v.label}</option>)}</select></div>
              </div>
              <button className="link" onClick={() => save({ reset_params: true })}>↺ Về thông số máy học</button>
            </section>
          )}

          {cur.ready && (
            <>
              <section className="st-card">
                <h3><span className="num">3</span> Ghi chú tay nghề</h3>
                <textarea className="st-notes" rows={5} placeholder={"Viết thêm những gì máy không đo được, vd:\n- Hook luôn là 1 câu hỏi về tiền\n- Kết video bằng câu kêu gọi lưu lại\n- Không dùng emoji trên phụ đề"}
                  value={cur.notes || ""} onChange={(e) => setCur({ ...cur, notes: e.target.value })} onBlur={() => save({ notes: cur.notes })} />
              </section>
              <section className="st-card">
                <h3><span className="num">4</span> Dùng trong Claude (Projects)</h3>
                <div className="row">
                  <a className="go sm" href={`/api/styles/${cur.id}/skill.md?download=1`}>Tải SKILL.md</a>
                  <button className="ghost" onClick={copySkill}>{copied ? "✓ Đã sao chép" : "Sao chép nội dung"}</button>
                </div>
                <ol className="howto">
                  <li>Mở Claude → <b>Projects</b> → <b>Tạo project</b>, đặt tên vd: <i>Hinton · {cur.name}</i>.</li>
                  <li>Dán nội dung vừa sao chép vào <b>Project instructions</b> (hoặc thêm file SKILL.md vào <b>Project knowledge</b>).</li>
                  <li>Trong project đó, nói: <i>“Dựng video E:\…\video.mp4 theo phong cách {cur.name}”</i> — Claude dùng Hinton Edit (MCP) với template <code>{cur.template_id}</code>.</li>
                  <li>Mỗi phong cách = 1 project riêng → không lẫn tay nghề giữa các khách/kênh.</li>
                </ol>
              </section>
            </>
          )}
          <button className="danger sm st-del" onClick={() => { if (confirm(`Xóa phong cách "${cur.name}"? (chuyển vào thư mục styles/_da_xoa, khôi phục được)`)) run("xoa", async () => { await api(`/api/styles/${cur.id}`, { method: "DELETE" }); const l = await loadList(); setCur(null); if (l[0]) open(l[0].id); }); }}>Xóa phong cách</button>
        </main>
      ) : <main className="st-main st-empty">Tạo một phong cách ở cột bên trái để bắt đầu.</main>}
    </div>
  );
};
