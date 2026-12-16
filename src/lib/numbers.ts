// Spoken numbers, fractions and units in Kannada (script + Latin), with some
// English and Hindi mixed in, as shopkeepers actually speak.
import { keyWords, soundKey, transliterate } from "./kannada";

const key = (w: string) => keyWords(w).join("");

const UNITS: [string[], number][] = [
  [["ondu", "ond", "ಒಂದು", "one", "ek"], 1],
  [["eradu", "yeradu", "ಎರಡು", "two", "do"], 2],
  [["mooru", "muru", "ಮೂರು", "three", "teen"], 3],
  [["naalku", "nalku", "ನಾಲ್ಕು", "four"], 4],
  [["aidu", "aydu", "ಐದು", "five", "paanch"], 5],
  [["aaru", "ಆರು", "six"], 6],
  [["elu", "yelu", "eelu", "ಏಳು", "seven"], 7],
  [["entu", "yentu", "ಎಂಟು", "eight"], 8],
  [["ombattu", "ombhattu", "ಒಂಬತ್ತು", "nine"], 9],
];

const TEENS: [string[], number][] = [
  [["hattu", "ಹತ್ತು", "ten", "das"], 10],
  [["hannondu", "ಹನ್ನೊಂದು", "eleven"], 11],
  [["hanneradu", "ಹನ್ನೆರಡು", "twelve"], 12],
  [["hadimooru", "ಹದಿಮೂರು", "thirteen"], 13],
  [["hadinaalku", "ಹದಿನಾಲ್ಕು", "fourteen"], 14],
  [["hadinaidu", "ಹದಿನೈದು", "fifteen"], 15],
  [["hadinaaru", "ಹದಿನಾರು", "sixteen"], 16],
  [["hadinelu", "ಹದಿನೇಳು", "seventeen"], 17],
  [["hadinentu", "ಹದಿನೆಂಟು", "eighteen"], 18],
  [["hattombattu", "ಹತ್ತೊಂಬತ್ತು", "nineteen"], 19],
];

const TENS: [string[], number][] = [
  [["ippattu", "ಇಪ್ಪತ್ತು"], 20],
  [["moovattu", "muvattu", "ಮೂವತ್ತು"], 30],
  [["nalavattu", "nalvattu", "ನಲವತ್ತು"], 40],
  [["aivattu", "ಐವತ್ತು"], 50],
  [["aravattu", "ಅರವತ್ತು"], 60],
  [["eppattu", "ಎಪ್ಪತ್ತು"], 70],
  [["embattu", "ಎಂಬತ್ತು"], 80],
  [["tombattu", "ತೊಂಬತ್ತು"], 90],
];

const ENGLISH_TENS: [string[], number][] = [
  [["twenty", "bees"], 20], [["thirty"], 30], [["forty"], 40],
  [["fifty", "pachas", "pachaas"], 50], [["sixty"], 60], [["seventy"], 70],
  [["eighty"], 80], [["ninety"], 90],
];

const HUNDREDS: [string[], number][] = [
  [["nooru", "ನೂರು", "hundred", "sau"], 100],
  [["innooru", "ಇನ್ನೂರು"], 200],
  [["munnooru", "ಮುನ್ನೂರು"], 300],
  [["naanooru", "ನಾನೂರು"], 400],
  [["ainooru", "ಐನೂರು"], 500],
  [["aarunooru", "ಆರುನೂರು"], 600],
  [["elunooru", "ಏಳುನೂರು"], 700],
  [["entunooru", "ಎಂಟುನೂರು"], 800],
  [["ombainooru", "ಒಂಬೈನೂರು"], 900],
  [["saavira", "ಸಾವಿರ", "thousand"], 1000],
];

const NUMBER_WORDS = new Map<string, number>();
function add(words: string[], n: number) {
  for (const w of words) NUMBER_WORDS.set(key(w), n);
}
for (const [w, n] of [...UNITS, ...TEENS, ...TENS, ...ENGLISH_TENS, ...HUNDREDS]) add(w, n);

// Compound tens: "nalavattaidu" (45), "ippattmooru" (23), "ಇಪ್ಪತ್ತೈದು" (25)…
for (const [tensWords, t] of TENS) {
  for (const tw of tensWords) {
    const base = transliterate(tw).replace(/u$/, "");
    for (const [unitWords, u] of UNITS.slice(0, 9)) {
      for (const uw of unitWords.slice(0, 2)) {
        NUMBER_WORDS.set(soundKey(base + transliterate(uw)), t + u);
      }
    }
  }
}

