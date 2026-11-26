"""API cục bộ (127.0.0.1) cho giao diện Hinton Edit và MCP server."""
from __future__ import annotations

import json
import logging
import os
import platform
import shutil
import subprocess
import time
from pathlib import Path

logger = logging.getLogger("hinton.api")

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import aiedit, catalog, jobs, preview
from . import plan as P
from .config import ASSETS_DIR, FONTS_DIR, PROJECTS_DIR, ROOT, ffmpeg_bin, load_settings, save_settings
from .pipeline.probe import probe

app = FastAPI(title="Hinton Edit", version="0.8.7")  # đổi cùng APP_BUILD trong renderer/src/app/api.ts
# Bộ dựng Remotion chạy ở cổng khác cần đọc font/ảnh/âm thanh từ engine -> cho phép CORS (chỉ nghe 127.0.0.1)
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"])
UI_DIST = ROOT / "renderer" / "dist"
app.mount("/fonts", StaticFiles(directory=str(FONTS_DIR)), name="fonts")
app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")
if (UI_DIST / "ui").exists():
    app.mount("/ui", StaticFiles(directory=str(UI_DIST / "ui")), name="ui")

VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".avi", ".webm", ".mts", ".3gp"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
PENDING_EXPORT: dict[str, dict] = {}


def base_url(req: Request | None = None) -> str:
    port = os.environ.get("HINTON_PORT", "8765")
    return f"http://127.0.0.1:{port}"


def pdir(pid: str) -> Path:
    try:
        return jobs.project_dir(pid)
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))


def get_plan(pid: str) -> dict:
    plan = P.load_plan(pdir(pid))
    if not plan:
        raise HTTPException(404, "Chưa có bản nháp — hãy bấm Dựng.")
    return plan


def store_plan(pid: str, plan: dict) -> dict:
    plan["rev"] = int(plan.get("rev", 0)) + 1
    plan["updated"] = time.time()
    P.save_plan(pdir(pid), plan)
    try:
        preview.request(pid, plan)  # dựng lại bản xem liền mạch nếu đoạn cắt đổi
    except Exception:
        pass
    return plan


@app.get("/", response_class=HTMLResponse)
def index():
    f = UI_DIST / "index.html"
    if not f.exists():
        return HTMLResponse("<h2>Thiếu giao diện (renderer/dist). Hãy chạy lại bộ cài.</h2>", 500)
    # không cho trình duyệt giữ bản cũ của trang gốc (file js/css đã có mã băm trong tên nên không cần)
    return HTMLResponse(f.read_text(encoding="utf-8"), headers={"Cache-Control": "no-store"})


@app.get("/media/{pid}/{path:path}")
def media(pid: str, path: str):
    base = pdir(pid)
    f = (base / path).resolve()
    if base not in f.parents or not f.is_file():
        raise HTTPException(404, "Không có file.")
    return FileResponse(f)


@app.get("/api/health")
def health():
    from .pipeline import pipeline
    return {"ok": True, "ffmpeg": bool(ffmpeg_bin()), "node": bool(pipeline.node_bin()),
            "renderer": (ROOT / "renderer" / "bundle" / "index.html").exists(), "version": app.version}


@app.get("/api/catalog")
def get_catalog():
    return catalog.catalog()


@app.get("/api/settings")
def get_settings():
    s = load_settings()
    for k in ("pexels_key", "pixabay_key", "freesound_key", "gemini_key", "openai_key", "anthropic_key", "muse_key"):
        s[k + "_set"] = bool(s.get(k))
        s[k] = ""  # không trả key về giao diện
    return s


@app.post("/api/settings")
def set_settings(data: dict):
    data = {k: (v.strip() if isinstance(v, str) else v) for k, v in data.items()}
    data = {k: v for k, v in data.items() if not (k.endswith("_key") and v == "")}
    save_settings(data)
    return get_settings()


# ------------------------------------------------------------------ dự án
@app.get("/api/projects")
def list_projects():
    out = []
    for d in sorted(PROJECTS_DIR.iterdir(), reverse=True):
        if not d.is_dir() or not (d / "project.json").exists():
            continue
        meta = json.loads((d / "project.json").read_text(encoding="utf-8"))
        out.append({"project": d.name, "name": meta.get("name"), "info": meta.get("info"),
                    "has_plan": (d / "plan.json").exists(), "thumb": f"/media/{d.name}/thumb.jpg" if (d / "thumb.jpg").exists() else None})
    return out[:200]


@app.delete("/api/projects/{pid}")
def delete_project(pid: str):
    """Xóa dự án = chuyển vào projects/_da_xoa (khôi phục được bằng cách chép thư mục trở lại)."""
    d = pdir(pid)
    for kind in ("analyze", "export"):
        try:
            if jobs.status(pid, kind).get("status") == "dang_chay":
                raise HTTPException(409, "Dự án đang dựng/xuất — chờ xong hoặc bấm Hủy rồi mới xóa.")
        except HTTPException:
            raise
        except Exception:
            pass
    trash = PROJECTS_DIR / "_da_xoa"
    trash.mkdir(exist_ok=True)
    try:
        shutil.move(str(d), str(trash / d.name))
    except Exception as e:  # noqa: BLE001  (Windows: file đang mở)
        raise HTTPException(409, f"Chưa xóa được (file đang được dùng). Đóng dự án/trình phát rồi thử lại. ({str(e)[:120]})")
    return {"ok": True}


AUDIO_EXT = {".mp3", ".m4a", ".wav", ".aac", ".ogg", ".opus", ".flac", ".wma"}


@app.post("/api/upload")
async def upload(file: UploadFile = File(...)):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in VIDEO_EXT | AUDIO_EXT:
        raise HTTPException(400, f"Định dạng {ext or '?'} chưa hỗ trợ. Hãy dùng video MP4, MOV, MKV… hoặc ghi âm MP3, M4A, WAV…")
    pid = jobs.new_project_id()
    d = PROJECTS_DIR / pid
    d.mkdir(parents=True)
    dest = d / (f"voice_input{ext}" if ext in AUDIO_EXT else f"source{ext}")
    try:
        with dest.open("wb") as fh:
            while chunk := await file.read(8 * 1024 * 1024):
                fh.write(chunk)
    except Exception as e:
        shutil.rmtree(d, ignore_errors=True)
        raise HTTPException(500, f"Lỗi lưu file tải lên (vui lòng kiểm tra dung lượng ổ đĩa): {e}")

    if ext in AUDIO_EXT:
        try:
            dest = _voice_to_source(dest)
        except Exception as e:
            shutil.rmtree(d, ignore_errors=True)
            raise e
    return _register(pid, dest, file.filename or dest.name, voice_only=ext in AUDIO_EXT)


def _voice_to_source(audio: Path) -> Path:
    """Chế độ GIỌNG ĐỌC + HÌNH MINH HỌA: chỉ có file ghi âm -> tạo video nền tối dọc 1080×1920 đúng độ dài, chứa tiếng
    đó, để đi qua toàn bộ quy trình như video thường (nghe chữ, cắt, phụ đề, nhạc). Hình do bản nháp phủ kín (voice_only)."""
    dest = audio.with_name("source.mp4")
    r = subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x0d0d10:s=1080x1920:r=30",
                        "-i", str(audio), "-map", "0:v", "-map", "1:a", "-shortest", "-c:v", "libx264", "-preset", "ultrafast",
                        "-tune", "stillimage", "-crf", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", str(dest)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=1800)
    if r.returncode != 0 or not dest.exists():
        shutil.rmtree(audio.parent, ignore_errors=True)
        raise HTTPException(400, "Không đọc được file ghi âm: " + (r.stderr or "")[-200:])
    return dest


def _register(pid: str, dest: Path, name: str, voice_only: bool = False) -> dict:
    d = dest.parent
    try:
        info = probe(str(dest))
    except Exception as e:
        shutil.rmtree(d, ignore_errors=True)
        raise HTTPException(400, str(e))
    meta = {"name": name, "info": info.to_dict(), **({"voice_only": True} if voice_only else {})}
    (d / "project.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    try:
        subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-ss", str(min(1.0, info.duration / 3)), "-i", str(dest),
                        "-frames:v", "1", "-vf", "scale=360:-2", str(d / "thumb.jpg")], timeout=30)
    except Exception:
        pass
    return {"project": pid, **meta}


class OpenPath(BaseModel):
    path: str


@app.post("/api/open-local")
def open_local(req: OpenPath):
    """Cho MCP: mở dự án từ file video trên máy (mo_du_an)."""
    src = Path(req.path)
    ext = src.suffix.lower()
    if not src.is_file() or ext not in VIDEO_EXT | AUDIO_EXT:
        raise HTTPException(400, "Không thấy file video / ghi âm.")
    pid = jobs.new_project_id()
    d = PROJECTS_DIR / pid
    d.mkdir(parents=True)
    dest = d / (f"voice_input{ext}" if ext in AUDIO_EXT else f"source{ext}")
    shutil.copy2(src, dest)
    if ext in AUDIO_EXT:
        dest = _voice_to_source(dest)
    return _register(pid, dest, src.name, voice_only=ext in AUDIO_EXT)


class AnalyzeReq(BaseModel):
    template: str = "dao_tao_nang_dong"
    preset: str | None = None
    outputs: list[dict] = [{"aspect": "goc", "fill": "crop"}]
    mode: str = "auto"
    options: dict = {}


@app.post("/api/projects/{pid}/analyze")
def analyze(pid: str, req: AnalyzeReq):
    pdir(pid)
    opts = {**req.options, "template": req.template, "preset": req.preset, "outputs": req.outputs, "mode": req.mode}
    try:
        return jobs.start_analyze(pid, opts, base_url()).to_dict()
    except RuntimeError as e:
        raise HTTPException(409, str(e))


@app.get("/api/projects/{pid}/job/{kind}")
def job_status(pid: str, kind: str):
    pdir(pid)
    return jobs.status(pid, kind) or {"project": pid, "kind": kind, "status": "chua"}


@app.post("/api/projects/{pid}/cancel/{kind}")
def cancel(pid: str, kind: str):
    j = jobs.JOBS.get((pid, kind))
    if j:
        j.cancel()
    return {"ok": True}


@app.get("/api/projects/{pid}")
def project(pid: str):
    d = pdir(pid)
    meta = json.loads((d / "project.json").read_text(encoding="utf-8"))
    return {"project": pid, **meta, "has_plan": (d / "plan.json").exists(),
            "pending_export": PENDING_EXPORT.get(pid)}


# ------------------------------------------------------------------ bản nháp (plan)
@app.get("/api/projects/{pid}/plan")
def read_plan(pid: str):
    plan = get_plan(pid)
    if not plan.get("sfx_detached"):  # bản nháp cũ: tách âm thanh khỏi hiệu ứng thành khối SFX riêng
        P.detach_sfx(plan)
        plan = store_plan(pid, plan)
    # Tự động chèn cảnh hoạt ảnh chuẩn cho mọi phong cách nếu chưa đủ ít nhất 5 cảnh
    scenes_in_plan = [it for it in plan.get("emphasis_text", []) if str(it.get("effect", "")).startswith("scene_")]
    if len(scenes_in_plan) < 5:
        try:
            from .autoscene import generate_auto_scene
            generate_auto_scene(plan)
            plan = store_plan(pid, plan)
        except Exception:
            pass
    return plan


