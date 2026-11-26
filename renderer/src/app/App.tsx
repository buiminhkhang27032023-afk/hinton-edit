import { FONTS_LIST } from "./Inspector";
import { ShortcutModal } from "./ShortcutModal";
import React, { useEffect, useState } from "react";
import { HintonLogo } from "./HintonLogo";
import { api, APP_BUILD } from "./api";
import { Home } from "./Home";
import { Editor } from "./Editor";
import { Settings } from "./Settings";
import { Styles } from "./Styles";
import { Test2View } from "./Test2View";
import { Test3View } from "./Test3View";

const q = () => new URLSearchParams(location.search);

/** Phiên bản engine `v` mới hơn giao diện đang chạy (APP_BUILD)? So từng số: 0.5.10 > 0.5.9. */
function newer(v: string) {
  const a = String(v).split(".").map(Number), b = APP_BUILD.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
}

export const App: React.FC = () => {
  const [pid, setPid] = useState<string | null>(() => q().get("p"));
  const [view, setView] = useState<string>(() => (q().get("styles") ? "styles" : "home"));
  const [tpl, setTpl] = useState<string | null>(() => q().get("tpl"));
  const [catalog, setCatalog] = useState<any>(null);
  const [settings, setSettings] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [defaultFont, setDefaultFont] = useState("Phudu");
  const [defaultAccent, setDefaultAccent] = useState("#FFD400");
  useEffect(() => {
    api("/api/settings").then((st) => {
      if (st.default_font) setDefaultFont(st.default_font);
      if (st.subtitle_accent) setDefaultAccent(st.subtitle_accent);
    }).catch(() => {});
  }, []);
  const changeDefaultFont = (f: string) => {
    setDefaultFont(f);
    api("/api/settings", { body: { default_font: f } }).catch(() => {});
  };
  const changeDefaultAccent = (c: string) => {
    setDefaultAccent(c);
    api("/api/settings", { body: { subtitle_accent: c } }).catch(() => {});
  };
  const [stale, setStale] = useState<"" | "cu" | "dang" | "moi">("");
  useEffect(() => { api("/api/health").then((h) => h.version !== APP_BUILD && setStale(newer(h.version) ? "moi" : "cu")).catch(() => {}); }, []);
  // Engine được cập nhật + khởi động lại từ bên ngoài (bộ cài, Claude Code…) mà cửa sổ này vẫn giữ giao diện cũ trong bộ nhớ
  // -> tự tải lại ở màn hình chính; đang trong trình sửa thì chỉ hiện nút Tải lại (không ngắt việc đang sửa).
  // Chỉ khi engine MỚI HƠN giao diện — giao diện mới hơn engine thì tải lại không giúp gì (tránh tải lại vòng lặp).
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const h = await api("/api/health");
        if (h.version !== APP_BUILD && newer(h.version)) { if (!q().get("p")) location.reload(); else setStale("moi"); }
      } catch { /* engine đang khởi động lại */ }
    }, 10000);
    return () => clearInterval(t);
  }, []);
  const restart = async () => {
    setStale("dang");
    try { await api("/api/restart", { method: "POST" }); }
    catch { alert("Bản đang chạy quá cũ để tự khởi động lại: hãy đóng cửa sổ đen Hinton Edit rồi mở lại từ biểu tượng ngoài Desktop."); setStale("cu"); return; }
    const t0 = Date.now();
    const t = setInterval(async () => {
      try { const h = await api("/api/health"); if (h.version === APP_BUILD) { clearInterval(t); location.reload(); } } catch { /* engine đang khởi động */ }
      if (Date.now() - t0 > 60000) { clearInterval(t); setStale("cu"); }
    }, 1000);
  };
  const banner = stale && <div className="update-bar">{stale === "dang" ? "Đang khởi động lại app…" : stale === "moi" ? <>App vừa được cập nhật lên bản mới. <button onClick={() => location.reload()}>Tải lại</button></> : <>Đã có bản cập nhật — cần khởi động lại để dùng đủ chức năng mới. <button onClick={restart}>Khởi động lại app</button></>}</div>;
  const loadCatalog = () => api("/api/catalog").then(setCatalog).catch(() => {});
  useEffect(() => {
    loadCatalog();
    const h = () => loadCatalog();
    window.addEventListener("hinton-catalog-reload", h); return () => window.removeEventListener("hinton-catalog-reload", h);
  }, []);
  useEffect(() => {
    const onPop = () => { setPid(q().get("p")); setView(q().get("styles") ? "styles" : "home"); setTpl(q().get("tpl")); };
    window.addEventListener("popstate", onPop); return () => window.removeEventListener("popstate", onPop);
  }, []);
  const open = (p: string | null) => { history.pushState({}, "", p ? `/?p=${p}` : "/"); setPid(p); setView("home"); loadCatalog(); };
  const goStyles = () => { history.pushState({}, "", "/?styles=1"); setPid(null); setView("styles"); };
  const goHome = (t?: string) => { history.pushState({}, "", t ? `/?tpl=${t}` : "/"); setPid(null); setView("home"); setTpl(t || null); loadCatalog(); };
  if (!catalog) return <div className="loading">Đang khởi động Hinton Edit…</div>;
  return <>
    {banner}
    {pid ? <Editor key={pid} pid={pid} catalog={catalog} home={() => open(null)} openSettings={() => setSettings(true)} />
      : <><header className="topbar"><div className="wrap row">
          <HintonLogo onClick={() => goHome()} />
          <span className="tag">Bản {APP_BUILD}</span>
          <div className="grow" />
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,0.06)", padding: "3px 10px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.12)", marginRight: 8 }}>
            <span style={{ fontSize: 12, color: "#FFC400", fontWeight: 700 }}>🔤 Phông:</span>
            <select
              style={{ background: "transparent", color: "#fff", border: 0, fontWeight: 700, cursor: "pointer", outline: 0, fontSize: 12.5 }}
              value={defaultFont}
              onChange={(e) => changeDefaultFont(e.target.value)}
              title="Phông chữ mặc định cho video mới & phụ đề"
            >
              {FONTS_LIST.map((f) => (
                <option key={f.id} value={f.id} style={{ background: "#222", color: "#fff", fontFamily: f.id }}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,0.06)", padding: "3px 10px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.12)", marginRight: 8 }}>
            <span style={{ fontSize: 12, color: defaultAccent, fontWeight: 700 }}>🎨 Chữ nổi:</span>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              {[
                { c: "#FFD400", name: "Vàng Bùi Hữu Thắng" },
                { c: "#00E5FF", name: "Xanh Cyan" },
                { c: "#3EE07F", name: "Xanh Lá" },
                { c: "#FF4D4D", name: "Đỏ Nổi Bật" },
                { c: "#FFFFFF", name: "Trắng Tinh" },
              ].map((col) => (
                <button
                  key={col.c}
                  type="button"
                  onClick={() => changeDefaultAccent(col.c)}
                  title={`Màu chữ nổi mặc định: ${col.name}`}
                  style={{
                    width: 16, height: 16, borderRadius: "50%",
                    background: col.c,
                    border: defaultAccent === col.c ? "2px solid #fff" : "1px solid rgba(255,255,255,0.3)",
                    boxShadow: defaultAccent === col.c ? `0 0 6px ${col.c}` : "none",
                    cursor: "pointer", padding: 0,
                    transform: defaultAccent === col.c ? "scale(1.2)" : "scale(1)",
                  }}
                />
              ))}
              <input
                type="color"
                value={defaultAccent}
                onChange={(e) => changeDefaultAccent(e.target.value)}
                title="Tự chọn màu chữ nổi bất kỳ"
                style={{ width: 18, height: 18, padding: 0, border: "none", borderRadius: "50%", cursor: "pointer", background: "transparent" }}
              />
            </div>
          </div>
          <button
            className="ghost sm"
            style={{ display: "inline-flex", alignItems: "center", gap: 5, borderColor: "rgba(255,196,0,0.4)", color: "#FFC400", marginRight: 8, padding: "4px 10px", fontWeight: 700 }}
            onClick={() => setShowShortcuts(true)}
            title="Cài đặt phím tắt tự chọn (Cắt, Xóa, Gọt Q/W...)"
          >
            ⌨️ Phím tắt
          </button>
          <button className={`topnav ${view === "styles" ? "on" : ""}`} onClick={goStyles}>★ Phong cách của tôi</button>
        </div></header>
        {view === "styles" ? <Styles catalog={catalog} back={() => goHome()} useStyle={(t) => goHome(t)} />
          : view === "test2" ? <Test2View back={() => goHome()} />
          : view === "test3" ? <Test3View back={() => goHome()} />
          : <Home key={tpl || "home"} catalog={catalog} open={open} openSettings={() => setSettings(true)} initialTemplate={tpl} openStyles={goStyles} openTest2={() => setView("test2")} openTest3={() => setView("test3")} />}</>}
    {settings && <Settings close={() => setSettings(false)} />}
    {showShortcuts && <ShortcutModal close={() => setShowShortcuts(false)} />}
  </>;
};
