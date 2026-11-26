"""Tổng hợp bộ SFX & nhạc nền riêng của Hinton (tự tạo bằng code -> không dính bản quyền).

Chạy: python scripts/gen_audio.py   (ghi vào assets/sfx/<ma>/*.wav và assets/music/<tam_trang>/*.wav)
Người dùng có thể thả thêm file mp3/wav vào đúng thư mục để mở rộng thư viện.
"""
from __future__ import annotations

import wave
from pathlib import Path

import numpy as np

SR = 48000
ROOT = Path(__file__).resolve().parent.parent
rng = np.random.default_rng(7)


def save(path: Path, x: np.ndarray, peak: float = 0.89) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    m = np.max(np.abs(x)) or 1.0
    x = (x / m * peak * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(x.tobytes())


def t(d: float) -> np.ndarray:
    return np.arange(int(SR * d)) / SR


def env(n: int, a: float, r: float, d: float) -> np.ndarray:
    """Đường bao attack/decay mũ."""
    tt = np.arange(n) / SR
    att = np.clip(tt / max(a, 1e-4), 0, 1)
    return att * np.exp(-np.maximum(tt - a, 0) / max(r, 1e-4)) * (tt < d)


def lowpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def sweep_noise(d: float, f0: float, f1: float, rise: float) -> np.ndarray:
    """Tiếng gió lia: nhiễu lọc thông dải quét tần số (FFT theo khung)."""
    n = int(SR * d)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    hop, win = 512, 2048
    w = np.hanning(win)
    for st in range(0, n - win, hop):
        frac = st / n
        fc = f0 * (f1 / f0) ** frac
        spec = np.fft.rfft(noise[st:st + win] * w)
        freqs = np.fft.rfftfreq(win, 1 / SR)
        spec *= np.exp(-((np.log(freqs + 1) - np.log(fc)) ** 2) / 0.35)
        out[st:st + win] += np.fft.irfft(spec) * w
    e = np.sin(np.pi * np.clip(np.arange(n) / n, 0, 1)) ** rise
    return out * e


# ----------------------------------------------------------------- SFX
def sfx_pop(v: int) -> np.ndarray:
    d = 0.16
    f0 = 520 + 90 * v
    tt = t(d)
    f = f0 * np.exp(-tt * 18) + f0 * 0.6
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * env(len(tt), 0.002, 0.04, d)
    click = rng.standard_normal(len(tt)) * env(len(tt), 0.0005, 0.004, d) * 0.4
    return x + click


def sfx_click(v: int) -> np.ndarray:
    d = 0.06
    tt = t(d)
    x = np.sin(2 * np.pi * (2400 + 300 * v) * tt) * env(len(tt), 0.0005, 0.008, d)
    return x + rng.standard_normal(len(tt)) * env(len(tt), 0.0003, 0.003, d) * 0.5


def sfx_ting(v: int) -> np.ndarray:
    d = 1.1
    tt = t(d)
    f = [1568, 1760, 2093, 1976, 2349][v % 5]
    x = sum(a * np.sin(2 * np.pi * f * k * tt) * np.exp(-tt * (3 + 2 * k)) for k, a in ((1, 1), (2.76, .35), (5.4, .12)))
    return x * np.clip(tt / 0.002, 0, 1)


def sfx_whoosh(v: int) -> np.ndarray:
    d = 0.45 + 0.08 * v
    return sweep_noise(d, 300 + 60 * v, 3500 + 400 * v, 1.6)


def sfx_swoosh(v: int) -> np.ndarray:
    d = 0.3 + 0.04 * v
    return sweep_noise(d, 2200 + 200 * v, 600, 1.2) * 0.9


def sfx_boom(v: int) -> np.ndarray:
    d = 1.0
    tt = t(d)
    f = 48 + 8 * v + 90 * np.exp(-tt * 9)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(tt), 0.003, 0.32, d)
    hit = lowpass(rng.standard_normal(len(tt)), 900) * env(len(tt), 0.001, 0.05, d) * 2
    return np.tanh((x + hit) * 1.6)


