// A breath in the middle of an order: "… ಹತ್ತು ಕೆಜಿ" (pause) "ಸಕ್ಕರೆ". The recogniser hands over two
// phrases; the amount left at the end of the first belongs to the item that starts the second.
import { keyWords } from "./kannada";
import { isFullWord, isNumberWord, unitOf } from "./numbers";
import { FILLER, findProducts } from "./parser";
import type { Product } from "./types";

/** The next phrase must come within this time (ms). */
export const PAUSE_MS = 6000;

const amount = (w: string) => isNumberWord(w) || Boolean(unitOf(w)) || isFullWord(w);

/** The amount left hanging at the end ("ನಿನ್ನೆ ಬಂದಿದ್ದ … ಹತ್ತು ಕೆಜಿ") and what was said before it; null when none is. */
export function hangingAmount(text: string, catalog: Product[]): { rest: string; tail: string } | null {
  const said = text.trim().split(/\s+/);
  let from = said.length;
  while (from > 0 && keyWords(said[from - 1]).every((w) => amount(w) || FILLER.has(w))) from--;
  while (from < said.length && keyWords(said[from]).every((w) => FILLER.has(w))) from++;
  const tail = keyWords(said.slice(from).join(" "));
  if (!tail.some(isNumberWord)) return null;
  const before = keyWords(said.slice(0, from).join(" "));
  // "ಅಣ್ಣ 150", "ರೂಮ್ ನಂಬರ್ 12": a bare number after talk is no amount
  if (before.some((w) => !FILLER.has(w)) && !tail.some((w) => unitOf(w))) return null;
  const items = findProducts(before, catalog);
  // "ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ": the amount is that item's, unless amounts come first in this phrase
  if (items.length && !before.slice(0, items[0].start).some(isNumberWord)) return null;
  return { rest: said.slice(0, from).join(" "), tail: said.slice(from).join(" ") };
}

/** Starts with an item that has no amount of its own: "ಸಕ್ಕರೆ", "ಸಕ್ಕರೆ ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ". */
export function startsWithItem(text: string, catalog: Product[]): boolean {
  const words = keyWords(text);
  const items = findProducts(words, catalog);
  if (!items.length || !words.slice(0, items[0].start).every((w) => FILLER.has(w))) return false;
  let amounts = 0;
  words.forEach((w, i) => {
    if (amount(w) && !amount(words[i - 1] ?? "") && !items.some((m) => i >= m.start && i < m.start + m.len)) amounts++;
  });
  return items.length > amounts;
}
