// Picking the right variant when an item is sold in sizes or more than one way:
//   hardware   "ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಎರಡು"        → the ½ inch pipe, 2 of them (the size is not the amount)
//              "two inch screw ondu box"     → the 2 inch box, 1
//              "ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್ ಹತ್ತು ಮೀಟರ್" → 1.5 sq mm wire by the metre, 10
//              "ನಾಲ್ಕು ಲೀಟರ್ ಪೇಂಟ್"          → the 4 litre tin
//              "9 ವ್ಯಾಟ್ ಬಲ್ಬ್"               → the 9 W bulb
//   vegetables "ಎರಡು ಡಜನ್ ಬಾಳೆಹಣ್ಣು"         → 2 dozen;  "ಅರ್ಧ ಕೆಜಿ ಬಾಳೆಹಣ್ಣು" → ½ kg (the "per kg" variant)
//   bakery     "ಅರ್ಧ ಕೆಜಿ ಮೈಸೂರು ಪಾಕ್"        → ½ kg;      "ಎರಡು ಮೈಸೂರು ಪಾಕ್" → 2 pieces
//   hotels     "ಎರಡು ಪೀಸ್ ಕಬಾಬ್" / "ಒಂದು ಪ್ಲೇಟ್ ಕಬಾಬ್" / "ಅರ್ಧ ಕೆಜಿ ಕಬಾಬ್"
// Variant labels say what they are: "½ inch · 6 m", "1.5 sq mm · per m", "1.5 sq mm · 90 m coil",
// "4 l", "9 W", "16 A", "per kg", "1 dozen", "1 bunch", "1 piece", "1 plate", "2 inch · box".
// Grocery packs ("500 g", "1 kg", "1 l") keep the older rules in parser.buildItem.
import type { Atom } from "./parser";
import type { CountKind } from "./numbers";
import type { Product, Variant } from "./types";

export interface LabelMeasure {
  g?: number;
  ml?: number;
  inch?: number;
  mm?: number;
  sqmm?: number;
  w?: number;
  amp?: number;
  m?: number;
  ft?: number;
  /** priced per this unit, any amount can be sold ("per kg", "per m") */
  per?: "g" | "ml" | "m" | "ft";
  /** how it is counted: a box, a coil, a bunch, a plate, a piece… */
  kind?: CountKind;
}

const FRACTION_GLYPH: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };
const UNIT_RE =
  /(per\s+)?(\d+(?:\.\d+)?)?\s*(sq\s*mm|sqmm|kg|g|ml|l|litre|ltr|inch|in|mm|w|watt|a|amp|m|metre|ft|feet|box|coil|bag|bunch|dozen|plate|cup|glass|piece|pc|packet|pack|length)\b/g;

const cache = new Map<string, LabelMeasure>();

/** What a variant label says: "½ inch · 6 m" → { inch: 0.5, m: 6 }. */
export function labelMeasure(label: string): LabelMeasure {
  let m = cache.get(label);
  if (m) return m;
  m = {};
  const s = label
    .toLowerCase()
    .replace(/(\d)\s*([½¼¾])/g, (_, d, f) => String(Number(d) + FRACTION_GLYPH[f]))
    .replace(/[½¼¾]/g, (f) => String(FRACTION_GLYPH[f]));
  for (const x of s.matchAll(UNIT_RE)) {
    const per = Boolean(x[1]);
    const n = x[2] === undefined ? 1 : parseFloat(x[2]);
    const u = x[3].replace(/\s+/g, "");
    if (x[2] === undefined && !per && !/^(box|coil|bag|bunch|dozen|plate|cup|glass|piece|pc|packet|pack|length)$/.test(u)) continue;
    switch (u) {
      case "kg": m.g = n * 1000; if (per) m.per = "g"; break;
      case "g": m.g = n; if (per) m.per = "g"; break;
      case "l": case "litre": case "ltr": m.ml = n * 1000; if (per) m.per = "ml"; break;
      case "ml": m.ml = n; if (per) m.per = "ml"; break;
      case "inch": case "in": m.inch = n; break;
      case "mm": m.mm = n; break;
      case "sqmm": m.sqmm = n; break;
      case "w": case "watt": m.w = n; break;
      case "a": case "amp": m.amp = n; break;
      case "m": case "metre": m.m = n; if (per) m.per = "m"; break;
      case "ft": case "feet": m.ft = n; if (per) m.per = "ft"; break;
      case "cup": case "glass": case "plate": m.kind = "plate"; break;
      case "pc": case "piece": m.kind = "piece"; break;
      case "pack": case "packet": m.kind = "packet"; break;
      default: m.kind = u as CountKind;
    }
  }
  cache.set(label, m);
  return m;
}

