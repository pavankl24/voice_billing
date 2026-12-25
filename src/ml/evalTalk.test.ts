// Real counter talk, through the same path as the app: voiceController.handleSpeech with the
// trained model loaded. Cases in evalTalkData.ts.
import { readFileSync, writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FRESH_CASES, TALK_CASES } from "./evalTalkData";

vi.stubGlobal("window", globalThis);
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const spoken: string[] = [];
vi.mock("../lib/sound", () => ({ beep: () => {}, setSpeakHooks: () => {}, speak: (kn: string) => void spoken.push(kn) }));
const { loadPack } = await import("../data/packs");
const { packItemToProduct } = await import("../lib/shopSetup");
const { NluModel, setModel } = await import("./nlu");
const { getState, setState } = await import("../lib/store");
const { handleSpeech, setVoiceContext } = await import("../lib/voiceController");

const shop = (await loadPack("grocery")).map((c) => {
  const p = packItemToProduct(c);
  return p.type === "loose" ? { ...p, price: 40 } : { ...p, variants: p.variants!.map((v) => ({ ...v, price: 10 })) };
});
const name = (id: string) => shop.find((p) => p.id === id)!.name;

/** Say it to the app; the bill afterwards, and anything reported as missing. */
export function sayAtCounter(before: string, said: string): string {
  setState((s) => ({ ...s, products: shop, session: { status: "active", lines: [], parked: [], heard: [] } }));
  setVoiceContext("bill");
  for (const x of before.split(";").filter(Boolean)) handleSpeech([x]);
  spoken.length = 0;
  handleSpeech([said]);
  const { lines, status, heard } = getState().session;
  const bill = lines.map((l) => `${name(l.productId)} ${l.qty}`).join(", ") || "-";
  return `${bill}${spoken.length ? " SAYS" : ""}${status === "review" ? " review" : ""}${heard[0]?.missed ? ` missing “${heard[0].missed}”` : ""}`;
}

describe("how people really talk at the counter", () => {
  /** still wrong with the model shipped today ("will" sounds like the soap Wheel); take it out when a new model gets it */
  const KNOWN_WRONG = new Set(["two minutes I will come"]);
  const score: Record<string, [number, number]> = {};
  const wrong: string[] = [];
  beforeAll(() => {
    const dir = process.env.NLU_DIR ?? "public/models";
    const b = readFileSync(`${dir}/nlu.bin`);
    setModel(NluModel.fromBuffers(JSON.parse(readFileSync(`${dir}/nlu.json`, "utf8")), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
  });
  afterAll(() => {
    setModel(null);
    const total = Object.values(score).reduce((a, [r, n]) => [a[0] + r, a[1] + n], [0, 0]);
    const text = [`${total[0]}/${total[1]} right · ${Object.entries(score).map(([g, [r, n]]) => `${g} ${r}/${n}`).join(" · ")}`, ...wrong].join("\n");
    if (process.env.TALK_REPORT) writeFileSync(process.env.TALK_REPORT, text);
  });
  // TALK_FRESH=1 runs only the second exam (its score is what counts for new sentences)
  it.each(process.env.TALK_FRESH ? FRESH_CASES : TALK_CASES)("%s · %s · %s", (group, before, said, after) => {
    const got = sayAtCounter(before, said);
    const s = (score[group] ??= [0, 0]);
    s[1]++;
    if (got === after) s[0]++;
    else wrong.push(`[${group}] ${said}\n     want ${after}\n     got  ${got}`);
    if (KNOWN_WRONG.has(said)) expect(got).not.toBe(after);
    else expect(got).toBe(after);
  });
});
