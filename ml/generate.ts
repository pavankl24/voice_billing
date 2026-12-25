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
import { VEGETABLES_PACK } from "../src/data/packs/vegetables";
import { NONVEG_HOTEL_PACK } from "../src/data/packs/nonvegHotel";
import { STREET_FOOD_PACK } from "../src/data/packs/streetFood";
import { BAKERY_PACK } from "../src/data/packs/bakery";
import { HARDWARE_PACK } from "../src/data/packs/hardware";
import type { PackItem } from "../src/data/packs";
import { labelMeasure } from "../src/lib/measures";
import { isFullWord, isHalfWord, isNumberWord, unitOf } from "../src/lib/numbers";
import { LESS, MORE } from "../src/lib/parser";
import { STARTER_CATALOG } from "../src/lib/catalog";
import { FRESH_CASES, TALK_CASES } from "../src/ml/evalTalkData";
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
interface Dish { forms: string[]; unit: "plate" | "cup" | "glass" | "piece"; hf: boolean; kg?: boolean; byPiece?: boolean }
const plainName = (f: string) => !tokenize(f).some((w) => isNumberWord(w) || unitOf(w) || isFullWord(w) || isHalfWord(w) || MORE.has(w) || LESS.has(w) || /^pars|^parc/.test(w));
const namesOf = (d: PackItem) => [...new Set([d.kn, d.knLatin, d.en, d.hi, ...d.aliases])].filter((f) => f && !tooLong(f) && !/\d/.test(f) && plainName(f));
const toDish = (d: PackItem): Dish => ({
  forms: namesOf(d),
  unit: d.countUnit ?? "plate",
  hf: Boolean(d.sizes?.includes("half")),
  kg: Boolean(d.sizes?.some((x) => /per kg/.test(x))),
  byPiece: Boolean(d.sizes?.some((x) => /1 piece/.test(x))),
});
const dishes: Dish[] = VEG_HOTEL_PACK.map(toDish).filter((d) => d.forms.length > 0);
/** non-veg hotel and street food dishes (biryani by the kg, kabab by plate or piece) */
const moreDishes: Dish[] = [...NONVEG_HOTEL_PACK, ...STREET_FOOD_PACK].map(toDish).filter((d) => d.forms.length > 0);
/** grocery items mostly, hotel dishes sometimes (for removes, corrections and talk) */
const anyForms = () => {
  const r = rnd();
  if (r < 0.22) return pick(dishes).forms;
  if (r < 0.32) return pick(moreDishes).forms;
  if (r < 0.42) return pick(tradeItems).forms;
  return pick(groups).forms;
};

/** every word of an item name: an invented word must not be one */
const KNOWN = new Set([...groups, ...dishes, ...moreDishes].flatMap((g) => g.forms.flatMap(tokenize)));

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
  if (d.kg && r < 0.5) return `${pick(["ardha", "ಅರ್ಧ", "ondu", "ಒಂದು", "1", "ಎರಡು", "eradu", "ಒಂದೂವರೆ"])} ${pick(KG)}`; // "ಅರ್ಧ ಕೆಜಿ ಬಿರಿಯಾನಿ"
  if (d.byPiece && r < 0.75) return `${n()} ${pick(["piece", "ಪೀಸ್", "pieces", "pcs", ...PLATE])}`; // "ಎರಡು ಪೀಸ್ ಕಬಾಬ್"
  if (r < 0.65) return n();
  if (r < 0.9) return `${n()} ${unitWord}`;
  return unitWord; // "ಪ್ಲೇಟ್ ಇಡ್ಲಿ" = one plate
}

