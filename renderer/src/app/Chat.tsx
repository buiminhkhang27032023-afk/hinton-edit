import React, { useEffect, useRef, useState } from "react";
import type { Ctx } from "./Editor";
import { api } from "./api";
import type { Op } from "./patch";

export type AiChange = { label: string; ops: Op[]; ids: string[] };
type Msg = { who: "me" | "ai"; text: string; brain?: string };

function formatBrain(b?: string): string {
  if (!b) return "";
  let s = b.trim();
  while (s.startsWith("ollama:cloud:")) s = s.slice("ollama:cloud:".length);
  while (s.startsWith("cloud:")) s = s.slice("cloud:".length);
  while (s.startsWith("ollama:")) s = s.slice("ollama:".length);
  if (s.startsWith("gemini:")) s = "Google Gemini (" + s.slice("gemini:".length) + ")";
  if (s.includes("gemini") && !s.toLowerCase().includes("google")) s = "Google Gemini Flash";
  if (!s.startsWith("⚡") && !s.toLowerCase().startsWith("bộ não")) {
    return "⚡ " + s;
  }
  return s;
}

const QUICK_ACTIONS = [
  { label: "🪄 Chèn hoạt ảnh tự động", prompt: "chèn hoạt ảnh tự động nhiều cảnh khớp kịch bản" },
  { label: "📊 Hoạt ảnh CRM đa kênh", prompt: "thêm hoạt ảnh mô hình crm đa kênh" },
  { label: "⚖️ So sánh Trước vs Sau", prompt: "thêm hoạt ảnh so sánh trước và sau" },
  { label: "🧩 Kiến trúc Mô-đun", prompt: "thêm hoạt ảnh kiến trúc mô đun" },
  { label: "🎬 Kiểu Opus Clip Viral", prompt: "đổi phong cách sang opus clip viral" },
  { label: "🚀 Kiểu Bùi Hữu Thắng", prompt: "đổi phong cách bùi hữu thắng" },
  { label: "🧱 Chữ khối 3D đổ bóng", prompt: "đổi chữ sang khối 3d" },
  { label: "🔥 Chữ cam neon nổi bật", prompt: "đổi màu chữ sang màu cam neon" },
  { label: "✂️ Cắt câu lặp & từ đệm", prompt: "cắt câu lặp và từ đệm" },
  { label: "🎵 Nhạc nền sôi động", prompt: "đổi nhạc sôi động hơn" },
  { label: "🎯 Hook 3s có con số", prompt: "hook mạnh hơn có con số giật tít" },
  { label: "✨ Vệt sáng chuyển cảnh", prompt: "thêm vệt sáng chuyển cảnh" },
];

const AI_CLIENTS_META: Record<string, { label: string; desc: string; guide: string; extra: string }> = {
  antigravity: {
    label: "Google Antigravity",
    desc: "IDE & AI Agent của Google · Đăng nhập Gmail · 0đ phí API",
    guide: "Trong khung chat của Antigravity (đang kết nối Hinton Edit), dán câu lệnh:",
    extra: "Antigravity sẽ tự động gọi các công cụ của Hinton Edit để sửa dự án trực tiếp.",
  },
  claude: {
    label: "Claude Desktop",
    desc: "gói Claude Pro / Free · 0đ phí API",
    guide: "Trong Claude Desktop (đã kết nối Hinton Edit), gõ:",
    extra: "Mọi thay đổi của Claude hiện ngay ở đây trên video và thanh thời gian.",
  },
  copilot: {
    label: "GitHub Copilot (VS Code)",
    desc: "VS Code / Copilot Chat / Copilot CLI · 0đ phí API",
    guide: "Trong VS Code (mở khung Copilot Chat), gõ:",
    extra: "Copilot sẽ chạy tool MCP hinton-edit để cập nhật bản nháp mới.",
  },
  gemini: {
    label: "Gemini CLI",
    desc: "Dùng tài khoản Gmail · Miễn phí",
    guide: "Trong terminal Gemini CLI (đã kết nối Hinton Edit), gõ:",
    extra: "Gemini sẽ bóc băng hoặc tự động sắp xếp kịch bản theo yêu cầu.",
  },
  codex: {
    label: "ChatGPT / Codex",
    desc: "Dùng tài khoản ChatGPT · 0đ phí API",
    guide: "Trong phiên chat ChatGPT / Codex, gõ:",
    extra: "ChatGPT sẽ đọc kịch bản và gửi thay đổi về app.",
  },
};

