"""Tải sẵn mô hình nghe chữ phù hợp với máy (bộ cài gọi bước này để lần dựng đầu không phải chờ)."""
from .config import MODELS_DIR, load_settings
from .pipeline.transcribe import no_av, pick_device, pick_model


def main() -> None:
    no_av()
    from faster_whisper import WhisperModel

    s = load_settings()
    device, compute = pick_device()
    name = pick_model(s.get("whisper_model", "auto"), device)
    print(f"Đang tải mô hình nghe chữ: {name} ({device}) — khoảng 1,5 GB, vui lòng chờ…", flush=True)
    try:
        WhisperModel(name, device=device, compute_type=compute, download_root=str(MODELS_DIR))
    except Exception:
        if device == "cuda":  # thiếu thư viện CUDA -> tải bản cho CPU
            name = pick_model(s.get("whisper_model", "auto"), "cpu")
            WhisperModel(name, device="cpu", compute_type="int8", download_root=str(MODELS_DIR))
        else:
            raise
    print("Đã tải xong mô hình.", flush=True)


if __name__ == "__main__":
    main()
