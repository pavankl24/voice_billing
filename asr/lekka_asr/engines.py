"""Recognition engines.

* whisper (default): faster-whisper (CTranslate2), int8 on CPU. Any Whisper model
  converted with `convert_model.py`; the recommended one is the Kannada fine-tune
  of Whisper small. Supports shop-word hints and voice-activity detection.
* indic: AI4Bharat IndicConformer (22 Indian languages) through transformers.
  Needs torch, torchaudio, onnxruntime and a Hugging Face login (gated model).
"""

from __future__ import annotations

import math
import os
import re
import threading
import unicodedata
from dataclasses import asdict, dataclass, field
from typing import Protocol

import numpy as np

from . import audio
from .config import MODELS_DIR, Settings
from .hints import build_hotwords


@dataclass
class Segment:
    start: float
    end: float
    text: str
    confidence: float


@dataclass
class Result:
    text: str
    language: str
    confidence: float | None  # 0..1, None when the engine gives no score
    duration: float  # seconds of audio received
    speech: float  # seconds of speech found
    model: str
    segments: list[Segment] = field(default_factory=list)

    def to_json(self) -> dict:
        d = asdict(self)
        d["duration"] = round(self.duration, 2)
        d["speech"] = round(self.speech, 2)
        if self.confidence is not None:
            d["confidence"] = round(self.confidence, 3)
        return d


class Engine(Protocol):
    def transcribe(self, wav: np.ndarray, lang: str, hints: list[str]) -> Result: ...

    def info(self) -> dict: ...

    def warm(self) -> None: ...


# What Whisper writes for silence or noise it can't read. Dropped when it is the whole answer.
HALLUCINATIONS = {
    "thank you",
    "thanks for watching",
    "thank you for watching",
    "subtitles by the amaraorg community",
    "you",
    "bye",
    "ಧನ್ಯವಾದಗಳು",
    "ಧನ್ಯವಾದ",
    "धन्यवाद",
    "शुक्रिया",
}

_PUNCT_END = re.compile(r"[\s.,!?।|]+$")
_SPACES = re.compile(r"\s+")


def _no_punct(text: str) -> str:
    # by Unicode category: \w would also drop Kannada/Hindi vowel signs and viramas
    return "".join(c for c in text if not unicodedata.category(c).startswith("P")).strip()


def tidy(text: str) -> str:
    """Collapse spaces, drop trailing full stops and a lone hallucinated phrase."""
    t = _SPACES.sub(" ", text).strip()
    t = _PUNCT_END.sub("", t)
    if _no_punct(t.casefold()) in HALLUCINATIONS:
        return ""
    return collapse_loops(t)


def collapse_loops(text: str, keep: int = 2) -> str:
    """A decoding loop repeats one word ("ಐಟ್ ಐಟ್ ಐಟ್ ಐಟ್ ..."): keep at most `keep` in a row.
    Real counter speech never says the same word three times running."""
    out: list[str] = []
    for w in text.split(" "):
        if len(out) >= keep and all(x == w for x in out[-keep:]):
            continue
        out.append(w)
    return " ".join(out)


def keep_segment(avg_logprob: float, no_speech_prob: float, compression_ratio: float) -> bool:
    """Whisper's own signals for "this was not speech" and "this is a repetition loop"."""
    if no_speech_prob > 0.6 and avg_logprob < -0.7:
        return False
    if compression_ratio > 2.6:
        return False
    return avg_logprob > -1.6


def logprob_to_confidence(avg_logprob: float) -> float:
    return float(min(1.0, max(0.0, math.exp(avg_logprob))))


