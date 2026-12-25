# Opeska speech recognition (`asr/`)

A small server that turns one spoken sentence into text: Kannada, Hindi, English,
and the mix a kirana shop actually speaks. The app sends the recording and gets the
text back; the bill-understanding model on the phone (`ml/`, `src/ml/`) then makes
bill lines from it, exactly as it does with Chrome's recogniser today.

| | |
|---|---|
| Engine | [faster-whisper](https://github.com/SYSTRAN/faster-whisper) (CTranslate2, int8 on CPU) |
| Kannada model | `vasista22/whisper-kannada-small`: Whisper small fine-tuned on Kannada, Apache-2.0, self-reported WER 8.6 on FLEURS. Converted to int8 (~250 MB on disk) |
| Other option | AI4Bharat IndicConformer 600M (22 languages; gated on Hugging Face, needs torch): `LEKKA_ASR_ENGINE=indic` |
| Noise | voice-activity detection (Silero, cuts silence and background), hum/rumble filter, volume levelling, Whisper's own no-speech and repetition checks, and fine-tuning with shop noise mixed in |
| Shop words | the app sends its item names (most-sold first); they steer the model towards those words, plus a few fraction and unit words, within about half the model's prompt (Kannada letters cost several tokens each; a long prompt makes Whisper repeat itself). If hints ever leave nothing usable, the sentence is tried once more without them |
| Learning | voice clips exported from the app → `prepare_clips.py` → `finetune.py` → a shop-tuned model, kept only if it scores better on held-out clips |
| Privacy | audio is decoded in memory and never written to disk; the log has timings only, never audio or text |

**Status:** the server, its tests and the training scripts are done, and the
Kannada model is converted on this PC (248 MB). Not done yet: on a real shopkeeper's voice the Kannada
model **isn't accurate enough yet** (below); `voice_check.py` scores recordings of
`voice-tests/SCRIPT.md` line by line once there are some.

Checked so far (17 Dec 2026):

- **A real shopkeeper voice** (a 2½-minute WhatsApp recording, cut at pauses into
  39 pieces the way the app would send them, GPU, ~0.35 s a piece): items often
  come through ("ಒಂದು ಕೆಜಿ ತೊಗರಿ ಬೆಳೆ", "ಒಂದು ಪ್ಯಾಕೆಟ್ ಕೊಡು ಕಲ್ಲುಪ್ಪ ಸಣ್ಣುಪ್ಪು",
  "ಶೇಂಗಾ ಇದು ಕಳ್ಳೆ ಬೀಜ", "ಸಕ್ರಿ ಬೆಲ್ಲ") but many pieces lose or garble words.
  **Whisper-Kannada-small isn't good enough yet for natural counter speech**; the
  next candidates are IndicConformer (trained on natural speech from many
  districts) and fine-tuning on the shop's own clips.
  The same recording also found a bug, now fixed: with timestamps turned off this
  model stopped after a word or two ("ಒಂದು ತೊಗರಿ ಬೆಳೆ" → "ಒಂದು").

- Kannada model, Windows Indian-English voice reading Kannada words:
  "ondu kilo sakkare, eradu packet haalu kodi" → "ಒಂದು ಕೀಲೋ ಸಕ್ಕರೆ ಇರಾದು ಪ್ಯಾಕೆಟ್
  ಹಾಲು ಕೋಡಿ", which the app bills as sugar 1 + milk 1 ("ಇರಾದು" for eradu isn't
  read as 2). "akki ardha kilo, togari bele ondu kilo" lost everything after akki.
  The model also drops English number words ("two kilo sugar" → "ಕೀಲೋ ಶುಗರ್").
  A robot voice saying Kannada in an English accent is a hard, unfair test;
  real voices are the real check.
- Speed: **0.2–0.5 s per sentence on the RTX 3050** (int8_float16, ~200 MB of
  GPU memory), 1.7–2 s on the CPU (Whisper small encodes a full 30 s window; beam
  size barely matters). Same text either way.
