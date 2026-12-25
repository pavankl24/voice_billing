// Spoken numbers, fractions and units in Kannada (script + Latin), with some
// English and Hindi mixed in, as shopkeepers actually speak.
import { keyWords, soundKey, transliterate } from "./kannada";

const key = (w: string) => keyWords(w).join("");

// Kannada forms first (script and Latin), then English, Hindi/Urdu (Kalaburagi,
// Bidar), Telugu (Raichur, Ballari, Kolar) and Marathi (Bidar, Belagavi) words
// shopkeepers mix in. Clipped forms ("ond", "erd", "mur", "hatt", "ಮೂರ್") are
// added automatically below.
const UNITS: [string[], number][] = [
  [["ondu", "ond", "ಒಂದು", "wondu", "one", "ek", "okati"], 1],
  [["eradu", "yeradu", "ಎರಡು", "erd", "yerd", "erdu", "yerdu", "ಎರ್ಡು", "ಎರ್ಡ್", "yaradu", "yardu", "two", "do", "rendu", "don"], 2],
  [["mooru", "muru", "ಮೂರು", "three", "teen", "moodu"], 3],
  [["naalku", "nalku", "ನಾಲ್ಕು", "four", "char", "chaar", "naalugu"], 4],
  [["aidu", "aydu", "ಐದು", "ಅಯ್ದು", "five", "paanch", "panch"], 5],
  // (Hindi "chhe" left out: it sounds like "ke" in "ಕೆ.ಜಿ")
  [["aaru", "ಆರು", "six"], 6],
  [["elu", "yelu", "eelu", "ಏಳು", "seven", "saat"], 7],
  [["entu", "yentu", "ಎಂಟು", "eight", "aath"], 8],
  [["ombattu", "ombhattu", "ಒಂಬತ್ತು", "nine", "nau"], 9],
];

const TEENS: [string[], number][] = [
  // (English "ten" left out: it sounds like Hindi "teen" = 3; the phone writes English numbers as digits)
  [["hattu", "ಹತ್ತು", "das"], 10],
  [["hannondu", "ಹನ್ನೊಂದು", "eleven", "gyarah", "gyara"], 11],
  [["hanneradu", "ಹನ್ನೆರಡು", "twelve", "barah", "bara"], 12],
  [["hadimooru", "ಹದಿಮೂರು", "thirteen", "terah"], 13],
  [["hadinaalku", "ಹದಿನಾಲ್ಕು", "fourteen", "chaudah"], 14],
  [["hadinaidu", "ಹದಿನೈದು", "fifteen", "pandrah", "pandra"], 15],
  [["hadinaaru", "ಹದಿನಾರು", "sixteen", "solah"], 16],
  [["hadinelu", "ಹದಿನೇಳು", "seventeen", "satrah"], 17],
  [["hadinentu", "ಹದಿನೆಂಟು", "eighteen", "atharah"], 18],
  [["hattombattu", "ಹತ್ತೊಂಬತ್ತು", "nineteen", "unnees"], 19],
];

const TENS: [string[], number][] = [
  [["ippattu", "ಇಪ್ಪತ್ತು"], 20],
  [["moovattu", "muvattu", "ಮೂವತ್ತು"], 30],
  [["nalavattu", "nalvattu", "ನಲವತ್ತು"], 40],
  [["aivattu", "ಐವತ್ತು"], 50],
  [["aravattu", "aruvattu", "ಅರವತ್ತು"], 60],
  [["eppattu", "ಎಪ್ಪತ್ತು"], 70],
  [["embattu", "enbattu", "ಎಂಬತ್ತು"], 80],
  [["tombattu", "ತೊಂಬತ್ತು"], 90],
];

const ENGLISH_TENS: [string[], number][] = [
  [["twenty", "bees"], 20], [["thirty", "tees"], 30], [["forty", "chalis", "chaalees", "chalees"], 40],
  [["fifty", "pachas", "pachaas", "pannas"], 50], [["sixty"], 60], [["seventy", "sattar"], 70],
  [["eighty", "assi"], 80], [["ninety", "nabbe"], 90],
];

