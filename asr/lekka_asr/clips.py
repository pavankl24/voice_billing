"""Voice clips exported from the app -> a speech dataset on this PC.

Input: Settings -> Export voice clips, JSON lines (format in ml/README.md):
    {"id": "...", "at": 1765900000000, "text": "...", "mime": "audio/webm;codecs=opus", "audio_base64": "..."}
Output: asr/data/clips/<id>.wav (16 kHz mono) and asr/data/manifest.jsonl with
    {"id", "audio", "text", "split"}   split = train | test (fixed per clip)
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import json
import re
import wave
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from . import audio

TEST_SHARE = 10  # percent of clips held out for checking accuracy
_SAFE_ID = re.compile(r"[^A-Za-z0-9_-]")


def split_for(clip_id: str) -> str:
    """Same clip always lands in the same split, so test clips never leak into training."""
    h = int(hashlib.sha1(clip_id.encode()).hexdigest()[:8], 16)
    return "test" if h % 100 < TEST_SHARE else "train"


def write_wav(path: Path, wav: np.ndarray) -> None:
    pcm = (np.clip(wav, -1.0, 1.0) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(audio.SAMPLE_RATE)
        w.writeframes(pcm.tobytes())


def read_wav(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        if w.getsampwidth() != 2 or w.getnchannels() != 1 or w.getframerate() != audio.SAMPLE_RATE:
            raise audio.AudioError(f"{path.name}: expected 16 kHz mono 16-bit wav")
        return np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768.0


@dataclass
class PrepareReport:
    added: int = 0
    duplicate: int = 0
    skipped: int = 0
    reasons: dict[str, int] | None = None

    def skip(self, reason: str) -> None:
        self.skipped += 1
        self.reasons = self.reasons or {}
        self.reasons[reason] = self.reasons.get(reason, 0) + 1


def load_manifest(path: Path) -> list[dict]:
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def prepare(exports: list[Path], out_dir: Path, max_seconds: float = 30.0, min_seconds: float = 0.3) -> PrepareReport:
    clips_dir = out_dir / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / "manifest.jsonl"
    rows = load_manifest(manifest_path)
    known = {r["id"] for r in rows}
    report = PrepareReport()

    for export in exports:
        for n, line in enumerate(export.read_text(encoding="utf-8").splitlines(), 1):
            if not line.strip():
                continue
            try:
                clip = json.loads(line)
            except json.JSONDecodeError:
                report.skip("not JSON")
                continue
            clip_id = _SAFE_ID.sub("", str(clip.get("id", "")))[:64]
            text = " ".join(str(clip.get("text", "")).split())
            if not clip_id or not text:
                report.skip("no id or text")
                continue
            if clip_id in known:
                report.duplicate += 1
                continue
            try:
                data = base64.b64decode(clip.get("audio_base64", ""), validate=True)
                wav = audio.decode(data)
            except (binascii.Error, ValueError):
                report.skip("unreadable audio")
                continue
            d = audio.duration(wav)
            if not (min_seconds <= d <= max_seconds):
                report.skip("too short or too long")
                continue
            rel = f"clips/{clip_id}.wav"
            write_wav(out_dir / rel, wav)
            rows.append({"id": clip_id, "audio": rel, "text": text, "split": split_for(clip_id), "seconds": round(d, 2)})
            known.add(clip_id)
            report.added += 1

    manifest_path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    return report