@app.get("/api/projects/{pid}/plan/rev")
def plan_rev(pid: str):
    plan = get_plan(pid)
    return {"rev": plan.get("rev", 0), "updated": plan.get("updated", 0), "pending_export": PENDING_EXPORT.get(pid),
            "preview": preview.request(pid, plan)}


@app.put("/api/projects/{pid}/plan")
def write_plan(pid: str, plan: dict):
    cur = get_plan(pid)
    # Luôn tự động đồng bộ số rev cao nhất để không bao giờ gây lỗi xung đột 409 cho người dùng
    cur_rev = cur.get("rev", 0)
    req_rev = plan.get("rev")
    try:
        plan["rev"] = max(cur_rev, int(req_rev) if req_rev is not None else 0)
    except Exception:
        plan["rev"] = cur_rev
    try:
        P.validate(plan)
    except P.PlanError as e:
        raise HTTPException(400, str(e))
    return store_plan(pid, plan)


class PatchReq(BaseModel):
    ops: list[dict]
    force: bool = False
    label: str | None = None


@app.post("/api/projects/{pid}/patch")
def patch_plan(pid: str, req: PatchReq):
    plan = get_plan(pid)
    ops = P.check_locks(plan, req.ops, req.force)
    skipped = len(req.ops) - len(ops)
    try:
        new = P.validate(P.apply_patch(plan, ops))
    except Exception as e:
        raise HTTPException(400, f"Bản vá không hợp lệ: {e}")
    new["last_ai"] = {"label": req.label or "Claude sửa", "ops": ops, "time": time.time()}
    store_plan(pid, new)
    return {"ok": True, "rev": new["rev"], "skipped_locked": skipped, "duration": P.cut_duration(new)}


class AiReq(BaseModel):
    message: str
    selected: str | None = None
    playhead: float | None = None


@app.post("/api/projects/{pid}/ai")
def ai(pid: str, req: AiReq):
    plan = get_plan(pid)
    return aiedit.edit(plan, req.message, req.selected, req.playhead)


# ------------------------------------------------------------------ phiên bản
@app.get("/api/projects/{pid}/versions")
def versions(pid: str):
    d = pdir(pid) / "versions"
    out = []
    if d.exists():
        for f in sorted(d.glob("*.json")):
            v = json.loads(f.read_text(encoding="utf-8"))
            out.append({"id": f.stem, "name": v.get("name"), "time": v.get("time")})
    return out


class VersionReq(BaseModel):
    name: str | None = None


@app.post("/api/projects/{pid}/versions")
def save_version(pid: str, req: VersionReq):
    plan = get_plan(pid)
    d = pdir(pid) / "versions"
    d.mkdir(exist_ok=True)
    n = len(list(d.glob("*.json"))) + 1
    name = req.name or f"Nháp {n}"
    (d / f"{n:03d}.json").write_text(json.dumps({"name": name, "time": time.time(), "plan": plan}, ensure_ascii=False), encoding="utf-8")
    return {"id": f"{n:03d}", "name": name}


@app.post("/api/projects/{pid}/versions/{vid}/restore")
def restore_version(pid: str, vid: str):
    f = pdir(pid) / "versions" / f"{vid}.json"
    if not f.exists():
        raise HTTPException(404, "Không có phiên bản này.")
    cur = get_plan(pid)
    plan = json.loads(f.read_text(encoding="utf-8"))["plan"]
    plan["rev"] = cur.get("rev", 0)
    return store_plan(pid, plan)


# ------------------------------------------------------------------ ảnh / âm thanh
@app.post("/api/projects/{pid}/images")
async def upload_image(pid: str, file: UploadFile = File(...), auto_cutout: bool = False):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in IMAGE_EXT:
        raise HTTPException(400, "Chỉ nhận ảnh JPG, PNG, WEBP, GIF.")
    d = pdir(pid) / "images"
    d.mkdir(exist_ok=True)
    stem = Path(file.filename).stem[:40] or "anh"
    f, i = d / f"{stem}{ext}", 0
    while f.exists():
        i += 1
        f = d / f"{stem}_{i}{ext}"
    f.write_bytes(await file.read())

    if auto_cutout:
        from .pipeline.matting import remove_background
        out_name = f"{f.stem}_cutout.png"
        out_path = d / out_name
        try:
            remove_background(f, out_path)
            return {"url": f"/media/{pid}/images/{out_name}", "name": out_name, "is_cutout": True}
        except Exception as e:
            logger.error("Auto cutout failed on upload: %s", e)
            return {"url": f"/media/{pid}/images/{f.name}", "name": f.name}

    return {"url": f"/media/{pid}/images/{f.name}", "name": f.name}


class UrlReq(BaseModel):
    url: str
    name: str | None = None


@app.post("/api/projects/{pid}/images/cutout-file")
def image_file_cutout(pid: str, req: UrlReq):
    """Xóa nền trực tiếp một file ảnh trong thư viện dự án bằng AI Offline."""
    from .pipeline.matting import remove_background
    url = req.url
    filename = Path(url).name
    candidates = [
        pdir(pid) / "images" / filename,
        pdir(pid) / filename,
        ROOT / url.lstrip("/"),
        Path(url),
    ]
    img_path = None
    for c in candidates:
        if c.exists() and c.is_file():
            img_path = c
            break
    if not img_path:
        raise HTTPException(404, f"Không tìm thấy file ảnh: {filename}")

    clean_stem = img_path.stem.replace("_cutout", "")
    out_name = f"{clean_stem}_cutout.png"
    out_path = pdir(pid) / "images" / out_name
    remove_background(img_path, out_path)
    return {"url": f"/media/{pid}/images/{out_name}", "name": out_name}


@app.post("/api/projects/{pid}/images/from-url")
def image_from_url(pid: str, req: UrlReq):
    from gateway.media import stock
    d = pdir(pid) / "images"
    src = Path(req.url)
    if src.is_file() and src.suffix.lower() in IMAGE_EXT:  # file trên máy (vd: ảnh Claude vừa tạo)
        d.mkdir(exist_ok=True)
        dest = d / src.name
        if src.resolve() != dest.resolve():
            try:
                shutil.copy2(src, dest)
            except Exception:
                pass
        return {"url": f"/media/{pid}/images/{dest.name}", "name": dest.name}
    if not req.url.startswith(("http://", "https://")):
        raise HTTPException(400, "Đường dẫn ảnh không hợp lệ.")
    try:
        name = stock.download(req.url, d, req.name or "anh")
    except Exception as e:
        raise HTTPException(400, f"Không tải được ảnh: {e}")
    return {"url": f"/media/{pid}/images/{name}", "name": name}


@app.get("/api/projects/{pid}/image-prompts")
def image_prompts(pid: str, all: bool = False):
    """Chỗ chèn ảnh + câu mô tả để vẽ (Antigravity/Nano Banana qua MCP, hoặc người dùng tự tạo trên Google Flow)."""
    from . import imageprompt as IP
    return {"slots": IP.slots(get_plan(pid), only_needed=not all)}


@app.get("/api/projects/{pid}/images")
def list_images(pid: str):
    d = pdir(pid) / "images"
    if not d.exists():
        return []
    return [
        {"url": f"/media/{pid}/images/{f.name}", "name": f.name}
        for f in sorted(d.iterdir())
        if f.is_file() and f.suffix.lower() in IMAGE_EXT and not f.name.endswith(".view.jpg")
    ]


@app.delete("/api/projects/{pid}/images/{filename}")
def delete_image(pid: str, filename: str):
    f = pdir(pid) / "images" / filename
    if f.is_file():
        f.unlink(missing_ok=True)
        (f.parent / f"{f.stem}.view.jpg").unlink(missing_ok=True)
        return {"ok": True}
    raise HTTPException(404, "Không tìm thấy file ảnh.")


@app.get("/api/stock")
def stock_search(q: str, orientation: str | None = None, per: int = 24, page: int = 1):
    from gateway.media import stock
    return stock.search_stock(q, orientation, per=per, page=page)


@app.get("/api/sfx-search")
def sfx_search(q: str):
    from gateway.media import stock
    return stock.search_sfx(q)


@app.get("/api/projects/{pid}/frame")
def frame(pid: str, t: float, w: int = 480):
    d = pdir(pid)
    from .pipeline.pipeline import source_file
    out = subprocess.run([ffmpeg_bin(), "-v", "error", "-ss", f"{max(0.0, t):.3f}", "-i", str(source_file(d)), "-frames:v", "1",
                          "-vf", f"scale={min(max(w, 120), 1280)}:-2", "-f", "image2", "-c:v", "mjpeg", "-"], capture_output=True, timeout=30)
    if out.returncode != 0 or not out.stdout:
        raise HTTPException(400, "Không lấy được khung hình.")
    return Response(out.stdout, media_type="image/jpeg")


# ------------------------------------------------------------------ xuất
class ExportReq(BaseModel):
    outputs: list[dict]
    options: dict = {}


@app.post("/api/projects/{pid}/export")
def export(pid: str, req: ExportReq):
    plan = get_plan(pid)
    if not req.outputs:
        raise HTTPException(400, "Chọn ít nhất 1 kích thước.")
    PENDING_EXPORT.pop(pid, None)
    try:
        from engine import aicaption
        aicaption.export_caption_file(pdir(pid), plan)
    except Exception:
        pass
    try:
        return jobs.start_export(pid, req.outputs, req.options, base_url()).to_dict()
    except RuntimeError as e:
        raise HTTPException(409, str(e))


@app.post("/api/projects/{pid}/export-request")
def export_request(pid: str, req: ExportReq):
    """AI agent xin xuất video — chờ người dùng bấm xác nhận trong app (6.7)."""
    get_plan(pid)
    PENDING_EXPORT[pid] = {"outputs": req.outputs, "time": time.time()}
    return {"ok": True, "message": "Đã gửi yêu cầu xuất. Người dùng cần bấm Đồng ý trong app Hinton Edit."}


@app.post("/api/projects/{pid}/export-request/dismiss")
def export_dismiss(pid: str):
    PENDING_EXPORT.pop(pid, None)
    return {"ok": True}


@app.get("/api/projects/{pid}/outputs")
def outputs(pid: str):
    d = pdir(pid) / "output"
    if not d.exists():
        return []
    # Nếu có video đã xuất nhưng chưa có file bài viết, tự tạo luôn
    cap_file = d / "bai_viet_dang_mang_xa_hoi.txt"
    if any(d.glob("*.mp4")) and not cap_file.exists():
        try:
            from engine import aicaption
            aicaption.export_caption_file(pdir(pid), get_plan(pid))
        except Exception:
            pass
    from . import muse
    muse_uploads = muse.get_project_uploads(pdir(pid))
    return [{"file": f.name, "url": f"/media/{pid}/output/{f.name}", "size_mb": round(f.stat().st_size / 1e6, 1),
             "time": f.stat().st_mtime, "muse": muse_uploads.get(f.name)} for f in sorted(d.glob("*.mp4"), key=lambda x: -x.stat().st_mtime)]


@app.get("/api/projects/{pid}/download/{name}")
def download(pid: str, name: str):
    f = (pdir(pid) / "output" / name).resolve()
    if f.parent.name != "output" or not f.exists():
        raise HTTPException(404, "Không có file.")
    media_type = "text/plain; charset=utf-8" if name.endswith(".txt") else "video/mp4"
    return FileResponse(f, media_type=media_type, filename=name)




# ------------------------------------------------------------------ Muse.ai (Skiv.com)
class MuseTestReq(BaseModel):
    key: str = ""

