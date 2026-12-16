// Turns the model's word tags into bill actions, using the app's own number,
// unit and item code for the values. The model decides the STRUCTURE: which
// words are an item, which amount belongs to which item (any word order), what
// is an old amount being corrected, what is a remove word, and what is talk.
import { isNumberWord } from "../lib/numbers";
import { buildItem, findProducts, MAADI, readAtoms, type Action } from "../lib/parser";
import type { Product } from "../lib/types";
import type { Tagged } from "./nlu";

export interface Decoded {
  actions: Action[];
  /** the sentence is shop talk, not billing */
  talk: boolean;
  /** lowest probability among the words that matter (items, amounts, remove words) */
  confidence: number;
  /** item names the model found but the shop's list doesn't have */
  unknownItems: string[];
}

interface ItemSpan { start: number; end: number; amount: number[]; old: number[]; remove: boolean }

export function decode(t: Tagged, catalog: Product[]): Decoded {
  const { tokens, tags, probs } = t;
  const talk = t.talk >= 0.5;
  const important = tags.map((g, i) => (g === "O" ? 1 : probs[i]));
  const confidence = Math.min(Math.max(t.talk, 1 - t.talk), ...important);
  if (talk) return { actions: [], talk, confidence, unknownItems: [] };

  // item spans
  const items: ItemSpan[] = [];
  tags.forEach((g, i) => {
    if (g === "IB" || (g === "II" && (i === 0 || (tags[i - 1] !== "IB" && tags[i - 1] !== "II")))) {
      items.push({ start: i, end: i + 1, amount: [], old: [], remove: false });
    } else if (g === "II") items[items.length - 1].end = i + 1;
  });

  // attach amounts / old amounts / remove words to the next or previous item
  const orphan: number[] = [];
  tags.forEach((g, i) => {
    if (g === "O" || g === "IB" || g === "II") return;
    const next = g.endsWith("N");
    const target = next ? items.find((s) => s.start > i) : [...items].reverse().find((s) => s.end <= i);
    if (!target) {
      if (g === "QN" || g === "QP") orphan.push(i);
      return;
    }
    if (g === "QN" || g === "QP") target.amount.push(i);
    else if (g === "ON" || g === "OP") target.old.push(i);
    else target.remove = true;
  });

  const actions: Action[] = [];
  const unknownItems: string[] = [];
  const saysMaadi = tokens.some((w) => MAADI.has(w));
  for (const s of items) {
    const words = tokens.slice(s.start, s.end);
    const m = findProducts(words, catalog).sort((a, b) => b.len - a.len || b.score - a.score)[0];
    if (!m) {
      unknownItems.push(words.join(" "));
      continue;
    }
    if (s.remove) {
      actions.push({ type: "remove", product: m.product });
      continue;
    }
    const item = buildItem(m.product, readAtoms(s.amount.map((i) => tokens[i])), words.join(" "), m.score);
    // "akki eradu kg beda, mooru kg maadi" (old amount) or "haalu mooru maadi" → change, not add
    if (s.old.length || (saysMaadi && items.length === 1 && s.amount.length)) actions.push({ type: "setQty", item });
    else actions.push({ type: "add", item });
  }
  // "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು" — no item named: the new amount is for the last line (or the
  // item just talked about). Needs a real amount: "ಹೊಸ ಬಾಟ್ಲಿ ಕೊಡ್ತೀನಿ" must not change anything.
  if (!items.length && orphan.some((i) => isNumberWord(tokens[i]))) actions.push({ type: "setLastQty", atoms: readAtoms(orphan.map((i) => tokens[i])) });

  return { actions, talk, confidence, unknownItems };
}