// ── the other trades: vegetables, bakery, hardware (sizes) ──
// Each item gets amounts the way that trade says them. Hardware sizes ("ಅರ್ಧ ಇಂಚು", "two inch",
// "ಒಂದೂವರೆ ಎಂಎಂ", "9 ವ್ಯಾಟ್") are amounts of the item (QN/QP) like a count, never part of its name.
const INCH = ["inch", "ಇಂಚು", "ಇಂಚ್", "ಇಂಚಿನ", "inches", "inchu"];
const MMW = ["mm", "ಎಂಎಂ", "ಎಮ್ಎಮ್"];
const WATT = ["watt", "ವ್ಯಾಟ್", "watts", "W"];
const AMPW = ["amp", "ಆಂಪಿಯರ್", "ಆಂಪ್", "ampere"];
const METRE = ["metre", "ಮೀಟರ್", "meter", "ಮೀಟರು", "m"];
const FEET = ["feet", "ಅಡಿ", "ft", "ಫೀಟ್"];
const EXTRA_NUM: Record<number, string[]> = {
  6: ["aaru", "ಆರು", "6", "six"], 9: ["ombattu", "ಒಂಬತ್ತು", "9", "nine"], 11: ["11"], 14: ["14", "ಹದಿನಾಲ್ಕು"], 16: ["hadinaaru", "ಹದಿನಾರು", "16", "sixteen"],
  18: ["hadinentu", "ಹದಿನೆಂಟು", "18"], 22: ["22", "ippatteradu"], 24: ["24", "ippattnaalku"], 32: ["32", "moovatteradu"], 36: ["36"], 63: ["63"],
  60: ["60", "aravattu"], 75: ["75"], 90: ["90", "tombattu"], 110: ["110"], 1000: ["saavira", "ಸಾವಿರ", "1000"], 900: ["900"], 1200: ["1200"],
};
function numAny(n: number): string {
  const opts = [...(NUM[n] ?? []), ...(EXTRA_NUM[n] ?? [])];
  return opts.length ? pick(opts) : String(n);
}
/** a fraction or number said before "inch": ½ → "ಅರ್ಧ", 1¼ → "ಒಂದು ಕಾಲು", 1½ → "ಒಂದೂವರೆ" */
function sizeNumber(v: number): string {
  const F: Record<string, string[]> = {
    "0.5": ["ardha", "ಅರ್ಧ", "half", "arda", "1/2", "ಅರ್ಧಾ"], "0.75": ["mukkaalu", "ಮುಕ್ಕಾಲು", "ಮುಕ್ಕಾಲ್", "3/4", "mukkaal", "three fourth"],
    "0.25": ["kaalu", "ಕಾಲು", "1/4"], "1.25": ["ondu kaalu", "ಒಂದು ಕಾಲು", "sava", "ಸವಾ", "1 1/4"], "1.5": ["ondoovare", "ಒಂದೂವರೆ", "ondu vare", "dedh", "1.5", "one and half"],
    "2.5": ["eraduvare", "ಎರಡೂವರೆ", "2.5", "dhai"], "0.75x": [],
  };
  return F[String(v)] ? pick(F[String(v)]) : numAny(v);
}
interface Trade { forms: string[]; amt: () => string; size?: () => string }
function tradeFrom(it: PackItem, kind: "veg" | "bakery" | "hardware"): Trade | null {
  const forms = namesOf(it);
  if (!forms.length) return null;
  const ms = (it.sizes ?? []).map(labelMeasure);
  const n = () => num(pick([1, 1, 2, 2, 3, 4, 5, 6, 10]));
  const has = (f: (m: ReturnType<typeof labelMeasure>) => unknown) => ms.some((m) => f(m));
  if (it.type === "loose") return { forms, amt: () => looseAmount("kg") };
  // hardware sizes
  const inch = ms.filter((m) => m.inch !== undefined).map((m) => m.inch!);
  const mm = ms.filter((m) => m.mm !== undefined || m.sqmm !== undefined).map((m) => (m.mm ?? m.sqmm)!);
  const w = ms.filter((m) => m.w !== undefined).map((m) => m.w!);
  const a = ms.filter((m) => m.amp !== undefined).map((m) => m.amp!);
  const litres = ms.filter((m) => m.ml !== undefined && !m.per).map((m) => m.ml!);
  const kgs = ms.filter((m) => m.g !== undefined && !m.per).map((m) => m.g!);
  let size: (() => string) | undefined;
  if (inch.length) size = () => `${sizeNumber(pick(inch))} ${pick(INCH)}`;
  else if (mm.length) size = () => `${sizeNumber(pick(mm))} ${chance(0.15) && has((m) => m.sqmm) ? "sq mm" : pick(MMW)}`;
  else if (w.length) size = () => `${numAny(pick(w))} ${pick(WATT)}`;
  else if (a.length) size = () => `${numAny(pick(a))} ${pick(AMPW)}`;
  else if (litres.length > 1) size = () => { const v = pick(litres); return v >= 1000 ? `${numAny(v / 1000)} ${pick(LITRE)}` : `${numAny(v)} ${pick(ML)}`; };
  else if (kgs.length > 1 && kind !== "veg") size = () => { const v = pick(kgs); return v >= 1000 ? `${numAny(v / 1000)} ${pick(KG)}` : v === 500 ? `${pick(["ardha", "ಅರ್ಧ", "half"])} ${pick(KG)}` : `${numAny(v)} ${pick(GRAM)}`; };
  const per = ms.find((m) => m.per);
  const kinds = ms.map((m) => m.kind).filter(Boolean);
  const amt = (): string => {
    const r = rnd();
    if (per && r < 0.45) {
      if (per.per === "g") return `${pick(FRACTION_PHRASES.slice(0, 20))} ${pick(KG)}`;
      if (per.per === "m") return `${numAny(pick([1, 2, 3, 5, 10, 15, 20, 25, 50]))} ${pick(METRE)}`;
      if (per.per === "ft") return `${numAny(pick([1, 2, 5, 6, 10, 20]))} ${pick(FEET)}`;
    }
    if (kinds.includes("bunch") && r < 0.7) return chance(0.5) ? `${n()} ${pick(["ಕಟ್ಟು", "kattu", "bunch", "ಕಂತೆ"])}` : `${num(pick([5, 10, 10, 20, 30]))} ${pick(RUPEE)}`;
    if (kinds.includes("dozen") && r < 0.75) return `${pick([...NUM[1], ...NUM[2], "ardha", "ಅರ್ಧ"])} ${pick(["dozen", "ಡಜನ್", "dajan", "ಡಜನು"])}`;
    if (kinds.includes("coil") && r < 0.7) return `${n()} ${pick(["coil", "ಕಾಯಿಲ್", "bundle", "ಬಂಡಲ್"])}`;
    if (kinds.includes("bag") && r < 0.75) return `${num(pick([1, 2, 5, 10, 20, 50]))} ${pick(["bag", "ಚೀಲ", "ಮೂಟೆ", "ಬ್ಯಾಗ್", "bags"])}`;
    if (kinds.includes("box") && r < 0.65) return `${n()} ${pick(["box", "ಬಾಕ್ಸ್", "ಡಬ್ಬ", "boxes"])}`;
    if (kinds.includes("packet") && r < 0.6) return `${n()} ${pick(PACKET)}`;
    if (kinds.includes("piece") && r < 0.6) return chance(0.5) ? `${n()} ${pick(["piece", "ಪೀಸ್", "pcs"])}` : n();
    if (has((m) => isLengthLabel(m)) && r < 0.6) return `${n()} ${pick(["length", "ಲೆಂತ್", "lengths"])}`;
    return n();
  };
  return { forms, amt, size };
}
const isLengthLabel = (m: ReturnType<typeof labelMeasure>) => (m.m !== undefined || m.ft !== undefined) && !m.per;
const vegItems = VEGETABLES_PACK.map((i) => tradeFrom(i, "veg")).filter((x): x is Trade => x !== null);
const bakeryItems = BAKERY_PACK.map((i) => tradeFrom(i, "bakery")).filter((x): x is Trade => x !== null);
const hardwareItems = HARDWARE_PACK.map((i) => tradeFrom(i, "hardware")).filter((x): x is Trade => x !== null);
const tradeItems = [...vegItems, ...bakeryItems, ...hardwareItems];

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
/** The app swaps "ನಿನ್ನೆ" for "yesterday" before the model reads it (plainWords): it sounds like "nine". */
const P = (text: string, tag: PTag): Piece => ({ text: text.replace(/(^|\s)(ನಿನ್ನೆಯ|ನಿನ್ನೆ|ninneya|ninne)(?=\s|$)/gi, "$1yesterday"), tag });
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
  const n = pick([1, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9]); // … up to a whole order in one breath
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
  // (no item named: never "cover" — "ಒಂದು ಕವರ್ ಕೊಡಿ" is asking for a carry bag)
  const amountNoCover = () => { let a = amountFor(g); while (/cover|ಕವರ್/.test(a)) a = amountFor(g); return a; };
  // "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು" / "illa, 1 kg kodi" — corrects the last line (no item named)
  if (r < 0.65) return [...maybe(0.3, pick(FILLER)), P(pick(NOT), "O"), P(amountNoCover(), "QP"), ...maybe(0.85, pick(CHANGE_END))];
  // "ಅರ್ಧ kg ಕೊಡಿ" (answering "how much?") — the amount for the item just talked about
  if (r < 0.72) return [...maybe(0.3, pick(FILLER)), P(amountNoCover(), "QP"), P(pick([...CHANGE_END, ...GIVE].filter(Boolean)), "O")];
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
  const n = pick([1, 1, 2, 2, 2, 3, 3, 4, 5, 6, 7]);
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

/** One trade line: amount and size in any order ("ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಎರಡು", "two inch screw ondu box", "ಎರಡು ಡಜನ್ ಬಾಳೆಹಣ್ಣು") */
function tradeLine(t: Trade, style: number): Piece[] {
  const item = P(pick(t.forms), "I");
  const amount = t.amt();
  const size = t.size && chance(0.85) ? t.size() : undefined;
  const out: Piece[] = [];
  const r = rnd();
  const itemFirst = style < 0.55 ? false : style < 0.85 ? true : chance(0.5);
  if (!size) {
    if (chance(0.08)) out.push(item); // "ಕೊತ್ತಂಬರಿ ಕೊಡಿ"
    else if (itemFirst) out.push(item, P(amount, "QP"));
    else out.push(P(amount, "QN"), item);
  } else if (r < 0.35) out.push(P(size, "QN"), item, P(amount, "QP")); // ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಎರಡು
  else if (r < 0.55) out.push(P(amount, "QN"), P(size, "QN"), item); // ಎರಡು ಅರ್ಧ ಇಂಚು ಎಲ್ಬೋ / ಹತ್ತು ಮೀಟರ್ ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್
  else if (r < 0.7) out.push(item, P(size, "QP"), P(amount, "QP")); // ಪೈಪ್ ಅರ್ಧ ಇಂಚು ಎರಡು
  else if (r < 0.82) out.push(P(size, "QN"), item); // ಒಂಬತ್ತು ವ್ಯಾಟ್ ಬಲ್ಬ್
  else if (r < 0.92) out.push(P(size, "QN"), item, P(amount, "QP"), ...maybe(0.5, pick(GIVE)));
  else out.push(item, P(size, "QP"));
  out.push(...maybe(0.2, pick(GIVE)));
  return out;
}