const HUNDREDS: [string[], number][] = [
  [["nooru", "ನೂರು", "noora", "hundred", "sau", "shambhar"], 100],
  [["innooru", "ಇನ್ನೂರು"], 200],
  [["munnooru", "ಮುನ್ನೂರು"], 300],
  [["naanooru", "naalknooru", "naannooru", "ನಾನೂರು", "ನಾಲ್ಕುನೂರು"], 400],
  [["ainooru", "aynooru", "aidnooru", "ಐನೂರು"], 500],
  [["aarunooru", "aarnooru", "ಆರುನೂರು", "ಆರ್ನೂರು"], 600],
  [["elunooru", "elnooru", "ಏಳುನೂರು", "ಏಳ್ನೂರು"], 700],
  [["entunooru", "entnooru", "ಎಂಟುನೂರು", "ಎಂಟ್ನೂರು"], 800],
  [["ombainooru", "ಒಂಬೈನೂರು"], 900],
  [["saavira", "ಸಾವಿರ", "saavirada", "ಸಾವಿರದ", "thousand", "hazaar", "hajar"], 1000],
];

/** "two more" said as one word */
export const MORE_COUNTS: [string[], number][] = [
  [["inneradu", "ಇನ್ನೆರಡು", "innerdu", "ಇನ್ನೆರ್ಡು"], 2],
  [["innmooru", "ಇನ್ಮೂರು", "ಇನ್ನುಮೂರು"], 3],
  [["innaalku", "ಇನ್ನಾಲ್ಕು"], 4],
  [["innaidu", "ಇನ್ನೈದು"], 5],
];

const NUMBER_WORDS = new Map<string, number>();
const setNum = (k: string, n: number) => {
  if (k && !NUMBER_WORDS.has(k)) NUMBER_WORDS.set(k, n);
};
/** a word and its clipped form: "eradu"/"erad", "ಹತ್ತು"/"ಹತ್ತ್" → "hatt" */
function addWithClipped(w: string, n: number) {
  const k = key(w);
  setNum(k, n);
  if (k.length >= 3 && k.endsWith("u")) setNum(k.slice(0, -1), n);
}
for (const [ws, n] of [...UNITS, ...TEENS, ...TENS, ...ENGLISH_TENS, ...HUNDREDS]) ws.forEach((w) => addWithClipped(w, n));
// "ನೂರಾ ಮೂವತ್ತು" (130), "ಎಂಟು ನೂರಾ ಐವತ್ತು" (850), "ನಾನ್ನೂರಾ ತೊಂಬತ್ತು" (490): hundreds end in -aa before a smaller number
for (const [ws, n] of HUNDREDS) {
  for (const k of ws.map(key)) if (k.endsWith("ru")) setNum(k.slice(0, -1) + "a", n);
}
// "ಇನ್ನೆರಡು" (two more), "ಇನ್ಮೂರು" (three more)…: a number that also says "more" (MORE_COUNTS in parser.ts)
for (const [ws, n] of MORE_COUNTS) ws.forEach((w) => addWithClipped(w, n));

/** Latin and script forms of a group, as plain transliterated text */
const forms = (ws: string[]) => [...new Set(ws.map((w) => transliterate(w).toLowerCase()))].filter((w) => /^[a-z]+$/.test(w));
const kannadaUnits = UNITS.map(([ws, n]) => [forms(ws.slice(0, 4)), n] as [string[], number]);

// Compound tens: "nalavattaidu" (45), "ippattmooru" (23), "ಇಪ್ಪತ್ತೈದು" (25), clipped "ippattaid"…
for (const [tensWords, t] of TENS) {
  for (const tw of forms(tensWords)) {
    const base = tw.replace(/u$/, "");
    for (const [unitWords, u] of kannadaUnits) {
      for (const uw of unitWords) addWithClipped(base + uw, t + u);
    }
  }
}

// Hundreds joined to the rest: "nooraivattu" (150), "ainooraidu" (505), "innooru hattu"…
for (const [hw, h] of HUNDREDS.slice(0, 9)) {
  for (const hf of forms(hw)) {
    const base = hf.replace(/u$/, "");
    for (const [ws, n] of [...kannadaUnits, ...TEENS.map(([w, v]) => [forms(w.slice(0, 2)), v] as [string[], number]), ...TENS.map(([w, v]) => [forms(w), v] as [string[], number])]) {
      for (const w of ws) addWithClipped(base + w, h + n);
      for (const w of ws) addWithClipped(base + "a" + w, h + n); // "noora ondu" said as one word
    }
  }
}

