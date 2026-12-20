// Generates labelled shop sentences for training the bill-understanding model.
//
//   npx tsx ml/generate.ts [count]      → ml/data/train.jsonl, valid.jsonl, parity.json
//
// Every sentence is built from labelled pieces (item, amount, correction, remove
// word, filler, talk), then turned into the app's own sound-key words, so the
// labels line up with exactly what the model sees on the phone. It covers the
// four regions' words (numbers, clipped forms, Hindi/Marathi/Telugu numbers,
// fractions, regional item names), any word order (also mixed in one sentence),
// corrections ("eradu kg beda, mooru kg maadi"), removals and shop talk; and for
// hotels: dish orders ("ಎರಡು ಮಸಾಲೆ ದೋಸೆ ಒಂದು ಕಾಫಿ", "ಮೂರು ಪ್ಲೇಟ್ ಇಡ್ಲಿ", "ಹಾಫ್ ಮೀಲ್ಸ್"),
// parcel ("… ಪಾರ್ಸೆಲ್", "ಇಲ್ಲೇ ತಿಂತಾರೆ"), "more / less" changes ("ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು
// ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ") and the casual way people talk at the counter ("ಕೊಡಪ್ಪ", "ಹಾಕ್ಬಿಡು").
import { mkdirSync, writeFileSync } from "node:fs";
import { MASTER_CATALOG } from "../src/data/masterCatalog";
import { VEG_HOTEL_PACK } from "../src/data/packs/vegHotel";
import { isFullWord, isHalfWord, isNumberWord, unitOf } from "../src/lib/numbers";
import { LESS, MORE } from "../src/lib/parser";
import { STARTER_CATALOG } from "../src/lib/catalog";
import { charIds, hashToken, MAX_TOKENS, tokenize, type Tag } from "../src/ml/features";

// ── random (seeded, so the data set is reproducible) ──
let seed = Number(process.env.SEED ?? 20261216);
function rnd() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
const chance = (p: number) => rnd() < p;
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

// ── vocabulary ──
type Kind = "loose-kg" | "loose-l" | "packed";
interface ItemGroup { forms: string[]; kind: Kind }

const tooLong = (s: string) => tokenize(s).length === 0 || tokenize(s).length > 5;
const groups: ItemGroup[] = [];
for (const p of STARTER_CATALOG) {
  const forms = [...new Set([p.kn, ...p.aliases, p.name])].filter((f) => f && !tooLong(f));
  groups.push({ forms, kind: p.type === "packed" ? "packed" : p.unit === "litre" ? "loose-l" : "loose-kg" });
}
for (const c of MASTER_CATALOG) {
  const forms = [...new Set([c.kn, c.knLatin, c.en, c.hi, ...c.aliases])].filter((f) => f && !tooLong(f) && !/\d/.test(f));
  if (forms.length) groups.push({ forms, kind: c.type === "packed" ? "packed" : c.unit === "litre" ? "loose-l" : "loose-kg" });
}
// Regional names found by the research (Uttara/Kalyana/Coastal/Old Mysore Karnataka)
for (const [forms, kind] of [
  [["sakkri", "ಸಕ್ಕರಿ", "ಸಕ್ರೆ", "sakre", "cheeni", "ಚೀನಿ"], "loose-kg"],
  [["ullaagaddi", "ಉಳ್ಳಾಗಡ್ಡಿ", "ulli", "pyaaz", "kanda"], "loose-kg"],
  [["ballolli", "ಬಳ್ಳೊಳ್ಳಿ", "lahsun"], "loose-kg"],
  [["putaani", "ಪುಟಾಣಿ", "hurigadale"], "loose-kg"],
  [["togri byaali", "ತೊಗರಿ ಬ್ಯಾಳಿ", "arhar dal"], "loose-kg"],
  [["jola", "ಜೋಳ", "jowar"], "loose-kg"],
  [["shenga", "ಶೇಂಗಾ", "moongphali"], "loose-kg"],
  [["kucchalakki", "ಕುಚ್ಚಲಕ್ಕಿ", "kuslakki"], "loose-kg"],
  [["punarpuli", "ಪುನರ್ಪುಳಿ", "murugalu"], "loose-kg"],
  [["enni", "ಎಣ್ಣಿ", "tel", "shenga enni"], "loose-l"],
  [["chawal", "ಚಾವಲ್"], "loose-kg"],
  [["batate", "ಬಟಾಟೆ", "aloo"], "loose-kg"],
  [["tengina kaayi", "ತೆಂಗಿನಕಾಯಿ", "kaayi"], "packed"],
  [["doodh", "ದೂಧ್", "haal", "ಹಾಲ್"], "packed"],
  [["anda", "ಅಂಡಾ"], "packed"],
] as [string[], Kind][]) groups.push({ forms, kind });

// Hotel dishes (veg hotel pack): counted in plates / cups / glasses / pieces; some sold
// as half and full plates. Names with an amount, "more" or parcel word inside ("full
// meals", "extra sambar", "plate idli", "by two coffee") are left out of TRAINING so
// those words always mean the same thing to the model (the app still matches them).
interface Dish { forms: string[]; unit: "plate" | "cup" | "glass" | "piece"; hf: boolean }
const plainName = (f: string) => !tokenize(f).some((w) => isNumberWord(w) || unitOf(w) || isFullWord(w) || isHalfWord(w) || MORE.has(w) || LESS.has(w) || /^pars|^parc/.test(w));
const dishes: Dish[] = VEG_HOTEL_PACK.map((d) => ({
  forms: [...new Set([d.kn, d.knLatin, d.en, d.hi, ...d.aliases])].filter((f) => f && !tooLong(f) && !/\d/.test(f) && plainName(f)),
  unit: d.countUnit ?? "plate",
  hf: Boolean(d.sizes?.includes("half")),
})).filter((d) => d.forms.length > 0);
/** grocery items mostly, hotel dishes sometimes (for removes, corrections and talk) */
const anyForms = () => (chance(0.3) ? pick(dishes).forms : pick(groups).forms);