/** vegetable / bakery / hardware counter orders, one to three items */
function tradeSentence(pool: Trade[]): Piece[] {
  const n = pick([1, 1, 1, 2, 2, 3]);
  const style = rnd();
  const out: Piece[] = [...maybe(0.15, pick(FILLER))];
  for (let i = 0; i < n; i++) {
    if (i > 0) out.push(...(chance(0.6) ? [P(pick(JOIN), "O")] : []));
    out.push(...tradeLine(pick(pool), style));
  }
  out.push(...maybe(0.1, pick(FILLER)));
  return out;
}
/** non-veg hotel and street food orders (same as hotel, other dishes) */
function moreDishSentence(): Piece[] {
  const n = pick([1, 1, 2, 2, 3]);
  const style = rnd();
  const out: Piece[] = [...maybe(0.12, pick(FILLER))];
  for (let i = 0; i < n; i++) {
    const itemFirst = style < 0.65 ? false : style < 0.9 ? true : chance(0.5);
    const withAmount = style >= 0.9 || !chance(0.1);
    if (i > 0) out.push(...(withAmount && !itemFirst ? maybe(0.4, pick(JOIN)) : [P(pick(JOIN), "O")]));
    out.push(...dishLine(pick(moreDishes), itemFirst, withAmount));
  }
  if (chance(0.2)) out.push(P(pick(PARCEL_ON), "O"));
  out.push(...maybe(0.1, pick(GIVE)));
  return out;
}
// counter talk of these trades: never billing
const TRADE_TALK = [
  // vegetables
  "ತಾಜಾ ಇದೆಯಾ", "fresh ideya", "ಹಣ್ಣಾಗಿದೆಯಾ", "ಸಿಹಿ ಇದೆಯಾ", "ಕೊಳೆತು ಹೋಗಿದೆ", "ಇವತ್ತು ರೇಟ್ ಎಷ್ಟು", "ಮಾರ್ಕೆಟ್ ರೇಟ್ ಜಾಸ್ತಿ ಆಗಿದೆ", "ನಾಳೆ ಬರುತ್ತೆ",
  "ಕವರ್ ಕೊಡಿ", "cover kodi", "ಒಂದು ಕವರ್ ಕೊಡಿ", "ondu cover kodi", "ಚೀಲ ಇದೆಯಾ", "ಕ್ಯಾರಿ ಬ್ಯಾಗ್ ಕೊಡಿ", "carry bag kodi", "ಕವರ್ ಬೇಕಾ", "ಒಂದು ಚೀಲ ಕೊಡಿ",
  // bakery
  "ಕೇಕ್ ಮೇಲೆ ಹೆಸರು ಬರೀರಿ", "ಹ್ಯಾಪಿ ಬರ್ತ್‌ಡೇ ಅಂತ ಬರೀರಿ", "happy birthday ante bareyiri", "ಮೊಟ್ಟೆ ಹಾಕಿಲ್ವಾ", "ಎಗ್‌ಲೆಸ್ ಇದೆಯಾ", "ಇವತ್ತಿನದಾ", "ಐದು ಗಂಟೆಗೆ ರೆಡಿ ಮಾಡಿ",
  "ನಾಳೆ ಸಂಜೆ ಬೇಕು", "ಬಿಸಿ ಬಿಸಿ ಇದೆಯಾ", "ಚಾಕು ಹಾಕಿ", "ಬಾಕ್ಸ್ ಅಲ್ಲಿ ಹಾಕಿ", "box alli haaki",
  // hardware
  "ಯಾವ ಬ್ರಾಂಡ್ ಬೇಕು", "yaav brand beku", "ಐಎಸ್ಐ ಮಾರ್ಕ್ ಇದೆಯಾ", "ಗ್ಯಾರಂಟಿ ಇದೆಯಾ", "guarantee ideya", "ಪ್ಲಂಬರ್ ಬರ್ತಾನೆ", "plumber bartaane", "ಮೇಸ್ತ್ರಿ ಹೇಳಿದ್ದಾರೆ",
  "ಸ್ಯಾಂಪಲ್ ತೋರಿಸಿ", "ಸೈಟ್‌ಗೆ ಡೆಲಿವರಿ ಮಾಡ್ತೀರಾ", "site ge delivery maadtira", "ಶೇಡ್ ಕಾರ್ಡ್ ತೋರಿಸಿ", "ಕಲರ್ ಯಾವುದು", "ಎಲೆಕ್ಟ್ರಿಷಿಯನ್ ನಂಬರ್ ಕೊಡಿ",
  "ಲೀಕ್ ಆಗ್ತಿದೆ", "leak aagtide", "ವಾಪಸ್ ಕೊಡ್ತೀನಿ", "ಸೈಜ್ ಸರಿ ಇಲ್ಲ", "size sari illa", "ಬದಲಾಯಿಸಿ ಕೊಡಿ",
  // street food / non-veg
  "ಖಾರ ಜಾಸ್ತಿ ಹಾಕಿ", "ಈರುಳ್ಳಿ ಹಾಕಬೇಡಿ", "eerulli haakbedi", "ಸ್ವೀಟ್ ಚಟ್ನಿ ಜಾಸ್ತಿ", "ಸ್ಪೂನ್ ಕೊಡಿ", "ಟಿಶ್ಯೂ ಕೊಡಿ", "ಬೋನ್‌ಲೆಸ್ ಇದೆಯಾ", "boneless ideya",
  "ಮಸಾಲೆ ಕಡಿಮೆ", "ಫ್ರೆಶ್ ಚಿಕನ್ ಆ", "ಎಷ್ಟು ಪೀಸ್ ಬರುತ್ತೆ", "eshtu piece barutte", "ಪುರಿ ಇನ್ನೂ ಹಾಕಿ", "ನಿಂಬೆಹಣ್ಣು ಹಿಂಡಿ",
];
// asking about a size ("ಅರ್ಧ ಇಂಚು ಇದೆಯಾ?", "ಎರಡು ಇಂಚು ಸ್ಟಾಕ್ ಇಲ್ಲ"): talk
const SIZE_TALK: [string, string][] = [["", "ideya"], ["", "ಇದೆಯಾ"], ["", "ಸ್ಟಾಕ್ ಇಲ್ಲ"], ["", "stock illa"], ["", "ಖಾಲಿ ಆಗಿದೆ"], ["", "ಬರುತ್ತಾ"], ["yaav", "beku"]];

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
  if (r < 0.12) return [P(pick(TRADE_TALK), "O"), ...maybe(0.3, pick(FILLER))];
  if (r < 0.16) {
    const t = pick(hardwareItems.filter((x) => x.size));
    const [before, after] = pick(SIZE_TALK);
    return [...(before ? [P(before, "O")] : []), P(t.size!(), "O"), ...maybe(0.5, pick(t.forms)), P(after, "O")];
  }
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