- Tiny Whisper, Windows English voice: clean, phone audio (webm/opus) and loud
  noise all heard correctly in 200–400 ms; pure noise gives empty text.
- Shop-word hints help: without "haalu" as a hint the first sentence stopped at
  "ಪ್ಯಾಕೆಟ".

## Set up (Windows, once)

```powershell
python -m venv asr\.venv
asr\.venv\Scripts\python -m pip install -r asr\requirements.txt
```

### Use the NVIDIA GPU (optional, ~5× faster)

```powershell
asr\.venv\Scripts\python -m pip install -r asr\requirements-gpu.txt
```

NVIDIA's CUDA 12 libraries (several hundred MB) go into the environment; the
server finds them by itself (`lekka_asr/__init__.py`) and uses the GPU when
`LEKKA_ASR_DEVICE` is `auto`. Needs a recent NVIDIA driver; nothing else to install.

### Get the Kannada model

Converting needs the training packages (CPU torch, about 200 MB) and downloads the
model once (about 970 MB). On mobile data, do this on Wi-Fi.

```powershell
asr\.venv\Scripts\python -m pip install -r asr\requirements-train.txt
asr\.venv\Scripts\python asr\convert_model.py
```

This writes `asr/models/whisper-kannada-small-ct2/`; the server uses it from then on.
Without it the server runs multilingual Whisper `small`, which is weak on Kannada
(it warns at start).

## Run

```powershell
asr\.venv\Scripts\python asr\serve.py
```

It listens on `http://127.0.0.1:8765`. Settings (environment variables, all optional):

| Variable | Default | Meaning |
|---|---|---|
| `LEKKA_ASR_MODEL` | shop model, else Kannada model, else `small` | model name or folder for Kannada and `auto` |
| `LEKKA_ASR_MODEL_HI`, `LEKKA_ASR_MODEL_EN` | same as above | a separate model for Hindi / English requests |
| `LEKKA_ASR_ENGINE` | `whisper` | `indic` for IndicConformer |
| `LEKKA_ASR_DEVICE` | `auto` | `cpu` or `cuda`. `auto` tries the GPU and falls back to the CPU when NVIDIA's CUDA 12 libraries aren't installed (as on this PC now) |
| `LEKKA_ASR_INDIC_MODEL` | `ai4bharat/indic-conformer-600m-multilingual` | model for `LEKKA_ASR_ENGINE=indic` |
| `LEKKA_ASR_COMPUTE` | `default` (int8 on CPU) | e.g. `int8_float16` on the GPU |
| `LEKKA_ASR_HOST`, `LEKKA_ASR_PORT` | `127.0.0.1`, `8765` | |
| `LEKKA_ASR_TOKEN` | none | shared secret; **required** when the host isn't 127.0.0.1 |
| `LEKKA_ASR_ORIGINS` | localhost:5180/5181, the Android web view and the live app (with its preview addresses) | sites allowed to call it from a browser; `*` inside an entry matches one run of letters, digits, dots and dashes |
| `LEKKA_ASR_WORKERS` | `1` | sentences transcribed at the same time |

Try it with a recording: `asr\.venv\Scripts\python asr\client.py some.m4a --hints "akki,sakkare"`.

## API

`POST /transcribe` with the recording either as the request body (options in the
query string) or as a form with fields `audio`, `lang`, `hints`.

- `lang`: `kn` (default), `hi`, `en` or `auto`. Kannada also covers mixed
  Kannada-English speech; the model writes English words in Kannada script, which
  the app reads the same way.
- `hints`: item names separated by commas or new lines, most important first.
- Audio: anything a phone records (webm/opus, ogg, mp4/aac, wav), up to 30 s and 10 MB.
- Header `Authorization: Bearer <token>` when a token is set.

