import React, { useEffect, useRef, useState } from "react";

interface HtmlPreviewPlayerProps {
  html: string;
  aspect: string;
  durationSec?: number;
  accent?: string;
  bg?: string;
  title?: string;
  previewKey?: number;
  viewportHeight?: number;
  onReload?: () => void;
}

const fmtClock = (ms: number) => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export const HtmlPreviewPlayer: React.FC<HtmlPreviewPlayerProps> = ({
  html,
  aspect,
  durationSec = 6,
  accent = "#00E5FF",
  bg = "#000000",
  title = "Live Preview",
  previewKey = 0,
  viewportHeight,
  onReload,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [playing, setPlaying] = useState(true);
  const [curMs, setCurMs] = useState(0);
  const [totMs, setTotMs] = useState(Math.max(1000, Math.round(durationSec * 1000)));
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    setTotMs(Math.max(1000, Math.round(durationSec * 1000)));
    setCurMs(0);
    setPlaying(true);
  }, [durationSec, html, previewKey]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!iframeRef.current?.contentWindow || e.source !== iframeRef.current.contentWindow) return;
      if (e?.data?.type && String(e.data.type).endsWith("-player")) {
        setCurMs(Number(e.data.currentMs) || 0);
        setTotMs(Math.max(1000, Number(e.data.totalMs) || Math.round(durationSec * 1000)));
        setPlaying(Boolean(e.data.playing));
      }
    };
    const onFs = () => {
      setFullscreen(Boolean(document.fullscreenElement && wrapRef.current && document.fullscreenElement === wrapRef.current));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && fullscreen && !document.fullscreenElement) {
        setFullscreen(false);
      }
    };
    window.addEventListener("message", onMsg);
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("message", onMsg);
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("keydown", onKey);
    };
  }, [durationSec, fullscreen]);

  useEffect(() => () => setFullscreen(false), []);

  const togglePlay = () => {
    try {
      const win = iframeRef.current?.contentWindow as any;
      if (win?.__togglePlay) {
        setPlaying(Boolean(win.__togglePlay()));
      }
    } catch { /* */ }
  };

  const scrubTo = (ms: number) => {
    setCurMs(ms);
    try {
      const win = iframeRef.current?.contentWindow as any;
      if (win?.__scrubTo) win.__scrubTo(ms);
    } catch { /* */ }
  };

  const toggleFullscreen = async () => {
    const el = wrapRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        setFullscreen((v) => !v);
      }
    } catch {
      setFullscreen((v) => !v);
    }
  };

  const boxHeight = viewportHeight ?? (aspect === "16:9" ? 220 : 340);
  const frameWidth = fullscreen
    ? "100%"
    : aspect === "16:9"
    ? "100%"
    : aspect === "1:1"
    ? boxHeight
    : Math.round((boxHeight * 9) / 16);

  return (
    <div
      ref={wrapRef}
      data-player-fullscreen={fullscreen ? "true" : "false"}
      style={{
        width: "100%",
        height: fullscreen ? "100vh" : "auto",
        borderRadius: fullscreen ? 0 : 10,
        overflow: "hidden",
        border: fullscreen ? "none" : `1px solid ${accent}4D`,
        background: "#05070B",
        display: "flex",
        flexDirection: "column",
        position: fullscreen && !document.fullscreenElement ? "fixed" : "relative",
        inset: fullscreen && !document.fullscreenElement ? 0 : undefined,
        zIndex: fullscreen ? 9999 : undefined,
      }}
    >
      <div
        style={{
          flex: fullscreen ? 1 : undefined,
          width: "100%",
          height: fullscreen ? "calc(100vh - 48px)" : boxHeight,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          background: bg,
          overflow: "hidden",
        }}
      >
        <iframe
          ref={iframeRef}
          key={previewKey}
          title={title}
          srcDoc={html}
          style={{
            width: frameWidth,
            height: "100%",
            border: "none",
            transformOrigin: "center center",
          }}
        />
      </div>

      {/* Thanh điều khiển: Dừng/Phát + Thanh điều hướng thời gian + Toàn màn hình */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "8px 12px",
          background: "rgba(10, 15, 26, 0.96)",
          borderTop: "1px solid rgba(255,255,255,0.1)",
          height: 48,
          boxSizing: "border-box",
        }}
      >
        <button
          type="button"
          onClick={togglePlay}
          title={playing ? "Tạm dừng" : "Phát tiếp"}
          style={{
            background: `${accent}29`,
            border: `1px solid ${accent}73`,
            color: accent,
            borderRadius: 6,
            padding: "4px 10px",
            fontSize: 12,
            fontWeight: 800,
            cursor: "pointer",
            flexShrink: 0,
            minWidth: 70,
          }}
        >
          {playing ? "⏸ Dừng" : "▶ Phát"}
        </button>

        <input
          type="range"
          min={0}
          max={totMs}
          step={50}
          value={Math.min(totMs, curMs)}
          onChange={(e) => scrubTo(Number(e.target.value))}
          title="Kéo thanh điều hướng thời gian"
          style={{
            flex: 1,
            accentColor: accent,
            cursor: "pointer",
            height: 5,
          }}
        />

        <span
          style={{
            fontSize: 11.5,
            fontFamily: "monospace",
            color: "#CBD5E1",
            flexShrink: 0,
            minWidth: 82,
            textAlign: "right",
          }}
        >
          {fmtClock(curMs)} / {fmtClock(totMs)}
        </span>

        {onReload && (
          <button
            type="button"
            onClick={() => {
              scrubTo(0);
              onReload();
            }}
            title="Chạy lại từ đầu"
            style={{
              background: "rgba(255, 255, 255, 0.06)",
              border: "1px solid rgba(255, 255, 255, 0.16)",
              color: "#CBD5E1",
              borderRadius: 6,
              padding: "4px 8px",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            🔄
          </button>
        )}

        <button
          type="button"
          onClick={toggleFullscreen}
          title={fullscreen ? "Thu nhỏ (Esc)" : "Xem toàn màn hình"}
          style={{
            background: "rgba(255, 255, 255, 0.08)",
            border: "1px solid rgba(255, 255, 255, 0.2)",
            color: "#FFFFFF",
            borderRadius: 6,
            padding: "4px 10px",
            fontSize: 12,
            fontWeight: 700,
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          {fullscreen ? "✕ Thu nhỏ" : "⛶ Toàn màn"}
        </button>
      </div>
    </div>
  );
};
