// One place that understands a spoken sentence: the trained model when it is
// loaded and sure of itself, the hand-written rules otherwise. Commands the
// model is not trained for (Hey Lekka, total, hold, cancel, price changes) always
// come from the rules.
import { hasWake, parseUtterance, type Action, type ParseResult } from "../lib/parser";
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

const ITEM_ACTIONS = new Set<Action["type"]>(["add", "remove", "setQty", "setLastQty"]);

export function understand(text: string, catalog: Product[]): Understood {
  const rules = parseUtterance(text, catalog);
  const m = getModel();
  if (!m) return { ...rules, actions: markVague(rules.actions, rules.words), source: "rules" };

  const tagged = m.run(text);
  const decoded = decode(tagged, catalog);
  const model = { tagged, decoded, version: m.manifest.version };

  // Rules keep: price changes, and "ಏಲಕ್ಕಿ" said alone (the wake word, not cardamom).
  const saysAmount = rules.words.some((w) => isNumberWord(w) || unitOf(w));
  if (rules.actions.some((a) => a.type === "setPrice") || (hasWake(rules.words) && !saysAmount)) {
    return { ...rules, source: "rules", model };
  }
  const sure = decoded.confidence >= MODEL_MIN_CONFIDENCE && decoded.unknownItems.length === 0;
  const changesBill = decoded.actions.length > 0 || decoded.talk;
  if (!sure || !changesBill) return { ...rules, source: "rules", model };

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
