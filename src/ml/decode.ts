// Turns the model's word tags into bill actions, using the app's own number,
// unit and item code for the values. The model decides the STRUCTURE: which
// words are an item, which amount belongs to which item (any word order), what
// is an old amount being corrected, what is a remove word, and what is talk.
import { isFullWord, isNumberWord, isSquareWord, readNumber, SIZE_UNITS, unitOf } from "../lib/numbers";
import { buildItem, findProducts, fuzzyProducts, MAADI, MORE, parcelCommand, readAtoms, type Action } from "../lib/parser";
import type { Product } from "../lib/types";
import { tokenize, type Tag } from "./features";
import type { Tagged } from "./nlu";

export interface Decoded {
  actions: Action[];
  /** the sentence is shop talk, not billing */
  talk: boolean;
  /** lowest probability among the words that matter (items, amounts, remove words) */
  confidence: number;
  /** item names the model found but the shop's list doesn't have */
  unknownItems: string[];
  /** … with the amount said for them, as words of the sentence ("ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ"): not on the bill, tell the shopkeeper */
  missed: string[];
}

const CHANGE_CUE = new Set([
  ...["beda", "ಬೇಡ", "bedi", "alla", "ಅಲ್ಲ", "illa", "ಇಲ್ಲ", "byaada", "ಬ್ಯಾಡ", "nahi", "saaku", "ಸಾಕು", "saku"].flatMap((w) => tokenize(w)),
  ...["kodi", "ಕೊಡಿ", "kodri", "ಕೊಡ್ರಿ", "kodu", "ಕೊಡು", "haaki", "ಹಾಕಿ", "haakri", "beku", "ಬೇಕು", "dena", "dedo", "karo"].flatMap((w) => tokenize(w)),
]);

/** The shopkeeper asking ("1 kg ಕೊಡ್ಲಾ?", "ಅರ್ಧ kg ಸಾಕಾ?", "ಬೇಕಾ?"): not a change to the bill. */
const QUESTION = new Set(["kodla", "ಕೊಡ್ಲಾ", "kodlaa", "beka", "ಬೇಕಾ", "saaka", "ಸಾಕಾ", "ideya", "ಇದೆಯಾ", "eshtu", "ಎಷ್ಟು"].flatMap((w) => tokenize(w)));

interface ItemSpan { start: number; end: number; amount: number[]; old: number[]; remove: boolean; /** size words inside the name ("ಫಿನೋಲೆಕ್ಸ್ [ಒಂದೂವರೆ ಎಂಎಂ] ವೈರ್") */ inner?: number[] }

/** words that make up a size: numbers, "inch", "mm", "sq", "watt", "amp" */
const sizeWord = (w: string) => isNumberWord(w) || isSquareWord(w) || Boolean(unitOf(w) && SIZE_UNITS.has(unitOf(w)!));

/**
 * What the app knows for certain corrects what the model read. The model has never seen this shop's
 * list, and only feels where a number ends:
 *  - a name on the list is one item, all of it: "ಮೈಸೂರು ಪಾಕ್", "chicken 65";
 *  - a number is one amount, all of it, with its unit: "ನೂರಾ ಐವತ್ತು ಗ್ರಾಂ", "ten rupees".
 */
function withKnowledge(tokens: string[], read: Tag[], catalog: Product[]): Tag[] {
  const tags = [...read];
  const names = findProducts(tokens, catalog).filter((m) => m.score >= 0.95);
  const named = new Set<number>();
  for (const m of names) {
    const span = Array.from({ length: m.len }, (_, j) => m.start + j);
    // only talked about; or one word the model already has right ("ಆರು ಮೊಟ್ಟೆ": eggs, though "ಮೂಟೆ" is a sack)
    if (!span.some((i) => tags[i] === "IB" || tags[i] === "II")) continue;
    span.forEach((i, j) => {
      tags[i] = j ? "II" : "IB";
      named.add(i);
    });
    if (tags[m.start + m.len] === "II") tags[m.start + m.len] = "IB";
  }
  const isAmount = (g: Tag) => g === "QN" || g === "QP" || g === "ON" || g === "OP";
  for (let i = 0; i < tokens.length; i++) {
    const n = named.has(i) ? null : readNumber(tokens, i);
    if (!n) continue;
    let end = i + n.len;
    if (unitOf(tokens[end] ?? "")) end++;
    const span = Array.from({ length: end - i }, (_, j) => i + j).filter((k) => !named.has(k));
    const said = span.map((k) => tags[k]).find(isAmount);
    if (said && new Set(span.map((k) => tags[k]).filter(isAmount)).size === 1) span.forEach((k) => (tags[k] = said));
    i = end - 1;
  }
  return tags;
}

