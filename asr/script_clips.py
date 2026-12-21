"""Turn recordings of voice-tests/TRAIN_SCRIPT*.md (every round) into speech training clips.

    asr\\.venv\\Scripts\\python asr\\script_clips.py              # voice-tests\\train\\NNN.* and NNN-noisy.*
    asr\\.venv\\Scripts\\python asr\\script_clips.py --dir D:\\rec  # another folder
    asr\\.venv\\Scripts\\python asr\\script_clips.py --check      # only report what is found and missing

Each file named after a script line (001.m4a, 001-noisy.ogg, ...) becomes a 16 kHz mono wav in
asr/data/clips/ with that line's Kannada words as its text, added to asr/data/manifest.jsonl
(the same dataset finetune.py reads). Everything stays on this PC (git-ignored). Running it
again replaces a line's clip if you re-recorded it.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

ASR = Path(__file__).resolve().parent
REPO = ASR.parent
sys.path.insert(0, str(ASR))

from lekka_asr import audio  # noqa: E402
from lekka_asr.clips import load_manifest, split_for, write_wav  # noqa: E402

SCRIPTS_DIR = REPO / "voice-tests"
SCRIPT = SCRIPTS_DIR / "TRAIN_SCRIPT.md"
AUDIO_EXT = {".m4a", ".mp4", ".ogg", ".opus", ".oga", ".mp3", ".wav", ".webm", ".aac", ".flac", ".amr", ".3gp"}
FILE_RE = re.compile(r"^(\d{3})(-noisy)?$", re.I)
ROW_RE = re.compile(r"^\|\s*(\d{3})\s*\|\s*([^|]+?)\s*\|")


def script_lines(path: Path | None = None) -> dict[str, str]:
    """'001' -> the words to say (the part before the Latin hint in brackets), from
    TRAIN_SCRIPT.md (round 1, 001-150), TRAIN_SCRIPT_2.md (round 2, 151-300), ..."""
    paths = [path] if path else sorted(SCRIPTS_DIR.glob("TRAIN_SCRIPT*.md"))
    lines: dict[str, str] = {}
    for row in (r for p in paths for r in p.read_text(encoding="utf-8").splitlines()):
        m = ROW_RE.match(row)
        if not m:
            continue
        say = m.group(2)
        say = say.split(" (", 1)[0].strip()
        lines[m.group(1)] = " ".join(say.split())
    return lines


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dir", type=Path, default=REPO / "voice-tests" / "train")
    p.add_argument("--out", type=Path, default=ASR / "data")
    p.add_argument("--check", action="store_true", help="report found/missing lines without writing anything")
    p.add_argument("--max-seconds", type=float, default=30.0)
    args = p.parse_args()

    lines = script_lines()
    if not args.dir.is_dir():
        sys.exit(f"no folder {args.dir} — put the recordings there (001.m4a, 002.m4a, ...)")
    files = sorted(f for f in args.dir.iterdir() if f.suffix.lower() in AUDIO_EXT and FILE_RE.match(f.stem))
    found = {FILE_RE.match(f.stem).group(1) for f in files if not FILE_RE.match(f.stem).group(2)}
    unknown = [f.name for f in files if FILE_RE.match(f.stem).group(1) not in lines]
    missing = [n for n in lines if n not in found]
    print(f"script: {len(lines)} lines - recordings: {len(files)} ({sum(1 for f in files if '-noisy' in f.stem.lower())} noisy)")
    if missing:
        print(f"not recorded yet ({len(missing)}): {', '.join(missing[:40])}{' ...' if len(missing) > 40 else ''}")
    if unknown:
        print(f"no such line in the script: {', '.join(unknown)}")
    if args.check:
        return

    clips_dir = args.out / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)
    manifest = args.out / "manifest.jsonl"
    rows = {r["id"]: r for r in load_manifest(manifest)}
    added = skipped = 0
    seconds = 0.0
    for f in files:
        num, noisy = FILE_RE.match(f.stem).groups()
        text = lines.get(num)
        if not text:
            continue
        try:
            wav = audio.clean(audio.decode(f.read_bytes()))
        except audio.AudioError as e:
            print(f"{f.name}: can't read it ({e})")
            skipped += 1
            continue
        d = audio.duration(wav)
        if not (0.3 <= d <= args.max_seconds):
            print(f"{f.name}: {d:.1f} s — too {'short' if d < 0.3 else 'long'}, skipped")
            skipped += 1
            continue
        clip_id = f"script-{num}{'-noisy' if noisy else ''}"
        rel = f"clips/{clip_id}.wav"
        write_wav(args.out / rel, wav)
        rows[clip_id] = {"id": clip_id, "audio": rel, "text": text, "split": split_for(clip_id), "seconds": round(d, 2)}
        added += 1
        seconds += d
    import json

    manifest.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows.values()), encoding="utf-8")
    all_rows = list(rows.values())
    train = sum(r["split"] == "train" for r in all_rows)
    print(f"added/updated {added} clips ({seconds / 60:.1f} min), skipped {skipped}")
    print(f"dataset: {len(all_rows)} clips ({sum(r.get('seconds', 0) for r in all_rows) / 3600:.2f} h) - {train} train, {len(all_rows) - train} test -> {args.out}")


if __name__ == "__main__":
    main()
