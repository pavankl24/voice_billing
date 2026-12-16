import io
import math
import sys
import wave
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def wav_bytes(seconds: float = 1.0, freq: float = 440.0, rate: int = 16000, amp: float = 0.3) -> bytes:
    t = np.arange(int(seconds * rate)) / rate
    pcm = (amp * np.sin(2 * math.pi * freq * t) * 32767).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


@pytest.fixture
def tone():
    return wav_bytes