def sfx_buzz(v: int) -> np.ndarray:
    d = 0.45
    tt = t(d)
    f = 110 + 20 * v
    x = np.sign(np.sin(2 * np.pi * f * tt)) * 0.6 + np.sin(2 * np.pi * f * 1.5 * tt) * 0.4
    return lowpass(x, 1800) * env(len(tt), 0.005, 0.35, d)


def sfx_cash(v: int) -> np.ndarray:
    d = 1.2
    tt = t(d)
    out = np.zeros(len(tt))
    # tiếng "cạch" ngăn kéo + chuông
    n1 = int(0.05 * SR)
    out[:n1] += lowpass(rng.standard_normal(n1), 3000) * np.exp(-np.arange(n1) / SR * 60)
    bell = sfx_ting(v + 2)
    st = int(0.08 * SR)
    out[st:st + len(bell)] += bell[: len(out) - st] * 0.8
    for k in range(5):  # tiếng xu leng keng
        s = int((0.18 + 0.07 * k + 0.01 * v) * SR)
        f = 3200 + 400 * ((k + v) % 4)
        n = int(0.12 * SR)
        seg = np.sin(2 * np.pi * f * np.arange(n) / SR) * np.exp(-np.arange(n) / SR * 40) * 0.3
        out[s:s + n] += seg[: max(0, len(out) - s)]
    return out


def sfx_camera(v: int) -> np.ndarray:
    d = 0.35
    out = np.zeros(int(SR * d))
    for k, (s, g) in enumerate(((0.0, 1.0), (0.09 + 0.01 * v, 0.7))):
        n = int(0.05 * SR)
        st = int(s * SR)
        seg = lowpass(rng.standard_normal(n), 2500 + 800 * k) * np.exp(-np.arange(n) / SR * 90) * g
        out[st:st + n] += seg
    return out


SFX = {"pop": sfx_pop, "click": sfx_click, "ting": sfx_ting, "whoosh": sfx_whoosh, "swoosh": sfx_swoosh,
       "boom": sfx_boom, "buzz": sfx_buzz, "cash": sfx_cash, "camera": sfx_camera}


