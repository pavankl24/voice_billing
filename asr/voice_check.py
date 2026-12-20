"""Check the speech model on your own recordings of voice-tests/SCRIPT.md.

    asr\\.venv\\Scripts\\python asr\\voice_check.py               # every NN.* / NN-noisy.* in voice-tests\\
    asr\\.venv\\Scripts\\python asr\\voice_check.py --model small  # compare another model

For each recording: what was said (the script line), what the model heard,
whether the app reads both the same way, and the word error rate overall,
quiet and noisy separately.
"""

from __future__ import annotations

import argparse
import re
import sys
import time
from pathlib import Path

ASR = Path(__file__).resolve().parent
REPO = ASR.parent
sys.path.insert(0, str(ASR))

from lekka_asr import audio  # noqa: E402
from lekka_asr.config import Settings  # noqa: E402
from lekka_asr.engines import make_engine  # noqa: E402
from lekka_asr.metrics import score, sound_keys  # noqa: E402

AUDIO_EXT = {".m4a", ".ogg", ".opus", ".mp3", ".wav", ".webm", ".aac", ".flac", ".mp4", ".amr"}
FILE_RE = re.compile(r"^(\d{2})(-noisy)?$", re.I)
ROW_RE = re.compile(r"^\|\s*(\d{2})\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*$")

# every item in the script, so the model is helped the way the app would help it
HINTS = [
    "ಸಕ್ಕರೆ", "ಬೆಲ್ಲ", "ಕಡಲೆ ಬೀಜ", "ಏಲಕ್ಕಿ", "ಅಕ್ಕಿ", "ತೊಗರಿ ಬೇಳೆ", "ಉದ್ದಿನ ಬೇಳೆ", "ಕಡಲೆಕಾಯಿ ಎಣ್ಣೆ",
    "ಈರುಳ್ಳಿ", "ಹಾಲು", "ಸರ್ಫ್ ಎಕ್ಸೆಲ್", "ಮ್ಯಾಗಿ", "ಕಾಫಿ", "ಕೊತ್ತಂಬರಿ", "ಮೆಣಸಿನಕಾಯಿ", "ಉಪ್ಪು",
    "ಟೊಮೆಟೊ", "ಬೆಳ್ಳುಳ್ಳಿ", "ಗೋಧಿ ಹಿಟ್ಟು", "ಶೇಂಗಾ",
]


def script_lines() -> dict[str, tuple[str, str]]:
    """'01' -> (what to say, what Opeska should do), from voice-tests/SCRIPT.md."""
    out = {}
    for line in (REPO / "voice-tests" / "SCRIPT.md").read_text(encoding="utf-8").splitlines():
        m = ROW_RE.match(line)
        if not m:
            continue
        say = re.sub(r"\*[^*]*\*", "", m.group(2))  # drop *notes*
        say = re.sub(r"\s*\([^)]*\)\s*", " ", say)  # drop the (latin reading)
        say = say.replace("—", " ").strip(" /")
        out[m.group(1)] = (" ".join(say.split()), m.group(3))
    return out


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dir", type=Path, default=REPO / "voice-tests")
    p.add_argument("--model")
    p.add_argument("--lang", default="kn")
    p.add_argument("--no-hints", action="store_true")
    args = p.parse_args()

    lines = script_lines()
    files = sorted(f for f in args.dir.iterdir() if f.suffix.lower() in AUDIO_EXT and FILE_RE.match(f.stem))
    if not files:
        sys.exit(f"no recordings named like 01.m4a in {args.dir}")

    settings = Settings.from_env()
    if args.model:
        settings.models = {"kn": args.model}
    engine = make_engine(settings)
    engine.warm()
    hints = [] if args.no_hints else HINTS
    print(f"model: {settings.model_for(args.lang)}  hints: {'off' if args.no_hints else 'on'}  files: {len(files)}\n")

    rows = []
    for f in files:
        num, noisy = FILE_RE.match(f.stem).groups()
        ref, should = lines.get(num, ("", ""))
        try:
            wav = audio.clean(audio.decode(f.read_bytes()))
        except audio.AudioError as e:
            print(f"{f.name}: {e}")
            continue
        t = time.perf_counter()
        r = engine.transcribe(wav, args.lang, hints)
        rows.append((f.name, bool(noisy), num, ref, r.text, should, (time.perf_counter() - t) * 1000, audio.duration(wav)))

    keys_ref = sound_keys([x[3] for x in rows])
    keys_hyp = sound_keys([x[4] for x in rows])
    for (name, _, num, ref, hyp, should, ms, secs), kr, kh in zip(rows, keys_ref, keys_hyp):
        mark = "OK " if kr == kh else ("-- " if int(num) >= 41 and int(num) <= 45 and not hyp else "XX ")
        print(f"{mark}{name:<14} {ms:5.0f} ms  said : {ref}\n{'':24}heard: {hyp}\n{'':24}(Opeska should: {should})")

    def part(sel):
        sub = [x for x in rows if sel(x)]
        return score([x[3] for x in sub], [x[4] for x in sub]) if sub else None

    print("\nall:   ", part(lambda x: True))
    print("quiet: ", part(lambda x: not x[1]))
    print("noisy: ", part(lambda x: x[1]))
    total_ms = sum(x[6] for x in rows)
    print(f"speed:  {total_ms / len(rows):.0f} ms per sentence, {total_ms / 1000 / sum(x[7] for x in rows):.2f}x real time")


if __name__ == "__main__":
    main()
