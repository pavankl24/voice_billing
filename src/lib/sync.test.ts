import { describe, expect, it } from "vitest";
import { mergeCloud } from "./cloudSync";
import { diffRows, isEmpty, type Rows } from "./localDb";
import { DEFAULT_SETTINGS, type State } from "./store";
import type { Bill, Customer } from "./types";

const bill = (id: string, createdAt: number): Bill => ({
  id,
  createdAt,
  lines: [],
  total: 10,
  payments: { cash: 10, upi: 0, credit: 0 } as Bill["payments"],
});
const rows = (r: Partial<Rows> = {}): Rows => ({ bills: [], khata: [], customers: [], products: [], ...r });
const state = (r: Partial<Rows> = {}, setupDone = true): State => ({
  ...rows(r),
  settings: { ...DEFAULT_SETTINGS, setupDone, shopName: "Phone shop", ownerPin: "1234" },
  session: { status: "idle", lines: [], parked: [], heard: [] },
});

describe("saving only what changed", () => {
  const a = bill("a", 1);
  const b = bill("b", 2);
  const ramesh: Customer = { id: "c1", name: "Ramesh" };

  it("a new bill is the only write", () => {
    const ch = diffRows(rows({ bills: [a], customers: [ramesh] }), rows({ bills: [a, b], customers: [ramesh] }));
    expect(ch.put.bills).toEqual([b]);
    expect(ch.put.customers).toEqual([]);
    expect(ch.del.bills).toEqual([]);
  });
  it("an edited record (a new object) is written again", () => {
    const renamed = { ...ramesh, name: "Ramesh K" };
    expect(diffRows(rows({ customers: [ramesh] }), rows({ customers: [renamed] })).put.customers).toEqual([renamed]);
  });
  it("a removed record is deleted", () => {
    expect(diffRows(rows({ bills: [a, b] }), rows({ bills: [b] })).del.bills).toEqual(["a"]);
  });
  it("nothing changed: nothing to write", () => {
    const r = rows({ bills: [a] });
    expect(isEmpty(diffRows(r, { ...r }))).toBe(true);
  });
  it("first save writes everything", () => {
    expect(diffRows(undefined, rows({ bills: [a, b] })).put.bills).toEqual([a, b]);
  });
});

describe("bringing back the cloud copy", () => {
  it("adds bills only the cloud has, in time order, and keeps the phone's own", () => {
    const merged = mergeCloud(state({ bills: [bill("p", 5)] }), rows({ bills: [bill("c1", 1), bill("p", 5), bill("c2", 9)] }));
    expect(merged.bills.map((b) => b.id)).toEqual(["c1", "p", "c2"]);
  });
  it("a fresh phone takes the shop settings from the cloud but keeps its own PIN", () => {
    const cloudSettings = { ...DEFAULT_SETTINGS, setupDone: true, shopName: "Sri Lakshmi Stores", upiId: "shop@okaxis", ownerPin: "" };
    const merged = mergeCloud(state({}, false), rows(), cloudSettings);
    expect(merged.settings.shopName).toBe("Sri Lakshmi Stores");
    expect(merged.settings.ownerPin).toBe("1234");
  });
  it("a phone already set up keeps its settings", () => {
    const merged = mergeCloud(state(), rows(), { ...DEFAULT_SETTINGS, shopName: "Other" });
    expect(merged.settings.shopName).toBe("Phone shop");
  });
});
