# Opeska ML

Two models turn a shopkeeper's speech into a bill:

| Step | What | Where it runs | Status |
|---|---|---|---|
| 1. Speech → text | Chrome's recogniser today; Opeska's own server (Kannada Whisper, IndicConformer optional) in `asr/` | phone / server | server built (`asr/README.md`); not yet called by the app |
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

A sentence may hold both talk and an order ("ನಿನ್ನೆ ಎಲ್ಲಿ ಹೋಗಿದ್ದೆ, ಎರಡು kg ಸಕ್ಕರೆ"): the talk words are `O`,
the score says "talk" only when there is no order at all. A remove word with no item ("ಎರಡು ತೆಗಿ",
"ಅದನ್ನ ತೆಗೆದ್ಬಿಡು") means the last line (`removeLast`). Sentences longer than 32 words are read in
overlapping parts (`NluModel.runLong`).

Pointing each amount at the next or previous item is what makes any word order
work, also mixed in one sentence. The app's own number/unit/item code
(`numbers.ts`, `parser.ts`) turns the tagged words into values, so the model only
learns *structure*. The hand-written rules stay as the fallback: the model is
used when it is at least 70 % sure of every word that matters
(`src/ml/understand.ts`). Commands (total, hold, cancel, price
changes, parcel) and "more / less" changes ("ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ" →
+1 kg, `changeQty`, worked out against the bill by `resolveChanges`) always come
from the rules.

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
npx tsx ml/generate.ts 1200000                # labelled sentences → ml/data/ (train, valid, held-out test)
ml\.venv\Scripts\python ml\train_nlu.py --epochs 12 --batch 768 --lr 3e-3 --gate-extra ml/data/gate/test_v3.jsonl ml/data/gate/test_v4.jsonl ml/data/gate/test_v5.jsonl
                                              # → public/models/nlu.bin, nlu.json (~15 min on a small NVIDIA GPU)
npx vitest run src/ml                         # parity + accuracy + the 40-sentence check + hotel/companion check
                                              # + the five trades (evalTrades.test.ts) + your conversation
