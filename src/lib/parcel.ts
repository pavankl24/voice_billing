// Parcel (take-away) charge for hotels. Some hotels charge extra for a parcel, either
// once per bill or per plate/cup; others charge nothing. The charge is an ordinary
// bill line ("Parcel charge"), so totals, saving, receipts and reports need no
// special case. Turned on by voice ("ಪಾರ್ಸೆಲ್", "parcel", "ಕಟ್ಟಿ ಕೊಡಿ") or the
// Parcel button; turned off by "ಇಲ್ಲೇ ತಿಂತಾರೆ" / "eat here" or the button.
import { getState, setState, subscribe, uid } from "./store";
import type { BillLine, ParcelSetting, Product } from "./types";

export const PARCEL_ID = "parcel-charge";
const VARIANT_ID = `${PARCEL_ID}-0`;

export function parcelSetting(): ParcelSetting {
  return getState().settings.parcel ?? { mode: "off", charge: 0 };
}

/** The shop charges for parcels (a hotel with a charge set). */
export function parcelEnabled(): boolean {
  const p = parcelSetting();
  return p.mode !== "off" && p.charge > 0;
}

export function isParcelLine(l: BillLine): boolean {
  return l.productId === PARCEL_ID;
}

/** The open bill is a parcel. */
export function parcelOn(): boolean {
  return getState().session.lines.some(isParcelLine);
}

/** Plates/cups on the bill: the quantity of every packed (counted) line. */
export function plateCount(lines: BillLine[], products: Product[]): number {
  const byId = new Map(products.map((p) => [p.id, p]));
  return lines
    .filter((l) => !isParcelLine(l) && byId.get(l.productId)?.type === "packed")
    .reduce((n, l) => n + Math.max(0, Math.round(l.qty)), 0);
}

function parcelProduct(charge: number): Product {
  return {
    id: PARCEL_ID,
    name: "Parcel charge",
    kn: "ಪಾರ್ಸೆಲ್ ಶುಲ್ಕ",
    aliases: [],
    type: "packed",
    variants: [{ id: VARIANT_ID, label: "parcel", size: 0, price: charge }],
    defaultVariantId: VARIANT_ID,
  };
}

/** How many charges the bill should carry right now. */
function wantedQty(lines: BillLine[], products: Product[]): number {
  const p = parcelSetting();
  return p.mode === "plate" ? Math.max(1, plateCount(lines, products)) : 1;
}

/**
 * Turn parcel on or off for the open bill. Returns false (and changes nothing) when
 * the shop has no parcel charge, so callers can tell the shopkeeper to set one.
 */
export function setParcel(on: boolean): boolean {
  if (on && !parcelEnabled()) return false;
  setState((s) => {
    const rest = s.session.lines.filter((l) => !isParcelLine(l));
    if (!on) return rest.length === s.session.lines.length ? s : { ...s, session: { ...s.session, lines: rest } };
    const { charge } = parcelSetting();
    const products = s.products.some((p) => p.id === PARCEL_ID)
      ? s.products.map((p) => (p.id === PARCEL_ID ? parcelProduct(charge) : p))
      : [...s.products, parcelProduct(charge)];
    const qty = wantedQty(rest, products);
    const old = s.session.lines.find(isParcelLine);
    const line: BillLine = {
      id: old?.id ?? uid(),
      productId: PARCEL_ID,
      variantId: VARIANT_ID,
      qty,
      rate: charge,
      amount: qty * charge,
      heard: "parcel",
      check: false,
    };
    return { ...s, products, session: { ...s.session, lines: [...rest, line] } };
  });
  return true;
}

// Per-plate charges follow the bill: when plates are added or removed, the parcel
// line's quantity follows. (Runs only when something actually needs to change.)
let syncing = false;
subscribe(() => {
  if (syncing) return;
  const s = getState();
  const line = s.session.lines.find(isParcelLine);
  if (!line || parcelSetting().mode !== "plate") return;
  const rest = s.session.lines.filter((l) => !isParcelLine(l));
  const qty = rest.length ? wantedQty(rest, s.products) : 0;
  if (qty === line.qty) return;
  syncing = true;
  try {
    setState((st) => ({
      ...st,
      session: {
        ...st.session,
        lines: qty
          ? st.session.lines.map((l) => (isParcelLine(l) ? { ...l, qty, amount: qty * l.rate } : l))
          : st.session.lines.filter((l) => !isParcelLine(l)),
      },
    }));
  } finally {
    syncing = false;
  }
});
