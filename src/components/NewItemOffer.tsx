// While billing: something was said (or typed) that isn't in the shop's list, but is
// in the ready list for the shop's type. A small offer appears above the heard words
// — "Add ‘ಮಸಾಲೆ ದೋಸೆ’ to your items?" — that never blocks billing and fades away by
// itself. The ready lists are only searched, never listened for: voice still knows
// only the shop's own items.
import { useEffect, useMemo, useState } from "react";
import { MASTER_CATALOG, type CatalogItem } from "../data/masterCatalog";
import { loadPack, type PackItem, type ShopType } from "../data/packs";
import { shopTypesOf, suggestNewItem } from "../lib/shopSetup";
import type { HeardEntry } from "../lib/store";
import { useStore } from "../lib/store";
import QuickAddSheet from "./QuickAddSheet";
import { Icon } from "./ui";

type PoolItem = CatalogItem & Partial<PackItem>;

const cache = new Map<string, Promise<PoolItem[]>>();

/** The shop's ready lists plus the common-items list, each item once. */
function loadPool(types: ShopType[]): Promise<PoolItem[]> {
  const k = types.join();
  let p = cache.get(k);
  if (!p) {
    p = Promise.all(types.map((t) => loadPack(t).catch(() => [] as PackItem[]))).then((packs) => {
      const seen = new Set<string>();
      const out: PoolItem[] = [];
      for (const c of [...packs.flat(), ...MASTER_CATALOG]) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        out.push(c);
      }
      return out;
    });
    cache.set(k, p);
  }
  return p;
}

/** What a heard phrase did, and whether it may be an item the shop doesn't have yet. */
const MAYBE: Partial<Record<HeardEntry["result"], number>> = { ignored: 0.82, command: 0.86, check: 0.92 };
const SHOW_MS = 14000;

export default function NewItemOffer() {
  const heard = useStore((s) => s.session.heard);
  const products = useStore((s) => s.products);
  const settingsTypes = useStore((s) => s.settings.shopTypes);
  const types = useMemo(() => shopTypesOf({ shopTypes: settingsTypes }), [settingsTypes]);
  const [pool, setPool] = useState<PoolItem[] | null>(null);
  const [offer, setOffer] = useState<{ id: string; item: PoolItem; text: string } | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState<{ item: PoolItem; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    void loadPool(types).then((p) => live && setPool(p));
    return () => {
      live = false;
    };
  }, [types]);

  // look at each new phrase once
  const last = heard[0];
  useEffect(() => {
    if (!last || !pool || dismissed.has(last.id) || Date.now() - last.at > 8000) return;
    const min = MAYBE[last.result];
    if (min === undefined) return;
    const item = suggestNewItem(last.text, pool, products, min);
    if (item) setOffer({ id: last.id, item, text: last.text });
  }, [last?.id, pool]);

  // it goes away by itself, and when what it offers is now in the shop
  useEffect(() => {
    if (!offer) return;
    const t = setTimeout(() => setOffer((o) => (o?.id === offer.id ? null : o)), SHOW_MS);
    return () => clearTimeout(t);
  }, [offer]);

  const dismiss = () => {
    if (offer) setDismissed((d) => new Set(d).add(offer.id));
    setOffer(null);
  };

  return (
    <>
      {offer && (
        <div className="add-offer" role="status" key={offer.id}>
          <span className="ao-text">
            Add <b className="kn">‘{offer.item.kn || offer.item.en}’</b> to your items?
            <span className="small muted"> {offer.item.en}</span>
          </span>
          <button
            type="button"
            className="btn sm primary"
            onClick={() => {
              setAdding({ item: offer.item, text: offer.text });
              dismiss();
            }}
          >
            <Icon.plus /> Add
          </button>
          <button type="button" className="icon-btn ao-x" aria-label="No, don't add it" onClick={dismiss}>
            ✕
          </button>
        </div>
      )}
      {adding && <QuickAddSheet item={adding.item} heard={adding.text} onClose={() => setAdding(null)} />}
    </>
  );
}