// numbers as people say them: Kannada (script, Latin, clipped), Hindi, Telugu, digits
const NUM: Record<number, string[]> = {
  1: ["ondu", "ond", "ಒಂದು", "ಒಂದ್", "1", "ek", "one", "wondu", "okati"],
  2: ["eradu", "erd", "yerd", "yeradu", "ಎರಡು", "ಎರಡ್", "2", "do", "two", "rendu"],
  3: ["mooru", "mur", "moor", "ಮೂರು", "ಮೂರ್", "3", "teen"],
  4: ["naalku", "nalk", "ನಾಲ್ಕು", "ನಾಲ್ಕ್", "4", "char", "chaar"],
  5: ["aidu", "aid", "ಐದು", "ಐದ್", "5", "paanch"],
  6: ["aaru", "aar", "ಆರು", "6"],
  7: ["elu", "ಏಳು", "7", "saat"],
  8: ["entu", "ent", "ಎಂಟು", "8", "aath"],
  10: ["hattu", "hatt", "ಹತ್ತು", "ಹತ್ತ್", "10", "das"],
  12: ["hanneradu", "ಹನ್ನೆರಡು", "12", "barah"],
  15: ["hadinaidu", "ಹದಿನೈದು", "15", "pandrah"],
  20: ["ippattu", "ippatt", "ಇಪ್ಪತ್ತು", "20", "bees"],
  25: ["ippattaidu", "ಇಪ್ಪತ್ತೈದು", "25"],
  30: ["moovattu", "ಮೂವತ್ತು", "30", "tees"],
  40: ["nalavattu", "ನಲವತ್ತು", "40"],
  50: ["aivattu", "aivatt", "ಐವತ್ತು", "50", "pachaas"],
  100: ["nooru", "ನೂರು", "100", "sau", "ondu nooru"],
  150: ["nooraivattu", "nooru aivattu", "ನೂರೈವತ್ತು", "150"],
  200: ["innooru", "ಇನ್ನೂರು", "200", "eradu nooru"],
  250: ["innooraivattu", "ಇನ್ನೂರೈವತ್ತು", "250"],
  500: ["ainooru", "ainoor", "aidu nooru", "ಐನೂರು", "ಐನೂರ್", "500"],
};
const num = (n: number) => pick(NUM[n]);
const KG = ["kg", "kg", "kilo", "ಕೆಜಿ", "ಕೇಜಿ", "keji", "ಕಿಲೋ", "kgs"];
const GRAM = ["gram", "ಗ್ರಾಂ", "g", "grams", "graam", "ಗ್ರಾಮ್"];
const LITRE = ["litre", "ಲೀಟರ್", "liter", "ltr", "l"];
const ML = ["ml", "ಎಂಎಲ್"];
const PACKET = ["packet", "ಪ್ಯಾಕೆಟ್", "pottana", "ಪೊಟ್ಟಣ", "pack", "cover", "ಬಾಟಲ್", "bottle"];
const RUPEE = ["rupayi", "ರೂಪಾಯಿ", "rs", "rupaye", "ರೂಪಾಯಿದು"];
const FRACTION_PHRASES = [
  "ardha", "ಅರ್ಧ", "arda", "aadha", "ಆಧಾ", "kaalu", "kaal", "ಕಾಲ್", "ಕಾಲು", "paav", "pav", "ಪಾವ್",
  "mukkaalu", "mukkaal", "ಮುಕ್ಕಾಲ್", "paune", "ondoovare", "ಒಂದೂವರೆ", "ondu vare", "ond vare", "dedh", "ಡೇಢ್",
  "eraduvare", "ಎರಡೂವರೆ", "dhai", "sava", "sava do", "paune do", "1/2", "3/4",
  // "ಒಂದು ಅರ್ಧ kg" = a half kilo ("ondu" as "a")
  "ondu ardha", "ಒಂದು ಅರ್ಧ", "ond ardha", "ಒಂದ್ ಅರ್ಧ", "ek aadha", "one half",
];

function looseAmount(unit: "kg" | "l"): string {
  const u = () => (unit === "kg" ? pick(KG) : pick(LITRE));
  const r = rnd();
  if (r < 0.32) return `${num(pick([1, 1, 2, 2, 3, 5, 10]))} ${u()}`;
  if (r < 0.62) return `${pick(FRACTION_PHRASES)} ${u()}`;
  if (r < 0.77) return `${num(pick([100, 200, 250, 500]))} ${unit === "kg" ? pick(GRAM) : pick(ML)}`;
  if (r < 0.9) {
    const n = pick([10, 20, 30, 50, 100]);
    return chance(0.3) ? `₹${n}` : `${num(n)} ${pick(RUPEE)}`;
  }
  if (r < 0.95) return u(); // "kg sakkare" = 1 kg
  return num(pick([1, 2, 3, 5]));
}