// ── how people really talk ──
// Built by grammar (who / when / where / what + a verb with its endings) and with invented
// words, so the model learns what talk, an order and a refusal LOOK like, not a list of phrases.
const ONSET = ["k", "g", "ch", "j", "t", "d", "n", "p", "b", "m", "y", "r", "l", "v", "s", "h", "kr", "pr", "st", "tr", "sh", ""];
const VOWEL = ["a", "a", "aa", "i", "ii", "u", "uu", "e", "ee", "o", "oo", "ai"];
const CODA = ["", "", "", "", "n", "r", "l", "m", "k", "t", "s", "d", "nd", "tt", "kk", "ll"];
const WORD_END = ["a", "u", "i", "e", "alli", "ige", "inda", "annu", "du", "ge", "ya", "na", "aa", "o", ""];
/** A made-up word that sounds like Kannada or a brand; never a number, unit, command or shop word. */
function madeUp(ends: string[] = WORD_END): string {
  for (;;) {
    let w = "";
    for (let i = int(1, 3); i > 0; i--) w += pick(ONSET) + pick(VOWEL) + pick(CODA);
    w += pick(ends);
    const t = tokenize(w);
    if (t.length !== 1 || t[0].length < 3 || KNOWN.has(t[0]) || isNumberWord(t[0]) || unitOf(t[0]) || removeLike(t[0])) continue;
    return w;
  }
}
const removeLike = (k: string) => /^(t[ea]g|bed|byad|kansal|kyansal|rimuv|remov|dilit|delet)/.test(k);

const WHO = [
  "ನಾನು", "naanu", "ನೀನು", "neenu", "ಅವನು", "avnu", "ಅವ್ಳು", "avlu", "ಅವರು", "avru", "ನಾವು", "naavu", "ಅಪ್ಪ", "ಅಮ್ಮ", "ಅಣ್ಣ", "ತಮ್ಮ", "tamma", "ಅಕ್ಕ", "ತಂಗಿ", "tangi",
  "ಮಗ", "maga", "ಹೆಂಡ್ತಿ", "hendti", "ಮಾವ", "ಅತ್ತೆ", "ರಮೇಶ", "ramesh", "ಸುರೇಶ್", "ಮಂಜು", "manju", "ಡ್ರೈವರ್", "driver", "ಟೀಚರ್", "ಪಕ್ಕದ್ ಮನೆಯವ್ರು", "owner", "ಓನರ್",
  "ಹುಡುಗ್ರು", "hudugru", "ಸ್ನೇಹಿತ", "friend", "ಯಾರೋ", "yaaro", "ಮಕ್ಕಳು", "makkalu", "ಪೊಲೀಸ್", "ಎಲ್ಲರೂ", "ellaru", "ಯಜಮಾನ್ರು", "ಸಾಹೇಬ್ರು",
];
const WHEN = [
  "ಇವತ್ತು", "ivattu", "ನಿನ್ನೆ", "ninne", "ನಾಳೆ", "naale", "ಬೆಳಿಗ್ಗೆ", "beligge", "ಸಂಜೆ", "sanje", "ರಾತ್ರಿ", "raatri", "ಈಗ", "eega", "ಆಮೇಲೆ", "aamele", "ಮೊನ್ನೆ", "monne",
  "ಭಾನುವಾರ", "bhaanuvaara", "ಹೋದ ವಾರ", "ಮುಂದಿನ ವಾರ", "ಆಗ್ಲೇ", "aagle", "ಮಧ್ಯಾಹ್ನ", "madhyaahna", "ಹಬ್ಬಕ್ಕೆ", "habbakke", "today", "tomorrow", "ಯಾವಾಗ", "yaavaaga", "ದಿನಾ", "dina",
];
const WHERE = [
  "ಮನೆಗೆ", "manege", "ಮನೇಲಿ", "maneli", "ಊರಿಗೆ", "oorige", "ಊರಲ್ಲಿ", "ಬೆಂಗಳೂರಿಗೆ", "bengalurige", "ಮೈಸೂರಲ್ಲಿ", "ಆಸ್ಪತ್ರೆಗೆ", "aaspatrege", "ಸ್ಕೂಲಿಗೆ", "schoolge", "ಆಫೀಸಲ್ಲಿ", "officealli",
  "ದೇವಸ್ಥಾನಕ್ಕೆ", "devasthaanakke", "ರೋಡಲ್ಲಿ", "roadalli", "ಸಂತೆಗೆ", "santege", "ಬ್ಯಾಂಕಿಗೆ", "bankge", "ಎಲ್ಲಿ", "elli", "ಅಲ್ಲಿ", "alli", "ಇಲ್ಲಿ", "illi", "ಹೊರಗೆ", "horage", "ಒಳಗೆ", "ಹೊಲಕ್ಕೆ",
];
const WHAT = [
  "ಫೋನ್", "phone", "ಗಾಡಿ", "gaadi", "ಬೈಕ್", "bike", "ದುಡ್ಡು", "duddu", "ಕೆಲಸ", "kelsa", "ಊಟ", "oota", "ಸಿನಿಮಾ", "cinema", "ಮ್ಯಾಚ್", "match", "ಬಟ್ಟೆ", "batte", "ಕರೆಂಟ್", "current", "ನೀರು", "neeru",
  "ಮಳೆ", "male", "ಮದ್ವೆ", "madve", "ಹಬ್ಬ", "habba", "ಸಾಲ", "saala", "ಬಾಡಿಗೆ", "baadige", "ಲೆಕ್ಕ", "lekka", "ಪೇಪರ್", "paper", "ಚಪ್ಪಲಿ", "chappali", "ಕೀ", "key", "ಟಿವಿ", "tv", "ಓಟು", "votu", "ಜ್ವರ", "jvara",
  "ಪರೀಕ್ಷೆ", "parikshe", "ಮಾತು", "ಸುದ್ದಿ", "suddi", "ಜಾಗ", "ಚೇರು", "ಕುರ್ಚಿ", "ಫ್ಯಾನ್", "fan", "ಅಂಗಡಿ", "angadi", "ಲೈಟ್", "light", "ಹಸು", "ನಾಯಿ", "naayi",
];
const ASK = ["ಏನ್", "en", "ಏನು", "enu", "ಯಾಕೆ", "yaake", "ಹೆಂಗೆ", "henge", "ಹೇಗೆ", "hege", "ಎಷ್ಟು", "eshtu", "ಯಾರು", "yaaru", "ಯಾವ್ದು", "yaavdu", "ಎಷ್ಟೊತ್ತಿಗೆ", "what", "ಯಾವ"];
/** verb roots (short, past) and how they end, as spoken: "ಹೋಗ್+ತೀನಿ", "ಹೋಗಿದ್+ದೆ" */
const NOW_ROOT = ["hog", "bar", "maad", "nod", "hel", "kel", "kod", "tar", "tinn", "kudi", "kal", "bid", "kooth", "nid", "odd", "nil", "aad", "kar", "kat", "tol", "od", "hud", "sig"];
const NOW_END = ["tini", "tiya", "taane", "taale", "taare", "tivi", "tidini", "tidaane", "tidaare", "tide", "tira", "bekittu", "beku", "akke", "ona", "bahudu", "lla", "alva", "tiddare", "bekante", "taaranthe", "tidya"];
const PAST_ROOT = ["hog", "band", "maad", "nod", "hel", "kel", "kot", "tand", "tind", "kud", "kali", "bit", "koot", "nidde maad", "od", "nint", "aad", "kar", "kat", "tog", "sikk", "aag", "mar"];
const PAST_END = ["idde", "idda", "idlu", "idru", "ide", "iddare", "idaane", "idini", "idvi", "ittu", "idya", "ilva", "illa", "idranthe", "idnalla", "aytu", "bittaa", "oytu", "ire"];
const KN_VERB = [
  "ಹೋಗ್ತೀನಿ", "ಹೋಗಿದ್ದೆ", "ಹೋದ", "ಹೋಗ್ಬೇಕು", "ಬಂದಿದ್ದ", "ಬರ್ತಾನೆ", "ಬರ್ತಿದೆ", "ಬಂದ್ರು", "ಬರಲ್ಲ", "ಮಾಡ್ತಿದ್ದೆ", "ಮಾಡಿದ್ಯಾ", "ಮಾಡಿದ", "ಮಾಡಲ್ಲ", "ಮಾಡ್ಬೇಕು", "ನೋಡಿದೆ", "ನೋಡಿದ್ರಾ", "ನೋಡ್ತೀನಿ",
  "ಹೇಳಿದ್ದ", "ಹೇಳ್ತಾನೆ", "ಹೇಳ್ಬಿಟ್ಟ", "ಕೇಳಿದೆ", "ಕೇಳ್ತಿದ್ದ", "ಕೊಟ್ಟೆ", "ಕೊಟ್ಟಿಲ್ಲ", "ಕೊಡ್ಬೇಕಿತ್ತು", "ತಂದಿದ್ದೆ", "ತರ್ತೀನಿ", "ಸಿಕ್ಕಿಲ್ಲ", "ಸಿಗುತ್ತೆ", "ಆಗಿದೆ", "ಆಗಲ್ಲ", "ಆಯ್ತು", "ಆಯ್ತಾ", "ಆಗೋಯ್ತು", "ಇದೆ", "ಇತ್ತು",
  "ಇಲ್ಲ", "ಇದ್ದೀನಿ", "ಇದ್ದಾರೆ", "ಇರ್ತೀಯಾ", "ಮಲ್ಗಿದ್ದ", "ಮರ್ತೋದೆ", "ಬಿಟ್ಟೋದ", "ಕಳ್ಕೊಂಡೆ", "ಮಾತಾಡ್ತಿದ್ದೆ", "ಸತ್ತೋದ", "ಗೆದ್ರು", "ಸೋತ್ರು", "ಓದ್ತಿದ್ದಾನೆ", "ತಗೊಂಡೆ", "ತಗೊಂಡಿದ್ದ", "ಬೇಕಿತ್ತು", "ಗೊತ್ತಿಲ್ಲ", "ಗೊತ್ತಾ",
];
const verb = () => { const r = rnd(); return r < 0.5 ? pick(KN_VERB) : r < 0.75 ? pick(PAST_ROOT) + pick(PAST_END) : pick(NOW_ROOT) + pick(NOW_END); };
const TAIL = ["", "", "", "ಕಣೋ", "kano", "ಕಣಮ್ಮ", "ಅಲ್ವಾ", "alva", "ಗುರು", "guru", "ಮಾರಾಯ", "maaraaya", "ಅಂತೆ", "ante", "ಅಂತ", "ಅಂದ", "ನೋಡು", "bro", "ಬಿಡು", "bidu", "ಪಾಪ", "ಅಷ್ಟೇ", "ಸರಿ", "ರೀ",
  ...["ೋ", "ೇ", "ಪ್ಪ", "ಣ್ಣ", "ಯ್ಯ", "್ರೀ", "್ರೋ"].map((e) => "ಕಣ" + e), "kanappa", "kanayya", "kanri", "ಅಲ್ವೇನೋ", "ಅಯ್ಯಾ"];
