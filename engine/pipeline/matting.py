# -*- coding: utf-8 -*-
"""Tách nền chủ thể thông minh (Background Removal cục bộ 100% Offline) bằng RMBG-1.4 qua ONNX Runtime."""
from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Optional

import cv2
import numpy as np
import onnxruntime as ort

from ..config import MODELS_DIR

logger = logging.getLogger("hinton.matting")

_SESSION: Optional[ort.InferenceSession] = None
_MODEL_PATH: Optional[Path] = None


def get_model_path() -> Path:
    """Lấy hoặc tự tải model RMBG-1.4 quantized ONNX (~42MB) về thư mục models."""
    global _MODEL_PATH
    if _MODEL_PATH and _MODEL_PATH.exists():
        return _MODEL_PATH

    model_dir = MODELS_DIR / "rmbg-1.4" / "onnx"
    local_model = model_dir / "model_quantized.onnx"
    if local_model.exists():
        _MODEL_PATH = local_model
        return _MODEL_PATH

    logger.info("Đang tải model RMBG-1.4 ONNX về %s...", model_dir)
    model_dir.mkdir(parents=True, exist_ok=True)
    try:
        from huggingface_hub import hf_hub_download
        downloaded = hf_hub_download(
            repo_id="briaai/RMBG-1.4",
            filename="onnx/model_quantized.onnx",
            local_dir=str(MODELS_DIR / "rmbg-1.4"),
        )
        _MODEL_PATH = Path(downloaded)
        return _MODEL_PATH
    except Exception as e:
        logger.error("Không thể tải model RMBG-1.4: %s", e)
        raise RuntimeError(f"Chưa có model tách nền và không tải được: {e}")


def get_session() -> ort.InferenceSession:
    """Khởi tạo session ONNX Runtime, ưu tiên CUDA/DirectML rồi tới CPU."""
    global _SESSION
    if _SESSION is not None:
        return _SESSION

    model_file = get_model_path()
    available_providers = ort.get_available_providers()
    providers = []
    if "CUDAExecutionProvider" in available_providers:
        providers.append("CUDAExecutionProvider")
    if "DmlExecutionProvider" in available_providers:
        providers.append("DmlExecutionProvider")
    providers.append("CPUExecutionProvider")

    opts = ort.SessionOptions()
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    opts.inter_op_num_threads = min(os.cpu_count() or 4, 8)
    _SESSION = ort.InferenceSession(str(model_file), sess_options=opts, providers=providers)
    return _SESSION


def remove_background(
    image_input: str | Path | np.ndarray,
    output_path: Optional[str | Path] = None,
    edge_feather: int = 1,
) -> Path:
    """Tách nền ảnh, trả về đường dẫn file PNG trong suốt.
    
    Args:
        image_input: Đường dẫn ảnh đầu vào hoặc mảng numpy BGR.
        output_path: Đường dẫn lưu ảnh PNG. Nếu None, tự sinh cùng thư mục có đuôi _cutout.png.
        edge_feather: Làm mịn biên nhẹ nhàng để tránh răng cưa (mặc định 1px).
    """
    if isinstance(image_input, (str, Path)):
        in_p = Path(image_input)
        img = cv2.imread(str(in_p))
        if img is None:
            raise FileNotFoundError(f"Không thể mở ảnh: {image_input}")
        if output_path is None:
            output_path = in_p.parent / f"{in_p.stem}_cutout.png"
    else:
        img = image_input
        if output_path is None:
            raise ValueError("Cần truyền output_path khi image_input là numpy array")

    out_p = Path(output_path)
    h, w = img.shape[:2]

    # Preprocessing chuẩn cho RMBG-1.4: 1024x1024, RGB, normalized
    resized = cv2.resize(img, (1024, 1024), interpolation=cv2.INTER_LINEAR)
    rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    normalized = (rgb - 0.5) / 1.0
    chw = np.transpose(normalized, (2, 0, 1))
    batch = np.expand_dims(chw, axis=0).astype(np.float32)

    sess = get_session()
    out = sess.run(None, {"input": batch})[0]

    # Post-processing mask
    mask = out[0, 0]
    denom = mask.max() - mask.min() + 1e-8
    mask = (mask - mask.min()) / denom
    mask = cv2.resize(mask, (w, h), interpolation=cv2.INTER_LINEAR)

    if edge_feather > 0:
        ksize = edge_feather * 2 + 1
        mask = cv2.GaussianBlur(mask, (ksize, ksize), 0)

    alpha = (np.clip(mask, 0.0, 1.0) * 255).astype(np.uint8)

    # Ghép BGR + Alpha
    rgba = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = alpha

    out_p.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out_p), rgba)
    logger.info("Đã tách nền thành công: %s", out_p)
    return out_p


