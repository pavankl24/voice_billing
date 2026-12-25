// A little memory of the conversation at the counter, for sentences that only
// make sense with what came before:
//   "ಈರುಳ್ಳಿ ಇದೆಯಾ?" … "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು"   → onion ½ kg (the item that was talked about)
//   "ಅರ್ಧ kg ಸಕ್ಕರೆ" … "ಇಲ್ಲ, 1 kg ಕೊಡಿ"      → sugar becomes 1 kg (the last line)
import { buildItem, findProducts, type Action } from "../lib/parser";
import type { Product } from "../lib/types";
import { tokenize } from "./features";

export class Dialogue {
  /** the item last talked about without being billed ("ಈರುಳ್ಳಿ ಇದೆಯಾ?") */
  private topic: Product | null = null;

  /**
   * Fix up actions that refer to "it": an amount with no item goes to the item
   * just talked about if there is one, otherwise to the last line.
   */
  resolve(actions: Action[], lineProductIds: string[]): Action[] {
    const topic = this.topic;
    if (!topic) return actions;
    return actions.map((a) => {
      // "ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ" right after asking about an item: that item
      if (a.type === "changeQty" && !a.product && !a.named) return { ...a, product: topic };
      if (a.type !== "setLastQty") return a;
      const item = buildItem(topic, a.atoms, "", 1);
      return lineProductIds.includes(topic.id) ? { type: "setQty", item } : { type: "add", item };
    });
  }

  /** Call after every sentence, with what it did. */
  note(text: string, catalog: Product[], actions: Action[]): void {
    const billed = actions.some((a) => a.type === "add" || a.type === "setQty" || a.type === "setLastQty" || a.type === "remove" || a.type === "changeQty" || a.type === "swap");
    if (billed) {
      this.topic = null; // the bill moved on
      return;
    }
    const m = findProducts(tokenize(text), catalog).sort((a, b) => b.score - a.score)[0];
    if (m && m.score >= 0.88) this.topic = m.product;
  }

  reset(): void {
    this.topic = null;
  }
}