function packedAmount(): string {
  const r = rnd();
  if (r < 0.4) return num(pick([1, 1, 2, 2, 3, 4, 5]));
  if (r < 0.6) return `${num(pick([1, 2, 3]))} ${pick(PACKET)}`;
  if (r < 0.75) return `${num(pick([100, 200, 250, 500]))} ${chance(0.5) ? pick(GRAM) : pick(ML)}`;
  if (r < 0.83) return `${num(pick([1, 2]))} ${pick([...KG, ...LITRE])}`;
  if (r < 0.9) return `${num(pick([2, 3]))} ${num(pick([200, 500]))} ${pick(ML)}`;
  if (r < 0.95) return `${num(1)} ${pick(["dozen", "ಡಜನ್", "dajan"])}`;
  return `${num(pick([10, 20, 50]))} ${pick(RUPEE)}`;
}

const amountFor = (g: ItemGroup) => (g.kind === "packed" ? packedAmount() : looseAmount(g.kind === "loose-l" ? "l" : "kg"));

const PLATE = ["plate", "ಪ್ಲೇಟ್", "ಪ್ಲೇಟು", "plates"];
const CUP = ["cup", "ಕಪ್", "cups"];
const GLASS = ["glass", "ಗ್ಲಾಸ್", "ಗ್ಲಾಸು", "ಲೋಟ"];
const HALF = ["half", "ಹಾಫ್", "ಅರ್ಧ", "ardha", "haaf", "aadha"];
const FULL = ["full", "ಫುಲ್", "ಫುಲ್ಲು", "fullu"];
/** "ಎರಡು", "ಮೂರು ಪ್ಲೇಟ್", "ಒಂದು ಕಪ್", "ಹಾಫ್", "ಎರಡು ಫುಲ್", "ಅರ್ಧ ಪ್ಲೇಟ್" */
function dishAmount(d: Dish): string {
  const n = () => num(pick([1, 1, 1, 2, 2, 2, 3, 3, 4, 5, 6]));
  const unitWord = d.unit === "cup" ? pick(CUP) : d.unit === "glass" ? pick(GLASS) : pick(PLATE);
  const r = rnd();
  if (d.hf && r < 0.4) {
    const q = rnd();
    if (q < 0.35) return pick(HALF);
    if (q < 0.55) return pick(FULL);
    if (q < 0.75) return `${n()} ${pick([...HALF.slice(0, 2), ...FULL.slice(0, 2)])}`;
    if (q < 0.9) return `${pick(["ardha", "ಅರ್ಧ", "half", "ಹಾಫ್"])} ${pick(PLATE)}`;
    return `${n()} ${pick(PLATE)} ${pick([...HALF.slice(0, 2), ...FULL.slice(0, 2)])}`;
  }
  if (r < 0.65) return n();
  if (r < 0.9) return `${n()} ${unitWord}`;
  return unitWord; // "ಪ್ಲೇಟ್ ಇಡ್ಲಿ" = one plate
}