// "-and-a-half" said as one word: "ondoovare" / "ಒಂದೂವರೆ" (1.5), "eraduuvare" (2.5)…
for (const [ws, n] of UNITS.concat(TEENS.slice(0, 1))) {
  for (const w of forms(ws.slice(0, 4))) {
    const stem = w.replace(/u$/, "");
    for (const end of ["uvare", "oovare", "ovare", "uuvare", "vare"]) setNum(soundKey(stem + end), n + 0.5);
  }
}

const FRACTIONS = new Map<string, number>();
for (const [words, n] of [
  // "half" also as the recogniser writes it in Kannada script: "ಹಾಫ್" ("ಹಾಫ್ ಮೀಲ್ಸ್", "ಹಾಫ್ ಕೆಜಿ")
  [["ardha", "arda", "ardh", "ಅರ್ಧ", "ಅರ್ಧಾ", "half", "aadha", "adha", "aadhaa", "ಆಧಾ", "ಅಧಾ", "haaf", "ಹಾಫ್", "ಹಾಪ್", "ಹಾಫು"], 0.5],
  [["kaalu", "kaal", "ಕಾಲು", "ಕಾಲ್", "quarter", "pav", "paav", "paavu", "pao", "pau", "ಪಾವು", "ಪಾವ್"], 0.25],
  [["mukkaalu", "mukkal", "mukkaal", "ಮುಕ್ಕಾಲು", "ಮುಕ್ಕಾಲ್"], 0.75],
  // Hindi, used across North Karnataka: dedh = 1½, dhai = 2½
  [["dedh", "ded", "dedha", "ಡೇಢ್", "ಡೇಡ್", "ಡೆಡ್"], 1.5],
  [["dhai", "dhaai", "dhaayi", "dhaee", "ಢಾಯಿ", "ಡಾಯಿ"], 2.5],
] as [string[], number][]) {
  for (const w of words) FRACTIONS.set(key(w), n);
}

/** "sava kilo" = 1¼, "sava do" = 2¼ (Hindi) */
const SAVA = new Set(["sava", "sawa", "savva", "savaa", "ಸವಾ", "ಸವ್ವಾ"].map(key));
/** "paune kilo" = ¾, "paune do" = 1¾ (Hindi) */
const PAUNE = new Set(["paune", "poune", "pone", "ಪೌನೆ", "ಪೌಣೆ", "ಪೌನ"].map(key));

const VARE = new Set(["vare", "ವರೆ", "vari"].map(key)); // "ondu vare" = 1½

/**
 * kg/g/l/ml: weight and volume · packet/piece/dozen: counts · rs: rupees ·
 * inch/mm/sqmm/w/amp: SIZES that pick a variant (hardware: "ಅರ್ಧ ಇಂಚು ಪೈಪ್" is the ½" pipe,
 * not half a pipe) · m/ft: lengths (wire, hose, rope by the metre; a 6 m pipe).
 */
export type UnitWord = "kg" | "g" | "l" | "ml" | "packet" | "piece" | "dozen" | "rs" | "inch" | "mm" | "sqmm" | "w" | "amp" | "m" | "ft";
/** Units that name a size (pick the variant) rather than an amount. */
export const SIZE_UNITS: ReadonlySet<UnitWord> = new Set<UnitWord>(["inch", "mm", "sqmm", "w", "amp"]);
/**
 * Which counter a count word is: "ಮೂರು ಪ್ಲೇಟ್" (plate) vs "ಎರಡು ಪೀಸ್" (piece) vs "ಒಂದು ಬಾಕ್ಸ್" (box).
 * All of them still count (unit "packet" / "piece" / "dozen"); the kind picks a variant
 * when an item is sold more than one way (kabab by plate or piece, wire by metre or coil).
 */
export type CountKind = "plate" | "piece" | "packet" | "sachet" | "box" | "coil" | "bag" | "bunch" | "dozen" | "length";