@app.post("/api/muse/test")
def test_muse(req: MuseTestReq = None):
    """Kiểm tra API key Muse.ai hoặc Meta Muse API."""
    from . import muse
    from .config import load_settings
    key = (req.key if req and req.key else (load_settings().get("muse_key") or "")).strip()
    if key.startswith("LLM_"):
        # Đây là Meta Model API Key (dev.meta.ai)
        import urllib.request, json
        try:
            req_m = urllib.request.Request("https://api.meta.ai/v1/models", headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
            with urllib.request.urlopen(req_m, timeout=10) as r:
                if r.status == 200:
                    return {"ok": True, "message": "Đã kết nối thành công Meta Muse API (Muse Spark / Muse Wonder)!"}
        except Exception as e:
            return {"ok": False, "error": f"Lỗi kết nối Meta Muse API: {e}"}
    return muse.test_connection(key)


@app.post("/api/projects/{pid}/outputs/{filename}/upload-muse")
def upload_to_muse(pid: str, filename: str):
    """Upload một video đã xuất lên Muse.ai để lưu trữ và lấy mã nhúng."""
    from . import muse
    out_dir = pdir(pid) / "output"
    video_path = out_dir / filename
    if not video_path.exists():
        raise HTTPException(404, f"Không tìm thấy file {filename}")

    plan = get_plan(pid)
    title = plan.get("title") or filename.replace("hinton_", "").replace(".mp4", "")

    try:
        info = muse.upload_video(video_path, title=title)
        muse.save_project_upload(pdir(pid), filename, info)
        return {"ok": True, "info": info}
    except Exception as e:
        raise HTTPException(400, str(e))


@app.post("/api/projects/{pid}/open-folder")
def open_folder(pid: str):
    folder = pdir(pid) / "output"
    folder.mkdir(exist_ok=True)
    try:
        if platform.system() == "Windows":
            os.startfile(str(folder))  # type: ignore[attr-defined]
        elif platform.system() == "Darwin":
            subprocess.Popen(["open", str(folder)])
        else:
            subprocess.Popen(["xdg-open", str(folder)])
    except Exception as e:
        raise HTTPException(500, f"Không mở được thư mục: {e}")
    return {"ok": True, "path": str(folder)}


# ================================================================ PHONG CÁCH CỦA TÔI (học từ video mẫu)
from . import styles as ST  # noqa: E402
from .config import STYLES_DIR  # noqa: E402


def _st(fn, *a, **kw):
    try:
        return fn(*a, **kw)
    except KeyError:
        raise HTTPException(404, "Không tìm thấy phong cách.")
    except ValueError as e:
        raise HTTPException(400, str(e))


class StyleReq(BaseModel):
    name: str = "Phong cách mới"
    desc: str = ""
    base_template: str = "dao_tao_nang_dong"


class StyleUpdate(BaseModel):
    name: str | None = None
    desc: str | None = None
    notes: str | None = None
    base_template: str | None = None
    params: dict | None = None
    reset_params: bool = False


class RefReq(BaseModel):
    url: str


@app.get("/api/styles")
def styles_list():
    return ST.list_styles()


@app.post("/api/styles")
def styles_create(req: StyleReq):
    return ST.public(ST.create(req.name, req.desc, req.base_template))


@app.get("/api/styles/{sid}")
def styles_get(sid: str):
    return ST.public(_st(ST.load, sid))


@app.put("/api/styles/{sid}")
def styles_update(sid: str, req: StyleUpdate):
    return ST.public(_st(ST.update, sid, req.model_dump()))


@app.delete("/api/styles/{sid}")
def styles_delete(sid: str):
    _st(ST.delete, sid)
    return {"ok": True}


@app.post("/api/styles/{sid}/refs")
def styles_add_link(sid: str, req: RefReq):
    _st(ST.add_ref, sid, url=req.url)
    return ST.public(ST.load(sid))


@app.post("/api/styles/{sid}/refs/upload")
async def styles_add_file(sid: str, file: UploadFile = File(...)):
    data = await file.read()
    _st(ST.add_ref, sid, upload=(file.filename or "video.mp4", data))
    return ST.public(ST.load(sid))


@app.delete("/api/styles/{sid}/refs/{rid}")
def styles_remove_ref(sid: str, rid: str):
    return ST.public(_st(ST.remove_ref, sid, rid))


@app.post("/api/styles/{sid}/learn")
def styles_learn(sid: str):
    return _st(ST.start_learn, sid)


@app.get("/api/styles/{sid}/skill.md")
def styles_skill(sid: str, download: int = 0):
    st = _st(ST.load, sid)
    if not st.get("params"):
        raise HTTPException(400, "Phong cách chưa học xong.")
    txt = ST.skill_md(st)
    headers = {"Content-Disposition": f'attachment; filename="SKILL_{sid}.md"'} if download else {}
    return Response(txt, media_type="text/markdown; charset=utf-8", headers=headers)


@app.get("/style-media/{sid}/{path:path}")
def style_media(sid: str, path: str):
    base = _st(ST.sdir, sid).resolve()
    f = (base / path).resolve()
    if base not in f.parents or not f.is_file():
        raise HTTPException(404)
    return FileResponse(f)


# ================================================================ NHẠC CỦA BẠN
@app.post("/api/music/upload")
async def music_upload(file: UploadFile = File(...)):
    import re as _re
    import tempfile
    name = Path(file.filename or "nhac").stem
    safe = _re.sub(r"[^A-Za-z0-9_-]+", "_", ST._ascii(name)).strip("_")[:50] or "nhac"
    out_dir = ASSETS_DIR / "music" / "cua_toi"
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{safe}.mp3"
    n = 2
    while out.exists():
        out = out_dir / f"{safe}_{n}.mp3"
        n += 1
    with tempfile.NamedTemporaryFile(delete=False, suffix=Path(file.filename or "a.mp3").suffix) as tf:
        tf.write(await file.read())
    try:
        r = subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-i", tf.name, "-vn", "-af", "loudnorm=I=-12:TP=-1:LRA=11,aresample=44100",
                            "-c:a", "libmp3lame", "-b:a", "192k", str(out)], capture_output=True, text=True, encoding="utf-8", errors="replace")
    finally:
        os.unlink(tf.name)
    if r.returncode != 0 or not out.exists():
        raise HTTPException(400, "Không đọc được file nhạc: " + r.stderr.strip()[-200:])
    return {"track": f"cua_toi/{out.name}", "mood": "cua_toi", "name": out.stem.replace("_", " ")}


# ================================================================ AI ĐỌC HIỂU TRÊN MÁY (Ollama) — cài bằng 1 nút
from . import ollama_setup as OS_  # noqa: E402


@app.get("/api/ollama")
def ollama_status():
    return OS_.status()


@app.get("/api/ai_links")
def ai_links():
    """Trạng thái kết nối MCP (không cần key) với Claude Desktop / Gemini CLI / Antigravity / Codex / Copilot."""
    from . import ai_links as AL
    return AL.status()


@app.post("/api/ai_links/{client}")
def ai_link(client: str):
    """Người dùng bấm 'Nối' -> thêm mục hinton-edit vào cấu hình AI đó (sao lưu .bak trước)."""
    from . import ai_links as AL
    if client not in AL.CLIENTS:
        raise HTTPException(404, "Không rõ AI")
    try:
        return AL.link(client)
    except Exception as e:
        return {"ok": False, "error": str(e)}


@app.get("/api/brain")
def brain_now():
    """Bộ não đang dùng khi bấm Dựng (theo Cài đặt › Liên kết AI) — hiện ở màn hình chính."""
    from gateway.brain import ollama
    try:
        return {"label": ollama.label()}
    except Exception:
        return {"label": "luật có sẵn"}


@app.post("/api/brain/test")
def brain_test():
    from gateway.brain import ollama
    return ollama.test()


@app.post("/api/ollama/install")
def ollama_install():
    return OS_.start()


# ================================================================ KHỞI ĐỘNG LẠI SAU CẬP NHẬT
@app.post("/api/restart")
def restart():
    """Mở engine mới (cửa sổ đen mới) rồi tắt engine cũ — giao diện tự tải lại khi engine mới sẵn sàng."""
    import sys as _sys
    import threading as _th
    flags = 0x00000010 if _sys.platform == "win32" else 0  # CREATE_NEW_CONSOLE
    venv_py = ROOT / ".venv" / ("Scripts/python.exe" if _sys.platform == "win32" else "bin/python")
    py = str(venv_py) if venv_py.exists() else _sys.executable
    subprocess.Popen([py, str(ROOT / "run.py"), "--no-browser", "--wait-port"], cwd=str(ROOT), creationflags=flags)
    _th.Timer(0.8, lambda: os._exit(0)).start()
    return {"ok": True}




# ================================================================ ÂM THANH CỦA TÔI (mỗi file 1 mục riêng, dùng cho mọi dự án)
USER_SFX = ASSETS_DIR / "sfx" / "_cua_toi.json"


def _user_sfx_load() -> dict:
    try:
        return json.loads(USER_SFX.read_text(encoding="utf-8")) if USER_SFX.exists() else {}
    except Exception:
        return {}


@app.post("/api/sfx/import")
async def sfx_import(files: list[UploadFile] = File(...)):
    """Nhập nhiều file âm thanh (hoặc video: chỉ lấy tiếng). Mỗi file thành 1 âm thanh riêng, giữ tên file."""
    import re as _re
    import tempfile
    manifest = _user_sfx_load()
    added, failed = [], []
    for file in files:
        name = Path(file.filename or "am_thanh").stem
        base = "u_" + (_re.sub(r"[^a-z0-9_]+", "_", ST._ascii(name).lower()).strip("_")[:40] or "am_thanh")
        code, n = base, 2
        while (ASSETS_DIR / "sfx" / code).exists():
            code, n = f"{base}_{n}", n + 1
        out_dir = ASSETS_DIR / "sfx" / code
        out_dir.mkdir(parents=True)
        out = out_dir / "sound.mp3"
        with tempfile.NamedTemporaryFile(delete=False, suffix=Path(file.filename or "a.mp3").suffix) as tf:
            tf.write(await file.read())
        try:
            af = "silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:15,loudnorm=I=-16:TP=-1,aresample=44100"
            r = subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-i", tf.name, "-vn", "-af", af, "-c:a", "libmp3lame", "-b:a", "192k", str(out)],
                               capture_output=True, text=True, encoding="utf-8", errors="replace")
        finally:
            os.unlink(tf.name)
        if r.returncode != 0 or not out.exists() or out.stat().st_size < 1000:
            shutil.rmtree(out_dir, ignore_errors=True)
            failed.append(file.filename)
            continue
        manifest[code] = {"name": name, "added": time.time()}
        added.append({"code": code, "name": name})
    USER_SFX.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    return {"added": added, "failed": failed}


@app.post("/api/sfx/upload")
async def sfx_upload_one(file: UploadFile = File(...)):
    r = await sfx_import([file])
    if not r["added"]:
        raise HTTPException(400, "Không lấy được âm thanh từ file này (file video không có tiếng?).")
    return r["added"][0]


class SfxRename(BaseModel):
    name: str


@app.put("/api/sfx/{code}")
def sfx_rename(code: str, req: SfxRename):
    m = _user_sfx_load()
    if code not in m:
        raise HTTPException(404, "Không thấy âm thanh này.")
    m[code]["name"] = req.name.strip() or m[code]["name"]
    USER_SFX.write_text(json.dumps(m, ensure_ascii=False, indent=1), encoding="utf-8")
    return {"ok": True}


