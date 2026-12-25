// Setting up a shop from the ready lists (shop-type packs), and the prices that
// come after: items picked from a list arrive without a price (there is no price
// list to copy from: every shop sets its own), and still work while billing.
import { loadPack, SHOP_TYPES, type PackItem, type ShopType } from "../data/packs";
import { MASTER_CATALOG, type CatalogItem } from "../data/masterCatalog";
import { addItem, findProduct, setPrice, startSession, updateLine } from "./billing";
import { STARTER_CATALOG } from "./catalog";
import { inShop, searchItems, searchShop, sizeFromLabel, spokenName } from "./catalogSearch";
import { keyWords } from "./kannada";
import { PARCEL_ID } from "./parcel";
import { buildItem, readAtoms } from "./parser";
import { getState, setState, uid, type State } from "./store";
import type { BillLine, Product, Settings } from "./types";

const KNOWN = new Set<string>(SHOP_TYPES.map((t) => t.id));

/** The shop's types; phones set up before shop types existed are grocery shops. */
export function shopTypesOf(settings: Partial<Settings> | undefined): ShopType[] {
  const t = (settings?.shopTypes ?? []).filter((x, i, a) => KNOWN.has(x) && a.indexOf(x) === i);
  return t.length ? t : ["grocery"];
}

/** Hotels and food stalls: parcel (take-away) applies to them. */
export const isFoodShop = (types: ShopType[]) => types.some((t) => t === "veg-hotel" || t === "nonveg-hotel" || t === "street-food");

const uniq = (xs: (string | undefined)[]) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of xs) {
    const v = x?.trim();
    if (!v) continue;
    const k = v.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
  }
  return out;
};

/**
 * A ready-list item as the shop's own product, without a price:
 *   loose  → sold per kg / litre;
 *   packed → one pack size per `sizes` entry ("500 g", "1 l");
 *   dishes sold by count (countUnit) → one size, "1 plate", used when no size is said.
 */
export function packItemToProduct(item: CatalogItem & Partial<Pick<PackItem, "countUnit" | "defaultSize">>, id = `c-${item.id}`): Product {
  const aliases = uniq([item.kn, item.knLatin, item.hi, ...item.aliases]);
  const base = { id, name: item.en, kn: item.kn, aliases, catalogId: item.id };
  if (item.type === "loose") return { ...base, type: "loose", unit: item.unit ?? "kg", price: 0 };
  const labels = item.countUnit ? [`1 ${item.countUnit}`] : item.sizes?.length ? item.sizes : ["1 pack"];
  const variants = labels.map((label, i) => ({ id: `${id}-${i}`, label, size: sizeFromLabel(label), price: 0 }));
  const p: Product = { ...base, type: "packed", variants };
  if (variants.length === 1) p.defaultVariantId = variants[0].id;
  // sold more than one way ("1 dozen" or "per kg"): the usual one when none is said
  else if (item.defaultSize) p.defaultVariantId = variants.find((v) => v.label === item.defaultSize)?.id;
  return p;
}

/** No price yet (or a pack size without one): shown as "price?" and asked once. */
export function missingPrice(p: Product): boolean {
  if (p.id === PARCEL_ID) return false;
  return p.type === "loose" ? !((p.price ?? 0) > 0) : !p.variants?.length || p.variants.some((v) => !(v.price > 0));
}

/**
 * The phone still has only the sample items a new install starts with (with their
 * sample prices, never changed). First-run setup replaces them with what the
 * shopkeeper picks, so a new shop never bills at made-up prices.
 */
export function isUntouchedStarter(products: Product[]): boolean {
  const starter = new Map(STARTER_CATALOG.map((p) => [p.id, p]));
  return products.every((p) => {
    if (p.id === PARCEL_ID) return true; // added by the parcel button, not an item
    const s = starter.get(p.id);
    if (!s || s.type !== p.type || s.price !== p.price) return false;
    return (p.variants ?? []).every((v) => s.variants?.find((x) => x.id === v.id)?.price === v.price);
  });
}

/** A sample item kept for its spoken names and pack sizes, with its sample prices taken off. */
function withoutPrices(p: Product, catalogId: string): Product {
  const out: Product = { ...p, aliases: [...p.aliases], catalogId };
  if (out.type === "loose") out.price = 0;
  else out.variants = out.variants?.map(({ barcode: _drop, ...v }) => ({ ...v, price: 0 }));
  return out;
}

export interface MergeResult {
  products: Product[];
  added: Product[];
}

/**
 * Add the picked items to the shop's list, skipping any it already has (by list id
 * or by the same Kannada/English name: two items with one name would confuse the
 * voice). With `replaceStarter`, the untouched sample items are dropped first; a
 * picked item that matches one keeps that sample's spoken names and pack sizes.
 */
export function mergePackItems(products: Product[], items: (CatalogItem & Partial<PackItem>)[], { replaceStarter = false } = {}): MergeResult {
  const starter = replaceStarter ? products.filter((p) => p.id !== PARCEL_ID) : [];
  const kept = replaceStarter ? products.filter((p) => p.id === PARCEL_ID) : [...products];
  const added: Product[] = [];
  const ids = new Set(kept.map((p) => p.id));
  for (const item of items) {
    if (inShop(item, kept) || inShop(item, added)) continue;
    const sample = starter.find((p) => inShop(item, [p]) && !added.some((a) => a.id === p.id));
    let p: Product;
    if (sample) p = withoutPrices(sample, item.id);
    else {
      let id = `c-${item.id}`;
      if (ids.has(id)) id = uid();
      p = packItemToProduct(item, id);
    }
    ids.add(p.id);
    added.push(p);
  }
  return { products: [...kept, ...added], added };
}