const DEFAULT_CLIENTS = [
  { id: "antigravity", label: "Antigravity", note: "IDE của Google — đăng nhập Gmail", installed: true, linked: true },
  { id: "claude", label: "Claude Desktop", note: "Dùng tài khoản Claude đang đăng nhập", installed: true, linked: true },
  { id: "copilot", label: "GitHub Copilot", note: "VS Code / Copilot CLI", installed: true, linked: true },
  { id: "gemini", label: "Gemini CLI", note: "Đăng nhập Gmail — miễn phí", installed: true, linked: true },
  { id: "codex", label: "Codex (ChatGPT)", note: "Đăng nhập tài khoản ChatGPT", installed: true, linked: false },
];

export const Chat: React.FC<{
  ctx: Ctx;
  onResult: (r: { changes: AiChange[] }) => void;
  pending: (AiChange & { kept: boolean; undone: boolean })[];
  undo: (i: number) => void;
  keep: (i: number | "all") => void;
}> = ({ ctx, onResult, pending, undo, keep }) => {
  const [msgs, setMsgs] = useState<Msg[]>([
    { who: "ai", text: "🎙️ Bấm nút 🎤 để NÓI TRỰC TIẾP hoặc gõ lệnh bằng tiếng Việt. Em sửa ngay lập tức trong 0.1 giây!" },
  ]);
  const [txt, setTxt] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const [links, setLinks] = useState<any[]>(DEFAULT_CLIENTS);
  const [linkMsg, setLinkMsg] = useState<Record<string, any>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAgents, setShowAgents] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem("hinton_show_agents");
      return v === "true";
    } catch {
      return false;
    }
  });

  const toggleAgents = () => {
    setShowAgents((v) => {
      const next = !v;
      try {
        localStorage.setItem("hinton_show_agents", String(next));
      } catch {}
      return next;
    });
  };
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api("/api/ai_links")
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) setLinks(data);
      })
      .catch(() => {});
  }, []);

  const toggleListen = () => {
    if (listening) {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch {}
      }
      setListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Trình duyệt không hỗ trợ Web Speech API (Micro). Hãy dùng Google Chrome hoặc Microsoft Edge để nói chuyện trực tiếp!");
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.lang = "vi-VN";
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setListening(true);
      };

      rec.onresult = (e: any) => {
        let interim = "";
        let final = "";
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) {
            final += res[0].transcript;
          } else {
            interim += res[0].transcript;
          }
        }
        const spoken = (final || interim).trim();
        if (spoken) {
          setTxt(spoken);
        }
      };

      rec.onerror = (e: any) => {
        console.warn("Speech recognition error:", e);
        setListening(false);
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (err: any) {
      console.error("SpeechRecognition start error:", err);
      setListening(false);
      alert("Không thể khởi động Micro: " + (err.message || err));
    }
  };

  const doLink = async (id: string) => {
    setLinkMsg((m) => ({ ...m, [id]: { wait: true } }));
    const r = await api(`/api/ai_links/${id}`, { method: "POST" }).catch((e) => ({ ok: false, error: e.message }));
    setLinkMsg((m) => ({ ...m, [id]: r }));
    api("/api/ai_links")
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) setLinks(data);
      })
      .catch(() => {});
  };

  const copyPrompt = (text: string, id: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2500);
      }).catch(() => {
        window.prompt("Sao chép câu lệnh này:", text);
      });
    } else {
      window.prompt("Sao chép câu lệnh này:", text);
    }
  };

  const send = async (m?: string) => {
    if (listening && recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      setListening(false);
    }
    const message = (m ?? txt).trim();
    if (!message || busy) return;
    setTxt("");
    setBusy(true);
    setMsgs((x) => [...x, { who: "me", text: message }]);
    try {
      const r = await api(`/api/projects/${ctx.pid}/ai`, {
        body: {
          message,
          selected: ctx.sel?.id || (ctx.sel?.kind === "subtitles" ? "subtitles" : null),
          playhead: ctx.srcTime,
        },
      });
      setMsgs((x) => [...x, { who: "ai", text: r.reply, brain: r.brain }]);
      onResult(r);

      // Tự động nhảy đầu đọc tới điểm vừa sửa để xem ngay kết quả trên video
      if (r.changes && r.changes.length > 0) {
        for (const ch of r.changes) {
          for (const op of ch.ops || []) {
            if (op.value && typeof op.value === "object" && op.value.start !== undefined) {
              ctx.seek(Number(op.value.start));
              break;
            }
          }
        }
      }
    } catch (e: any) {
      setMsgs((x) => [...x, { who: "ai", text: "Lỗi: " + e.message }]);
    }
    setBusy(false);
    setTimeout(() => box.current?.scrollTo(0, 1e9), 50);
  };

  useEffect(() => {
    const handleTrigger = (e: any) => {
      if (e.detail) send(e.detail);
    };
    window.addEventListener("hinton-trigger-ai", handleTrigger);
    return () => window.removeEventListener("hinton-trigger-ai", handleTrigger);
  }, [ctx.pid, ctx.sel, ctx.srcTime, busy]);

  const live = pending.filter((c) => !c.kept);
  const promptCommand = `Dùng Hinton Edit, mở dự án ${ctx.pid}, xem lời thoại rồi dựng lại bản nháp: hook mạnh, chữ nhấn con số, chèn ảnh đúng bối cảnh.`;

  return (
    <div className="chat">
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "5px 10px",
        background: "linear-gradient(90deg, rgba(0,229,255,0.12), rgba(31,56,100,0.25))",
        borderBottom: "1px solid rgba(0, 229, 255, 0.25)",
        fontSize: 11,
        color: "#00E5FF",
      }}>
        <span>⚡ <b>Google Antigravity Agent</b> đang liên kết trực tiếp</span>
        <span style={{ color: "#3EE07F", fontSize: 10 }}>● Trực tuyến</span>
      </div>
      {ctx.sel?.id && (
        <div className="selnote">
          Đang chọn: <b>{ctx.sel.kind === "emphasis_text" ? "Chữ nhấn / Cảnh" : ctx.sel.kind === "images" ? "Ảnh" : ctx.sel.kind}</b> — lệnh sẽ áp cho phần tử này.
          <button className="link" onClick={() => ctx.select(null)}>
            Bỏ chọn
          </button>
        </div>
      )}
      <div className="msgs" ref={box}>
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.who}`}>
            {m.text}
            {m.brain && (
              <small style={{ color: "#00E5FF", fontWeight: 500, opacity: 0.9 }}>
                {" "}· {formatBrain(m.brain)}
              </small>
            )}
          </div>
        ))}
        {busy && <div className="msg ai">⚡ Đang xử lý và sửa ngay…</div>}
      </div>
      {live.length > 0 && (
        <div className="changes">
          <div className="row">
            <b>Thay đổi của AI</b>
            <div className="grow" />
            <button className="go sm" onClick={() => keep("all")}>
              Giữ tất cả
            </button>
          </div>
          {pending.map((c, i) => !c.kept && (
            <div key={i} className={`chg ${c.undone ? "undone" : ""}`}>
              <span>{c.undone ? "↺ " : "✓ "}{c.label}</span>
              {!c.undone && (
                <>
                  <button className="ghost sm" onClick={() => keep(i)}>
                    Giữ
                  </button>
                  <button className="danger sm" onClick={() => undo(i)}>
                    Hoàn tác
                  </button>
                </>
              )}
            </div>
          ))}
          <div className="hint">Chỗ AI vừa đổi đang được viền cam trên video và thanh thời gian.</div>
        </div>
      )}

      {/* Lệnh mẫu & Thao tác nhanh 1-chạm */}
      <div className="ex">
        <div className="ex-header">⚡ Thao tác nhanh 1-chạm:</div>
        {QUICK_ACTIONS.map((item, idx) => (
          <button key={idx} onClick={() => send(item.prompt)}>
            {item.label}
          </button>
        ))}
      </div>

      {/* Khung nhập lệnh + Micro nói trực tiếp */}
      <div className="inrow">
        <button
          type="button"
          className={`mic-btn ${listening ? "listening" : ""}`}
          onClick={toggleListen}
          title={listening ? "Đang lắng nghe bạn nói... Bấm để dừng" : "Bấm để NÓI TRỰC TIẾP bằng giọng nói tiếng Việt"}
        >
          {listening ? "🔴 Đang nghe…" : "🎤 Nói trực tiếp"}
        </button>
        <textarea
          rows={2}
          value={txt}
          placeholder={listening ? "Đang lắng nghe giọng nói của bạn..." : "Bấm Micro để nói hoặc gõ: chèn hoạt ảnh, đổi kiểu Opus, chữ 3D..."}
          onChange={(e) => setTxt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button className="go sm" disabled={busy || (!txt.trim() && !listening)} onClick={() => send()}>
          {busy ? "Đang sửa…" : "Gửi"}
        </button>
      </div>

      <div className="agents-bar" onClick={toggleAgents}>
        <div className="agents-bar-label">
          <span>🤖 AI bên ngoài đã liên kết ({links.filter((l) => l.linked).length}/{links.length})</span>
          <span className="agents-bar-hint">Claude · Gemini · Antigravity · Copilot</span>
        </div>
        <button
          type="button"
          className="agents-toggle-btn"
          onClick={(e) => {
            e.stopPropagation();
            toggleAgents();
          }}
          title={showAgents ? "Ẩn danh sách AI ngoài để rộng khung chat" : "Hiện danh sách AI ngoài (Claude, Antigravity, Gemini...)"}
        >
          {showAgents ? "▲ Ẩn" : "▼ Hiện (5 AI)"}
        </button>
      </div>

      {showAgents && (
        <div className="agents-container">
          {links.map((l) => {
            const meta = AI_CLIENTS_META[l.id] || {
              label: l.label,
              desc: l.note,
              guide: `Trong ${l.label} (đã kết nối Hinton Edit), gõ:`,
              extra: `Mọi thay đổi của ${l.label} sẽ cập nhật ngay tại đây.`,
            };
            const m = linkMsg[l.id];
            return (
              <details key={l.id} className="agent">
                <summary>
                  <span>
                    ▶ Dùng <b>{meta.label}</b> sửa hộ ({meta.desc})
                  </span>
                  {l.linked ? (
                    <span className="agent-badge ok">✓ Đã nối</span>
                  ) : l.installed ? (
                    <span className="agent-badge gray">Chưa nối</span>
                  ) : (
                    <span className="agent-badge muted">Chưa cài</span>
                  )}
                </summary>
                <div className="agent-body">
                  <p>{meta.guide}</p>
                  <code>{promptCommand}</code>
                  <div className="agent-actions">
                    <button
                      type="button"
                      className="ghost sm"
                      onClick={() => copyPrompt(promptCommand, l.id)}
                    >
                      {copiedId === l.id ? "✓ Đã sao chép câu lệnh!" : "📋 Sao chép câu lệnh"}
                    </button>
                    {!l.linked && l.installed && (
                      <button
                        type="button"
                        className="go sm"
                        disabled={m?.wait}
                        onClick={() => doLink(l.id)}
                      >
                        {m?.wait ? "Đang nối…" : "⚡ Nối với Hinton Edit ngay"}
                      </button>
                    )}
                    {m && !m.wait && (
                      m.ok ? (
                        <span className="okb" style={{ fontSize: 11 }}>
                          ✓ {m.next || "Đã nối thành công!"}
                        </span>
                      ) : (
                        <span className="nob" style={{ fontSize: 11 }}>
                          ✗ {m.error}
                        </span>
                      )
                    )}
                  </div>
                  <p className="agent-note">
                    {meta.extra} Phần bạn đã khóa 🔒 {meta.label} sẽ không sửa.
                  </p>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
};