@app.delete("/api/sfx/{code}")
def sfx_delete(code: str):
    m = _user_sfx_load()
    if code not in m or not code.startswith("u_"):
        raise HTTPException(404, "Chỉ xóa được âm thanh bạn tự nhập.")
    trash = ASSETS_DIR / "_da_xoa"
    trash.mkdir(exist_ok=True)
    src = ASSETS_DIR / "sfx" / code
    if src.exists():
        shutil.move(str(src), str(trash / f"{code}_{int(time.time())}"))  # vào thùng rác, khôi phục được
    m.pop(code, None)
    USER_SFX.write_text(json.dumps(m, ensure_ascii=False, indent=1), encoding="utf-8")
    return {"ok": True}



# ================================================================ VIDEO CHÈN (B-roll): tải lên, dùng như ảnh (12 kiểu chèn)
BROLL_EXT = {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi"}


@app.post("/api/projects/{pid}/videos")
async def upload_broll(pid: str, file: UploadFile = File(...)):
    import re as _re
    import threading
    ext = Path(file.filename or "").suffix.lower()
    if ext not in BROLL_EXT:
        raise HTTPException(400, "Chỉ nhận video MP4, MOV, WEBM, MKV.")
    d = pdir(pid) / "broll"
    d.mkdir(exist_ok=True)
    stem = _re.sub(r"[^A-Za-z0-9_-]+", "_", ST._ascii(Path(file.filename).stem)).strip("_")[:40] or "video"
    src, i = d / f"{stem}{ext}", 0
    while src.exists():
        i += 1
        src = d / f"{stem}_{i}{ext}"

    # Đọc theo chunk 8MB siêu tốc, không nghẽn RAM
    with src.open("wb") as fh:
        while chunk := await file.read(8 * 1024 * 1024):
            fh.write(chunk)

    # Tạo thumbnail cực nhanh (0.05s) cho giao diện hiển thị ngay lập tức
    thumb = d / f"{src.stem}.jpg"
    try:
        subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-ss", "0.5", "-i", str(src), "-frames:v", "1", "-vf", "scale=320:-2", str(thumb)], timeout=8)
    except Exception:
        pass

    info = probe(str(src))

    # Mã hóa bản preview nhẹ trong luồng ngầm (daemon thread) để trả kết quả ngay, không treo giao diện
    def _bg_encode(s_path: Path, dst_stem: str):
        v = d / f"{dst_stem}.view.webm"
        if v.exists():
            return
        subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-i", str(s_path), "-an",
                        "-vf", "fps=30,scale='if(gt(iw,ih),-2,720)':'if(gt(iw,ih),720,-2)'",
                        "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1", "-b:v", "0", "-crf", "36",
                        str(v)], capture_output=True)

    threading.Thread(target=_bg_encode, args=(src, src.stem), daemon=True).start()

    view_path = d / f"{src.stem}.view.webm"
    v_url = f"/media/{pid}/broll/{view_path.name}" if view_path.exists() else f"/media/{pid}/broll/{src.name}"

    return {
        "url": v_url,
        "src_url": f"/media/{pid}/broll/{src.name}",
        "name": src.name,
        "thumb": f"/media/{pid}/broll/{thumb.name}" if thumb.exists() else None,
        "duration": round(info.duration, 2),
        "width": info.width,
        "height": info.height
    }


@app.get("/api/projects/{pid}/videos")
def list_broll(pid: str):
    out = []
    for folder in ("broll", "images"):
        d = pdir(pid) / folder
        if not d.exists():
            continue
        for src in sorted(d.iterdir(), key=lambda f: f.stat().st_mtime, reverse=True):
            if not src.is_file() or src.suffix.lower() not in BROLL_EXT or src.name.endswith(".view.webm"):
                continue
            v = d / f"{src.stem}.view.webm"
            v_url = f"/media/{pid}/{folder}/{v.name}" if v.exists() else f"/media/{pid}/{folder}/{src.name}"
            thumb = d / f"{src.stem}.jpg"
            if not thumb.exists():
                try:
                    subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-ss", "0.5", "-i", str(src), "-frames:v", "1", "-vf", "scale=320:-2", str(thumb)], timeout=8)
                except Exception:
                    pass
            out.append({
                "url": v_url,
                "src_url": f"/media/{pid}/{folder}/{src.name}",
                "name": src.name,
                "thumb": f"/media/{pid}/{folder}/{thumb.name}" if thumb.exists() else None
            })
    return out


@app.delete("/api/projects/{pid}/videos/{filename}")
def delete_video(pid: str, filename: str):
    for folder in ("broll", "images"):
        d = pdir(pid) / folder
        f = d / filename
        if f.is_file():
            f.unlink(missing_ok=True)
            (d / f"{f.stem}.view.webm").unlink(missing_ok=True)
            (d / f"{f.stem}.view.webm.jpg").unlink(missing_ok=True)
            (d / f"{f.name}.jpg").unlink(missing_ok=True)
            return {"ok": True}
    raise HTTPException(404, "Không tìm thấy video.")


@app.get("/api/projects/{pid}/videos/thumb")
def broll_thumb(pid: str, f: str):
    fname = Path(f).name
    v = pdir(pid) / "broll" / fname
    if not v.exists():
        v = pdir(pid) / "images" / fname
    if not v.exists():
        raise HTTPException(404)
    t = v.with_suffix(".jpg")
    if not t.exists():
        subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-ss", "0.5", "-i", str(v), "-frames:v", "1", "-vf", "scale=320:-2", str(t)])
    if not t.exists():
        raise HTTPException(404)
    return FileResponse(t)



class ScriptReq(BaseModel):
    text: str
    voice: str = "vi_female"
    speed: float = 1.0
    title: str = ""


@app.post("/api/projects/from-script")
def project_from_script(req: ScriptReq):
    """Tạo dự án mới từ kịch bản văn bản: đọc TTS offline -> tạo source.mp4 -> đăng ký dự án."""
    import uuid, datetime
    from .pipeline.tts import generate_speech
    pid = jobs.new_project_id()
    d = PROJECTS_DIR / pid
    d.mkdir(parents=True, exist_ok=True)

    audio_path = d / "speech.wav"
    generate_speech(req.text, voice=req.voice, speed=req.speed, output_path=audio_path)

    dest = _voice_to_source(audio_path)
    title = (req.title or req.text[:30].strip() or "Video Kịch Bản").replace("\n", " ")
    return _register(pid, dest, f"{title}.mp4", voice_only=True)


@app.get("/api/tts/voices")
def tts_voices():
    """Lấy danh sách các giọng TTS offline có sẵn."""
    from .pipeline.tts import list_voices
    try:
        return {"voices": list_voices()}
    except Exception as e:
        return {"voices": ["af_sarah", "af_bella", "am_michael", "am_adam"], "error": str(e)}


@app.post("/api/projects/{pid}/images/{img_id}/cutout")
def image_cutout(pid: str, img_id: str, revert: bool = False):
    """Tách/xóa nền AI offline cho ảnh trên timeline bằng RMBG-1.4 (hoặc khôi phục ảnh gốc)."""
    from .pipeline.matting import remove_background
    plan = get_plan(pid)
    idx = next((i for i, it in enumerate(plan.get("images", [])) if it.get("id") == img_id), None)
    if idx is None:
        raise HTTPException(404, "Không tìm thấy ảnh trên timeline.")
    it = plan["images"][idx]
    if it.get("video"):
        raise HTTPException(400, "Tính năng xóa nền chỉ hỗ trợ ảnh tĩnh, không áp dụng cho video clip.")

    if revert:
        if it.get("orig_url"):
            it["url"] = it["orig_url"]
        if it.get("orig_file"):
            it["file"] = it["orig_file"]
        it["layout"] = it.get("orig_layout") or "pip_card"
        it.pop("orig_url", None)
        it.pop("orig_file", None)
        it.pop("orig_layout", None)
        store_plan(pid, plan)
        return {"status": "ok", "url": it["url"], "file": it.get("file"), "layout": it["layout"], "is_cutout": False}

    url = it.get("orig_url") or it.get("url") or it.get("file")
    if not url:
        raise HTTPException(400, "Ảnh không có đường dẫn hợp lệ.")

    # Lưu lại bản gốc để người dùng có thể khôi phục
    if not it.get("orig_url"):
        it["orig_url"] = it.get("url")
    if not it.get("orig_file"):
        it["orig_file"] = it.get("file")
    if not it.get("orig_layout"):
        it["orig_layout"] = it.get("layout", "pip_card")

    filename = Path(url).name
    candidates = []
    if it.get("orig_file") and Path(it["orig_file"]).exists():
        candidates.append(Path(it["orig_file"]))
    candidates.append(pdir(pid) / "images" / filename)
    candidates.append(pdir(pid) / filename)
    candidates.append(ROOT / url.lstrip("/"))
    candidates.append(Path(url))

    img_path = None
    for c in candidates:
        if c.exists() and c.is_file():
            img_path = c
            break

    if img_path is None:
        raise HTTPException(404, f"Không tìm thấy file ảnh gốc: {filename}")

    clean_stem = img_path.stem.replace("_cutout", "")
    out_name = f"{clean_stem}_cutout.png"
    out_path = pdir(pid) / "images" / out_name
    remove_background(img_path, out_path)

    new_url = f"/media/{pid}/images/{out_name}"
    it["url"] = new_url
    it["file"] = str(out_path)
    it["card"] = None
    it["layout"] = "cutout_sticker"
    if (it.get("w") or 0.6) > 0.7:
        it["w"] = 0.55

    store_plan(pid, plan)
    return {
        "status": "ok",
        "url": new_url,
        "file": str(out_path),
        "layout": "cutout_sticker",
        "orig_url": it["orig_url"],
        "orig_layout": it["orig_layout"],
        "is_cutout": True
    }




class CutoutReq(BaseModel):
    start: float | None = None
    end: float | None = None

@app.post("/api/projects/{pid}/emphasis/{em_id}/cutout")
def emphasis_cutout(pid: str, em_id: str, req: CutoutReq | None = None):
    """Tạo video tách nền người nói cho hiệu ứng chữ sau người (text_behind_head)."""
    p = pdir(pid)
    plan_file = p / "plan.json"
    if not plan_file.exists():
        raise HTTPException(404, "Không tìm thấy plan.json")
    
    plan = json.loads(plan_file.read_text(encoding="utf-8"))
    em_list = plan.get("emphasis_text", [])
    target = next((x for x in em_list if x.get("id") == em_id), None)

    source_video = p / "source.mp4"
    if not source_video.exists():
        for f in p.glob("*.mp4"):
            if "output" not in str(f) and "preview" not in str(f):
                source_video = f
                break
    
    if not source_video.exists():
        raise HTTPException(404, "Không tìm thấy video gốc để tách nền người.")
    
    if req and req.start is not None:
        start_sec = req.start
        end_sec = req.end if req.end is not None else (start_sec + 2.0)
    elif target:
        start_sec = target.get("start", 0.0)
        end_sec = target.get("end", start_sec + 2.0)
    else:
        start_sec = 0.0
        end_sec = 2.0
    
    out_dir = p / "cutouts"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_webm = out_dir / f"behind_{em_id}.webm"
    
    from .pipeline.matting import extract_person_cutout_video
    try:
        extract_person_cutout_video(source_video, start_sec, end_sec, out_webm)
    except Exception as e:
        logger.error("Lỗi tách nền người cho chữ sau đầu: %s", e)
        raise HTTPException(500, f"Lỗi tách nền: {e}")
    
    rel_url = f"/media/{pid}/cutouts/behind_{em_id}.webm"
    if target:
        target["cutout_url"] = rel_url
        plan_file.write_text(json.dumps(plan, ensure_ascii=False, indent=2), encoding="utf-8")
    
    return {"status": "ok", "cutout_url": rel_url}


