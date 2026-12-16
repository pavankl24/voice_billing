"""Convert a Hugging Face Whisper model to the fast int8 format the server runs.

    asr\\.venv\\Scripts\\python asr\\convert_model.py                       # the Kannada model (~1 GB download, once)
    asr\\.venv\\Scripts\\python asr\\convert_model.py path\\to\\hf --out asr\\models\\lekka-kannada-ct2

Needs the training packages: asr\\.venv\\Scripts\\python -m pip install -r asr\\requirements-train.txt
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ASR = Path(__file__).resolve().parent
sys.path.insert(0, str(ASR))

from lekka_asr.config import KANNADA_MODEL, MODELS_DIR  # noqa: E402

KANNADA_SOURCE = "vasista22/whisper-kannada-small"  # Whisper small fine-tuned on Kannada (Apache-2.0)


def convert(src: str, out: Path, quantization: str = "int8") -> Path:
    from ctranslate2.converters import TransformersConverter
    from transformers import WhisperFeatureExtractor, WhisperTokenizerFast

    out.mkdir(parents=True, exist_ok=True)
    TransformersConverter(src).convert(str(out), quantization=quantization, force=True)
    # faster-whisper reads tokenizer.json and preprocessor_config.json from the model folder
    WhisperTokenizerFast.from_pretrained(src).save_pretrained(str(out))
    WhisperFeatureExtractor.from_pretrained(src).save_pretrained(str(out))
    return out


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("src", nargs="?", default=KANNADA_SOURCE, help="Hugging Face id or folder")
    p.add_argument("--out", type=Path, default=KANNADA_MODEL)
    p.add_argument("--quantization", default="int8", help="int8 (CPU), int8_float16 or float16 (GPU)")
    args = p.parse_args()
    import os

    os.environ.setdefault("HF_HOME", str(MODELS_DIR / "hub"))
    print(f"converting {args.src} -> {args.out} ({args.quantization})")
    convert(args.src, args.out, args.quantization)
    print("done. Restart serve.py; it picks this model up by itself.")


if __name__ == "__main__":
    main()