/** things counted in talk that no shop sells */
const COUNTED = ["ನಿಮಿಷ", "nimisha", "ಗಂಟೆ", "gante", "ಗಂಟೆಗೆ", "gantege", "ದಿನ", "dina", "ವಾರ", "vaara", "ತಿಂಗಳು", "tingalu", "ವರ್ಷ", "varsha", "ಜನ", "jana", "ಸಲ", "sala", "ಕಿಲೋಮೀಟರ್", "ಮಾರ್ಕ್ಸ್", "marks", "ಮಕ್ಕಳು",
  "ಟಿಕೆಟ್", "ticket", "ರನ್", "run", "ಎಕರೆ", "ekare", "ಮನೆ", "ಫೋಟೋ", "ಮೆಸೇಜ್", "message", "ನೇ ಕ್ಲಾಸ್", "ಮಹಡಿ", "ಓವರ್", "minutes", "days", "ಸೀಟು", "ಬಸ್ಸು", "ಮಾತು", "ಲಕ್ಷ", "laksha"];

/** One clause of talk; no billing in it. */
function chat(): string {
  const r = rnd();
  const opt = (p: number, a: readonly string[]) => (chance(p) ? pick(a) + " " : "");
  if (r < 0.34) return `${opt(0.45, WHEN)}${opt(0.55, WHO)}${opt(0.4, WHERE)}${opt(0.35, WHAT)}${verb()} ${pick(TAIL)}`.trim();
  if (r < 0.46) return `${opt(0.4, WHO)}${opt(0.4, WHEN)}${pick(ASK)} ${opt(0.3, WHAT)}${verb()} ${pick(TAIL)}`.trim();
  if (r < 0.6) return `${opt(0.35, WHEN)}${opt(0.3, WHO)}${num(pick([1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 50]))} ${chance(0.85) ? pick(COUNTED) : madeUp()} ${chance(0.75) ? verb() : ""} ${pick(TAIL)}`.trim();
  // money in talk: "ಐನೂರು ಕೊಟ್ಟಿದ್ದ", "ಸಾವಿರ ರೂಪಾಯಿ ಆಯ್ತು"
  if (r < 0.67) return `${opt(0.4, WHO)}${opt(0.3, WHAT)}${chance(0.3) ? pick(["ಸಾವಿರ", "saavira", "1000", "ಲಕ್ಷ"]) : num(pick([50, 100, 150, 200, 500]))} ${chance(0.6) ? pick(RUPEE) + " " : ""}${pick(["ಕೊಟ್ಟಿದ್ದ", "kottidda", "ಕೊಟ್ಟೆ", "ಆಯ್ತು", "aaytu", "ತಗೊಂಡ", "tagonda", "ಕೇಳ್ತಾನೆ", "ಖರ್ಚಾಯ್ತು", "kharchaaytu", "ಫೈನ್ ಹಾಕಿದ", "ಬಾಡಿಗೆ", "ಸಾಲ ಇದೆ", verb()])}`;
  // invented words with ordinary ones around them
  if (r < 0.85) return Array.from({ length: int(1, 4) }, () => (chance(0.6) ? madeUp() : pick([...WHO, ...WHEN, ...WHERE, ...WHAT]))).concat(chance(0.6) ? [verb()] : []).join(" ");
  return pick(chance(0.3) ? HOTEL_TALK : TALK);
}