/** Save the picked items to the shop. Returns the ones that were new. */
export function addPackItemsToShop(items: (CatalogItem & Partial<PackItem>)[], opts?: { replaceStarter?: boolean }): Product[] {
  let added: Product[] = [];
  setState((s) => {
    const r = mergePackItems(s.products, items, opts);
    added = r.added;
    return { ...s, products: r.products };
  });
  return added;
}

/** Save prices typed in the "Set prices" list: key = product id, or `${productId}/${variantId}`. */
export function savePrices(prices: Record<string, number>) {
  setState((s) => ({
    ...s,
    products: s.products.map((p) => {
      if (p.type === "loose") {
        const v = prices[p.id];
        return v > 0 ? { ...p, price: v } : p;
      }
      if (!p.variants?.some((v) => prices[`${p.id}/${v.id}`] > 0)) return p;
      return { ...p, variants: p.variants.map((v) => (prices[`${p.id}/${v.id}`] > 0 ? { ...v, price: prices[`${p.id}/${v.id}`] } : v)) };
    }),
  }));
}

/** A bill line whose item had no price when it was billed. */
export function lineNeedsPrice(l: BillLine, p: Product | undefined): boolean {
  if (!p || l.rate > 0) return false;
  return p.type === "loose" || Boolean(l.variantId); // a pack without a size asks for the size first
}

/**
 * The shopkeeper typed the price on a "price?" line: save it to the item (once) and
 * price every open line of that item and size. A loose item billed by rupees
 * ("hattu rupayi kothambari") becomes that many rupees' worth.
 */
export function priceLine(lineId: string, price: number) {
  if (!(price > 0)) return;
  const s0 = getState();
  const line = s0.session.lines.find((l) => l.id === lineId);
  const p = line && findProduct(s0, line.productId);
  if (!line || !p) return;
  setPrice(p.id, price, p.type === "packed" ? line.variantId : undefined);
  for (const l of getState().session.lines) {
    if (l.productId !== p.id || l.rate > 0 || (p.type === "packed" && l.variantId !== line.variantId)) continue;
    // A "₹10 worth" line said before the item had a price holds the rupees in qty
    // (byAmount, rate 0): now qty = rupees / price. Older lines may only have it in heard.
    const rupees =
      p.type !== "loose" ? undefined
      : l.byAmount ? l.qty
      : readAtoms(keyWords(l.heard)).find((a) => a.unit === "rs" && !a.guess)?.value;
    updateLine(l.id, rupees ? { rate: price, qty: Math.round((rupees / price) * 1000) / 1000, byAmount: true } : { rate: price });
  }
}

/**
 * A new item was just saved from the "Add … to your items?" offer on the Bill
 * screen: add it to the open bill with the quantity that was said.
 */
export function billNewItem(product: Product, heard: string): BillLine | undefined {
  const s = getState();
  if (s.session.status === "review") return undefined;
  if (s.session.status === "idle") startSession();
  const item = buildItem(product, readAtoms(keyWords(heard)), heard, 1);
  addItem(item);
  return getState().session.lines.at(-1);
}

/** The words that were said for an item, kept as one of its spoken names. */
export function heardName(heard: string): string {
  return spokenName(heard).trim();
}

/** How many of the shop's items still have no price. */
export const unpricedCount = (s: State) => s.products.filter(missingPrice).length;

/**
 * Was an item said that the shop doesn't have, but that is in its ready list(s)?
 * Then "Add … to your items?" is offered. Never when the shop already has
 * something that sounds like it, and only for a clear match.
 */
export function suggestNewItem<T extends CatalogItem>(text: string, pool: readonly T[], products: Product[], min = 0.82): T | undefined {
  if (searchShop(text, products, 1).length) return undefined;
  const hit = searchItems(text, pool, { limit: 1, min, skip: (c) => inShop(c, products) })[0];
  return hit?.item;
}

export type PoolItem = CatalogItem & Partial<PackItem>;
const pools = new Map<string, Promise<PoolItem[]>>();

/** The shop's ready lists plus the common-items list, each item once. */
export function loadPool(types: ShopType[]): Promise<PoolItem[]> {
  const k = types.join();
  let p = pools.get(k);
  if (!p) {
    p = Promise.all(types.map((t) => loadPack(t).catch(() => [] as PackItem[]))).then((packs) => {
      const byId = new Map<string, PoolItem>();
      for (const c of [...packs.flat(), ...MASTER_CATALOG]) if (!byId.has(c.id)) byId.set(c.id, c);
      return [...byId.values()];
    });
    pools.set(k, p);
  }
  return p;
}

/**
 * Ready-list items the shop hasn't ticked, as products without a price, for a second reading of a
 * sentence the shop's own list doesn't explain. None whose name the shop already uses for something else.
 */
export function unticked(pool: readonly PoolItem[], products: Product[]): { item: PoolItem; product: Product }[] {
  const names = (p: Product) => [p.kn, p.name, ...p.aliases].map((n) => keyWords(n).join("")).filter(Boolean);
  const used = new Set(products.flatMap(names));
  const ids = new Set(products.map((p) => p.id));
  return pool
    .filter((c) => !inShop(c, products))
    .map((item) => ({ item, product: packItemToProduct(item) }))
    .filter(({ product }) => !ids.has(product.id) && !names(product).some((n) => used.has(n)));
}
