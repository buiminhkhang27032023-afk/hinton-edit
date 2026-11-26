// Đóng gói composition Remotion thành thư mục tĩnh renderer/bundle (chạy lúc build, không cần trên máy người dùng)
import { bundle } from "@remotion/bundler";
import path from "node:path";
import fs from "node:fs";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const out = path.join(root, "bundle");
fs.rmSync(out, { recursive: true, force: true });
await bundle({ entryPoint: path.join(root, "src/remotion/index.ts"), outDir: out,
  webpackOverride: (c) => ({ ...c, devtool: false }), // không tạo .map (bản xuất không cần, nhẹ hơn)
  onProgress: (p) => process.stdout.write(`\rBundle ${p}%`) });
console.log("\nOK ->", out);