const FILLER = ["anna", "ಅಣ್ಣ", "sir", "ಸರ್", "amma", "ಅಮ್ಮ", "swalpa", "ಸ್ವಲ್ಪ", "please", "guru", "bhai", "nange", "ನಂಗೆ", "nanna", "ನನ್ನ"];
const GIVE = [
  "kodi", "ಕೊಡಿ", "kodri", "ಕೊಡ್ರಿ", "kodu", "ಕೊಡು", "haaki", "ಹಾಕಿ", "haakri", "beku", "ಬೇಕು", "kodla", "dena", "dedo", "kodappa",
  // casual, as people talk to a helper at the counter
  "ಕೊಡಪ್ಪ", "ಕೊಡಮ್ಮ", "ಕೊಡೋ", "kodo", "ಹಾಕ್ಬಿಡು", "haakbidu", "ಕೊಡ್ಬಿಡು", "ಹಾಕಪ್ಪ", "ಹಾಕು", "ಹಾಕೋ", "ತಗೊಂಡು ಬಾ", "tagondu baa",
  "ಆಯ್ತಾ", "aaytaa", "ಹಿಂಗೆ ಮಾಡಿ", "ಕೊಡ್ತೀರಾ", "kodtira", "ಕೊಡಿ ಆಯ್ತಾ", "ಕೊಡಪ್ಪ ಬೇಗ", "ಬೇಗ ಕೊಡಿ",
];
const JOIN = ["mattu", "ಮತ್ತು", "matte", "ಮತ್ತೆ", "and", "aur", ",", "inn", "kooda", "ಕೂಡ"];
const REMOVE = [
  "beda", "ಬೇಡ", "tegi", "ತೆಗಿ", "tegiri", "byaada", "ಬ್ಯಾಡ", "olle", "nako", "hatao", "bekagilla", "ಬೇಕಾಗಿಲ್ಲ", "tegedu haaki", "cancel",
  "ತೆಗೆದುಬಿಡು", "tegedubidu", "ಬೇಡ ಅಂತೆ ತೆಗೆದುಬಿಡು", "beda ante tegedubidu", "ತೆಗಿಬಿಡು", "ತೆಗೆದುಹಾಕಿ", "ಬೇಡ ಅಂತೆ", "beda ante",
];
const NOT = ["beda", "ಬೇಡ", "alla", "ಅಲ್ಲ", "illa", "ಇಲ್ಲ", "byaada", "ಬ್ಯಾಡ", "nahi", "beda beda"];
const CHANGE_END = [
  "maadi", "ಮಾಡಿ", "kodi", "ಕೊಡಿ", "saaku", "ಸಾಕು", "haaki", "ಹಾಕಿ", "", "", "maadri", "karo",
  "ಮಾಡೋ", "maado", "ಮಾಡೋ ಹಿಂಗೆ ಮಾಡಿ", "ಹಿಂಗೆ ಮಾಡಿ", "hinge maadi", "ಮಾಡ್ಬಿಡು", "ಮಾಡಿ ಆಯ್ತಾ",
];
// "more / less" words and "the same" ("ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ"): never an item, never an amount
const SAME = ["ಅದೇ", "ade", "adhe", "ಅದು", "same", "ಅದನ್ನೇ", ""];
const MORE_W = ["ಇನ್ನೊಂದು", "innondu", "ಇನ್ನು", "ಇನ್ನೂ", "innu", "ಮತ್ತೊಂದು", "more", "extra", "ಎಕ್ಸ್ಟ್ರಾ"];
const MORE_END = ["ಜಾಸ್ತಿ", "jaasti", "ಜಾಸ್ತಿ ಮಾಡಿ", "jaasti maadi", "ಹೆಚ್ಚು ಮಾಡಿ", "ಜಾಸ್ತಿ ಹಾಕಿ", "add maadi", "ಸೇರಿಸಿ", "zyada karo"];
const LESS_END = ["ಕಮ್ಮಿ", "kammi", "ಕಮ್ಮಿ ಮಾಡಿ", "kammi maadi", "ಕಡಿಮೆ ಮಾಡಿ", "kadime maadi", "less", "kam karo"];
// parcel (hotels): a command, never an item or amount
const PARCEL_ON = ["parcel", "ಪಾರ್ಸೆಲ್", "ಪಾರ್ಸಲ್", "parcel maadi", "ಪಾರ್ಸೆಲ್ ಮಾಡಿ", "ಕಟ್ಟಿ ಕೊಡಿ", "katti kodi", "take away", "packing", "ಪಾರ್ಸೆಲ್ ಕೊಡಿ", "parcel kodi"];
const PARCEL_OFF = ["ಇಲ್ಲೇ ತಿಂತಾರೆ", "ille tintare", "eat here", "dine in", "parcel beda", "ಪಾರ್ಸೆಲ್ ಬೇಡ", "ಇಲ್ಲೇ ತಿಂತೀವಿ", "parcel alla"];
const TALK = [
  "ninna maga elli", "ನಿನ್ನ ಮಗ ಎಲ್ಲಿ", "hegiddira", "ಹೇಗಿದ್ದೀರಾ", "naale banni", "ನಾಳೆ ಬನ್ನಿ", "bus stop hatra ide",
  "ಬಸ್ ಸ್ಟಾಪ್ ಹತ್ರ ಇದೆ", "ondu nimisha", "ಒಂದು ನಿಮಿಷ", "yaav company", "ಯಾವ ಕಂಪನಿ", "oota aaytha", "ಊಟ ಆಯ್ತಾ",
  "kya haal hai bhai", "parvagilla anna", "ಪರವಾಗಿಲ್ಲ ಅಣ್ಣ", "kshamisi sir", "ಕ್ಷಮಿಸಿ ಸರ್", "dhanyavaada", "ಧನ್ಯವಾದ",
  "sariyaagi pack maadi", "ಸರಿಯಾಗಿ ಪ್ಯಾಕ್ ಮಾಡಿ", "ille nodi", "ಇಲ್ಲಿದೆ ನೋಡಿ", "ayyo hogaaytu", "ಅಯ್ಯೋ ಹೋಗಾಯ್ತು",
  "ಮಳೆ ಬರ್ತಿದೆ", "male bartide", "ಅಂಗಡಿ ಎಷ್ಟೊತ್ತಿಗೆ ಮುಚ್ತೀರಾ", "angadi yeshtottige muchtira", "ಚಿಲ್ಲರೆ ಇಲ್ಲ", "chillare illa",
  "ಫೋನ್ ಪೇ ಆಗ್ತಿಲ್ಲ", "network illa", "ನಮಸ್ಕಾರ", "namaskara", "ಬನ್ನಿ ಕೂತ್ಕೊಳ್ಳಿ", "banni kootkolli", "ಯಾರು ಬಂದಿದ್ರು",
  "ಮನೆಗೆ ಹೋಗ್ಬೇಕು", "mane ge hogbeku", "ಗಾಡಿ ಎಲ್ಲಿ ನಿಲ್ಲಿಸಿದ್ರಿ", "ಏನ್ ಸಮಾಚಾರ", "en samachara", "ಹುಷಾರಾಗಿ ಹೋಗಿ",
];
// numbers in chat, not amounts: "ಅಣ್ಣ 150", "ಐದು ನಿಮಿಷ", "ಎರಡು ದಿನ ಆಯ್ತು", "10 ಗಂಟೆಗೆ ಬನ್ನಿ"
const NUMBER_TALK: [string, string][] = [
  ["", "nimisha"], ["", "ನಿಮಿಷ"], ["", "nimisha kaayiri"], ["", "ನಿಮಿಷ ಕಾಯಿರಿ"], ["", "dina aaytu"], ["", "ದಿನ ಆಯ್ತು"],
  ["", "gantege banni"], ["", "ಗಂಟೆಗೆ ಬನ್ನಿ"], ["", "tingalu aaytu"], ["", "ತಿಂಗಳು ಆಯ್ತು"], ["", "varsha"], ["", "ವರ್ಷ"],
  ["", "jana bandidru"], ["", "ಜನ ಬಂದಿದ್ರು"], ["bus number", ""], ["ಬಸ್ ನಂಬರ್", ""], ["", "saari helde"], ["", "ಸಾರಿ ಹೇಳಿದೆ"],
  ["ಅಣ್ಣ", ""], ["anna", ""], ["sir", ""], ["ಸರ್", ""], ["amma", ""], ["ಅಮ್ಮ", ""], ["guru", ""], ["boss", ""],
  ["", "note ide"], ["", "ನೋಟು ಇದೆ"], ["ninne", "kotte"], ["ನಿನ್ನೆ", "ಕೊಟ್ಟೆ"], ["room number", ""], ["", "ಮಕ್ಕಳು"],
];
// talk that names an item ("ಈರುಳ್ಳಿ ಇದೆಯಾ?") — the model must learn the item is not being billed
const ITEM_TALK: [string, string][] = [
  ["", "ideya"], ["", "ಇದೆಯಾ"], ["", "beka sir"], ["", "ಬೇಕಾ ಸರ್"], ["", "innu bandilla"], ["", "ಇನ್ನೂ ಬಂದಿಲ್ಲ"],
  ["", "bele jaasti aagide"], ["", "ಬೆಲೆ ಜಾಸ್ತಿ ಆಗಿದೆ"], ["", "khaali aagide"], ["", "ಖಾಲಿ ಆಗಿದೆ"], ["ninne", "tandidde"],
  ["ನಿನ್ನೆ", "ತಂದಿದ್ದೆ"], ["", "chennagide"], ["", "ಚೆನ್ನಾಗಿದೆ"], ["", "yelli ide"], ["", "ಎಲ್ಲಿದೆ"], ["", "torisi"], ["", "ತೋರಿಸಿ"],
  // asking to see or asking the price, also with a pack word ("ಹಾಲಿನ ಪುಡಿ ಪ್ಯಾಕೆಟ್ ಕೂಡ ತೋರಿಸಿ")
  ["", "packet torisi"], ["", "ಪ್ಯಾಕೆಟ್ ತೋರಿಸಿ"], ["", "ಪ್ಯಾಕೆಟ್ ಕೂಡ ತೋರಿಸಿ"], ["", "packet kooda torisi"], ["", "kooda torisi"],
  ["", "ಕೂಡ ತೋರಿಸಿ"], ["", "pudi ideya"], ["", "ಪುಡಿ ಇದೆಯಾ"], ["", "ಪುಡಿ ತೋರಿಸಿ"], ["", "bele eshtu"], ["", "ಬೆಲೆ ಎಷ್ಟು"],
  ["eega nimma", "bele eshtu"], ["ಈಗ ನಿಮ್ಮ", "ಬೆಲೆ ಎಷ್ಟು"], ["", "kg eshtu"], ["", "ಕೆಜಿ ಎಷ್ಟು"], ["", "bottle ideya"], ["", "ಬಾಟಲ್ ಇದೆಯಾ"],
  ["", "dodda packet ideya"], ["", "ದೊಡ್ಡ ಪ್ಯಾಕೆಟ್ ಇದೆಯಾ"], ["", "yaav brand"], ["", "ಯಾವ ಬ್ರಾಂಡ್"],
  // hotels: "ದೋಸೆ ರೆಡಿನಾ?", "ಕಾಫಿ ಚೆನ್ನಾಗಿತ್ತು", "ಇಡ್ಲಿ ಖಾಲಿ ಆಯ್ತು", "ಬಿರಿಯಾನಿ ಖಾರ ಜಾಸ್ತಿ"
  ["", "redina"], ["", "ರೆಡಿನಾ"], ["", "ರೆಡಿ ಆಯ್ತಾ"], ["", "chennagittu"], ["", "ಚೆನ್ನಾಗಿತ್ತು"], ["", "khaali aaytu"], ["", "ಖಾಲಿ ಆಯ್ತು"],
  ["", "ಖಾರ ಜಾಸ್ತಿ"], ["", "khaara jaasti"], ["", "ಬಿಸಿ ಇದೆಯಾ"], ["", "tannagaagide"], ["", "ತಣ್ಣಗಾಗಿದೆ"], ["", "ಎಷ್ಟು ಹೊತ್ತು ಆಗುತ್ತೆ"],
  ["", "ಉಪ್ಪು ಕಮ್ಮಿ ಇದೆ"], ["", "ಬೆಲೆ ಜಾಸ್ತಿ ಆಯ್ತು"], ["", "ಸಕ್ಕರೆ ಕಮ್ಮಿ ಹಾಕಿ"], ["", "sakkare kammi haaki"], ["", "ಸ್ಟ್ರಾಂಗ್ ಆಗಿ ಮಾಡಿ"],
];
// hotel counter talk
const HOTEL_TALK = [
  "ಊಟ ಆಯ್ತಾ", "oota aaytaa", "ಟೇಬಲ್ ಕ್ಲೀನ್ ಮಾಡಿ", "table clean maadi", "ನೀರು ಕೊಡಿ", "neeru kodi", "ಕೈ ತೊಳೆಯೋದು ಎಲ್ಲಿ", "ಎಷ್ಟು ಹೊತ್ತು ಆಗುತ್ತೆ",
  "ಸ್ವಲ್ಪ ಖಾರ ಕಡಿಮೆ ಮಾಡಿ", "swalpa khaara kadime maadi", "ಬೇಗ ಬೇಗ", "ಕೂತ್ಕೊಳ್ಳಿ ಸರ್", "ಮೆನು ಕೊಡಿ", "menu kodi", "ಏನಿದೆ ಇವತ್ತು",
  "ಇನ್ನೂ ಬಂದಿಲ್ಲ", "ಐದು ನಿಮಿಷ ಆಗುತ್ತೆ", "ಇನ್ನೊಂದು ನಿಮಿಷ", "innondu nimisha", "ಇನ್ನೂ ಐದು ನಿಮಿಷ", "ಅಡುಗೆ ಚೆನ್ನಾಗಿತ್ತು", "ಬೆಲೆ ಜಾಸ್ತಿ ಆಯ್ತು",
  "ಎಸಿ ರೂಮ್ ಇದೆಯಾ", "ಫ್ಯಾಮಿಲಿ ರೂಮ್ ಎಲ್ಲಿ", "ವಾಶ್ ರೂಮ್ ಎಲ್ಲಿ", "ಟಿಪ್ಸ್ ಇಟ್ಕೊಳ್ಳಿ", "ಚಿಲ್ಲರೆ ಇದೆಯಾ", "ಬಿಸಿ ಬಿಸಿ ಕೊಡಿ",
];

