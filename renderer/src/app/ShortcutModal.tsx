import React, { useEffect, useState } from "react";
import {
  SHORTCUT_ACTIONS,
  ShortcutActionId,
  formatKeyDisplay,
  getActionKeys,
  keyFromEvent,
  loadShortcuts,
  resetShortcuts,
  saveShortcuts,
} from "./shortcuts";

export const ShortcutModal: React.FC<{ close: () => void }> = ({ close }) => {
  const [customMap, setCustomMap] = useState<Record<string, string[]>>(() => loadShortcuts());
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);

  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if (recordingId) {
        e.preventDefault();
        e.stopPropagation();

        if (e.key === "Escape") {
          setRecordingId(null);
          return;
        }

        const pressed = keyFromEvent(e);
        if (!pressed) return; // Chỉ mới nhấn Ctrl/Shift đơn thuần

        const next = { ...customMap, [recordingId]: [pressed] };
        setCustomMap(next);
        saveShortcuts(next);
        setRecordingId(null);
        return;
      }

      if (e.key === "Escape") {
        close();
      }
    };

    window.addEventListener("keydown", handleGlobalKey, true);
    return () => window.removeEventListener("keydown", handleGlobalKey, true);
  }, [recordingId, customMap, close]);

  const onResetAll = () => {
    if (confirm("Khôi phục toàn bộ phím tắt về mặc định ban đầu?")) {
      resetShortcuts();
      setCustomMap({});
      setRecordingId(null);
    }
  };

  const onResetOne = (id: ShortcutActionId) => {
    const next = { ...customMap };
    delete next[id];
    setCustomMap(next);
    saveShortcuts(next);
  };

  const cutActions = SHORTCUT_ACTIONS.filter((a) => a.group === "cut");
  const navActions = SHORTCUT_ACTIONS.filter((a) => a.group === "nav");

  return (
    <div
      className="modal"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !recordingId) close();
      }}
      style={{ zIndex: 100 }}
    >
      <div
        className="dlg shortcut-dlg"
        style={{
          maxWidth: 680,
          background: "#1c1c1c",
          color: "#ffffff",
          border: "1.5px solid #444",
          boxShadow: "0 24px 70px rgba(0,0,0,0.9)",
          borderRadius: 14,
          padding: "22px 26px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: "Phudu", color: "#FFC400", fontSize: 20 }}>
              ⌨️ Cài đặt phím tắt (Cắt & Xóa nhanh)
            </h2>
            <div style={{ fontSize: 13, color: "#cccccc", marginTop: 4 }}>
              Bấm vào phím để gán phím mới theo thói quen của bạn (tương thích Premiere, CapCut, DaVinci).
            </div>
          </div>
          <button className="shortcut-btn-close" onClick={close}>
            ✕ Đóng (Esc)
          </button>
        </div>

        {recordingId && (
          <div
            style={{
              background: "rgba(197, 90, 17, 0.2)",
              border: "1.5px solid #FFC400",
              borderRadius: 8,
              padding: "10px 14px",
              marginBottom: 16,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              animation: "pulse 1.2s infinite",
            }}
          >
            <span style={{ color: "#FFC400", fontWeight: 700, fontSize: 13.5 }}>
              🔴 Đang chờ bấm phím cho "
              {SHORTCUT_ACTIONS.find((a) => a.id === recordingId)?.name}"...
            </span>
            <button
              className="ghost sm"
              style={{ background: "#222", color: "#ddd" }}
              onClick={() => setRecordingId(null)}
            >
              Hủy (Esc)
            </button>
          </div>
        )}

        <div style={{ maxHeight: "65vh", overflowY: "auto", paddingRight: 4 }}>
          {/* Nhóm Cắt & Xóa */}
          <div style={{ marginBottom: 20 }}>
            <div
              style={{
                fontFamily: "Phudu",
                color: "#FFC400",
                fontSize: 14,
                textTransform: "uppercase",
                letterSpacing: ".03em",
                marginBottom: 8,
                borderBottom: "1px solid #3a3a3a",
                paddingBottom: 6,
              }}
            >
              ✂️ Cắt & Xóa siêu tốc
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {cutActions.map((action) => {
                const keys = getActionKeys(action.id, customMap);
                const isCustom = !!customMap[action.id];
                const isRec = recordingId === action.id;

                return (
                  <div
                    key={action.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: isRec ? "#2a2215" : "#202020",
                      border: isRec ? "1px solid #FFC400" : "1px solid #2d2d2d",
                      borderRadius: 8,
                      padding: "8px 12px",
                      gap: 12,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, color: "#ffffff", fontSize: 14 }}>
                        {action.name}
                      </div>
                      <div style={{ fontSize: 12, color: "#bbbbbb", marginTop: 2 }}>
                        {action.desc}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {keys.map((k, idx) => (
                        <kbd
                          key={idx}
                          className="shortcut-kbd"
                          style={{
                            background: isCustom ? "#D97706" : "#2A2A2A",
                            color: "#FFFFFF",
                            padding: "4px 10px",
                            borderRadius: 6,
                            fontSize: 13,
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontWeight: 800,
                            border: isCustom ? "1.5px solid #F59E0B" : "1.5px solid #555555",
                            boxShadow: "0 2px 0 rgba(0,0,0,0.5)",
                            letterSpacing: "0.5px",
                          }}
                        >
                          {formatKeyDisplay(k)}
                        </kbd>
                      ))}

                      <button
                        className={`shortcut-btn-change ${isRec ? "recording" : ""}`}
                        onClick={() => setRecordingId(action.id)}
                      >
                        {isRec ? "🔴 Bấm phím..." : "Đổi phím"}
                      </button>

                      {isCustom && (
                        <button
                          className="ghost sm"
                          style={{
                            color: "#888",
                            fontSize: 11,
                            padding: "3px 6px",
                          }}
                          title="Khôi phục về phím mặc định"
                          onClick={() => onResetOne(action.id)}
                        >
                          ↺
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Nhóm Điều khiển & Phát */}
          <div>
            <div
              style={{
                fontFamily: "Phudu",
                color: "#FFC400",
                fontSize: 14,
                textTransform: "uppercase",
                letterSpacing: ".03em",
                marginBottom: 8,
                borderBottom: "1px solid #3a3a3a",
                paddingBottom: 6,
              }}
            >
              ⏯️ Điều khiển & Phát
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {navActions.map((action) => {
                const keys = getActionKeys(action.id, customMap);
                const isCustom = !!customMap[action.id];
                const isRec = recordingId === action.id;

                return (
                  <div
                    key={action.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: isRec ? "#2a2215" : "#202020",
                      border: isRec ? "1px solid #FFC400" : "1px solid #2d2d2d",
                      borderRadius: 8,
                      padding: "8px 12px",
                      gap: 12,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, color: "#ffffff", fontSize: 14 }}>
                        {action.name}
                      </div>
                      <div style={{ fontSize: 12, color: "#bbbbbb", marginTop: 2 }}>
                        {action.desc}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {keys.map((k, idx) => (
                        <kbd
                          key={idx}
                          className="shortcut-kbd"
                          style={{
                            background: isCustom ? "#D97706" : "#2A2A2A",
                            color: "#FFFFFF",
                            padding: "4px 10px",
                            borderRadius: 6,
                            fontSize: 13,
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontWeight: 800,
                            border: isCustom ? "1.5px solid #F59E0B" : "1.5px solid #555555",
                            boxShadow: "0 2px 0 rgba(0,0,0,0.5)",
                            letterSpacing: "0.5px",
                          }}
                        >
                          {formatKeyDisplay(k)}
                        </kbd>
                      ))}

                      <button
                        className={`shortcut-btn-change ${isRec ? "recording" : ""}`}
                        onClick={() => setRecordingId(action.id)}
                      >
                        {isRec ? "🔴 Bấm phím..." : "Đổi phím"}
                      </button>

                      {isCustom && (
                        <button
                          className="ghost sm"
                          style={{
                            color: "#888",
                            fontSize: 11,
                            padding: "3px 6px",
                          }}
                          title="Khôi phục về phím mặc định"
                          onClick={() => onResetOne(action.id)}
                        >
                          ↺
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 18,
            paddingTop: 14,
            borderTop: "1px solid #2c2c2c",
          }}
        >
          <button className="shortcut-btn-reset-all" onClick={onResetAll}>
            ↺ Khôi phục toàn bộ mặc định
          </button>
          <button
            className="go sm"
            style={{
              margin: 0,
              padding: "8px 20px",
              fontSize: 14,
              borderRadius: 8,
              width: "auto",
            }}
            onClick={close}
          >
            ✓ Đã xong
          </button>
        </div>
      </div>
    </div>
  );
};
