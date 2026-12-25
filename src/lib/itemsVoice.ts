// Voice on the Items page:
//   "sakkare eradu kg", "biscuit eradu"     → goes on the bill (voiceController.ts), like on the Bill page
//   "sakkare bele nalavattaidu"            → set sugar price ₹45/kg ("bele", "rate" or "kg ge" makes it a price)
//   "cothas ainooru gram munnooru hattu"   → set the 500 g coffee price ₹310 (in the + sheet only)
//   "togari bele eshtu?"                   → show the price
//   "hosa product kadle beeja nooru nalavattu rupayi kg"     → new loose item ₹140/kg
//   "hosa product gold winner ondu litre nooru aravattu"     → new packed item 1 l ₹160
//   "scan"                                 → open the barcode scanner
import { hasKannada, keyWords, transliterate } from "./kannada";
import { isNumberWord, unitOf } from "./numbers";
import { COMMAND_WORDS, findProducts, readAtoms, type Atom } from "./parser";
import type { Product, Variant } from "./types";

/** clear: a price was talked about ("bele", "kg ge", "eshtu"), not only an item with a number */
export type ItemsCommand =
  | { type: "setPrice"; product: Product; variant?: Variant; price: number; needsSize: boolean; clear: boolean }
  | { type: "ask"; product: Product; clear: boolean }
  | { type: "new"; draft: Product }
  | { type: "scan" };

const k = (w: string) => keyWords(w).join("");
const set = (...ws: string[]) => new Set(ws.map(k));

const NEW = set("hosa", "ಹೊಸ", "new", "add", "serisi", "ಸೇರಿಸಿ");
const THING = set("product", "ಪ್ರಾಡಕ್ಟ್", "saamaanu", "ಸಾಮಾನು", "saman", "item", "vastu", "ವಸ್ತು", "aitam", "ಐಟಂ");
const ASK = set("eshtu", "ಎಷ್ಟು", "yestu", "how", "what", "heli", "ಹೇಳಿ");
const SCAN = set("scan", "ಸ್ಕ್ಯಾನ್", "barcode", "ಬಾರ್ಕೋಡ್", "barcod");
const PER = set("ge", "ಗೆ", "per", "ki", "ku");
const PRICE = set("bele", "ಬೆಲೆ", "rate", "ರೇಟ್", "ರೇಟು", "price", "ಪ್ರೈಸ್", "dara", "ದರ");

/** Words of the sentence, each remembering the original spoken token (for names). */
function tokens(text: string): { key: string; orig: string }[] {
  const out: { key: string; orig: string }[] = [];
  for (const orig of text.trim().split(/\s+/)) for (const key of keyWords(orig)) out.push({ key, orig });
  return out;
}

const sizeOf = (a?: Atom) =>
  a && (a.unit === "g" || a.unit === "ml" ? a.value : a.unit === "kg" || a.unit === "l" ? a.value * 1000 : undefined);

function priceAtom(atoms: Atom[], exclude?: Atom): Atom | undefined {
  return atoms.find((a) => a.unit === "rs") ?? [...atoms].reverse().find((a) => a !== exclude && !a.unit);
}

export interface PriceSpeech {
  price?: number;
  /** pack size in g or ml ("ainooru gram" → 500, "ondu kg" → 1000) */
  size?: number;
  /** loose items: what the price is per ("… kg", "… litre") */
  perUnit?: "kg" | "litre";
  /** "sari", "save", "haudu", "ok" */
  save: boolean;
  /** "beda", "back", "cancel" */
  back: boolean;
}

const SAVE = set("save", "ಸೇವ್", "sari", "ಸರಿ", "ok", "okay", "haudu", "ಹೌದು", "aaytu", "ಆಯ್ತು", "done", "haan");
const BACK = set("beda", "ಬೇಡ", "back", "cancel", "hinde", "ಹಿಂದೆ", "illa", "ಇಲ್ಲ");

/**
 * The price step of adding an item:
 *   "nalavattaidu"                → ₹45
 *   "45 per kg" / "kg ge 45"      → ₹45 per kg
 *   "ainooru gram eppattu"        → the 500 g pack costs ₹70
 *   "nooru rupayi, sari"          → ₹100 and save
 */
