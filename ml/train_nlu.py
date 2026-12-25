"""Train Opeska's bill-understanding model and export it for the phone.

    ml/.venv/Scripts/python ml/train_nlu.py                 # train on ml/data/train.jsonl
    ml/.venv/Scripts/python ml/train_nlu.py --real ml/data/real   # + the shops' corrections (learning loop)

The model reads a sentence as the app's sound-key words and gives every word a
tag (item / amount of next or previous item / old amount / remove word / other)
plus a "this is shop talk" score. The app turns tagged spans into bill actions
with its own number and item code, so the model only has to learn STRUCTURE —
which is exactly what fixed rules get wrong (any word order, corrections, talk).

A new model is only written to public/models/ when it is at least as good as the
current one on the fixed validation sets (--force to override).
"""
from __future__ import annotations

import argparse
import glob
import json
import math
import os
import random
import struct
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

TAGS = ["O", "IB", "II", "QN", "QP", "ON", "OP", "RN", "RP"]
MAX_TOKENS, MAX_CHARS, HASH_BUCKETS = 32, 12, 4096
CHARS = "abcdefghijklmnopqrstuvwxyz0123456789."
CHAR_VOCAB = len(CHARS) + 2
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "models")


# ── features: must match src/ml/features.ts exactly ──
def hash_token(t: str) -> int:
    h = 0x811C9DC5
    for ch in t:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return 1 + (h % (HASH_BUCKETS - 1))


def char_ids(t: str) -> list[int]:
    ids = [0] * MAX_CHARS
    for i, ch in enumerate(t[:MAX_CHARS]):
        k = CHARS.find(ch)
        ids[i] = len(CHARS) + 1 if k < 0 else k + 1
    return ids


def check_parity(path: str) -> None:
    for row in json.load(open(path, encoding="utf-8")):
        assert hash_token(row["word"]) == row["hash"], f"hash mismatch for {row['word']}"
        assert char_ids(row["word"]) == row["chars"], f"char mismatch for {row['word']}"


def load(paths: list[str]) -> list[dict]:
    out = []
    for p in paths:
        with open(p, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    ex = json.loads(line)
                    if ex.get("tokens") and len(ex["tokens"]) == len(ex["tags"]):
                        out.append(ex)
    return out


_words: dict[str, tuple[int, list[int]]] = {}


def word_features(w: str) -> tuple[int, list[int]]:
    f = _words.get(w)
    if f is None:
        f = _words[w] = (hash_token(w), char_ids(w))
    return f


class Packed:
    """All sentences as tensors on the training device (making them batch by batch in Python took most of the time)."""

    def __init__(self, exs: list[dict], device):
        n, T = len(exs), max(len(e["tokens"]) for e in exs)
        chars = np.zeros((n, T, MAX_CHARS), dtype=np.uint8)
        hashes = np.zeros((n, T), dtype=np.int16)
        tags = np.full((n, T), -100, dtype=np.int16)
        talk = np.zeros(n, dtype=np.float32)
        for b, e in enumerate(exs):
            for t, (w, tag) in enumerate(zip(e["tokens"], e["tags"])):
                hashes[b, t], chars[b, t] = word_features(w)
                tags[b, t] = TAGS.index(tag)
            talk[b] = float(e.get("talk", 0))
        self.length = torch.tensor([len(e["tokens"]) for e in exs], device=device)
        self.chars, self.hashes, self.tags, self.talk = (torch.from_numpy(x).to(device) for x in (chars, hashes, tags, talk))

    def __len__(self):
        return len(self.length)

    def batch(self, idx):
        T = int(self.length[idx].max())
        tags = self.tags[idx, :T].long()
        return self.chars[idx, :T].long(), self.hashes[idx, :T].long(), tags != -100, tags, self.talk[idx]


def batchify(exs: list[dict], device):
    p = Packed(exs, device)
    return p.batch(torch.arange(len(p), device=device))


# ── model (kept simple so the phone can run it in plain TypeScript) ──
class Block(nn.Module):
    def __init__(self, d: int, heads: int, ff: int):
        super().__init__()
        self.heads = heads
        self.ln1, self.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)
        self.q, self.k, self.v, self.o = (nn.Linear(d, d) for _ in range(4))
        self.f1, self.f2 = nn.Linear(d, ff), nn.Linear(ff, d)

    def forward(self, x, mask):
        B, T, D = x.shape
        h, dh = self.heads, D // self.heads
        y = self.ln1(x)
        q = self.q(y).view(B, T, h, dh).transpose(1, 2)
        k = self.k(y).view(B, T, h, dh).transpose(1, 2)
        v = self.v(y).view(B, T, h, dh).transpose(1, 2)
        s = (q @ k.transpose(-1, -2)) / math.sqrt(dh)
        s = s.masked_fill(~mask[:, None, None, :], -1e9)
        a = torch.softmax(s, dim=-1) @ v
        x = x + self.o(a.transpose(1, 2).reshape(B, T, D))
        return x + self.f2(F.gelu(self.f1(self.ln2(x)), approximate="tanh"))


