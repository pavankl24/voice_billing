"""How well does a model hear the shop's clips?

    asr\\.venv\\Scripts\\python asr\\evaluate.py                      # current model, test clips
    asr\\.venv\\Scripts\\python asr\\evaluate.py --model small --split all

Prints word error rate on the app's sound keys (what the bill sees), character
error rate, exact-sentence rate, speed, and the worst sentences.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

ASR = Path(__file__).resolve().parent
sys.path.insert(0, str(ASR))

from lekka_asr import audio  # noqa: E402
from lekka_asr.clips import load_manifest, read_wav  # noqa: E402
from lekka_asr.config import Settings  # noqa: E402
from lekka_asr.engines import make_engine  # noqa: E402
from lekka_asr.hints import parse_hints  # noqa: E402
from lekka_asr.metrics import edit_distance, score, sound_keys  # noqa: E402


def main() -> None:
    # Windows consoles are not UTF-8 by default: print Kannada without crashing
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--data", type=Path, default=ASR / "data")
    p.add_argument("--split", choices=["test", "train", "all"], default="test")
    p.add_argument("--model", help="model name or folder (default: what the server would use)")
    p.add_argument("--engine", choices=["whisper", "indic"])
    p.add_argument("--lang", default="kn")
    p.add_argument("--hints", type=Path, help="text file of item names, one per line")
    p.add_argument("--limit", type=int)
    p.add_argument("--json", type=Path, help="also write per-clip results here")
    args = p.parse_args()

    rows = [r for r in load_manifest(args.data / "manifest.jsonl") if args.split == "all" or r["split"] == args.split]
    if args.limit:
        rows = rows[: args.limit]
    if not rows:
        sys.exit(f"no {args.split} clips in {args.data}; run prepare_clips.py first")

    settings = Settings.from_env()
    if args.model:
        settings.models = {"kn": args.model}
    if args.engine:
        settings.engine = args.engine
    engine = make_engine(settings)
    hints = parse_hints(args.hints.read_text(encoding="utf-8")) if args.hints else []

    t0 = time.perf_counter()
    engine.warm()
    print(f"model {settings.model_for(args.lang)} loaded in {time.perf_counter() - t0:.1f}s; {len(rows)} clips")

    hyps, secs, took = [], 0.0, 0.0
    for r in rows:
        wav = audio.clean(read_wav(args.data / r["audio"]))
        t = time.perf_counter()
        hyps.append(engine.transcribe(wav, args.lang, hints).text)
        took += time.perf_counter() - t
        secs += audio.duration(wav)
    refs = [r["text"] for r in rows]

    s = score(refs, hyps)
    print(json.dumps(s))
    print(f"speed: {took / len(rows) * 1000:.0f} ms per clip, {took / secs:.2f}x real time")

    rk, hk = sound_keys(refs), sound_keys(hyps)
    worst = sorted(range(len(rows)), key=lambda i: -edit_distance(rk[i].split(), hk[i].split()))[:10]
    print("\nworst:")
    for i in worst:
        if rk[i] != hk[i]:
            print(f"  said : {refs[i]}\n  heard: {hyps[i]}\n")
    if args.json:
        args.json.write_text(
            json.dumps([{"id": r["id"], "ref": a, "hyp": b} for r, a, b in zip(rows, refs, hyps)], ensure_ascii=False, indent=1),
            encoding="utf-8",
        )


if __name__ == "__main__":
    main()