// ── taking off: a root + how it ends, never one fixed list ──
const DO = ["ಮಾಡು", "maadu", "ಮಾಡಿ", "maadi", "ಮಾಡೋ", "maado", "ಮಾಡಪ್ಪ", "maadappa", "ಮಾಡ್ರಿ", "maadri", "ಮಾಡ್ಬಿಡು", "maadbidu", "ಮಾಡ್ಬಿಡಿ", "ಮಾಡಮ್ಮ", "ಮಾಡಣ್ಣ", "ಮಾಡಿಬಿಡಿ", "ಮಾಡ್ಬಿಡೋ", "maadibidi", "ಮಾಡ್ಕೊಡು", "karo", "please", "", ""];
const OFF_ROOT = ["ತೆಗೆದು", "ತೆಗ್ದು", "ತೆಗೆದ್", "ತೆಗಿ", "ತಗ್ದು", "tegedu", "tegdu", "teged", "tegi"];
const OFF_AUX = ["ಬಿಡು", "ಬಿಡಿ", "ಬಿಡೋ", "ಬಿಡಪ್ಪ", "ಬಿಡಮ್ಮ", "ಬಿಡ್ರಿ", "ಹಾಕು", "ಹಾಕಿ", "ಹಾಕೋ", "ಹಾಕಪ್ಪ", "ಹಾಕ್ರಿ"];
const OFF_AUX_LATIN = ["bidu", "bidi", "bido", "bidappa", "bidri", "haaku", "haaki", "haako", "haakri"];
const OFF_BARE = ["ತೆಗಿ", "tegi", "ತೆಗೀ", "ತೆಗಿಯೊ", "tegiyo", "ತೆಗಿಯಪ್ಪ", "tegiyappa", "ತೆಗೀರಿ", "tegiri", "ತೆಗೆಯಿರಿ", "tegeyiri", "ತೆಗೆ", "tege", "ತೆಗಿಯಮ್ಮ", "ತೆಗಿಯಣ್ಣ", "ತೆಗೀಬೇಕು", "tegibeku", "ತಗಿ"];
const LOAN = ["remove", "ರಿಮೂವ್", "ರಿಮೂವು", "ರೆಮೂವ್", "delete", "ಡಿಲೀಟ್", "ಡಿಲೇಟ್", "cancel", "ಕ್ಯಾನ್ಸಲ್", "ಕ್ಯಾನ್ಸೆಲ್", "ಕ್ಯಾನ್ಸಲ್", "ಮೈನಸ್", "minus"];
const NO_ROOT = ["ಬೇಡ", "beda", "ಬ್ಯಾಡ", "byaada", "ಬೇಡ"];
const NO_END = ["", "", "", "ಪ್ಪ", "ಮ್ಮ", "ಣ್ಣ", "ವಂತೆ", "ಂತೆ", " ಅಂತೆ", " ಅಂದ್ರು", " ಬಿಡು", " ಕಣೋ", " ಅಂತ"];
const NO_END_LATIN = ["", "", "ppa", "mma", "nna", "vante", " ante", " andru", " bidu", " kano"];
const NO_SHORT = ["ಬೇಡ್ರಿ", "bedri", "ಬ್ಯಾಡ್ರಿ", "byaadri", "ಬೇಡ್ವಂತೆ", "bedvante", "ಬೇಡ್ವಾ", "ಬೇಡ್ರಪ್ಪ", "ಬೇಕಿಲ್ಲ", "bekilla", "ಬೇಕಾಗಿಲ್ಲ", "ಒಲ್ಲೆ", "nako", "hatao", "ಸಾಕು ಬೇಡ", "ವಾಪಸ್ ತೆಗಿ", "vaapas tegi", "ವಾಪಸ್ ಇಡು", "vaapas idu"];
/** Words that take an item off ("ತೆಗ್ದು+ಹಾಕು", "ರಿಮೂವ್ ಮಾಡೋ", "ಬೇಡ+ಪ್ಪ"). strong: never only "don't want" */
function removeWords(strong = false): string {
  const r = rnd();
  if (r < 0.2) return pick(OFF_BARE);
  if (r < 0.42) {
    const root = pick(OFF_ROOT);
    const latin = /^[a-z]/.test(root);
    return root + pick(["", "", " "]) + pick(latin ? OFF_AUX_LATIN : OFF_AUX);
  }
  if (r < 0.7 || strong) return `${pick(LOAN)} ${pick(DO)}`.trim();
  if (r < 0.88) { const root = pick(NO_ROOT); return root + (/^[a-z]/.test(root) ? pick(NO_END_LATIN) : pick(NO_END)); }
  if (r < 0.95) return pick(NO_SHORT);
  return pick(REMOVE);
}
const THAT = ["ಅದು", "adu", "ಅದನ್ನ", "adanna", "ಅದನ್ನು", "ಇದು", "idu", "ಇದನ್ನ", "ಆ", "ಈಗ", "eega", "ಅದ್ರಲ್ಲಿ", "adralli", "ಅದರಲ್ಲಿ", "ಅದೇ", "that", "ಈಗ ಅದು", "ಅಣ್ಣ", "ಸರಿ", "please", "ಲಾಸ್ಟ್", "ಕೊನೇದು", "ಅದಲ್ಲ", "ಅಯ್ಯೋ"];
/** the whole bill, or all of one item */
const ALL_OF_IT = ["ಎಲ್ಲ", "ella", "ಎಲ್ಲಾ", "ellaa", "ಅದೆಲ್ಲಾ", "adella", "ಇದೆಲ್ಲ", "idella", "ಎಲ್ಲವನ್ನೂ", "ellavannu", "ಎಲ್ಲಾದನ್ನೂ", "all", "all items", "full", "ಪೂರ್ತಿ", "poorti", "ಪೂರಾ", "whole bill", "ಫುಲ್ ಬಿಲ್", "ಎಲ್ಲಾ ಐಟಂ", "ella item", "everything"];
/** what "ತೆಗಿ" / "cancel" is about when it is talk: "ಬಾಗಿಲು ತೆಗಿ", "ಟ್ರೇನ್ ಕ್ಯಾನ್ಸಲ್" */
const OTHER_THING = ["ಬಾಗಿಲು", "baagilu", "ಕಿಟಕಿ", "kitaki", "ಗಾಡಿ", "gaadi", "ಫೋಟೋ", "photo", "ಶರ್ಟ್", "shirt", "ಚಪ್ಪಲಿ", "ಕಸ", "kasa", "ಫೋನ್", "phone", "ಶಟರ್", "shutter", "ಕಾಲು", "ಕೈ", "ಟ್ರೇನ್", "train", "ಮೀಟಿಂಗ್", "meeting", "ಮದ್ವೆ", "ಪ್ರೋಗ್ರಾಂ", "ಬುಕಿಂಗ್", "booking", "ರಜೆ", "raje", "ಸೀಟು", "ಆರ್ಡರ್ ಫೋನ್", "ಬೀಗ", "beega", "ಮೂಟೆ ಅಲ್ಲಿಂದ", "ಲೈಟ್", "ಟಿವಿ"];
const TAKEN = ["ತೆಗೆದ", "tegeda", "ತೆಗೆದಿದ್ದ", "ತೆಗೆದಿದಾರೆ", "ತೆಗೀತಾನೆ", "tegitaane", "ತೆಗೀತಿದ್ದ", "ತೆಗ್ದಿದ್ದೆ", "ಕ್ಯಾನ್ಸಲ್ ಆಯ್ತು", "cancel aaytu", "ಕ್ಯಾನ್ಸಲ್ ಆಗಿದೆ", "cancel aagide", "ಕ್ಯಾನ್ಸಲ್ ಮಾಡಿದ", "cancel maadida", "ಡಿಲೀಟ್ ಆಯ್ತು", "ಬೇಡ ಅಂದೆ", "beda ande", "ಬೇಡ ಅಂದಿದ್ದ", "ಬೇಡ ಅಂತಾನೆ", "ತೆಗೆದ್ಬಿಟ್ಟ"];

