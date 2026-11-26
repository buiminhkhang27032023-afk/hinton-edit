import React from "react";
import { APERTURE_ICON } from "./aperture_base64";

export const HintonLogo: React.FC<{ size?: number; onClick?: () => void; title?: string }> = ({
  size = 24,
  onClick,
  title = "Về trang chủ Hinton Edit"
}) => {
  return (
    <button
      type="button"
      className="hinton-brand-logo"
      onClick={onClick}
      title={title}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        background: "transparent",
        backgroundColor: "transparent",
        border: "none",
        outline: "none",
        boxShadow: "none",
        padding: "0 4px",
        cursor: onClick ? "pointer" : "default",
        userSelect: "none",
        flexShrink: 0,
        height: 32,
        boxSizing: "border-box",
        appearance: "none",
        WebkitAppearance: "none"
      }}
    >
      <img
        src={APERTURE_ICON}
        alt="Hinton Logo"
        style={{
          width: size,
          height: size,
          objectFit: "contain",
          filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.45))",
          flexShrink: 0,
          display: "block"
        }}
      />
      <span
        style={{
          fontFamily: "'Phudu', 'Be Vietnam Pro', sans-serif",
          fontWeight: 900,
          fontSize: Math.round(size * 0.8),
          letterSpacing: "0.04em",
          color: "#FFFFFF",
          lineHeight: 1,
          whiteSpace: "nowrap"
        }}
      >
        HINTON<span style={{ color: "#FFC400" }}>EDIT</span>
      </span>
    </button>
  );
};