```json
{"text": "ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ", "language": "kn", "confidence": 0.87, "duration": 2.4,
 "speech": 1.6, "model": "...", "segments": [...], "ms": 640}
```

Errors are `{"error": "..."}` with 400 (not audio, bad `lang`), 401 (token),
413 (too long or too big). `text` is empty when nothing was said.

`GET /health` says which engine and models are set up.

## Shopkeeper voice: ignore customers

Like setting up "Hey Siri": the shopkeeper records 5 or more sentences (at least
12 s of speech in total) once. After that, every sentence is checked against that
voice before it is transcribed:

| Verdict | Score | What happens |
|---|---|---|
| `shopkeeper` | ≥ 0.30 | transcribed and billed |
| `other` | < 0.20 | ignored (customer, helper, TV), not even transcribed: `{"text": "", "ignored": "not the shopkeeper's voice"}` |
| `unsure` | in between, or under 1 s of speech ("ಸರಿ") | transcribed; the app decides |

- `POST /voice/enroll` with one set-up sentence (same audio formats as `/transcribe`);
  repeat until the answer says `"ready": true`. A clip that is too short, or sounds
  like a different person from the earlier ones, is refused with 422 and a reason.
- `GET /voice` shows progress; `DELETE /voice` forgets the voice.
- `/transcribe` checks the voice by itself once set up; `?voice=off` skips it.
- `?name=` keeps more than one voice (e.g. owner and son), default `shopkeeper`.
- Only the voiceprint is stored, 192 numbers per sentence in
  `asr/data/voice/<name>.json`, never the audio. Deleting that file removes the voice.
- Model: SpeechBrain ECAPA-TDNN (VoxCeleb, Apache-2.0, ~80 MB), ~50 ms per check on
  the CPU. Install `asr/requirements-voice.txt`; without it the server runs with the
  check off. `LEKKA_ASR_VOICE=off` turns it off; `LEKKA_ASR_VOICE_THRESHOLD` moves the line.

Checked (17 Dec 2026): set up from 6 sentences of the WhatsApp recording, then
32 of the shopkeeper's 33 other sentences were accepted (scores 0.37–0.85; the
one miss was a 0.8 s "ಸರಿ", which now counts as `unsure`), and all four Windows
voices were ignored (scores −0.11 to 0.01) in ~60 ms. **Not checked yet against
another real person's voice**, which will score higher than a robot voice; that
test decides whether 0.30 is the right line.

**Works only where Opeska records the audio itself** (this server, or the Android
app). Chrome's recogniser never gives the app the audio, so the website can't
check who is speaking.

## Connect the app

Done in `src/lib/serverSpeech.ts`. The browser app uses this server wherever the
browser can't recognise speech itself: Brave (blocks Google's speech service),
Firefox (has none), Chrome/Edge on iPhone, and any browser whose speech service
fails twice in a row while online. The Android app keeps Android's own recogniser, so **the model trained here is not
used in the Android app**.
Set the address in `.env` and rebuild: `VITE_ASR_URL=http://localhost:8765`
(plus `VITE_ASR_TOKEN=` if the server has a token).

The app keeps the microphone open, cuts phrases at 0.7 s pauses (blips under
0.3 s are dropped, phrases are cut at 12 s), and posts each phrase as a 16 kHz
mono WAV form (`audio`, `lang`, `hints` with item names first). The server
never stores audio; the app keeps clips on the phone only while "Save voice clips" is on
(`ml/README.md`).