# ----------------------------------------------------------------- NHẠC
NOTE = {n: i for i, n in enumerate(["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}


def hz(name: str, octave: int) -> float:
    return 440.0 * 2 ** ((NOTE[name] + 12 * (octave + 1) - 69) / 12)


def chord(root: str, minor: bool, octave: int = 3) -> list[float]:
    r = NOTE[root] + 12 * (octave + 1)
    ivs = (0, 3, 7, 10) if minor else (0, 4, 7, 11)
    return [440.0 * 2 ** ((r + i - 69) / 12) for i in ivs]


def pad(freqs: list[float], d: float, bright: float = 0.25) -> np.ndarray:
    tt = t(d)
    x = np.zeros(len(tt))
    for f in freqs:
        for det in (-0.3, 0.3):
            ph = rng.uniform(0, 2 * np.pi)
            x += np.sin(2 * np.pi * (f + det) * tt + ph) + bright * np.sin(2 * np.pi * 2 * (f + det) * tt + ph)
    a = np.minimum(1, np.minimum(tt / 0.6, (d - tt) / 0.6).clip(0))
    return x * a / len(freqs)


def pluck(f: float, d: float, decay: float = 4.0) -> np.ndarray:
    tt = t(d)
    x = sum(np.sin(2 * np.pi * f * k * tt) / k ** 1.4 for k in range(1, 6))
    return x * np.exp(-tt * decay) * np.clip(tt / 0.004, 0, 1)


def kick() -> np.ndarray:
    tt = t(0.35)
    f = 50 + 110 * np.exp(-tt * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 9)


def hat(open_: bool = False) -> np.ndarray:
    tt = t(0.25 if open_ else 0.06)
    n = rng.standard_normal(len(tt))
    n = n - lowpass(n, 6000)
    return n * np.exp(-tt * (12 if open_ else 70)) * 0.35


def clap() -> np.ndarray:
    tt = t(0.2)
    n = lowpass(rng.standard_normal(len(tt)), 3500) - lowpass(rng.standard_normal(len(tt)), 700)
    return n * np.exp(-tt * 25) * 0.6


def place(buf: np.ndarray, x: np.ndarray, at: float, gain: float = 1.0) -> None:
    s = int(at * SR)
    if s >= len(buf):
        return
    n = min(len(x), len(buf) - s)
    buf[s:s + n] += x[:n] * gain


def song(prog: list[tuple[str, bool]], bpm: float, bars_per_chord: int, loops: int, style: str) -> np.ndarray:
    beat = 60 / bpm
    bar = 4 * beat
    total = len(prog) * bars_per_chord * bar * loops
    buf = np.zeros(int(SR * (total + 2)))
    tpos = 0.0
    for _ in range(loops):
        for root, minor in prog:
            seg = bars_per_chord * bar
            ch = chord(root, minor)
            place(buf, pad(ch, seg + 0.5, 0.15 if style in ("sang", "toigian") else 0.3), tpos,
                  0.5 if style != "nangdong" else 0.32)
            bass = ch[0] / 2
            for b in range(bars_per_chord * 4):
                bt = tpos + b * beat
                if style == "nangdong":
                    place(buf, kick(), bt, 0.9)
                    place(buf, hat(), bt + beat / 2, 0.8)
                    if b % 2 == 1:
                        place(buf, clap(), bt, 0.7)
                    place(buf, pluck(bass, beat * 0.9, 6), bt, 0.55)
                    place(buf, pluck(ch[(b * 2) % 4] * 2, beat * 0.5, 9), bt + beat / 2, 0.22)
                elif style == "camhung":
                    for k in range(2):
                        place(buf, pluck(ch[(b * 2 + k) % 4] * 2, beat * 1.4, 3.2), bt + k * beat / 2, 0.3)
                    if b % 4 == 0:
                        place(buf, kick(), bt, 0.35)
                        place(buf, pluck(bass, bar, 1.5), bt, 0.4)
                elif style == "sang":
                    if b % 2 == 0:
                        place(buf, pluck(ch[(b // 2) % 4] * 2, beat * 2.2, 2.2), bt, 0.28)
                    if b % 4 == 0:
                        place(buf, pluck(bass, bar, 1.2), bt, 0.38)
                    place(buf, hat(), bt + beat / 2, 0.25)
                else:  # toigian
                    if b % 4 in (0, 3):
                        place(buf, pluck(ch[(b + 1) % 4] * 2, beat * 2.5, 2.5), bt, 0.24)
            tpos += seg
    buf = buf[: int(SR * total)]
    fade = int(SR * 1.5)
    buf[-fade:] *= np.linspace(1, 0, fade)
    stereo = np.stack([buf, np.roll(buf, int(0.012 * SR))], axis=1)  # độ rộng stereo nhẹ
    return stereo


MUSIC = {
    "sang_trong": [([("D", False), ("A", False), ("B", True), ("G", False)], 84, 2, 3, "sang"),
                   ([("F", False), ("C", False), ("D", True), ("A#", False)], 76, 2, 3, "sang")],
    "nang_dong": [([("A", True), ("F", False), ("C", False), ("G", False)], 118, 1, 6, "nangdong"),
                  ([("E", True), ("C", False), ("G", False), ("D", False)], 124, 1, 6, "nangdong")],
    "truyen_cam_hung": [([("C", False), ("G", False), ("A", True), ("F", False)], 92, 2, 3, "camhung"),
                        ([("G", False), ("D", False), ("E", True), ("C", False)], 96, 2, 3, "camhung")],
    "toi_gian": [([("A", True), ("D", True), ("F", False), ("E", True)], 72, 2, 3, "toigian")],
}


def main() -> None:
    for code, fn in SFX.items():
        for v in range(5):
            save(ROOT / "assets" / "sfx" / code / f"{code}_{v + 1}.wav", fn(v), 0.8)
    for mood, songs in MUSIC.items():
        for i, (prog, bpm, bpc, loops, style) in enumerate(songs):
            save(ROOT / "assets" / "music" / mood / f"hinton_{mood}_{i + 1}.wav", song(prog, bpm, bpc, loops, style), 0.7)
            print("nhạc", mood, i + 1)
    print("Xong.")


if __name__ == "__main__":
    main()