const UNIT_WORDS = new Map<string, UnitWord>();
for (const [words, u] of [
  [["kg", "kgs", "kilo", "kilos", "kilu", "kilogram", "keji", "kejee", "ಕೆಜಿ", "ಕೇಜಿ", "ಕಿಲೋ", "ಕಿಲೊ", "ಕೆ.ಜಿ"], "kg"],
  [["gram", "grams", "g", "gm", "gms", "graam", "graamu", "ಗ್ರಾಂ", "ಗ್ರಾಮ್", "ಗ್ರಾಮು"], "g"],
  [["litre", "liter", "litres", "ltr", "l", "lit", "litar", "leetar", "ಲೀಟರ್", "ಲೀಟರು"], "l"],
  [["ml", "mili", "millilitre", "emel", "ಎಂಎಲ್"], "ml"],
  [["packet", "packets", "pkt", "paket", "pyaket", "paakit", "pack", "ಪ್ಯಾಕೆಟ್", "ಪ್ಯಾಕ್", "cover", "kavar", "kavaru", "ಕವರ್",
    "pottana", "ಪೊಟ್ಟಣ", "bottle", "baatli", "batli", "ಬಾಟಲ್", "ಬಾಟ್ಲಿ",
    "sachet", "sachets", "ಸ್ಯಾಶೆ", "ಸ್ಯಾಷೆ", "ಸ್ಯಾಚೆ", "ಸ್ಯಾಚೆಟ್", "ಸ್ಯಾಶೆಟ್", "pouch", "ಪೌಚ್"], "packet"],
  [["piece", "pieces", "pcs", "pc", "pis", "pees", "peesu", "ಪೀಸ್"], "piece"],
  // hotels count dishes and drinks: "ಮೂರು ಪ್ಲೇಟ್ ಇಡ್ಲಿ", "ಎರಡು ಕಪ್ ಕಾಫಿ", "ಒಂದು ಗ್ಲಾಸ್ ಮಜ್ಜಿಗೆ"
  [["plate", "plates", "plet", "pleat", "ಪ್ಲೇಟ್", "ಪ್ಲೇಟು", "ಪ್ಲೇಟ", "ಪ್ಲೆಟ್", "cup", "cups", "kap", "ಕಪ್", "ಕಪ್ಪು", "glass", "glasses", "glaas",
    "ಗ್ಲಾಸ್", "ಗ್ಲಾಸು", "ಲೋಟ", "lota", "loota", "bowl", "ಬೌಲ್", "battalu", "ಬಟ್ಟಲು"], "piece"],
  [["dozen", "dajan", "darjan", "dazan", "ಡಜನ್", "ಡಜನು"], "dozen"],
  // counted by box, coil, bag, bunch or pipe length (hardware, vegetables): counts like "packet".
  // ("ಕಟ್ಟು" = a bunch: "ಒಂದು ಕಟ್ಟು ಕೊತ್ತಂಬರಿ"; before a give word it is "wrap it" = parcel, see parser)
  [["box", "boxes", "ಬಾಕ್ಸ್", "ಬಾಕ್ಸು", "baksu", "dabba", "dabbi", "ಡಬ್ಬ", "ಡಬ್ಬಿ", "ಡಬ್ಬಾ", "coil", "coils", "ಕಾಯಿಲ್", "ಕಾಯಿಲು", "ಕಾಯ್ಲ್", "bundle", "ಬಂಡಲ್",
    "bag", "bags", "ಬ್ಯಾಗ್", "ಬ್ಯಾಗು", "cheela", "ಚೀಲ", "moote", "ಮೂಟೆ", "bunch", "ಕಟ್ಟು", "kattu", "kante", "ಕಂತೆ", "ಗೊಂಚಲು",
    "length", "lengths", "lenth", "ಲೆಂತ್", "ಲೆಂಥ್", "ಲೆಂಗ್ತ್", "ಲೆಂತು"], "packet"],
  // sizes: "ಅರ್ಧ ಇಂಚು / ಇಂಚಿನ ಪೈಪ್", "6 mm ಗಿಟ್ಟಿ", "ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್", "9 ವ್ಯಾಟ್ ಬಲ್ಬ್", "16 ಆಂಪಿಯರ್ ಸ್ವಿಚ್"
  [["inch", "inches", "ಇಂಚು", "ಇಂಚ್", "ಇಂಚಿನ", "ಇಂಚಿ", "inchu", "inchina", "ಇಂಚ"], "inch"],
  [["mm", "millimetre", "millimeter", "ಎಂಎಂ", "ಎಮ್ಎಮ್", "ಎಂ ಎಂ", "emem", "ಮಿಲಿಮೀಟರ್", "ಎಂಎಂನ"], "mm"],
  [["watt", "watts", "w", "ವ್ಯಾಟ್", "ವ್ಯಾಟ್ಸ್", "ವಾಟ್ಸ್", "vyat"], "w"],
  [["amp", "amps", "ampere", "amperes", "ಆಂಪ್", "ಆಂಪಿಯರ್", "ಆಂಪಿಯರ್ಸ್", "ಆಂಪ್ಸ್", "ಆಂಪಿಯರು"], "amp"],
  // lengths: "ಹತ್ತು ಮೀಟರ್ ವೈರ್", "ಇಪ್ಪತ್ತು ಅಡಿ ಹಗ್ಗ"
  [["metre", "meter", "metres", "meters", "ಮೀಟರ್", "ಮೀಟರು", "ಮೀಟರ್ಸ್", "ಮೀಟರಿನ", "ಮೀಟ್ರು", "mitar", "meetar"], "m"],
  [["feet", "foot", "ft", "ಫೀಟ್", "ಫೀಟು", "ಫುಟ್", "ಅಡಿ", "adi"], "ft"],
  [["rs", "rupees", "rupee", "rupayi", "rupai", "rupaayi", "rupaay", "rupaye", "rupaya", "rupyaan", "rupayige", "rupayidu",
    "ರೂಪಾಯಿ", "ರುಪಾಯಿ", "ರೂಪಾಯ್", "ರೂಪಾಯಿಗೆ", "ರೂಪಾಯಿದು", "ರೂ"], "rs"],
] as [string[], UnitWord][]) {
  for (const w of words) UNIT_WORDS.set(key(w), u);
}