Phones: the live app is HTTPS, so it can't call `http://` on the shop's network
(browsers block it). Give the server an HTTPS address, for example a Cloudflare
Tunnel (`cloudflared tunnel --url http://localhost:8765`), and set
`LEKKA_ASR_TOKEN`. A browser on the same laptop can use `http://127.0.0.1:8765`
directly (the server answers Chrome's private-network check).

## Learning loop

```powershell
# 1. In each shop: Settings → Save voice clips (on), bill as usual, then Export voice clips.
# 2. Copy the opeska-voice-*.jsonl files to this PC, e.g. into asr\exports\
asr\.venv\Scripts\python asr\prepare_clips.py asr\exports        # → asr\data\ (wav + manifest), adds only new clips
asr\.venv\Scripts\python asr\evaluate.py                          # how well the current model hears them
asr\.venv\Scripts\python asr\finetune.py --encoder-only --augment --batch 4 --accum 4 --epochs 12 --lr 3e-5 --convert
#    (add --noise-dir asr\noise once there are recordings of the shop's own noise)
# 3. Restart serve.py: it uses asr\models\lekka-kannada-ct2 when present.
```

- 10 % of clips are held out for testing, chosen by clip id, so a test clip never
  ends up in training on later runs.
- Accuracy is the **word error rate on the words as the bill reads them**
  (`keywords.ts` runs the app's own `keyWords`, `readNumber` and `unitOf`):
  "ಎರಡು ಕೆಜಿ", "eradu kilo" and "2 kg" all count as the same, because the bill
  reads them the same. Character error rate is printed too.
- `finetune.py` starts from the last shop model (or the Kannada model). By default it
  trains the decoder; **with few clips use `--encoder-only --augment`** (see the results
  below). `--train-encoder` trains the whole model, for when there are a few hours of
  clips and more than 4 GB of GPU memory. It mixes in noise (`--noise-dir`: recordings of the shop with no one talking
  to the app; synthetic noise otherwise), and **keeps the new model only if its
  word error rate on the test clips is not worse**; `--force` overrides. It needs at
  least 20 training clips.
- On this PC's CPU, expect minutes per epoch for a few hundred clips. With the RTX
  3050, install the CUDA build of torch and it uses the GPU (fp16) by itself.

### Results on the owner's recordings (24 Dec 2026)

300 script lines (rounds 1 and 2, 19 min, quiet room, one voice): 270 for training, 30 held out.

| Practice split (240 train, 30 round 2 clips held out) | Word error |
|---|---|
| Round 1 model | 67 % |
| Decoder only, 5 epochs / 10 epochs | 65 % / 69 % (it memorises the sentences) |
| `--encoder-only --augment`, 12 epochs, from the round 1 model | 53 % |
| the same, from the original Kannada model | 53 % |

The chosen way, trained on all 270, then the 30 held-out clips once, through the server's own engine:

| | Round 1 model | New model |
|---|---|---|
| Word error | 51 % | **39 %** |
| Same bill as the exact words would give | 12 of 30 | 14 of 30 |
| Word error with 30 shop words as hints | 62 % | 38 % |

Still far from good enough to bill alone, and not tested with noise or another person's voice.
One run is about 13 minutes on the RTX 3050; `--batch 8` fills its 4 GB and is slower.

## Tests

```powershell
cd asr; .venv\Scripts\python -m pytest -q
```

They use a stand-in engine, so they need no model: audio decoding and clean-up,
shop-word hints, output clean-up, the API (uploads, limits, token, browser
access), clip import and the accuracy measure.

## Files

| File | |
|---|---|
| `serve.py` | starts the server |
| `lekka_asr/server.py` | HTTP API |
| `lekka_asr/engines.py` | faster-whisper and IndicConformer engines, output clean-up |
| `lekka_asr/audio.py` | decode any phone audio to 16 kHz, hum filter, volume levelling |
| `lekka_asr/hints.py` | shop-word hints within the model's prompt budget |
| `lekka_asr/clips.py`, `prepare_clips.py` | exported voice clips → dataset |
| `lekka_asr/metrics.py`, `keywords.ts`, `evaluate.py` | accuracy |
| `finetune.py`, `convert_model.py` | training and conversion |
| `client.py` | send a file to the server from the command line |

`asr/.venv`, `asr/models/`, `asr/data/` and `asr/runs/` stay on this PC (git-ignored).