class IdeaReq(BaseModel):
    idea: str
    template: str = "dao_tao_nang_dong"
    voice: str = "vi_female"
    speed: float = 1.0
    aspect: str = "9:16"


def _clean_dialogue(raw: str) -> str:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```[a-zA-Z]*\n", "", raw)
        raw = re.sub(r"\n```$", "", raw).strip()
    if raw.startswith("{") and raw.endswith("}"):
        try:
            data = json.loads(raw)
            if "dialogue" in data:
                return str(data["dialogue"])
            if "script" in data:
                return str(data["script"])
            return " ".join(str(v) for v in data.values() if isinstance(v, (str, int, float)))
        except Exception:
            pass
    raw = re.sub(r"\[.*?\]", "", raw)
    raw = re.sub(r"^(\w+)\s*:\s*", "", raw, flags=re.MULTILINE)
    return raw.strip()


def _generate_fast_script(idea: str, template: str = "dao_tao_nang_dong") -> str:
    idea_clean = idea.strip().rstrip(".!?")
    if "bds" in template:
        return (
            f"Bạn đang tìm kiếm cơ hội đầu tư tốt nhất vào {idea_clean}? "
            "Đây là 3 điểm đắt giá mà bất kỳ nhà đầu tư sành sỏi nào cũng phải biết. "
            "Thứ nhất, vị trí đắc địa và kết nối giao thông hoàn hảo. "
            "Thứ hai, tiềm năng tăng giá vượt trội trong tương lai gần. "
            "Thứ ba, chính sách thanh toán linh hoạt cùng pháp lý minh bạch. "
            "Đừng bỏ lỡ cơ hội này. Hãy liên hệ ngay hôm nay để nhận thông tin chi tiết!"
        )
    if "review" in template:
        return (
            f"Liệu {idea_clean} có thực sự hiệu quả như lời đồn? "
            "Hôm nay mình sẽ bóc tách sự thật qua 3 tiêu chí quan trọng. "
            "Điểm cộng đầu tiên, trải nghiệm cực kỳ tiện lợi và dễ dùng. "
            "Thứ hai, tối ưu chi phí hơn rất nhiều so với các giải pháp khác. "
            "Và thứ ba, độ bền và hiệu năng vượt trội ngoài mong đợi. "
            "Nếu bạn đang phân vân, đây chắc chắn là lựa chọn đáng thử. Lưu video lại ngay nhé!"
        )
    return (
        f"3 bí quyết sống còn về {idea_clean} mà ít người chịu chia sẻ cho bạn. "
        "Bí quyết số một: hãy tập trung tối ưu từ quy trình cốt lõi thay vì làm dàn trải. "
        "Bí quyết số hai: ứng dụng tự động hóa để tiết kiệm 80 phần trăm thời gian mỗi ngày. "
        "Và bí quyết số ba: đo lường kết quả liên tục để điều chỉnh kịp thời. "
        "Áp dụng ngay 3 điều này để tạo đột phá. Bấm theo dõi kênh để nhận thêm nhiều bí quyết thực chiến!"
    )


@app.post("/api/projects/from-idea")
def project_from_idea(req: IdeaReq):
    """Tạo video hoàn chỉnh chỉ từ 1 câu ý tưởng:
    AI Brain viết kịch bản -> Kokoro TTS đọc offline -> Whisper nghe chữ -> Tự dựng toàn bộ video!"""
    from gateway.brain import ollama
    from .pipeline.tts import generate_speech

    idea = req.idea.strip()
    if not idea:
        raise HTTPException(400, "Vui lòng nhập ý tưởng video.")

    system = (
        "Bạn là biên tập viên video ngắn hàng đầu của Hinton Media. "
        "Từ ý tưởng của người dùng, hãy viết một kịch bản nói tiếng Việt ngắn gọn (khoảng 25-35 giây đọc, 60-80 từ) "
        "chuẩn phong cách TikTok/Reels triệu view:\n"
        "1. Hook (0-3 giây): Câu mở đầu giật gân, trực diện.\n"
        "2. Thân bài: 3 điểm ngắn gọn, súc tích.\n"
        "3. Kết bài: Lời kêu gọi hành động.\n"
        "QUAN TRỌNG: Chỉ trả về lời thoại tiếng Việt thuần túy để đọc thành tiếng."
    )
    user_prompt = f"Ý tưởng video: {idea}\nPhong cách mong muốn: {req.template}"

    script = ""
    m = ollama.model()
    if m:
        try:
            # Timeout ngắn 3.5s để không làm nghẽn người dùng
            raw = ollama._chat(m, system, user_prompt, timeout=3.5, local_ok=False)
            cleaned = _clean_dialogue(raw)
            if len(cleaned) >= 30:
                script = cleaned
        except Exception:
            pass

    if not script:
        script = _generate_fast_script(idea, req.template)

    pid = jobs.new_project_id()
    d = PROJECTS_DIR / pid
    d.mkdir(parents=True, exist_ok=True)

    audio_path = d / "speech.wav"
    generate_speech(script, voice=req.voice, speed=req.speed, output_path=audio_path)

    dest = _voice_to_source(audio_path)
    title = idea[:40].replace("\n", " ").strip()
    reg = _register(pid, dest, f"{title}.mp4", voice_only=True)

    return {"project": pid, "name": reg["name"], "script": script, "template": req.template, "aspect": req.aspect, **reg}


# ================================================================
# 1. AI TỰ VIẾT CAPTION, TIÊU ĐỀ & HASHTAGS ĐA KÊNH
# ================================================================
@app.post("/api/projects/{pid}/ai-caption")
def api_ai_caption(pid: str):
    from .aicaption import generate_caption
    plan = get_plan(pid)
    res = generate_caption(plan)
    plan["title"] = res["title"]
    plan["caption"] = res["caption"]
    plan["hashtags"] = res["hashtags"]
    store_plan(pid, plan)
    return res


# ================================================================
# 2. LONG-TO-SHORTS CLIPPER (CẮT VIDEO DÀI THÀNH SHORTS VIRAL)
# ================================================================
class ClipperReq(BaseModel):
    source: str = ""
    max_clips: int = 4


@app.post("/api/clipper/analyze")
def api_clipper_analyze(req: ClipperReq):
    from .clipper import download_or_resolve, analyze_video_for_shorts
    if not req.source.strip():
        raise HTTPException(400, "Vui lòng nhập đường link hoặc đường dẫn video.")
    try:
        src_path = download_or_resolve(req.source)
        return analyze_video_for_shorts(src_path, max_candidates=req.max_clips)
    except Exception as e:
        raise HTTPException(400, str(e))


@app.post("/api/clipper/upload")
async def api_clipper_upload(file: UploadFile = File(...)):
    from .clipper import CLIPPER_CACHE, analyze_video_for_shorts
    ext = Path(file.filename or "").suffix.lower()
    if ext not in VIDEO_EXT:
        raise HTTPException(400, "Vui lòng tải lên file video định dạng MP4, MOV, MKV...")
    dest = CLIPPER_CACHE / f"upload_{int(time.time())}{ext}"
    with dest.open("wb") as fh:
        while chunk := await file.read(8 * 1024 * 1024):
            fh.write(chunk)
    try:
        return analyze_video_for_shorts(dest, max_candidates=4)
    except Exception as e:
        raise HTTPException(400, str(e))


class ClipperCreateReq(BaseModel):
    source_video: str
    start: float
    end: float
    title: str = "Short Clip"
    template: str = "hinton_reels"
    aspect: str = "9:16"


@app.post("/api/clipper/create-project")
def api_clipper_create_project(req: ClipperCreateReq):
    src = Path(req.source_video)
    if not src.exists():
        raise HTTPException(404, "Không tìm thấy file video nguồn.")
    pid = jobs.new_project_id()
    d = PROJECTS_DIR / pid
    d.mkdir(parents=True, exist_ok=True)
    dest = d / "source.mp4"

    cmd = [
        ffmpeg_bin(), "-y", "-v", "error",
        "-ss", str(req.start), "-to", str(req.end),
        "-i", str(src),
        "-c:v", "libx264", "-preset", "fast", "-crf", "20",
        "-c:a", "aac", "-b:a", "192k",
        str(dest)
    ]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0 or not dest.exists():
        raise HTTPException(500, f"Lỗi trích xuất đoạn video: {r.stderr[:200]}")

    title = (req.title or "Short Clip")[:40].strip()
    reg = _register(pid, dest, f"{title}.mp4", voice_only=False)
    return {"project": pid, "name": reg["name"], "template": req.template, "aspect": req.aspect, **reg}


# ================================================================
# 3. AI TỰ ĐỘNG ĐỌC KỊCH BẢN CHÈN HOẠT ẢNH MINH HỌA (AUTO SCENE)
# ================================================================
@app.post("/api/projects/{pid}/auto-scene")
def api_auto_scene(pid: str):
    from .autoscene import generate_auto_scene
    plan = get_plan(pid)
    res = generate_auto_scene(plan)
    store_plan(pid, plan)
    return {"ok": True, "scene": res, "plan": plan}


class TripleHookReq(BaseModel):
    text: str | None = None
    topic: str | None = None
    visual: str | None = None
    sound: str | None = None
    style: str | None = None


@app.post("/api/projects/{pid}/triple-hook")
def api_triple_hook(pid: str, req: TripleHookReq = None):
    from .autoscene import apply_triple_hook
    plan = get_plan(pid)
    r = req or TripleHookReq()
    res = apply_triple_hook(plan, r.text, r.topic, r.visual, r.sound, r.style)
    store_plan(pid, plan)
    return {"ok": True, "hook": res, "plan": plan}


# ================================================================
# 5. CHẾ ĐỘ ĐỘC LẬP: test 1 (HyperFrames & Remotion Engine)
# ================================================================
class Test1ComposeReq(BaseModel):
    template: str = "hyperframes_3d"
    title: str = ""
    subtitle: str = ""
    items: list[str] = []
    badge: str = ""
    accent_color: str = ""
    aspect: str = "9:16"
    duration: float = 6.0


class Test1RenderReq(BaseModel):
    html: str
    aspect: str = "9:16"
    duration: float = 6.0
    fps: int = 30


class Test1StoryboardReq(BaseModel):
    idea: str = ""
    num_scenes: int = 5


class Test1ClipComposeReq(BaseModel):
    scenes: list[dict] = []
    accent_color: str = "#00E5FF"
    aspect: str = "9:16"


class Test1ClipRenderReq(BaseModel):
    scenes: list[dict] = []
    accent_color: str = "#00E5FF"
    aspect: str = "9:16"
    voice: str = "vi_female"
    speed: float = 1.0
    music_mood: str = "nang_dong"
    fps: int = 24


@app.get("/api/test1/templates")
def api_test1_templates():
    from .test1_engine import TEST1_TEMPLATES
    return {"templates": TEST1_TEMPLATES}