// ── sentence building ──
type PTag = "O" | "I" | "QN" | "QP" | "ON" | "OP" | "RN" | "RP";
interface Piece { text: string; tag: PTag }
const P = (text: string, tag: PTag): Piece => ({ text, tag });
const maybe = (p: number, text: string): Piece[] => (text && chance(p) ? [P(text, "O")] : []);

function line(g: ItemGroup, itemFirst: boolean, withAmount = true): Piece[] {
  const item = P(pick(g.forms), "I");
  const out: Piece[] = [];
  if (!withAmount) out.push(item);
  else if (itemFirst) out.push(item, P(amountFor(g), "QP"));
  else out.push(P(amountFor(g), "QN"), item);
  out.push(...maybe(0.3, pick(GIVE)));
  return out;
}

function addSentence(): Piece[] {
  const n = pick([1, 1, 1, 2, 2, 3, 4]);
  const style = rnd(); // all quantity-first / all item-first / mixed
  const out: Piece[] = [...maybe(0.25, pick(FILLER))];
  for (let i = 0; i < n; i++) {
    if (i > 0) out.push(...maybe(0.5, pick(JOIN)));
    const itemFirst = style < 0.45 ? false : style < 0.8 ? true : chance(0.5);
    // a few lines with no amount ("akki kodi" = 1); never in mixed order (it would be ambiguous)
    const withAmount = style >= 0.8 || !chance(0.12);
    out.push(...line(pick(groups), itemFirst, withAmount));
  }
  out.push(...maybe(0.15, pick(FILLER)));
  return out;
}

