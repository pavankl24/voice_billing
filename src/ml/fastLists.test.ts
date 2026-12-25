// A whole order in one quick breath: 5-10 items, no pause, in the ways people say it. Checks every item and amount.
import { readFileSync, writeFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const { loadPack } = await import("../data/packs");
const { packItemToProduct } = await import("../lib/shopSetup");
const { NluModel, setModel } = await import("./nlu");
const { understand } = await import("./understand");

const shop = (await loadPack("grocery")).map((c) => packItemToProduct(c));
const loose = shop.filter((p) => p.type === "loose" && p.unit !== "litre");
const packs = shop.filter((p) => p.type === "packed" && p.variants!.length === 1 && !/oil/i.test(p.name));
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
const KG: [string, number][] = [["ಒಂದು ಕೆಜಿ", 1], ["ಎರಡು ಕೆಜಿ", 2], ["ಅರ್ಧ ಕೆಜಿ", 0.5], ["ಕಾಲು ಕೆಜಿ", 0.25], ["ಐದು ಕೆಜಿ", 5], ["ಮೂರು ಕೆಜಿ", 3], ["2 kg", 2], ["1 kg", 1], ["ಒಂದೂವರೆ ಕೆಜಿ", 1.5], ["ಐನೂರು ಗ್ರಾಂ", 0.5]];
const N: [string, number][] = [["ಒಂದು", 1], ["ಎರಡು", 2], ["ಮೂರು", 3], ["4", 4], ["ಐದು", 5]];

/** style: amount first ("ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ …"), item first ("ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ …"), or with words between ("… ಹಾಕು ಆಮೇಲೆ …") */
function order(style: "amount" | "item" | "words") {
  const items = new Set<(typeof shop)[number]>();
  const n = 5 + Math.floor(rnd() * 6);
  while (items.size < n) items.add(rnd() < 0.7 ? pick(loose) : pick(packs));
  const want: string[] = [];
  const said = [...items].map((p) => {
    const [w, q] = pick(p.type === "loose" ? KG : N);
    want.push(`${p.name} ${q}`);
    const line = style === "item" ? `${p.kn} ${w}` : `${w} ${p.kn}`;
    return style === "words" ? line + pick(["", " ಹಾಕು", " ಕೊಡು", " ಮತ್ತೆ", " ಆಮೇಲೆ", " ಇನ್ನ"]) : line;
  });
  return { said: said.join(" "), want };
}

const report: string[] = [];
beforeAll(() => {
  const dir = process.env.NLU_DIR ?? "public/models";
  const b = readFileSync(`${dir}/nlu.bin`);
  setModel(NluModel.fromBuffers(JSON.parse(readFileSync(`${dir}/nlu.json`, "utf8")), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
});
afterAll(() => {
  setModel(null);
  if (process.env.TALK_REPORT) writeFileSync(process.env.TALK_REPORT, report.join("\n"));
});

it.each(["amount", "item", "words"] as const)("orders of 5 to 10 items in one breath (%s)", (style) => {
  let right = 0;
  let total = 0;
  let extra = 0;
  for (let i = 0; i < 100; i++) {
    const { said, want } = order(style);
    const got = understand(said, shop).actions.flatMap((a) => (a.type === "add" ? [`${a.item.product.name} ${a.item.qty}`] : []));
    const ok = want.filter((w) => got.includes(w));
    right += ok.length;
    total += want.length;
    extra += got.filter((g) => !want.includes(g)).length;
    if (ok.length < want.length && report.length < 40) report.push(`${said}\n   missing: ${want.filter((w) => !got.includes(w)).join(", ")}\n   wrong: ${got.filter((g) => !want.includes(g)).join(", ")}`);
  }
  report.unshift(`${style}: ${right}/${total} items right (${((100 * right) / total).toFixed(1)}%), ${extra} wrong lines`);
  expect(right / total).toBeGreaterThan(0.97);
}, 60000);
