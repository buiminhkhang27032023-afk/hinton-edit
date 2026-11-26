// Tải trình duyệt dựng hình (chrome-headless-shell) cho Remotion — chạy 1 lần lúc cài
import { ensureBrowser } from "@remotion/renderer";
await ensureBrowser({ onBrowserDownload: () => { console.log("Đang tải trình duyệt dựng hình…"); return { onProgress: ({ percent }) => process.stdout.write(`\r${Math.round(percent * 100)}%`) }; } });
console.log("\nOK");
