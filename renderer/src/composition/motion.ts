import { Easing } from "remotion";
import type { ImageItem } from "./types";

// Chuyển động ảnh (Ken Burns / keyframe): trả transform + transformOrigin + opacity cho thời điểm t (giây) trong ảnh dài dur.
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const EASE: Record<string, (x: number) => number> = {
  linear: (x) => x,
  quad: Easing.inOut(Easing.quad),
  cubic: Easing.inOut(Easing.cubic),
  spring: Easing.out(Easing.back(1.2)),
};

export function computeMotion(motion: ImageItem["motion"], keyframes: ImageItem["keyframes"], t: number, dur: number,
                              fallback: NonNullable<NonNullable<ImageItem["motion"]>["type"]> = "zoom_in") {
  const p = clamp(t / Math.max(dur, 0.1));
  const [fx, fy] = motion?.focus ?? [0.5, 0.5];
  const origin = `${fx * 100}% ${fy * 100}%`;
  if (keyframes && keyframes.length) {
    // nội suy tuyến tính giữa 2 điểm khóa kề nhau (t của keyframe = giây trong ảnh)
    const ks = [...keyframes].sort((a, b) => a.t - b.t);
    let a = ks[0], b = ks[ks.length - 1];
    for (let i = 0; i < ks.length - 1; i++) if (t >= ks[i].t && t <= ks[i + 1].t) { a = ks[i]; b = ks[i + 1]; break; }
    const k = b.t > a.t ? EASE[motion?.easing ?? "cubic"](clamp((t - a.t) / (b.t - a.t))) : t >= b.t ? 1 : 0;
    const mix = (x?: number, y?: number, d = 0) => (x ?? d) + ((y ?? x ?? d) - (x ?? d)) * k;
    return {
      transform: `translate(${mix(a.x, b.x) * 100}%, ${mix(a.y, b.y) * 100}%) scale(${mix(a.scale, b.scale, 1)}) rotate(${mix(a.rotation, b.rotation)}deg)`,
      transformOrigin: origin, opacity: mix(a.opacity, b.opacity, 1),
    };
  }
  const type = motion?.type ?? fallback;
  const e = EASE[motion?.easing ?? "cubic"](p);
  const pan = 0.06;   // trượt tối đa 6% khung — ảnh phóng sẵn 1,12 để không lộ mép
  let z0 = motion?.zoom_start, z1 = motion?.zoom_end, px = 0, py = 0;
  switch (type) {
    case "zoom_out": z0 ??= 1.18; z1 ??= 1.0; break;
    case "pan_left": z0 ??= 1.12; z1 ??= 1.12; px = pan * (0.5 - e) * 2; break;
    case "pan_right": z0 ??= 1.12; z1 ??= 1.12; px = -pan * (0.5 - e) * 2; break;
    case "pan_up": z0 ??= 1.12; z1 ??= 1.12; py = pan * (0.5 - e) * 2; break;
    case "pan_down": z0 ??= 1.12; z1 ??= 1.12; py = -pan * (0.5 - e) * 2; break;
    case "diagonal": z0 ??= 1.08; z1 ??= 1.2; px = -pan * (e - 0.5); py = -pan * (e - 0.5); break;
    case "custom": z0 ??= 1.0; z1 ??= 1.0; px = (motion?.pan_x ?? 0) * e; py = (motion?.pan_y ?? 0) * e; break;
    default: z0 ??= 1.0; z1 ??= 1.18;   // zoom_in
  }
  const z = z0 + (z1 - z0) * e;
  return { transform: `translate(${px * 100}%, ${py * 100}%) scale(${z}) rotate(${(motion?.rotate ?? 0) * e}deg)`, transformOrigin: origin, opacity: 1 };
}