function takeOffSentence(): Piece[] {
  const r = rnd();
  const forms = anyForms();
  const g = pick(groups);
  const lead = maybe(0.3, pick(THAT));
  // the item named
  if (r < 0.3) return [...lead, P(pick(forms) + (chance(0.12) ? pick(["na", "nna", "nu"]) : ""), "I"), P(removeWords(), "RP"), ...maybe(0.15, pick(FILLER))];
  if (r < 0.36) return [P(removeWords(true), "RN"), P(pick(forms), "I")];
  // some of it: "ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ತೆಗಿ", "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಕ್ಯಾನ್ಸಲ್"
  if (r < 0.48) return [...lead, P(pick(g.forms) + (chance(0.15) ? pick(["alli", "li", "dralli"]) : ""), "I"), P(amountFor(g), "OP"), P(removeWords(), "RP")];
  if (r < 0.54) return [...lead, P(amountFor(g), "ON"), P(pick(g.forms), "I"), P(removeWords(), "RP")];
  // no item named: the last one. "ಎರಡು ತೆಗಿ", "ಈಗ ಒಂದು ಕೆಜಿ ರಿಮೂವ್ ಮಾಡೋ", "ಅದು ತೆಗಿ"
  if (r < 0.76) return [...maybe(0.45, pick(THAT)), P(chance(0.5) ? num(pick([1, 1, 2, 2, 2, 3, 4, 5])) : amountFor(g), "OP"), P(removeWords(), "RP"), ...maybe(0.1, pick(FILLER))];
  if (r < 0.83) return [P(pick(THAT), "O"), P(removeWords(true), "RP"), ...maybe(0.1, pick(FILLER))];
  // everything: "ಅದೆಲ್ಲಾ …", or everything of one item
  if (r < 0.9) return chance(0.75) ? [...maybe(0.2, pick(FILLER)), P(pick(ALL_OF_IT), "O"), P(removeWords(), "RP")] : [P(pick(forms), "I"), P(pick(ALL_OF_IT), "O"), P(removeWords(), "RP")];
  // refuse one, take another
  return [P(pick(forms), "I"), P(removeWords(), "RP"), ...maybe(0.4, pick(JOIN)), ...line(pick(groups), chance(0.4))];
}
/** "ಬಾಗಿಲು ತೆಗಿ", "ಟ್ರೇನ್ ಕ್ಯಾನ್ಸಲ್ ಆಯ್ತು", "ಎರಡು ಫೋಟೋ ತೆಗೆದ": nothing to do with the bill */
function takeOffTalk(): Piece[] {
  const thing = chance(0.8) ? pick(OTHER_THING) : madeUp();
  // taken from one place to another: "ಚೇರು ತೆಗೆದು ಒಳಗೆ ಇಟ್ಟೆ"
  if (chance(0.25)) return [...maybe(0.3, pick([...WHO, ...WHEN])), P(thing + (chance(0.3) ? pick(["ella", " ellaa", "na", "annu"]) : ""), "O"), P(pick(["ತೆಗೆದು", "tegedu", "ತೆಗ್ದು", "tegdu"]), "O"), P(pick([...WHERE, "ಆ ಕಡೆ", "aa kade", "ಪಕ್ಕಕ್ಕೆ", "ಮೇಲೆ", "ಕೆಳಗೆ", "side ge"]), "O"), P(pick(["ಇಡು", "idu", "ಇಟ್ಟೆ", "itte", "ಇಟ್ಟಿದ್ದೆ", "ಇಟ್ಟಿದೀನಿ", "ಹಾಕು", "haaku", "ಹಾಕಿದೆ", "ಇಡಿ", "ಹಾಕಿದ್ವಿ", verb()]), "O"), ...maybe(0.2, pick(TAIL))];
  return [...maybe(0.35, pick([...WHO, ...WHEN])), ...maybe(0.2, num(pick([1, 2, 3]))), P(thing, "O"), P(chance(0.45) ? removeWords(true) : pick(TAKEN), "O"), ...maybe(0.3, pick(TAIL))];
}
/** An item and an amount in a story: "ನಿನ್ನೆ ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ತಗೊಂಡಿದ್ದೆ" */
const STORY_END = ["ತಗೊಂಡಿದ್ದೆ", "tagondidde", "ತಗೊಂಡೆ", "ತಂದಿದ್ದೆ", "tandidde", "ತಂದಿದ್ದ", "ತಿಂದ", "tinda", "ಕೊಟ್ಟಿದ್ದೆ", "kottidde", "ಕೊಟ್ಟಿದ್ರು", "ಇತ್ತು", "ittu", "ಖಾಲಿ ಆಯ್ತು", "khaali aaytu", "ಮಾರಿದೆ", "maaride", "ಬಂದಿತ್ತು", "ಕಳ್ಸಿದ್ರು", "ಹೋಯ್ತು", "ಸಿಕ್ತು", "ಬಿದ್ದೋಯ್ತು", "ಹಾಳಾಯ್ತು", "bought"];
function storySentence(): Piece[] {
  const g = pick(groups);
  const order = chance(0.5) ? [amountFor(g), pick(g.forms)] : [pick(g.forms), amountFor(g)];
  return [P(chance(0.75) ? pick(["ನಿನ್ನೆ", "ninne", "ಮೊನ್ನೆ", "monne", "ಹೋದ ವಾರ", "hoda vaara", "ಹೋದ್ ಸಲ", "ಅವತ್ತು", "ಬೆಳಿಗ್ಗೆ", "last week"]) : pick(WHO), "O"), ...maybe(0.3, pick(WHO)), ...order.map((x) => P(x, "O")), P(pick(STORY_END), "O"), ...maybe(0.25, pick(TAIL))];
}