class Tagger(nn.Module):
    def __init__(self, d=128, char_d=32, conv=64, layers=2, heads=4, ff=256):
        super().__init__()
        self.char_emb = nn.Embedding(CHAR_VOCAB, char_d, padding_idx=0)
        self.char_conv = nn.Conv1d(char_d, conv, kernel_size=3, padding=1)
        self.hash_emb = nn.Embedding(HASH_BUCKETS, d - conv, padding_idx=0)
        self.pos = nn.Embedding(MAX_TOKENS, d)
        self.blocks = nn.ModuleList(Block(d, heads, ff) for _ in range(layers))
        self.norm = nn.LayerNorm(d)
        self.tag_head = nn.Linear(d, len(TAGS))
        self.talk_head = nn.Linear(d, 1)
        self.config = dict(d=d, char_d=char_d, conv=conv, layers=layers, heads=heads, ff=ff)

    def forward(self, chars, hashes, mask):
        B, T, C = chars.shape
        ce = self.char_emb(chars.view(B * T, C)).transpose(1, 2)
        cv = torch.relu(self.char_conv(ce)).max(dim=2).values.view(B, T, -1)
        x = torch.cat([cv, self.hash_emb(hashes)], -1) + self.pos(torch.arange(T, device=chars.device))[None]
        for blk in self.blocks:
            x = blk(x, mask)
        x = self.norm(x)
        m = mask.float()[..., None]
        pooled = (x * m).sum(1) / m.sum(1).clamp(min=1)
        return self.tag_head(x), self.talk_head(pooled).squeeze(-1)


# ── metrics ──
def spans(tags: list[str]):
    out, cur = [], None
    for i, t in enumerate(tags + ["O"]):
        kind = "I" if t in ("IB", "II") else t
        if cur and (t == "O" or t == "IB" or kind != cur[0]):
            out.append((cur[0], cur[1], i))
            cur = None
        if t != "O" and cur is None:
            cur = (kind, i)
    return set(out)


@torch.no_grad()
def evaluate(model, exs, device, bs=512):
    model.eval()
    tp = fp = fn = 0
    exact = talk_ok = n = 0
    for i in range(0, len(exs), bs):
        part = exs[i : i + bs]
        chars, hashes, mask, tags, talk = batchify(part, device)
        lt, lk = model(chars, hashes, mask)
        pred = lt.argmax(-1).cpu().numpy()
        for b, e in enumerate(part):
            L = len(e["tokens"])
            p = [TAGS[j] for j in pred[b, :L]]
            g, s = spans(e["tags"]), spans(p)
            tp += len(g & s)
            fp += len(s - g)
            fn += len(g - s)
            talk_pred = float(torch.sigmoid(lk[b])) > 0.5
            talk_ok += talk_pred == bool(e.get("talk", 0))
            exact += p == e["tags"] and talk_pred == bool(e.get("talk", 0))
            n += 1
    prec, rec = tp / max(1, tp + fp), tp / max(1, tp + fn)
    return dict(span_f1=round(2 * prec * rec / max(1e-9, prec + rec), 4), exact=round(exact / n, 4), talk_acc=round(talk_ok / n, 4), n=n)