def extract_person_cutout_video(
    source_video: str | Path,
    start_sec: float,
    end_sec: float,
    output_webm: str | Path,
    target_width: int = 406,
    target_height: int = 720,
    fps: float = 30.0,
) -> Path:
    """Tách nền người nói cho đoạn video ngắn, xuất ra file WebM có kênh Alpha trong suốt.
    
    Dùng FFmpeg stream decoding + MediaPipe Selfie Segmentation + VP9 yuva420p cực nhanh (25-30+ FPS).
    """
    out_p = Path(output_webm)
    out_p.parent.mkdir(parents=True, exist_ok=True)
    
    import subprocess
    import mediapipe as mp
    from mediapipe.tasks import python
    from mediapipe.tasks.python import vision
    from ..config import ffmpeg_bin

    model_path = MODELS_DIR / "selfie_segmenter.tflite"
    if not model_path.exists():
        import urllib.request
        url = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite"
        urllib.request.urlretrieve(url, model_path)
    
    base_options = python.BaseOptions(model_asset_path=str(model_path))
    options = vision.ImageSegmenterOptions(base_options=base_options, output_category_mask=True)
    segmenter = vision.ImageSegmenter.create_from_options(options)

    # Lấy kích thước gốc để giữ đúng tỉ lệ khung hình (khỏi bị méo hình)
    cap = cv2.VideoCapture(str(source_video))
    orig_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)) or target_width
    orig_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or target_height
    cap.release()

    th = min(720, orig_h)
    tw = int(round(orig_w * (th / orig_h))) // 2 * 2
    th = th // 2 * 2

    dur = max(0.2, end_sec - start_sec)
    ffmpeg_exe = ffmpeg_bin()

    # Tiến trình decode khung hình từ video gốc qua FFmpeg
    dec_cmd = [
        ffmpeg_exe, "-y",
        "-ss", f"{max(0.0, start_sec):.3f}",
        "-t", f"{dur:.3f}",
        "-i", str(source_video),
        "-vf", f"fps={fps},scale={tw}:{th}",
        "-f", "rawvideo",
        "-pix_fmt", "bgr24",
        "-"
    ]
    dec_proc = subprocess.Popen(dec_cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)

    # Tiến trình encode WebM trong suốt VP9
    enc_cmd = [
        ffmpeg_exe, "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-s", f"{tw}x{th}",
        "-pix_fmt", "bgra",
        "-r", f"{fps}",
        "-i", "-",
        "-c:v", "libvpx-vp9",
        "-pix_fmt", "yuva420p",
        "-crf", "30",
        "-b:v", "0",
        "-deadline", "realtime",
        "-cpu-used", "8",
        str(out_p)
    ]
    enc_proc = subprocess.Popen(enc_cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)

    frame_bytes = tw * th * 3
    n_frames = 0

    try:
        while True:
            raw = dec_proc.stdout.read(frame_bytes)
            if not raw or len(raw) < frame_bytes:
                break
            n_frames += 1
            bgr = np.frombuffer(raw, dtype=np.uint8).reshape((th, tw, 3))
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            
            mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            seg_res = segmenter.segment(mp_img)
            mask = seg_res.category_mask.numpy_view()
            
            alpha = (mask > 0).astype(np.uint8) * 255
            alpha = cv2.GaussianBlur(alpha, (5, 5), 0)
            
            bgra = cv2.cvtColor(bgr, cv2.COLOR_BGR2BGRA)
            bgra[:, :, 3] = alpha
            enc_proc.stdin.write(bgra.tobytes())
    finally:
        if dec_proc.stdout:
            dec_proc.stdout.close()
        dec_proc.wait()
        if enc_proc.stdin:
            enc_proc.stdin.close()
        enc_proc.wait()

    if enc_proc.returncode != 0:
        raise RuntimeError(f"FFmpeg encoding failed with code {enc_proc.returncode}")

    logger.info("Đã tạo video tách nền người: %s (%d frames)", out_p, n_frames)
    return out_p
