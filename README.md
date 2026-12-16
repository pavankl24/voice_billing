# Lekka · ಲೆಕ್ಕ — Kannada voice billing

Phone-first billing for kirana shops: speak items in Kannada, get the bill, take cash / UPI / khata.

## Run

```
npm install
npm run dev      # http://localhost:5180 (also on your Wi-Fi IP for the phone)
npm test         # parser tests
```

Voice recognition needs **Chrome on Android** (kn-IN). Other browsers can use the Type box.
The microphone only works on `localhost` or **https**, so to try voice on a phone, deploy it (e.g. Firebase Hosting) or use a tunnel.

## Sign-in

Copy `.env.example` to `.env` and fill in a Firebase web app's keys, then enable **Google** and **Phone** sign-in in Firebase Authentication.
Without keys, the login screen offers a local demo.

## How speech becomes a bill

- `src/lib/kannada.ts` – Kannada script → Latin, "sound keys" so spelling differences still match
- `src/lib/numbers.ts` – Kannada numbers (nalavattaidu = 45, ondu vare = 1½, ardha, kaalu), units
- `src/lib/parser.ts` – items, pack sizes, ₹-amount items, commands (start, end, hold, cancel, remove, price change), chatter filter
- `src/lib/billing.ts` – bill lines, parking bills, alias learning, saving bills and khata
- `src/lib/voice.ts` / `voiceController.ts` – speech recognition, mic level, routing phrases
- `src/components/VoiceOrb.tsx` – the water orb animation

## Voice phrases

| Say | Does |
|---|---|
| Hey Lekka | start a bill (always listening on the Bill tab, no tap) |
| Lekka stop · mic off | turn the microphone off (tap the orb to listen again) |
| eradu kg sakkare ondu packet haalu | add items |
| hattu rupayi kothambari | ₹10 worth |
| ondu cothas coffee | asks 250 g or 500 g |
| sakkare tegi · kone item cancel | remove sugar · remove last |
| haalu mooru maadi | change quantity |
| sakkare bele nalavattaidu maadi | change price (asks to confirm) |
| ee bill hold maadi | park the bill, serve the next customer |
| bill mugisi · total | go to payment |
| cash · UPI · Ramesh khatege haaku | payment |
| saavira cash, baaki Ramesh khatege | ₹1000 paid, the rest goes to Ramesh's khata |

Items page (tap its mic):

| Say | Does |
|---|---|
| sakkare bele nalavattaidu | sugar price ₹45/kg |
| cothas ainooru gram munnooru hattu | 500 g coffee price ₹310 |
| togari bele eshtu? | shows and says the price |
| hosa product kadle beeja nooru nalavattu rupayi kg | opens a new item, filled in |
| scan | opens the barcode scanner |

Barcodes: scan a pack once and pick which item/size it is; after that, scanning on the Bill tab adds it directly.
Bills go out by **SMS** (any phone) or **WhatsApp**; the phone's own app opens with the text ready.

Not built yet: speaker verification (only the owner's voice), a trained wake-word model, on-device Kannada model, automatic SMS without pressing send (needs a paid SMS gateway), cloud backup.
