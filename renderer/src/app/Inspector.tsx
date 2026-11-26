import { computeZ } from "../composition/types";



import { dataOf, getSceneLayout } from "../composition/scenes";



import { hashStr, sfxNatural } from "../composition/timeline";



import React, { useEffect, useState } from "react";



import { api } from "./api";



import type { Ctx } from "./Editor";



import { centerFor, mapSpan, mapTNext, unmapT } from "../composition/timeline";



import { playPreview } from "./Library";



import { fmt } from "./api";



import { EffectPreview } from "./EffectPreview";







export const FONTS_LIST = [



  { id: "Phudu", name: "Phudu (Mặc định · Chuẩn Reels)" },



  { id: "iCiel Crocante", name: "iCiel Crocante (Nghệ thuật · Nổi bật)" },



  { id: "Be Vietnam Pro", name: "Be Vietnam Pro (Hiện đại · Dễ đọc)" },



  { id: "Playfair Display", name: "Playfair Display (Sang trọng · Có chân)" },



  { id: "JetBrains Mono", name: "JetBrains Mono (Lập trình · Tech)" },



  { id: "Montserrat", name: "Montserrat (Hình học sắc nét)" },



  { id: "Roboto", name: "Roboto (Trung tính · Gọn)" },



  { id: "Impact", name: "Impact (Tiêu đề đậm mạnh)" },



  { id: "Arial", name: "Arial (Cơ bản)" },



];







export const FONT_WEIGHTS = [



  { v: 400, l: "400 · Bình thường" },



  { v: 600, l: "600 · Bán đậm" },



  { v: 700, l: "700 · Đậm" },



  { v: 900, l: "900 · Rất đậm" },



];







const SW = ["#FFFFFF", "#C55A11", "#FFD400", "#E53935", "#1F3864", "#2E9E4F", "#1E88E5", "#FF4F9A", "#111111", "#D4AF37"];







/** Google Flow không có API: app soạn câu mô tả theo đúng câu đang nói, chép vào bộ nhớ tạm rồi mở Flow —



 *  người dùng dán, tạo ảnh (credit gói Google AI của họ), tải về rồi bấm ảnh đó ở tab Ảnh để thay. */



async function aiGenImage(ctx: Ctx, item: any) {

  try {

    const r = await api<{ slots: { id: string; prompt: string }[] }>(`/api/projects/${ctx.pid}/image-prompts?all=true`);

    const p = r.slots.find((s) => s.id === item.id)?.prompt;

    const promptText = p || item.query_or_prompt || item.tag || "modern illustration";

    const q: any = structuredClone(ctx.plan);

    const it = q.images?.find((x: any) => x.id === item.id);

    if (it) {

      it.no_stock = true;

      it.query_or_prompt = promptText;

      ctx.set(q);

    }

    alert(`✨ Đã gửi lệnh cho AI Antigravity vẽ ảnh: "${promptText}".\nAntigravity sẽ tự động tạo ảnh và thả thẳng vào timeline này.`);

  } catch (e: any) {

    alert(e.message || "Lỗi tạo ảnh AI");

  }

}



async function flowPrompt(pid: string, id: string) {



  try {



    const r = await api<{ slots: { id: string; prompt: string }[] }>(`/api/projects/${pid}/image-prompts?all=true`);



    const p = r.slots.find((s) => s.id === id)?.prompt;



    if (!p) throw new Error("Không soạn được câu mô tả cho ảnh này.");



    await navigator.clipboard.writeText(p).catch(() => window.prompt("Chép câu mô tả này:", p));



    window.open("https://flow.google.com", "_blank");



    alert("Đã chép câu mô tả ảnh. Trong Google Flow: dán (Ctrl+V) → tạo ảnh → tải về.\nRồi mở tab Ảnh bên trái → Tải ảnh lên → bấm ảnh vừa tải để thay vào chỗ này.");



  } catch (e: any) { alert(e.message); }



}











