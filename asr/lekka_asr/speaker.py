"""Shopkeeper voice check: bill only what the shopkeeper says, ignore customers.

Set-up (like "Hey Siri" set-up): the shopkeeper records a few sentences; each
becomes a voiceprint (192 numbers from an ECAPA speaker model). Every sentence
after that is compared with the voiceprint:

    score >= threshold            -> "shopkeeper"  (billed)
    score <  threshold - margin   -> "other"       (ignored: customer, helper, TV)
    in between                    -> "unsure"      (transcribed; the app decides)

Only the voiceprint numbers are stored (asr/data/voice/<name>.json), never the
audio. Deleting the file removes the voice completely.
"""

from __future__ import annotations

import json
import os
import re
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import numpy as np

from . import audio
from .config import ASR_DIR, MODELS_DIR

VOICE_DIR = ASR_DIR / "data" / "voice"
MIN_CLIPS = 5  # sentences to record at set-up
MIN_SECONDS = 12.0  # of speech in total
MIN_CLIP_SPEECH = 1.0  # a clip with less speech than this isn't used
SAME_VOICE = 0.25  # a set-up clip further than this from the others is someone else
# Under this much speech ("ಸರಿ", "ಹೂಂ") a voice can't be judged reliably: never "other", at most "unsure".
# Measured: the shopkeeper's 0.8 s "ಸರಿ" scored 0.16 while his longer sentences scored 0.37-0.85.
SHORT_SPEECH = 1.0

_SAFE = re.compile(r"[^A-Za-z0-9_-]")


@dataclass
class Verdict:
    verdict: str  # shopkeeper | other | unsure
    score: float
    speech: float

    def to_json(self) -> dict:
        return {"verdict": self.verdict, "score": round(self.score, 3), "speech": round(self.speech, 2)}


class SetupError(ValueError):
    """A set-up clip can't be used (too short, or a different voice)."""


def speech_only(wav: np.ndarray) -> np.ndarray:
    """Drop silence so pauses and room noise don't blur the voiceprint."""
    from faster_whisper.vad import VadOptions, get_speech_timestamps

    ts = get_speech_timestamps(wav, VadOptions(min_silence_duration_ms=300, speech_pad_ms=100))
    if not ts:
        return wav[:0]
    return np.concatenate([wav[t["start"] : t["end"]] for t in ts])


class EcapaEmbedder:
    """SpeechBrain ECAPA-TDNN trained on VoxCeleb (Apache-2.0), ~80 MB, ~50 ms a sentence on CPU."""

    SOURCE = "speechbrain/spkrec-ecapa-voxceleb"

    def __init__(self, device: str = "cpu"):
        self.device = device
        self._model = None
        self._lock = threading.Lock()

    def _load(self):
        with self._lock:
            if self._model is None:
                os.environ.setdefault("HF_HOME", str(MODELS_DIR / "hub"))
                from speechbrain.inference.speaker import EncoderClassifier
                from speechbrain.utils.fetching import LocalStrategy

                self._model = EncoderClassifier.from_hparams(
                    source=self.SOURCE,
                    savedir=str(MODELS_DIR / "spkrec-ecapa"),
                    run_opts={"device": self.device},
                    local_strategy=LocalStrategy.COPY,  # Windows can't make symlinks without admin
                )
            return self._model

    def __call__(self, wav: np.ndarray) -> np.ndarray:
        import torch

        model = self._load()
        with torch.inference_mode():
            e = model.encode_batch(torch.from_numpy(np.ascontiguousarray(wav)).unsqueeze(0)).squeeze().cpu().numpy()
        return e / (np.linalg.norm(e) + 1e-9)


class VoiceGuard:
    def __init__(
        self,
        embed: Callable[[np.ndarray], np.ndarray] | None = None,
        store: Path = VOICE_DIR,
        threshold: float = 0.30,
        margin: float = 0.10,
        trim: Callable[[np.ndarray], np.ndarray] = speech_only,
    ):
        self.embed = embed or EcapaEmbedder()
        self.store = store
        self.threshold = threshold
        self.margin = margin
        self.trim = trim
        self._lock = threading.Lock()

    # --- profile files ----------------------------------------------------------

    def _path(self, name: str) -> Path:
        safe = _SAFE.sub("", name)[:40] or "shopkeeper"
        return self.store / f"{safe}.json"

    def _read(self, name: str) -> dict:
        p = self._path(name)
        if p.is_file():
            return json.loads(p.read_text(encoding="utf-8"))
        return {"name": name, "created": time.time(), "clips": []}

    def _write(self, profile: dict) -> None:
        self.store.mkdir(parents=True, exist_ok=True)
        tmp = self._path(profile["name"]).with_suffix(".tmp")
        tmp.write_text(json.dumps(profile), encoding="utf-8")
        tmp.replace(self._path(profile["name"]))

    @staticmethod
    def _voice(profile: dict) -> np.ndarray | None:
        if not profile["clips"]:
            return None
        v = np.mean([np.asarray(c["embedding"], dtype=np.float32) for c in profile["clips"]], axis=0)
        return v / (np.linalg.norm(v) + 1e-9)

    def status(self, name: str = "shopkeeper") -> dict:
        p = self._read(name)
        seconds = sum(c["seconds"] for c in p["clips"])
        return {
            "name": p["name"],
            "clips": len(p["clips"]),
            "seconds": round(seconds, 1),
            "ready": self.ready(p),
            "needs": {"clips": max(0, MIN_CLIPS - len(p["clips"])), "seconds": round(max(0.0, MIN_SECONDS - seconds), 1)},
        }

    @staticmethod
    def ready(profile: dict) -> bool:
        return len(profile["clips"]) >= MIN_CLIPS and sum(c["seconds"] for c in profile["clips"]) >= MIN_SECONDS

    def delete(self, name: str = "shopkeeper") -> bool:
        p = self._path(name)
        if p.is_file():
            p.unlink()
            return True
        return False

    # --- set-up and check ----------------------------------------------------------

    def enroll(self, wav: np.ndarray, name: str = "shopkeeper") -> dict:
        speech = self.trim(wav)
        secs = audio.duration(speech)
        if secs < MIN_CLIP_SPEECH:
            raise SetupError(f"only {secs:.1f} s of speech; say the whole sentence")
        e = self.embed(speech)
        with self._lock:
            profile = self._read(name)
            voice = self._voice(profile)
            if voice is not None and len(profile["clips"]) >= 2 and float(e @ voice) < SAME_VOICE:
                raise SetupError("this sounds like a different person; the shopkeeper should record every set-up sentence")
            profile["clips"].append({"at": time.time(), "seconds": round(secs, 2), "embedding": [round(float(x), 6) for x in e]})
            self._write(profile)
        return self.status(name)

    def check(self, wav: np.ndarray, name: str = "shopkeeper") -> Verdict | None:
        """None when this shop has no finished voice set-up (then nothing is filtered)."""
        profile = self._read(name)
        if not self.ready(profile):
            return None
        speech = self.trim(wav)
        secs = audio.duration(speech)
        if secs < 0.3:
            return Verdict("unsure", 0.0, secs)
        score = float(self.embed(speech) @ self._voice(profile))
        if score >= self.threshold:
            verdict = "shopkeeper"
        elif score < self.threshold - self.margin and secs >= SHORT_SPEECH:
            verdict = "other"
        else:
            verdict = "unsure"
        return Verdict(verdict, score, secs)
