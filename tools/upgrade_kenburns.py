# -*- coding: utf-8 -*-
"""Nâng cấp types.ts và HintonVideo.tsx với Keyframe Motion Engine."""
from pathlib import Path

types_path = Path(r"E:\HintonEdit\renderer\src\composition\types.ts")
types_text = types_path.read_text(encoding="utf-8")

if "motion?:" not in types_text:
    target = 'card?: { icon: string; text: string; color?: string } | null;'
    replacement = '''card?: { icon: string; text: string; color?: string } | null;
  /** Chuyển động Ken Burns & Keyframe (Pan & Zoom, Easing, Focus) */
  motion?: {
    type?: "zoom_in" | "zoom_out" | "pan_left" | "pan_right" | "pan_up" | "pan_down" | "diagonal" | "custom";
    focus?: [number, number];
    zoom_start?: number;
    zoom_end?: number;
    pan_x?: number;
    pan_y?: number;
    easing?: "cubic" | "quad" | "linear" | "spring";
    rotate?: number;
  };
  keyframes?: Array<{
    t: number;
    scale?: number;
    x?: number;
    y?: number;
    opacity?: number;
    rotation?: number;
  }>;'''
    types_text = types_text.replace(target, replacement, 1)
    types_path.write_text(types_text, encoding="utf-8")
    print("Updated types.ts")
else:
    print("types.ts already has motion")

video_path = Path(r"E:\HintonEdit\renderer\src\composition\HintonVideo.tsx")
video_text = video_path.read_text(encoding="utf-8")

if "computeMotion" not in video_text:
    # Thêm hàm computeMotion ngay trước ImageLayer
    motion_helper = '''
function computeMotion(
  motion: ImageItem["motion"],
  keyframes: ImageItem["keyframes"],
  t: number,
  dur: number,
  defaultType: string = "zoom_in"
) {
  const normT = clamp(t / Math.max(dur, 0.01));
  if (keyframes && keyframes.length > 1) {
    let k0 = keyframes[0];
    let k1 = keyframes[keyframes.length - 1];
    for (let i = 0; i < keyframes.length - 1; i++) {
      if (normT >= keyframes[i].t && normT <= keyframes[i + 1].t) {
        k0 = keyframes[i];
        k1 = keyframes[i + 1];
        break;
      }
    }
    const span = Math.max(k1.t - k0.t, 0.001);
    const progress = clamp((normT - k0.t) / span);
    const eased = Easing.inOut(Easing.cubic)(progress);
    const scale = (k0.scale ?? 1.0) + ((k1.scale ?? 1.0) - (k0.scale ?? 1.0)) * eased;
    const x = (k0.x ?? 0) + ((k1.x ?? 0) - (k0.x ?? 0)) * eased;
    const y = (k0.y ?? 0) + ((k1.y ?? 0) - (k0.y ?? 0)) * eased;
    const op = (k0.opacity ?? 1.0) + ((k1.opacity ?? 1.0) - (k0.opacity ?? 1.0)) * eased;
    const rot = (k0.rotation ?? 0) + ((k1.rotation ?? 0) - (k0.rotation ?? 0)) * eased;
    return {
      transform: `scale(${scale}) translate(${x}%, ${y}%) rotate(${rot}deg)`,
      transformOrigin: "50% 50%",
      opacity: op,
    };
  }

  const type = motion?.type || (defaultType as any) || "zoom_in";
  const zStart = motion?.zoom_start ?? (type === "zoom_out" ? 1.25 : 1.0);
  const zEnd = motion?.zoom_end ?? (type === "zoom_out" ? 1.0 : 1.2);
  const focus = motion?.focus || [0.5, 0.5];
  const easingFn = motion?.easing === "linear" ? (v: number) => v
    : motion?.easing === "quad" ? Easing.inOut(Easing.quad)
    : Easing.inOut(Easing.cubic);
  const eased = easingFn(normT);

  const curScale = zStart + (zEnd - zStart) * eased;
  let panX = (motion?.pan_x ?? 0);
  let panY = (motion?.pan_y ?? 0);

  if (type === "pan_left") panX = 4 * (1 - 2 * eased);
  else if (type === "pan_right") panX = 4 * (2 * eased - 1);
  else if (type === "pan_up") panY = 3 * (1 - 2 * eased);
  else if (type === "pan_down") panY = 3 * (2 * eased - 1);
  else if (type === "diagonal") {
    panX = 3 * (2 * eased - 1);
    panY = 2 * (1 - 2 * eased);
  }

  const rot = (motion?.rotate ?? 0) * (2 * eased - 1);
  const origin = `${focus[0] * 100}% ${focus[1] * 100}%`;

  return {
    transform: `scale(${curScale}) translate(${panX}%, ${panY}%) rotate(${rot}deg)`,
    transformOrigin: origin,
    opacity: 1,
  };
}
'''
    target_img_layer = "const ImageLayer: React.FC<{"
    video_text = video_text.replace(target_img_layer, motion_helper + "\n" + target_img_layer, 1)

    # Nâng cấp case "ken_burns"
    old_kb = '''    case "ken_burns":
      return <AbsoluteFill style={{ opacity: op * clamp(t / 0.25) }}>
        {Media({ src: src, style: { ...full, transform: `scale(${1 + 0.15 * t / Math.max(dur, 1)}) translateX(${-2 * t}%)` } })}{label}</AbsoluteFill>;'''
    new_kb = '''    case "ken_burns": {
      const mot = computeMotion(item.motion, item.keyframes, t, dur, "zoom_in");
      return <AbsoluteFill style={{ opacity: op * clamp(t / 0.25) * mot.opacity, overflow: "hidden" }}>
        {Media({ src: src, style: { ...full, transform: mot.transform, transformOrigin: mot.transformOrigin } })}{label}</AbsoluteFill>;
    }'''
    video_text = video_text.replace(old_kb, new_kb, 1)

    # Nâng cấp case "broll_full"
    old_broll = '''    case "broll_full":
      return <AbsoluteFill style={{ opacity: op * (anim === "fade" ? 1 : clamp(t / 0.12)) }}>
        {Media({ src: src, style: { ...full, transform: `scale(${1.04 + 0.04 * t / Math.max(dur, 1)})` } })}{label}</AbsoluteFill>;'''
    new_broll = '''    case "broll_full": {
      const mot = computeMotion(item.motion, item.keyframes, t, dur, "zoom_in");
      const tf = (item.motion || item.keyframes) ? mot.transform : `scale(${1.04 + 0.04 * t / Math.max(dur, 1)})`;
      const to = item.motion?.focus ? mot.transformOrigin : "50% 50%";
      return <AbsoluteFill style={{ opacity: op * (anim === "fade" ? 1 : clamp(t / 0.12)) * mot.opacity, overflow: "hidden" }}>
        {Media({ src: src, style: { ...full, transform: tf, transformOrigin: to } })}{label}</AbsoluteFill>;
    }'''
    video_text = video_text.replace(old_broll, new_broll, 1)

    video_path.write_text(video_text, encoding="utf-8")
    print("Updated HintonVideo.tsx with Ken Burns & Motion Keyframes!")
else:
    print("HintonVideo.tsx already has computeMotion")