const NEW_STYLE = (m: LabelMeasure) =>
  m.inch !== undefined || m.mm !== undefined || m.sqmm !== undefined || m.w !== undefined || m.amp !== undefined ||
  m.m !== undefined || m.ft !== undefined || m.per !== undefined || (m.kind !== undefined && m.kind !== "packet");

const usesCache = new WeakMap<Product, boolean>();
/** Sold in sizes or more than one way, with labels this file understands. */
export function usesMeasures(p: Product): boolean {
  let u = usesCache.get(p);
  if (u === undefined) {
    const vs = p.variants ?? [];
    u = p.type === "packed" && vs.some((v) => NEW_STYLE(labelMeasure(v.label))) && (vs.length > 1 || vs.some((v) => labelMeasure(v.label).per));
    usesCache.set(p, u);
  }
  return u;
}

/** A variant that is a "length" of pipe: it has a fixed length and is not sold per metre. */
const isLength = (m: LabelMeasure) => (m.m !== undefined || m.ft !== undefined) && !m.per;
const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

export interface Picked {
  variant?: Variant;
  qty: number;
  needsVariant: boolean;
}

/**
 * Pick the variant from what was said. Undefined when nothing said is about a size or
 * a way of selling (the older rules decide: default variant, half/full, ask).
 */