function correctionSentence(): Piece[] {
  const g = pick(groups);
  const item = () => P(pick(g.forms), "I");
  const r = rnd();
  // "akki eradu kg beda, mooru kg maadi"
  if (r < 0.35) return [item(), P(amountFor(g), "OP"), P(pick(NOT), "O"), P(amountFor(g), "QP"), ...maybe(0.8, pick(CHANGE_END))];
  // "eradu kg alla mooru kg akki"
  if (r < 0.55) return [P(amountFor(g), "ON"), P(pick(NOT), "O"), P(amountFor(g), "QN"), item(), ...maybe(0.4, pick(GIVE))];
  // "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು" / "illa, 1 kg kodi" — corrects the last line (no item named)
  if (r < 0.65) return [...maybe(0.3, pick(FILLER)), P(pick(NOT), "O"), P(amountFor(g), "QP"), ...maybe(0.85, pick(CHANGE_END))];
  // "ಅರ್ಧ kg ಕೊಡಿ" (answering "how much?") — the amount for the item just talked about
  if (r < 0.72) return [...maybe(0.3, pick(FILLER)), P(amountFor(g), "QP"), P(pick([...CHANGE_END, ...GIVE].filter(Boolean)), "O")];
  // "2 kg ಬೇಡ, 3 kg ಮಾಡಿ" — old and new amount, no item named
  if (r < 0.8) return [P(amountFor(g), "OP"), P(pick(NOT), "O"), P(amountFor(g), "QP"), ...maybe(0.8, pick(CHANGE_END))];
  // "haalu mooru maadi"
  return [item(), P(amountFor(g), "QP"), P(pick(["maadi", "ಮಾಡಿ", "maadri", "karo"]), "O")];
}

function removeSentence(): Piece[] {
  const forms = anyForms();
  const r = rnd();
  if (r < 0.6) return [...maybe(0.2, pick(FILLER)), ...maybe(0.15, pick(SAME)), P(pick(forms), "I"), P(pick(REMOVE), "RP")];
  if (r < 0.75) return [P(pick(REMOVE), "RN"), P(pick(forms), "I")];
  // remove one, add another: "sakkare beda, eradu kg bella kodi"
  const g2 = pick(groups);
  return [P(pick(forms), "I"), P(pick(REMOVE), "RP"), ...maybe(0.5, pick(JOIN)), ...(chance(0.3) ? dishLine(pick(dishes), chance(0.3)) : line(g2, chance(0.5)))];
}

// ── hotels ──
function dishLine(d: Dish, itemFirst: boolean, withAmount = true): Piece[] {
  const item = P(pick(d.forms), "I");
  const out: Piece[] = [];
  if (!withAmount) out.push(item);
  else if (itemFirst) out.push(item, P(dishAmount(d), "QP"));
  else out.push(P(dishAmount(d), "QN"), item);
  out.push(...maybe(0.15, pick(GIVE)));
  return out;
}

