// One place that understands a spoken sentence: the trained model when it is
// loaded and sure of itself, the hand-written rules otherwise. Commands the
// model is not trained for (total, hold, cancel, price changes, parcel)
// always come from the rules; so do "more / less" changes ("ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ").
import { parseUtterance, type Action, type ParseResult } from "../lib/parser";
import { isNumberWord, unitOf } from "../lib/numbers";
import type { Product } from "../lib/types";
import { decode, type Decoded } from "./decode";
import { tokenize } from "./features";
import { getModel, type Tagged } from "./nlu";

export interface Understood extends ParseResult {
  source: "model" | "rules";
  model?: { tagged: Tagged; decoded: Decoded; version: number };
}

/**
 * The model must be at least this sure about every word that matters. (At 0.8 the
 * rules took over sentences the model got right, e.g. mixed word order at 0.75.)
 */
export const MODEL_MIN_CONFIDENCE = 0.7;

const ITEM_ACTIONS = new Set<Action["type"]>(["add", "remove", "setQty", "setLastQty", "changeQty"]);

export function understand(text: string, catalog: Product[]): Understood {
  const rules = parseUtterance(text, catalog);
  const m = getModel();
  if (!m) return { ...rules, actions: markVague(rules.actions, rules.words), source: "rules" };

  const tagged = m.run(text);
  const decoded = decode(tagged, catalog);
  const model = { tagged, decoded, version: m.manifest.version };

  // Rules keep: price changes, "more / less" changes and "parcel beda" (its "beda" removes nothing).
  const saysAmount = rules.words.some((w) => isNumberWord(w) || unitOf(w));
  const rulesKeep = rules.actions.some((a) => a.type === "setPrice" || a.type === "changeQty" || (a.type === "parcel" && !a.on));
  if (rulesKeep) {
    return { ...rules, source: "rules", model };
  }
  // No amount said and the rules found talk ("ಸಕ್ಕರೆ ಬೆಲೆ ಕಮ್ಮಿ ಮಾಡಿ", "ಹಾಲು ಇನ್ನೂ ಬಂದಿಲ್ಲ"):
  // a name alone is not an order, whatever the model thinks.
  if (rules.ignored && !saysAmount && decoded.actions.length) return { ...rules, source: "rules", model };
  const sure = decoded.confidence >= MODEL_MIN_CONFIDENCE && decoded.unknownItems.length === 0;
  const changesBill = decoded.actions.length > 0 || decoded.talk;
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
  return { actions: markVague(actions, rules.words), ignored: actions.length === 0, words: rules.words, source: "model", model };
}

const VAGUE = new Set(["swalpa", "solpa", "ಸ್ವಲ್ಪ", "konchem", "thoda"].flatMap((w) => tokenize(w)));

/** "ಸ್ವಲ್ಪ ಸಕ್ಕರೆ ಕೊಡಿ" (a little sugar) with no amount: add it, but yellow — the amount is a guess. */
function markVague(actions: Action[], words: string[]): Action[] {
  if (!words.some((w) => VAGUE.has(w)) || words.some((w) => isNumberWord(w) || unitOf(w))) return actions;
  return actions.map((a) => (a.type === "add" ? { ...a, item: { ...a.item, sure: false } } : a));
}