class WhisperEngine:
    name = "whisper"

    def __init__(self, settings: Settings):
        self.settings = settings
        self._models: dict[str, object] = {}
        self._devices: dict[str, str] = {}
        self._lock = threading.Lock()

    def _open(self, path: str, device: str):
        from faster_whisper import WhisperModel

        compute = self.settings.compute_type
        if compute == "default":
            compute = "int8" if device == "cpu" else "int8_float16"
        return WhisperModel(
            path,
            device=device,
            compute_type=compute,
            cpu_threads=self.settings.cpu_threads,
            download_root=str(MODELS_DIR / "hub"),
        )

    def _load(self, path: str):
        with self._lock:
            m = self._models.get(path)
            if m is None:
                MODELS_DIR.mkdir(parents=True, exist_ok=True)
                device = self.settings.device
                if device == "auto":
                    # A GPU without NVIDIA's CUDA libraries only fails at the first
                    # sentence, so try one second of silence now and fall back to CPU.
                    device = "cpu"
                    try:
                        import ctranslate2

                        if ctranslate2.get_cuda_device_count() > 0:
                            gpu = self._open(path, "cuda")
                            list(gpu.transcribe(np.zeros(audio.SAMPLE_RATE, dtype=np.float32), language="en")[0])
                            m, device = gpu, "cuda"
                    except Exception:
                        m = None
                if m is None:
                    m = self._open(path, device)
                self._models[path] = m
                self._devices[path] = device
            return m

    def warm(self) -> None:
        self._load(self.settings.model_for("kn"))

    def info(self) -> dict:
        return {
            "engine": self.name,
            "models": self.settings.models,
            "loaded": self._devices,  # model -> cpu / cuda
            "kannada_model": "kannada" in self.settings.model_for("kn").lower(),
        }

    def transcribe(self, wav: np.ndarray, lang: str, hints: list[str]) -> Result:
        model_path = self.settings.model_for(lang)
        model = self._load(model_path)
        tok = getattr(model, "hf_tokenizer", None)
        count = (lambda s: len(tok.encode(s, add_special_tokens=False).ids)) if tok is not None else None
        hotwords = build_hotwords(hints, lang, count)

        kept, info, weighted, chars = self._decode(model, wav, lang, hotwords)
        if not kept and hotwords and (info.duration_after_vad or 0) > 0.3:
            # There was speech but nothing usable: hints can push a model into a
            # repetition loop, so try once more without them.
            kept, info, weighted, chars = self._decode(model, wav, lang, None)
        text = tidy(" ".join(k.text for k in kept))
        speech = float(getattr(info, "duration_after_vad", info.duration) or 0.0)
        return Result(
            text=text,
            language=info.language or lang,
            confidence=logprob_to_confidence(weighted / chars) if chars else None,
            duration=float(info.duration),
            speech=speech,
            model=model_path,
            segments=kept,
        )

    @staticmethod
    def _decode(model, wav: np.ndarray, lang: str, hotwords: str | None):
        segments, info = model.transcribe(
            wav,
            language=None if lang == "auto" else lang,
            task="transcribe",
            beam_size=5,
            temperature=[0.0, 0.4],  # one retry only: a shop sentence must come back fast
            max_new_tokens=96,  # one sentence; stops a runaway repetition early
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 400, "speech_pad_ms": 250},
            hotwords=hotwords,
            condition_on_previous_text=False,
            # Keep timestamps on: the Kannada fine-tune was trained with them, and without
            # them it stops after a word or two on real speech ("ಒಂದು ತೊಗರಿ ಬೆಳೆ" → "ಒಂದು").
            without_timestamps=False,
            no_speech_threshold=0.6,
            log_prob_threshold=-1.0,
            compression_ratio_threshold=2.4,
        )
        kept: list[Segment] = []
        weighted = 0.0
        chars = 0
        for s in segments:  # generator: decoding happens here
            text = tidy(s.text)
            if not text or not keep_segment(s.avg_logprob, s.no_speech_prob, s.compression_ratio):
                continue
            kept.append(Segment(round(s.start, 2), round(s.end, 2), text, round(logprob_to_confidence(s.avg_logprob), 3)))
            weighted += s.avg_logprob * len(text)
            chars += len(text)
        return kept, info, weighted, chars


class IndicEngine:
    """IndicConformer 600M multilingual. CTC is faster; RNNT is more accurate (default)."""

    name = "indic"
    MODEL_ID = "ai4bharat/indic-conformer-600m-multilingual"

    def __init__(self, settings: Settings, decoder: str = "rnnt"):
        self.settings = settings
        self.decoder = decoder
        self._model = None
        self._lock = threading.Lock()

    def warm(self) -> None:
        with self._lock:
            if self._model is None:
                from transformers import AutoModel

                model_id = os.environ.get("LEKKA_ASR_INDIC_MODEL", self.MODEL_ID)
                self._model = AutoModel.from_pretrained(model_id, trust_remote_code=True, cache_dir=str(MODELS_DIR / "hub"))

    def info(self) -> dict:
        return {"engine": self.name, "model": self.MODEL_ID, "decoder": self.decoder, "loaded": self._model is not None}

    def transcribe(self, wav: np.ndarray, lang: str, hints: list[str]) -> Result:
        import torch

        self.warm()
        lang = "kn" if lang == "auto" else lang
        with torch.inference_mode():
            out = self._model(torch.from_numpy(wav).unsqueeze(0), lang, self.decoder)
        text = tidy(out if isinstance(out, str) else " ".join(map(str, out)))
        d = audio.duration(wav)
        return Result(text=text, language=lang, confidence=None, duration=d, speech=d, model=self.MODEL_ID)


def make_engine(settings: Settings) -> Engine:
    if settings.engine == "indic":
        return IndicEngine(settings)
    if settings.engine == "whisper":
        return WhisperEngine(settings)
    raise ValueError(f"unknown LEKKA_ASR_ENGINE {settings.engine!r} (use whisper or indic)")
