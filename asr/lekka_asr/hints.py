"""Shop-word hints: the shop's own item names steer the recogniser towards them.

The app sends its product names (most-sold first). They go to the model as
"hotwords" together with number, fraction and unit words, within the model's
prompt budget. Hints only bias the model; they never force a word.
"""

from __future__ import annotations

import re
from typing import Callable

# Bill words a model most often gets wrong (fractions, units, "don't"), in the script it writes.
# Kept short: Kannada and Hindi letters cost several tokens each, and a long prompt
# pushes a model into repeating itself.
BASE_WORDS = {
    "kn": "ಅರ್ಧ ಕಾಲು ಮುಕ್ಕಾಲು ಕೆಜಿ ಗ್ರಾಂ ಬೇಡ",
    "hi": "आधा पाव डेढ़ ढाई किलो ग्राम",
    "en": "half quarter kg gram litre packet",
}

MAX_HINTS = 200
MAX_HINT_CHARS = 40
# Whisper's prompt holds 223 tokens; a little over half of it for hints.
TOKEN_BUDGET = 120

_SPLIT = re.compile(r"[\n,;|]+")


def parse_hints(raw: str | None) -> list[str]:
    """'akki, sakkare\\nತೊಗರಿ ಬೇಳೆ' -> ['akki', 'sakkare', 'ತೊಗರಿ ಬೇಳೆ'] (trimmed, unique, capped)."""
    if not raw:
        return []
    out: list[str] = []
    seen: set[str] = set()
    for part in _SPLIT.split(raw):
        w = " ".join(part.split())[:MAX_HINT_CHARS]
        key = w.casefold()
        if w and key not in seen:
            seen.add(key)
            out.append(w)
            if len(out) >= MAX_HINTS:
                break
    return out


def build_hotwords(
    hints: list[str],
    lang: str,
    count_tokens: Callable[[str], int] | None = None,
    budget: int = TOKEN_BUDGET,
) -> str | None:
    """Shop items first (in the app's order), then the base words, until the budget is used.

    With lang "auto" the spoken language is unknown, so only the shop's own words are used.
    """
    count = count_tokens or (lambda s: len(s.encode("utf-8")) // 2 + 1)  # rough when no tokenizer
    base = [] if lang == "auto" else BASE_WORDS.get(lang, BASE_WORDS["kn"]).split()
    words = list(hints) + base
    picked: list[str] = []
    seen: set[str] = set()
    used = 0
    for w in words:
        key = w.casefold()
        if key in seen:
            continue
        cost = count(" " + w)
        if used + cost > budget:
            continue  # a shorter word later may still fit
        seen.add(key)
        picked.append(w)
        used += cost
    return " ".join(picked) or None
