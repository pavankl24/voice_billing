// Billing session: applies parsed voice actions to the current bill.
import { buildItem, forgetAliases, readAtoms, type Action, type ParsedItem } from "./parser";
import { usualOrder, type Usual } from "./companion";
import { billSaved, trimOld } from "../ml/learning";
import { keyWords } from "./kannada";
import { getState, setState, uid, type State } from "./store";
import type { Bill, BillLine, Payments, Product, Variant } from "./types";

export const money = (n: number) =>
  "₹" + (Math.round(n * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const billTotal = (lines: BillLine[]) => Math.round(lines.reduce((a, l) => a + l.amount, 0) * 100) / 100;

export function findProduct(s: State, id: string): Product | undefined {
  return s.products.find((p) => p.id === id);
}

export function variantOf(p: Product | undefined, id?: string): Variant | undefined {
  return p?.variants?.find((v) => v.id === id);
}

function rateOf(p: Product, v?: Variant) {
  return p.type === "loose" ? p.price ?? 0 : v?.price ?? 0;
}

function withAmount(l: BillLine): BillLine {
  return { ...l, amount: Math.round(l.qty * l.rate * 100) / 100 };
}

export function lineFromItem(item: ParsedItem): BillLine {
  return withAmount({
    id: uid(),
    productId: item.product.id,
    variantId: item.variant?.id,
    qty: item.qty,
    rate: rateOf(item.product, item.variant),
    amount: 0,
    heard: item.heard,
    check: !item.sure || item.needsVariant,
    byAmount: item.byAmount,
  });
}

/** "2 kg", "500 g", "1 × 500 ml", "₹10 worth" */
export function qtyText(l: BillLine, p?: Product): string {
  if (!p) return String(l.qty);
  if (p.type === "loose") {
    if (l.byAmount) return `${money(l.amount)} worth`;
    const u = p.unit === "litre" ? ["l", "ml"] : ["kg", "g"];
    return l.qty < 1 ? `${Math.round(l.qty * 1000)} ${u[1]}` : `${+l.qty.toFixed(3)} ${u[0]}`;
  }
  const v = variantOf(p, l.variantId);
  return v ? `${l.qty} × ${v.label}` : `${l.qty} × ?`;
}

export interface Feedback {
  kind: "ok" | "warn" | "info";
  text: string;
  action?: { label: string; run: () => void };
}

const SMALL = new Set(["chikka", "chikkadu", "ಚಿಕ್ಕ", "ಚಿಕ್ಕದು", "sanna", "ಸಣ್ಣ", "small", "chota", "chhota", "chotta"].flatMap(keyWords));
const BIG = new Set(["dodda", "doddadu", "ದೊಡ್ಡ", "ದೊಡ್ಡದು", "big", "bada", "large"].flatMap(keyWords));

/**
 * Which pack the shopkeeper meant, answering "which size?":
 *   "ondu kg" / "ainooru gram" / "ainooru" → by size
 *   "eppattu rupayi" / "70"               → by price
 *   "chikkadu" / "dodda"                  → smallest / biggest pack
 */
export function variantFromSpeech(product: Product | undefined, text: string): Variant | undefined {
  const vs = product?.variants ?? [];
  if (vs.length < 2) return undefined;
  const words = keyWords(text);
  for (const a of readAtoms(words)) {
    if (a.unit === "g" || a.unit === "ml" || a.unit === "kg" || a.unit === "l") {
      const size = a.unit === "kg" || a.unit === "l" ? a.value * 1000 : a.value;
      const v = vs.find((x) => x.size === size);
      if (v) return v;
    } else if (a.unit === "rs" || a.unit === undefined) {
      const v = vs.find((x) => x.price === a.value) ?? (a.unit ? undefined : vs.find((x) => x.size === a.value));
      if (v) return v;
    }
  }
  const sorted = [...vs].sort((a, b) => a.size - b.size || a.price - b.price);
  if (words.some((w) => SMALL.has(w))) return sorted[0];
  if (words.some((w) => BIG.has(w))) return sorted[sorted.length - 1];
  return undefined;
}

/** The newest bill line that is a pack still waiting for its size. */
export function lineNeedingSize(s: State): BillLine | undefined {
  return [...s.session.lines].reverse().find((l) => !l.variantId && findProduct(s, l.productId)?.type === "packed");
}

export interface ApplyResult {
  feedback: Feedback[];
  /** a voice price change waiting for the owner to confirm */
  priceChange?: { product: Product; variant?: Variant; price: number };
  added: number;
  ended: boolean;
  /** the total was asked for: say it, the bill stays open */
  askedTotal?: boolean;
}

/** Apply voice actions. Items are only accepted while a session is active. */
export function applyActions(actions: Action[]): ApplyResult {
  const res: ApplyResult = { feedback: [], added: 0, ended: false };
  for (const a of actions) {
    const s = getState();
    const active = s.session.status === "active";
    switch (a.type) {
      case "start":
        if (active) break; // already billing: nothing to announce
        startSession();
        res.feedback.push({ kind: "info", text: "Billing started" });
        break;
      case "end":
        if (s.session.lines.length) {
          setStatus("review");
          res.ended = true;
        } else res.feedback.push({ kind: "warn", text: "Bill is empty" });
        break;
      case "total":
        if (s.session.lines.length) res.askedTotal = true;
        else res.feedback.push({ kind: "warn", text: "Bill is empty" });
        break;
      case "hold":
        if (active && s.session.lines.length) {
          parkCurrent();
          res.feedback.push({ kind: "info", text: "Bill on hold" });
        }
        break;
      case "resume": {
        // the only bill on hold, or the last one put there
        const last = s.session.parked[s.session.parked.length - 1];
        if (last) resumeParked(last.id);
        res.feedback.push(last ? { kind: "info", text: `Opened ${last.label}` } : { kind: "warn", text: "No bill on hold" });
        break;
      }
      case "undo":
        if (s.session.lines.length) {
          const last = s.session.lines[s.session.lines.length - 1];
          removeLine(last.id);
          res.feedback.push({ kind: "info", text: `Removed ${findProduct(s, last.productId)?.kn ?? "item"}` });
        }
        break;
      case "clear":
        setLines([]);
        setBillCustomer(undefined);
        res.feedback.push({ kind: "info", text: "Bill cleared" });
        break;
      case "add":
        if (!active) break;
        addItem(a.item);
        res.added++;
        break;
      case "remove": {
        const line = [...s.session.lines].reverse().find((l) => l.productId === a.product.id);
        if (line) {
          removeLine(line.id);
          const name = a.product.kn || a.product.name;
          const last = res.feedback[res.feedback.length - 1];
          if (last?.text.startsWith("Removed ")) last.text += `, ${name}`; // one message names them all
          else res.feedback.push({ kind: "info", text: `Removed ${name}` });
        }
        break;
      }
      case "setQty": {
        const line = [...s.session.lines].reverse().find((l) => l.productId === a.item.product.id);
        if (line) {
          updateLine(line.id, { qty: a.item.qty, variantId: a.item.variant?.id ?? line.variantId, byAmount: false });
          res.feedback.push({ kind: "ok", text: `${a.item.product.kn || a.item.product.name} is now ${a.item.qty}` });
        } else if (active) {
          addItem(a.item);
          res.added++;
        }
        break;
      }
      case "setLastQty": {
        const line = s.session.lines[s.session.lines.length - 1];
        const p = line && findProduct(s, line.productId);
        if (!line || !p) break;
        const item = buildItem(p, a.atoms, line.heard, 1);
        updateLine(line.id, { qty: item.qty, variantId: item.variant?.id ?? line.variantId, byAmount: item.byAmount, check: false });
        res.feedback.push({ kind: "ok", text: `${p.kn || p.name} is now ${qtyText({ ...line, qty: item.qty, byAmount: item.byAmount }, p)}` });
        break;
      }
      case "setPrice":
        res.priceChange = { product: a.product, variant: a.variant, price: a.price };
        break;
    }
  }
  return res;
}

export function startSession() {
  setState((s) => ({
    ...s,
    session: { ...s.session, status: "active", startedAt: s.session.startedAt ?? Date.now() },
  }));
}

export function setStatus(status: State["session"]["status"]) {
  // a bill thrown away takes its customer with it
  setState((s) => ({ ...s, session: { ...s.session, status, customerId: status === "idle" ? undefined : s.session.customerId } }));
}

/** Who the open bill is for (cash bills too, so the app learns what they usually take). */
export function setBillCustomer(customerId: string | undefined) {
  setState((s) => (s.session.customerId === customerId ? s : { ...s, session: { ...s.session, customerId } }));
}

/** "Ramesh's usual": open a bill for them if needed and add what they usually take, skipping what is on it already. */
export function addUsual(customerId: string): { added: number; kind?: Usual["kind"] } {
  if (getState().session.status === "idle") startSession();
  setBillCustomer(customerId);
  const s = getState();
  const usual = usualOrder(s.bills, s.products, customerId);
  if (!usual) return { added: 0 };
  const have = new Set(s.session.lines.map((l) => l.productId));
  const items = usual.items.filter((i) => !have.has(i.product.id));
  items.forEach(addItem);
  return { added: items.length, kind: usual.kind };
}

function setLines(lines: BillLine[]) {
  setState((s) => ({ ...s, session: { ...s.session, lines } }));
}

/** Same product and pack again → increase the quantity instead of a new line. */
export function addItem(item: ParsedItem) {
  const s = getState();
  const line = lineFromItem(item);
  const same = s.session.lines.find(
    (l) => l.productId === line.productId && l.variantId === line.variantId && !l.byAmount && !line.byAmount && line.variantId !== undefined,
  );
  if (same && item.product.type === "packed") {
    updateLine(same.id, { qty: same.qty + line.qty });
  } else {
    setLines([...s.session.lines, line]);
  }
}

export function updateLine(id: string, patch: Partial<BillLine>) {
  const s = getState();
  setLines(
    s.session.lines.map((l) => {
      if (l.id !== id) return l;
      const next = { ...l, ...patch };
      const p = findProduct(s, next.productId);
      if (p && (patch.variantId !== undefined || patch.productId !== undefined)) next.rate = rateOf(p, variantOf(p, next.variantId));
      if (p && next.byAmount && p.type === "loose" && patch.qty === undefined) next.qty = l.amount / (next.rate || 1);
      return withAmount(next);
    }),
  );
}

export function removeLine(id: string) {
  setLines(getState().session.lines.filter((l) => l.id !== id));
}

/** Lines that weren't on the bill before this phrase were said aloud. */
export function markSpoken(before: { has(id: string): boolean }) {
  setState((s) => ({
    ...s,
    session: { ...s.session, lines: s.session.lines.map((l) => (before.has(l.id) || l.spoken ? l : { ...l, spoken: true })) },
  }));
}

/** A bill on hold carries its customer's name when it has one. */
const billLabel = (s: State, n: number) => s.customers.find((c) => c.id === s.session.customerId)?.name ?? `Bill ${n}`;

export function parkCurrent() {
  setState((s) => {
    if (!s.session.lines.length) return s;
    const label = billLabel(s, s.session.parked.length + 1);
    return {
      ...s,
      session: {
        ...s.session,
        lines: [],
        startedAt: undefined,
        customerId: undefined,
        parked: [...s.session.parked, { id: uid(), label, lines: s.session.lines, createdAt: Date.now(), customerId: s.session.customerId }],
      },
    };
  });
}

export function resumeParked(id: string) {
  setState((s) => {
    const p = s.session.parked.find((b) => b.id === id);
    if (!p) return s;
    let parked = s.session.parked.filter((b) => b.id !== id);
    if (s.session.lines.length) {
      parked = [...parked, { id: uid(), label: billLabel(s, parked.length + 2), lines: s.session.lines, createdAt: Date.now(), customerId: s.session.customerId }];
    }
    return { ...s, session: { ...s.session, status: "active", lines: p.lines, parked, customerId: p.customerId } };
  });
}

/** Owner fixed a line to the right product: remember what was heard as a new name for it. */
export function learnAlias(productId: string, heard: string) {
  const h = heard.trim();
  if (!h) return;
  setState((s) => ({
    ...s,
    products: s.products.map((p) => {
      if (p.id !== productId) return p;
      const known = p.aliases.some((a) => keyWords(a).join("") === keyWords(h).join(""));
      if (known) return p;
      forgetAliases(p);
      return { ...p, aliases: [...p.aliases, h] };
    }),
  }));
}

export function setPrice(productId: string, price: number, variantId?: string) {
  setState((s) => ({
    ...s,
    products: s.products.map((p) => {
      if (p.id !== productId) return p;
      if (p.type === "loose") return { ...p, price };
      return { ...p, variants: p.variants?.map((v) => (v.id === variantId ? { ...v, price } : v)) };
    }),
  }));
}

export function addHeard(text: string, result: State["session"]["heard"][number]["result"], missed?: string) {
  setState((s) => ({
    ...s,
    session: { ...s.session, heard: [{ id: uid(), at: Date.now(), text, result, ...(missed ? { missed } : {}) }, ...s.session.heard].slice(0, 12) },
  }));
}

/** Save the bill, record credit in the khata, and reset the session. */
export function saveBill(payments: Payments, customerId?: string): Bill {
  const s = getState();
  const lines = s.session.lines;
  billSaved(lines); // learning loop: these lines were right
  void trimOld();
  const bill: Bill = {
    id: uid(),
    createdAt: Date.now(),
    lines,
    total: billTotal(lines),
    payments,
    customerId,
    practice: s.settings.practice || undefined,
  };
  setState((st) => ({
    ...st,
    bills: st.settings.practice ? st.bills : [...st.bills, bill],
    khata:
      !st.settings.practice && payments.credit > 0 && customerId
        ? [...st.khata, { id: uid(), customerId, createdAt: bill.createdAt, amount: payments.credit, billId: bill.id }]
        : st.khata,
    session: { ...st.session, status: "idle", lines: [], startedAt: undefined, customerId: undefined },
  }));
  return bill;
}

export function billText(bill: Bill, s: State): string {
  const rows = bill.lines.map((l) => {
    const p = findProduct(s, l.productId);
    return `${[p?.kn, p?.name].filter(Boolean).join(" ")} – ${qtyText(l, p)} – ${money(l.amount)}`;
  });
  const pay = (["cash", "upi", "credit"] as const)
    .filter((m) => bill.payments[m] > 0)
    .map((m) => `${m === "credit" ? "Khata" : m.toUpperCase()}: ${money(bill.payments[m])}`)
    .join(", ");
  const d = new Date(bill.createdAt);
  return [
    `*${s.settings.shopName}*`,
    `${d.toLocaleDateString("en-IN")} ${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`,
    "",
    ...rows,
    "",
    `*Total: ${money(bill.total)}*`,
    pay,
    khataLine(bill, s),
    "",
    "Thank you",
  ]
    .filter((l) => l !== undefined)
    .join("\n");
}

function khataLine(bill: Bill, s: State): string | undefined {
  if (!bill.customerId || bill.payments.credit <= 0) return undefined;
  const bal = s.khata.filter((e) => e.customerId === bill.customerId).reduce((a, e) => a + e.amount, 0);
  return `Khata balance now: ${money(bal)}`;
}

/** Short plain bill for SMS (English names, no symbols that break on basic phones). */
export function smsText(bill: Bill, s: State): string {
  const rs = (n: number) => "Rs" + (Math.round(n * 100) / 100).toString();
  const rows = bill.lines.map((l) => {
    const p = findProduct(s, l.productId);
    return `${p?.name ?? "Item"} ${qtyText(l, p).replace("₹", "Rs").replace(" × ", "x")} ${rs(l.amount)}`;
  });
  const pay = (["cash", "upi", "credit"] as const)
    .filter((m) => bill.payments[m] > 0)
    .map((m) => `${m === "credit" ? "Khata" : m === "upi" ? "UPI" : "Cash"} ${rs(bill.payments[m])}`)
    .join(", ");
  const d = new Date(bill.createdAt);
  return [
    `${s.settings.shopName} ${d.toLocaleDateString("en-IN")} ${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`,
    ...rows,
    `Total ${rs(bill.total)} (${pay})`,
    khataLine(bill, s)?.replace("₹", "Rs"),
    "Thank you",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Which packed item and pack size has this barcode. */
export function findByBarcode(s: State, code: string): { product: Product; variant: Variant } | undefined {
  for (const p of s.products) {
    const v = p.variants?.find((x) => x.barcode === code);
    if (v) return { product: p, variant: v };
  }
  return undefined;
}

/** Link a barcode to a pack size (and unlink it from any other). */
export function setBarcode(productId: string, variantId: string, code: string) {
  setState((s) => ({
    ...s,
    products: s.products.map((p) =>
      !p.variants
        ? p
        : {
            ...p,
            variants: p.variants.map((v) =>
              p.id === productId && v.id === variantId ? { ...v, barcode: code } : v.barcode === code ? { ...v, barcode: undefined } : v,
            ),
          },
    ),
  }));
}

/** Scanned a pack while billing: add one (or one more) of it. Opens a bill if none is open. */
export function addScanned(code: string): { product: Product; variant: Variant } | undefined {
  const s = getState();
  const hit = findByBarcode(s, code);
  if (!hit) return undefined;
  if (s.session.status !== "active") startSession();
  addItem({ product: hit.product, variant: hit.variant, qty: 1, byAmount: false, sure: true, needsVariant: false, heard: "" });
  return hit;
}
