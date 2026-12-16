"""Audio in: any format the phone sends (webm/opus, ogg, mp4/aac, wav) -> 16 kHz mono float32.

Audio is decoded in memory and never written to disk.
"""

from __future__ import annotations

import io

import numpy as np

SAMPLE_RATE = 16000


class AudioError(ValueError):
    """The upload is not audio we can read, or it is empty."""


def decode(data: bytes) -> np.ndarray:
    if not data:
        raise AudioError("empty audio")
    from faster_whisper.audio import decode_audio  # PyAV inside; no ffmpeg install needed

    try:
        wav = decode_audio(io.BytesIO(data), sampling_rate=SAMPLE_RATE)
    except Exception as e:  # PyAV raises many kinds of errors for bad input
        raise AudioError(f"could not read audio: {type(e).__name__}") from e
    if wav.size == 0:
        raise AudioError("no audio samples")
    return wav.astype(np.float32, copy=False)


def duration(wav: np.ndarray) -> float:
    return wav.size / SAMPLE_RATE


def clean(wav: np.ndarray, cutoff_hz: float = 80.0, target_rms: float = 0.1, max_gain: float = 20.0) -> np.ndarray:
    """Remove hum and rumble below `cutoff_hz`, then level the volume.

    Cheap phones record quietly and with low-frequency noise (fans, traffic, the
    fridge). No noise-suppression beyond this: Whisper copes with noise better
    than with the artefacts a denoiser leaves; noise robustness comes from the
    model and from training with shop noise (`finetune.py --noise-dir`).
    """
    if wav.size == 0:
        return wav
    x = wav.astype(np.float32) - float(np.mean(wav))
    n = x.size
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, 1.0 / SAMPLE_RATE)
    # smooth ramp from cutoff/2 to cutoff so there is no ringing
    ramp = np.clip((freqs - cutoff_hz / 2) / (cutoff_hz / 2), 0.0, 1.0)
    x = np.fft.irfft(spec * ramp, n).astype(np.float32)
    rms = float(np.sqrt(np.mean(x * x)))
    if rms > 1e-6:
        x *= min(max_gain, target_rms / rms)
    peak = float(np.max(np.abs(x)))
    if peak > 0.99:
        x *= 0.99 / peak
    return x
