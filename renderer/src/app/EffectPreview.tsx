import React, { useMemo } from "react";

export interface EffectPreviewProps {
  effect: string;
  isTransition?: boolean;
  size?: "thumb" | "card" | "hero";
  loop?: boolean;
  label?: string;
}

export const EffectPreview: React.FC<EffectPreviewProps> = ({
  effect,
  isTransition = false,
  size = "thumb",
  loop = true,
  label,
}) => {
  const animClass = useMemo(() => {
    return `hfx-${effect.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  }, [effect]);

  // Kích thước chuẩn
  const dims = {
    thumb: { w: 68, h: 42, radius: 6 },
    card: { w: 120, h: 72, radius: 8 },
    hero: { w: "100%", h: 140, radius: 10 },
  }[size];

  return (
    <div
      className={`effect-preview-box ${size} ${isTransition ? "is-trans" : "is-fx"}`}
      style={{
        width: dims.w,
        height: dims.h,
        borderRadius: dims.radius,
        position: "relative",
        overflow: "hidden",
        background: "#0c0d12",
        border: "1px solid rgba(255, 255, 255, 0.12)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        boxShadow: "0 4px 12px rgba(0,0,0,0.35)",
        userSelect: "none",
      }}
      title={label || effect}
    >
      {/* Background layer: gradient scene representation */}
      <div
        className="ep-scene-base"
        style={{
          position: "absolute",
          inset: 0,
          background: isTransition
            ? "linear-gradient(135deg, #1b2838 0%, #111e2e 50%, #1f3864 100%)"
            : "linear-gradient(135deg, #241429 0%, #151829 50%, #132438 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* Animated subject / content depending on effect */}
        <div
          className={`ep-target ${animClass}`}
          style={{
            position: "relative",
            width: "80%",
            height: "75%",
            borderRadius: 4,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.15)",
            transformOrigin: "center center",
          }}
        >
          {/* Miniature video subject icon */}
          <div
            style={{
              width: size === "thumb" ? 14 : 24,
              height: size === "thumb" ? 14 : 24,
              borderRadius: "50%",
              background: "#FFC400",
              boxShadow: "0 0 10px rgba(255,196,0,0.5)",
              display: "grid",
              placeItems: "center",
              fontSize: size === "thumb" ? 8 : 12,
              color: "#111",
              fontWeight: 900,
            }}
          >
            ▶
          </div>
          {size !== "thumb" && (
            <div
              style={{
                fontSize: 10,
                color: "#ddd",
                marginTop: 4,
                fontFamily: "Phudu",
                fontWeight: 700,
                letterSpacing: ".02em",
              }}
            >
              HINTON
            </div>
          )}
        </div>
      </div>

      {/* Transition Secondary Scene (for wipe/slide/glitch) */}
      {isTransition && (
        <div
          className={`ep-trans-b ${animClass}-b`}
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(135deg, #3d1b11 0%, #4a2210 50%, #C55A11 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              width: size === "thumb" ? 14 : 24,
              height: size === "thumb" ? 14 : 24,
              borderRadius: "50%",
              background: "#fff",
              display: "grid",
              placeItems: "center",
              fontSize: size === "thumb" ? 8 : 12,
              color: "#C55A11",
              fontWeight: 900,
            }}
          >
            ★
          </div>
        </div>
      )}

      {/* Overlay Layers for Flash, Shutter, Iris, Confetti, Sparkle, Light Leak */}
      <div className={`ep-overlay ${animClass}-over`} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />

      {/* Tiny badge in corner */}
      <span
        style={{
          position: "absolute",
          bottom: 2,
          right: 3,
          fontSize: 8,
          background: "rgba(0,0,0,0.65)",
          color: isTransition ? "#FFC400" : "#76d7ea",
          padding: "1px 4px",
          borderRadius: 3,
          fontFamily: "monospace",
          fontWeight: 700,
          pointerEvents: "none",
          lineHeight: 1,
        }}
      >
        {isTransition ? "TR" : "FX"}
      </span>
    </div>
  );
};
