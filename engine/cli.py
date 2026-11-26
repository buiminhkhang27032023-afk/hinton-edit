"""Chạy Hinton Edit không cần giao diện (test nhanh / Claude Code dùng). Cần app đang chạy (run.py).

Ví dụ:
  python -m engine.cli video.mp4 --template bds_sang_trong --aspect 9:16 --aspect 1:1 --export
"""
from __future__ import annotations

import argparse
import json
import time
import urllib.request

BASE = "http://127.0.0.1:8765"


def call(path: str, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, headers={"Content-Type": "application/json"} if data else {})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


def wait(pid: str, kind: str) -> dict:
    last = ""
    while True:
        s = call(f"/api/projects/{pid}/job/{kind}")
        line = f"[{s.get('progress', 0) * 100:5.1f}%] {s.get('message', '')}"
        if line != last:
            print(line, flush=True)
            last = line
        if s.get("status") in ("xong", "loi", "huy"):
            return s
        time.sleep(1.5)


def main() -> int:
    ap = argparse.ArgumentParser(description="Hinton Edit — dựng video từ dòng lệnh")
    ap.add_argument("video")
    ap.add_argument("--template", default="dao_tao_nang_dong")
    ap.add_argument("--aspect", action="append", help="goc | 9:16 | 16:9 | 1:1 | 4:5 | 3:4")
    ap.add_argument("--fill", default="crop", choices=["crop", "fit_blur", "fit_color"])
    ap.add_argument("--export", action="store_true", help="Xuất luôn sau khi có bản nháp")
    a = ap.parse_args()
    outs = [{"aspect": x, "fill": a.fill} for x in (a.aspect or ["goc"])]
    r = call("/api/open-local", {"path": a.video})
    pid = r["project"]
    print("Dự án:", pid)
    call(f"/api/projects/{pid}/analyze", {"template": a.template, "outputs": outs})
    s = wait(pid, "analyze")
    if s["status"] != "xong":
        print("Lỗi:", s.get("error"))
        return 1
    print(f"Bản nháp: {BASE}/?p={pid}")
    if a.export:
        call(f"/api/projects/{pid}/export", {"outputs": outs})
        s = wait(pid, "export")
        for o in s.get("results", []):
            print(" ->", o["file"], f"{o['width']}x{o['height']}", f"{o['size_mb']} MB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
