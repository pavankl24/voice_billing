"""Shopkeeper voice set-up and check, with a stand-in voiceprint (pitch bands) instead of the real model."""

import json
import math

import numpy as np
import pytest
from fastapi.testclient import TestClient

from lekka_asr.config import Settings
from lekka_asr.engines import Result
from lekka_asr.server import create_app
from lekka_asr.speaker import MIN_CLIPS, SetupError, VoiceGuard
from tests.test_server import FakeEngine

SR = 16000


def voice(freq: float, seconds: float = 3.0, mix: float | None = None) -> np.ndarray:
    """A 'voice' is a tone; `mix` blends in a second tone to make an in-between voice."""
    t = np.arange(int(seconds * SR)) / SR
    w = np.sin(2 * math.pi * freq * t)
    if mix is not None:
        w = w + np.sin(2 * math.pi * mix * t)
    return (0.3 * w).astype(np.float32)


def fake_embed(wav: np.ndarray) -> np.ndarray:
    spec = np.abs(np.fft.rfft(wav))
    bands = np.array([spec[i * 50 : (i + 1) * 50].sum() for i in range(64)], dtype=np.float32)
    return bands / (np.linalg.norm(bands) + 1e-9)


@pytest.fixture
def guard(tmp_path):
    return VoiceGuard(embed=fake_embed, store=tmp_path, trim=lambda w: w)


def set_up(guard, freq=300.0):
    for _ in range(MIN_CLIPS):
        status = guard.enroll(voice(freq))
    return status


def test_setup_needs_enough_clips_then_is_ready(guard):
    s = guard.enroll(voice(300))
    assert (s["clips"], s["ready"], s["needs"]["clips"]) == (1, False, MIN_CLIPS - 1)
    assert set_up(guard)["ready"] is True


def test_setup_rejects_a_mumble(guard):
    with pytest.raises(SetupError, match="speech"):
        guard.enroll(voice(300, seconds=0.5))
    assert guard.status()["clips"] == 0


def test_setup_rejects_someone_else_halfway(guard):
    guard.enroll(voice(300))
    guard.enroll(voice(300))
    with pytest.raises(SetupError, match="different person"):
        guard.enroll(voice(2500))
    assert guard.status()["clips"] == 2


def test_nothing_is_filtered_before_setup(guard):
    assert guard.check(voice(2500)) is None


def test_check_shopkeeper_customer_and_unsure(guard):
    set_up(guard)
    assert guard.check(voice(300)).verdict == "shopkeeper"
    assert guard.check(voice(2500)).verdict == "other"
    assert guard.check(voice(2500, seconds=0.7)).verdict == "unsure"  # too short to judge a voice
    between = VoiceGuard(embed=lambda w: np.array([0.25, math.sqrt(1 - 0.25**2)], np.float32), store=guard.store, trim=lambda w: w)
    # profile mean is (1, 0) for this stand-in: write one so the score is exactly 0.25
    (guard.store / "shopkeeper.json").write_text(
        json.dumps({"name": "shopkeeper", "created": 0, "clips": [{"at": 0, "seconds": 3, "embedding": [1.0, 0.0]}] * MIN_CLIPS})
    )
    v = between.check(voice(300))
    assert v.verdict == "unsure" and v.score == pytest.approx(0.25, abs=1e-3)


def test_voiceprint_is_kept_without_audio_and_can_be_deleted(tmp_path, guard):
    set_up(guard)
    saved = json.loads((tmp_path / "shopkeeper.json").read_text())
    assert set(saved["clips"][0]) == {"at", "seconds", "embedding"}  # numbers only, no audio
    again = VoiceGuard(embed=fake_embed, store=tmp_path, trim=lambda w: w)
    assert again.check(voice(300)).verdict == "shopkeeper"  # survives a restart
    assert again.delete() is True
    assert again.check(voice(2500)) is None
    assert not (tmp_path / "shopkeeper.json").exists()


def test_names_cannot_escape_the_folder(tmp_path, guard):
    guard.enroll(voice(300), name="../../evil")
    assert [p.name for p in tmp_path.iterdir()] == ["evil.json"]


# --- through the API -------------------------------------------------------------------

def wav_bytes(w: np.ndarray) -> bytes:
    import io
    import wave

    buf = io.BytesIO()
    with wave.open(buf, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((w * 32767).astype("<i2").tobytes())
    return buf.getvalue()


@pytest.fixture
def api(guard):
    engine = FakeEngine()
    return TestClient(create_app(Settings(models={"kn": "fake"}), engine, guard)), engine


def test_api_setup_then_customers_are_ignored(api):
    client, engine = api
    assert client.get("/voice").json()["ready"] is False
    for _ in range(MIN_CLIPS):
        r = client.post("/voice/enroll", content=wav_bytes(voice(300)))
        assert r.status_code == 200
    assert r.json()["ready"] is True

    r = client.post("/transcribe", content=wav_bytes(voice(2500)))  # a customer
    assert r.json()["text"] == "" and r.json()["speaker"]["verdict"] == "other"
    assert engine.calls == []  # not even transcribed

    r = client.post("/transcribe", content=wav_bytes(voice(300)))  # the shopkeeper
    assert r.json()["text"] and r.json()["speaker"]["verdict"] == "shopkeeper"

    r = client.post("/transcribe?voice=off", content=wav_bytes(voice(2500)))  # check switched off
    assert r.json()["text"] and "speaker" not in r.json()

    assert client.delete("/voice").json() == {"deleted": True}
    assert client.post("/transcribe", content=wav_bytes(voice(2500))).json()["text"]  # no set-up: nothing filtered


def test_api_setup_errors(api):
    client, _ = api
    r = client.post("/voice/enroll", content=wav_bytes(voice(300, seconds=0.4)))
    assert r.status_code == 422 and "speech" in r.json()["error"]


def test_api_voice_off():
    client = TestClient(create_app(Settings(models={"kn": "fake"}, voice_check=False), FakeEngine()))
    assert client.get("/voice").status_code == 404