export function pickVariant(product: Product, heard: Atom[]): Picked | undefined {
  let atoms = heard;
  if (!usesMeasures(product)) return undefined;
  if (atoms.some((a) => a.unit === "rs")) return undefined; // rupees: matched by price (parser)
  const vs = (product.variants ?? []).map((v) => ({ v, m: labelMeasure(v.label) }));
  let cands = vs;
  let said = false;
  let qty: number | undefined;
  const hasLength = vs.some((x) => x.m.m !== undefined || x.m.ft !== undefined);

  let length: { unit: "m" | "ft"; value: number } | undefined;
  for (const a of atoms) {
    if (a.unit === "m" || a.unit === "ft") length = { unit: a.unit, value: a.value };
  }

  // "ಎರಡು ಅರ್ಧ ಇಂಚು ಎಲ್ಬೋ": two of the ½ inch when the item comes in ½ inch
  let count = atoms.find((a) => !a.unit || a.unit === "packet" || a.unit === "piece" || a.unit === "dozen");
  atoms = atoms.map((a) => {
    if (!a.alt || !hasSize(product, a.unit, a.alt.size)) return a;
    if (!count) count = { value: a.alt.count };
    return { value: a.alt.size, unit: a.unit };
  });

  // sizes: inch, mm (or square mm for wire), W, A — must match exactly
  for (const a of atoms) {
    if (a.unit !== "inch" && a.unit !== "mm" && a.unit !== "sqmm" && a.unit !== "w" && a.unit !== "amp") continue;
    const dim = a.unit;
    const hit = cands.filter((x) =>
      dim === "mm" || dim === "sqmm" ? x.m.mm === a.value || x.m.sqmm === a.value : x.m[dim] === a.value,
    );
    if (!hit.length && dim === "mm" && hasLength && !vs.some((x) => x.m.mm !== undefined || x.m.sqmm !== undefined)) {
      // "10 m wire" written "10 mm" (both are "m" to the recogniser): a length
      length = { unit: "m", value: a.value };
      continue;
    }
    said = true;
    if (!hit.length) return { qty: count?.value ?? 1, needsVariant: true }; // a size the shop doesn't list: ask
    cands = hit;
  }

  // weight / volume: an exact pack (4 l tin, ½ kg cake), "per kg", or packs that add up (2 kg = 2 × 1 kg)
  const wv = atoms.find((a) => a.unit === "kg" || a.unit === "g" || a.unit === "l" || a.unit === "ml");
  if (wv) {
    const dim = wv.unit === "kg" || wv.unit === "g" ? "g" : "ml";
    const size = wv.unit === "kg" || wv.unit === "l" ? wv.value * 1000 : wv.value;
    const exact = cands.filter((x) => x.m[dim] === size && !x.m.per);
    const per = cands.filter((x) => x.m.per === dim);
    const adds = cands.filter((x) => !x.m.per && x.m[dim] && size % x.m[dim]! === 0).sort((a, b) => b.m[dim]! - a.m[dim]!);
    said = true;
    if (exact.length) cands = exact;
    else if (per.length) {
      cands = per;
      qty = size / per[0].m[dim]!;
    } else if (adds.length) {
      cands = [adds[0]]; // the biggest pack that adds up: 2 kg cake = 2 × 1 kg
      qty = (size / adds[0].m[dim]!) * (count?.value ?? 1);
    } else return { qty: count?.value ?? 1, needsVariant: true };
  }

  // length: a pipe length ("6 m"), or by the metre / foot
  if (length && hasLength) {
    said = true;
    const exact = cands.filter((x) => isLength(x.m) && (length.unit === "m" ? x.m.m === length.value : x.m.ft === length.value));
    const perSame = cands.filter((x) => x.m.per === length.unit);
    const perOther = cands.filter((x) => x.m.per === "m" || x.m.per === "ft");
    if (exact.length) cands = exact;
    else if (perSame.length) {
      cands = perSame;
      qty = length.value;
    } else if (perOther.length) {
      cands = perOther;
      qty = round(perOther[0].m.per === "m" ? length.value * 0.3048 : length.value / 0.3048, 2);
    } else return { qty: count?.value ?? 1, needsVariant: true };
  }

  // how it is counted: box, coil, bag, bunch, dozen, plate, piece, length
  const kind = count?.kind;
  if (kind && kind !== "packet") {
    const k = kind === "length" ? cands.filter((x) => isLength(x.m)) : cands.filter((x) => x.m.kind === kind);
    if (k.length) {
      cands = k;
      said = true;
    }
  } else if (kind === "packet") {
    const k = cands.filter((x) => x.m.kind === "packet");
    if (k.length && k.length < cands.length) {
      cands = k;
      said = true;
    }
  }
  if (!said) return undefined;

  let chosen = cands.length === 1 ? cands[0] : undefined;
  if (!chosen) chosen = cands.find((x) => x.v.id === product.defaultVariantId);
  if (!chosen) {
    // the plain one: not "per", no box/coil/bag ("2 inch" over "2 inch · box")
    const plain = cands.filter((x) => !x.m.per && (!x.m.kind || x.m.kind === "piece") && !isLength(x.m));
    if (plain.length === 1) chosen = plain[0];
  }
  if (qty === undefined) {
    qty = count?.value ?? 1;
    if (count?.unit === "dozen" && chosen?.m.kind !== "dozen") qty *= 12;
  }
  if (!chosen) return { qty: round(qty), needsVariant: true };
  return { variant: chosen.v, qty: round(qty), needsVariant: false };
}

/** The item comes in this size ("½ inch", "1.5 sq mm", "9 W", "16 A"). */
export function hasSize(p: Product, unit: string | undefined, value: number): boolean {
  return (p.variants ?? []).some((v) => {
    const m = labelMeasure(v.label);
    if (unit === "mm" || unit === "sqmm") return m.mm === value || m.sqmm === value;
    if (unit === "inch" || unit === "w" || unit === "amp") return m[unit] === value;
    return false;
  });
}
