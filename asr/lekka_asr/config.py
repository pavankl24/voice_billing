"""Settings, read from environment variables (all optional)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ASR_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ASR_DIR / "models"
# Used when present, first match wins: the model fine-tuned on this shop's clips
# (`finetune.py --convert`), then the Kannada model from `convert_model.py`.
SHOP_MODEL = MODELS_DIR / "lekka-kannada-ct2"
KANNADA_MODEL = MODELS_DIR / "whisper-kannada-small-ct2"


def default_model() -> str:
    for m in (SHOP_MODEL, KANNADA_MODEL):
        if (m / "model.bin").is_file():
            return str(m)
    return "small"  # multilingual Whisper small: runs, but weak on Kannada

LANGS = ("kn", "hi", "en")

# Sites allowed to call the server from a browser. "*" in an entry stands for any
# run of letters, digits, dots and dashes (e.g. Cloudflare's per-version preview addresses).
DEFAULT_ORIGINS = (
    "http://localhost:5180",
    "https://localhost:5180",
    "http://127.0.0.1:5180",
    "http://localhost:5181",
    "https://localhost:5181",
    "http://127.0.0.1:5181",
    "https://localhost",  # the Android app's web view
    "capacitor://localhost",  # an iPhone app, if there is one later
    "https://lekka-voice-billing.pavankl275.workers.dev",
    "https://*-lekka-voice-billing.pavankl275.workers.dev",
)


def _list(name: str, default: tuple[str, ...]) -> tuple[str, ...]:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return tuple(x.strip() for x in raw.split(",") if x.strip())


@dataclass
class Settings:
    engine: str = "whisper"  # whisper | indic
    # Model per language; "kn" is also used for "auto" and for any language without its own.
    models: dict[str, str] = field(default_factory=dict)
    device: str = "auto"  # auto | cpu | cuda
    compute_type: str = "default"  # int8 on CPU, float16 on GPU when "default"
    cpu_threads: int = 0
    host: str = "127.0.0.1"
    port: int = 8765
    token: str | None = None  # when set, requests need "Authorization: Bearer <token>"
    origins: tuple[str, ...] = DEFAULT_ORIGINS
    workers: int = 1  # transcriptions at the same time
    max_bytes: int = 10 * 1024 * 1024
    max_seconds: float = 30.0
    voice_check: bool = True  # ignore voices that aren't the shopkeeper's (once set up)
    voice_threshold: float = 0.30

    @classmethod
    def from_env(cls) -> "Settings":
        models = {"kn": os.environ.get("LEKKA_ASR_MODEL") or default_model()}
        for lang in ("hi", "en"):
            m = os.environ.get(f"LEKKA_ASR_MODEL_{lang.upper()}")
            if m:
                models[lang] = m
        return cls(
            engine=os.environ.get("LEKKA_ASR_ENGINE", "whisper"),
            models=models,
            device=os.environ.get("LEKKA_ASR_DEVICE", "auto"),
            compute_type=os.environ.get("LEKKA_ASR_COMPUTE", "default"),
            # one per physical core: measured fastest here (8 of 16 threads: 1.7 s vs 2.0 s at 4)
            cpu_threads=int(os.environ.get("LEKKA_ASR_THREADS", "0")) or max(1, (os.cpu_count() or 2) // 2),
            host=os.environ.get("LEKKA_ASR_HOST", "127.0.0.1"),
            port=int(os.environ.get("LEKKA_ASR_PORT", "8765")),
            token=os.environ.get("LEKKA_ASR_TOKEN") or None,
            origins=_list("LEKKA_ASR_ORIGINS", DEFAULT_ORIGINS),
            workers=max(1, int(os.environ.get("LEKKA_ASR_WORKERS", "1"))),
            voice_check=os.environ.get("LEKKA_ASR_VOICE", "on").lower() != "off",
            voice_threshold=float(os.environ.get("LEKKA_ASR_VOICE_THRESHOLD", "0.30")),
        )

    def model_for(self, lang: str) -> str:
        return self.models.get(lang) or self.models["kn"]