/**
 * A plain list said in one way all through: every amount goes the same way. "ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ ಒಂದು ಕೆಜಿ …"
 * begins with an item and ends with an amount, so each amount is the item's before it, however long the
 * list; begun with an amount and ended with an item, the item's after it. (Only when they take turns.)
 */
function oneWay(tags: Tag[]): Tag[] {
  const turns: ("I" | "Q")[] = [];
  let prev = "";
  for (const g of tags) {
    const kind = g === "IB" ? "I" : g === "II" ? "II" : g === "QN" || g === "QP" ? "Q" : g === "O" ? "O" : "x";
    if (kind === "x") return tags; // corrections and removals point where they point
    if (kind === "I" || (kind === "Q" && prev !== "Q")) turns.push(kind);
    prev = kind;
  }
  if (turns.length < 4 || turns.length % 2 || turns.some((k, i) => i > 0 && k === turns[i - 1])) return tags;
  const way: Tag = turns[0] === "I" ? "QP" : "QN";
  return tags.map((g) => (g === "QN" || g === "QP" ? way : g));
}

export function decode(t: Tagged, catalog: Product[]): Decoded {
  const { tokens, probs } = t;
  const tags = oneWay(withKnowledge(tokens, t.tags, catalog));
  const talk = t.talk >= 0.5;
  const important = tags.map((g, i) => (g === "O" ? 1 : probs[i]));
  const confidence = Math.min(Math.max(t.talk, 1 - t.talk), ...important);
  if (talk) return { actions: [], talk, confidence, unknownItems: [], missed: [] };

  // item spans
  const items: ItemSpan[] = [];
  tags.forEach((g, i) => {
    if (g === "IB" || (g === "II" && (i === 0 || (tags[i - 1] !== "IB" && tags[i - 1] !== "II")))) {
      items.push({ start: i, end: i + 1, amount: [], old: [], remove: false });
    } else if (g === "II") items[items.length - 1].end = i + 1;
  });

  // Two names side by side that are ONE dish ("ವಡೆ ಸಾಂಬಾರ್" = sambar vada, "ಇಡ್ಲಿ ವಡೆ"):
  // the longest name wins, like the rules.
  for (let k = items.length - 2; k >= 0; k--) {
    const [a, b] = [items[k], items[k + 1]];
    if (a.end !== b.start) continue;
    const words = tokens.slice(a.start, b.end);
    const whole = findProducts(words, catalog).find((m) => m.start === 0 && m.len === words.length && m.score >= 0.88);
    if (!whole) continue;
    a.end = b.end;
    items.splice(k + 1, 1);
  }
  // A name split by a size ("ಫಿನೋಲೆಕ್ಸ್ ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್" = Finolex wire, 1.5 mm): one item, the size its amount
  for (let k = items.length - 2; k >= 0; k--) {
    const [a, b] = [items[k], items[k + 1]];
    const between = tokens.slice(a.end, b.start);
    if (!between.length || between.length > 4 || !between.every(sizeWord) || !between.some((w) => unitOf(w))) continue;
    if (!tags.slice(a.end, b.start).every((g) => g === "QN" || g === "QP")) continue;
    const words = [...tokens.slice(a.start, a.end), ...tokens.slice(b.start, b.end)];
    const whole = findProducts(words, catalog).find((m) => m.start === 0 && m.len === words.length && m.score >= 0.88);
    if (!whole) continue;
    a.inner = [...(a.inner ?? []), ...between.map((_, j) => a.end + j), ...(b.inner ?? [])];
    a.end = b.end;
    items.splice(k + 1, 1);
  }
  const inner = new Set(items.flatMap((s) => s.inner ?? []));

  // attach amounts / old amounts / remove words to the next or previous item
  const orphan: number[] = [];
  const refused: number[] = []; // "2 kg ಬೇಡ, 3 kg ಮಾಡಿ": the 2 kg
  const off: number[] = []; // "take it off" words
  tags.forEach((g, i) => {
    if (g === "O" || g === "IB" || g === "II") return;
    if (inner.has(i)) {
      items.find((s) => s.inner?.includes(i))!.amount.push(i);
      return;
    }
    if (g === "RN" || g === "RP") off.push(i);
    const next = g.endsWith("N");
    const target = next ? items.find((s) => s.start > i) : [...items].reverse().find((s) => s.end <= i);
    if (!target) {
      if (g === "QN" || g === "QP") orphan.push(i);
      else if (g === "ON" || g === "OP") refused.push(i);
      return;
    }
    if (g === "QN" || g === "QP") target.amount.push(i);
    else if (g === "ON" || g === "OP") target.old.push(i);
    else target.remove = true;
  });

  const actions: Action[] = [];
  const unknownItems: string[] = [];
  const missed: string[] = [];
  // "parcel maadi" is about the parcel, not a change of amount
  const saysMaadi = tokens.some((w) => MAADI.has(w)) && parcelCommand(tokens).on === undefined;
  for (const s of items) {
    // the name's own words (a size inside the name is an amount)
    const at = Array.from({ length: s.end - s.start }, (_, j) => s.start + j).filter((i) => !s.inner?.includes(i));
    const words = at.map((i) => tokens[i]);
    let m = findProducts(words, catalog).sort((a, b) => b.len - a.len || b.score - a.score)[0];
    let fuzzy = false;
    if (!m && s.amount.length) {
      // a half-heard name the model still read as an item ("ಮೊಟ್ಟಿ ಆರು"): a yellow guess
      const near = fuzzyProducts([...words, tokens[s.amount[0]]], catalog, words.map(() => false).concat(true))[0];
      if (near && near.start === 0 && near.len === words.length) {
        m = near;
        fuzzy = true;
      }
    }
    if (!m) {
      unknownItems.push(words.join(" "));
      if (!s.remove && s.amount.some((i) => isNumberWord(tokens[i]))) missed.push([...at, ...s.amount].sort((x, y) => x - y).map((i) => tokens[i]).join(" "));
      continue;
    }
    if (s.remove) {
      // "ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ತೆಗಿ": two kilos of it
      const some = readAtoms([...s.old, ...s.amount].sort((x, y) => x - y).map((i) => tokens[i])).filter((a) => !a.guess && a.unit !== "rs");
      actions.push({ type: "remove", product: m.product, heard: words.slice(m.start, m.start + m.len).join(" "), ...(some.length === 1 ? { atoms: some } : {}) });
      continue;
    }
    // an amount word the model read as part of the name ("ಹಾಫ್ ಮೀಲ್ಸ್" as one item): still the amount
    const inName = words.flatMap((w, j) => (j < m.start || j >= m.start + m.len) && (isNumberWord(w) || unitOf(w) || isFullWord(w)) ? [at[j]] : []);
    const amount = [...s.amount, ...inName].sort((x, y) => x - y);
    const built = buildItem(m.product, readAtoms(amount.map((i) => tokens[i])), words.slice(m.start, m.start + m.len).join(" "), m.score);
    const item = fuzzy ? { ...built, sure: false, fuzzy: true } : built;
    // "ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಬೇಡ": an amount refused and no new one: that much comes off, never "make it 1"
    if (s.old.length && !amount.length) {
      const refused = readAtoms(s.old.map((i) => tokens[i])).filter((a) => !a.guess && a.unit !== "rs");
      actions.push({ type: "remove", product: m.product, heard: item.heard, ...(refused.length === 1 ? { atoms: refused } : {}) });
      continue;
    }
    // "akki eradu kg beda, mooru kg maadi" (old amount) or "haalu mooru maadi" → change, not add
    if (s.old.length || (saysMaadi && items.length === 1 && amount.length)) actions.push({ type: "setQty", item });
    else actions.push({ type: "add", item });
  }
  // No item named, and words that take off ("ಎರಡು ಕೆಜಿ ತೆಗ್ದಾಕು", "ಅದನ್ನ ತೆಗೆದ್ಬಿಡು"): the last line, or that much of it.
  if (!items.length && off.length) {
    const some = readAtoms([...refused, ...orphan].sort((x, y) => x - y).map((i) => tokens[i])).filter((a) => !a.guess);
    if (some.length <= 1 && some[0]?.unit !== "rs") actions.push({ type: "removeLast", atoms: some });
    return { actions, talk, confidence, unknownItems, missed };
  }
  // "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು" — no item named: the new amount is for the last line (or the
  // item just talked about). Needs a real amount: "ಹೊಸ ಬಾಟ್ಲಿ ಕೊಡ್ತೀನಿ" must not change anything.
  // And a bare number in chat ("ಅಣ್ಣ 150") is not a correction: it needs a unit, or a
  // word that asks for a change or gives ("maadi", "beda", "alla", "saaku", "kodi").
  const cue = (orphan.some((i) => unitOf(tokens[i])) || tokens.some((w) => CHANGE_CUE.has(w) || MAADI.has(w))) && !tokens.some((w) => QUESTION.has(w));
  // "ಇನ್ನು ಹತ್ತು ರೂಪಾಯಿ ಕೊಡಿ" asks the customer for ten rupees more
  const asksMoney = tokens.some((w) => MORE.has(w)) && orphan.some((i) => unitOf(tokens[i]) === "rs");
  if (!items.length && cue && !asksMoney && orphan.some((i) => isNumberWord(tokens[i]))) actions.push({ type: "setLastQty", atoms: readAtoms(orphan.map((i) => tokens[i])) });

  return { actions, talk, confidence, unknownItems, missed };
}
