// Quản lý và tùy biến phím tắt (Keyboard Shortcuts) của Hinton Edit

export type ShortcutActionId =
  | "split"
  | "delete"
  | "ripple_left"
  | "ripple_right"
  | "delete_word"
  | "play_pause"
  | "undo"
  | "redo"
  | "seek_left"
  | "seek_right";

export interface ShortcutAction {
  id: ShortcutActionId;
  name: string;
  desc: string;
  group: "cut" | "nav";
  defaultKeys: string[];
}

export const SHORTCUT_ACTIONS: ShortcutAction[] = [
  {
    id: "split",
    name: "✂ Cắt tại đầu đọc (Split / Razor)",
    desc: "Chia đoạn video tại vị trí đầu đọc làm hai đoạn riêng biệt",
    group: "cut",
    defaultKeys: ["s", "c"],
  },
  {
    id: "delete",
    name: "🗑 Xóa đoạn / phần tử (Delete)",
    desc: "Xóa phần tử đang chọn hoặc xóa đoạn video ngay dưới đầu đọc",
    group: "cut",
    defaultKeys: ["Delete", "d", "Backspace"],
  },
  {
    id: "ripple_left",
    name: "⏪ Gọt bỏ phần trước (Ripple Left)",
    desc: "Cắt bỏ phần thừa từ đầu đoạn đến đầu đọc (phím Q chuẩn dựng phim)",
    group: "cut",
    defaultKeys: ["q"],
  },
  {
    id: "ripple_right",
    name: "⏩ Gọt bỏ phần sau (Ripple Right)",
    desc: "Cắt bỏ phần thừa từ đầu đọc đến hết đoạn (phím W chuẩn dựng phim)",
    group: "cut",
    defaultKeys: ["w"],
  },
  {
    id: "delete_word",
    name: "🔤 Xóa từ tại đầu đọc (Cut Word)",
    desc: "Xóa từ phụ đề / tiếng đang nói ngay dưới đầu đọc (phím X)",
    group: "cut",
    defaultKeys: ["x"],
  },
  {
    id: "play_pause",
    name: "▶ Phát / Tạm dừng (Play / Pause)",
    desc: "Bật hoặc dừng phát video xem trước",
    group: "nav",
    defaultKeys: ["Space"],
  },
  {
    id: "undo",
    name: "↶ Hoàn tác (Undo)",
    desc: "Quay lại trạng thái trước khi chỉnh sửa",
    group: "nav",
    defaultKeys: ["Ctrl+z"],
  },
  {
    id: "redo",
    name: "↷ Làm lại (Redo)",
    desc: "Thực hiện lại thao tác vừa hoàn tác",
    group: "nav",
    defaultKeys: ["Ctrl+y", "Ctrl+Shift+z"],
  },
  {
    id: "seek_left",
    name: "◀ Lùi 1 giây",
    desc: "Tua lùi đầu đọc 1 giây",
    group: "nav",
    defaultKeys: ["ArrowLeft", "j"],
  },
  {
    id: "seek_right",
    name: "▶ Tiến 1 giây",
    desc: "Tua tới đầu đọc 1 giây",
    group: "nav",
    defaultKeys: ["ArrowRight", "l"],
  },
];

const STORAGE_KEY = "hinton_custom_shortcuts_v1";

export function loadShortcuts(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) return parsed;
  } catch {
    /* ignore */
  }
  return {};
}

export function saveShortcuts(custom: Record<string, string[]>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
    window.dispatchEvent(new CustomEvent("hinton-shortcuts-changed", { detail: custom }));
  } catch {
    /* ignore */
  }
}

export function resetShortcuts() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent("hinton-shortcuts-changed", { detail: {} }));
  } catch {
    /* ignore */
  }
}

export function getActionKeys(actionId: ShortcutActionId, customMap?: Record<string, string[]>): string[] {
  const map = customMap || loadShortcuts();
  if (map[actionId] && Array.isArray(map[actionId]) && map[actionId].length > 0) {
    return map[actionId];
  }
  const def = SHORTCUT_ACTIONS.find((a) => a.id === actionId);
  return def ? def.defaultKeys : [];
}

/** Chuyển đổi KeyboardEvent thành chuỗi khóa chuẩn: "Ctrl+z", "Space", "Delete", "s", "q", "w", "ArrowLeft"... */
export function keyFromEvent(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey && parts.length > 0) parts.push("Shift");

  let k = e.key;
  if (k === " ") k = "Space";
  else if (k === "Escape" || k === "Esc") k = "Escape";
  else if (k.length === 1) k = k.toLowerCase();

  // Nếu đã có modifier và phím là Control / Shift / Alt đơn thuần thì bỏ
  if (["Control", "Shift", "Alt", "Meta"].includes(k)) return "";

  parts.push(k);
  return parts.join("+");
}

export function formatKeyDisplay(k: string): string {
  if (k === "Space") return "Space (Khoảng trắng)";
  if (k === "Delete") return "Delete / Del";
  if (k === "Backspace") return "Backspace";
  if (k === "ArrowLeft") return "← Mũi tên trái";
  if (k === "ArrowRight") return "→ Mũi tên phải";
  if (k === "ArrowUp") return "↑ Mũi tên lên";
  if (k === "ArrowDown") return "↓ Mũi tên xuống";
  return k.toUpperCase();
}

/** Kiểm tra xem sự kiện bàn phím có khớp với Action không */
export function isActionTriggered(
  actionId: ShortcutActionId,
  e: KeyboardEvent,
  customMap?: Record<string, string[]>
): boolean {
  const evKey = keyFromEvent(e);
  if (!evKey) return false;
  const keys = getActionKeys(actionId, customMap);
  return keys.some((k) => k.toLowerCase() === evKey.toLowerCase());
}
