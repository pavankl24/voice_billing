// One place that understands a spoken sentence: the trained model when it is
// loaded and sure of itself, the hand-written rules otherwise. Commands the
// model is not trained for (total, hold, cancel, price changes, parcel)
// always come from the rules; so do "more / less" changes ("ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ").
import { asSaid, findProducts, isBillingWord, parseUtterance, plainWords, type Action, type ParseResult } from "../lib/parser";
import { isNumberWord, SIZE_UNITS, unitOf } from "../lib/numbers";
import type { Product } from "../lib/types";
import { decode, type Decoded } from "./decode";
import { tokenize } from "./features";
import { getModel, type Tagged } from "./nlu";

export interface Understood extends ParseResult {
  source: "model" | "rules";
  /** the model is sure this is people talking, not an order: nothing to show or report */
  talk?: boolean;
  model?: { tagged: Tagged; decoded: Decoded; version: number };
}

/**
 * The model must be at least this sure about every word that matters. (At 0.8 the
 * rules took over sentences the model got right, e.g. mixed word order at 0.75.)
 */
export const MODEL_MIN_CONFIDENCE = 0.7;

const ITEM_ACTIONS = new Set<Action["type"]>(["add", "remove", "removeLast", "setQty", "setLastQty", "changeQty", "swap"]);
/** Sure enough that it is only talk to drop what the rules found in it. */
const TALK_SURE = 0.9;

/** Same items in the same order, but only the rules found the pack or size ("ನೂರು ಸ್ಕ್ರೂ ಒಂದೂವರೆ ಇಂಚು"). */
function rulesKnowTheSize(rules: Action[], model: Action[], words: string[]): boolean {
  const items = (list: Action[]) => list.flatMap((a) => (a.type === "add" ? [a.item] : []));
  const [r, m] = [items(rules), items(model)];
  if (!r.length || r.length !== m.length || r.some((x, i) => x.product.id !== m[i].product.id)) return false;
  // sizes in the sentence ("ಐವತ್ತು ಸ್ಕ್ರೂ ಒಂದು ಇಂಚು"): the rules take them out first, so the count stays the count
  if (words.some((w) => SIZE_UNITS.has(unitOf(w)!)) && r.every((x) => x.sure)) return true;
  return m.some((x, i) => x.needsVariant && !r[i].needsVariant) && !m.some((x, i) => !x.needsVariant && r[i].needsVariant);
}

export function understand(said: string, catalog: Product[]): Understood {
  const u = read(said, catalog);
  // nothing for the bill in it, and it sounds like talk: talk (kept off the screen), not an order that wasn't understood
  return u.ignored && !u.missed?.length && (u.model?.tagged.talk ?? 0) >= 0.5 ? { ...u, talk: true } : u;
}

