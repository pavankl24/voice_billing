"""Accuracy: word error rate on the app's sound keys, and character error rate.

The recogniser may write "ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ" or "2 kilo sakkare" where the
transcript says "eradu kg sakkare". The app reads all three the same way, so the
word error rate is measured on the app's reading of them (`keywords.ts` runs the
app's own keyWords, readNumber and unitOf): an error here is an error the bill
would see.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
KEYWORDS_TS = REPO / "asr" / "keywords.ts"


def edit_distance(a: list, b: list) -> int:
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i] + [0] * len(b)
        for j, y in enumerate(b, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y))
        prev = cur
    return prev[-1]


def error_rate(refs: list[list], hyps: list[list]) -> float:
    errors = sum(edit_distance(r, h) for r, h in zip(refs, hyps))
    total = sum(len(r) for r in refs)
    return errors / total if total else 0.0


def _simple_keys(text: str) -> str:
    return " ".join(re.sub(r"[^\w\s]", " ", text.casefold()).split())


def sound_keys(texts: list[str]) -> list[str]:
    """Each text as the app's sound-key words joined by spaces (falls back to plain lower-casing)."""
    npx = shutil.which("npx")
    if npx and KEYWORDS_TS.exists() and texts:
        try:
            out = subprocess.run(
                [npx, "tsx", str(KEYWORDS_TS)],
                input=json.dumps(texts, ensure_ascii=False),
                capture_output=True,
                text=True,
                encoding="utf-8",
                cwd=REPO,
                timeout=120,
                check=True,
            )
            keys = json.loads(out.stdout)
            if isinstance(keys, list) and len(keys) == len(texts):
                return keys
        except (subprocess.SubprocessError, OSError, json.JSONDecodeError):
            pass
    return [_simple_keys(t) for t in texts]


def score(refs: list[str], hyps: list[str]) -> dict:
    rk, hk = sound_keys(refs), sound_keys(hyps)
    return {
        "wer": round(error_rate([r.split() for r in rk], [h.split() for h in hk]), 4),
        "cer": round(error_rate([list(r) for r in refs], [list(h) for h in hyps]), 4),
        "exact": round(sum(r == h for r, h in zip(rk, hk)) / max(1, len(refs)), 4),
        "n": len(refs),
    }
