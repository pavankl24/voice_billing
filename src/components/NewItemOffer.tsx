// While billing: something was said (or typed) that isn't in the shop's list, but is
// in the ready list for the shop's type. A small offer appears above the heard words
// — "Add ‘ಮಸಾಲೆ ದೋಸೆ’ to your items?" — that never blocks billing and fades away by
// itself. The ready lists are only searched, never listened for: voice still knows
// only the shop's own items. Something said with an amount ("ಅರ್ಧ ಕೆಜಿ ರಾಜ್ಮಾ",
// "ಎರಡು ಪ್ಯಾಕೆಟ್ ...") that is in no list at all is offered too, as the shop's own new item.
import { useEffect, useMemo, useState } from "react";
import { MASTER_CATALOG, type CatalogItem } from "../data/masterCatalog";
import { loadPack, type PackItem, type ShopType } from "../data/packs";
import { searchShop, spokenName } from "../lib/catalogSearch";
import { keyWords } from "../lib/kannada";
import { unitOf } from "../lib/numbers";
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

/** Words people say to each other at the counter: never offered as an item name. */
const TALK = new Set(["anna", "akka", "amma", "appa", "sir", "madam", "swalpa", "solpa", "beku", "beda", "kodi", "kodu", "haaku", "haki", "maadi", "illa", "ide", "eshtu", "yaake", "bega", "ok", "sari"]);

/**
 * An item said with a unit or rupee amount that is in no ready list: offer it as the
 * shop's own new item, named the way it was said. Loose (kg/litre) when a weight or
 * volume was said, otherwise sold by piece/packet.
 */
function ownItem(text: string, products: Parameters<typeof searchShop>[1]): PoolItem | undefined {
  const words = keyWords(text);
  const units = words.map(unitOf).filter(Boolean);
  if (!units.length) return undefined;
  const name = spokenName(text).trim();
  const nameKeys = keyWords(name);
  if (!name || name.length < 2 || name.length > 40 || nameKeys.length > 4 || nameKeys.every((w) => TALK.has(w))) return undefined;
  if (searchShop(name, products, 1)[0]?.score >= 0.82) return undefined;
  const kannada = /[\u0C80-\u0CFF]/.test(name);
  const weight = units.find((u) => u === "kg" || u === "g" || u === "l" || u === "ml");
  const id = `own-${nameKeys.join("-")}`;
  return weight
    ? { id, en: kannada ? "" : name, kn: kannada ? name : "", knLatin: "", hi: "", aliases: [name], type: "loose", unit: weight === "l" || weight === "ml" ? "litre" : "kg" }
    : { id, en: kannada ? "" : name, kn: kannada ? name : "", knLatin: "", hi: "", aliases: [name], type: "packed", sizes: [units.includes("packet") ? "1 packet" : "1 piece"] };
}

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
    const item = suggestNewItem(last.text, pool, products, min) ?? (last.result === "ignored" ? ownItem(last.text, products) : undefined);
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