export const VideoInspector: React.FC<{



  ctx: Ctx;



  aspect: string;



  initialTab?: "beauty" | "color" | "effects" | "frame";



  isFaceColliding?: boolean;



}> = ({ ctx, aspect, initialTab = "beauty", isFaceColliding }) => {



  const { plan, keeps, time, catalog: cat } = ctx;



  const [tab, setTab] = useState<"beauty" | "color" | "effects" | "frame">(initialTab);







  useEffect(() => {



    if (ctx.sel?.kind === "beauty") setTab("beauty");



    else if (ctx.sel?.kind === "color") setTab("color");



    else if (ctx.sel?.kind === "video_effects") setTab("effects");



  }, [ctx.sel?.kind]);







  const ki = Math.max(0, keeps.findIndex((k) => time < k.off + (k.e - k.s)));



  const k = keeps[ki];



  const c = k ? centerFor(plan, k) : { x: 0.5, y: 0.42, zoom: 1 };



  const man = k && (plan.framing.manual || []).find((m) => m.s <= k.s + 1e-3 && m.e >= k.s);



  const setFrame = (f: Partial<{ x: number; y: number; zoom: number }>, all = false) => {



    const p: any = structuredClone(plan);



    p.framing.manual = (p.framing.manual || []).filter((m: any) => (all ? false : !(m.s <= k.s + 1e-3 && m.e >= k.s)));



    const v = { x: c.x, y: c.y, zoom: c.zoom, ...f };



    if (all) p.framing.manual = keeps.map((kk) => ({ s: kk.s, e: kk.e, ...v }));



    else p.framing.manual.push({ s: k.s, e: k.e, ...v });



    ctx.set(p, { coalesce: `frame-${k?.s}-${Object.keys(f)[0]}` });



  };







  const addFxAtHead = (code: string) => {



    const p: any = structuredClone(plan);



    p.video_effects = p.video_effects || [];



    const id = `vfx_${Date.now()}`;



    p.video_effects.push({



      id,



      effect: code,



      at: ctx.srcTime,



      dur: 1.0,



      sfx: null



    });



    ctx.set(p);



    ctx.select({ kind: "video_effects", id });



  };







  return (



    <div className="insp">



      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>



        <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 6, color: "#FFC400" }}>



          🎬 Chỉnh sửa Video & Mặt



        </h3>



        <button className="ghost sm" onClick={() => ctx.select(null)} title="Bỏ chọn video">✕ Đóng</button>



      </div>







      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 4, marginBottom: 14 }}>



        <button



          type="button"



          className={tab === "beauty" ? "on sm" : "ghost sm"}



          onClick={() => setTab("beauty")}



          style={{



            fontSize: 11,



            padding: "5px 2px",



            borderColor: tab === "beauty" ? "#F472B6" : undefined,



            color: tab === "beauty" ? "#F472B6" : undefined,



            background: tab === "beauty" ? "rgba(244, 114, 182, 0.15)" : undefined,



            fontWeight: tab === "beauty" ? 700 : 500



          }}



        >



          ✨ Da mặt



        </button>



        <button



          type="button"



          className={tab === "color" ? "on sm" : "ghost sm"}



          onClick={() => setTab("color")}



          style={{



            fontSize: 11,



            padding: "5px 2px",



            borderColor: tab === "color" ? "#00E5FF" : undefined,



            color: tab === "color" ? "#00E5FF" : undefined,



            background: tab === "color" ? "rgba(0, 229, 255, 0.15)" : undefined,



            fontWeight: tab === "color" ? 700 : 500



          }}



        >



          🎨 Màu sắc



        </button>



        <button



          type="button"



          className={tab === "effects" ? "on sm" : "ghost sm"}



          onClick={() => setTab("effects")}



          style={{



            fontSize: 11,



            padding: "5px 2px",



            borderColor: tab === "effects" ? "#FFD400" : undefined,



            color: tab === "effects" ? "#FFD400" : undefined,



            background: tab === "effects" ? "rgba(255, 212, 0, 0.15)" : undefined,



            fontWeight: tab === "effects" ? 700 : 500



          }}



        >



          ⚡ Hiệu ứng



        </button>



        <button



          type="button"



          className={tab === "frame" ? "on sm" : "ghost sm"}



          onClick={() => setTab("frame")}



          style={{



            fontSize: 11,



            padding: "5px 2px",



            borderColor: tab === "frame" ? "#3EE07F" : undefined,



            color: tab === "frame" ? "#3EE07F" : undefined,



            background: tab === "frame" ? "rgba(62, 224, 127, 0.15)" : undefined,



            fontWeight: tab === "frame" ? 700 : 500



          }}



        >



          📐 Khung



        </button>



      </div>







      {tab === "beauty" && (



        <>



          <div className="hint" style={{ marginBottom: 12 }}>



            Làm mịn da, mờ khuyết điểm và nâng tông sáng hồng tự nhiên cho người nói.



          </div>







          {isFaceColliding && (



            <div style={{ background: "rgba(255, 69, 58, 0.15)", border: "1px solid #FF453A", borderRadius: 8, padding: "8px 10px", marginBottom: 12, fontSize: 12, color: "#FF453A", display: "flex", alignItems: "center", gap: 6 }}>



              <span>⚠️</span>



              <span>Đang có chữ hoặc ảnh che vào vùng mặt! Hãy kéo phần tử ra khỏi vùng mặt người nói.</span>



            </div>



          )}







          <div className="field">



            <label>GỢI Ý PHONG CÁCH</label>



            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>



              <button



                className="ghost sm"



                style={{ fontSize: 11.5, padding: "5px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}



                onClick={() => {



                  const q: any = structuredClone(plan);



                  q.face_beauty = { enabled: true, smooth: 35, brighten: 15, rosy: 10, clarity: 70 };



                  ctx.set(q);



                }}



              >



                🌸 Tự nhiên



              </button>



              <button



                className="ghost sm"



                style={{ fontSize: 11.5, padding: "5px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}



                onClick={() => {



                  const q: any = structuredClone(plan);



                  q.face_beauty = { enabled: true, smooth: 60, brighten: 25, rosy: 20, clarity: 80 };



                  ctx.set(q);



                }}



              >



                💖 Trắng hồng



              </button>



              <button



                className="ghost sm"



                style={{ fontSize: 11.5, padding: "5px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}



                onClick={() => {



                  const q: any = structuredClone(plan);



                  q.face_beauty = { enabled: true, smooth: 25, brighten: 10, rosy: 5, clarity: 85 };



                  ctx.set(q);



                }}



              >



                💼 Nam tính



              </button>



              <button



                className="ghost sm"



                style={{ fontSize: 11.5, padding: "5px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}



                onClick={() => {



                  const q: any = structuredClone(plan);



                  q.face_beauty = { enabled: true, smooth: 75, brighten: 35, rosy: 20, clarity: 75 };



                  ctx.set(q);



                }}



              >



                🌟 Mịn sứ Glow



              </button>



            </div>



          </div>







          <div className="field">



            <div style={{ display: "flex", justifyContent: "space-between" }}>



              <label>🌸 Mịn da (Mờ lỗ chân lông/thâm)</label>



              <b style={{ color: "#F472B6" }}>{plan.face_beauty?.smooth ?? 0}%</b>



            </div>



            <input



              type="range"



              min={0}



              max={100}



              step={1}



              value={plan.face_beauty?.smooth ?? 0}



              onChange={(e) => {



                const q: any = structuredClone(plan);



                q.face_beauty = { ...(q.face_beauty || {}), enabled: true, smooth: +e.target.value };



                ctx.set(q, { coalesce: "face_beauty" });



              }}



              style={{ width: "100%", accentColor: "#F472B6" }}



            />



          </div>







          <div className="field">



            <div style={{ display: "flex", justifyContent: "space-between" }}>



              <label>☀️ Sáng da (Nâng tông trong trẻo)</label>



              <b style={{ color: "#FBBF24" }}>{plan.face_beauty?.brighten ?? 0}%</b>



            </div>



            <input



              type="range"



              min={0}



              max={100}



              step={1}



              value={plan.face_beauty?.brighten ?? 0}



              onChange={(e) => {



                const q: any = structuredClone(plan);



                q.face_beauty = { ...(q.face_beauty || {}), enabled: true, brighten: +e.target.value };



                ctx.set(q, { coalesce: "face_beauty" });



              }}



              style={{ width: "100%", accentColor: "#FBBF24" }}



            />



          </div>







          <div className="field">



            <div style={{ display: "flex", justifyContent: "space-between" }}>



              <label>🍑 Hồng hào (Tông da tự nhiên)</label>



              <b style={{ color: (plan.face_beauty?.rosy ?? 0) > 0 ? "#FB923C" : (plan.face_beauty?.rosy ?? 0) < 0 ? "#38BDF8" : "#FFF" }}>



                {(plan.face_beauty?.rosy ?? 0) > 0 ? `+${plan.face_beauty?.rosy} (Hồng)` : (plan.face_beauty?.rosy ?? 0) < 0 ? `${plan.face_beauty?.rosy} (Trắng lạnh)` : "0 (Chuẩn)"}



              </b>



            </div>



            <input



              type="range"



              min={-50}



              max={50}



              step={2}



              value={plan.face_beauty?.rosy ?? 0}



              onChange={(e) => {



                const q: any = structuredClone(plan);



                q.face_beauty = { ...(q.face_beauty || {}), enabled: true, rosy: +e.target.value };



                ctx.set(q, { coalesce: "face_beauty" });



              }}



              style={{ width: "100%", accentColor: "#FB923C" }}



            />



          </div>







          <div className="field">



            <div style={{ display: "flex", justifyContent: "space-between" }}>



              <label>👁️ Giữ nét chi tiết (Mắt/môi/tóc)</label>



              <b style={{ color: "#22D3EE" }}>{plan.face_beauty?.clarity ?? 50}%</b>



            </div>



            <input



              type="range"



              min={0}



              max={100}



              step={2}



              value={plan.face_beauty?.clarity ?? 50}



              onChange={(e) => {



                const q: any = structuredClone(plan);



                q.face_beauty = { ...(q.face_beauty || {}), enabled: true, clarity: +e.target.value };



                ctx.set(q, { coalesce: "face_beauty" });



              }}



              style={{ width: "100%", accentColor: "#22D3EE" }}



            />



          </div>







          <button



            className="ghost sm full"



            style={{ marginTop: 12, color: "#EF4444", borderColor: "rgba(239, 68, 68, 0.4)" }}



            onClick={() => {



              const q: any = structuredClone(plan);



              q.face_beauty = { enabled: false, smooth: 0, brighten: 0, rosy: 0, clarity: 50 };



              ctx.set(q);



            }}



          >



            ↺ Tắt làm đẹp da (Trở về gốc)



          </button>



        </>



      )}







      {tab === "color" && (



        <>



          <div className="hint" style={{ marginBottom: 12 }}>Chỉnh sắc độ, độ tươi, độ sáng, tương phản & tone màu phim (LUT) cho toàn video.</div>







          <div className="field">



            <label>Tone màu phim (LUT)</label>



            <div style={{ marginBottom: 8 }}>



              <button



                className="go sm full"



                style={{



                  background: "linear-gradient(135deg, rgba(255, 196, 0, 0.25) 0%, rgba(255, 107, 0, 0.25) 100%)",



                  border: "1.5px solid #FFC400",



                  color: "#FFC400",



                  fontWeight: 800,



                  fontSize: 12.5,



                  padding: "7px 12px",



                  display: "flex",



                  alignItems: "center",



                  justifyContent: "center",



                  gap: 7,



                  boxShadow: "0 4px 14px rgba(255, 196, 0, 0.2)"



                }}



                onClick={() => addFxAtHead("face_zoom")}



                title="Phóng nhanh 1.5x vào thẳng mặt người nói tại đầu đọc"



              >



                🎯 + Thêm Zoom thẳng mặt (1.0s)



              </button>



            </div>



            <div className="chips2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>



              {Object.entries(cat?.luts || {}).map(([k, v]: any) => (



                <button



                  key={k}



                  className={plan.lut === k ? "on sm" : "ghost sm"}



                  style={{ fontWeight: plan.lut === k ? 800 : 500 }}



                  onClick={() => {



                    const q: any = structuredClone(plan);



                    q.lut = k;



                    ctx.set(q);



                  }}



                >



                  {v}



                </button>



              ))}



            </div>



          </div>







          <div className="field">



            <div style={{ display: "flex", justifyContent: "space-between" }}>



              <label>Sắc độ (Độ tươi màu)</label>



              <b style={{ color: "#00E5FF" }}>{plan.color_grade?.saturation ?? 100}%</b>



            </div>



            <input



              type="range"



              min={0}



              max={200}



              step={2}



              value={plan.color_grade?.saturation ?? 100}



              onChange={(e) => {



                const q: any = structuredClone(plan);



                q.color_grade = { ...(q.color_grade || {}), saturation: +e.target.value };



                ctx.set(q, { coalesce: "color_grade" });



              }}



              style={{ width: "100%", accentColor: "#00E5FF" }}



            />



            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#888" }}>



              <span>0% (Đen trắng)</span>



              <span>100% (Chuẩn)</span>



              <span>200% (Rực rỡ)</span>



            </div>



          </div>







          <div className="field">



            <div style={{ display: "flex", justifyContent: "space-between" }}>



              <label>Độ sáng</label>



              <b style={{ color: "#FFD400" }}>{plan.color_grade?.brightness ?? 100}%</b>



            </div>



            <input



              type="range"



              min={70}



              max={130}



              step={1}



              value={plan.color_grade?.brightness ?? 100}



              onChange={(e) => {



                const q: any = structuredClone(plan);



                q.color_grade = { ...(q.color_grade || {}), brightness: +e.target.value };



                ctx.set(q, { coalesce: "color_grade" });



              }}



              style={{ width: "100%", accentColor: "#FFD400" }}



            />



          </div>







          <div className="field">



            <div style={{ display: "flex", justifyContent: "space-between" }}>



              <label>Độ tương phản</label>



              <b style={{ color: "#3EE07F" }}>{plan.color_grade?.contrast ?? 100}%</b>



            </div>



            <input



              type="range"



              min={70}



              max={140}



              step={1}



              value={plan.color_grade?.contrast ?? 100}



              onChange={(e) => {



                const q: any = structuredClone(plan);



                q.color_grade = { ...(q.color_grade || {}), contrast: +e.target.value };



                ctx.set(q, { coalesce: "color_grade" });



              }}



              style={{ width: "100%", accentColor: "#3EE07F" }}



            />



          </div>







          <div className="field">



            <div style={{ display: "flex", justifyContent: "space-between" }}>



              <label>Nhiệt độ màu (Ấm/Lạnh)</label>



              <b style={{ color: (plan.color_grade?.warmth ?? 0) > 0 ? "#FFA726" : (plan.color_grade?.warmth ?? 0) < 0 ? "#29B6F6" : "#FFF" }}>



                {(plan.color_grade?.warmth ?? 0) > 0 ? `+${plan.color_grade?.warmth} (Ấm)` : (plan.color_grade?.warmth ?? 0) < 0 ? `${plan.color_grade?.warmth} (Lạnh)` : "0 (Chuẩn)"}



              </b>



            </div>



            <input



              type="range"



              min={-50}



              max={50}



              step={2}



              value={plan.color_grade?.warmth ?? 0}



              onChange={(e) => {



                const q: any = structuredClone(plan);



                q.color_grade = { ...(q.color_grade || {}), warmth: +e.target.value };



                ctx.set(q, { coalesce: "color_grade" });



              }}



              style={{ width: "100%", accentColor: "#FFA726" }}



            />



          </div>







          <button



            className="ghost sm full"



            style={{ marginTop: 12 }}



            onClick={() => {



              const q: any = structuredClone(plan);



              q.lut = "none";



              q.color_grade = { saturation: 100, brightness: 100, contrast: 100, warmth: 0 };



              ctx.set(q);



            }}



          >



            ↺ Đặt lại màu gốc



          </button>



        </>



      )}







      {tab === "effects" && (



        <>



          <div className="hint" style={{ marginBottom: 12 }}>



            Thêm các hiệu ứng chuyển động, zoom, lóe sáng hoặc rung máy trực tiếp lên video tại đầu đọc ({fmt(ctx.time)}).



          </div>







          <div className="field">



            <label>+ Thêm hiệu ứng tại đầu đọc</label>



            <div className="chips2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>



              {Object.entries(cat?.video_effects || {}).map(([k, v]: any) => (



                <button



                  key={k}



                  className="ghost sm"



                  style={{ textAlign: "left", fontSize: 11.5 }}



                  onClick={() => addFxAtHead(k)}



                >



                  ⚡ {v}



                </button>



              ))}



            </div>



          </div>







          <div className="field" style={{ marginTop: 14 }}>



            <label>Hiệu ứng đang có ({plan.video_effects?.length || 0})</label>



            {(!plan.video_effects || plan.video_effects.length === 0) ? (



              <div className="hint" style={{ fontStyle: "italic" }}>Chưa có hiệu ứng video nào. Bấm nút phía trên để thêm.</div>



            ) : (



              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 220, overflowY: "auto" }}>



                {plan.video_effects.map((fx: any) => {



                  const label = (cat?.video_effects as any)?.[fx.effect] || fx.effect;



                  return (



                    <div



                      key={fx.id}



                      style={{



                        display: "flex",



                        alignItems: "center",



                        justifyContent: "space-between",



                        padding: "6px 8px",



                        background: "#222",



                        borderRadius: 6,



                        border: "1px solid #333",



                        fontSize: 12



                      }}



                    >



                      <button



                        className="ghost sm"



                        style={{ border: 0, padding: 0, color: "#FFD400", fontWeight: 700, cursor: "pointer" }}



                        onClick={() => ctx.select({ kind: "video_effects", id: fx.id })}



                      >



                        ⚡ {label} ({fx.dur}s)



                      </button>



                      <div style={{ display: "flex", gap: 4 }}>



                        <button



                          className="ghost sm"



                          style={{ padding: "2px 6px", fontSize: 11 }}



                          onClick={() => ctx.select({ kind: "video_effects", id: fx.id })}



                        >



                          Sửa



                        </button>



                        <button



                          className="action-pill danger sm"



                          style={{ padding: "2px 6px", fontSize: 11 }}



                          onClick={() => {



                            const p: any = structuredClone(plan);



                            p.video_effects = p.video_effects.filter((x: any) => x.id !== fx.id);



                            ctx.set(p);



                          }}



                        >



                          🗑



                        </button>



                      </div>



                    </div>



                  );



                })}



              </div>



            )}



          </div>



        </>



      )}







      {tab === "frame" && (



        <>



          <div className="hint" style={{ marginBottom: 12 }}>



            Chỉnh căn giữa mặt và thu phóng (zoom) cho đoạn video đang phát ({ki + 1}/{keeps.length}).



          </div>







          <div className="field">



            <div className="row">



              <span>Ngang (X)</span>



              <input type="range" min={0} max={1} step={0.01} value={c.x} onChange={(e) => setFrame({ x: +e.target.value })} />



            </div>



            <div className="row">



              <span>Dọc (Y)</span>



              <input type="range" min={0} max={1} step={0.01} value={c.y} onChange={(e) => setFrame({ y: +e.target.value })} />



            </div>



            <div className="row">



              <span>Phóng to</span>



              <input type="range" min={1} max={2} step={0.01} value={c.zoom} onChange={(e) => setFrame({ zoom: +e.target.value })} />



            </div>



            <div className="row" style={{ marginTop: 8 }}>



              <button className="ghost sm" onClick={() => setFrame({}, true)}>Áp cho mọi đoạn</button>



              {man && (



                <button



                  className="ghost sm"



                  onClick={() => {



                    const p: any = structuredClone(plan);



                    p.framing.manual = p.framing.manual.filter((m: any) => !(m.s <= k.s + 1e-3 && m.e >= k.s));



                    ctx.set(p);



                  }}



                >



                  Bỏ chỉnh tay đoạn này



                </button>



              )}



            </div>



          </div>



        </>



      )}



    </div>



  );



};







/** Quản lý toàn bộ lớp ảnh & B-roll khi chọn { kind: "images" } mà chưa chọn ID cụ thể */



const ImageLayerInspector: React.FC<{ ctx: Ctx; aspect: string }> = ({ ctx }) => {



  const { plan } = ctx;



  const q = () => structuredClone(plan) as any;



  const imgs = plan.images || [];







  return (



    <div className="insp">



      <h3 style={{ display: "flex", alignItems: "center", gap: 6, color: "#34D399" }}>



        🖼️ Quản lý Lớp ảnh & B-roll



      </h3>



      <div className="hint" style={{ marginBottom: 12 }}>



        Tổng cộng <b>{imgs.length}</b> ảnh/clip chèn trong video. Bấm vào bất kỳ ảnh nào để chỉnh sửa vị trí, kích thước, hiệu ứng hoặc tách nền AI.



      </div>







      <div className="stats" style={{ marginBottom: 12 }}>



        <div><b>{imgs.filter((x: any) => !x.video).length}</b><span>Ảnh tĩnh</span></div>



        <div><b>{imgs.filter((x: any) => x.video).length}</b><span>Video B-roll</span></div>



        <div><b>{imgs.filter((x: any) => x.cutout_url || x.layout === "cutout_sticker").length}</b><span>Đã tách nền</span></div>



      </div>







      {/* Cấu hình chung cho lớp ảnh */}



      <div style={{ marginBottom: 14, padding: "10px 12px", background: "rgba(255,255,255,0.03)", borderRadius: 8, border: "1px solid rgba(255,255,255,0.08)" }}>



        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>



          <label className="tog" style={{ margin: 0, fontSize: 12, fontWeight: 700 }}>



            <input



              type="checkbox"



              checked={!!plan.label_illustration}



              onChange={(e) => {



                const p = q();



                p.label_illustration = e.target.checked;



                ctx.set(p);



              }}



            />



            Gắn nhãn “Ảnh minh họa” mặc định



          </label>



          {imgs.some((x: any) => x.layout === "pip_card" && !x.video) && (



            <button



              type="button"



              className="danger sm"



              style={{ fontSize: 11, padding: "3px 8px" }}



              onClick={() => {



                if (window.confirm("Bạn có chắc muốn xóa tất cả thẻ ảnh góc (pip_card) tự động thừa để làm sạch video?")) {



                  const p = q();



                  p.images = p.images.filter((x: any) => x.layout !== "pip_card" || x.video);



                  ctx.set(p);



                }



              }}



              title="Xóa tất cả các thẻ ảnh góc (pip_card) tự động chèn thừa trong video"



            >



              🗑️ Xóa sạch thẻ ảnh góc thừa ({imgs.filter((x: any) => x.layout === "pip_card" && !x.video).length})



            </button>



          )}



        </div>



      </div>







      {/* Danh sách các ảnh */}



      <h4 style={{ margin: "0 0 8px", fontSize: 12.5, textTransform: "uppercase", letterSpacing: "0.05em", color: "#FFC400" }}>



        Danh sách ảnh & video chèn ({imgs.length})



      </h4>



      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 380, overflowY: "auto", paddingRight: 4 }}>



        {imgs.length === 0 ? (



          <div style={{ fontSize: 12, color: "#888", textAlign: "center", padding: "20px 0" }}>



            Video chưa có ảnh minh họa nào. Hãy chọn ảnh từ tab <b>Ảnh</b> bên trái để chèn vào.



          </div>



        ) : (



          imgs.map((im: any) => {



            const fileName = im.file ? im.file.split(/[\/\\]/).pop() : (im.video ? "Video B-roll" : "Ảnh chèn");



            return (



              <div



                key={im.id}



                style={{



                  display: "flex",



                  alignItems: "center",



                  justifyContent: "space-between",



                  gap: 10,



                  padding: "8px 10px",



                  borderRadius: 8,



                  background: "rgba(255,255,255,0.04)",



                  border: "1px solid rgba(255,255,255,0.08)"



                }}



              >



                <div



                  style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: 1, cursor: "pointer" }}



                  onClick={() => {



                    ctx.seek(im.start);



                    ctx.select({ kind: "images", id: im.id });



                  }}



                >



                  {im.video ? (



                    <video src={im.url} style={{ width: 44, height: 32, objectFit: "cover", borderRadius: 4, background: "#000" }} muted />



                  ) : (



                    <img src={im.url || im.file} style={{ width: 44, height: 32, objectFit: "cover", borderRadius: 4, background: "#000" }} />



                  )}



                  <div style={{ minWidth: 0 }}>



                    <div style={{ fontSize: 12, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>



                      {fileName}



                    </div>



                    <div style={{ fontSize: 10.5, color: "#888", marginTop: 2 }}>



                      [{fmt(im.start)} - {fmt(im.end)}] · {im.layout === "broll_full" ? "B-roll toàn màn" : "Thẻ nổi"}



                    </div>



                  </div>



                </div>



                <div style={{ display: "flex", gap: 4, alignItems: "center" }}>



                  <button



                    type="button"



                    className="ghost sm"



                    style={{



                      fontSize: 10.5,



                      padding: "2px 6px",



                      color: computeZ(im, "image") >= 50 ? "#FFC400" : "#34D399",



                      borderColor: computeZ(im, "image") >= 50 ? "rgba(255,196,0,0.4)" : "rgba(52,211,153,0.4)",



                      background: computeZ(im, "image") >= 50 ? "rgba(255,196,0,0.12)" : "rgba(52,211,153,0.12)",



                      fontWeight: 700,



                      whiteSpace: "nowrap"



                    }}



                    onClick={(e) => {



                      e.stopPropagation();



                      const p = q();



                      const target = p.images.find((x: any) => x.id === im.id);



                      if (target) {



                        target.z_index = computeZ(target, "image") >= 50 ? 10 : 60;



                        ctx.set(p);



                      }



                    }}



                    title="Bấm để đổi lớp: Đè lên chữ hoặc Nằm dưới chữ"



                  >



                    {computeZ(im, "image") >= 50 ? "▲ Đè chữ" : "▼ Dưới chữ"}



                  </button>



                  <button



                    type="button"



                    className="ghost sm"



                    style={{ fontSize: 11, padding: "3px 8px" }}



                    onClick={() => {



                      ctx.seek(im.start);



                      ctx.select({ kind: "images", id: im.id });



                    }}



                  >



                    Sửa



                  </button>



                  <button



                    type="button"



                    className="danger sm"



                    style={{ fontSize: 11, padding: "3px 6px" }}



                    onClick={() => {



                      const p = q();



                      p.images = p.images.filter((x: any) => x.id !== im.id);



                      ctx.set(p);



                    }}



                  >



                    ✕



                  </button>



                </div>



              </div>



            );



          })



        )}



      </div>



    </div>



  );



};







export const Inspector: React.FC<{ ctx: Ctx; remove: () => void; aspect: string; isFaceColliding?: boolean }> = ({ ctx, remove, aspect, isFaceColliding }) => {



  const [cutting, setCutting] = useState(false);



  const [cuttingBehind, setCuttingBehind] = useState(false);



  const handleCutoutBehind = async (targetId: string) => {



    if (cuttingBehind) return;



    setCuttingBehind(true);



    try {



      const res: any = await api(`/api/projects/${ctx.pid}/emphasis/${targetId}/cutout`, { method: "POST", body: { start: item?.start, end: item?.end } });



      if (res?.cutout_url) {



        const nextPlan: any = structuredClone(plan);



        const target = nextPlan.emphasis_text?.find((x: any) => x.id === targetId);



        if (target) {



          target.cutout_url = res.cutout_url;



          ctx.set(nextPlan);



        }



      }



    } catch (e: any) {



      alert("Lỗi tách nền người nói: " + (e?.message || e));



    } finally {



      setCuttingBehind(false);



    }



  };



  const { plan, sel, catalog: cat } = ctx;



  const q = () => structuredClone(plan) as any;



  const item: any = !sel ? null : sel.kind === "hook" ? plan.hook : sel.kind === "subtitles" ? plan.subtitles : sel.kind === "music" ? plan.music



    : (plan as any)[sel.kind]?.find((x: any) => x.id === sel.id);







  const upd = (fields: any, coalesce?: string) => {



    const p = q();



    const it = sel!.kind === "hook" ? p.hook : sel!.kind === "subtitles" ? p.subtitles : sel!.kind === "music" ? p.music : p[sel!.kind].find((x: any) => x.id === sel!.id);



    Object.assign(it, fields);



    ctx.set(p, { lock: sel!.id || sel!.kind, coalesce: coalesce ? `${sel!.id}-${coalesce}` : undefined });



  };



  // Âm thanh là khối SFX riêng trên làn SFX: ở đây chỉ thêm / xem / xóa nhanh các khối gắn với phần tử này



  const sfxSel = (_v?: string | null) => {



    const linked = plan.sfx.filter((x: any) => x.from === item?.id);



    const at = item?.start ?? item?.at ?? 0;



    return (



      <div className="field"><label>Âm thanh (khối riêng ở làn SFX)</label>



        {linked.map((x: any) => (



          <div key={x.id} className="row">



            <button className="ghost sm" onClick={() => ctx.select({ kind: "sfx", id: x.id })}>♪ {(cat?.sfx_user || []).find((u: any) => u.code === x.code)?.name || x.code}</button>



            <button className="ghost sm" onClick={() => playPreview(`/assets/sfx/${x.code}/${cat.sfx?.[x.code]?.[0]}`)}>▶</button>



            <button className="ghost sm" onClick={() => { const p = q(); p.sfx = p.sfx.filter((y: any) => y.id !== x.id); ctx.set(p); }}>Bỏ</button>



          </div>))}



        <div className="row">



          <select value="" onChange={(e) => {



            if (!e.target.value) return;



            const p = q();



            p.sfx.push({ id: `sfx_${Math.random().toString(36).slice(2, 8)}`, at, code: e.target.value, variant: 0, vol: 0.6, locked: true, from: item?.id });



            ctx.set(p);



          }}>



            <option value="">＋ Thêm âm thanh tại phần tử này…</option>



            {Object.keys(cat?.sfx || {}).map((k) => <option key={k} value={k}>{(cat?.sfx_user || []).find((u: any) => u.code === k)?.name || k}</option>)}



          </select>



        </div>



      </div>



    );



  };



  const timing = (s: number, e: number) => {



    const m = mapSpan(ctx.keeps, s, e);



    return (



      <div className="field"><label>Thời gian (trên video đã cắt)</label>



        <div className="row">



          <input type="number" step={0.1} value={m ? +m[0].toFixed(2) : 0} onChange={(ev) => { const st = unmapT(ctx.keeps, +ev.target.value); upd({ start: st, end: Math.max(st + 0.2, st + (e - s)) }); }} />



          <span>→</span>



          <input type="number" step={0.1} value={m ? +m[1].toFixed(2) : 0} onChange={(ev) => upd({ end: Math.max(s + 0.2, unmapT(ctx.keeps, +ev.target.value)) })} />



        </div>



      </div>



    );



  };



  const lockRow = (it: any) => (



    <div className="row lockrow">



      <label className="tog"><input type="checkbox" checked={!!it.locked} onChange={(e) => upd({ locked: e.target.checked })} /> 🔒 Khóa (AI không sửa phần này)</label>



      {sel?.id && <button className="danger sm" onClick={remove}>Xóa</button>}



    </div>



  );







  const actionBar = (it: any) => (



    <div className="element-action-toolbar">



      <button



        className={`action-pill ${it.hidden ? "active" : ""}`}



        onClick={() => upd({ hidden: !it.hidden })}



        title={it.hidden ? "Hiện lại phần tử này trên video" : "Tạm ẩn phần tử này (không xuất hiện trên video)"}



      >



        {it.hidden ? "👁️ Hiện" : "👁️ Ẩn"}



      </button>



      <button



        className="action-pill reset"



        onClick={() => {



          const p = q();



          const target = sel!.kind === "hook" ? p.hook : p[sel!.kind]?.find((x: any) => x.id === sel!.id);



          if (target) {



            target.x = 0.5;



            target.y = sel!.kind === "hook" ? 0.16 : 0.34;



            if (sel!.kind === "images") target.w = 0.6;



            else target.size = 1;



            ctx.set(p, { lock: sel!.id });



          }



        }}



        title="Khôi phục vị trí và kích thước về thiết kế mặc định ban đầu"



      >



        ↺ Về thiết kế



      </button>



      {sel?.id && (



        <button className="action-pill danger" onClick={remove} title="Xóa phần tử này khỏi video">



          🗑 Xóa



        </button>



      )}



    </div>



  );







    if (sel?.kind === "video" || sel?.kind === "beauty" || sel?.kind === "color" || sel?.kind === "keep") {



    const initTab = (sel.kind as string) === "color" ? "color" : (sel.kind as string) === "video_effects" ? "effects" : "beauty";



    return <VideoInspector ctx={ctx} aspect={aspect} initialTab={initTab} isFaceColliding={isFaceColliding} />;



  }







  if (sel?.kind === "images" && !item) return <ImageLayerInspector ctx={ctx} aspect={aspect} />;



  if (!sel || !item) return <ProjectPanel ctx={ctx} aspect={aspect} />;







  if (sel.kind === "hook" || sel.kind === "emphasis_text") return (



    <div className="insp">



      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, paddingBottom: 8, borderBottom: "1px solid #333" }}>



        <button



          className="ghost sm"



          onClick={() => ctx.select(null)}



          style={{ fontSize: 12, padding: "4px 8px", color: "#FFC400", borderColor: "rgba(255,196,0,0.35)", fontWeight: 700 }}



          title="Quay lại danh sách tất cả các cảnh & phần tử trong video"



        >



          ← Danh sách phần tử ({plan.emphasis_text.length + (plan.hook ? 1 : 0) + plan.images.length})



        </button>



        <span style={{ fontSize: 11, color: "#888" }}>



          {fmt(item.start ?? 0)} – {fmt(item.end ?? 0)}



        </span>



      </div>







      <div className="field" style={{ marginBottom: 12 }}>



        <label style={{ fontSize: 11.5, color: "#93C5FD", fontWeight: 700 }}>🎯 Chọn phần tử muốn chỉnh sửa:</label>



        <select



          style={{ width: "100%", background: "#1C1C1C", color: "#FFF", border: "1px solid #444", borderRadius: 6, padding: "6px 8px", fontSize: 13, fontWeight: 700 }}



          value={`${sel.kind}:${sel.id}`}



          onChange={(e) => {



            const [kind, id] = e.target.value.split(":");



            const targetItem = kind === "hook" ? plan.hook : (plan as any)[kind]?.find((x: any) => x.id === id);



            if (targetItem) {



              ctx.select({ kind, id: kind === "hook" ? undefined : id });



              if (typeof targetItem.start === "number") {



                const m = mapSpan(ctx.keeps, targetItem.start, targetItem.end || targetItem.start + 1);



                if (m) ctx.seek(m[0]);



              }



            }



          }}



        >



          {plan.hook && <option value="hook:hook">🔤 [0:00] Hook mở đầu: {plan.hook.text?.slice(0, 30)}</option>}



          {plan.emphasis_text.map((it) => (



            <option key={it.id} value={`emphasis_text:${it.id}`}>



              {it.effect?.startsWith("scene_") ? "🎬 " : "🔤 "}



              [{fmt(it.start)}] {cat?.text_effects?.[it.effect]?.replace(/^Cảnh:\s*/, "") || it.effect} — {(it.text || "").replace(/[\r\n|]+/g, " ").slice(0, 30)}



            </option>



          ))}



          {plan.images.map((im) => (



            <option key={im.id} value={`images:${im.id}`}>



              🖼 [{fmt(im.start)}] Ảnh: {im.file || "Minh họa"}



            </option>



          ))}



        </select>



      </div>







      <h3>{sel.kind === "hook" ? "Hook (0–3 giây đầu)" : (item.effect?.startsWith("scene_") ? `Cảnh: ${cat?.text_effects?.[item.effect]?.replace(/^Cảnh:\s*/, "") || item.effect}` : "Chữ nhấn")}</h3>



      {isFaceColliding && (



        <div className="face-collision-banner">



          <span className="face-collision-icon">⚠️</span>



          <div className="face-collision-text">



            <b>Chữ chạm vùng mặt / cổ</b>



            <small>Dời chữ sang hai bên hoặc xuống dưới để tránh che mặt người nói</small>



          </div>



        </div>



      )}



      {actionBar(item)}



      {/* Cấu hình Thứ tự lớp (Đè lên / Nằm dưới) */}



      {(() => {



        const textKind = sel.kind === "hook" ? "hook" : (item.effect?.startsWith("scene_") ? "scene" : "text");



        const curZ = computeZ(item, textKind as any);



        const isTop = curZ >= 50;



        const isUnder = curZ < 25;



        return (



          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: "10px 12px", margin: "10px 0" }}>



            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>



              <label style={{ margin: 0, fontWeight: 800, color: "#FFC400", display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>



                🥞 Thứ tự lớp hiển thị (Z-Index)



              </label>



              <span style={{



                fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 4,



                background: isTop ? "rgba(255,196,0,0.2)" : isUnder ? "rgba(244,63,94,0.2)" : "rgba(167,139,250,0.2)",



                color: isTop ? "#FFC400" : isUnder ? "#FB7185" : "#A78BFA",



                border: `1px solid ${isTop ? "#FFC400" : isUnder ? "#FB7185" : "#A78BFA"}`



              }}>



                {isTop ? "▲ Đè lên trên tất cả" : isUnder ? "▼ Nằm dưới ảnh" : "⬆ Lớp chữ tiêu chuẩn"} (Lớp {curZ})



              </span>



            </div>







            <div className="chips2" style={{ marginBottom: 8, gridTemplateColumns: "repeat(2, 1fr)" }}>



              <button



                type="button"



                className={isTop ? "on" : ""}



                onClick={() => upd({ z_index: 60 })}



                title="Chữ đè lên trên tất cả ảnh, video và hoạt ảnh"



              >



                ▲ Đè lên tất cả ảnh & video



              </button>



              <button



                type="button"



                className={isUnder ? "on" : ""}



                onClick={() => upd({ z_index: 8 })}



                title="Chữ nằm dưới lớp ảnh và video"



              >



                ▼ Nằm dưới ảnh & video



              </button>



            </div>







            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 6, borderTop: "1px solid rgba(255,255,255,0.06)" }}>



              <span style={{ fontSize: 11.5, color: "var(--dm)" }}>Chỉnh chi tiết tầng:</span>



              <div style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>



                <button



                  type="button"



                  className="ghost sm"



                  style={{ padding: "3px 8px", fontSize: 11.5 }}



                  onClick={() => upd({ z_index: Math.max(1, curZ - 1) })}



                  title="Hạ chữ xuống 1 tầng"



                >



                  ▼ Lùi 1 lớp



                </button>



                <span style={{ fontSize: 11.5, fontWeight: 700, minWidth: 24, textAlign: "center", color: "#FFC400" }}>{curZ}</span>



                <button



                  type="button"



                  className="ghost sm"



                  style={{ padding: "3px 8px", fontSize: 11.5 }}



                  onClick={() => upd({ z_index: curZ + 1 })}



                  title="Nâng chữ lên 1 tầng"



                >



                  ▲ Tiến 1 lớp



                </button>



              </div>



            </div>



          </div>



        );



      })()}







      {item.effect?.startsWith("scene_") ? (



        (() => {



          const d = (item as any).data || dataOf(item) || {};



          const kind = item.effect.replace("scene_", "");



          const rawItems: string[] = Array.isArray(d.items) && d.items.length > 0



            ? d.items



            : (Array.isArray(d.lines) && d.lines.length > 0 ? d.lines : (item.text ? item.text.split("|").slice(1) : []));



          const titleVal = d.title !== undefined ? d.title : (item.text ? item.text.split("|")[0] : "");



          const gapVal = Math.round((item.gap ?? d.gap ?? 1) * 100);



          const titleGapVal = Math.round((item.title_gap ?? d.title_gap ?? 1) * 100);



          const currentAlign = item.align ?? d.align ?? (kind === "grid" ? "left" : "center");







          const updateSceneData = (partialData: any, newText?: string) => {



            const nextData = { ...d, ...partialData };



            const t = newText !== undefined ? newText : (



              nextData.title ? `${nextData.title}|${(nextData.items || []).join("|")}` : (nextData.items || []).join("|")



            );



            upd({ data: nextData, text: t }, "scene_content");



          };







          return (



            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 16, padding: 12, background: "rgba(255,255,255,0.03)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>



              {/* BỐ CỤC HIỂN THỊ CẢNH (SCENE LAYOUT) */}

              <div style={{ padding: "8px 10px", background: "rgba(0, 229, 255, 0.05)", borderRadius: 8, border: "1px solid rgba(0, 229, 255, 0.2)", marginBottom: 12 }}>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>

                  <span style={{ fontSize: 11.5, fontWeight: 800, color: "#38BDF8" }}>

                    📐 Bố cục hiển thị (Layout)

                  </span>

                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)" }}>

                    Đổi kiểu người nói & đồ họa

                  </span>

                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4 }}>

                  {[

                    { id: "fullscreen", label: "Toàn màn", icon: "🖥️", desc: "Đồ họa tràn toàn màn hình" },

                    { id: "split_half", label: "Nửa màn", icon: "🌗", desc: "Trên: Người nói · Dưới: Đồ họa (50/50)" },

                    { id: "split_side", label: "Trái/Phải", icon: "🌓", desc: "Trái: Người nói · Phải: Đồ họa" },

                    { id: "overlay", label: "Lớp phủ", icon: "🎴", desc: "Người nói to full · Đồ họa nổi" },

                    { id: "pip", label: "Góc nhỏ", icon: "📌", desc: "Thu nhỏ góc dưới (PiP)" },

                  ].map((lo) => {

                    const currentLo = (d as any).layout || getSceneLayout(item);

                    const isSelected = currentLo === lo.id;

                    return (

                      <button

                        key={lo.id}

                        type="button"

                        className="ghost sm"

                        style={{

                          padding: "6px 2px",

                          display: "flex",

                          flexDirection: "column",

                          alignItems: "center",

                          gap: 2,

                          background: isSelected ? "rgba(0, 229, 255, 0.25)" : "rgba(255, 255, 255, 0.05)",

                          border: `1.5px solid ${isSelected ? "#00E5FF" : "rgba(255, 255, 255, 0.12)"}`,

                          color: isSelected ? "#00E5FF" : "#E2E8F0",

                          borderRadius: 6,

                          fontWeight: isSelected ? 800 : 500,

                          fontSize: 10.5,

                          cursor: "pointer",

                        }}

                        title={lo.desc}

                        onClick={() => { upd({ layout: lo.id }); updateSceneData({ layout: lo.id, fullscreen: lo.id === "fullscreen" }); }}

                      >

                        <span style={{ fontSize: 14 }}>{lo.icon}</span>

                        <span>{lo.label}</span>

                      </button>

                    );

                  })}

                </div>

              </div>



              {/* 1. NỘI DUNG HOẠT ẢNH */}



              <div>



                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>



                  <span style={{ fontSize: 12, fontWeight: 800, color: "#93C5FD", display: "flex", alignItems: "center", gap: 6 }}>



                    📝 Chỉnh nội dung hoạt ảnh



                  </span>



                </div>







                {/* Tiêu đề cảnh */}



                <div className="field" style={{ margin: "0 0 10px 0" }}>



                  <label style={{ fontSize: 11.5, color: "#93C5FD", fontWeight: 700 }}>Tiêu đề hoạt ảnh</label>



                  <input



                    type="text"



                    placeholder="Ví dụ: NĂNG LỰC CỦA AI"



                    value={titleVal || ""}



                    onChange={(e) => {



                      updateSceneData({ title: e.target.value });



                    }}



                    style={{ width: "100%", background: "#18181b", color: "#fff", border: "1px solid #3b82f6", borderRadius: 6, padding: "7px 9px", fontSize: 13, fontWeight: 700 }}



                  />



                </div>







                {/* Chi tiết nội dung theo loại cảnh */}



                {kind === "compare" ? (



                  <>



                    <div className="field" style={{ margin: "0 0 8px 0" }}>



                      <label style={{ fontSize: 11.5, color: "#F87171", fontWeight: 700 }}>✕ Vấn đề cũ (Trước đây)</label>



                      <textarea



                        rows={2}



                        value={d.old || ""}



                        onChange={(e) => updateSceneData({ old: e.target.value }, `${titleVal}|${e.target.value}|${d.new || ""}`)}



                        style={{ width: "100%", background: "#18181b", color: "#fff", border: "1px solid #ef4444", borderRadius: 6, padding: "6px 8px", fontSize: 12.5 }}



                      />



                    </div>



                    <div className="field" style={{ margin: "0 0 8px 0" }}>



                      <label style={{ fontSize: 11.5, color: "#34D399", fontWeight: 700 }}>✓ Giải pháp mới (Hiện nay)</label>



                      <textarea



                        rows={2}



                        value={d.new || ""}



                        onChange={(e) => updateSceneData({ new: e.target.value }, `${titleVal}|${d.old || ""}|${e.target.value}`)}



                        style={{ width: "100%", background: "#18181b", color: "#fff", border: "1px solid #10b981", borderRadius: 6, padding: "6px 8px", fontSize: 12.5 }}



                      />



                    </div>



                  </>



                ) : kind === "cta" ? (



                  <>



                    <div className="field" style={{ margin: "0 0 8px 0" }}>



                      <label style={{ fontSize: 11.5, color: "#FBBF24", fontWeight: 700 }}>Câu kêu gọi hành động (CTA chính)</label>



                      <input



                        type="text"



                        value={d.caption || titleVal || ""}



                        placeholder="Ví dụ: FOLLOW ĐỂ CẬP NHẬT MỖI NGÀY"



                        onChange={(e) => updateSceneData({ caption: e.target.value, title: e.target.value }, `${e.target.value}|${d.sub || ""}`)}



                        style={{ width: "100%", background: "#18181b", color: "#FBBF24", border: "1px solid #f59e0b", borderRadius: 6, padding: "7px 9px", fontSize: 13, fontWeight: 800 }}



                      />



                    </div>



                    <div className="field" style={{ margin: "0 0 8px 0" }}>



                      <label style={{ fontSize: 11.5, color: "#E2E8F0", fontWeight: 700 }}>Dòng mô tả / Lời nhắn phụ</label>



                      <input



                        type="text"



                        value={d.sub || ""}



                        placeholder="Ví dụ: Chia sẻ bí quyết & công nghệ thực chiến"



                        onChange={(e) => updateSceneData({ sub: e.target.value }, `${d.caption || titleVal || ""}|${e.target.value}`)}



                        style={{ width: "100%", background: "#18181b", color: "#fff", border: "1px solid #475569", borderRadius: 6, padding: "7px 9px", fontSize: 12.5 }}



                      />



                    </div>



                  </>



                ) : (kind === "number" || kind === "ring") ? (



                  <>



                    <div className="field" style={{ margin: "0 0 8px 0" }}>



                      <label style={{ fontSize: 11.5, color: "#FBBF24", fontWeight: 700 }}>Con số / Tỷ lệ nổi bật</label>



                      <input



                        type="text"



                        value={d.number || ""}



                        placeholder="Ví dụ: 80%"



                        onChange={(e) => updateSceneData({ number: e.target.value }, `${titleVal}|${e.target.value}|${d.caption || ""}`)}



                        style={{ width: "100%", background: "#18181b", color: "#FBBF24", border: "1px solid #f59e0b", borderRadius: 6, padding: "6px 8px", fontSize: 14, fontWeight: 800 }}



                      />



                    </div>



                    <div className="field" style={{ margin: "0 0 8px 0" }}>



                      <label style={{ fontSize: 11.5, color: "#E2E8F0", fontWeight: 700 }}>Dòng chú thích / Câu phụ</label>



                      <input



                        type="text"



                        value={d.caption || ""}



                        onChange={(e) => updateSceneData({ caption: e.target.value }, `${titleVal}|${d.number || ""}|${e.target.value}`)}



                        style={{ width: "100%", background: "#18181b", color: "#fff", border: "1px solid #475569", borderRadius: 6, padding: "6px 8px", fontSize: 12.5 }}



                      />



                    </div>



                  </>



                ) : (



                  /* Grid, List, Check, Strike, Modules, Pipeline,... */



                  <div className="field" style={{ margin: "0 0 8px 0" }}>



                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>



                      <label style={{ fontSize: 11.5, color: "#38BDF8", fontWeight: 700, margin: 0 }}>



                        Các mục nội dung (mỗi dòng 1 mục / thẻ)



                      </label>



                      <span style={{ fontSize: 10.5, color: "var(--dm)" }}>{rawItems.length} mục</span>



                    </div>



                    <textarea



                      rows={Math.max(3, Math.min(8, rawItems.length + 1))}



                      value={rawItems.join("\n")}



                      placeholder={"MOTION\nHIỆU ỨNG\nCHÈN ẢNH"}



                      onChange={(e) => {



                        const newLines = e.target.value.split("\n");



                        updateSceneData({ items: newLines, lines: newLines }, `${titleVal}|${newLines.join("|")}`);



                      }}



                      style={{



                        width: "100%", background: "#18181b", color: "#fff",



                        border: "1px solid #0284c7", borderRadius: 6, padding: "8px 10px",



                        fontSize: 13, lineHeight: 1.45, fontFamily: "inherit"



                      }}



                    />



                    <small style={{ color: "var(--dm)", fontSize: 11, marginTop: 4, display: "block" }}>



                      💡 Xuống dòng (Enter) để thêm một mục mới vào hoạt ảnh



                    </small>



                  </div>



                )}



              </div>







              {/* 2. MÀU SẮC RIÊNG TỪNG THÀNH PHẦN HOẠT ẢNH */}



              <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>



                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>



                  <span style={{ fontSize: 12, fontWeight: 800, color: "#F472B6", display: "flex", alignItems: "center", gap: 6 }}>



                    🎨 Bảng màu riêng từng phần hoạt ảnh



                  </span>



                  {(d.title_color || d.sub_color || d.accent) && (



                    <button



                      type="button"



                      className="ghost sm"



                      onClick={() => {



                        updateSceneData({ title_color: undefined, sub_color: undefined, accent: undefined, card_bg: undefined });



                        upd({ color: undefined, accent: undefined });



                      }}



                      style={{ fontSize: 10, color: "#f472b6", padding: "1px 6px", border: "1px solid rgba(244,114,182,0.3)", borderRadius: 4, background: "rgba(244,114,182,0.1)", cursor: "pointer" }}



                    >



                      ↺ Về mặc định



                    </button>



                  )}



                </div>







                {/* 1. Màu Tiêu đề / Câu lớn */}



                <div className="field" style={{ margin: "0 0 9px 0" }}>



                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>



                    <label style={{ fontSize: 11, color: "#CBD5E1", margin: 0, fontWeight: 700 }}>



                      1. Màu Tiêu đề / Câu lớn



                    </label>



                    <span style={{ fontSize: 10.5, fontFamily: "monospace", color: d.title_color || (item.color && item.color !== "#1F3864" ? item.color : "#FFD400") }}>



                      {d.title_color || (item.color && item.color !== "#1F3864" ? item.color : "Mặc định")}



                    </span>



                  </div>



                  <div style={{ display: "flex", alignItems: "center", gap: 5 }}>



                    <div style={{ display: "flex", gap: 4, flex: 1 }}>



                      {[



                        { l: "Vàng", c: "#FFD400" },



                        { l: "Cyan", c: "#00E5FF" },



                        { l: "Trắng", c: "#FFFFFF" },



                        { l: "Đỏ", c: "#FF3344" },



                        { l: "Xanh lá", c: "#3EE07F" },



                        { l: "Cam", c: "#FF9500" }



                      ].map((p) => (



                        <button



                          key={p.c}



                          type="button"



                          title={p.l}



                          onClick={() => {



                            updateSceneData({ title_color: p.c });



                            upd({ color: p.c }, "color");



                          }}



                          style={{



                            flex: 1, height: 22, borderRadius: 4, background: p.c,



                            border: (d.title_color || item.color) === p.c ? "2px solid #fff" : "1px solid rgba(255,255,255,0.2)",



                            boxShadow: (d.title_color || item.color) === p.c ? "0 0 8px rgba(255,255,255,0.8)" : "none",



                            cursor: "pointer"



                          }}



                        />



                      ))}



                    </div>



                    <input



                      type="color"



                      value={d.title_color || (item.color && item.color.startsWith("#") ? item.color : "#FFD400")}



                      onChange={(e) => {



                        updateSceneData({ title_color: e.target.value });



                        upd({ color: e.target.value }, "color");



                      }}



                      style={{ width: 32, height: 22, padding: 0, border: "1px solid rgba(255,255,255,0.2)", borderRadius: 4, cursor: "pointer", background: "none" }}



                    />



                  </div>



                </div>







                {/* 2. Màu Dòng phụ / Mô tả / Các mục */}



                <div className="field" style={{ margin: "0 0 9px 0" }}>



                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>



                    <label style={{ fontSize: 11, color: "#CBD5E1", margin: 0, fontWeight: 700 }}>



                      2. Màu Dòng phụ / Nội dung chi tiết



                    </label>



                    <span style={{ fontSize: 10.5, fontFamily: "monospace", color: d.sub_color || "#FFFFFF" }}>



                      {d.sub_color || "Trắng (#FFF)"}



                    </span>



                  </div>



                  <div style={{ display: "flex", alignItems: "center", gap: 5 }}>



                    <div style={{ display: "flex", gap: 4, flex: 1 }}>



                      {[



                        { l: "Trắng", c: "#FFFFFF" },



                        { l: "Bạc", c: "#E2E8F0" },



                        { l: "Cyan nhạt", c: "#38BDF8" },



                        { l: "Vàng nhạt", c: "#FEF08A" },



                        { l: "Xám mờ", c: "#94A3B8" },



                        { l: "Hồng", c: "#FCA5A5" }



                      ].map((p) => (



                        <button



                          key={p.c}



                          type="button"



                          title={p.l}



                          onClick={() => updateSceneData({ sub_color: p.c })}



                          style={{



                            flex: 1, height: 22, borderRadius: 4, background: p.c,



                            border: d.sub_color === p.c ? "2px solid #fff" : "1px solid rgba(255,255,255,0.2)",



                            boxShadow: d.sub_color === p.c ? "0 0 8px rgba(255,255,255,0.8)" : "none",



                            cursor: "pointer"



                          }}



                        />



                      ))}



                    </div>



                    <input



                      type="color"



                      value={d.sub_color || "#FFFFFF"}



                      onChange={(e) => updateSceneData({ sub_color: e.target.value })}



                      style={{ width: 32, height: 22, padding: 0, border: "1px solid rgba(255,255,255,0.2)", borderRadius: 4, cursor: "pointer", background: "none" }}



                    />



                  </div>



                </div>







                {/* 3. Màu Điểm nhấn / Mũi tên / Icon / Glow */}



                <div className="field" style={{ margin: "0 0 9px 0" }}>



                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>



                    <label style={{ fontSize: 11, color: "#CBD5E1", margin: 0, fontWeight: 700 }}>



                      3. Điểm nhấn / Mũi tên / Phát quang (Accent)



                    </label>



                    <span style={{ fontSize: 10.5, fontFamily: "monospace", color: d.accent || item.accent || "#00E5FF" }}>



                      {d.accent || item.accent || "Cyan (#00E5FF)"}



                    </span>



                  </div>



                  <div style={{ display: "flex", alignItems: "center", gap: 5 }}>



                    <div style={{ display: "flex", gap: 4, flex: 1 }}>



                      {[



                        { l: "Cyan", c: "#00E5FF" },



                        { l: "Vàng kim", c: "#FFD400" },



                        { l: "Xanh lục", c: "#3EE07F" },



                        { l: "Đỏ neon", c: "#FF3344" },



                        { l: "Cam", c: "#FF7700" },



                        { l: "Tím", c: "#A855F7" }



                      ].map((p) => (



                        <button



                          key={p.c}



                          type="button"



                          title={p.l}



                          onClick={() => {



                            updateSceneData({ accent: p.c });



                            upd({ accent: p.c }, "accent");



                          }}



                          style={{



                            flex: 1, height: 22, borderRadius: 4, background: p.c,



                            border: (d.accent || item.accent) === p.c ? "2px solid #fff" : "1px solid rgba(255,255,255,0.2)",



                            boxShadow: (d.accent || item.accent) === p.c ? `0 0 8px ${p.c}` : "none",



                            cursor: "pointer"



                          }}



                        />



                      ))}



                    </div>



                    <input



                      type="color"



                      value={d.accent || item.accent || "#00E5FF"}



                      onChange={(e) => {



                        updateSceneData({ accent: e.target.value });



                        upd({ accent: e.target.value }, "accent");



                      }}



                      style={{ width: 32, height: 22, padding: 0, border: "1px solid rgba(255,255,255,0.2)", borderRadius: 4, cursor: "pointer", background: "none" }}



                    />



                  </div>



                </div>









              </div>







              {/* 4. Màu nền cảnh / Nền video */}
              <div className="field" style={{ margin: "0 0 12px 0", padding: "10px 12px", background: "rgba(255,255,255,0.03)", borderRadius: 8, border: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <label style={{ fontSize: 11, color: "#CBD5E1", margin: 0, fontWeight: 700 }}>
                    4. Màu nền cảnh (Background)
                  </label>
                  <span style={{ fontSize: 10.5, fontFamily: "monospace", color: d.card_bg || (ctx.plan as any).bg || "#071526" }}>
                    {d.card_bg ? "Tùy chỉnh riêng" : (ctx.plan as any).bg ? "Theo toàn video" : "Mặc định (Cyber Navy)"}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>
                  <div style={{ display: "flex", gap: 4, flex: 1, flexWrap: "wrap" }}>
                    {[
                      { l: "Cyber Navy", c: "linear-gradient(165deg, #071526 0%, #030813 100%)", icon: "🌌" },
                      { l: "OLED Đen", c: "#000000", icon: "🖤" },
                      { l: "Than chì", c: "linear-gradient(165deg, #11141A 0%, #060709 100%)", icon: "🌑" },
                      { l: "Tím sâu", c: "linear-gradient(165deg, #160D27 0%, #06020D 100%)", icon: "🔮" },
                      { l: "Ngọc bích", c: "linear-gradient(165deg, #0A2822 0%, #020A08 100%)", icon: "🌲" },
                      { l: "Khói xám", c: "linear-gradient(165deg, #182234 0%, #0A101D 100%)", icon: "🌫️" },
                    ].map((p) => {
                      const isCur = (d.card_bg || (ctx.plan as any).bg) === p.c;
                      return (
                        <button
                          key={p.l}
                          type="button"
                          title={p.l}
                          onClick={() => {
                            updateSceneData({ card_bg: p.c });
                            upd({ card_bg: p.c }, "card_bg");
                          }}
                          style={{
                            flex: "1 1 28%",
                            minWidth: 50,
                            height: 24,
                            borderRadius: 4,
                            background: p.c,
                            border: isCur ? "2px solid #00E5FF" : "1px solid rgba(255,255,255,0.2)",
                            boxShadow: isCur ? "0 0 8px #00E5FF88" : "none",
                            cursor: "pointer",
                            fontSize: 10,
                            color: "#fff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 2,
                          }}
                        >
                          <span>{p.icon}</span>
                          <span style={{ fontSize: 9.5 }}>{p.l}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input
                    type="color"
                    value={d.card_bg && d.card_bg.startsWith("#") ? d.card_bg : ((ctx.plan as any).bg && (ctx.plan as any).bg.startsWith("#") ? (ctx.plan as any).bg : "#071526")}
                    onChange={(e) => {
                      const hex = e.target.value;
                      const grad = `linear-gradient(165deg, ${hex} 0%, #020408 100%)`;
                      updateSceneData({ card_bg: grad });
                      upd({ card_bg: grad }, "card_bg");
                    }}
                    title="Chọn màu nền tùy chỉnh cho cảnh này"
                    style={{ width: 32, height: 22, padding: 0, border: "1px solid rgba(255,255,255,0.2)", borderRadius: 4, cursor: "pointer", background: "none" }}
                  />
                  <button
                    type="button"
                    className="ghost sm"
                    onClick={() => {
                      const cur = d.card_bg || "linear-gradient(165deg, #071526 0%, #030813 100%)";
                      ctx.set({ ...ctx.plan, bg: cur } as any);
                      alert("✓ Đã áp dụng màu nền này cho TOÀN BỘ video!");
                    }}
                    style={{ fontSize: 10, color: "#38BDF8", padding: "2px 8px", border: "1px solid rgba(56,189,248,0.3)", borderRadius: 4, background: "rgba(56,189,248,0.08)", cursor: "pointer" }}
                  >
                    🌐 Áp dụng cho TOÀN BỘ video
                  </button>
                  {d.card_bg && (
                    <button
                      type="button"
                      className="ghost sm"
                      onClick={() => {
                        updateSceneData({ card_bg: undefined });
                        upd({ card_bg: undefined }, "card_bg");
                      }}
                      style={{ fontSize: 10, color: "#888", padding: "2px 6px", border: "1px solid #333", borderRadius: 4, background: "none", cursor: "pointer" }}
                    >
                      ↺ Về mặc định
                    </button>
                  )}
                </div>
              </div>

              {/* 3. CHỈNH KHOẢNG CÁCH (SPACING / GAP) */}



              <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>



                <span style={{ fontSize: 12, fontWeight: 800, color: "#00E5FF", display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>



                  📏 Chỉnh khoảng cách trong hoạt ảnh



                </span>







                {/* Khoảng cách giữa các mục */}



                <div className="field" style={{ margin: "0 0 10px 0" }}>



                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>



                    <label style={{ fontSize: 11.5, color: "#CBD5E1", margin: 0 }}>Khoảng cách giữa các mục / dòng</label>



                    <span style={{ fontSize: 11.5, fontWeight: 700, color: "#00E5FF" }}>{gapVal}%</span>



                  </div>



                  <input



                    type="range"



                    min={0.4}



                    max={2.2}



                    step={0.05}



                    value={item.gap ?? d.gap ?? 1}



                    onChange={(e) => {



                      const v = +e.target.value;



                      upd({ gap: v, data: { ...d, gap: v } }, "gap");



                    }}



                    style={{ width: "100%", accentColor: "#00E5FF" }}



                  />



                  <div style={{ display: "flex", gap: 4, marginTop: 5 }}>



                    {[



                      { l: "Thu hẹp", v: 0.65 },



                      { l: "Chuẩn (100%)", v: 1.0 },



                      { l: "Giãn rộng", v: 1.4 },



                      { l: "Rộng thoáng", v: 1.8 }



                    ].map((p) => (



                      <button



                        key={p.v}



                        type="button"



                        className="ghost sm"



                        onClick={() => upd({ gap: p.v, data: { ...d, gap: p.v } }, "gap")}



                        style={{



                          flex: 1, padding: "2px 0", fontSize: 10.5,



                          background: Math.abs((item.gap ?? d.gap ?? 1) - p.v) < 0.08 ? "rgba(0, 229, 255, 0.2)" : "rgba(255,255,255,0.06)",



                          color: Math.abs((item.gap ?? d.gap ?? 1) - p.v) < 0.08 ? "#00E5FF" : "#aaa",



                          border: `1px solid ${Math.abs((item.gap ?? d.gap ?? 1) - p.v) < 0.08 ? "#00E5FF" : "rgba(255,255,255,0.1)"}`,



                          borderRadius: 4



                        }}



                      >



                        {p.l}



                      </button>



                    ))}



                  </div>



                </div>







                {/* Khoảng cách tiêu đề với nội dung */}



                <div className="field" style={{ margin: 0 }}>



                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>



                    <label style={{ fontSize: 11.5, color: "#CBD5E1", margin: 0 }}>Khoảng cách Tiêu đề với Nội dung</label>



                    <span style={{ fontSize: 11.5, fontWeight: 700, color: "#FBBF24" }}>{titleGapVal}%</span>



                  </div>



                  <input



                    type="range"



                    min={0.3}



                    max={2.5}



                    step={0.05}



                    value={item.title_gap ?? d.title_gap ?? 1}



                    onChange={(e) => {



                      const v = +e.target.value;



                      upd({ title_gap: v, data: { ...d, title_gap: v } }, "title_gap");



                    }}



                    style={{ width: "100%", accentColor: "#FBBF24" }}



                  />



                  <div style={{ display: "flex", gap: 4, marginTop: 5 }}>



                    {[



                      { l: "Sát tiêu đề", v: 0.5 },



                      { l: "Chuẩn (100%)", v: 1.0 },



                      { l: "Cách xa", v: 1.6 }



                    ].map((p) => (



                      <button



                        key={p.v}



                        type="button"



                        className="ghost sm"



                        onClick={() => upd({ title_gap: p.v, data: { ...d, title_gap: p.v } }, "title_gap")}



                        style={{



                          flex: 1, padding: "2px 0", fontSize: 10.5,



                          background: Math.abs((item.title_gap ?? d.title_gap ?? 1) - p.v) < 0.08 ? "rgba(251, 191, 36, 0.2)" : "rgba(255,255,255,0.06)",



                          color: Math.abs((item.title_gap ?? d.title_gap ?? 1) - p.v) < 0.08 ? "#FBBF24" : "#aaa",



                          border: `1px solid ${Math.abs((item.title_gap ?? d.title_gap ?? 1) - p.v) < 0.08 ? "#FBBF24" : "rgba(255,255,255,0.1)"}`,



                          borderRadius: 4



                        }}



                      >



                        {p.l}



                      </button>



                    ))}



                  </div>



                </div>



              </div>







              {/* 3. CHỈNH VỊ TRÍ & CĂN LỀ (POSITION & ALIGNMENT) */}



              <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>



                <span style={{ fontSize: 12, fontWeight: 800, color: "#34D399", display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>



                  📍 Vị trí & Căn lề hoạt ảnh



                </span>







                {/* Căn lề chữ */}



                <div className="field" style={{ margin: "0 0 10px 0" }}>



                  <label style={{ fontSize: 11.5, color: "#CBD5E1", marginBottom: 4 }}>Căn lề nội dung</label>



                  <div style={{ display: "flex", gap: 6 }}>



                    {[



                      { id: "left", label: "⫷ Căn trái" },



                      { id: "center", label: "⫸⫷ Căn giữa" },



                      { id: "right", label: "⫸ Căn phải" }



                    ].map((al) => (



                      <button



                        key={al.id}



                        type="button"



                        className="ghost sm"



                        onClick={() => upd({ align: al.id as any, data: { ...d, align: al.id } }, "align")}



                        style={{



                          flex: 1, padding: "4px 0", fontSize: 11, fontWeight: 700,



                          background: currentAlign === al.id ? "rgba(52, 211, 153, 0.2)" : "rgba(255,255,255,0.06)",



                          color: currentAlign === al.id ? "#34D399" : "#bbb",



                          border: `1px solid ${currentAlign === al.id ? "#34D399" : "rgba(255,255,255,0.12)"}`,



                          borderRadius: 4



                        }}



                      >



                        {al.label}



                      </button>



                    ))}



                  </div>



                </div>







                {/* Vị trí dọc (Y) */}



                <div className="field" style={{ margin: "0 0 8px 0" }}>



                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>



                    <label style={{ fontSize: 11.5, color: "#CBD5E1", margin: 0 }}>Vị trí dọc (Cao / Thấp)</label>



                    <span style={{ fontSize: 11.5, fontWeight: 700, color: "#34D399" }}>{Math.round((item.y ?? 0.45) * 100)}%</span>



                  </div>



                  <input



                    type="range"



                    min={0.1}



                    max={0.88}



                    step={0.01}



                    value={item.y ?? 0.45}



                    onChange={(e) => upd({ y: +e.target.value }, "y")}



                    style={{ width: "100%", accentColor: "#34D399" }}



                  />



                  <div style={{ display: "flex", gap: 4, marginTop: 4 }}>



                    {[



                      { l: "Lên cao (26%)", v: 0.26 },



                      { l: "Ở giữa (45%)", v: 0.45 },



                      { l: "Hạ thấp (68%)", v: 0.68 }



                    ].map((p) => (



                      <button



                        key={p.v}



                        type="button"



                        className="ghost sm"



                        onClick={() => upd({ y: p.v }, "y")}



                        style={{



                          flex: 1, padding: "2px 0", fontSize: 10.5,



                          background: Math.abs((item.y ?? 0.45) - p.v) < 0.05 ? "rgba(52, 211, 153, 0.2)" : "rgba(255,255,255,0.06)",



                          color: Math.abs((item.y ?? 0.45) - p.v) < 0.05 ? "#34D399" : "#aaa",



                          border: `1px solid ${Math.abs((item.y ?? 0.45) - p.v) < 0.05 ? "#34D399" : "rgba(255,255,255,0.1)"}`,



                          borderRadius: 4



                        }}



                      >



                        {p.l}



                      </button>



                    ))}



                  </div>



                </div>







                {/* Vị trí ngang (X) */}



                <div className="field" style={{ margin: "0 0 8px 0" }}>



                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>



                    <label style={{ fontSize: 11.5, color: "#CBD5E1", margin: 0 }}>Vị trí ngang (Trái / Phải)</label>



                    <span style={{ fontSize: 11.5, fontWeight: 700, color: "#34D399" }}>{Math.round((item.x ?? 0.5) * 100)}%</span>



                  </div>



                  <input



                    type="range"



                    min={0.15}



                    max={0.85}



                    step={0.01}



                    value={item.x ?? 0.5}



                    onChange={(e) => upd({ x: +e.target.value }, "x")}



                    style={{ width: "100%", accentColor: "#34D399" }}



                  />



                  <div style={{ display: "flex", gap: 4, marginTop: 4 }}>



                    {[



                      { l: "Lệch trái (38%)", v: 0.38 },



                      { l: "Chính giữa (50%)", v: 0.5 },



                      { l: "Lệch phải (62%)", v: 0.62 }



                    ].map((p) => (



                      <button



                        key={p.v}



                        type="button"



                        className="ghost sm"



                        onClick={() => upd({ x: p.v }, "x")}



                        style={{



                          flex: 1, padding: "2px 0", fontSize: 10.5,



                          background: Math.abs((item.x ?? 0.5) - p.v) < 0.04 ? "rgba(52, 211, 153, 0.2)" : "rgba(255,255,255,0.06)",



                          color: Math.abs((item.x ?? 0.5) - p.v) < 0.04 ? "#34D399" : "#aaa",



                          border: `1px solid ${Math.abs((item.x ?? 0.5) - p.v) < 0.04 ? "#34D399" : "rgba(255,255,255,0.1)"}`,



                          borderRadius: 4



                        }}



                      >



                        {p.l}



                      </button>



                    ))}



                  </div>



                </div>



              </div>



            </div>



          );



        })()



      ) : (



        <>



          <div className="field"><label>Nội dung</label>



            <textarea rows={2} value={item.text} onChange={(e) => upd({ text: e.target.value.toUpperCase() }, "text")} /></div>



          <div className="field">



            <label style={{ fontSize: 11.5, color: "#FFC400", fontWeight: 700, display: "flex", alignItems: "center", gap: 5 }}>



              ✨ Kiểu hiệu ứng



            </label>



            <select



              value={item.effect || "pop_big"}



              onChange={(e) => {



                const nextEff = e.target.value;



                const updates: any = { effect: nextEff };



                if (nextEff.startsWith("scene_") && !(item as any).data) {



                  updates.data = {



                    title: item.text || "TIÊU ĐỀ CẢNH",



                    old: "Vấn đề cũ trước đây",



                    new: "Giải pháp mới hiện nay",



                    number: "100%",



                    caption: "Chi tiết",



                    items: ["Mục 1", "Mục 2", "Mục 3"],



                    result: "Kết quả đạt được"



                  };



                }



                if (nextEff === "text_behind_head" && (item.y === undefined || item.y === 0.34)) {



                  updates.y = 0.23;



                }



                upd(updates);



                if (nextEff === "text_behind_head" && !item.cutout_url && sel?.kind === "emphasis_text" && sel.id) {



                  handleCutoutBehind(sel.id);



                }



              }}



              style={{ width: "100%", background: "#1c1c1f", color: "#fff", border: "1.5px solid #FFC400", borderRadius: 6, padding: "7px 8px", fontSize: 13, fontWeight: 700 }}



            >



              <optgroup label="🎬 Cảnh hoạt ảnh & Đồ họa AI toàn màn hình">



                {Object.entries(cat?.text_effects || {})



                  .filter(([k]) => k.startsWith("scene_"))



                  .map(([k, v]: any) => (



                    <option key={k} value={k}>{v}</option>



                  ))}



              </optgroup>



              <optgroup label="🔤 Hiệu ứng chữ cơ bản (Nảy to, Gõ phím, Trượt...)">



                {Object.entries(cat?.text_effects || {})



                  .filter(([k]) => !k.startsWith("scene_"))



                  .map(([k, v]: any) => (



                    <option key={k} value={k}>{v}</option>



                  ))}



              </optgroup>



            </select>



          </div>



        </>



      )}



      {item.effect === "text_behind_head" && (



        <div style={{ margin: "10px 0", padding: "10px 12px", background: "#1b2533", border: "1px solid #3b82f6", borderRadius: 8 }}>



          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>



            <span style={{ fontSize: 12, fontWeight: 700, color: "#60a5fa" }}>👤 Tách nền người nói (AI Cutout)</span>



            <span style={{ fontSize: 10.5, padding: "2px 6px", borderRadius: 4, background: item.cutout_url ? "#065f46" : "#78350f", color: "#fff", fontWeight: 700 }}>



              {item.cutout_url ? "✓ Đã tách nền" : "⚡ Chưa tách nền"}



            </span>



          </div>



          <p style={{ fontSize: 11, color: "#cbd5e1", margin: "0 0 8px 0", lineHeight: 1.4 }}>



            {item.cutout_url 



              ? "Người nói đã được tách nền bằng AI và xếp lớp ở phía trước chữ. Chữ nhấn sẽ nằm thật sự phía sau người nói."



              : "Bấm nút dưới để AI tự động tách nền người nói đoạn này (chỉ mất ~2s). Chữ sẽ tự động chìm ra sau người nói."}



          </p>



          <button



            type="button"



            className="ghost sm"



            disabled={cuttingBehind}



            onClick={() => handleCutoutBehind(item.id)}



            style={{ width: "100%", padding: "7px 10px", background: item.cutout_url ? "#1e293b" : "#2563eb", color: "#fff", fontWeight: 700, borderRadius: 6, border: "1px solid rgba(255,255,255,0.15)", cursor: cuttingBehind ? "wait" : "pointer" }}



          >



            {cuttingBehind ? "⏳ Đang tách nền người nói qua AI (~2s)..." : (item.cutout_url ? "🔄 Tách nền lại (cập nhật nếu đổi thời gian)" : "⚡ Bấm tách nền người nói ngay")}



          </button>



        </div>



      )}



      {(sel.kind === "emphasis_text" || sel.kind === "hook") && !item.effect?.startsWith("scene_") && <div className="field"><label>Màu chữ</label>



        <div className="sw">{SW.map((c) => <button key={c} style={{ background: c }} className={(item.color || (sel.kind === "hook" ? "#FFFFFF" : "")) === c ? "on" : ""} onClick={() => upd({ color: c })} />)}



          <input type="color" value={item.color || (sel.kind === "hook" ? "#FFFFFF" : "#C55A11")} onChange={(e) => upd({ color: e.target.value }, "color")} /></div></div>}



      <div className="field">



        <label>Phông chữ</label>



        <select value={item.font || plan.subtitles?.font || "Phudu"} onChange={(e) => upd({ font: e.target.value })}>



          {FONTS_LIST.map((f) => (



            <option key={f.id} value={f.id} style={{ fontFamily: f.id }}>



              {f.name}



            </option>



          ))}



        </select>



      </div>



      <div className="field">



        <label>Độ đậm & Kiểu</label>



        <div className="row">



          <select style={{ flex: 1 }} value={item.weight ?? 900} onChange={(e) => upd({ weight: +e.target.value })}>



            {FONT_WEIGHTS.map((w) => (



              <option key={w.v} value={w.v}>{w.l}</option>



            ))}



          </select>



          <label className="tog" style={{ margin: 0, whiteSpace: "nowrap" }}>



            <input type="checkbox" checked={!!item.italic} onChange={(e) => upd({ italic: e.target.checked })} /> In nghiêng



          </label>



        </div>



      </div>



      <div className="field">



        <label>Cỡ chữ · {Math.round((item.size || 1) * 100)}%</label>



        <input type="range" min={0.3} max={2.5} step={0.05} value={item.size || 1} onChange={(e) => upd({ size: +e.target.value }, "size")} />



        <div style={{ display: "flex", gap: 5, marginTop: 6 }}>



          {[0.75, 1, 1.25, 1.5, 1.8].map((s) => (



            <button



              key={s}



              type="button"



              className={`ghost sm ${Math.abs((item.size || 1) - s) < 0.05 ? "active" : ""}`}



              style={{



                flex: 1,



                padding: "3px 0",



                fontSize: 11,



                fontWeight: 700,



                background: Math.abs((item.size || 1) - s) < 0.05 ? "rgba(255, 196, 0, 0.2)" : "rgba(255, 255, 255, 0.06)",



                color: Math.abs((item.size || 1) - s) < 0.05 ? "#FFC400" : "#AAA",



                border: Math.abs((item.size || 1) - s) < 0.05 ? "1px solid #FFC400" : "1px solid rgba(255, 255, 255, 0.12)",



                borderRadius: 4,



                cursor: "pointer"



              }}



              onClick={() => upd({ size: s }, "size")}



            >



              {Math.round(s * 100)}%



            </button>



          ))}



        </div>



      </div>



      <div className="field"><label>Vị trí (hoặc kéo trực tiếp trên video)</label>



        <div className="row"><span>Ngang</span><input type="range" min={0.1} max={0.9} step={0.01} value={item.x ?? 0.5} onChange={(e) => upd({ x: +e.target.value }, "x")} /></div>



        <div className="row"><span>Dọc</span><input type="range" min={0.05} max={0.95} step={0.01} value={item.y ?? (sel.kind === "hook" ? 0.16 : 0.34)} onChange={(e) => upd({ y: +e.target.value }, "y")} /></div></div>



      {timing(item.start, item.end)}



      {sfxSel(item.sfx)}



      {lockRow(item)}



    </div>



  );







  if (sel.kind === "images") return (



    <div className="insp">



      <h3>{item.layout === "pointing_showcase" ? "Màn hình lớn tại điểm chỉ tay" : item.layout === "leader_card" ? "Thẻ chỉ dẫn chủ thể" : item.video ? "Video chèn" : "Ảnh chèn"}</h3>



      {isFaceColliding && (



        <div className="face-collision-banner">



          <span className="face-collision-icon">⚠️</span>



          <div className="face-collision-text">



            <b>Phần tử chạm vùng mặt / cổ</b>



            <small>Dời thẻ sang hai bên hoặc tránh vị trí đầu và cổ người nói</small>



          </div>



        </div>



      )}



      {actionBar(item)}



      {/* Cấu hình Thứ tự lớp (Đè lên / Nằm dưới) */}



      {(() => {



        const curZ = computeZ(item, "image");



        const isTop = curZ >= 50;



        const isMid = curZ > 15 && curZ < 50;



        const isBottom = curZ <= 15;



        return (



          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: "10px 12px", margin: "10px 0" }}>



            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>



              <label style={{ margin: 0, fontWeight: 800, color: "#34D399", display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>



                🥞 Thứ tự lớp hiển thị (Z-Index)



              </label>



              <span style={{



                fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 4,



                background: isTop ? "rgba(255,196,0,0.2)" : isMid ? "rgba(56,189,248,0.2)" : "rgba(52,211,153,0.2)",



                color: isTop ? "#FFC400" : isMid ? "#38BDF8" : "#34D399",



                border: `1px solid ${isTop ? "#FFC400" : isMid ? "#38BDF8" : "#34D399"}`



              }}>



                {isTop ? "▲ Đè lên trên chữ" : isMid ? "☰ Đè phụ đề" : "▼ Nằm dưới chữ"} (Lớp {curZ})



              </span>



            </div>







            <div className="chips2" style={{ marginBottom: 8, gridTemplateColumns: "repeat(3, 1fr)" }}>



              <button



                type="button"



                className={isBottom ? "on" : ""}



                onClick={() => upd({ z_index: 10 })}



                title="Ảnh nằm dưới chữ nhấn và dưới phụ đề (mặc định)"



              >



                ▼ Nằm dưới chữ



              </button>



              <button



                type="button"



                className={isMid ? "on" : ""}



                onClick={() => upd({ z_index: 25 })}



                title="Ảnh đè lên phụ đề nhưng vẫn nằm dưới chữ nhấn"



              >



                ☰ Đè phụ đề



              </button>



              <button



                type="button"



                className={isTop ? "on" : ""}



                onClick={() => upd({ z_index: 60 })}



                title="Ảnh đè lên trên tất cả chữ và cảnh đồ họa"



              >



                ▲ Đè lên chữ



              </button>



            </div>







            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 6, borderTop: "1px solid rgba(255,255,255,0.06)" }}>



              <span style={{ fontSize: 11.5, color: "var(--dm)" }}>Chỉnh chi tiết tầng:</span>



              <div style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>



                <button



                  type="button"



                  className="ghost sm"



                  style={{ padding: "3px 8px", fontSize: 11.5 }}



                  onClick={() => upd({ z_index: Math.max(1, curZ - 1) })}



                  title="Hạ ảnh xuống 1 tầng"



                >



                  ▼ Lùi 1 lớp



                </button>



                <span style={{ fontSize: 11.5, fontWeight: 700, minWidth: 24, textAlign: "center", color: "#FFC400" }}>{curZ}</span>



                <button



                  type="button"



                  className="ghost sm"



                  style={{ padding: "3px 8px", fontSize: 11.5 }}



                  onClick={() => upd({ z_index: curZ + 1 })}



                  title="Nâng ảnh lên 1 tầng"



                >



                  ▲ Tiến 1 lớp



                </button>



              </div>



            </div>



          </div>



        );



      })()}







      {/* CĂN CHỈNH ẢNH TRONG KHUNG (CROP / PAN / ZOOM) */}

      <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,196,0,0.3)", borderRadius: 10, padding: "10px 12px", margin: "10px 0" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>

          <span style={{ fontWeight: 800, fontSize: 13, color: "#FFC400", display: "flex", alignItems: "center", gap: 6 }}>

            🖼️ Căn chỉnh ảnh trong khung

          </span>

          <span style={{ fontSize: 11, color: "var(--dm)", background: "rgba(255,255,255,0.08)", padding: "2px 7px", borderRadius: 4 }}>

            {item.crop?.fit === "contain" ? "Vừa vặn (Không cắt)" : "Lấp đầy khung"}

          </span>

        </div>



        {/* Chế độ hiển thị: Cover vs Contain */}

        <div className="chips2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 10 }}>

          <button

            type="button"

            className={(!item.crop?.fit || item.crop.fit === "cover") ? "on" : ""}

            onClick={() => upd({ crop: { ...(item.crop || {}), fit: "cover" } }, "crop_fit")}

            title="Cắt ảnh để lấp đầy toàn bộ khung hình"

          >

            ✂️ Lấp đầy khung (Cover)

          </button>

          <button

            type="button"

            className={item.crop?.fit === "contain" ? "on" : ""}

            onClick={() => upd({ crop: { ...(item.crop || {}), fit: "contain" } }, "crop_fit")}

            title="Hiển thị trọn vẹn 100% hình ảnh không bị cắt"

          >

            🔍 Vừa vặn trọn ảnh (Contain)

          </button>

        </div>



        {/* Vị trí dọc (Lên / Xuống) */}

        <div className="field" style={{ marginBottom: 8 }}>

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>

            <label style={{ margin: 0 }}>Vị trí dọc (Lên / Xuống)</label>

            <b style={{ color: "#FFC400" }}>

              {item.crop?.y ?? 50}% {((item.crop?.y ?? 50) <= 25) ? "· Lấy mặt / đầu" : ((item.crop?.y ?? 50) >= 75) ? "· Đáy" : "· Giữa"}

            </b>

          </div>

          <input

            type="range"

            min={0}

            max={100}

            step={1}

            value={item.crop?.y ?? 50}

            onChange={(e) => upd({ crop: { ...(item.crop || {}), y: +e.target.value } }, "crop_y")}

          />

        </div>



        {/* Vị trí ngang (Trái / Phải) */}

        <div className="field" style={{ marginBottom: 8 }}>

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>

            <label style={{ margin: 0 }}>Vị trí ngang (Trái / Phải)</label>

            <b style={{ color: "#FFF" }}>{item.crop?.x ?? 50}%</b>

          </div>

          <input

            type="range"

            min={0}

            max={100}

            step={1}

            value={item.crop?.x ?? 50}

            onChange={(e) => upd({ crop: { ...(item.crop || {}), x: +e.target.value } }, "crop_x")}

          />

        </div>



        {/* Độ thu phóng trong khung (Zoom) */}

        <div className="field" style={{ marginBottom: 10 }}>

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>

            <label style={{ margin: 0 }}>Thu phóng trong khung (Zoom)</label>

            <b style={{ color: "#FFF" }}>{(item.crop?.zoom ?? 1).toFixed(2)}x</b>

          </div>

          <input

            type="range"

            min={1}

            max={3}

            step={0.05}

            value={item.crop?.zoom ?? 1}

            onChange={(e) => upd({ crop: { ...(item.crop || {}), zoom: +e.target.value } }, "crop_zoom")}

          />

        </div>



        {/* Các nút bấm nhanh */}

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>

          <button

            type="button"

            className="ghost sm"

            onClick={() => upd({ crop: { ...(item.crop || {}), y: 15, x: 50 } }, "crop_preset")}

            title="Kéo ảnh xuống để thấy trọn vẹn đầu & gương mặt"

          >

            ⬆ Lấy mặt / đầu

          </button>

          <button

            type="button"

            className="ghost sm"

            onClick={() => upd({ crop: { ...(item.crop || {}), y: 50, x: 50 } }, "crop_preset")}

            title="Đặt ảnh về chính giữa khung"

          >

            🎯 Căn giữa

          </button>

          <button

            type="button"

            className="ghost sm"

            onClick={() => upd({ crop: { ...(item.crop || {}), y: 85, x: 50 } }, "crop_preset")}

            title="Dời ảnh lên trên để lấy phần đáy"

          >

            ⬇ Lấy đáy

          </button>

          <button

            type="button"

            className="ghost sm"

            style={{ color: "#EF4444" }}

            onClick={() => upd({ crop: { x: 50, y: 50, zoom: 1, fit: "cover" } }, "crop_reset")}

            title="Khôi phục căn chỉnh mặc định"

          >

            ↺ Đặt lại

          </button>

        </div>

      </div>



      {item.video ? <video className="ithumb" src={item.url} muted loop autoPlay playsInline /> : <img className="ithumb" src={item.url || item.file} />}



      <div className="hint">{item.video ? "Đổi video: mở tab Video bên trái rồi bấm video mới để thay." : <>Đổi ảnh: mở tab <b>Ảnh</b> bên trái rồi bấm ảnh mới (ảnh đang chọn sẽ được thay).</>}</div>



      <div className="row" style={{ gap: 6, margin: "6px 0", flexWrap: "wrap" }}>



        {!item.video && (



          <>



            <button



              className="ghost sm"



              style={{



                background: (item.orig_url || item.url?.includes("_cutout") || item.layout === "cutout_sticker")



                  ? "rgba(43, 196, 107, 0.15)"



                  : "rgba(197, 90, 17, 0.15)",



                border: (item.orig_url || item.url?.includes("_cutout") || item.layout === "cutout_sticker")



                  ? "1px solid #2BC46B"



                  : "1px solid var(--orange, #c55a11)",



                color: (item.orig_url || item.url?.includes("_cutout") || item.layout === "cutout_sticker")



                  ? "#2BC46B"



                  : "var(--orange, #c55a11)",



                fontWeight: 700



              }}



              disabled={cutting}



              onClick={async () => {



                if (cutting) return;



                setCutting(true);



                try {



                  const res = await api<{ status: string; url: string; file: string; layout: string; orig_url?: string; orig_layout?: string }>(



                    `/api/projects/${ctx.pid}/images/${item.id}/cutout`,



                    { method: "POST" }



                  );



                  upd({



                    url: res.url,



                    file: res.file,



                    layout: "cutout_sticker",



                    card: undefined,



                    orig_url: res.orig_url || item.orig_url || item.url,



                    orig_layout: res.orig_layout || item.orig_layout || item.layout,



                    orig_file: item.file,



                    w: (item.w && item.w > 0.7) ? 0.55 : (item.w || 0.55),



                  });



                } catch (e: any) {



                  alert("Lỗi xóa nền: " + e.message);



                } finally {



                  setCutting(false);



                }



              }}



            >



              {cutting



                ? "⏳ Đang xóa nền AI..."



                : (item.orig_url || item.url?.includes("_cutout") || item.layout === "cutout_sticker")



                ? "✂️ Đã xóa nền (Bấm xóa lại)"



                : "✂️ Xóa nền ảnh (AI Offline)"}



            </button>



            {(item.orig_url || item.url?.includes("_cutout") || item.layout === "cutout_sticker") && (



              <button



                className="ghost sm"



                style={{ color: "#CBD5E1", fontSize: 12 }}



                disabled={cutting}



                onClick={async () => {



                  if (cutting) return;



                  setCutting(true);



                  try {



                    const res = await api<{ status: string; url: string; file: string; layout: string }>(



                      `/api/projects/${ctx.pid}/images/${item.id}/cutout?revert=true`,



                      { method: "POST" }



                    );



                    upd({



                      url: res.url,



                      file: res.file,



                      layout: res.layout || item.orig_layout || "pip_card",



                      orig_url: undefined,



                      orig_file: undefined,



                    });



                  } catch (e: any) {



                    alert("Lỗi khôi phục: " + e.message);



                  } finally {



                    setCutting(false);



                  }



                }}



              >



                ↺ Khôi phục ảnh gốc



              </button>



            )}



          </>



        )}



        {!item.video && (

          <>

            <button

              className="ghost sm"

              style={{ color: "#FFD400", borderColor: "#FFD400", fontWeight: 700 }}

              onClick={() => aiGenImage(ctx, item)}

              title="Antigravity tự tạo ảnh AI và đưa trực tiếp vào video"

            >

              ✨ Tự tạo ảnh AI (Đáp vào luôn)

            </button>

            <button className="ghost sm" onClick={() => flowPrompt(ctx.pid, item.id)}>🎨 Tạo ảnh Google Flow</button>

          </>

        )}



      </div>



      {(item.layout === "leader_card" || item.layout === "pointing_showcase") && (



        <div className="leader-card-box">



          <div className="leader-title">📌 Thiết lập Thẻ chỉ dẫn (Leader Line)</div>



          <div className="field">



            <label>Nội dung thẻ</label>



            <input



              type="text"



              className="inp"



              value={item.card?.text || ""}



              placeholder="Vd: OPENAI, ANTHROPIC..."



              onChange={(e) => upd({ card: { ...(item.card || {}), text: e.target.value.toUpperCase() } }, "card_text")}



            />



          </div>



          <div className="field">



            <label>Biểu tượng (Icon)</label>



            <div className="chips2">



              {["🌐", "⚡", "🤖", "📈", "💰", "⚠️", "🔥", "🎯", "💡", "🧠"].map((ic) => (



                <button



                  key={ic}



                  className={(item.card?.icon || "🌐") === ic ? "on" : ""}



                  onClick={() => upd({ card: { ...(item.card || {}), icon: ic } })}



                >



                  {ic}



                </button>



              ))}



            </div>



          </div>



          <div className="field">



            <label>Màu viền & đường chỉ</label>



            <div className="sw">



              {["#00E5FF", "#FFD400", "#FF4F9A", "#3EE07F", "#FF3B30", "#FFFFFF"].map((c) => (



                <button



                  key={c}



                  style={{ background: c }}



                  className={(item.leader_line?.color || item.card?.color) === c ? "on" : ""}



                  onClick={() => upd({



                    card: { ...(item.card || {}), color: c },



                    leader_line: { ...(item.leader_line || {}), color: c }



                  })}



                />



              ))}



            </div>



          </div>



          <div className="field">



            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>



              <label style={{ margin: 0 }}>Điểm neo chỉ vào chủ thể (Target X, Y)</label>



              <span style={{ fontSize: 11, color: "#FFD400", fontWeight: 700 }}>



                X: {Math.round((item.leader_line?.target_x ?? 0.45) * 100)}% · Y: {Math.round((item.leader_line?.target_y ?? 0.35) * 100)}%



              </span>



            </div>



            <div className="row">



              <span style={{ fontSize: 12 }}>Ngang</span>



              <input



                type="range"



                min={0.05}



                max={0.95}



                step={0.01}



                value={item.leader_line?.target_x ?? 0.45}



                onChange={(e) => upd({ leader_line: { ...(item.leader_line || {}), target_x: +e.target.value } }, "target_x")}



              />



            </div>



            <div className="row">



              <span style={{ fontSize: 12 }}>Dọc</span>



              <input



                type="range"



                min={0.05}



                max={0.95}



                step={0.01}



                value={item.leader_line?.target_y ?? 0.35}



                onChange={(e) => upd({ leader_line: { ...(item.leader_line || {}), target_y: +e.target.value } }, "target_y")}



              />



            </div>



            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4, marginTop: 6, marginBottom: 4 }}>



              <button



                type="button"



                className="ghost sm"



                style={{ fontSize: 10.5, padding: "3px 4px" }}



                onClick={() => upd({ leader_line: { ...(item.leader_line || {}), target_x: 0.5, target_y: 0.24 } })}



              >



                👤 Trán / Mặt



              </button>



              <button



                type="button"



                className="ghost sm"



                style={{ fontSize: 10.5, padding: "3px 4px" }}



                onClick={() => upd({ leader_line: { ...(item.leader_line || {}), target_x: 0.65, target_y: 0.42 } })}



              >



                👉 Tay chỉ



              </button>



              <button



                type="button"



                className="ghost sm"



                style={{ fontSize: 10.5, padding: "3px 4px" }}



                onClick={() => upd({ leader_line: { ...(item.leader_line || {}), target_x: 0.5, target_y: 0.50 } })}



              >



                👕 Thân / Ngực



              </button>



              <button



                type="button"



                className="ghost sm"



                style={{ fontSize: 10.5, padding: "3px 4px" }}



                onClick={() => upd({ leader_line: { ...(item.leader_line || {}), target_x: 0.25, target_y: 0.35 } })}



              >



                ⬅ Góc trái



              </button>



            </div>



            <div className="hint" style={{ fontSize: 11, color: "#FFD400", marginTop: 4 }}>



              💡 Mẹo: Bấm và kéo trực tiếp chấm tròn 🎯 trên video để định vị chính xác điểm chỉ!



            </div>



          </div>



          <label className="tog">



            <input



              type="checkbox"



              checked={item.leader_line?.enabled !== false}



              onChange={(e) => upd({ leader_line: { ...(item.leader_line || {}), enabled: e.target.checked } })}



            /> Hiện đường kẻ chỉ dẫn



          </label>



        </div>



      )}



      {item.video && (



        <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: "10px 12px", margin: "10px 0", display: "flex", flexDirection: "column", gap: 10 }}>



          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>



            <span style={{ fontWeight: 800, fontSize: 13, color: "#FFC400" }}>🎬 Chế độ hiển thị Video</span>



            <span style={{ fontSize: 11, color: "var(--dm)" }}>{item.layout === "broll_full" ? "Toàn màn hình (thay người nói)" : "Khung hình nổi"}</span>



          </div>



          <div className="chips2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>



            <button



              className={item.layout === "broll_full" ? "on" : ""}



              onClick={() => upd({ layout: "broll_full" })}



            >



              📺 Toàn màn hình (B-roll)



            </button>



            <button



              className={item.layout !== "broll_full" ? "on" : ""}



              onClick={() => upd({



                layout: item.layout === "broll_full" ? "video_overlay" : item.layout,



                w: item.w ?? 0.72,



                x: item.x ?? 0.5,



                y: item.y ?? 0.35,



                aspect: item.aspect || "16:9",



              })}



            >



              🖼️ Khung hình nổi (PiP)



            </button>



          </div>



          {item.layout !== "broll_full" && (



            <div className="field" style={{ margin: 0 }}>



              <label>Tỷ lệ khung hình video</label>



              <div className="chips2">



                {[



                  ["16:9", "16:9 Ngang"],



                  ["9:16", "9:16 Dọc"],



                  ["1:1", "1:1 Vuông"],



                  ["4:3", "4:3"],



                ].map(([k, label]) => (



                  <button



                    key={k}



                    className={(item.aspect || "16:9") === k ? "on" : ""}



                    onClick={() => upd({ aspect: k })}



                  >



                    {label}



                  </button>



                ))}



              </div>



            </div>



          )}



          <div style={{ fontSize: 11.5, color: "#94A3B8", lineHeight: 1.4 }}>



            💡 <i>{item.layout === "broll_full" ? "Video toàn màn hình thay thế hình ảnh người nói, giọng nói thuyết minh vẫn tiếp tục mượt mà." : "Bạn có thể kéo trực tiếp khung video trên màn hình xem trước để dời vị trí, hoặc kéo chấm vàng ở góc để phóng to/thu nhỏ."}</i>



          </div>



        </div>



      )}



      <div className="field"><label>Kiểu chèn</label>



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



      )}



      {(item.layout === "before_after" || item.layout === "stack_list") && <MultiPick pid={ctx.pid} item={item} upd={upd} />}



      <div className="field"><label>Hiệu ứng xuất hiện</label>



        <div className="chips2">{Object.entries(cat?.image_anims || {}).map(([k, v]: any) => <button key={k} className={item.anim === k ? "on" : ""} onClick={() => upd({ anim: k })}>{v}</button>)}</div></div>



      <div className="field"><label>Kích thước · {Math.round((item.w ?? (item.video ? 0.72 : 0.6)) * 100)}% chiều ngang</label>



        <input type="range" min={0.15} max={1} step={0.01} value={item.w ?? (item.video ? 0.72 : 0.6)} onChange={(e) => upd({



          w: +e.target.value,



          ...(item.video && item.layout === "broll_full" ? { layout: "video_overlay", x: item.x ?? 0.5, y: item.y ?? 0.35, aspect: item.aspect || "16:9" } : {})



        }, "w")} /></div>



      <div className="field"><label>Vị trí</label>



        <div className="row"><span>Ngang</span><input type="range" min={0} max={1} step={0.01} value={item.x ?? 0.5} onChange={(e) => upd({



          x: +e.target.value,



          ...(item.video && item.layout === "broll_full" ? { layout: "video_overlay", w: item.w ?? 0.72, y: item.y ?? 0.35, aspect: item.aspect || "16:9" } : {})



        }, "x")} /></div>



        <div className="row"><span>Dọc</span><input type="range" min={0} max={1} step={0.01} value={item.y ?? (item.video ? 0.35 : 0.3)} onChange={(e) => upd({



          y: +e.target.value,



          ...(item.video && item.layout === "broll_full" ? { layout: "video_overlay", w: item.w ?? 0.72, x: item.x ?? 0.5, aspect: item.aspect || "16:9" } : {})



        }, "y")} /></div></div>



      <label className="tog"><input type="checkbox" checked={item.label ?? (item.video ? false : !!plan.label_illustration)} onChange={(e) => upd({ label: e.target.checked })} /> {item.video ? "Gắn nhãn “Video minh họa”" : "Gắn nhãn “Ảnh minh họa”"}</label>



      {timing(item.start, item.end)}



      {sfxSel(item.sfx)}



      {lockRow(item)}



    </div>



  );







  if (sel.kind === "video_effects" || sel.kind === "transitions") {



    const isTrans = sel.kind === "transitions";



    const list = isTrans ? cat?.transitions : cat?.video_effects;



    const a = mapTNext(ctx.keeps, item.at) ?? 0;



    return (



      <div className="insp">



        <h3>{isTrans ? "Chuyển cảnh" : "Hiệu ứng hình"}</h3>



        <div style={{ margin: "10px 0 14px", display: "flex", flexDirection: "column", gap: 6 }}>



          <div style={{ fontSize: 11.5, color: "var(--dm)", display: "flex", justifyContent: "space-between" }}>



            <span>Bản xem trước chuyển động (GIF Loop):</span>



            <span style={{ color: "#FFC400", fontWeight: 700 }}>{list?.[item.effect] || item.effect}</span>



          </div>



          <EffectPreview effect={item.effect} isTransition={isTrans} size="hero" label={list?.[item.effect]} />



        </div>



        <div className="chips2">{Object.entries(list || {}).map(([k, v]: any) => (



          <button



            key={k}



            className={item.effect === k ? "on" : ""}



            onClick={() => upd({ effect: k })}



            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}



          >



            <span style={{ fontSize: 10 }}>{item.effect === k ? "▶" : "•"}</span>



            {v}



          </button>



        ))}</div>



        <div className="field"><label>Tại giây {fmt(a)}</label>



          <button className="ghost sm" onClick={() => upd({ at: ctx.srcTime })}>Dời tới đầu đọc</button></div>



        {sel.kind === "video_effects" && <div className="field"><label>Độ dài · {item.dur.toFixed(1)}s</label>



          <input type="range" min={0.1} max={5} step={0.1} value={item.dur} onChange={(e) => upd({ dur: +e.target.value }, "dur")} /></div>}



        {sfxSel(item.sfx)}



        {lockRow(item)}



      </div>



    );



  }







  if (sel.kind === "sfx") return (



    <div className="insp">



      <h3>Âm thanh (SFX)</h3>



      <div className="field"><label>Loại</label><select value={item.code} onChange={(e) => upd({ code: e.target.value })}>



        {Object.keys(cat?.sfx || {}).map((k) => <option key={k} value={k}>{(cat?.sfx_user || []).find((u: any) => u.code === k)?.name || k}</option>)}</select></div>



      <div className="field"><label>Biến thể</label><div className="chips2">{(cat?.sfx?.[item.code] || []).map((f: string, i: number) => (



        <button key={f} className={(item.variant ?? 0) % cat.sfx[item.code].length === i ? "on" : ""} onClick={() => { upd({ variant: i }); playPreview(`/assets/sfx/${item.code}/${f}`); }}>{i + 1}</button>))}</div></div>



      <div className="field"><label>Âm lượng · {Math.round((item.vol ?? 0.8) * 100)}%</label>



        <input type="range" min={0} max={1.5} step={0.05} value={item.vol ?? 0.8} onChange={(e) => upd({ vol: +e.target.value }, "vol")} /></div>



      {(() => {



        const nat = sfxNatural(cat?.sfx_dur, item.code, hashStr(item.id + (item.variant ?? "")));



        const off = item.off ?? 0, len = item.dur ?? Math.max(0.05, nat - off);



        return <>



          <div className="field"><label>Độ dài phát · {len.toFixed(2)}s {len > nat - off + 0.05 ? "(lặp lại)" : ""} · file gốc {nat.toFixed(2)}s</label>



            <input type="range" min={0.05} max={Math.max(nat * 3, 10)} step={0.05} value={len} onChange={(e) => upd({ dur: +e.target.value }, "dur")} /></div>



          <div className="field"><label>Cắt bỏ phần đầu · {off.toFixed(2)}s</label>



            <input type="range" min={0} max={Math.max(0.05, nat - 0.05)} step={0.05} value={off} onChange={(e) => upd({ off: +e.target.value }, "off")} /></div>



          <div className="row">



            <button className="ghost sm" onClick={() => upd({ dur: undefined, off: undefined })}>↺ Độ dài gốc</button>



            <button className="ghost sm" onClick={() => upd({ at: ctx.srcTime })}>Dời tới đầu đọc</button>



          </div>



          <div className="hint">Trên thanh thời gian: kéo mép trái = cắt đầu, kéo mép phải = ngắn lại / kéo dài (dài hơn file thì tự lặp).</div>



        </>;



      })()}



      {lockRow(item)}



    </div>



  );







  if (sel.kind === "subtitles") return (



    <div className="insp">



      <h3>Phụ đề</h3>



      <label className="tog"><input type="checkbox" checked={item.enabled} onChange={(e) => upd({ enabled: e.target.checked })} /> Hiện phụ đề</label>



      <div className="field">



        <label>Phông chữ (Xem trực tiếp trên bản nháp)</label>



        <select value={item.font || "Phudu"} onChange={(e) => upd({ font: e.target.value })}>



          {FONTS_LIST.map((f) => (



            <option key={f.id} value={f.id} style={{ fontFamily: f.id }}>



              {f.name}



            </option>



          ))}



        </select>



      </div>



      <div className="field">



        <label>Độ đậm & Kiểu</label>



        <div className="row">



          <select style={{ flex: 1 }} value={item.weight ?? 900} onChange={(e) => upd({ weight: +e.target.value })}>



            {FONT_WEIGHTS.map((w) => (



              <option key={w.v} value={w.v}>{w.l}</option>



            ))}



          </select>



          <label className="tog" style={{ margin: 0, whiteSpace: "nowrap" }}>



            <input type="checkbox" checked={!!item.italic} onChange={(e) => upd({ italic: e.target.checked })} /> In nghiêng



          </label>



        </div>



      </div>



      <div className="field"><label>Kiểu</label><div className="chips2">{Object.entries(cat?.subtitle_styles || {}).map(([k, v]: any) => <button key={k} className={item.style === k ? "on" : ""} onClick={() => upd({ style: k })}>{v}</button>)}</div></div>



      <div className="field"><label>Màu chữ</label><div className="sw">{SW.map((c) => <button key={c} style={{ background: c }} className={item.color === c ? "on" : ""} onClick={() => upd({ color: c })} />)}</div></div>



      <div className="field"><label>Màu chữ đang đọc</label><div className="sw">{SW.map((c) => <button key={c} style={{ background: c }} className={item.accent === c ? "on" : ""} onClick={() => upd({ accent: c })} />)}



        <input type="color" value={item.accent} onChange={(e) => upd({ accent: e.target.value }, "acc")} /></div></div>



      <div className="field">



        <label>Cỡ chữ phụ đề · {Math.round((item.size || 1) * 100)}%</label>



        <input type="range" min={0.5} max={2.2} step={0.05} value={item.size || 1} onChange={(e) => upd({ size: +e.target.value }, "size")} />



        <div style={{ display: "flex", gap: 5, marginTop: 6 }}>



          {[0.8, 1, 1.2, 1.4, 1.6].map((s) => (



            <button



              key={s}



              type="button"



              className={`ghost sm ${Math.abs((item.size || 1) - s) < 0.05 ? "active" : ""}`}



              style={{



                flex: 1,



                padding: "3px 0",



                fontSize: 11,



                fontWeight: 700,



                background: Math.abs((item.size || 1) - s) < 0.05 ? "rgba(255, 196, 0, 0.2)" : "rgba(255, 255, 255, 0.06)",



                color: Math.abs((item.size || 1) - s) < 0.05 ? "#FFC400" : "#AAA",



                border: Math.abs((item.size || 1) - s) < 0.05 ? "1px solid #FFC400" : "1px solid rgba(255, 255, 255, 0.12)",



                borderRadius: 4,



                cursor: "pointer"



              }}



              onClick={() => upd({ size: s }, "size")}



            >



              {Math.round(s * 100)}%



            </button>



          ))}



        </div>



      </div>



      <div className="field"><label>Vị trí dọc</label><input type="range" min={0.1} max={0.92} step={0.01} value={item.y} onChange={(e) => upd({ y: +e.target.value }, "y")} /></div>



      <div className="hint">Sửa chính tả phụ đề: tab Lời thoại → bấm đúp vào chữ.</div>



    </div>



  );







  if (sel.kind === "music") return (



    <div className="insp">



      <h3>Nhạc nền</h3>



      <label className="tog"><input type="checkbox" checked={item.enabled} onChange={(e) => upd({ enabled: e.target.checked })} /> Bật nhạc</label>



      <div className="field"><label>Bài</label><select value={item.track || ""} onChange={(e) => upd({ track: e.target.value })}>



        {(cat?.music || []).map((t: any) => <option key={t.track} value={t.track}>{t.mood} · {t.name}</option>)}</select>



        <button className="ghost sm" onClick={() => item.track && playPreview(`/assets/music/${item.track}`)}>▶ Nghe thử</button></div>



      <div className="field"><label>Âm lượng · {Math.round(item.volume * 100)}%</label><input type="range" min={0} max={1} step={0.01} value={item.volume} onChange={(e) => upd({ volume: +e.target.value }, "vol")} /></div>



      <label className="tog"><input type="checkbox" checked={item.ducking} onChange={(e) => upd({ ducking: e.target.checked })} /> Tự hạ nhạc khi có người nói (ducking)</label>



      <div className="field"><label>Nhạc chạy từ {(item.from ?? 0).toFixed(1)}s đến {(item.to ?? ctx.total).toFixed(1)}s</label>



        <div className="row">



          <button className="ghost sm" onClick={() => upd({ from: Math.round(ctx.time * 10) / 10 })}>Bắt đầu tại đầu đọc</button>



          <button className="ghost sm" onClick={() => upd({ to: Math.round(ctx.time * 10) / 10 })}>Kết thúc tại đầu đọc</button>



          <button className="ghost sm" onClick={() => upd({ from: undefined, to: undefined })}>↺ Cả video</button>



        </div>



        <div className="hint">Hoặc kéo 2 mép khối nhạc trên thanh thời gian.</div></div>



    </div>



  );







  if (sel.kind === "beauty") return (



    <div className="insp">



      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>



        <h3 style={{ color: "#F472B6" }}>✨ Chỉnh da mặt & Làm đẹp</h3>



        <button className="ghost sm" onClick={() => ctx.select(null)}>✕ Đóng</button>



      </div>



      <div className="hint" style={{ marginBottom: 12 }}>



        Làm mịn da, mờ khuyết điểm và nâng tông sáng hồng tự nhiên cho người nói.



      </div>







      <div className="field">



        <label>GỢI Ý PHONG CÁCH</label>



        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>



          <button



            className="ghost sm"



            style={{ fontSize: 11.5, padding: "5px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}



            onClick={() => {



              const q: any = structuredClone(plan);



              q.face_beauty = { enabled: true, smooth: 35, brighten: 15, rosy: 10, clarity: 70 };



              ctx.set(q);



            }}



          >



            🌸 Tự nhiên



          </button>



          <button



            className="ghost sm"



            style={{ fontSize: 11.5, padding: "5px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}



            onClick={() => {



              const q: any = structuredClone(plan);



              q.face_beauty = { enabled: true, smooth: 60, brighten: 25, rosy: 20, clarity: 80 };



              ctx.set(q);



            }}



          >



            💖 Trắng hồng



          </button>



          <button



            className="ghost sm"



            style={{ fontSize: 11.5, padding: "5px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}



            onClick={() => {



              const q: any = structuredClone(plan);



              q.face_beauty = { enabled: true, smooth: 25, brighten: 10, rosy: 5, clarity: 85 };



              ctx.set(q);



            }}



          >



            💼 Nam tính



          </button>



          <button



            className="ghost sm"



            style={{ fontSize: 11.5, padding: "5px 6px", textAlign: "left", borderRadius: 6, border: "1px solid rgba(244, 114, 182, 0.4)" }}



            onClick={() => {



              const q: any = structuredClone(plan);



              q.face_beauty = { enabled: true, smooth: 75, brighten: 35, rosy: 20, clarity: 75 };



              ctx.set(q);



            }}



          >



            🌟 Mịn sứ Glow



          </button>



        </div>



      </div>







      <div className="field">



        <div style={{ display: "flex", justifyContent: "space-between" }}>



          <label>🌸 Mịn da (Mờ lỗ chân lông/thâm)</label>



          <b style={{ color: "#F472B6" }}>{plan.face_beauty?.smooth ?? 0}%</b>



        </div>



        <input



          type="range"



          min={0}



          max={100}



          step={1}



          value={plan.face_beauty?.smooth ?? 0}



          onChange={(e) => {



            const q: any = structuredClone(plan);



            q.face_beauty = { ...(q.face_beauty || {}), enabled: true, smooth: +e.target.value };



            ctx.set(q, { coalesce: "face_beauty" });



          }}



          style={{ width: "100%", accentColor: "#F472B6" }}



        />



      </div>







      <div className="field">



        <div style={{ display: "flex", justifyContent: "space-between" }}>



          <label>☀️ Sáng da (Nâng tông trong trẻo)</label>



          <b style={{ color: "#FBBF24" }}>{plan.face_beauty?.brighten ?? 0}%</b>



        </div>



        <input



          type="range"



          min={0}



          max={100}



          step={1}



          value={plan.face_beauty?.brighten ?? 0}



          onChange={(e) => {



            const q: any = structuredClone(plan);



            q.face_beauty = { ...(q.face_beauty || {}), enabled: true, brighten: +e.target.value };



            ctx.set(q, { coalesce: "face_beauty" });



          }}



          style={{ width: "100%", accentColor: "#FBBF24" }}



        />



      </div>







      <div className="field">



        <div style={{ display: "flex", justifyContent: "space-between" }}>



          <label>🍑 Hồng hào (Tông da tự nhiên)</label>



          <b style={{ color: (plan.face_beauty?.rosy ?? 0) > 0 ? "#FB923C" : (plan.face_beauty?.rosy ?? 0) < 0 ? "#38BDF8" : "#FFF" }}>



            {(plan.face_beauty?.rosy ?? 0) > 0 ? `+${plan.face_beauty?.rosy} (Hồng)` : (plan.face_beauty?.rosy ?? 0) < 0 ? `${plan.face_beauty?.rosy} (Trắng lạnh)` : "0 (Chuẩn)"}



          </b>



        </div>



        <input



          type="range"



          min={-50}



          max={50}



          step={2}



          value={plan.face_beauty?.rosy ?? 0}



          onChange={(e) => {



            const q: any = structuredClone(plan);



            q.face_beauty = { ...(q.face_beauty || {}), enabled: true, rosy: +e.target.value };



            ctx.set(q, { coalesce: "face_beauty" });



          }}



          style={{ width: "100%", accentColor: "#FB923C" }}



        />



      </div>







      <div className="field">



        <div style={{ display: "flex", justifyContent: "space-between" }}>



          <label>👁️ Giữ nét chi tiết (Mắt/môi/tóc)</label>



          <b style={{ color: "#22D3EE" }}>{plan.face_beauty?.clarity ?? 50}%</b>



        </div>



        <input



          type="range"



          min={0}



          max={100}



          step={2}



          value={plan.face_beauty?.clarity ?? 50}



          onChange={(e) => {



            const q: any = structuredClone(plan);



            q.face_beauty = { ...(q.face_beauty || {}), enabled: true, clarity: +e.target.value };



            ctx.set(q, { coalesce: "face_beauty" });



          }}



          style={{ width: "100%", accentColor: "#22D3EE" }}



        />



      </div>







      <button



        className="ghost sm full"



        style={{ marginTop: 12, color: "#EF4444", borderColor: "rgba(239, 68, 68, 0.4)" }}



        onClick={() => {



          const q: any = structuredClone(plan);



          q.face_beauty = { enabled: false, smooth: 0, brighten: 0, rosy: 0, clarity: 50 };



          ctx.set(q);



        }}



      >



        ↺ Tắt làm đẹp da (Trở về gốc)



      </button>



    </div>



  );







  if (sel.kind === "color") return (



    <div className="insp">



      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>



        <h3>Sắc độ & Màu video</h3>



        <button className="ghost sm" onClick={() => ctx.select(null)}>✕ Đóng</button>



      </div>



      <div className="hint" style={{ marginBottom: 12 }}>Chỉnh sắc độ, độ tươi, độ sáng, tương phản & tone màu phim (LUT) cho toàn video.</div>







      <div className="field">



        <label>Tone màu phim (LUT)</label>



        <div className="chips2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>



          {Object.entries(cat?.luts || {}).map(([k, v]: any) => (



            <button



              key={k}



              className={plan.lut === k ? "on sm" : "ghost sm"}



              style={{ fontWeight: plan.lut === k ? 800 : 500 }}



              onClick={() => {



                const q: any = structuredClone(plan);



                q.lut = k;



                ctx.set(q);



              }}



            >



              {v}



            </button>



          ))}



        </div>



      </div>







      <div className="field">



        <div style={{ display: "flex", justifyContent: "space-between" }}>



          <label>Sắc độ (Độ tươi màu)</label>



          <b style={{ color: "#00E5FF" }}>{plan.color_grade?.saturation ?? 100}%</b>



        </div>



        <input



          type="range"



          min={0}



          max={200}



          step={2}



          value={plan.color_grade?.saturation ?? 100}



          onChange={(e) => {



            const q: any = structuredClone(plan);



            q.color_grade = { ...(q.color_grade || {}), saturation: +e.target.value };



            ctx.set(q, { coalesce: "color_grade" });



          }}



          style={{ width: "100%", accentColor: "#00E5FF" }}



        />



        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#888" }}>



          <span>0% (Đen trắng)</span>



          <span>100% (Chuẩn)</span>



          <span>200% (Rực rỡ)</span>



        </div>



      </div>







      <div className="field">



        <div style={{ display: "flex", justifyContent: "space-between" }}>



          <label>Độ sáng</label>



          <b style={{ color: "#FFD400" }}>{plan.color_grade?.brightness ?? 100}%</b>



        </div>



        <input



          type="range"



          min={70}



          max={130}



          step={1}



          value={plan.color_grade?.brightness ?? 100}



          onChange={(e) => {



            const q: any = structuredClone(plan);



            q.color_grade = { ...(q.color_grade || {}), brightness: +e.target.value };



            ctx.set(q, { coalesce: "color_grade" });



          }}



          style={{ width: "100%", accentColor: "#FFD400" }}



        />



      </div>







      <div className="field">



        <div style={{ display: "flex", justifyContent: "space-between" }}>



          <label>Độ tương phản</label>



          <b style={{ color: "#3EE07F" }}>{plan.color_grade?.contrast ?? 100}%</b>



        </div>



        <input



          type="range"



          min={70}



          max={140}



          step={1}



          value={plan.color_grade?.contrast ?? 100}



          onChange={(e) => {



            const q: any = structuredClone(plan);



            q.color_grade = { ...(q.color_grade || {}), contrast: +e.target.value };



            ctx.set(q, { coalesce: "color_grade" });



          }}



          style={{ width: "100%", accentColor: "#3EE07F" }}



        />



      </div>







      <div className="field">



        <div style={{ display: "flex", justifyContent: "space-between" }}>



          <label>Nhiệt độ màu (Ấm/Lạnh)</label>



          <b style={{ color: (plan.color_grade?.warmth ?? 0) > 0 ? "#FFA726" : (plan.color_grade?.warmth ?? 0) < 0 ? "#29B6F6" : "#FFF" }}>



            {(plan.color_grade?.warmth ?? 0) > 0 ? `+${plan.color_grade?.warmth} (Ấm)` : (plan.color_grade?.warmth ?? 0) < 0 ? `${plan.color_grade?.warmth} (Lạnh)` : "0 (Chuẩn)"}



          </b>



        </div>



        <input



          type="range"



          min={-50}



          max={50}



          step={2}



          value={plan.color_grade?.warmth ?? 0}



          onChange={(e) => {



            const q: any = structuredClone(plan);



            q.color_grade = { ...(q.color_grade || {}), warmth: +e.target.value };



            ctx.set(q, { coalesce: "color_grade" });



          }}



          style={{ width: "100%", accentColor: "#FFA726" }}



        />



        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#888" }}>



          <span>Lạnh (Xanh trong)</span>



          <span>Chuẩn</span>



          <span>Ấm (Cam vàng)</span>



        </div>



      </div>







      <button



        className="ghost sm full"



        style={{ marginTop: 12 }}



        onClick={() => {



          const q: any = structuredClone(plan);



          q.lut = "none";



          q.color_grade = { saturation: 100, brightness: 100, contrast: 100, warmth: 0 };



          ctx.set(q);



        }}



      >



        ↺ Đặt lại màu gốc



      </button>



    </div>



  );



  return null;



};







/** Không chọn gì: thông tin chung + chỉnh khung hình đoạn hiện tại (6.1b) */



const ProjectPanel: React.FC<{ ctx: Ctx; aspect: string }> = ({ ctx, aspect }) => {



  const { plan, keeps, time, catalog: cat } = ctx;



  const [captionLoading, setCaptionLoading] = useState(false);



  const [copiedPlatform, setCopiedPlatform] = useState<string>("");



  const [platformsData, setPlatformsData] = useState<Record<string, string> | null>(null);



  const [activePlatformTab, setActivePlatformTab] = useState<"tiktok" | "facebook" | "linkedin" | "x">("tiktok");







  const generateAiCaption = async () => {



    setCaptionLoading(true);



    try {



      const res = await api<{ ok: boolean; title: string; caption: string; hashtags: string[]; platforms: Record<string, string> }>(



        `/api/projects/${ctx.pid}/ai-caption`,



        { method: "POST" }



      );



      const p: any = structuredClone(plan);



      p.title = res.title;



      p.caption = res.caption;



      p.hashtags = res.hashtags;



      ctx.set(p);



      setPlatformsData(res.platforms);



    } catch (e: any) {



      alert("Lỗi viết caption: " + e.message);



    } finally {



      setCaptionLoading(false);



    }



  };







  const copyToClipboard = async (text: string, platformKey: string) => {



    try {



      await navigator.clipboard.writeText(text);



      setCopiedPlatform(platformKey);



      setTimeout(() => setCopiedPlatform(""), 2500);



    } catch {



      window.prompt("Sao chép nội dung này:", text);



    }



  };



  const ki = Math.max(0, keeps.findIndex((k) => time < k.off + (k.e - k.s)));



  const k = keeps[ki];



  const c = k ? centerFor(plan, k) : { x: 0.5, y: 0.42, zoom: 1 };



  const man = k && (plan.framing.manual || []).find((m) => m.s <= k.s + 1e-3 && m.e >= k.s);



  const setFrame = (f: Partial<{ x: number; y: number; zoom: number }>, all = false) => {



    const p: any = structuredClone(plan);



    p.framing.manual = (p.framing.manual || []).filter((m: any) => (all ? false : !(m.s <= k.s + 1e-3 && m.e >= k.s)));



    const v = { x: c.x, y: c.y, zoom: c.zoom, ...f };



    if (all) p.framing.manual = keeps.map((kk) => ({ s: kk.s, e: kk.e, ...v }));



    else p.framing.manual.push({ s: k.s, e: k.e, ...v });



    ctx.set(p, { coalesce: `frame-${k?.s}-${Object.keys(f)[0]}` });



  };



  return (



    <div className="insp">



      <h3>Bản nháp</h3>



      <div className="hint">Chọn một phần tử trên video hoặc thanh thời gian để sửa. Phần bạn sửa tay sẽ tự <b>khóa 🔒</b> để AI không ghi đè.</div>



      <div className="stats">



        <div><b>{plan.emphasis_text.length}</b><span>chữ nhấn</span></div>



        <div><b>{plan.images.length}</b><span>ảnh</span></div>



        <div><b>{plan.video_effects.length + plan.transitions.length}</b><span>hiệu ứng</span></div>



        <div><b>{keeps.length}</b><span>đoạn</span></div>



      </div>



      <button className="ghost sm full" onClick={() => ctx.select({ kind: "subtitles" })}>💬 Sửa phụ đề</button>



      <button className="ghost sm full" onClick={() => ctx.select({ kind: "images" })}>🖼️ Sửa lớp ảnh & B-roll ({plan.images.length})</button>



      <button className="ghost sm full" onClick={() => ctx.select({ kind: "music" })}>Sửa nhạc nền</button>



      <button className="ghost sm full" onClick={() => ctx.select({ kind: "color" })}>🎨 Sửa sắc độ & màu video</button>

      {/* Cài đặt màu nền video & cảnh hoạt ảnh */}
      <div style={{ marginTop: 14, marginBottom: 12, padding: "12px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: "#00E5FF", display: "flex", alignItems: "center", gap: 5 }}>
            🎨 Màu nền video & Cảnh hoạt ảnh
          </span>
          <span style={{ fontSize: 10.5, fontFamily: "monospace", color: (plan as any).bg ? "#38BDF8" : "#888" }}>
            {(plan as any).bg ? "Đã tùy chỉnh" : "Cyber Navy (Mặc định)"}
          </span>
        </div>
        <div style={{ fontSize: 11, color: "#94A3B8", marginBottom: 9, lineHeight: 1.4 }}>
          Chọn màu nền hiển thị phía sau người nói và các cảnh hoạt ảnh, so sánh, bảng biểu. Không bao giờ bị màu tối bẩn hay màu lạ.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginBottom: 8 }}>
          {[
            { l: "Cyber Navy", c: "linear-gradient(165deg, #071526 0%, #030813 100%)", icon: "🌌" },
            { l: "OLED Đen", c: "#000000", icon: "🖤" },
            { l: "Than chì", c: "linear-gradient(165deg, #11141A 0%, #060709 100%)", icon: "🌑" },
            { l: "Tím sâu", c: "linear-gradient(165deg, #160D27 0%, #06020D 100%)", icon: "🔮" },
            { l: "Ngọc bích", c: "linear-gradient(165deg, #0A2822 0%, #020A08 100%)", icon: "🌲" },
            { l: "Khói xám", c: "linear-gradient(165deg, #182234 0%, #0A101D 100%)", icon: "🌫️" },
          ].map((p) => {
            const isCur = ((plan as any).bg || "linear-gradient(165deg, #071526 0%, #030813 100%)") === p.c;
            return (
              <button
                key={p.l}
                type="button"
                onClick={() => {
                  ctx.set({ ...plan, bg: p.c } as any);
                }}
                style={{
                  height: 28,
                  borderRadius: 6,
                  background: p.c,
                  border: isCur ? "2px solid #00E5FF" : "1px solid rgba(255,255,255,0.18)",
                  boxShadow: isCur ? "0 0 10px #00E5FF88" : "none",
                  cursor: "pointer",
                  color: "#fff",
                  fontSize: 10.5,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 4,
                  padding: "0 4px"
                }}
              >
                <span>{p.icon}</span>
                <span style={{ fontWeight: isCur ? 700 : 500 }}>{p.l}</span>
              </button>
            );
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="color"
            value={(plan as any).bg && (plan as any).bg.startsWith("#") ? (plan as any).bg : "#071526"}
            onChange={(e) => {
              const hex = e.target.value;
              const grad = `linear-gradient(165deg, ${hex} 0%, #020408 100%)`;
              ctx.set({ ...plan, bg: grad } as any);
            }}
            title="Tự chọn màu nền theo ý thích"
            style={{ width: 34, height: 24, padding: 0, border: "1px solid rgba(255,255,255,0.25)", borderRadius: 4, cursor: "pointer", background: "none" }}
          />
          <span style={{ fontSize: 11, color: "#CBD5E1" }}>Màu tự chọn (Color Picker)</span>
          {(plan as any).bg && (
            <button
              type="button"
              className="ghost sm"
              onClick={() => ctx.set({ ...plan, bg: undefined } as any)}
              style={{ marginLeft: "auto", fontSize: 10, color: "#f472b6", padding: "1px 6px", border: "1px solid rgba(244,114,182,0.3)", borderRadius: 4, background: "none", cursor: "pointer" }}
            >
              ↺ Về mặc định
            </button>
          )}
        </div>
      </div>







      <div style={{ marginTop: 16, marginBottom: 8 }}>



        <h4 style={{ margin: "0 0 6px", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.05em", color: "#FFC400" }}>



          🎬 Phần tử & Cảnh trong video ({plan.emphasis_text.length + (plan.hook ? 1 : 0) + plan.images.length})



        </h4>



        <div className="hint" style={{ marginBottom: 10, fontSize: 12 }}>Bấm vào phần tử nào để chuyển ngay đến đoạn đó và chỉnh sửa:</div>



        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 340, overflowY: "auto", paddingRight: 4 }}>



          {plan.hook && (



            <div



              className="element-list-card"



              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#1C1C1C", border: "1px solid #333", borderRadius: 8, padding: "8px 10px", cursor: "pointer", transition: "all 0.15s" }}



              onClick={() => {



                ctx.select({ kind: "hook" });



                if (typeof plan.hook?.start === "number") {



                  const m = mapSpan(ctx.keeps, plan.hook.start, plan.hook.end || plan.hook.start + 1);



                  if (m) ctx.seek(m[0]);



                }



              }}



              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "#FFC400"; }}



              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "#333"; }}



            >



              <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>



                <span style={{ fontSize: 11, background: "rgba(255, 196, 0, 0.2)", color: "#FFC400", padding: "2px 6px", borderRadius: 4, marginRight: 6, fontWeight: 700 }}>🔤 Hook</span>



                <span style={{ fontWeight: 700, color: "#FFF", fontSize: 13 }}>{plan.hook.text}</span>



              </div>



              <span style={{ fontSize: 11, color: "#888", whiteSpace: "nowrap", marginLeft: 8 }}>{fmt(plan.hook.start || 0)}</span>



            </div>



          )}



          {plan.emphasis_text.map((it) => {



            const isScene = it.effect?.startsWith("scene_");



            const effectName = cat?.text_effects?.[it.effect] || it.effect;



            const previewText = (it.text || "").replace(/[\r\n|]+/g, " • ").slice(0, 35);



            return (



              <div



                key={it.id}



                className="element-list-card"



                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#1C1C1C", border: isScene ? "1px solid rgba(0, 229, 255, 0.35)" : "1px solid #333", borderRadius: 8, padding: "8px 10px", cursor: "pointer", transition: "all 0.15s" }}



                onClick={() => {



                  ctx.select({ kind: "emphasis_text", id: it.id });



                  if (typeof it.start === "number") {



                    const m = mapSpan(ctx.keeps, it.start, it.end || it.start + 1);



                    if (m) ctx.seek(m[0]);



                  }



                }}



                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = isScene ? "#00E5FF" : "#FFC400"; }}



                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = isScene ? "rgba(0, 229, 255, 0.35)" : "#333"; }}



              >



                <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>



                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>



                    <span style={{ fontSize: 10.5, background: isScene ? "rgba(0, 229, 255, 0.2)" : "rgba(255, 255, 255, 0.1)", color: isScene ? "#00E5FF" : "#DDD", padding: "1px 5px", borderRadius: 4, fontWeight: 700 }}>



                      {isScene ? "🎬 Cảnh" : "🔤 Chữ"}



                    </span>



                    <span style={{ fontSize: 12, fontWeight: 800, color: isScene ? "#93C5FD" : "#FFF" }}>



                      {effectName.replace(/^Cảnh:\s*/, "")}



                    </span>



                  </div>



                  <div style={{ fontSize: 11.5, color: "#AAA", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>



                    {previewText || "(Không có chữ)"}



                  </div>



                </div>



                <span style={{ fontSize: 11, color: "#888", whiteSpace: "nowrap", marginLeft: 8 }}>



                  {fmt(it.start || 0)}



                </span>



              </div>



            );



          })}



          {plan.images.map((im) => (



            <div



              key={im.id}



              className="element-list-card"



              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#1C1C1C", border: "1px solid #333", borderRadius: 8, padding: "8px 10px", cursor: "pointer", transition: "all 0.15s" }}



              onClick={() => {



                ctx.select({ kind: "images", id: im.id });



                if (typeof im.start === "number") {



                  const m = mapSpan(ctx.keeps, im.start, im.end || im.start + 1);



                  if (m) ctx.seek(m[0]);



                }



              }}



              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "#34D399"; }}



              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "#333"; }}



            >



              <div style={{ display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>



                <span style={{ fontSize: 10.5, background: "rgba(46, 158, 79, 0.2)", color: "#34D399", padding: "1px 5px", borderRadius: 4, fontWeight: 700 }}>



                  🖼 Ảnh



                </span>



                <span style={{ fontSize: 12, fontWeight: 700, color: "#FFF" }}>{im.file || "Hình minh họa"}</span>



              </div>



              <span style={{ fontSize: 11, color: "#888" }}>{fmt(im.start || 0)}</span>



            </div>



          ))}



        </div>



      </div>



      <div className="shot-notes-card" style={{ marginTop: 12 }}>



        <div className="shot-notes-header">



          <span className="shot-notes-title">📝 Ghi chú chung cho AI (toàn video)</span>



          {plan.ai_note?.trim() && <span className="shot-notes-indicator">Đã lưu</span>}



        </div>



        <textarea



          className="shot-notes-textarea ai-note-textarea"



          rows={2}



          placeholder="Ghi chú tổng thể cho AI — ví dụ: giữ đoạn mở đầu, nhấn mạnh 3 bước, chữ nhấn màu cam..."



          value={plan.ai_note || ""}



          onChange={(e) => ctx.set({ ...plan, ai_note: e.target.value }, { coalesce: "ai-note-global" })}



        />



        {plan.ai_note?.trim() && (



          <div className="shot-notes-footer">



            <button



              className="apply-all-notes-btn"



              onClick={() => window.dispatchEvent(new CustomEvent("hinton-apply-notes", { detail: plan.ai_note!.trim() }))}



              title="Gửi ghi chú chung này sang trợ lý AI để chỉnh sửa ngay trên bản nháp"



            >



              ⚡ Áp dụng ghi chú này với AI



            </button>



          </div>



        )}



      </div>



      {aspect !== "goc" && k && <>



        {k && (



        <div className="shot-notes-card">



          <div className="shot-notes-header">



            <span className="shot-notes-title">



              📝 Ghi chú cho AI · Đoạn {ki + 1}/{keeps.length} ({fmt(k.off)} – {fmt(k.off + (k.e - k.s))})



            </span>



            {plan.shot_notes?.[`${ki}`] && <span className="shot-notes-indicator">Đã ghi chú</span>}



          </div>



          <textarea



            className="shot-notes-textarea"



            rows={2}



            placeholder="Ví dụ: đổi cảnh này sang footage robot, chữ to hơn, thêm tiếng chuông ding..."



            value={plan.shot_notes?.[`${ki}`] || ""}



            onChange={(e) => {



              const p: any = structuredClone(plan);



              p.shot_notes = { ...(p.shot_notes || {}), [`${ki}`]: e.target.value };



              ctx.set(p, { coalesce: `shot-note-${ki}` });



            }}



          />



          <div className="shot-notes-footer">



            <button



              className="apply-all-notes-btn"



              disabled={!Object.values(plan.shot_notes || {}).some((v) => v && v.trim())}



              onClick={() => {



                const notesList = keeps



                  .map((kk, idx) => {



                    const txt = (plan.shot_notes?.[`${idx}`] || "").trim();



                    if (!txt) return null;



                    return `• Đoạn ${idx + 1} (${fmt(kk.off)} - ${fmt(kk.off + (kk.e - kk.s))}): ${txt}`;



                  })



                  .filter(Boolean);



                if (!notesList.length) return;



                const prompt = `Hãy thực hiện các yêu cầu chỉnh sửa video sau theo từng phân cảnh:\n${notesList.join("\n")}`;



                window.dispatchEvent(new CustomEvent("hinton-apply-notes", { detail: prompt }));



              }}



              title="Gửi toàn bộ ghi chú của các cảnh sang trợ lý AI để chỉnh sửa tự động"



            >



              ⚡ Gửi AI sửa theo ghi chú ({Object.values(plan.shot_notes || {}).filter((v) => v && v.trim()).length} cảnh)



            </button>



          </div>



        </div>



      )}



      <h3 style={{ marginTop: 16 }}>Khung hình · đoạn {ki + 1}/{keeps.length}</h3>



        <div className="hint">{man ? "Đang chỉnh tay." : "Đang tự bám mặt."} Kéo để đặt mặt vào giữa khung.</div>



        <div className="row"><span>Ngang</span><input type="range" min={0} max={1} step={0.01} value={c.x} onChange={(e) => setFrame({ x: +e.target.value })} /></div>



        <div className="row"><span>Dọc</span><input type="range" min={0} max={1} step={0.01} value={c.y} onChange={(e) => setFrame({ y: +e.target.value })} /></div>



        <div className="row"><span>Phóng</span><input type="range" min={1} max={2} step={0.01} value={c.zoom} onChange={(e) => setFrame({ zoom: +e.target.value })} /></div>



        <div className="row">



          <button className="ghost sm" onClick={() => setFrame({}, true)}>Áp cho mọi đoạn</button>



          {man && <button className="ghost sm" onClick={() => { const p: any = structuredClone(plan); p.framing.manual = p.framing.manual.filter((m: any) => !(m.s <= k.s + 1e-3 && m.e >= k.s)); ctx.set(p); }}>Về tự bám mặt</button>}



        </div>



      </>}



      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, marginBottom: 8 }}>



        <h3 style={{ margin: 0 }}>Đăng bài</h3>



        <button



          className="ai-gen-caption-btn"



          disabled={captionLoading}



          onClick={generateAiCaption}



          title="Tự động đọc transcript video để viết Caption, Tiêu đề giật tít và Hashtags chuẩn SEO"



        >



          {captionLoading ? "⏳ AI đang viết..." : "🪄 AI viết Caption & Tags"}



        </button>



      </div>



      <div className="field"><label>Tiêu đề</label><input className="inp" value={plan.title || ""} onChange={(e) => ctx.set({ ...plan, title: e.target.value }, { coalesce: "title" })} /></div>



      <div className="field"><label>Caption</label><textarea rows={3} value={plan.caption || ""} onChange={(e) => ctx.set({ ...plan, caption: e.target.value }, { coalesce: "cap" })} /></div>



      <div className="field"><label>Hashtag</label><input className="inp" value={(plan.hashtags || []).join(" ")} onChange={(e) => ctx.set({ ...plan, hashtags: e.target.value.split(/\s+/).filter(Boolean) }, { coalesce: "tag" })} /></div>







      {platformsData && (



        <div className="platform-copy-box">



          <div className="platform-copy-title">🚀 Bản đăng sẵn sàng sao chép đa kênh:</div>



          <div className="platform-tabs">



            {(["tiktok", "facebook", "linkedin", "x"] as const).map((pk) => (



              <button



                key={pk}



                className={`ptab ${activePlatformTab === pk ? "on" : ""}`}



                onClick={() => setActivePlatformTab(pk)}



              >



                {pk === "tiktok" ? "🎵 TikTok" : pk === "facebook" ? "📘 FB Reels" : pk === "linkedin" ? "💼 LinkedIn" : "🐦 X (Twitter)"}



              </button>



            ))}



          </div>



          <div className="platform-text-preview">



            <textarea



              rows={4}



              readOnly



              value={platformsData[activePlatformTab] || plan.caption || ""}



              className="platform-textarea"



            />



            <button



              className="copy-platform-btn"



              onClick={() => copyToClipboard(platformsData[activePlatformTab] || plan.caption || "", activePlatformTab)}



            >



              {copiedPlatform === activePlatformTab ? "✓ Đã sao chép!" : "📋 Sao chép nội dung"}



            </button>



          </div>



        </div>



      )}



    </div>



  );



};







