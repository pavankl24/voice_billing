// Acting on words before the recogniser confirms them.
//
// Google sends the words it is hearing ("interim") long before it confirms the
// phrase ("final", after ~0.7–2 s of silence). When the interim words have stopped
// changing for a moment and clearly add an item ("ಎರಡು kg ಸಕ್ಕರೆ"), the line is put
// on the bill at once. When the final words arrive they are reconciled with what
// was already done: the same → nothing more; the same and more ("… ಒಂದು ಪ್ಯಾಕೆಟ್
// ಹಾಲು") → only the rest; different → the early line is taken back and the final
// words are used. Only sure item adds are done early: never payment, price changes,
// removes, clears, corrections, "more / less" changes, parcel or anything yellow.
import { keyWords } from "./kannada";
import { isNumberWord } from "./numbers";
import type { Action } from "./parser";
import type { BillLine } from "./types";

/** Interim words unchanged for this long count as "stable" (ms). */
export const STABLE_MS = 350;

/** A short, comparable form of an action: "add sugar - 2 kg", "start". */
export function actionKey(a: Action): string {
  switch (a.type) {
    case "add":
    case "setQty":
      return `${a.type} ${a.item.product.id} ${a.item.variant?.id ?? "-"} ${Math.round(a.item.qty * 1000) / 1000}${a.item.byAmount ? " rs" : ""}`;
    case "remove":
      return `remove ${a.product.id}${a.atoms ? ` ${a.atoms.map((x) => `${x.value}${x.unit ?? ""}`).join(" ")}` : ""}`;
    case "swap":
      return `swap ${a.from.id} ${a.item.product.id} ${a.keepQty ? "same" : a.item.qty}`;
    case "setPrice":
      return `setPrice ${a.product.id} ${a.variant?.id ?? "-"} ${a.price}`;
    case "setLastQty":
      return `setLastQty ${a.atoms.map((x) => `${x.value}${x.unit ?? ""}`).join(" ")}`;
    case "changeQty":
      return `changeQty ${a.product?.id ?? a.named ?? "-"} ${a.sign} ${a.atoms.map((x) => `${x.value}${x.unit ?? ""}${x.portion ?? ""}`).join(" ")}`;
    case "removeLast":
      return `removeLast ${a.lines ?? ""} ${a.atoms.map((x) => `${x.value}${x.unit ?? ""}`).join(" ")}`;
    case "parcel":
      return `parcel ${a.on ? "on" : "off"}`;
    default:
      return a.type;
  }
}

/** "start" changes nothing while a bill is open, so it doesn't count when comparing. */
export const billKeys = (actions: Action[]): string[] => actions.filter((a) => a.type !== "start").map(actionKey);

/**
 * May these interim words be acted on now? Only clear, sure item adds, and not when
 * the phrase is plainly unfinished (it ends in a number: "ಸಕ್ಕರೆ ಎರಡು" may become
 * "ಸಕ್ಕರೆ ಎರಡು kg" or "ಎರಡು ನೂರು ಗ್ರಾಂ").
 */
export function canCommitEarly(text: string, actions: Action[]): boolean {
  const words = keyWords(text);
  const last = words[words.length - 1];
  if (!last || isNumberWord(last)) return false;
  const adds = actions.filter((a) => a.type === "add");
  if (!adds.length) return false;
  return actions.every(
    (a) => a.type === "start" || (a.type === "add" && a.item.sure && !a.item.needsVariant && !a.item.fuzzy),
  );
}

export type Reconcile =
  /** the final words do what was already done */
  | { kind: "same" }
  /** the early actions are the start of the final ones: do only the rest */
  | { kind: "extend"; rest: Action[] }
  /** different: take back the early lines, then do the final actions */
  | { kind: "replace" };

export function reconcile(early: { text: string; keys: string[] }, finalText: string, finalActions: Action[]): Reconcile {
  if (keyWords(early.text).join(" ") === keyWords(finalText).join(" ")) return { kind: "same" };
  const keys = billKeys(finalActions);
  const sameStart = early.keys.every((k, i) => keys[i] === k);
  if (sameStart && keys.length === early.keys.length) return { kind: "same" };
  if (sameStart) {
    // drop the actions already done (and a "start", which does nothing now)
    let skip = early.keys.length;
    const rest = finalActions.filter((a) => {
      if (a.type === "start") return false;
      if (skip > 0) {
        skip--;
        return false;
      }
      return true;
    });
    return { kind: "extend", rest };
  }
  return { kind: "replace" };
}

export type UndoStep = { remove: string } | { id: string; qty: number };

/**
 * How to take back an early commit: lines it added are removed, lines it grew
 * (same pack again) go back to their old quantity. A line the shopkeeper changed
 * by hand in the meantime is left alone.
 */
export function undoEarly(before: BillLine[], afterEarly: BillLine[], now: BillLine[]): UndoStep[] {
  const was = new Map(before.map((l) => [l.id, l]));
  const steps: UndoStep[] = [];
  for (const l of afterEarly) {
    const cur = now.find((x) => x.id === l.id);
    if (!cur || cur.qty !== l.qty || cur.productId !== l.productId) continue; // gone or edited since
    const old = was.get(l.id);
    if (!old) steps.push({ remove: l.id });
    else if (old.qty !== l.qty) steps.push({ id: l.id, qty: old.qty });
  }
  return steps;
}
