"""Turn exported voice clips into a speech dataset.

    asr\\.venv\\Scripts\\python asr\\prepare_clips.py path\\to\\opeska-voice-*.jsonl [more files or folders]

Writes asr/data/clips/*.wav and asr/data/manifest.jsonl (git-ignored: voices stay on this PC).
Running it again with new exports adds only clips it hasn't seen.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ASR = Path(__file__).resolve().parent
sys.path.insert(0, str(ASR))

from lekka_asr.clips import load_manifest, prepare  # noqa: E402


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("exports", nargs="+", type=Path, help="exported .jsonl files, or folders of them")
    p.add_argument("--out", type=Path, default=ASR / "data")
    args = p.parse_args()

    files: list[Path] = []
    for e in args.exports:
        files += sorted(e.glob("*.jsonl")) if e.is_dir() else [e]
    missing = [f for f in files if not f.is_file()]
    if missing or not files:
        sys.exit(f"not found: {', '.join(map(str, missing)) or 'no .jsonl files'}")

    r = prepare(files, args.out)
    rows = load_manifest(args.out / "manifest.jsonl")
    train = sum(x["split"] == "train" for x in rows)
    hours = sum(x.get("seconds", 0) for x in rows) / 3600
    print(f"added {r.added}, already had {r.duplicate}, skipped {r.skipped} {r.reasons or ''}")
    print(f"dataset: {len(rows)} clips ({hours:.2f} h) - {train} train, {len(rows) - train} test -> {args.out}")


if __name__ == "__main__":
    main()
