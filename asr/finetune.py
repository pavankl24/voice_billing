"""Fine-tune the speech model on the shop's own voice clips (the learning loop for speech).

    asr\\.venv\\Scripts\\python asr\\prepare_clips.py exports\\         # once per batch of exports
    asr\\.venv\\Scripts\\python asr\\finetune.py --convert             # train, check, install

Starts from the Kannada Whisper model (or the last shop model), trains on the
train clips with shop noise mixed in, and checks both models on the held-out
test clips. The new model is kept only if it hears the test clips at least as
well (word error rate on the app's sound keys); --force overrides.
With --convert it becomes asr/models/lekka-kannada-ct2, which serve.py uses next start.

Shop noise: put recordings of the shop with nobody talking to the app (traffic,
fan, other customers, TV) in a folder and pass --noise-dir. Without it,
synthetic noise is used.
"""
from __future__ import annotations

import argparse
import json
import math
import random
import sys
import time
from pathlib import Path

import numpy as np

ASR = Path(__file__).resolve().parent
sys.path.insert(0, str(ASR))

from lekka_asr import audio  # noqa: E402
from lekka_asr.clips import load_manifest, read_wav  # noqa: E402
from lekka_asr.config import MODELS_DIR, SHOP_MODEL  # noqa: E402
from lekka_asr.metrics import score  # noqa: E402

BASE = "vasista22/whisper-kannada-small"
NOISE_EXT = {".wav", ".mp3", ".m4a", ".webm", ".ogg", ".opus", ".aac", ".flac"}
MIN_TRAIN_CLIPS = 20


def load_noise(folder: Path | None) -> list[np.ndarray]:
    if not folder:
        return []
    bank = []
    for f in sorted(folder.rglob("*")):
        if f.suffix.lower() in NOISE_EXT:
            try:
                bank.append(audio.decode(f.read_bytes()))
            except audio.AudioError:
                print(f"skipping unreadable noise file {f.name}")
    return bank


def synthetic_noise(n: int, rng: np.random.Generator) -> np.ndarray:
    white = rng.standard_normal(n).astype(np.float32)
    brown = np.cumsum(white)
    brown -= np.convolve(brown, np.ones(801) / 801, mode="same")  # keep it from drifting
    mix = rng.uniform(0, 1)
    out = mix * white / (np.std(white) + 1e-8) + (1 - mix) * brown / (np.std(brown) + 1e-8)
    return out.astype(np.float32)