@app.get("/api/test1/meta")
def api_test1_meta():
    from .test1_engine import DEFAULT_STORYBOARD_SCENES, TEST1_TEMPLATES, list_music_moods
    from .pipeline.tts import list_voices
    return {
        "templates": TEST1_TEMPLATES,
        "default_scenes": DEFAULT_STORYBOARD_SCENES,
        "music_moods": list_music_moods(),
        "voices": [{"id": "none", "name": "🔇 Không giọng đọc (Chỉ nhạc/hình)"}, *list_voices()],
    }


@app.post("/api/test1/storyboard")
def api_test1_storyboard(req: Test1StoryboardReq):
    from .test1_engine import generate_storyboard_from_idea
    scenes = generate_storyboard_from_idea(req.idea, num_scenes=req.num_scenes)
    return {"scenes": scenes}


@app.post("/api/test1/compose-clip")
def api_test1_compose_clip(req: Test1ClipComposeReq):
    from .test1_engine import build_storyboard_html
    html = build_storyboard_html(
        scenes=req.scenes,
        accent_color=req.accent_color,
        aspect=req.aspect,
        auto_play=True,
    )
    return {"html": html}


@app.post("/api/test1/render-clip")
def api_test1_render_clip(req: Test1ClipRenderReq):
    from .test1_engine import start_clip_render_job
    job_id = start_clip_render_job(
        scenes=req.scenes,
        accent_color=req.accent_color,
        aspect=req.aspect,
        voice=req.voice,
        speed=req.speed,
        music_mood=req.music_mood,
        fps=req.fps,
    )
    return {"job_id": job_id}


@app.get("/api/test1/job/{job_id}")
def api_test1_job(job_id: str):
    from .test1_engine import get_job_status
    j = get_job_status(job_id)
    if not j:
        raise HTTPException(404, "Không tìm thấy tiến trình render.")
    return j


class Test1PreviewAudioReq(BaseModel):
    scenes: list[dict] = []
    voice: str = "vi_female"
    speed: float = 1.0


@app.get("/api/test1/music-preview/{mood}")
def api_test1_music_preview(mood: str):
    from .test1_engine import pick_music_file
    p = pick_music_file(mood)
    if not p or not p.exists():
        raise HTTPException(404, "Không tìm thấy nhạc nền.")
    return FileResponse(p)


@app.post("/api/test1/tts-preview")
def api_test1_tts_preview(req: Test1PreviewAudioReq):
    from .test1_engine import generate_preview_audio
    try:
        return generate_preview_audio(req.scenes, voice=req.voice, speed=req.speed)
    except Exception as e:
        raise HTTPException(500, f"Lỗi tạo âm thanh xem trước: {e}")


@app.get("/api/test1/preview-cache/{filename}")
def api_test1_preview_cache(filename: str):
    from .test1_engine import TEST1_DIR, TEST1_CACHE_DIR
    safe = Path(filename).name
    p = TEST1_CACHE_DIR / safe
    if not p.exists():
        p = TEST1_DIR / "_preview_cache" / safe
    if not p.exists() or not p.is_file():
        raise HTTPException(404, "Không tìm thấy file âm thanh.")
    return FileResponse(p, media_type="audio/mpeg", filename=safe)


@app.post("/api/test1/compose")
def api_test1_compose(req: Test1ComposeReq):
    from .test1_engine import build_composition_html
    html = build_composition_html(
        template_id=req.template,
        title=req.title,
        subtitle=req.subtitle,
        items=req.items,
        badge=req.badge,
        accent_color=req.accent_color,
        aspect=req.aspect,
        duration=req.duration,
    )
    return {"html": html}


@app.post("/api/test1/render")
def api_test1_render(req: Test1RenderReq):
    from .test1_engine import render_composition_to_mp4
    try:
        res = render_composition_to_mp4(
            html_content=req.html,
            aspect=req.aspect,
            duration=req.duration,
            fps=req.fps,
        )
        return res
    except Exception as e:
        logger.exception("Error rendering test1 video: %s", e)
        raise HTTPException(500, f"Lỗi render video test 1: {e}")


@app.get("/api/test1/renders")
def api_test1_renders():
    from .test1_engine import TEST1_DIR, TEST1_CLIPS_DIR, TEST1_PROJECTS_DIR
    import json as _json
    TEST1_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    TEST1_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    clips_list = []
    projects_list = []
    seen_names = set()
    seen_proj = set()
    mp4_candidates = list(TEST1_CLIPS_DIR.glob("*.mp4")) + list(TEST1_DIR.glob("*.mp4"))
    for f in sorted(mp4_candidates, key=lambda x: x.stat().st_mtime, reverse=True):
        if f.name in seen_names:
            continue
        seen_names.add(f.name)
        meta_p = TEST1_PROJECTS_DIR / f"{f.stem}.json"
        if not meta_p.exists():
            meta_p = TEST1_DIR / "drafts" / f"{f.stem}.json"
        if not meta_p.exists():
            meta_p = f.with_suffix(".json")
        proj_data = None
        title = f.name
        if meta_p.exists():
            try:
                proj_data = _json.loads(meta_p.read_text(encoding="utf-8"))
                title = proj_data.get("title") or f.name
            except Exception:
                pass
        clips_list.append({
            "name": f.name,
            "title": title,
            "url": f"/api/test1/download/{f.name}",
            "size_mb": round(f.stat().st_size / (1024 * 1024), 2),
            "mtime": f.stat().st_mtime,
            "project": proj_data,
        })
    proj_candidates = (
        list(TEST1_PROJECTS_DIR.glob("*.json"))
        + list((TEST1_DIR / "drafts").glob("*.json") if (TEST1_DIR / "drafts").exists() else [])
        + list(TEST1_DIR.glob("draft_*.json"))
    )
    for jf in sorted(proj_candidates, key=lambda x: x.stat().st_mtime, reverse=True):
        if jf.name in seen_proj:
            continue
        seen_proj.add(jf.name)
        try:
            proj_data = _json.loads(jf.read_text(encoding="utf-8"))
            mp4_ref = str(proj_data.get("mp4") or f"{jf.stem}.mp4")
            clip_exists = bool((TEST1_CLIPS_DIR / mp4_ref).exists() or (TEST1_DIR / mp4_ref).exists())
            projects_list.append({
                "name": jf.name,
                "title": proj_data.get("title") or jf.name,
                "url": f"/api/test1/download/{mp4_ref}" if clip_exists else "",
                "size_mb": 0,
                "mtime": jf.stat().st_mtime,
                "project": proj_data,
                "is_draft": True,
            })
        except Exception:
            pass
    clips_list.sort(key=lambda x: x["mtime"], reverse=True)
    projects_list.sort(key=lambda x: x["mtime"], reverse=True)
    combined = sorted(clips_list + [p for p in projects_list if not p.get("url")], key=lambda x: x["mtime"], reverse=True)
    return {
        "renders": combined,
        "clips": clips_list,
        "projects": projects_list,
        "dir": str(TEST1_CLIPS_DIR),
        "clips_dir": str(TEST1_CLIPS_DIR),
        "projects_dir": str(TEST1_PROJECTS_DIR),
    }


@app.post("/api/test1/projects/save")
def api_test1_save_project(req: Test1ClipRenderReq):
    from .test1_engine import TEST1_PROJECTS_DIR, _sanitize_scenes
    import json as _json, time as _time, uuid as _uuid
    TEST1_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    scenes = _sanitize_scenes(req.scenes)
    name = f"project_{int(_time.time())}_{_uuid.uuid4().hex[:5]}.json"
    title = str((scenes[0] or {}).get("title") or "Dự án test 1").strip()[:60]
    data = {
        "title": title,
        "scenes": scenes,
        "accent_color": req.accent_color,
        "aspect": req.aspect,
        "voice": req.voice,
        "music_mood": req.music_mood,
        "fps": req.fps,
    }
    (TEST1_PROJECTS_DIR / name).write_text(_json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"ok": True, "name": name, "title": title}


@app.get("/api/test1/download/{filename}")
def api_test1_download(filename: str):
    from .test1_engine import TEST1_DIR, TEST1_CLIPS_DIR
    safe_name = Path(filename).name
    p = TEST1_CLIPS_DIR / safe_name
    if not p.exists():
        p = TEST1_DIR / safe_name
    if not p.exists() or not p.is_file():
        raise HTTPException(404, "Không tìm thấy file video.")
    return FileResponse(p, media_type="video/mp4", filename=safe_name)


@app.delete("/api/test1/renders/{filename}")
def api_test1_delete(filename: str):
    from .test1_engine import TEST1_DIR, TEST1_CLIPS_DIR, TEST1_PROJECTS_DIR
    safe_name = Path(filename).name
    if not (safe_name.lower().endswith(".mp4") or safe_name.lower().endswith(".json")):
        raise HTTPException(400, "Tên file không hợp lệ.")
    if safe_name.lower().endswith(".mp4"):
        targets = [TEST1_CLIPS_DIR / safe_name, TEST1_DIR / safe_name]
    else:
        targets = [TEST1_PROJECTS_DIR / safe_name, TEST1_DIR / "drafts" / safe_name, TEST1_DIR / safe_name]
    deleted_any = False
    for p in targets:
        if p.exists() and p.is_file():
            p.unlink()
            deleted_any = True
            if safe_name.lower().endswith(".mp4"):
                for mp in (TEST1_PROJECTS_DIR / f"{p.stem}.json", TEST1_DIR / "drafts" / f"{p.stem}.json", p.with_suffix(".json")):
                    if mp.exists():
                        try:
                            mp.unlink()
                        except Exception:
                            pass
    if not deleted_any:
        raise HTTPException(404, "Không tìm thấy file để xóa.")
    return {"ok": True, "deleted": safe_name}


@app.post("/api/test1/open-folder")
def api_test1_open_folder(target: str = "clips"):
    from .test1_engine import TEST1_CLIPS_DIR, TEST1_PROJECTS_DIR
    import platform, subprocess
    folder = TEST1_PROJECTS_DIR if target == "projects" else TEST1_CLIPS_DIR
    folder.mkdir(parents=True, exist_ok=True)
    try:
        if platform.system() == "Windows":
            os.startfile(str(folder))  # type: ignore[attr-defined]
        elif platform.system() == "Darwin":
            subprocess.Popen(["open", str(folder)])
        else:
            subprocess.Popen(["xdg-open", str(folder)])
        return {"ok": True, "path": str(folder), "target": target}
    except Exception as e:
        raise HTTPException(500, str(e))


# ================================================================
# 6. CHẾ ĐỘ ĐỘC LẬP: test 2 (Agentic Motion & Groq Speed Suite)
# ================================================================
class Test2ComposeReq(BaseModel):
    template: str = "agent_harness_flow"
    title: str = ""
    subtitle: str = ""
    items: list[str] = []
    badge: str = ""
    accent_color: str = ""
    palette: str = ""
    aspect: str = "9:16"
    duration: float = 6.0
    anim_style: str = "auto"


class Test2RenderReq(BaseModel):
    html: str
    aspect: str = "9:16"
    duration: float = 6.0
    fps: int = 30


class Test2StoryboardReq(BaseModel):
    idea: str = ""
    num_scenes: int = 5


class Test2ClipComposeReq(BaseModel):
    scenes: list[dict] = []
    accent_color: str = "#00E5FF"
    palette: str = ""
    aspect: str = "9:16"