/**
 * Hotel portions: "ಹಾಫ್ ಮೀಲ್ಸ್" / "ಅರ್ಧ ಪ್ಲೇಟ್ ಬಿರಿಯಾನಿ" (half) and "ಫುಲ್ ಮೀಲ್ಸ್" (full).
 * "half" words are fractions (½) for anything sold by weight; for a dish with half and
 * full plates they pick the plate (parser.buildItem).
 */
const FULL = new Set(["full", "fullu", "ಫುಲ್", "ಫುಲ್ಲು", "ಫುಲ್ಲ್", "ಪುಲ್", "ಫುಲ್ಲ"].map(key));
export function isFullWord(word: string): boolean {
  return FULL.has(word);
}
/** a word that is "half" (ardha, half, ಹಾಫ್, aadha) */
export function isHalfWord(word: string): boolean {
  return FRACTIONS.get(word) === 0.5;
}

export function unitOf(word: string): UnitWord | undefined {
  return UNIT_WORDS.get(word);
}

const KINDS = new Map<string, CountKind>();
for (const [words, kind] of [
  [["plate", "plates", "plet", "pleat", "ಪ್ಲೇಟ್", "ಪ್ಲೇಟು", "ಪ್ಲೇಟ", "ಪ್ಲೆಟ್", "cup", "cups", "kap", "ಕಪ್", "ಕಪ್ಪು", "glass", "glasses", "glaas",
    "ಗ್ಲಾಸ್", "ಗ್ಲಾಸು", "ಲೋಟ", "lota", "loota", "bowl", "ಬೌಲ್", "battalu", "ಬಟ್ಟಲು"], "plate"],
  [["piece", "pieces", "pcs", "pc", "pis", "pees", "peesu", "ಪೀಸ್"], "piece"],
  [["dozen", "dajan", "darjan", "dazan", "ಡಜನ್", "ಡಜನು"], "dozen"],
  [["sachet", "sachets", "ಸ್ಯಾಶೆ", "ಸ್ಯಾಷೆ", "ಸ್ಯಾಚೆ", "ಸ್ಯಾಚೆಟ್", "ಸ್ಯಾಶೆಟ್"], "sachet"],
  [["box", "boxes", "ಬಾಕ್ಸ್", "ಬಾಕ್ಸು", "baksu", "dabba", "dabbi", "ಡಬ್ಬ", "ಡಬ್ಬಿ", "ಡಬ್ಬಾ"], "box"],
  [["coil", "coils", "ಕಾಯಿಲ್", "ಕಾಯಿಲು", "ಕಾಯ್ಲ್", "bundle", "ಬಂಡಲ್"], "coil"],
  [["bag", "bags", "ಬ್ಯಾಗ್", "ಬ್ಯಾಗು", "cheela", "ಚೀಲ", "moote", "ಮೂಟೆ"], "bag"],
  [["bunch", "ಕಟ್ಟು", "kattu", "kante", "ಕಂತೆ", "ಗೊಂಚಲು"], "bunch"],
  [["length", "lengths", "lenth", "ಲೆಂತ್", "ಲೆಂಥ್", "ಲೆಂಗ್ತ್", "ಲೆಂತು"], "length"],
] as [string[], CountKind][]) {
  for (const w of words) KINDS.set(key(w), kind);
}
/** The counter a count word names (plate, piece, box, coil, bag, bunch, dozen, length); packet otherwise. */
export function countKind(word: string): CountKind | undefined {
  const u = UNIT_WORDS.get(word);
  if (u !== "packet" && u !== "piece" && u !== "dozen") return undefined;
  return KINDS.get(word) ?? (u === "piece" ? "piece" : u === "dozen" ? "dozen" : "packet");
}
/** "sq mm" / "square mm" (wire thickness): the word before "mm" */
const SQUARE = new Set(["sq", "sqr", "square", "ಸ್ಕ್ವೇರ್", "ಸ್ಕ್ವಯರ್"].map(key));
export function isSquareWord(word: string): boolean {
  return SQUARE.has(word);
}

