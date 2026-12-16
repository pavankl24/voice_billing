// Looks up a scanned barcode in Open Food Facts (free, open product database, no
// account or key). Only the barcode number is sent. Many Indian packs are listed,
// not all: when nothing is found the shopkeeper says or types the name instead.

export interface OnlineProduct {
  /** "Britannia Good Day Cashew" */
  name: string;
  /** "500 g", "1 l" — when the database knows the pack size */
  size?: string;
}

const cache = new Map<string, OnlineProduct | null>();

/** "500 G", "500g", "1 Ltr", "200 ML" → "500 g", "1 l", "200 ml" */
export function sizeLabel(quantity?: string): string | undefined {
  const m = quantity?.toLowerCase().match(/([\d.]+)\s*(kg|gm|g|ml|ltr|litre|liter|l)\b/);
  if (!m) return undefined;
  const unit = m[2] === "gm" ? "g" : m[2] === "ltr" || m[2] === "litre" || m[2] === "liter" ? "l" : m[2];
  return `${parseFloat(m[1])} ${unit}`;
}

/** Product name and size for a barcode, or null (not found, offline, or slower than 4 s). */
export async function lookupBarcode(code: string, timeoutMs = 4000): Promise<OnlineProduct | null> {
  if (!/^\d{6,14}$/.test(code)) return null;
  if (cache.has(code)) return cache.get(code) ?? null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${code}?fields=product_name,brands,quantity`,
      { signal: ctrl.signal },
    );
    if (!res.ok) {
      if (res.status === 404) cache.set(code, null);
      return null;
    }
    const j = await res.json();
    const p = j?.product;
    const name = typeof p?.product_name === "string" ? p.product_name.trim() : "";
    if (j?.status !== 1 || !name) {
      cache.set(code, null);
      return null;
    }
    const brand = typeof p.brands === "string" ? p.brands.split(",")[0].trim() : "";
    const full = brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name;
    const found: OnlineProduct = { name: full, size: sizeLabel(p.quantity) };
    cache.set(code, found);
    return found;
  } catch {
    return null; // offline or timed out: don't cache, try again next time
  } finally {
    clearTimeout(timer);
  }
}