class Test2ClipRenderReq(BaseModel):
    scenes: list[dict] = []
    accent_color: str = "#00E5FF"
    palette: str = ""
    aspect: str = "9:16"
    voice: str = "vi_female"
    speed: float = 1.0
    music_mood: str = "nang_dong"
    fps: int = 24


class Test2PreviewAudioReq(BaseModel):
    scenes: list[dict] = []
    voice: str = "vi_female"
    speed: float = 1.0


@app.get("/api/test2/templates")
def api_test2_templates():
    from .test2_engine import TEST2_TEMPLATES, TEST2_ANIM_STYLES
    return {"templates": TEST2_TEMPLATES, "anim_styles": TEST2_ANIM_STYLES}


@app.get("/api/test2/meta")
def api_test2_meta():
    from .test2_engine import (
        DEFAULT_TEST2_STORYBOARD,
        TEST2_ANIM_STYLES,
        TEST2_PALETTES,
        TEST2_TEMPLATES,
        list_test2_music_moods,
    )
    from .pipeline.tts import list_voices
    return {
        "templates": TEST2_TEMPLATES,
        "anim_styles": TEST2_ANIM_STYLES,
        "palettes": list(TEST2_PALETTES.values()),
        "default_scenes": DEFAULT_TEST2_STORYBOARD,
        "music_moods": list_test2_music_moods(),
        "voices": [{"id": "none", "name": "🔇 Không giọng đọc (Chỉ nhạc/hình)"}, *list_voices()],
    }


@app.post("/api/test2/storyboard")
def api_test2_storyboard(req: Test2StoryboardReq):
    from .test2_engine import generate_test2_storyboard
    scenes = generate_test2_storyboard(req.idea, num_scenes=req.num_scenes)
    return {"scenes": scenes}


@app.post("/api/test2/compose")
def api_test2_compose(req: Test2ComposeReq):
    from .test2_engine import build_test2_html
    html = build_test2_html(
        template_id=req.template,
        title=req.title,
        subtitle=req.subtitle,
        items=req.items,
        badge=req.badge,
        accent_color=req.accent_color,
        aspect=req.aspect,
        duration=req.duration,
        anim_style=req.anim_style,
        palette_id=req.palette,
    )
    return {"html": html}


@app.post("/api/test2/compose-clip")
def api_test2_compose_clip(req: Test2ClipComposeReq):
    from .test2_engine import build_test2_storyboard_html
    html = build_test2_storyboard_html(
        scenes=req.scenes,
        accent_color=req.accent_color,
        aspect=req.aspect,
        auto_play=True,
        palette_id=req.palette,
    )
    return {"html": html}


@app.post("/api/test2/render")
def api_test2_render(req: Test2RenderReq):
    from .test2_engine import render_test2_to_mp4
    try:
        res = render_test2_to_mp4(
            html_content=req.html,
            aspect=req.aspect,
            duration=req.duration,
            fps=req.fps,
        )
        return res
    except Exception as e:
        logger.exception("Error rendering test2 video: %s", e)
        raise HTTPException(500, f"Lỗi render video test 2: {e}")


@app.post("/api/test2/render-clip")
def api_test2_render_clip(req: Test2ClipRenderReq):
    from .test2_engine import start_test2_clip_render_job
    job_id = start_test2_clip_render_job(
        scenes=req.scenes,
        accent_color=req.accent_color,
        aspect=req.aspect,
        voice=req.voice,
        speed=req.speed,
        music_mood=req.music_mood,
        fps=req.fps,
        palette_id=req.palette,
    )
    return {"job_id": job_id}


@app.get("/api/test2/job/{job_id}")
def api_test2_job(job_id: str):
    from .test2_engine import get_test2_job_status
    j = get_test2_job_status(job_id)
    if not j:
        raise HTTPException(404, "Không tìm thấy tiến trình render test 2.")
    return j


@app.get("/api/test2/music-preview/{mood}")
def api_test2_music_preview(mood: str):
    from .test2_engine import pick_test2_music_file
    p = pick_test2_music_file(mood)
    if not p or not p.exists():
        raise HTTPException(404, "Không tìm thấy nhạc nền.")
    return FileResponse(p)


@app.post("/api/test2/tts-preview")
def api_test2_tts_preview(req: Test2PreviewAudioReq):
    from .test2_engine import generate_test2_preview_audio
    try:
        return generate_test2_preview_audio(req.scenes, voice=req.voice, speed=req.speed)
    except Exception as e:
        raise HTTPException(500, f"Lỗi tạo âm thanh xem trước test 2: {e}")


@app.get("/api/test2/preview-cache/{filename}")
def api_test2_preview_cache(filename: str):
    from .test2_engine import TEST2_DIR
    safe = Path(filename).name
    p = TEST2_DIR / "_preview_cache" / safe
    if not p.exists() or not p.is_file():
        raise HTTPException(404, "Không tìm thấy file âm thanh.")
    return FileResponse(p, media_type="audio/mpeg", filename=safe)


@app.get("/api/test2/renders")
def api_test2_renders():
    from .test2_engine import TEST2_CLIPS_DIR, TEST2_PROJECTS_DIR
    import json as _json
    TEST2_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    TEST2_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    files = []
    seen_stems = set()
    for f in sorted(TEST2_CLIPS_DIR.glob("*.mp4"), key=lambda x: x.stat().st_mtime, reverse=True):
        seen_stems.add(f.stem)
        meta_file = TEST2_PROJECTS_DIR / f"{f.stem}.json"
        if not meta_file.exists():
            meta_file = f.with_suffix(".json")
        proj_data = None
        if meta_file.exists():
            try:
                proj_data = _json.loads(meta_file.read_text(encoding="utf-8"))
            except Exception:
                pass
        files.append({
            "name": f.name,
            "title": (proj_data or {}).get("title") or f.name,
            "url": f"/api/test2/download/{f.name}",
            "size_mb": round(f.stat().st_size / (1024 * 1024), 2),
            "mtime": f.stat().st_mtime,
            "project": proj_data,
        })
    for jf in sorted(TEST2_PROJECTS_DIR.glob("draft_*.json"), key=lambda x: x.stat().st_mtime, reverse=True):
        if jf.stem in seen_stems:
            continue
        try:
            proj_data = _json.loads(jf.read_text(encoding="utf-8"))
            files.append({
                "name": jf.name,
                "title": proj_data.get("title") or jf.name,
                "url": "",
                "size_mb": 0,
                "mtime": jf.stat().st_mtime,
                "project": proj_data,
                "is_draft": True,
            })
        except Exception:
            pass
    files.sort(key=lambda x: x["mtime"], reverse=True)
    return {"renders": files, "dir": str(TEST2_CLIPS_DIR), "projects_dir": str(TEST2_PROJECTS_DIR)}


@app.post("/api/test2/projects/save")
def api_test2_save_project(req: Test2ClipRenderReq):
    from .test2_engine import TEST2_PROJECTS_DIR, _sanitize_test2_scenes
    import json as _json, time as _time, uuid as _uuid
    TEST2_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    scenes = _sanitize_test2_scenes(req.scenes)
    name = f"draft_{int(_time.time())}_{_uuid.uuid4().hex[:5]}.json"
    title = str((scenes[0] or {}).get("title") or "Dự án test 2").strip()[:60]
    data = {
        "title": title,
        "scenes": scenes,
        "accent_color": req.accent_color,
        "palette": req.palette,
        "aspect": req.aspect,
        "voice": req.voice,
        "music_mood": req.music_mood,
        "fps": req.fps,
    }
    (TEST2_PROJECTS_DIR / name).write_text(_json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"ok": True, "name": name, "title": title}


@app.get("/api/test2/download/{filename}")
def api_test2_download(filename: str):
    from .test2_engine import TEST2_CLIPS_DIR, TEST2_DIR
    safe_name = Path(filename).name
    p = TEST2_CLIPS_DIR / safe_name
    if not p.exists() or not p.is_file():
        p = TEST2_DIR / safe_name
    if not p.exists() or not p.is_file():
        raise HTTPException(404, "Không tìm thấy file video.")
    return FileResponse(p, media_type="video/mp4", filename=safe_name)


@app.post("/api/test2/open-folder")
def api_test2_open_folder(kind: str = "clips"):
    from .test2_engine import TEST2_CLIPS_DIR, TEST2_PROJECTS_DIR
    import platform, subprocess
    target = TEST2_PROJECTS_DIR if kind == "projects" else TEST2_CLIPS_DIR
    target.mkdir(parents=True, exist_ok=True)
    try:
        if platform.system() == "Windows":
            os.startfile(str(target))  # type: ignore[attr-defined]
        elif platform.system() == "Darwin":
            subprocess.Popen(["open", str(target)])
        else:
            subprocess.Popen(["xdg-open", str(target)])
        return {"ok": True, "path": str(target)}
    except Exception as e:
        raise HTTPException(500, str(e))


@app.delete("/api/test2/renders/{filename}")
def api_test2_delete_render(filename: str):
    from .test2_engine import TEST2_CLIPS_DIR, TEST2_DIR, TEST2_PROJECTS_DIR
    safe_name = Path(filename).name
    if not (safe_name.lower().endswith(".mp4") or safe_name.lower().endswith(".json")):
        raise HTTPException(400, "Tên file không hợp lệ.")
    if safe_name.lower().endswith(".json"):
        p = TEST2_PROJECTS_DIR / safe_name
        if not p.exists() or not p.is_file():
            p = TEST2_CLIPS_DIR / safe_name
        if not p.exists() or not p.is_file():
            raise HTTPException(404, "Không tìm thấy file dự án để xóa.")
        p.unlink()
        return {"ok": True, "deleted": safe_name}

    p = TEST2_CLIPS_DIR / safe_name
    if not p.exists() or not p.is_file():
        p = TEST2_DIR / safe_name
    if not p.exists() or not p.is_file():
        raise HTTPException(404, "Không tìm thấy file để xóa.")
    p.unlink()
    for sidecar in (TEST2_PROJECTS_DIR / f"{p.stem}.json", p.with_suffix(".json")):
        if sidecar.exists():
            try:
                sidecar.unlink()
            except Exception:
                pass
    return {"ok": True, "deleted": safe_name}


# ================================================================
# CHẾ ĐỘ TEST 3: EDITORIAL CLEAN TECH & CONTENT FACTORY
# Chạy song song hoàn toàn độc lập, không ảnh hưởng pipeline chính
# ================================================================
class Test3ComposeReq(BaseModel):
    template: str = "editorial_clean_tech"
    title: str = ""
    subtitle: str = ""
    items: list[str] = []
    badge: str = ""
    accent: str = ""
    bg: str = ""
    text_color: str = ""
    aspect: str = "9:16"
    duration: float = 6.0


class Test3RenderReq(BaseModel):
    html: str
    aspect: str = "9:16"
    duration: float = 6.0


class Test3ScoreReq(BaseModel):
    hook: str = ""


class Test3StoryboardReq(BaseModel):
    idea: str = ""
    num_scenes: int = 5


class Test3ClipComposeReq(BaseModel):
    scenes: list[dict] = []
    accent_color: str = "#3EA7DA"
    bg_color: str = "#F6F4EE"
    text_color: str = "#1A1A1A"
    aspect: str = "9:16"
    auto_play: bool = True


class Test3ClipRenderReq(BaseModel):
    scenes: list[dict] = []
    accent_color: str = "#3EA7DA"
    bg_color: str = "#F6F4EE"
    text_color: str = "#1A1A1A"
    aspect: str = "9:16"
    voice: str = "vi_female"
    speed: float = 1.0
    music_mood: str = "toi_gian"
    fps: int = 24