/** Chọn thêm ảnh cho kiểu Trước/Sau (ảnh thứ 2) hoặc Xếp chồng 1-2-3 (nhiều ảnh) */



const MultiPick: React.FC<{ pid: string; item: any; upd: (f: any) => void }> = ({ pid, item, upd }) => {



  const [imgs, setImgs] = useState<{ url: string }[]>([]);



  useEffect(() => { api(`/api/projects/${pid}/images`).then(setImgs).catch(() => {}); }, [pid]);



  const files: string[] = item.files?.length ? item.files : [item.url];



  const ba = item.layout === "before_after";



  const toggle = (u: string) => {



    if (ba) upd({ files: [files[0], u] });



    else upd({ files: files.includes(u) ? files.filter((x) => x !== u) : [...files, u] });



  };



  return (



    <div className="field"><label>{ba ? "Bấm chọn ảnh “SAU”" : "Bấm chọn các ảnh xếp chồng (theo thứ tự)"}</label>



      <div className="imgs sm">{imgs.filter((im) => !/\.(mp4|webm|mov|mkv|avi|m4v|view\.jpg)$/i.test(im.url)).map((im) => {



        const i = files.indexOf(im.url);



        return <div key={im.url} className={`pick ${i >= 0 ? "on" : ""}`} onClick={() => toggle(im.url)}>



          <img src={im.url} />{i >= 0 && <b>{ba ? (i === 0 ? "TRƯỚC" : "SAU") : i + 1}</b>}</div>;



      })}</div>



    </div>



  );



};