def add_noise(wav: np.ndarray, rng: np.random.Generator, bank: list[np.ndarray], snr_db: tuple[float, float] = (5, 25)) -> np.ndarray:
    """Mix noise at a random signal-to-noise ratio and change the volume, like a phone on the counter."""
    n = wav.size
    if bank and rng.random() < 0.8:
        src = bank[rng.integers(len(bank))]
        if src.size < n:
            src = np.tile(src, n // src.size + 1)
        start = rng.integers(0, src.size - n + 1)
        noise = src[start : start + n]
    else:
        noise = synthetic_noise(n, rng)
    sig = float(np.sqrt(np.mean(wav**2))) + 1e-8
    nrm = float(np.sqrt(np.mean(noise**2))) + 1e-8
    snr = rng.uniform(*snr_db)
    out = wav + noise * (sig / nrm) / (10 ** (snr / 20))
    return (out * rng.uniform(0.3, 1.5)).astype(np.float32)


def change_speed(wav: np.ndarray, rng: np.random.Generator, spread: float = 0.1) -> np.ndarray:
    """Say it a little faster or slower (up to `spread`)."""
    n = max(1, round(wav.size / rng.uniform(1 - spread, 1 + spread)))
    return np.interp(np.linspace(0, wav.size - 1, n), np.arange(wav.size), wav).astype(np.float32)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--data", type=Path, default=ASR / "data")
    p.add_argument("--base", help=f"Hugging Face id or folder (default: last shop model, else {BASE})")
    p.add_argument("--lang", default="kn")
    p.add_argument("--epochs", type=int, default=5)
    p.add_argument("--batch", type=int, default=8)
    p.add_argument("--accum", type=int, default=2, help="batches per optimiser step")
    p.add_argument("--lr", type=float, default=1e-5)
    p.add_argument("--train-encoder", action="store_true", help="also train the encoder (needs more clips and memory)")
    p.add_argument("--encoder-only", action="store_true", help="train the listening half only: learns the voice, can't memorise the sentences")
    p.add_argument("--augment", action="store_true", help="vary the speed and blank out small parts of the sound, so few clips go further")
    p.add_argument("--noise-dir", type=Path)
    p.add_argument("--noise-prob", type=float, default=0.7)
    p.add_argument("--out", type=Path, default=ASR / "runs" / time.strftime("ft-%Y%m%d-%H%M"))
    p.add_argument("--convert", action="store_true", help=f"install as {SHOP_MODEL.name} for the server")
    p.add_argument("--force", action="store_true", help="keep the new model even if it scores worse")
    p.add_argument("--seed", type=int, default=7)
    args = p.parse_args()

    rows = load_manifest(args.data / "manifest.jsonl")
    train = [r for r in rows if r["split"] == "train"]
    test = [r for r in rows if r["split"] == "test"]
    if len(train) < MIN_TRAIN_CLIPS and not args.force:
        sys.exit(f"only {len(train)} training clips; collect at least {MIN_TRAIN_CLIPS} (or --force)")
    if not test:
        print("warning: no test clips, so the new model can't be checked")

    import os

    os.environ.setdefault("HF_HOME", str(MODELS_DIR / "hub"))
    import torch
    from transformers import WhisperForConditionalGeneration, WhisperProcessor

    base = args.base or (str(ASR / "runs" / "latest-hf") if (ASR / "runs" / "latest-hf" / "config.json").is_file() else BASE)
    random.seed(args.seed)
    torch.manual_seed(args.seed)
    rng = np.random.default_rng(args.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"base {base} on {device}; {len(train)} train / {len(test)} test clips")

    processor = WhisperProcessor.from_pretrained(base)
    model = WhisperForConditionalGeneration.from_pretrained(base).to(device)
    # The Kannada model ships an old generation config (no language/task tables), which
    # newer transformers refuse with language=...: take Whisper-small's (same vocabulary).
    if not getattr(model.generation_config, "lang_to_id", None):
        from transformers import GenerationConfig

        model.generation_config = GenerationConfig.from_pretrained("openai/whisper-small")
    model.generation_config.forced_decoder_ids = None
    model.config.forced_decoder_ids = None
    tok = processor.tokenizer
    tok.set_prefix_tokens(language=args.lang, task="transcribe", predict_timestamps=False)
    start_id = model.config.decoder_start_token_id
    bank = load_noise(args.noise_dir)
    if args.noise_dir:
        print(f"{len(bank)} shop-noise recordings")

    wavs = {r["id"]: read_wav(args.data / r["audio"]) for r in rows}

    def features(batch: list[np.ndarray]) -> "torch.Tensor":
        f = processor.feature_extractor(batch, sampling_rate=audio.SAMPLE_RATE, return_tensors="pt").input_features
        return f.to(device)

    def labels(texts: list[str]) -> "torch.Tensor":
        seqs = []
        for t in texts:
            ids = tok(t).input_ids
            if ids and ids[0] == start_id:
                ids = ids[1:]  # the model adds the start token itself
            seqs.append(ids[:440])
        width = max(map(len, seqs))
        return torch.tensor([s + [-100] * (width - len(s)) for s in seqs], device=device)

    @torch.inference_mode()
    def check(items: list[dict]) -> dict:
        model.eval()
        hyps = []
        for i in range(0, len(items), args.batch):
            chunk = items[i : i + args.batch]
            out = model.generate(
                features([audio.clean(wavs[r["id"]]) for r in chunk]), language=args.lang, task="transcribe", max_new_tokens=128
            )
            hyps += [" ".join(h.split()) for h in tok.batch_decode(out, skip_special_tokens=True)]
        return score([r["text"] for r in items], hyps)

    before = check(test) if test else None
    if before:
        print(f"before: {json.dumps(before)}")

    if args.encoder_only:
        model.requires_grad_(False)
        model.model.encoder.requires_grad_(True)
        model.model.encoder.embed_positions.requires_grad_(False)  # fixed sine waves
    elif not args.train_encoder:
        model.model.encoder.requires_grad_(False)
    if args.encoder_only or args.train_encoder:
        model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})  # fits a 4 GB card
    if args.augment:
        model.config.apply_spec_augment = True
        model.config.mask_time_prob, model.config.mask_time_length = 0.05, 10
        model.config.mask_feature_prob, model.config.mask_feature_length = 0.1, 8
    params = [p for p in model.parameters() if p.requires_grad]
    opt = torch.optim.AdamW(params, lr=args.lr, weight_decay=0.01)
    steps = max(1, math.ceil(len(train) / args.batch / args.accum) * args.epochs)
    warm = max(1, steps // 10)
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min((s + 1) / warm, max(0.0, (steps - s) / max(1, steps - warm))))
    use_amp = device == "cuda"
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    step = 0
    for epoch in range(1, args.epochs + 1):
        model.train()
        random.shuffle(train)
        total, n = 0.0, 0
        t0 = time.perf_counter()
        for i in range(0, len(train), args.batch):
            chunk = train[i : i + args.batch]
            batch = []
            for r in chunk:
                w = wavs[r["id"]]
                if args.augment:
                    w = change_speed(w, rng)
                if rng.random() < args.noise_prob:
                    w = add_noise(w, rng, bank)
                batch.append(audio.clean(w))  # same clean-up as the server
            with torch.autocast(device_type=device, dtype=torch.float16, enabled=use_amp):
                loss = model(input_features=features(batch), labels=labels([r["text"] for r in chunk])).loss / args.accum
            scaler.scale(loss).backward()
            total += loss.item() * args.accum
            n += 1
            if n % args.accum == 0 or i + args.batch >= len(train):
                scaler.unscale_(opt)
                torch.nn.utils.clip_grad_norm_(params, 1.0)
                scaler.step(opt)
                scaler.update()
                opt.zero_grad(set_to_none=True)
                sched.step()
                step += 1
        print(f"epoch {epoch}: loss {total / max(1, n):.4f} ({time.perf_counter() - t0:.0f}s)", flush=True)

    model.gradient_checkpointing_disable()
    model.config.apply_spec_augment = False
    after = check(test) if test else None
    if after:
        print(f"after:  {json.dumps(after)}")
    better = before is None or after is None or after["wer"] <= before["wer"]
    if not better and not args.force:
        print("not saved: the new model hears the test clips worse than the current one (use --force to keep it anyway)")
        return

    hf = args.out / "hf"
    model.save_pretrained(hf)
    processor.save_pretrained(hf)
    (args.out / "metrics.json").write_text(json.dumps({"base": base, "before": before, "after": after, "train": len(train)}, indent=1))
    latest = ASR / "runs" / "latest-hf"
    if latest.exists():
        import shutil

        shutil.rmtree(latest)
    model.save_pretrained(latest)
    processor.save_pretrained(latest)
    print(f"saved {hf}")
    if args.convert:
        from convert_model import convert

        convert(str(hf), SHOP_MODEL)
        print(f"installed {SHOP_MODEL}; restart serve.py to use it")


if __name__ == "__main__":
    main()