class Test3PreviewAudioReq(BaseModel):
    scenes: list[dict] = []
    voice: str = "vi_female"
    speed: float = 1.0


@app.get("/api/test3/templates")
def api_test3_templates():
    from .test3_engine import TEST3_TEMPLATES
    return {"templates": TEST3_TEMPLATES}


@app.get("/api/test3/meta")
def api_test3_meta():
    from .test3_engine import DEFAULT_TEST3_SCENES, TEST3_CLIPS_DIR, TEST3_PROJECTS_DIR, TEST3_TEMPLATES, list_test3_music_moods
    from .pipeline.tts import list_voices
    TEST3_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    TEST3_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    return {
        "templates": TEST3_TEMPLATES,
        "voices": list_voices(),
        "music_moods": list_test3_music_moods(),
        "default_scenes": DEFAULT_TEST3_SCENES,
        "dir": str(TEST3_CLIPS_DIR),
        "clips_dir": str(TEST3_CLIPS_DIR),
        "projects_dir": str(TEST3_PROJECTS_DIR),
    }


@app.post("/api/test3/storyboard")
def api_test3_storyboard(req: Test3StoryboardReq):
    from .test3_engine import generate_test3_storyboard
    return generate_test3_storyboard(req.idea, num_scenes=req.num_scenes)


@app.post("/api/test3/compose")
def api_test3_compose(req: Test3ComposeReq):
    from .test3_engine import build_test3_html
    html = build_test3_html(
        template_id=req.template,
        title=req.title,
        subtitle=req.subtitle,
        items=req.items if req.items else None,
        badge=req.badge,
        accent_color=req.accent,
        bg_color=req.bg,
        text_color=req.text_color,
        aspect=req.aspect,
        duration=req.duration,
    )
    return {"html": html}


@app.post("/api/test3/compose-clip")
def api_test3_compose_clip(req: Test3ClipComposeReq):
    from .test3_engine import build_test3_storyboard_html
    html = build_test3_storyboard_html(
        scenes=req.scenes,
        accent_color=req.accent_color,
        bg_color=req.bg_color,
        text_color=req.text_color,
        aspect=req.aspect,
        auto_play=req.auto_play,
    )
    return {"html": html}


@app.post("/api/test3/render")
def api_test3_render(req: Test3RenderReq):
    from .test3_engine import render_test3_to_mp4
    try:
        res = render_test3_to_mp4(
            html_content=req.html,
            aspect=req.aspect,
            duration=req.duration,
        )
        return res
    except Exception as e:
        logger.exception("Error rendering test3 video: %s", e)
        raise HTTPException(500, f"Lỗi render video test 3: {e}")


@app.post("/api/test3/render-clip")
def api_test3_render_clip(req: Test3ClipRenderReq):
    from .test3_engine import start_test3_clip_job
    job_id = start_test3_clip_job(
        scenes=req.scenes,
        accent_color=req.accent_color,
        bg_color=req.bg_color,
        text_color=req.text_color,
        aspect=req.aspect,
        voice=req.voice,
        speed=req.speed,
        music_mood=req.music_mood,
        fps=req.fps,
    )
    return {"job_id": job_id}


@app.get("/api/test3/job/{job_id}")
def api_test3_job(job_id: str):
    from .test3_engine import get_test3_job_status
    j = get_test3_job_status(job_id)
    if not j:
        raise HTTPException(404, "Không tìm thấy tiến trình render test 3.")
    return j


@app.get("/api/test3/music-preview/{mood}")
def api_test3_music_preview(mood: str):
    from .test3_engine import pick_test3_music_file
    p = pick_test3_music_file(mood)
    if not p or not p.exists():
        raise HTTPException(404, "Không tìm thấy nhạc nền.")
    return FileResponse(p)


@app.post("/api/test3/tts-preview")
def api_test3_tts_preview(req: Test3PreviewAudioReq):
    from .test3_engine import generate_test3_preview_audio
    try:
        return generate_test3_preview_audio(req.scenes, voice=req.voice, speed=req.speed)
    except Exception as e:
        raise HTTPException(500, f"Lỗi tạo âm thanh xem trước test 3: {e}")


@app.get("/api/test3/preview-cache/{filename}")
def api_test3_preview_cache(filename: str):
    from .test3_engine import TEST3_DIR
    safe = Path(filename).name
    p = TEST3_DIR / "_preview_cache" / safe
    if not p.exists() or not p.is_file():
        raise HTTPException(404, "Không tìm thấy file âm thanh.")
    return FileResponse(p, media_type="audio/mpeg", filename=safe)


@app.get("/api/test3/renders")
def api_test3_renders():
    from .test3_engine import TEST3_DIR, TEST3_CLIPS_DIR, TEST3_PROJECTS_DIR
    import json as _json
    TEST3_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    TEST3_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    clips_list = []
    projects_list = []
    seen_clips = set()
    seen_projects = set()

    mp4_candidates = list(TEST3_CLIPS_DIR.glob("*.mp4")) + list(TEST3_DIR.glob("*.mp4"))
    for f in sorted(mp4_candidates, key=lambda x: x.stat().st_mtime, reverse=True):
        if f.name in seen_clips:
            continue
        seen_clips.add(f.name)
        meta_candidates = [
            TEST3_PROJECTS_DIR / f"{f.name}.project.json",
            TEST3_CLIPS_DIR / f"{f.name}.project.json",
            TEST3_DIR / f"{f.name}.project.json",
            TEST3_PROJECTS_DIR / f.with_suffix(".json").name,
            f.with_suffix(".json"),
        ]
        proj_data = None
        for mf in meta_candidates:
            if mf.exists():
                try:
                    proj_data = _json.loads(mf.read_text(encoding="utf-8"))
                    break
                except Exception:
                    pass
        clips_list.append({
            "name": f.name,
            "title": (proj_data or {}).get("title") or (
                (proj_data or {}).get("scenes", [{}])[0].get("title") if (proj_data or {}).get("scenes") else None
            ) or f.name,
            "url": f"/api/test3/download/{f.name}",
            "size_mb": round(f.stat().st_size / (1024 * 1024), 2),
            "mtime": f.stat().st_mtime,
            "project": proj_data,
        })

    proj_candidates = (
        list(TEST3_PROJECTS_DIR.glob("*.json"))
        + list((TEST3_DIR / "drafts").glob("*.json") if (TEST3_DIR / "drafts").exists() else [])
        + list(TEST3_DIR.glob("draft_*.json"))
    )
    for jf in sorted(proj_candidates, key=lambda x: x.stat().st_mtime, reverse=True):
        if jf.name in seen_projects:
            continue
        seen_projects.add(jf.name)
        try:
            proj_data = _json.loads(jf.read_text(encoding="utf-8"))
            clip_name = proj_data.get("clip_name") or (jf.name[:-13] if jf.name.endswith(".project.json") else "")
            clip_exists = bool(clip_name and ((TEST3_CLIPS_DIR / clip_name).exists() or (TEST3_DIR / clip_name).exists()))
            projects_list.append({
                "name": jf.name,
                "title": proj_data.get("title") or (
                    (proj_data.get("scenes") or [{}])[0].get("title") if proj_data.get("scenes") else None
                ) or jf.name,
                "url": f"/api/test3/download/{clip_name}" if clip_exists else "",
                "clip_name": clip_name if clip_exists else "",
                "size_mb": 0,
                "mtime": jf.stat().st_mtime,
                "project": proj_data,
                "is_draft": True,
            })
        except Exception:
            pass

    clips_list.sort(key=lambda x: x["mtime"], reverse=True)
    projects_list.sort(key=lambda x: x["mtime"], reverse=True)
    combined = sorted(clips_list + [p for p in projects_list if not p.get("clip_name")], key=lambda x: x["mtime"], reverse=True)
    return {
        "renders": combined,
        "clips": clips_list,
        "projects": projects_list,
        "dir": str(TEST3_CLIPS_DIR),
        "clips_dir": str(TEST3_CLIPS_DIR),
        "projects_dir": str(TEST3_PROJECTS_DIR),
    }


@app.post("/api/test3/projects/save")
def api_test3_save_project(req: Test3ClipRenderReq):
    from .test3_engine import TEST3_PROJECTS_DIR, _sanitize_scenes
    import json as _json, time as _time, uuid as _uuid
    TEST3_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    scenes = _sanitize_scenes(req.scenes)
    name = f"project_{int(_time.time())}_{_uuid.uuid4().hex[:5]}.json"
    title = str((scenes[0] or {}).get("title") or "Dự án test 3").strip()[:60]
    data = {
        "title": title,
        "scenes": scenes,
        "accent_color": req.accent_color,
        "bg_color": req.bg_color,
        "text_color": req.text_color,
        "aspect": req.aspect,
        "voice": req.voice,
        "speed": req.speed,
        "music_mood": req.music_mood,
        "fps": req.fps,
    }
    (TEST3_PROJECTS_DIR / name).write_text(_json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"ok": True, "name": name, "project": data}


@app.get("/api/test3/download/{filename}")
def api_test3_download(filename: str):
    from .test3_engine import TEST3_DIR, TEST3_CLIPS_DIR
    safe_name = Path(filename).name
    p = TEST3_CLIPS_DIR / safe_name
    if not p.exists():
        p = TEST3_DIR / safe_name
    if not p.exists() or not p.is_file():
        raise HTTPException(404, "Không tìm thấy file video.")
    return FileResponse(p, media_type="video/mp4", filename=safe_name)


@app.post("/api/test3/open-folder")
def api_test3_open_folder(target: str = "clips"):
    from .test3_engine import TEST3_CLIPS_DIR, TEST3_PROJECTS_DIR
    import subprocess
    folder = TEST3_PROJECTS_DIR if target == "projects" else TEST3_CLIPS_DIR
    folder.mkdir(parents=True, exist_ok=True)
    try:
        subprocess.run(["explorer", str(folder)])
        return {"ok": True, "path": str(folder), "target": target}
    except Exception as e:
        raise HTTPException(500, str(e))


@app.delete("/api/test3/renders/{filename}")
def api_test3_delete_render(filename: str):
    from .test3_engine import TEST3_DIR, TEST3_CLIPS_DIR, TEST3_PROJECTS_DIR
    safe_name = Path(filename).name
    targets = [
        TEST3_CLIPS_DIR / safe_name,
        TEST3_PROJECTS_DIR / safe_name,
        TEST3_DIR / "drafts" / safe_name,
        TEST3_DIR / safe_name,
    ]
    deleted = False
    for p in targets:
        if p.exists() and p.is_file():
            try:
                p.unlink()
                deleted = True
                if p.suffix.lower() == ".mp4":
                    for sidecar in (
                        TEST3_PROJECTS_DIR / f"{safe_name}.project.json",
                        TEST3_CLIPS_DIR / f"{safe_name}.project.json",
                        TEST3_DIR / f"{safe_name}.project.json",
                        p.with_suffix(".json"),
                    ):
                        if sidecar.exists():
                            sidecar.unlink()
            except Exception as e:
                raise HTTPException(500, f"Không thể xóa file: {e}")
    if deleted:
        return {"ok": True, "deleted": safe_name}
    raise HTTPException(404, "Không tìm thấy file để xóa.")


@app.post("/api/test3/score-hook")
def api_test3_score_hook(req: Test3ScoreReq):
    from .test3_engine import score_hook_text
    return score_hook_text(req.hook)