const FRACTIONS = new Map<string, number>();
for (const [words, n] of [
  [["ardha", "arda", "ಅರ್ಧ", "half"], 0.5],
  [["kaalu", "kaal", "ಕಾಲು", "quarter", "pav"], 0.25],
  [["mukkaalu", "mukkal", "ಮುಕ್ಕಾಲು"], 0.75],
] as [string[], number][]) {
  for (const w of words) FRACTIONS.set(key(w), n);
}

const VARE = new Set(["vare", "ವರೆ", "vari"].map(key)); // "ondu vare" = 1½

export type UnitWord = "kg" | "g" | "l" | "ml" | "packet" | "piece" | "dozen" | "rs";

const UNIT_WORDS = new Map<string, UnitWord>();
for (const [words, u] of [
  [["kg", "kgs", "kilo", "kilu", "kilogram", "keji", "ಕೆಜಿ", "ಕಿಲೋ", "ಕೆ.ಜಿ"], "kg"],
  [["gram", "grams", "g", "gm", "gms", "graam", "ಗ್ರಾಂ", "ಗ್ರಾಮ್"], "g"],
  [["litre", "liter", "litres", "ltr", "l", "lit", "litar", "leetar", "ಲೀಟರ್"], "l"],
  [["ml", "mili", "millilitre", "emel", "ಎಂಎಲ್"], "ml"],
  [["packet", "packets", "pkt", "paket", "pyaket", "pack", "ಪ್ಯಾಕೆಟ್", "ಪ್ಯಾಕ್", "cover", "kavar", "ಕವರ್"], "packet"],
  [["piece", "pieces", "pcs", "pc", "pis", "ಪೀಸ್"], "piece"],
  [["dozen", "dajan", "ಡಜನ್"], "dozen"],
  [["rs", "rupees", "rupee", "rupayi", "rupai", "rupaayi", "rupaay", "ರೂಪಾಯಿ", "ರುಪಾಯಿ", "ರೂ"], "rs"],
] as [string[], UnitWord][]) {
  for (const w of words) UNIT_WORDS.set(key(w), u);
}

export function unitOf(word: string): UnitWord | undefined {
  return UNIT_WORDS.get(word);
}

export function isNumberWord(word: string): boolean {
  return /^\d+(\.\d+)?$/.test(word) || NUMBER_WORDS.has(word) || FRACTIONS.has(word);
}

/**
 * Read a number starting at words[i]. Handles digits, Kannada number words,
 * "nooru aravattu" (160), "ondu vare" (1½), "ardha" (½), "kaalu" (¼).
 */
export function readNumber(words: string[], i: number): { value: number; len: number } | null {
  const w = words[i];
  if (w === undefined) return null;
  let value: number | undefined;
  let len = 1;
  if (/^\d+(\.\d+)?$/.test(w)) value = parseFloat(w);
  else if (NUMBER_WORDS.has(w)) value = NUMBER_WORDS.get(w)!;
  else if (FRACTIONS.has(w)) return { value: FRACTIONS.get(w)!, len: 1 };
  if (value === undefined) return null;

  // Join numbers said as separate words:
  //   "aidu nooru" → 500, "eradu saavira" → 2000      (multiply)
  //   "nooru aravattu" → 160, "aivattu entu" → 58,
  //   "saavira ainooru" → 1500                          (add a smaller part)
  const placeOf = (n: number) => (n % 1000 === 0 ? 1000 : n % 100 === 0 ? 100 : n % 10 === 0 && n >= 10 ? 10 : 1);
  let place = placeOf(value);
  let lastPart = value; // the most recent piece, which "nooru"/"saavira" multiplies
  for (;;) {
    const next = words[i + len];
    const nv = next === undefined ? undefined : NUMBER_WORDS.get(next);
    if (nv === undefined) break;
    if ((nv === 100 || nv === 1000) && lastPart < nv && Number.isInteger(lastPart)) {
      value += lastPart * nv - lastPart;
      lastPart *= nv;
      place = nv;
    } else if (nv < place && placeOf(nv) < place) {
      value += nv;
      lastPart = nv;
      place = placeOf(nv);
    } else break;
    len++;
  }
  // "ondu kaalu" → 1¼, "eradu mukkaalu" → 2¾
  if (words[i + len] && FRACTIONS.has(words[i + len]) && Number.isInteger(value) && value < 100) {
    value += FRACTIONS.get(words[i + len])!;
    len++;
  }
  // "ondu vare" → 1.5
  if (words[i + len] && VARE.has(words[i + len])) {
    value += 0.5;
    len++;
  }
  return { value, len };
}