export function readPriceSpeech(text: string): PriceSpeech {
  const words = keyWords(text);
  const has = (s: Set<string>) => words.some((w) => s.has(w));
  const atoms = readAtoms(words.filter((w) => !PER.has(w)));
  let sizeAtom = atoms.find((a) => a.unit === "g" || a.unit === "ml" || a.unit === "kg" || a.unit === "l");
  let price = atoms.find((a) => a.unit === "rs") ?? [...atoms].reverse().find((a) => a !== sizeAtom && !a.unit);
  // "45 kg" with no other number: 45 is the price per kg, not 45 kilos
  if (!price && sizeAtom && (sizeAtom.unit === "kg" || sizeAtom.unit === "l") && sizeAtom.value >= 10) {
    price = { value: sizeAtom.value };
    sizeAtom = { value: 1, unit: sizeAtom.unit };
  }
  const out: PriceSpeech = { save: has(SAVE), back: has(BACK) && !price };
  if (price && price.value > 0) out.price = price.value;
  if (sizeAtom) {
    out.size = sizeOf(sizeAtom);
    if (sizeAtom.unit === "kg" || sizeAtom.unit === "g") out.perUnit = "kg";
    else out.perUnit = "litre";
  }
  return out;
}

export function parseItemsCommand(text: string, catalog: Product[]): ItemsCommand | null {
  const toks = tokens(text);
  const words = toks.map((t) => t.key);
  if (!words.length) return null;
  const has = (s: Set<string>) => words.some((w) => s.has(w));

  if (has(SCAN)) return { type: "scan" };

  if (has(NEW)) {
    let i = words.findIndex((w) => THING.has(w));
    if (i < 0) i = words.findIndex((w) => NEW.has(w));
    const nameToks: string[] = [];
    let j = i + 1;
    for (; j < words.length; j++) {
      const w = words[j];
      if (isNumberWord(w) || unitOf(w) || COMMAND_WORDS.has(w) || PER.has(w)) break;
      if (nameToks[nameToks.length - 1] !== toks[j].orig) nameToks.push(toks[j].orig);
    }
    if (!nameToks.length) return null;
    const spoken = nameToks.join(" ");
    const atoms = readAtoms(words.slice(j).filter((w) => !PER.has(w)));
    const sizeAtom = atoms.find((a) => sizeOf(a) !== undefined);
    const price = priceAtom(atoms, sizeAtom)?.value ?? 0;
    const packetWord = atoms.some((a) => a.unit === "packet" || a.unit === "piece");
    const id = Math.random().toString(36).slice(2, 10);
    const latin = transliterate(spoken).replace(/\b\w/g, (c) => c.toUpperCase());
    const base = hasKannada(spoken) ? { kn: spoken, name: latin } : { kn: "", name: latin };

    let draft: Product;
    const s = sizeOf(sizeAtom);
    if (sizeAtom && s !== undefined && (sizeAtom.unit === "g" || sizeAtom.unit === "ml" || sizeAtom.value !== 1 || packetWord)) {
      const unitLabel = sizeAtom.unit === "g" ? "g" : sizeAtom.unit === "ml" ? "ml" : sizeAtom.unit === "kg" ? "kg" : "litre";
      draft = {
        id, ...base, aliases: [spoken], type: "packed",
        variants: [{ id: `${id}-0`, label: `${sizeAtom.value} ${unitLabel}`, size: s, price }],
      };
    } else if (packetWord) {
      draft = { id, ...base, aliases: [spoken], type: "packed", variants: [{ id: `${id}-0`, label: "1 pack", size: 0, price }] };
    } else {
      draft = { id, ...base, aliases: [spoken], type: "loose", unit: sizeAtom?.unit === "l" ? "litre" : "kg", price };
    }
    return { type: "new", draft };
  }

  const matches = findProducts(words, catalog);
  if (!matches.length) return null;
  const m = matches[0];
  const free = words.filter((_, i) => i < m.start || i >= m.start + m.len).filter((w) => !PER.has(w));
  if (has(ASK)) return { type: "ask", product: m.product, clear: true };

  const atoms = readAtoms(free);
  const sizeAtom = atoms.find((a) => sizeOf(a) !== undefined && a.unit !== undefined);
  const p = priceAtom(atoms, sizeAtom);
  if (!p) return { type: "ask", product: m.product, clear: false };
  // the price word stands outside the item's own name ("togari bele" is the dal)
  const rest = words.filter((_, i) => i < m.start || i >= m.start + m.len);
  const clear = rest.some((w, i) => PRICE.has(w) || (PER.has(w) && Boolean(unitOf(rest[i - 1] ?? "") || unitOf(rest[i + 1] ?? ""))));

  let variant: Variant | undefined;
  let needsSize = false;
  if (m.product.type === "packed") {
    const vs = m.product.variants ?? [];
    const s = sizeOf(sizeAtom);
    variant = s !== undefined ? vs.find((v) => v.size === s) : vs.length === 1 ? vs[0] : undefined;
    needsSize = !variant;
  }
  return { type: "setPrice", product: m.product, variant, price: p.value, needsSize, clear };
}
