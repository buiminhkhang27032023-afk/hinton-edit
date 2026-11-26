"""Tiến trình chạy nền: phân tích (tạo bản nháp) và xuất video. Hủy được, báo tiến độ từng bước."""
from __future__ import annotations

import json
import threading
import time
import traceback
import uuid
from pathlib import Path
from typing import Callable

from .config import PROJECTS_DIR, load_settings
from .pipeline import pipeline
from .pipeline.render import Cancelled


def new_project_id() -> str:
    return time.strftime("%Y%m%d-%H%M%S") + "-" + uuid.uuid4().hex[:6]


def project_dir(pid: str) -> Path:
    p = (PROJECTS_DIR / pid).resolve()
    if p.parent != PROJECTS_DIR.resolve() or not p.exists():
        raise FileNotFoundError("Không tìm thấy dự án.")
    return p


class Job:
    def __init__(self, pid: str, kind: str, steps: list[tuple[str, str]], weights: dict[str, float],
                 fn: Callable, options: dict):
        self.pid, self.kind, self.fn = pid, kind, fn
        self.options = {**load_settings(), **options}
        self.status = "cho"  # cho | dang_chay | xong | loi | huy
        self.steps = [{"key": k, "label": lbl, "state": "cho", "message": ""} for k, lbl in steps]
        self.weights = weights
        self.progress, self.message, self.error = 0.0, "Đang chờ…", ""
        self.results: list | dict = []
        self._cancel = threading.Event()
        self.started, self.finished = time.time(), None

    def step(self, key: str, message: str, frac: float) -> None:
        order = [s["key"] for s in self.steps]
        idx = order.index(key)
        for i, s in enumerate(self.steps):
            if i < idx:
                s["state"] = "xong"
            elif i == idx:
                s["state"] = "xong" if frac >= 1.0 else "dang_chay"
                s["message"] = message
        done = sum(self.weights[k] for k in order[:idx])
        self.progress = round(min(0.999, done + self.weights[key] * max(0.0, min(frac, 1.0))), 4)
        self.message = message
        self.save()

    def cancel(self) -> None:
        self._cancel.set()

    def to_dict(self) -> dict:
        return {"project": self.pid, "kind": self.kind, "status": self.status, "progress": self.progress,
                "message": self.message, "steps": self.steps, "results": self.results, "error": self.error,
                "elapsed": round((self.finished or time.time()) - self.started, 1)}

    def save(self) -> None:
        try:
            (PROJECTS_DIR / self.pid / f"job_{self.kind}.json").write_text(json.dumps(self.to_dict(), ensure_ascii=False),
                                                                          encoding="utf-8")
        except OSError:
            pass

    def run(self) -> None:
        self.status = "dang_chay"
        try:
            self.results = self.fn(self)
            self.status, self.progress, self.message = "xong", 1.0, "Hoàn tất!"
            for s in self.steps:
                s["state"] = "xong"
        except Cancelled:
            self.status, self.message = "huy", "Đã hủy."
        except Exception as e:
            self.status, self.error, self.message = "loi", str(e), "Có lỗi xảy ra."
            (PROJECTS_DIR / self.pid / f"error_{self.kind}.log").write_text(traceback.format_exc(), encoding="utf-8")
        self.finished = time.time()
        self.save()


JOBS: dict[tuple[str, str], Job] = {}
_lock = threading.Lock()


def _start(job: Job) -> Job:
    with _lock:
        cur = JOBS.get((job.pid, job.kind))
        if cur and cur.status == "dang_chay":
            raise RuntimeError("Dự án đang xử lý, vui lòng chờ.")
        JOBS[(job.pid, job.kind)] = job
    threading.Thread(target=job.run, daemon=True).start()
    return job


def start_analyze(pid: str, options: dict, base_url: str) -> Job:
    w = {"doc": 0.02, "nghe": 0.5, "cat": 0.02, "mat": 0.1, "proxy": 0.3, "nao": 0.06}
    return _start(Job(pid, "analyze", pipeline.ANALYZE_STEPS, w,
                      lambda j: pipeline.analyze(PROJECTS_DIR / pid, pid, j.options, j.step, j._cancel.is_set, base_url),
                      options))


def start_export(pid: str, outputs: list[dict], options: dict, base_url: str) -> Job:
    w = {"chuan_bi": 0.03, "dung": 0.97}
    return _start(Job(pid, "export", pipeline.EXPORT_STEPS, w,
                      lambda j: pipeline.export(PROJECTS_DIR / pid, pid, outputs, j.options, j.step, j._cancel.is_set, base_url),
                      options))


def status(pid: str, kind: str) -> dict | None:
    j = JOBS.get((pid, kind))
    if j:
        return j.to_dict()
    f = PROJECTS_DIR / pid / f"job_{kind}.json"
    if f.exists():
        d = json.loads(f.read_text(encoding="utf-8"))
        if d.get("status") == "dang_chay":  # app đã tắt giữa chừng
            d["status"], d["message"] = "loi", "Tiến trình bị dừng do app đã tắt. Hãy chạy lại."
        return d
    return None
