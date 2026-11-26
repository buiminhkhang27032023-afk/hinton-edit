import React from "react";
import { Composition } from "remotion";
import { HintonVideo, durationFrames } from "../composition/HintonVideo";
import type { CompProps } from "../composition/types";

const empty: CompProps = {
  plan: {
    version: 2, template: "toi_gian", preset: "clean_abdaal",
    source: { url: "", proxy_url: "", voice_url: "", width: 1080, height: 1920, fps: 30, duration: 1 },
    outputs: [], framing: { centers: [], manual: [] }, cut_zoom: { enabled: false, level: 1 }, lut: "none",
    words: [], cuts: [], subtitles: { enabled: true, style: "highlight_word", color: "#fff", accent: "#C55A11", size: 1, y: 0.72 },
    hook: null, emphasis_text: [], video_effects: [], images: [], transitions: [], sfx: [],
    music: { enabled: false, track: null, volume: 0.4, ducking: true },
  },
  width: 1080, height: 1920, fill: "crop", fps: 30, base: "", useSource: true, editor: false,
};

export const Root: React.FC = () => (
  <Composition
    id="Hinton"
    component={HintonVideo as any}
    defaultProps={empty as any}
    durationInFrames={30}
    fps={30}
    width={1080}
    height={1920}
    calculateMetadata={({ props }: any) => ({
      durationInFrames: durationFrames(props.plan, props.fps),
      fps: props.fps, width: props.width, height: props.height,
    })}
  />
);