// describing words between the amount and the item: "ಎರಡು ಕೆಜಿ ಚೆನ್ನಾಗಿರೋ ಅಕ್ಕಿ". ("ಒಳ್ಳೆ" is swapped for "ಅಣ್ಣ" by the app.)
const DESCRIBE = ["ಅಣ್ಣ", "ಚೆನ್ನಾಗಿರೋ", "chennagiro", "ಚೆನ್ನಾಗಿರುವ", "ಫ್ರೆಶ್", "fresh", "ಹೊಸ", "hosa", "ಹಳೆ", "hale", "ಕ್ಲೀನ್", "clean", "clean agiro", "ದಪ್ಪ", "dappa", "ಸಣ್ಣ", "sanna", "ದೊಡ್ಡ", "dodda", "ಬೆಸ್ಟ್", "best", "ನಂಬರ್ ಒನ್", "ಲೋಕಲ್", "local", "ಅಗ್ಗದ", "aggada", "ಕಡಿಮೆ ರೇಟಿಂದು", "good", "quality", "ಕ್ವಾಲಿಟಿ", "ಶುದ್ಧ", "shuddha", "ಒಣಗಿರೋ", "ಬಿಳಿ", "bili", "ಆ", "ಈ", "ಅದೇ", "ನಮ್ಮ"];
function describedSentence(): Piece[] {
  const out: Piece[] = [...maybe(0.15, pick(FILLER))];
  for (let i = pick([1, 1, 2]); i > 0; i--) {
    const g = pick(groups);
    out.push(P(amountFor(g), "QN"), P(chance(0.85) ? pick(DESCRIBE) : madeUp(["o", "a", "iro", "ada"]), "O"), P(pick(g.forms), "I"), ...maybe(0.35, pick(GIVE)));
  }
  return out;
}
/** An item no shop list has, said like an order (a unit makes it one): the model must still see an item. */
function newItemSentence(): Piece[] {
  const name = () => Array.from({ length: pick([1, 1, 2]) }, () => madeUp(["", "", "a", "u", "i", "e", "o"])).join(" ");
  const amt = () => (chance(0.5) ? looseAmount("kg") : `${num(pick([1, 2, 3, 4, 5]))} ${pick([...PACKET, "piece", "ಪೀಸ್", "box", "ಬಾಕ್ಸ್"])}`);
  const one = (): Piece[] => (chance(0.75) ? [P(amt(), "QN"), P(name(), "I")] : [P(name(), "I"), P(amt(), "QP")]);
  const known = (): Piece[] => line(pick(groups), false);
  const r = rnd();
  return [...(r < 0.4 ? one() : r < 0.7 ? [...known(), ...one()] : [...one(), ...known()]), ...maybe(0.4, pick(GIVE))].filter((p) => p.text);
}
/** Commands and the total: billing, but no item (the rules act on them). */
const COMMANDS = [
  "bill mugisi", "ಬಿಲ್ ಮುಗಿಸಿ", "ಬಿಲ್ ಮುಗಿಸು", "ಬಿಲ್ ಶುರು", "bill shuru", "ಹೊಸ ಬಿಲ್", "hold", "ಹೋಲ್ಡ್ ಮಾಡಿ", "bill cancel", "ಬಿಲ್ ಕ್ಯಾನ್ಸಲ್", "cancel", "ಕ್ಯಾನ್ಸಲ್", "undo", "done", "ಡನ್", "ಮುಗೀತು",
  "total", "ಟೋಟಲ್", "ಟೋಟಲ್ ಹೇಳಿ", "total heli", "ಒಟ್ಟು ಹೇಳಿ", "ottu eshtu", "ಒಟ್ಟು ಎಷ್ಟು", "ಟೋಟಲ್ ಮಾಡಿ", "total maadi", "eshtaaytu", "ಎಷ್ಟಾಯಿತು", "bill eshtu", "ಬಿಲ್ ಎಷ್ಟು", "amount heli", "ಅಮೌಂಟ್ ಹೇಳಿ", "ಟೋಟಲ್ ಬಿಲ್", "how much total", "ಹಳೇ ಬಿಲ್ ತೆಗೆಯಿರಿ",
];
const commandSentence = (): Piece[] => [...maybe(0.25, pick(FILLER)), P(pick(COMMANDS), "O"), ...maybe(0.2, pick(FILLER))];

/** Any one order, as it is said after or before talk. */
function someOrder(): Piece[] {
  const r = rnd();
  if (r < 0.62) return [...line(pick(groups), chance(0.25)), ...(chance(0.35) ? line(pick(groups), false) : [])];
  if (r < 0.74) return [...dishLine(pick(dishes), chance(0.2)), ...(chance(0.4) ? dishLine(pick(dishes), false) : [])];
  if (r < 0.82) return tradeLine(pick(tradeItems), rnd());
  if (r < 0.92) return [P(pick(anyForms()), "I"), P(removeWords(), "RP")];
  return describedSentence();
}
/** Talk and an order in one breath: "ನಿನ್ನೆ ಎಲ್ಲಿಗೆ ಹೋಗಿದ್ದೆ … ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ … ಆಮೇಲೆ ಸಿಗ್ತೀನಿ" */
function mixedSentence(): Piece[] {
  const talk = (n: number) => Array.from({ length: n }, () => (chance(0.12) ? itemInTalk() : chance(0.06) ? takeOffTalk() : [P(chat(), "O")])).flat();
  const r = rnd();
  const before = r < 0.65 ? pick([1, 1, 1, 2, 2, 3]) : r < 0.85 ? 0 : 1;
  const after = r < 0.65 ? 0 : pick([1, 1, 2]);
  const orders = chance(0.25) ? Array.from({ length: int(2, 4) }, () => someOrder()).flat() : someOrder();
  return [...talk(before), ...maybe(0.15, pick(FILLER)), ...orders, ...(chance(0.12) ? [...talk(1), ...someOrder()] : []), ...talk(after)];
}
/** "ಅಕ್ಕಿ ಚೆನ್ನಾಗಿತ್ತು" inside a longer sentence: the item is only talked about */
function itemInTalk(): Piece[] {
  const [b, a] = pick(ITEM_TALK);
  return [...(b ? [P(b, "O")] : []), P(pick(anyForms()), "O"), ...(a ? [P(a, "O")] : [])];
}
const longTalk = (): Piece[] => {
  const r = rnd();
  if (r < 0.2) return storySentence();
  if (r < 0.36) return takeOffTalk();
  return Array.from({ length: pick([1, 1, 2, 2, 3, 4]) }, () => (chance(0.1) ? itemInTalk() : [P(chat(), "O")])).flat();
};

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

// Shares: grocery and veg hotel keep the same number of sentences as the 240k set
// before the other trades (at 300k), the five new trades get the rest.
function makeOne(): Example | null {
  // a third: how people really talk (talk + order in one breath, every way of taking off, new items, long talk)
  if (chance(0.3)) {
    const t = rnd();
    if (t < 0.36) return toExample(mixedSentence(), 0);
    if (t < 0.58) return toExample(takeOffSentence(), 0);
    if (t < 0.66) return toExample(withLeadIn(describedSentence()), 0);
    if (t < 0.72) return toExample(newItemSentence(), 0);
    if (t < 0.75) return toExample(commandSentence(), 0);
    return toExample(longTalk(), 1);
  }
  const r = rnd();
  if (r < 0.36) return toExample(withLeadIn(addSentence()), 0);
  if (r < 0.5) return toExample(withLeadIn(hotelSentence()), 0);
  if (r < 0.555) return toExample(withLeadIn(moreDishSentence()), 0);
  if (r < 0.595) return toExample(withLeadIn(tradeSentence(vegItems)), 0);
  if (r < 0.625) return toExample(withLeadIn(tradeSentence(bakeryItems)), 0);
  if (r < 0.685) return toExample(withLeadIn(tradeSentence(hardwareItems)), 0);
  if (r < 0.785) return toExample(withLeadIn(correctionSentence()), 0);
  if (r < 0.835) return toExample(withLeadIn(relativeSentence()), 0);
  if (r < 0.9) return toExample(removeSentence(), 0);
  if (r < 0.908) return toExample(parcelSentence(), 0);
  return toExample(talkSentence(), 1);
}

// ── write ──
const total = Number(process.argv[2] ?? 150000);
mkdirSync("ml/data", { recursive: true });
const seen = new Set<string>();
// the exam (src/ml/evalTalkData.ts and friends) must never be trained on
const exam = new Set([...TALK_CASES, ...FRESH_CASES].map(([, , said]) => tokenize(said.replace(/ನಿನ್ನೆ/g, "yesterday")).join(" ")));
let kept = 0;
const examples: Example[] = [];
while (examples.length < total) {
  const ex = makeOne();
  if (!ex) continue;
  if (exam.has(ex.tokens.join(" ")) && ex.tokens.length > 2) {
    kept++;
    continue;
  }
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
console.log(`wrote ${examples.length - nValid} train + ${nValid} valid + ${test.length} held-out test sentences from ${groups.length} items + ${dishes.length + moreDishes.length} dishes + ${tradeItems.length} trade items`);
console.log(`left out because it is in the exam: ${kept}`);
console.log("tags:", JSON.stringify(tagCount));
console.log("examples:");
for (const e of examples.slice(nValid, nValid + Number(process.env.SHOW ?? 8))) console.log("  ", e.tokens.map((t, i) => `${t}/${e.tags[i]}`).join(" "), e.talk ? "[TALK]" : "");
