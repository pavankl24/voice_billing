# Lekka ML

Two models turn a shopkeeper's speech into a bill:

| Step | What | Where it runs | Status |
|---|---|---|---|
| 1. Speech → text | Chrome's recogniser today; Lekka's own server (Kannada Whisper, IndicConformer optional) in `asr/` | phone / server | server built (`asr/README.md`); not yet called by the app |
| 2. Text → bill | **Bill-understanding model** (this folder) | on the phone, offline | trained, in use |
| 3. Learning loop | corrections and saved bills → training data → retrain | phone → this PC | in use |

## 2. Bill-understanding model

Reads a sentence as the app's sound-key words (`src/lib/kannada.ts` → `keyWords`)
and gives every word a tag:

| Tag | Meaning | Example |
|---|---|---|
| `IB` / `II` | item name (first / next word) | **togari bele** |
| `QN` / `QP` | amount of the **next** / **previous** item | **ardha kg** akki · akki **ardha kg** |
| `ON` / `OP` | **old** amount being corrected away | akki **eradu kg** beda, mooru kg maadi |
| `RN` / `RP` | remove word for the next / previous item | sakkare **byaada** |
| `O` | anything else (kodi, anna, talk) | |

plus one score for "this sentence is shop talk, not billing".

Pointing each amount at the next or previous item is what makes any word order
work, also mixed in one sentence. The app's own number/unit/item code
(`numbers.ts`, `parser.ts`) turns the tagged words into values, so the model only
learns *structure*. The hand-written rules stay as the fallback: the model is
used when it is at least 70 % sure of every word that matters
(`src/ml/understand.ts`). Commands (Hey Lekka, total, hold, cancel, price
changes) always come from the rules.

Model: character CNN + hashed word embedding → 2 attention layers (d=128) →
tag per word + talk score. 0.54 M parameters, int8 → ~0.6 MB
(`public/models/nlu.bin` + `nlu.json`). It runs in plain TypeScript
(`src/ml/nlu.ts`) in a few milliseconds per sentence, offline, with no ML
library to download. `src/ml/model.test.ts` checks the TypeScript model gives
the same numbers as PyTorch.

### Train

```powershell
python -m venv ml\.venv                       # once
ml\.venv\Scripts\python -m pip install torch --index-url https://download.pytorch.org/whl/cpu numpy
npx tsx ml/generate.ts 150000                 # labelled sentences → ml/data/
ml\.venv\Scripts\python ml\train_nlu.py       # → public/models/nlu.bin, nlu.json
npx vitest run src/ml                         # parity + accuracy + your conversation
```

`ml/generate.ts` builds the training sentences from labelled pieces: every item's
names (starter list, the ~200 common items, regional names from the
four-region research), numbers in Kannada script/Latin/clipped/Hindi/Telugu/
Marathi, fractions (ardha, kaalu, mukkaalu, paav, aadha, paune, sava, dedh,
dhai, -oovare), units, money, fillers, corrections, removals and shop talk, with
speech-recogniser noise (clipped vowels, e/i swaps, stray words).

## 3. Learning loop

On the phone (`src/ml/learning.ts`, IndexedDB):

- every sentence heard on the Bill screen is kept with the lines it made;
- **saving the bill** marks those sentences *confirmed*;
- **editing a line** (item or quantity) marks it *corrected*, with the final value;
- **deleting a line** marks it *removed*.

Settings → Learning → **Export training data** writes `lekka-training-DATE.jsonl`.
Word tags are worked out from the bill the shopkeeper **accepted**, not from the
model's guess; a sentence whose tags aren't certain is left out.

### Retrain with shop data

```powershell
mkdir ml\data\real
# copy the exported lekka-training-*.jsonl files from the shops into ml\data\real\
ml\.venv\Scripts\python ml\train_nlu.py --real ml\data\real
```

Real sentences count 5× (`--real-weight`). The new model is written **only if it
scores at least as well** as the current one on the fixed validation sets
(synthetic + held-out real); `--force` overrides. Use `--force` after changing
`generate.ts`: the synthetic validation sentences change with it, so the scores
aren't comparable — `npx vitest run src/ml` is then the real check (parity, hard
cases, a full shop conversation). Then rebuild and publish the app;
phones download the new `nlu.bin` on their next start.

### Voice clips (opt-in, for speech recognition)

Settings → **Save voice clips** (off by default). When Lekka records audio itself
(own speech recognition in `asr/`), clips are kept with `saveAudioClip(text, blob)`.
**Export voice clips** writes JSON lines:

```json
{"id": "…", "at": 1765900000000, "text": "eradu kg sakkare", "mime": "audio/webm;codecs=opus", "audio_base64": "…"}
```

`text` must be the words that were said (the recogniser's text as the
shopkeeper corrected it), not the bill lines: it is the transcript for
fine-tuning speech recognition (`asr/finetune.py`). (Chrome's recogniser can't
share the microphone on phones, so clips come only from Lekka's own recogniser.)

## What is not done yet

- Syncing learning data from shops automatically (needs the server + sign-in);
  today it's an export file.
- The app calling the speech server in `asr/` and saving voice clips.
- Replacing an item by voice ("uddina bele alla, kadale bele").
