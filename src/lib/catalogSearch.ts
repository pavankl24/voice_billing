// Finds items by a spoken or typed name — Kannada script, Kanglish, English or
// Hindi — in the shop's own list and in the common-items list (for suggestions).
// One small interface, searchCatalog(query, limit), so the engine can be swapped
// for a server search later if the list grows to many thousands.
import { MASTER_CATALOG, type CatalogItem } from "../data/masterCatalog";
import { keyWords, similarity } from "./kannada";
import { isNumberWord, unitOf } from "./numbers";
import type { Product } from "./types";

// Words that are not part of a name: "hosa product …", "… beku", "… add maadi"
const FILLER = new Set(
  [
    "beku", "bekku", "ಬೇಕು", "kodi", "kodu", "ಕೊಡಿ", "haaki", "haku", "ಹಾಕಿ", "serisi", "ಸೇರಿಸಿ", "add", "maadi", "ಮಾಡಿ",
    "hosa", "ಹೊಸ", "new", "product", "ಪ್ರಾಡಕ್ಟ್", "item", "ಐಟಂ", "saamaanu", "ಸಾಮಾನು", "saman", "please", "dena", "chahiye",
    "per", "ge", "ಗೆ", "ka", "ki", "naa", "the", "a",
  ].flatMap(keyWords),
);

/** Sound key with e/i and o/u merged: speech recognisers mix them up ("akkee", "akki"). */
const loose = (w: string) => w.replace(/e/g, "i").replace(/o/g, "u");

/** The name words of a query, without numbers, units and filler. */
export function nameWords(query: string): string[] {
  return keyWords(query).filter((w) => !isNumberWord(w) && !unitOf(w) && !FILLER.has(w));
}

/**
 * Some number words are also parts of names: "ಕಾಳು" (kaalu = grain, and ¼),
 * "ondu". Try the words both ways: without any number words, and keeping them.
 */
function queryForms(query: string): string[][] {
  const strict = nameWords(query);
  const kept = keyWords(query).filter((w) => !/^\d/.test(w) && !unitOf(w) && !FILLER.has(w));
  return kept.join(" ") === strict.join(" ") ? [strict] : [strict, kept].filter((q) => q.length > 0);
}

/** 0..1: how well the spoken words match one name. */
export function scoreName(q: string[], n: string[]): number {
  if (!q.length || !n.length) return 0;
  const qj = q.join(""), nj = n.join("");
  if (qj === nj) return 1;
  let s = Math.max(similarity(qj, nj), similarity(loose(qj), loose(nj)) - 0.02);
  // the start of the name: "togari" → "togari bele"
  if (qj.length >= 3 && nj.startsWith(qj)) s = Math.max(s, 0.8 + (0.15 * qj.length) / nj.length);
  // every spoken word matches a word of the name, in any order
  const per = q.map((w) => Math.max(...n.map((x) => Math.max(similarity(w, x), similarity(loose(w), loose(x)) - 0.02))));
  const avg = per.reduce((a, b) => a + b, 0) / per.length;
  const cover = Math.min(1, qj.length / nj.length);
  s = Math.max(s, avg * (0.72 + 0.25 * cover));
  // the whole name said inside a longer phrase: "ondu surf excel kodi"
  if (nj.length >= 4 && qj.includes(nj)) s = Math.max(s, 0.9);
  // short names (≤ 4 letters) only count when they sound the same, so "maga" ≠ "maggi"
  const same = qj === nj || loose(qj) === loose(nj) || q.some((w) => loose(w) === loose(nj));
  if (nj.length <= 4 && !same) s = Math.min(s, 0.55);
  return Math.min(1, s);
}

const keyCache = new WeakMap<object, string[][]>();
function keysOf(obj: object, names: string[]): string[][] {
  let k = keyCache.get(obj);
  if (!k) {
    k = names.filter(Boolean).map(keyWords).filter((x) => x.length > 0);
    keyCache.set(obj, k);
  }
  return k;
}
const itemKeys = (c: CatalogItem) => keysOf(c, [c.en, c.kn, c.knLatin, c.hi, ...c.aliases]);
const productKeys = (p: Product) => keysOf(p, [p.name, p.kn, ...p.aliases]);
const best = (qs: string[][], keys: string[][]) => Math.max(0, ...qs.flatMap((q) => keys.map((k) => scoreName(q, k))));

export interface Hit<T> {
  item: T;
  score: number;
}

const MIN = 0.6;

/** Suggestions from the common-items list, best first (score 0..1). */
export function searchCatalog(query: string, limit = 5, skip?: (c: CatalogItem) => boolean): Hit<CatalogItem>[] {
  const q = queryForms(query);
  if (!q.length) return [];
  return MASTER_CATALOG.filter((c) => !skip?.(c))
    .map((item) => ({ item, score: best(q, itemKeys(item)) }))
    .filter((h) => h.score >= MIN)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * The same matching over any list of common items (a shop-type pack, for the
 * starter-pack picker and "add while billing"), best first.
 */
export function searchItems<T extends CatalogItem>(
  query: string,
  items: readonly T[],
  { limit = 20, min = MIN, skip }: { limit?: number; min?: number; skip?: (c: T) => boolean } = {},
): Hit<T>[] {
  const q = queryForms(query);
  if (!q.length) return [];
  return items
    .filter((c) => !skip?.(c))
    .map((item) => ({ item, score: best(q, itemKeys(item)) }))
    .filter((h) => h.score >= min)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Items already in this shop's list that sound like the query. Stricter than
 * suggestions: "already in your shop" must not show onion for "bellulli".
 */
export function searchShop(query: string, products: Product[], limit = 3): Hit<Product>[] {
  const q = queryForms(query);
  if (!q.length) return [];
  return products
    .map((item) => ({ item, score: best(q, productKeys(item)) }))
    .filter((h) => h.score >= 0.78)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Is this common item already in the shop (added from the list, or the same name)? */
export function inShop(c: CatalogItem, products: Product[]): boolean {
  const names = new Set([c.en, c.kn].map((x) => keyWords(x).join("")));
  return products.some(
    (p) => p.catalogId === c.id || names.has(keyWords(p.kn).join("")) || names.has(keyWords(p.name).join("")),
  );
}

/**
 * The spoken name as said, without filler, units and amounts, for "Create new":
 * "hosa product kadle beeja nooru rupayi" → "kadle beeja".
 */
export function spokenName(text: string): string {
  const toks = text.trim().split(/\s+/).filter(Boolean);
  const keys = toks.map((t) => keyWords(t));
  return toks
    .filter((_, i) => {
      const k = keys[i];
      if (!k.length || k.some((w) => FILLER.has(w) || unitOf(w) || /^\d/.test(w))) return false;
      // number words are amounts ("ondu", "nooru") — except "ಕಾಳು" (grain), which
      // sounds like kaalu (¼) but ends many names: "hesaru kaalu", "avare kaalu"
      if (!k.every(isNumberWord)) return true;
      return i > 0 && k.join("") === "kalu";
    })
    .join(" ");
}

/** "500 g" → 500, "1 kg" → 1000, "1 l" → 1000, "200 ml" → 200, "1 pack" → 0 */
export function sizeFromLabel(label: string): number {
  const m = label.trim().toLowerCase().match(/^([\d.]+)\s*(kg|g|l|ml|ltr|litre)\b/);
  if (!m) return 0;
  const v = parseFloat(m[1]);
  return m[2] === "kg" || m[2] === "l" || m[2] === "ltr" || m[2] === "litre" ? v * 1000 : v;
}