function read(said: string, catalog: Product[]): Understood {
  const text = plainWords(said, catalog); // "ಒಳ್ಳೆ ಸಕ್ಕರೆ": good sugar, not "no sugar"; "ನಿನ್ನೆ" is not "nine"
  const rules = parseUtterance(text, catalog);
  const m = getModel();
  if (!m) return { ...rules, actions: markVague(rules.actions, rules.words), source: "rules" };

  const tagged = m.run(text);
  const decoded = decode(tagged, catalog);
  const model = { tagged, decoded, version: m.manifest.version };

  // Rules keep: price changes, "more / less" changes and "parcel beda" (its "beda" removes nothing).
  const saysAmount = rules.words.some((w) => isNumberWord(w) || unitOf(w));
  const rulesKeep = rules.ruled || rulesKnowTheSize(rules.actions, decoded.actions, rules.words) || rules.actions.some((a) => a.type === "setPrice" || a.type === "changeQty" || (a.type === "parcel" && !a.on));
  // Only talk ("ಮೊನ್ನೆ ಸಕ್ಕರೆ ಐದು ಕೆಜಿ ತಂದಿದ್ವಲ್ಲ", "ಟಿಕೆಟ್ ಕ್ಯಾನ್ಸಲ್ ಆಯ್ತಂತೆ"): words that belong to no order say so
  // too, so a short order the model misreads ("ಒಂದು ಕಾಫಿ ಸಕ್ಕರೆ ಕಮ್ಮಿ") still goes to the rules.
  const inItems = new Set(findProducts(rules.words, catalog).flatMap((m) => rules.words.slice(m.start, m.start + m.len)));
  const chatWords = rules.words.filter((w) => !inItems.has(w) && !isBillingWord(w));
  if (tagged.talk >= TALK_SURE && chatWords.length && !rules.actions.some((a) => a.type === "start")) {
    return { actions: [], ignored: true, words: rules.words, source: "model", model, talk: true };
  }
  // … and words that all belong to an order are one, whatever the model hears ("ಸಕ್ಕರೆ ಬ್ಯಾಡ್ರಿ")
  if (decoded.talk && !chatWords.length && rules.actions.length) return { ...rules, source: "rules", model };
  if (rulesKeep) {
    return { ...rules, source: "rules", model };
  }
  // No amount said and the rules found talk ("ಸಕ್ಕರೆ ಬೆಲೆ ಕಮ್ಮಿ ಮಾಡಿ", "ಹಾಲು ಇನ್ನೂ ಬಂದಿಲ್ಲ"):
  // a name alone is not an order, whatever the model thinks.
  if (rules.ignored && !saysAmount && decoded.actions.some((a) => a.type === "add")) return { ...rules, source: "rules", model };
  const sure = decoded.confidence >= MODEL_MIN_CONFIDENCE && decoded.unknownItems.length === decoded.missed.length;
  const changesBill = decoded.actions.length > 0 || decoded.talk || decoded.missed.length > 0;
  if (!sure || !changesBill) return { ...rules, source: "rules", model };
  // A remove word right with the item ("ಮೈಸೂರು ಪಾಕ್ ಬೇಡ"): never turn it into an add.
  const removed = new Set(rules.actions.flatMap((a) => (a.type === "remove" ? [a.product.id] : [])));
  if (removed.size && decoded.actions.some((a) => a.type === "add" && removed.has(a.item.product.id))) {
    return { ...rules, source: "rules", model };
  }
  // The model hears only talk, but the rules found a sure item with an amount
  // ("ಒಂದು ಕಾಫಿ ಸಕ್ಕರೆ ಕಮ್ಮಿ": one coffee, less sugar in it): bill the item.
  // (A number is needed: "ಹಾಲಿನ ಪುಡಿ ಪ್ಯಾಕೆಟ್ ಕೂಡ ತೋರಿಸಿ" has only "packet" and stays talk.)
  const saysNumber = rules.words.some((w) => isNumberWord(w));
  if (decoded.talk && !decoded.actions.length && saysNumber && rules.actions.some((a) => a.type === "add" && a.item.sure)) {
    return { ...rules, source: "rules", model };
  }

  const commands = rules.actions.filter((a) => !ITEM_ACTIONS.has(a.type));
  const actions = [...commands.filter((a) => a.type === "start"), ...decoded.actions, ...commands.filter((a) => a.type !== "start")];
  const missed = decoded.missed.map((x) => asSaid(x.split(" "), text)).filter(Boolean);
  return { actions: markVague(actions, rules.words), ignored: actions.length === 0, words: rules.words, missed, source: "model", model };
}

const VAGUE = new Set(["swalpa", "solpa", "ಸ್ವಲ್ಪ", "konchem", "thoda"].flatMap((w) => tokenize(w)));

/** "ಸ್ವಲ್ಪ ಸಕ್ಕರೆ ಕೊಡಿ" (a little sugar) with no amount: add it, but yellow — the amount is a guess. */
function markVague(actions: Action[], words: string[]): Action[] {
  if (!words.some((w) => VAGUE.has(w)) || words.some((w) => isNumberWord(w) || unitOf(w))) return actions;
  return actions.map((a) => (a.type === "add" ? { ...a, item: { ...a.item, sure: false } } : a));
}