# ── export for the phone: int8 rows for big matrices, float32 for the rest ──
def export(model: Tagger, metrics: dict, version: int, data_info: dict, out_dir: str = OUT_DIR):
    os.makedirs(out_dir, exist_ok=True)
    blob = bytearray()
    tensors = []
    deq = {}
    for name, t in model.state_dict().items():
        a = t.detach().float().cpu().numpy()
        entry = dict(name=name, shape=list(a.shape))
        if a.ndim >= 2 and a.size >= 4096:
            rows = a.reshape(a.shape[0], -1)
            scale = np.maximum(np.abs(rows).max(axis=1), 1e-8) / 127.0
            q = np.clip(np.round(rows / scale[:, None]), -127, 127).astype(np.int8)
            entry.update(dtype="i8", offset=len(blob), scale_offset=None)
            blob += q.tobytes()
            while len(blob) % 4:
                blob += b"\0"
            entry["scale_offset"] = len(blob)
            blob += scale.astype(np.float32).tobytes()
            deq[name] = torch.from_numpy((q.astype(np.float32) * scale[:, None]).reshape(a.shape))
        else:
            entry.update(dtype="f32", offset=len(blob))
            blob += a.astype(np.float32).tobytes()
            deq[name] = torch.from_numpy(a.copy())
        tensors.append(entry)
    with open(os.path.join(out_dir, "nlu.bin"), "wb") as f:
        f.write(bytes(blob))
    manifest = dict(
        version=version, created=time.strftime("%Y-%m-%d %H:%M"), tags=TAGS, config=model.config,
        max_tokens=MAX_TOKENS, max_chars=MAX_CHARS, hash_buckets=HASH_BUCKETS, metrics=metrics, data=data_info, tensors=tensors,
    )
    with open(os.path.join(out_dir, "nlu.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=1)
    return deq, len(blob)


def load_exported(path_json: str, path_bin: str) -> "Tagger | None":
    """The model the phone uses now (int8 weights as exported), to compare on the same test set."""
    if not (os.path.exists(path_json) and os.path.exists(path_bin)):
        return None
    man = json.load(open(path_json, encoding="utf-8"))
    blob = open(path_bin, "rb").read()
    state = {}
    for t in man["tensors"]:
        shape, size = t["shape"], int(np.prod(t["shape"]))
        if t["dtype"] == "f32":
            a = np.frombuffer(blob, dtype=np.float32, count=size, offset=t["offset"]).reshape(shape)
        else:
            rows = shape[0]
            q = np.frombuffer(blob, dtype=np.int8, count=size, offset=t["offset"]).reshape(rows, -1).astype(np.float32)
            scale = np.frombuffer(blob, dtype=np.float32, count=rows, offset=t["scale_offset"])
            a = (q * scale[:, None]).reshape(shape)
        state[t["name"]] = torch.from_numpy(a.copy())
    m = Tagger(**man["config"])
    m.load_state_dict(state)
    return m


def write_parity(model: Tagger, deq: dict, exs: list[dict]):
    """Reference outputs (from the int8 weights) the TypeScript model must reproduce."""
    m = Tagger(**model.config)
    m.load_state_dict(deq)
    m.eval()
    rows = []
    with torch.no_grad():
        for e in exs:
            chars, hashes, mask, _, _ = batchify([e], "cpu")
            lt, lk = m(chars, hashes, mask)
            rows.append(dict(tokens=e["tokens"], tag_logits=lt[0].tolist(), talk_logit=float(lk[0])))
    path = os.path.join(ROOT, "src", "ml", "nlu-parity.json")
    json.dump(rows, open(path, "w", encoding="utf-8"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=6)
    ap.add_argument("--batch", type=int, default=256)
    ap.add_argument("--lr", type=float, default=2e-3)
    ap.add_argument("--real", default=None, help="folder with exported shop corrections (*.jsonl)")
    ap.add_argument("--real-weight", type=int, default=5, help="repeat each real example this many times")
    ap.add_argument("--force", action="store_true", help="write the model even if it scores lower")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--threads", type=int, default=0, help="CPU threads for torch (0 = torch default)")
    ap.add_argument("--gate-extra", nargs="*", default=[], help="more held-out .jsonl sets the new model must also not be worse on (e.g. an older test.jsonl)")
    ap.add_argument("--out", default=None, help="write the model here instead of public/models (to try it first)")
    args = ap.parse_args()
    if args.threads:
        torch.set_num_threads(args.threads)

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    data = os.path.join(ROOT, "ml", "data")
    check_parity(os.path.join(data, "parity.json"))
    train = load([os.path.join(data, "train.jsonl")])
    valid = load([os.path.join(data, "valid.jsonl")])
    test_path = os.path.join(data, "test.jsonl")
    test = load([test_path]) if os.path.exists(test_path) else []
    real_train, real_valid = [], []
    if args.real:
        real = load(sorted(glob.glob(os.path.join(args.real, "*.jsonl"))))
        random.shuffle(real)
        cut = max(1, len(real) // 5) if len(real) >= 5 else 0
        real_valid, real_train = real[:cut], real[cut:]
        train += real_train * args.real_weight
        print(f"real shop examples: {len(real_train)} train (x{args.real_weight}), {len(real_valid)} valid")

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"device: {device}  train: {len(train)}  valid: {len(valid)}")
    model = Tagger().to(device)
    print("parameters:", sum(p.numel() for p in model.parameters()))
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    steps = args.epochs * math.ceil(len(train) / args.batch)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=args.lr, total_steps=steps, pct_start=0.1)

    started = time.time()
    packed = Packed(train, device)
    print(f"sentences ready in {time.time() - started:.0f}s", flush=True)
    for epoch in range(args.epochs):
        model.train()
        order = torch.randperm(len(packed), device=device)
        t0, total = time.time(), 0.0
        for i in range(0, len(train), args.batch):
            chars, hashes, mask, tags, talk = packed.batch(order[i : i + args.batch])
            lt, lk = model(chars, hashes, mask)
            loss = F.cross_entropy(lt.reshape(-1, len(TAGS)), tags.reshape(-1), ignore_index=-100)
            loss = loss + 0.5 * F.binary_cross_entropy_with_logits(lk, talk)
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            total += loss.detach()
        m = evaluate(model, valid, device)
        print(f"epoch {epoch + 1}: loss {float(total) / math.ceil(len(train) / args.batch):.4f}  valid {m}  ({time.time() - t0:.0f}s)", flush=True)

    train_minutes = round((time.time() - started) / 60, 1)
    metrics = dict(synthetic=evaluate(model, valid, device))
    if test:
        metrics["test"] = evaluate(model, test, device)
    if real_valid:
        metrics["real"] = evaluate(model, real_valid, device)
    extra = {f"extra:{os.path.basename(p)}": load([p]) for p in args.gate_extra}
    for key, exs in extra.items():
        metrics[key] = evaluate(model, exs, device)
    print(f"final ({train_minutes} min):", metrics)

    # Gate: don't replace a better model. Both models are scored on the SAME held-out
    # sentences (test.jsonl, and the shops' held-out real sentences), so the comparison
    # is fair even after generate.ts changed.
    old_path = os.path.join(OUT_DIR, "nlu.json")
    version = 1
    if os.path.exists(old_path):
        old = json.load(open(old_path, encoding="utf-8"))
        version = old.get("version", 0) + 1
        current = load_exported(old_path, os.path.join(OUT_DIR, "nlu.bin"))
        if current is not None:
            current = current.to(device)
            for key, exs in (("test", test), ("real", real_valid), ("synthetic", valid), *extra.items()):
                if not exs:
                    continue
                was = evaluate(current, exs, device)
                print(f"current model on {key}: {was}")
                if (key in ("test", "real") or key.startswith("extra:")) and not args.force and not args.out:
                    if metrics[key]["exact"] < was["exact"] or metrics[key]["span_f1"] < was["span_f1"]:
                        print(f"NOT saved: new model is not better on {key} ({metrics[key]} vs {was})")
                        return
    model = model.cpu()
    info = dict(train=len(train), test=len(test), real_train=len(real_train), real_valid=len(real_valid), epochs=args.epochs, train_minutes=train_minutes, device=device)
    deq, size = export(model, metrics, version, info, args.out or OUT_DIR)
    if not args.out:
        write_parity(model, deq, valid[:12])
    print(f"saved model v{version} ({size / 1024:.0f} KB) to {args.out or 'public/models/'}")


if __name__ == "__main__":
    main()
