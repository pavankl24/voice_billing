// Decoder (model tags → bill actions) and learning-loop labelling. These don't
// need the trained model: tags are written by hand.
import { describe, expect, it } from "vitest";
import { STARTER_CATALOG } from "../lib/catalog";
import { decode } from "./decode";
import type { Tag } from "./features";
import { tokenize } from "./features";
import { autoLabel, type LearnRecord } from "./learning";
import type { Tagged } from "./nlu";

/** "akki/IB eradu/QP kg/QP" → a Tagged result with every probability 0.99 */
function tagged(spec: string, talk = 0.01): Tagged {
  const parts = spec.split(" ").map((p) => p.split("/"));
  const tokens = parts.flatMap(([w]) => tokenize(w));
  const tags = parts.flatMap(([w, t]) => tokenize(w).map(() => (t ?? "O") as Tag));
  return { tokens, tags, probs: tags.map(() => 0.99), talk, logits: [], talkLogit: 0 };
}
const summary = (spec: string, talk?: number) =>
  decode(tagged(spec, talk), STARTER_CATALOG).actions.map((a) =>
    a.type === "add" || a.type === "setQty" ? `${a.type} ${a.item.product.id} ${a.item.qty}` : a.type === "remove" ? `remove ${a.product.id}` : a.type,
  );

describe("decoding the model's tags", () => {
  it("amount after the item (item first)", () => {
    expect(summary("akki/IB ardha/QP kg/QP")).toEqual(["add rice 0.5"]);
  });
  it("amount before the item (amount first)", () => {
    expect(summary("ardha/QN kg/QN akki/IB")).toEqual(["add rice 0.5"]);
  });
  it("mixed order in one sentence", () => {
    expect(summary("ondu/QN kg/QN sakkare/IB akki/IB eradu/QP kg/QP haalu/IB ondu/QP packet/QP")).toEqual([
      "add sugar 1",
      "add rice 2",
      "add milk 1",
    ]);
  });
  it("a correction changes the amount instead of removing", () => {
    expect(summary("akki/IB eradu/OP kg/OP beda mooru/QP kg/QP maadi")).toEqual(["setQty rice 3"]);
  });
  it("remove word", () => {
    expect(summary("sakkare/IB byaada/RP")).toEqual(["remove sugar"]);
  });
  it("no item named: the amount is for the last line", () => {
    expect(summary("ಬೇಡ ಅರ್ಧ/QP kg/QP ಸಾಕು")).toEqual(["setLastQty"]);
  });
  it("talk adds nothing", () => {
    expect(summary("ಈರುಳ್ಳಿ ಇದೆಯಾ", 0.97)).toEqual([]);
  });
  it("Hindi measures through the shared number code", () => {
    expect(summary("dedh/QN kilo/QN atta/IB")).toEqual(["add atta 1.5"]);
    expect(summary("paune/QN kilo/QN cheeni/IB")).toEqual(["add sugar 0.75"]);
  });
  it("an item the shop doesn't have is reported, not guessed", () => {
    const d = decode(tagged("ondu/QN kg/QN kuchalakki/IB"), STARTER_CATALOG);
    expect(d.unknownItems).toEqual(["kukalaki"]); // sound key of "kuchalakki"
    expect(d.actions).toEqual([]);
  });
});

function record(text: string, final: { productId: string; qty: number; byAmount?: boolean; amount?: number; removed?: boolean }[], outcome: LearnRecord["outcome"] = "confirmed"): LearnRecord {
  const lines = final.map((f, i) => ({ lineId: `l${i}`, ...f }));
  return { id: "r", at: 0, text, alts: [text], tokens: tokenize(text), source: "rules", lines, ignored: false, outcome, final: lines };
}
const labels = (r: LearnRecord) => autoLabel(r, STARTER_CATALOG)?.tags.join(" ") ?? null;

describe("learning loop: labels from the bill the shopkeeper accepted", () => {
  it("item first", () => {
    expect(labels(record("akki eradu kg kodi", [{ productId: "rice", qty: 2 }]))).toBe("IB QP QP O");
  });
  it("amount first, Kannada script", () => {
    expect(labels(record("ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ", [{ productId: "sugar", qty: 2 }]))).toBe("QN QN IB");
  });
  it("two items", () => {
    expect(labels(record("eradu kg sakkare ondu packet haalu", [{ productId: "sugar", qty: 2 }, { productId: "milk", qty: 1 }]))).toBe(
      "QN QN IB QN QN IB",
    );
  });
  it("a correction the shopkeeper accepted", () => {
    expect(labels(record("akki eradu kg beda mooru kg maadi", [{ productId: "rice", qty: 3 }], "corrected"))).toBe("IB OP OP O QP QP O");
  });
  it("by money", () => {
    expect(labels(record("hattu rupayi kothambari", [{ productId: "coriander", qty: 0.125, byAmount: true, amount: 10 }]))).toBe("QN QN IB");
  });
  it("no amount said = 1", () => {
    expect(labels(record("uppu kodi", [{ productId: "salt", qty: 1 }]))).toBe("IB O");
  });
  it("refuses when an amount doesn't match the accepted bill", () => {
    expect(labels(record("akki eradu kg", [{ productId: "rice", qty: 5 }], "corrected"))).toBeNull();
  });
  it("refuses sentences not confirmed yet, or fully deleted", () => {
    expect(labels(record("akki eradu kg", [{ productId: "rice", qty: 2 }], "pending"))).toBeNull();
    expect(labels(record("akki eradu kg", [{ productId: "rice", qty: 2, removed: true }], "corrected"))).toBeNull();
  });
});