```

**Teach meaning, not phrases.** When the app gets a sentence wrong, don't add that sentence. Put it in the
exam (`src/ml/evalTalkData.ts`, never trained on: `generate.ts` leaves out anything in it) and teach the
generator the grammar behind it: talk is built from who / when / where + verb root + ending, "take it off"
from root + ending ("ತೆಗ್ದು" + "ಹಾಕು" + "ಪ್ಪ", "ರಿಮೂವ್" + "ಮಾಡೋ"), and invented words stand in for words
nobody listed. Score a model before shipping it:

```powershell
ml\.venv\Scripts\python ml\train_nlu.py --out ml/data/try          # writes there, not to public/models
$env:NLU_DIR="ml/data/try"; $env:TALK_REPORT="talk.txt"; npx vitest run src/ml/evalTalk.test.ts
```

`ml/generate.ts` builds the training sentences from labelled pieces: every item's
names (starter list, the ~200 common items, regional names from the
four-region research), numbers in Kannada script/Latin/clipped/Hindi/Telugu/
Marathi, fractions (ardha, kaalu, mukkaalu, paav, aadha, paune, sava, dedh,
dhai, -oovare, "ondu ardha" = ½), units, money, fillers, corrections, removals
and shop talk (also numbers in chat: "ಅಣ್ಣ 150", "ಐದು ನಿಮಿಷ"); hotel orders from
the veg hotel pack (`src/data/packs/vegHotel.ts`: counts, "ಮೂರು ಪ್ಲೇಟ್", "ಎರಡು ಕಪ್",
half/full — "ಹಾಫ್ ಮೀಲ್ಸ್", "ಎರಡು ಫುಲ್ ಬಿರಿಯಾನಿ" — and parcel words, which are always
`O`), "more / less" sentences, casual endings ("ಕೊಡಪ್ಪ", "ಹಾಕ್ಬಿಡು", "ಮಾಡೋ ಹಿಂಗೆ
ಮಾಡಿ") and hotel chatter ("ಊಟ ಆಯ್ತಾ", "ದೋಸೆ ರೆಡಿನಾ", "ಖಾರ ಕಡಿಮೆ ಮಾಡಿ"); the other trades
from their packs (`src/data/packs/`): vegetables and fruits ("ಎರಡು ಡಜನ್ ಬಾಳೆಹಣ್ಣು", "ಎರಡು
ಕಟ್ಟು ಪಾಲಕ್", "ಹತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ"), non-veg hotel and street food ("ಒಂದು ಕೆಜಿ ಚಿಕನ್
ಬಿರಿಯಾನಿ", "ಎರಡು ಪೀಸ್ ಕಬಾಬ್", "ಹಾಫ್ ಗೋಬಿ"), bakery ("ಅರ್ಧ ಕೆಜಿ ಮೈಸೂರು ಪಾಕ್") and hardware,
where a SIZE is an amount word of the item like a count ("[ಅರ್ಧ ಇಂಚು]QN ಪೈಪ್ [ಎರಡು]QP",
"[two inch]QN screw [ondu box]QP", "[ಹತ್ತು ಮೀಟರ್]QN [ಒಂದೂವರೆ ಎಂಎಂ]QN ವೈರ್") and
`src/lib/measures.ts` turns it into the variant (the ½" pipe, 1.5 sq mm wire by the metre,
the 4 litre tin), plus each trade's counter talk ("ಯಾವ ಬ್ರಾಂಡ್ ಬೇಕು", "ಒಂದು ಕವರ್ ಕೊಡಿ",
"ಕೇಕ್ ಮೇಲೆ ಹೆಸರು ಬರೀರಿ"); with speech-recogniser noise (clipped vowels, e/i swaps, misheard item names like
"ಮೊಟ್ಟಿ" for ಮೊಟ್ಟೆ, stray words). It also writes `test.jsonl`: 5,000 sentences
never used in training, for the keep-or-not decision below.

Beyond the model, the rules (`src/lib/parser.ts`) guess a half-heard item name
next to an amount (`fuzzyProducts`, yellow line); when the shopkeeper confirms
or corrects it, the heard word becomes that item's alias.

## 3. Learning loop

On the phone (`src/ml/learning.ts`, IndexedDB):

- every sentence heard on the Bill screen is kept with the lines it made;
- **saving the bill** marks those sentences *confirmed*;
- **editing a line** (item or quantity) marks it *corrected*, with the final value;
- **deleting a line** marks it *removed*.

Settings → Learning → **Export training data** writes `opeska-training-DATE.jsonl`.
Word tags are worked out from the bill the shopkeeper **accepted**, not from the
model's guess; a sentence whose tags aren't certain is left out.

### Retrain with shop data

```powershell
mkdir ml\data\real
# copy the exported opeska-training-*.jsonl files from the shops into ml\data\real\
ml\.venv\Scripts\python ml\train_nlu.py --real ml\data\real
```

Real sentences count 5× (`--real-weight`). The new model is written **only if it
beats the current one** (exact sentences and span F1, both at least as good) on
the SAME held-out sentences: `ml/data/test.jsonl` and the shops' held-out real
sentences. The current model is loaded back from `public/models/` and scored on
them, so the comparison stays fair after `generate.ts` changes; `--force`
overrides. Then check `npx vitest run src/ml` (parity, hard cases, the
40-sentence check, a full shop conversation), rebuild and publish the app;
phones download the new `nlu.bin` on their next start.

### Voice clips (opt-in, for speech recognition)

Settings → **Save voice clips** (off by default; the switch is also in the "say it your
way" step of adding an item). Clips are kept with `saveAudioClip(text, blob, rec?)`:

- **Item names** (`src/lib/sayItem.ts`, `src/components/SayItem.tsx`): when an item is added
  or edited, the shopkeeper says it as at the counter ("ondu Gold Winner"). The word goes
  into the item's `said` and `aliases`, so billing knows it at once. The recording is
  labelled with the item's own Kannada spelling when the word is that name said their way
  (`clipText`), and with the words as heard when it is another word ("cheeni").
- **Billing sentences**, only with Opeska's own speech server (`asr/`): exported only after
  the bill was saved without fixing the lines that sentence made (`clipsForTraining`).

The newest 600 clips are kept. **Export voice clips** writes JSON lines:

```json
{"id": "…", "at": 1765900000000, "text": "eradu kg sakkare", "mime": "audio/webm;codecs=opus", "audio_base64": "…"}
```

`text` must be the words that were said (the recogniser's text as the
shopkeeper corrected it), not the bill lines: it is the transcript for
fine-tuning speech recognition (`asr/finetune.py`). (The phone's
recogniser can't share the microphone, so there the item name is said a second time for
the recording, and billing sentences are not recorded.)

## What is not done yet

- Syncing learning data from shops automatically (needs the server + sign-in);
  today it's an export file.
- Recording billing sentences where the phone's own recogniser does the hearing.
- Replacing an item by voice ("uddina bele alla, kadale bele").