/** "ಎರಡು ಮಸಾಲೆ ದೋಸೆ ಒಂದು ಕಾಫಿ", "two idli vada", "ಹಾಫ್ ಮೀಲ್ಸ್ ಪಾರ್ಸೆಲ್", "ಮೀಲ್ಸ್ ಎರಡು ಕೊಡಪ್ಪ" */
function hotelSentence(): Piece[] {
  const n = pick([1, 1, 2, 2, 2, 3, 3, 4]);
  const style = rnd();
  const out: Piece[] = [...maybe(0.15, pick(FILLER))];
  const parcelAt = rnd(); // before, after, or no parcel word
  if (parcelAt < 0.06) out.push(P(pick(PARCEL_ON), "O"));
  for (let i = 0; i < n; i++) {
    const itemFirst = style < 0.65 ? false : style < 0.9 ? true : chance(0.5);
    const withAmount = style >= 0.9 || !chance(0.1);
    // a dish with no amount right after another one needs a joining word: "ವಡೆ ಸಾಂಬಾರ್"
    // with nothing between is ONE dish (sambar vada), never two
    if (i > 0) out.push(...(withAmount && !itemFirst ? maybe(0.4, pick(JOIN)) : [P(pick(JOIN), "O")]));
    out.push(...dishLine(pick(dishes), itemFirst, withAmount));
  }
  if (parcelAt > 0.75) out.push(P(pick(parcelAt > 0.93 ? PARCEL_OFF : PARCEL_ON), "O"));
  out.push(...maybe(0.1, pick(GIVE)));
  return out;
}

/** "ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", "ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ", "ಇನ್ನೊಂದು ಕಾಫಿ", "ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ" */
function relativeSentence(): Piece[] {
  const hotel = chance(0.35);
  const d = pick(dishes);
  const g = pick(groups);
  const name = () => P(pick(hotel ? d.forms : g.forms), "I");
  const amount = () => (hotel ? dishAmount(d) : amountFor(g));
  const same = pick(SAME);
  const lead: Piece[] = same ? [P(same, "O")] : [];
  const r = rnd();
  const less = chance(0.3);
  const end = () => P(pick(less ? LESS_END : MORE_END), "O");
  if (r < 0.35) return [...lead, name(), ...maybe(less ? 0 : 0.7, pick(MORE_W)), P(amount(), "QP"), end()];
  if (r < 0.55) return [...lead, ...maybe(0.6, pick(MORE_W)), P(amount(), "QN"), name(), ...(chance(0.6) ? [end()] : maybe(0.5, pick(GIVE)))];
  // "ಇನ್ನೊಂದು ಕಾಫಿ", "ಹಾಲು ಇನ್ನೊಂದು ಹಾಕು"
  if (r < 0.75) return chance(0.5) ? [P(pick(MORE_W.slice(0, 6)), "O"), name(), ...maybe(0.5, pick(GIVE))] : [...lead, name(), P(pick(MORE_W.slice(0, 6)), "O"), ...maybe(0.7, pick(GIVE))];
  // no item: the last line — "ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", "ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ"
  return [...lead, ...maybe(less ? 0 : 0.6, pick(MORE_W)), P(amount(), "QP"), end()];
}

/** "ಪಾರ್ಸೆಲ್", "ಇಲ್ಲೇ ತಿಂತಾರೆ", "ಎಲ್ಲಾ ಪಾರ್ಸೆಲ್ ಮಾಡಿ" — a command, not an item and not talk */
function parcelSentence(): Piece[] {
  return [...maybe(0.3, pick(["ella", "ಎಲ್ಲಾ", "anna", "ಅಣ್ಣ", "sir", "ok", "ಸರಿ"])), P(pick([...PARCEL_ON, ...PARCEL_OFF]), "O"), ...maybe(0.2, pick(FILLER))];
}

function talkSentence(): Piece[] {
  const r = rnd();
  if (r < 0.28) return [P(pick(TALK), "O"), ...maybe(0.3, pick(FILLER))];
  if (r < 0.4) return [P(pick(HOTEL_TALK), "O"), ...maybe(0.3, pick(FILLER))];
  if (r < 0.75) {
    const [before, after] = pick(ITEM_TALK);
    const name = pick(anyForms()) + (chance(0.2) ? pick(["ina", "da", "nna", "ge"]) : "");
    return [...maybe(0.3, pick(FILLER)), ...(before ? [P(before, "O")] : []), P(name, "O"), P(after, "O")];
  }
  if (r < 0.9) {
    // a number in chat: "ಅಣ್ಣ 150", "ಐದು ನಿಮಿಷ ಕಾಯಿರಿ", "ಎರಡು ದಿನ ಆಯ್ತು"
    const [before, after] = pick(NUMBER_TALK);
    const n = num(pick([1, 2, 3, 5, 10, 20, 50, 100, 150, 200, 500]));
    return [...(before ? [P(before, "O")] : []), P(n, "O"), ...(after ? [P(after, "O")] : [])];
  }
  // a question with an amount: "1 kg kodla?" (the shopkeeper asking, not billing)
  return [P(looseAmount("kg"), "O"), P(pick(["kodla", "ಕೊಡ್ಲಾ", "beka", "ಬೇಕಾ", "saaka", "ಸಾಕಾ"]), "O")];
}

/** One small mishearing of a sound-key word: a vowel swapped, lengthened, added or dropped. */
function nearMiss(w: string): string {
  const swaps: [RegExp, string][] = [[/e$/, "i"], [/i$/, "e"], [/o/, "u"], [/u/, "o"], [/a$/, "e"], [/e/, "a"], [/a(?=[^aeiou]*$)/, "o"]];
  const r = rnd();
  if (r < 0.6) {
    const [re, to] = pick(swaps);
    if (re.test(w)) return w.replace(re, to);
  }
  if (r < 0.75 && /[^aeiou]$/.test(w)) return w + pick(["a", "u", "i"]);
  if (r < 0.9 && w.length > 4 && /[aeiou]$/.test(w)) return w.slice(0, -1);
  const v = w.search(/[aeiou]/);
  return v >= 0 ? w.slice(0, v + 1) + "y" + w.slice(v + 1) : w;
}

