import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubGlobal("window", globalThis);
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const { getState, setState } = await import("./store");
const { PARCEL_ID, parcelOn, setParcel } = await import("./parcel");
import type { BillLine, ParcelSetting } from "./types";

const dish = (id: string, qty: number): BillLine => ({ id, productId: id, variantId: `${id}-0`, qty, rate: 50, amount: qty * 50, heard: "", check: false });
const products = [
  { id: "dosa", name: "Masala dosa", kn: "ಮಸಾಲೆ ದೋಸೆ", aliases: [], type: "packed" as const, variants: [{ id: "dosa-0", label: "1 plate", size: 0, price: 50 }] },
  { id: "coffee", name: "Coffee", kn: "ಕಾಫಿ", aliases: [], type: "packed" as const, variants: [{ id: "coffee-0", label: "cup", size: 0, price: 20 }] },
];

function setup(parcel: ParcelSetting, lines: BillLine[]) {
  setState((s) => ({ ...s, products, settings: { ...s.settings, parcel }, session: { ...s.session, status: "active", lines } }));
}
const parcelLine = () => getState().session.lines.find((l) => l.productId === PARCEL_ID);

describe("parcel charge", () => {
  beforeEach(() => setup({ mode: "off", charge: 0 }, []));

  it("does nothing when the shop has no parcel charge", () => {
    setup({ mode: "off", charge: 0 }, [dish("dosa", 2)]);
    expect(setParcel(true)).toBe(false);
    expect(parcelOn()).toBe(false);
  });

  it("adds one charge per bill", () => {
    setup({ mode: "bill", charge: 5 }, [dish("dosa", 2), dish("coffee", 1)]);
    expect(setParcel(true)).toBe(true);
    expect(parcelLine()).toMatchObject({ qty: 1, rate: 5, amount: 5 });
  });

  it("charges per plate and follows the bill as plates change", () => {
    setup({ mode: "plate", charge: 3 }, [dish("dosa", 2), dish("coffee", 1)]);
    setParcel(true);
    expect(parcelLine()).toMatchObject({ qty: 3, amount: 9 });
    setState((s) => ({ ...s, session: { ...s.session, lines: [...s.session.lines, { ...dish("dosa", 1), id: "dosa-again" }] } }));
    expect(parcelLine()?.qty).toBe(4);
  });

  it("turns off and leaves the food lines alone", () => {
    setup({ mode: "bill", charge: 5 }, [dish("dosa", 2)]);
    setParcel(true);
    setParcel(false);
    expect(parcelOn()).toBe(false);
    expect(getState().session.lines.map((l) => l.productId)).toEqual(["dosa"]);
  });
});
