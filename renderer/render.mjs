// Dựng file video cuối bằng Remotion. Engine gọi: node render.mjs <job.json>
// In ra "PROGRESS <0..1>" để engine báo tiến độ.
import { renderMedia, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import os from "node:os";

const job = JSON.parse(fs.readFileSync(process.argv[2], "utf-8"));
const inputProps = job.props;
const opts = { serveUrl: job.serveUrl, id: "Hinton", inputProps, logLevel: "error" };
if (job.browser) opts.browserExecutable = job.browser;
const chromiumOptions = { gl: process.platform === "win32" ? "angle" : "swangle" };
try {
  const composition = await selectComposition({ ...opts, chromiumOptions, timeoutInMilliseconds: 120000 });
  let last = -1;
  await renderMedia({
    ...opts,
    composition,
    codec: "h264",
    audioCodec: "aac",
    crf: 18,
    pixelFormat: "yuv420p",
    outputLocation: job.out,
    chromiumOptions,
    timeoutInMilliseconds: 120000,
    concurrency: job.concurrency || Math.max(1, Math.min(8, Math.floor(os.cpus().length / 2))),
    onProgress: ({ progress }) => {
      const p = Math.floor(progress * 100);
      if (p !== last) { last = p; console.log(`PROGRESS ${progress.toFixed(3)}`); }
    },
  });
  console.log("DONE");
} catch (e) {
  console.error("ERROR", e?.message || e);
  process.exit(1);
}