// ── pieces → words and tags ──
interface Example { tokens: string[]; tags: Tag[]; talk: 0 | 1 }

function toExample(pieces: Piece[], talk: 0 | 1): Example | null {
  const tokens: string[] = [];
  const tags: Tag[] = [];
  for (const p of pieces) {
    const toks = tokenize(p.text);
    toks.forEach((t, i) => {
      tokens.push(t);
      tags.push(p.tag === "I" ? (i === 0 ? "IB" : "II") : (p.tag as Tag));
    });
  }
  if (!tokens.length || tokens.length > MAX_TOKENS) return null;
  // speech-recogniser noise: clipped final vowels, e/i swaps, stray words
  for (let i = 0; i < tokens.length; i++) {
    if (chance(0.03) && tokens[i].length > 4 && /[aeiou]$/.test(tokens[i])) tokens[i] = tokens[i].slice(0, -1);
    else if (chance(0.03) && /e$/.test(tokens[i])) tokens[i] = tokens[i].slice(0, -1) + "i";
    // item names heard a little wrong ("ಮೊಟ್ಟಿ" for ಮೊಟ್ಟೆ, "tomoto", "sakkri"): the model must still see an item
    else if ((tags[i] === "IB" || tags[i] === "II") && chance(0.1)) tokens[i] = nearMiss(tokens[i]);
  }
  if (chance(0.06) && tokens.length < MAX_TOKENS) {
    const at = int(0, tokens.length);
    tokens.splice(at, 0, tokenize(pick([...FILLER, "a", "aa", "hmm", "ok"]))[0] ?? "a");
    tags.splice(at, 0, "O");
  }
  return { tokens, tags, talk };
}

// small talk said just before billing: "1 ನಿಮಿಷ, 2 kg ಬೇಡ…", "ಸರಿ, ಅಕ್ಕಿ ಎರಡು kg"
const LEAD_IN = ["ondu nimisha", "ಒಂದು ನಿಮಿಷ", "1 ನಿಮಿಷ", "1 nimisha", "sari", "ಸರಿ", "aaytu", "ಆಯ್ತು", "nodi", "ನೋಡಿ", "houdu", "ಹೌದು", "ok", "hmm", "ಇಲ್ಲಿ ಕೇಳಿ"];
const withLeadIn = (pieces: Piece[]) => (chance(0.12) ? [P(pick(LEAD_IN), "O"), ...pieces] : pieces);

function makeOne(): Example | null {
  const r = rnd();
  if (r < 0.45) return toExample(withLeadIn(addSentence()), 0);
  if (r < 0.62) return toExample(withLeadIn(hotelSentence()), 0);
  if (r < 0.74) return toExample(withLeadIn(correctionSentence()), 0);
  if (r < 0.8) return toExample(withLeadIn(relativeSentence()), 0);
  if (r < 0.88) return toExample(removeSentence(), 0);
  if (r < 0.89) return toExample(parcelSentence(), 0);
  return toExample(talkSentence(), 1);
}

// ── write ──
const total = Number(process.argv[2] ?? 150000);
mkdirSync("ml/data", { recursive: true });
const seen = new Set<string>();
const examples: Example[] = [];
while (examples.length < total) {
  const ex = makeOne();
  if (!ex) continue;
  const k = ex.tokens.join(" ") + "|" + ex.tags.join(" ");
  if (seen.has(k) && chance(0.8)) continue; // keep the set varied
  seen.add(k);
  examples.push(ex);
}
const nValid = Math.round(total * 0.04);
const line2 = (e: Example) => JSON.stringify(e);
writeFileSync("ml/data/valid.jsonl", examples.slice(0, nValid).map(line2).join("\n") + "\n");
writeFileSync("ml/data/train.jsonl", examples.slice(nValid).map(line2).join("\n") + "\n");

// Held-out test set: sentences never seen in training (same generator, other random
// draws, anything also in train/valid removed). train_nlu.py keeps a new model only
// if it beats the current one here.
const inTraining = new Set(examples.map((e) => e.tokens.join(" ")));
const test: Example[] = [];
const nTest = Number(process.env.TEST_COUNT ?? 5000);
for (let tries = 0; test.length < nTest && tries < nTest * 20; tries++) {
  const ex = makeOne();
  if (!ex || inTraining.has(ex.tokens.join(" "))) continue;
  inTraining.add(ex.tokens.join(" "));
  test.push(ex);
}
writeFileSync("ml/data/test.jsonl", test.map(line2).join("\n") + "\n");

// The Python trainer recomputes word features; these make sure it does it exactly like the phone.
const parityWords = ["sakare", "aki", "eradu", "kg", "500", "ಸಕ್ಕರೆ", "0.75", "nooraivatu", "x"].flatMap(tokenize);
writeFileSync(
  "ml/data/parity.json",
  JSON.stringify(parityWords.map((w) => ({ word: w, hash: hashToken(w), chars: charIds(w) }))),
);

const tagCount: Record<string, number> = {};
for (const e of examples) for (const t of e.tags) tagCount[t] = (tagCount[t] ?? 0) + 1;
console.log(`wrote ${examples.length - nValid} train + ${nValid} valid + ${test.length} held-out test sentences from ${groups.length} items + ${dishes.length} dishes`);
console.log("tags:", JSON.stringify(tagCount));
console.log("examples:");
for (const e of examples.slice(nValid, nValid + 8)) console.log("  ", e.tokens.map((t, i) => `${t}/${e.tags[i]}`).join(" "), e.talk ? "[TALK]" : "");
