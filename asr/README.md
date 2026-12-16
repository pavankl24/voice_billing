# Lekka speech recognition (`asr/`)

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

**Status:** the server, its tests and the training scripts are done. Not done yet:
the app doesn't call this server (see "Connect the app"), and the Kannada model
isn't downloaded on this PC (about 1 GB, once), so **Kannada accuracy has not been
measured yet**. Checked so far with the tiny Whisper model and a Windows-voice
English sentence, clean, as phone audio (webm/opus) and with loud noise mixed in:
all three heard correctly ("2 kilo sugar and 1 packet milk please") in
200–400 ms on this laptop's CPU; pure noise gives empty text.

## Set up (Windows, once)

```powershell
python -m venv asr\.venv
asr\.venv\Scripts\python -m pip install -r asr\requirements.txt
```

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
| `LEKKA_ASR_ORIGINS` | localhost:5180 and the live app | sites allowed to call it from a browser |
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

## Connect the app (not done)

The app needs a recogniser that records each sentence with `MediaRecorder` and
posts it here, next to the Chrome one in `src/lib/voice.ts`:

```ts
const form = new FormData();
form.append("audio", blob, "s.webm");
form.append("lang", "kn");
form.append("hints", products.map((p) => p.name).join(","));
const r = await fetch(`${ASR_URL}/transcribe`, { method: "POST", body: form, headers: { Authorization: `Bearer ${token}` } });
const { text } = await r.json(); // → understand(text, catalog) as today
```

Then call `saveAudioClip(text, blob)` when "Save voice clips" is on. **The clip's
`text` must be the words that were said** (the recogniser's text, as the
shopkeeper corrected it), not the bill lines: fine-tuning learns sound → words.

Phones: the live app is HTTPS, so it can't call `http://` on the shop's network
(browsers block it). Give the server an HTTPS address, for example a Cloudflare
Tunnel (`cloudflared tunnel --url http://localhost:8765`), and set
`LEKKA_ASR_TOKEN`. A browser on the same laptop can use `http://127.0.0.1:8765`
directly (the server answers Chrome's private-network check).

## Learning loop

```powershell
# 1. In each shop: Settings → Save voice clips (on), bill as usual, then Export voice clips.
# 2. Copy the lekka-voice-*.jsonl files to this PC, e.g. into asr\exports\
asr\.venv\Scripts\python asr\prepare_clips.py asr\exports        # → asr\data\ (wav + manifest), adds only new clips
asr\.venv\Scripts\python asr\evaluate.py                          # how well the current model hears them
asr\.venv\Scripts\python asr\finetune.py --convert --noise-dir asr\noise
# 3. Restart serve.py: it uses asr\models\lekka-kannada-ct2 when present.
```

- 10 % of clips are held out for testing, chosen by clip id, so a test clip never
  ends up in training on later runs.
- Accuracy is the **word error rate on the words as the bill reads them**
  (`keywords.ts` runs the app's own `keyWords`, `readNumber` and `unitOf`):
  "ಎರಡು ಕೆಜಿ", "eradu kilo" and "2 kg" all count as the same, because the bill
  reads them the same. Character error rate is printed too.
- `finetune.py` starts from the last shop model (or the Kannada model), trains
  the decoder (`--train-encoder` for the whole model once there are a few hours of
  clips), mixes in noise (`--noise-dir`: recordings of the shop with no one talking
  to the app; synthetic noise otherwise), and **keeps the new model only if its
  word error rate on the test clips is not worse**; `--force` overrides. It needs at
  least 20 training clips.
- On this PC's CPU, expect minutes per epoch for a few hundred clips. With the RTX
  3050, install the CUDA build of torch and it uses the GPU (fp16) by itself.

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
