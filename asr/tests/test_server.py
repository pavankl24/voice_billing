import numpy as np
import pytest
from fastapi.testclient import TestClient

from lekka_asr.config import Settings
from lekka_asr.engines import Result
from lekka_asr.server import create_app

APP_ORIGIN = "https://lekka-voice-billing.pavankl275.workers.dev"


class FakeEngine:
    def __init__(self):
        self.calls = []

    def transcribe(self, wav, lang, hints):
        self.calls.append((wav.size, lang, hints))
        return Result(text="ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ", language=lang, confidence=0.91, duration=wav.size / 16000, speech=0.8, model="fake")

    def info(self):
        return {"engine": "fake"}

    def warm(self):
        pass


@pytest.fixture
def make():
    def _make(guard=None, **kw):
        engine = FakeEngine()
        settings = Settings(models={"kn": "fake"}, voice_check=guard is not None, **kw)
        return TestClient(create_app(settings, engine, guard)), engine

    return _make


def test_health(make):
    client, _ = make()
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["ok"] and r.json()["engine"] == "fake"


def test_multipart_upload(make, tone):
    client, engine = make()
    r = client.post("/transcribe", files={"audio": ("a.wav", tone(1.0), "audio/wav")}, data={"lang": "kn", "hints": "sakkare, akki"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["text"] == "ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ"
    assert body["confidence"] == 0.91 and "ms" in body
    size, lang, hints = engine.calls[0]
    assert abs(size - 16000) < 50 and lang == "kn" and hints == ["sakkare", "akki"]


def test_raw_body_with_query(make, tone):
    client, engine = make()
    r = client.post("/transcribe?lang=hi&hints=atta", content=tone(0.5), headers={"Content-Type": "audio/wav"})
    assert r.status_code == 200
    assert engine.calls[0][1:] == ("hi", ["atta"])


def test_lang_defaults_to_kannada(make, tone):
    client, engine = make()
    client.post("/transcribe", content=tone(0.5))
    assert engine.calls[0][1] == "kn"


@pytest.mark.parametrize(
    "kwargs,status",
    [
        ({"content": b""}, 400),
        ({"content": b"garbage" * 100}, 400),
        ({"files": {"wrong": ("a.wav", b"x")}}, 400),
    ],
)
def test_bad_requests(make, kwargs, status):
    client, engine = make()
    assert client.post("/transcribe", **kwargs).status_code == status
    assert engine.calls == []


def test_bad_lang(make, tone):
    client, _ = make()
    assert client.post("/transcribe?lang=fr", content=tone(0.5)).status_code == 400


def test_limits(make, tone):
    client, engine = make(max_bytes=20000, max_seconds=2.0)
    assert client.post("/transcribe", content=tone(1.0)).status_code == 413  # 32 KB > 20 KB
    client, engine = make(max_seconds=2.0)
    r = client.post("/transcribe", content=tone(3.0))
    assert r.status_code == 413 and "one sentence" in r.json()["error"]
    assert engine.calls == []


def test_token(make, tone):
    client, engine = make(token="s3cret")
    assert client.post("/transcribe", content=tone(0.5)).status_code == 401
    assert client.post("/transcribe", content=tone(0.5), headers={"Authorization": "Bearer nope"}).status_code == 401
    assert client.post("/transcribe", content=tone(0.5), headers={"Authorization": "Bearer s3cret"}).status_code == 200


def test_cors_preflight_from_the_app_including_private_network(make):
    client, _ = make()
    r = client.options(
        "/transcribe",
        headers={"Origin": APP_ORIGIN, "Access-Control-Request-Method": "POST", "Access-Control-Request-Private-Network": "true"},
    )
    assert r.status_code == 204
    assert r.headers["access-control-allow-origin"] == APP_ORIGIN
    assert r.headers["access-control-allow-private-network"] == "true"
    assert "Authorization" in r.headers["access-control-allow-headers"]


def test_cors_refuses_other_sites(make, tone):
    client, _ = make()
    r = client.options("/transcribe", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert r.status_code == 403
    r = client.post("/transcribe", content=tone(0.5), headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in r.headers


def test_audio_is_cleaned_before_the_engine(make, tone):
    client, engine = make()
    seen = {}
    engine.transcribe = lambda wav, lang, hints: seen.setdefault("wav", wav) is not None and Result("", lang, None, 1, 0, "fake")
    client.post("/transcribe", content=tone(1.0, amp=0.01))
    assert np.sqrt(np.mean(seen["wav"] ** 2)) > 0.05  # quiet phone audio was levelled


def test_the_apps_request_shape(make, tone):
    """What src/lib/serverSpeech.ts sends: a multipart form with a 16 kHz WAV named
    'audio', 'lang' and comma-separated 'hints' (item names first), no Content-Type
    preflight, from a browser origin."""
    client, engine = make()
    r = client.post(
        "/transcribe",
        files={"audio": ("phrase.wav", tone(0.8), "audio/wav")},
        data={"lang": "kn", "hints": "ತೊಗರಿ ಬೇಳೆ,togari bele,ಸಕ್ಕರೆ,ಕೆಜಿ"},
        headers={"Origin": "http://localhost:5180"},
    )
    assert r.status_code == 200, r.text
    assert r.headers["access-control-allow-origin"] == "http://localhost:5180"
    body = r.json()
    assert body["text"] and "ignored" not in body
    size, lang, hints = engine.calls[0]
    assert abs(size - 0.8 * 16000) < 50 and lang == "kn"
    assert hints == ["ತೊಗರಿ ಬೇಳೆ", "togari bele", "ಸಕ್ಕರೆ", "ಕೆಜಿ"]


@pytest.mark.parametrize(
    "origin",
    [
        "http://localhost:5181",
        "https://localhost:5181",
        "https://localhost",
        "capacitor://localhost",
        "https://1a2b3c4d-lekka-voice-billing.pavankl275.workers.dev",
    ],
)
def test_cors_allows_the_apps_other_addresses(make, origin):
    client, _ = make()
    r = client.options("/transcribe", headers={"Origin": origin, "Access-Control-Request-Method": "POST"})
    assert r.status_code == 204 and r.headers["access-control-allow-origin"] == origin


@pytest.mark.parametrize(
    "origin",
    ["https://evil.example/-lekka-voice-billing.pavankl275.workers.dev", "https://x-lekka-voice-billing.pavankl275.workers.dev.evil.example"],
)
def test_cors_wildcard_stays_inside_the_apps_domain(make, origin):
    client, _ = make()
    r = client.options("/transcribe", headers={"Origin": origin, "Access-Control-Request-Method": "POST"})
    assert r.status_code == 403


class BrokenGuard:
    def check(self, wav, name):
        raise OSError("voice profile unreadable")


def test_a_broken_voice_check_does_not_block_transcription(make, tone):
    client, engine = make(guard=BrokenGuard())
    r = client.post("/transcribe", files={"audio": ("phrase.wav", tone(0.5), "audio/wav")}, data={"lang": "kn"})
    assert r.status_code == 200 and r.json()["text"]
    assert len(engine.calls) == 1
