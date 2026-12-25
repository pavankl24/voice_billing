# Opeska: Voice-First Billing for Neighbourhood Grocery Stores

Opeska is a mobile point-of-sale application for small, independent grocery stores in
Karnataka, India. The shopkeeper speaks the order in Kannada (or mixed Kannada, Hindi
and English), and Opeska turns the speech into an itemised bill, collects payment by
cash, UPI or customer credit, and shares the receipt by SMS or WhatsApp.

The product is delivered as an Android application (primary target, Google Play) built
from a single React/TypeScript code base that also runs as a Progressive Web App.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Building the Android app](#building-the-android-app)
- [Speech-recognition server](#speech-recognition-server)
- [Machine-learning pipeline](#machine-learning-pipeline)
- [Testing](#testing)
- [Privacy and data handling](#privacy-and-data-handling)
- [Project status](#project-status)

## Features

**Voice billing**
- Hands-free operation with no wake word: the first item said opens a new bill, and a
  tap on the voice button pauses or resumes listening. While a bill is open the microphone keeps listening on
  every screen; conversation that is not part of the order is ignored.
- Items with quantities, units, pack sizes, fractional measures and rupee amounts
  ("10 rupees' worth of an item"), in any word order and in several regional dialects.
- Spoken corrections: remove an item, remove the last item, change a quantity, change a
  price (with confirmation).
- Ambiguity handling: when an item has several pack sizes, the app asks which one.
- Bill management: park (hold) a bill to serve the next customer, resume it later,
  cancel, or proceed to payment.
- Background-conversation filter that ignores chatter that is not part of the order.

**Payments and accounts**
- Cash, UPI (QR code generated on screen) and customer credit ledger.
- Split payment by voice, for example a partial cash payment with the balance added to
  a named customer's credit account.
- Receipts sent by SMS and WhatsApp automatically through Opeska's server, or from
  the phone's own SMS or WhatsApp application where the server is not set up.

**Catalogue**
- Built-in master catalogue of common grocery items with regional names.
- Voice-driven catalogue editing: set prices, query prices, create new items with the
  form pre-filled from speech.
- Barcode scanning: a pack is linked to a catalogue item once and is added directly to
  the bill on later scans. Product details can be looked up from Open Food Facts.
- Alias learning: names the shopkeeper uses for an item are learned from corrections.

**Companion** (learned from the shop's own bills, on the phone)
- "Ramesh's usual" / "ರಮೇಶ್ ಮಾಮೂಲಿ ಹಾಕು": fills in what a regular customer usually takes.
- Suggests items often bought together with the ones on the bill; one tap adds them.
- Khata reminders: lists who has owed money for 15 days or more, with a ready SMS or
  WhatsApp message that the shopkeeper sends.

**Reporting**
- Daily sales summary, bill review and customer credit balances.

## Architecture

```
 Microphone
     │
     ▼
 Speech recognition ─────────────── Android: native SpeechRecognizer (LekkaSpeech plugin)
     │                              Browser: Web Speech API
     │                              Planned: self-hosted Whisper server (asr/)
     ▼
 Text normalisation  ─────────────── script transliteration, phonetic "sound keys",
     │                              number and unit parsing (src/lib)
     ▼
 Bill understanding  ─────────────── on-device neural tagger (src/ml, ~0.6 MB, int8)
     │                              with a rule-based parser as fallback (src/lib/parser.ts)
     ▼
 Bill state and storage ──────────── bills, credit ledger, customers, items on the phone
     │                              (IndexedDB, src/lib/localDb.ts)
     │        └── cloud backup ──── Firebase Firestore when signed in (src/lib/cloudSync.ts)
     ▼
 Payment and receipt ─────────────── UPI QR, SMS / WhatsApp share
```

Key design decisions:

- **Offline first.** Parsing and bill understanding run entirely on the device in plain
  TypeScript, with no ML runtime to download. Only speech recognition requires a
  recogniser (the platform's or the self-hosted server).
- **The phone is the main copy.** Every bill, credit entry, customer and item is a
  separate IndexedDB record, so storage grows with the phone's free space and a save
  writes only what changed. When the owner is signed in, the same changes are sent to
  Firestore in the background; offline changes wait in Firestore's queue on the phone
  and are sent when the connection returns. Signing in on a new phone restores the shop.
- **Model plus rules.** The neural tagger is used only when its confidence for every
  relevant word is at least 70 %; otherwise the deterministic parser decides. Commands
  (start, total, hold, cancel, price change) are always handled by rules.
- **Same logic on every platform.** On Android, a JavaScript shim
  (`src/lib/nativeSpeech.ts`) exposes the native recogniser through the same interface
  as the Web Speech API, so the voice controller is shared between the app and the
  browser.

## Technology stack

| Layer | Technology |
|---|---|
| User interface | React 19, TypeScript 7, Vite 8 |
| Android shell | Capacitor 9, custom Java plugin for speech recognition |
| Authentication | Firebase Authentication (Google and phone number) |
| Storage | IndexedDB on the device; Firebase Cloud Firestore for the online backup |
| Barcode scanning | ZXing |
| On-device model | Custom character-CNN + attention tagger, trained in PyTorch, inference in TypeScript |
| Speech server | Python 3.11, FastAPI, faster-whisper (CTranslate2), SpeechBrain ECAPA for speaker verification |
| Tests | Vitest (app), pytest (speech server) |
| Hosting (web) | Cloudflare Workers static assets |

## Repository layout

```
src/
  App.tsx, main.tsx        Application entry point and routing
  screens/                 Bill, Today, Credit ledger, Products, Review, Settings, Login
  components/              Voice orb, barcode scanner, product sheet, shared UI
  lib/                     Core logic
    kannada.ts             Script transliteration and phonetic matching keys
    numbers.ts             Spoken numbers, fractions and units
    parser.ts              Rule-based order parser and command recognition
    billing.ts             Bill lines, held bills, aliases, saving bills and credit
    voice.ts               Speech-recognition session management and mic level
    voiceController.ts     Routing of recognised phrases to actions
    nativeSpeech.ts        Bridge to the Android speech plugin
    micPermission.ts       Microphone permission handling (web and Android)
  ml/                      On-device bill-understanding model and learning loop
  data/                    Master product catalogue
public/models/             Trained model weights (nlu.bin, nlu.json)
ml/                        Training-data generator and model training (see ml/README.md)
asr/                       Self-hosted speech-recognition server (see asr/README.md)
server/                    Opeska's server: sends bills, checks plans and payments (Cloudflare Worker)
android/                   Capacitor Android project
assets/                    Icon sources and Play Store graphics
docs/                      Play Store checklist, setup steps for login, messages and plans, draft privacy policy
voice-tests/               Script for recording evaluation clips (recordings are not committed)
```

## Getting started

Prerequisites: Node.js 22 or later and npm.

```powershell
npm install
npm run dev          # http://localhost:5180, also reachable on the local network
npm run phone        # HTTPS on port 5181 for testing on a phone over Wi-Fi
npm test             # unit tests
npm run build        # type-check and production build into dist/
```

Browsers allow microphone access only on `localhost` or over HTTPS. `npm run phone`
serves with a self-signed certificate, which the phone accepts after a one-time warning.
In the browser, voice input requires Chrome on Android with the Kannada (kn-IN)
recogniser; other browsers can use the text input.

## Configuration

Copy `.env.example` to `.env` and provide the Firebase web-app configuration:

| Variable | Description |
|---|---|
| `VITE_FIREBASE_API_KEY` | Firebase web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase authentication domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_APP_ID` | Firebase web app ID |
| `VITE_SERVER_URL` | Address of Opeska's server (optional) |
| `VITE_APP_CHECK`, `VITE_RECAPTCHA_KEY` | Firebase App Check (optional) |

Enable the Google and Phone sign-in providers in Firebase Authentication. Without this
configuration the login screen offers a local demo mode. `.env` is excluded from version
control.

Phone and Google login in the Android app also need `android/app/google-services.json`.
Automatic bills and paid plans need the server in `server/` (a Cloudflare Worker). Steps:
[docs/MESSAGES.md](docs/MESSAGES.md) for login and messages, [docs/PLANS.md](docs/PLANS.md)
for plans, Google Play payments and App Check.

### Cloud backup (Firestore)

1. In the Firebase console, open **Firestore Database → Create database**, choose
   **production mode** and the region **asia-south1 (Mumbai)**.
2. Open the **Rules** tab, replace its content with [firestore.rules](firestore.rules) and
   press **Publish**. The rules let each signed-in owner read and write only
   `shops/{their uid}`.
3. Rebuild the app. Owners signed in with Google or a phone number are backed up
   automatically; the status and an on/off switch are in Settings → Account. The demo
   login stays on the phone only.

Data layout: `shops/{uid}` holds the shop settings (without the owner PIN), and
`shops/{uid}/bills`, `khata`, `customers` and `products` hold one document per record.

## Building the Android app

Prerequisites: Android Studio (with an Android SDK that supports API level 37) and
JDK 21.

```powershell
npm run build                 # build the web app into dist/
npx cap sync android          # copy dist/ and plugins into the Android project
cd android
.\gradlew.bat assembleDebug   # APK: android/app/build/outputs/apk/debug/app-debug.apk
```

Alternatively, open the `android/` folder in Android Studio and run the app on an
emulator or a connected device.

| Setting | Value |
|---|---|
| Application ID | `in.lekka.app` |
| Minimum SDK | 26 (Android 8.0) |
| Target / compile SDK | 37 |
| Permissions | Internet, microphone, camera (barcode scanning) |

Speech recognition on Android uses the device's recognition service (normally the
Google app). Kannada must be available as a voice-input language on the device; the
emulator additionally requires a signed-in Google account and host microphone access.

Publishing requirements and open items for Google Play are tracked in
[docs/PLAY_STORE.md](docs/PLAY_STORE.md).

## Speech-recognition server

`asr/` contains a self-hosted speech-to-text service intended to replace the platform
recogniser. It provides:

- Transcription with a Kannada fine-tuned Whisper model (int8, CPU or CUDA GPU),
  voice-activity detection and noise filtering.
- Vocabulary hints from the shop's own catalogue to bias recognition towards item names.
- Speaker verification: the shopkeeper enrols their voice once, and audio from other
  speakers (for example customers) is ignored. Only voice embeddings are stored, never
  audio.
- Scripts for preparing recorded clips, fine-tuning and evaluation.

The app does not call this server yet. Setup, API and measured results are documented
in [asr/README.md](asr/README.md).

## Machine-learning pipeline

The bill-understanding model tags each word of a recognised sentence as item name,
quantity, correction or removal, and scores whether the sentence is order speech or
conversation. Training data is generated synthetically from labelled vocabulary with
simulated recogniser errors, and the on-device learning loop collects shopkeeper
corrections for retraining. See [ml/README.md](ml/README.md).

## Testing

```powershell
npm test                                          # app: parser, billing, dialects, model parity
npm run typecheck                                 # TypeScript project check
asr\.venv\Scripts\python -m pytest asr\tests      # speech server
```

The model parity test verifies that the TypeScript inference produces the same outputs
as the PyTorch reference.

## Privacy and data handling

- No API keys or secrets are stored in the repository.
- Bills, customer credit balances, customers and items are stored on the device and,
  for signed-in owners, backed up to Firestore under rules that admit only that owner.
  The owner PIN, voice data and learning data are never uploaded.
- The speech server processes audio in memory and does not write it to disk; logs
  contain timings only.
- Voice recordings, training data and downloaded models are excluded from version
  control.

A draft privacy policy is in [docs/privacy-policy.md](docs/privacy-policy.md).

## Project status

| Area | Status |
|---|---|
| Voice billing, payments, credit ledger, catalogue, barcode scanning | Implemented |
| On-device bill-understanding model and learning loop | Implemented |
| Android app with native speech recognition | Implemented, in testing |
| Self-hosted speech server with speaker verification | Implemented, not yet integrated |
| On-device storage (IndexedDB) with Firestore cloud backup | Implemented; needs the Firebase project |
| Automatic SMS / WhatsApp bills, native OTP login | Implemented; needs the owner's accounts (docs/MESSAGES.md) |
| Native Google sign-in, account deletion | Implemented; Google sign-in needs `google-services.json` |
| Free / Pro plans, 3-day trial, Google Play payments, App Check | Implemented, switched off (docs/PLANS.md) |
| Google Play release | Not started (see docs/PLAY_STORE.md) |

Planned work:

- Integrate the self-hosted speech server and speaker verification into the app.
- Improve Kannada recognition accuracy on natural counter speech (alternative models,
  fine-tuning on recorded shop audio).
- Continuous microphone capture in the Android app (removes the recogniser's start and
  stop tones).
- Automatic khata reminders through Opeska's server.