export function isNumberWord(word: string): boolean {
  return /^\d+(\.\d+)?$/.test(word) || NUMBER_WORDS.has(word) || FRACTIONS.has(word) || SAVA.has(word) || PAUNE.has(word);
}

/**
 * Read a number starting at words[i]. Handles digits, Kannada number words,
 * "nooru aravattu" (160), "ondu vare" (1½), "ardha" (½), "kaalu" (¼).
 */
export function readNumber(words: string[], i: number): { value: number; len: number } | null {
  const w = words[i];
  if (w === undefined) return null;
  // "sava kilo" = 1¼, "sava do kilo" = 2¼; "paune kilo" = ¾, "paune do" = 1¾
  if (SAVA.has(w) || PAUNE.has(w)) {
    const next = readNumber(words, i + 1);
    const delta = SAVA.has(w) ? 0.25 : -0.25;
    if (next && next.value >= 1) return { value: next.value + delta, len: next.len + 1 };
    return { value: 1 + delta, len: 1 };
  }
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
  // "ಒಂದು ಅರ್ಧ kg" is "a half kilo": "ondu" is the article here, not 1 (1½ is "ಒಂದೂವರೆ")
  if (len === 1 && value === 1 && FRACTIONS.get(words[i + 1] ?? "") === 0.5) return { value: 0.5, len: 2 };
  // "ondu kaalu" → 1¼, "eradu mukkaalu" → 2¾
  if (words[i + len] && (FRACTIONS.get(words[i + len]) ?? 1) < 1 && Number.isInteger(value) && value < 100) {
    value += FRACTIONS.get(words[i + len])!;
    len++;
  }
  // "1 1/2" (written "1 0.5" after clean): 1½ — a whole number then a written fraction
  if (len === 1 && Number.isInteger(value) && /^0\.\d+$/.test(words[i + 1] ?? "")) {
    value += parseFloat(words[i + 1]);
    len++;
  }
  // "ondu vare" → 1.5
  if (words[i + len] && VARE.has(words[i + len])) {
    value += 0.5;
    len++;
  }
  return { value, len };
}
