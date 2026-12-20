// Starter pack picker: instead of adding items one by one, the shopkeeper ticks
// them from the ready list of their shop type(s). Everyday items come ticked; items
// the shop already has show as added. Only what is ticked goes into the shop's own
// list (and only that list is listened for while billing). Prices come after.
import { useEffect, useMemo, useRef, useState } from "react";
import { loadPack, SHOP_TYPES, type PackItem, type ShopType } from "../data/packs";
import { inShop, searchItems } from "../lib/catalogSearch";
import { keyWords } from "../lib/kannada";
import { addPackItemsToShop } from "../lib/shopSetup";
import { useStore } from "../lib/store";
import type { Product } from "../lib/types";
import { toast } from "../lib/voiceController";
import AddProductSheet from "./AddProductSheet";
import { CheckDraw } from "./fx";
import { haptic, RollingNumber, Segmented, Skeleton, SkeletonRow } from "./motion";
import { Icon, Sheet } from "./ui";

/** "½ inch (6 m) · ¾ inch (6 m) +7": hardware items have many sizes, show the first two */
const sizesText = (sizes?: string[]) => (sizes && sizes.length > 3 ? `${sizes.slice(0, 2).join(" · ")} +${sizes.length - 2}` : sizes?.join(" · "));

interface Props {
  types: ShopType[];
  /** first-run setup: the untouched sample items are replaced by what is picked */
  replaceStarter?: boolean;
  onClose: () => void;
  /** after adding: the new items (to price next) */
  onDone: (added: Product[]) => void;
  /** first-run setup: a quieter "Skip" instead of closing */
  skipLabel?: string;
}

const key = (t: ShopType, id: string) => `${t}/${id}`;
const count = (n: number) => String(n);

/** Kannada first, then English, Hindi and the spoken forms: what a search can match. */
function names(c: PackItem) {
  return [c.kn, c.en, c.knLatin, c.hi, ...c.aliases].map((x) => keyWords(x).join("")).filter(Boolean);
}

export default function StarterPackSheet({ types, replaceStarter = false, onClose, onDone, skipLabel }: Props) {
  const products = useStore((s) => s.products);
  const ready = useMemo(() => types.filter((t) => SHOP_TYPES.find((x) => x.id === t)?.ready), [types]);
  const [packs, setPacks] = useState<Partial<Record<ShopType, PackItem[]>>>({});
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<ShopType>(ready[0] ?? "grocery");
  const [q, setQ] = useState("");
  /** an item the shop adds by hand, because it is not in the ready list (the name typed so far) */
  const [adding, setAdding] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const seeded = useRef(new Set<ShopType>());
  const listRef = useRef<HTMLDivElement>(null);

  // What the shop already has (in setup, the sample items don't count: they are replaced).
  const have = replaceStarter ? [] : products;
  const added = (c: PackItem) => inShop(c, have);

  useEffect(() => {
    let live = true;
    Promise.all(ready.map(async (t) => [t, await loadPack(t)] as const))
      .then((all) => live && setPacks(Object.fromEntries(all)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [ready]);

  // tick the everyday items once per list, as it arrives
  useEffect(() => {
    const next = new Set(picked);
    let changed = false;
    for (const t of ready) {
      const items = packs[t];
      if (!items || seeded.current.has(t)) continue;
      seeded.current.add(t);
      for (const c of items) {
        if (!c.popular || added(c)) continue;
        next.add(key(t, c.id));
        changed = true;
      }
    }
    if (changed) setPicked(next);
  }, [packs]);

  const items = packs[tab];
  const loading = !items && !failed;

  // search: the shop's spoken-name matching, plus plain "contains" for short words ("dal")
  const shown = useMemo(() => {
    if (!items) return [];
    const k = keyWords(q).join("");
    if (!k) return items;
    const hit = new Set(searchItems(q, items, { limit: 400, min: 0.62 }).map((h) => h.item.id));
    return items.filter((c) => hit.has(c.id) || names(c).some((n) => n.includes(k)));
  }, [items, q]);

  const groups = useMemo(() => {
    const m = new Map<string, PackItem[]>();
    for (const c of shown) m.set(c.category, [...(m.get(c.category) ?? []), c]);
    return [...m.entries()];
  }, [shown]);

  const total = picked.size;
  const inTab = (t: ShopType) => [...picked].filter((k) => k.startsWith(`${t}/`)).length;

  const toggle = (c: PackItem) => {
    haptic(6);
    setPicked((cur) => {
      const n = new Set(cur);
      const k = key(tab, c.id);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  };
  const setAll = (list: PackItem[], on: boolean) => {
    haptic(8);
    setPicked((cur) => {
      const n = new Set(cur);
      for (const c of list) {
        if (added(c)) continue;
        if (on) n.add(key(tab, c.id));
        else n.delete(key(tab, c.id));
      }
      return n;
    });
  };

  const confirm = () => {
    const chosen: PackItem[] = [];
    for (const t of ready) for (const c of packs[t] ?? []) if (picked.has(key(t, c.id))) chosen.push(c);
    const done = addPackItemsToShop(chosen, { replaceStarter });
    haptic([12, 30, 18]);
    toast({ kind: "ok", text: done.length ? `Added ${done.length} items · ಸೇರಿಸಲಾಗಿದೆ` : "These items are already in your list" });
    onDone(done);
  };

  const jump = (cat: string) => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-cat="${CSS.escape(cat)}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <Sheet title="Pick your items · ಸಾಮಾನು ಆರಿಸಿ" onClose={onClose} className="full pack-sheet">
      <div className="pack-top">
        <div className="small muted">
          Tick what you sell. Everyday items are already ticked. You set your own prices next — nothing is priced for you.
        </div>
        {ready.length > 1 && (
          <Segmented<ShopType>
            label="Shop type"
            value={tab}
            onChange={(t) => {
              setTab(t);
              setQ("");
              listRef.current?.closest(".sheet")?.scrollTo({ top: 0 });
            }}
            options={ready.map((t) => {
              const info = SHOP_TYPES.find((x) => x.id === t)!;
              return { value: t, label: <span className="pack-tab">{info.kn}<small>{inTab(t)} ticked</small></span>, aria: `${info.en}, ${inTab(t)} ticked` };
            })}
          />
        )}
        <label className="pack-search">
          <Icon.search />
          <input
            type="search"
            className="field"
            placeholder="Search: ಅಕ್ಕಿ, togari, atta, dosa…"
            aria-label="Search the list"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        {!q && groups.length > 1 && (
          <div className="chips cat-chips" aria-label="Jump to a section">
            {groups.map(([cat, list]) => {
              const n = list.filter((c) => picked.has(key(tab, c.id))).length;
              return (
                <button key={cat} type="button" className={`chip sm ${n ? "on" : ""}`} onClick={() => jump(cat)}>
                  {cat}
                  {n > 0 && <span className="chip-n">{n}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="pack-list" ref={listRef} aria-busy={loading}>
        {loading && (
          <div className="stack" aria-hidden>
            <Skeleton w={140} h={14} style={{ margin: "14px 2px 4px" }} />
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow lines={1} />
            <Skeleton w={110} h={14} style={{ margin: "14px 2px 4px" }} />
            <SkeletonRow />
            <SkeletonRow lines={1} />
            <span className="sr-only" role="status">Loading the list…</span>
          </div>
        )}
        {failed && <div className="note warn">Couldn't open the list. Check your connection once and try again.</div>}
        {items && items.length === 0 && (
          <div className="empty-card"><div>This list is being prepared. Add items one by one from the Items screen for now.</div></div>
        )}
        {items && q && shown.length === 0 && (
          <div className="empty-card stack">
            <div>“{q}” isn't in the ready list.</div>
            <button type="button" className="btn primary" onClick={() => setAdding(q)}>
              <Icon.plus /> Add “{q}” as your own item
            </button>
          </div>
        )}

        {groups.map(([cat, list]) => {
          const free = list.filter((c) => !added(c));
          const on = free.filter((c) => picked.has(key(tab, c.id))).length;
          const all = free.length > 0 && on === free.length;
          return (
            <section key={cat} className="pack-group" data-cat={cat} aria-label={cat}>
              <div className="pack-head">
                <div className="grow">
                  <b>{cat}</b>
                  <span className="small muted"> · {on} of {free.length}</span>
                </div>
                {free.length > 0 && (
                  <button type="button" className="btn sm ghost-btn" onClick={() => setAll(free, !all)} aria-label={`${all ? "Clear" : "Select all in"} ${cat}`}>
                    {all ? "Clear" : "Select all"}
                  </button>
                )}
              </div>
              <div className="stack rows">
                {list.map((c) => {
                  const isAdded = added(c);
                  const isOn = isAdded || picked.has(key(tab, c.id));
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="checkbox"
                      aria-checked={isOn}
                      aria-disabled={isAdded}
                      className={`list-item pack-item ${isOn ? "on" : ""} ${isAdded ? "added" : ""}`}
                      onClick={() => !isAdded && toggle(c)}
                    >
                      <span className="tick-box" aria-hidden>{isOn && <CheckDraw size={18} ring={false} />}</span>
                      <span className="grow">
                        <span className="kn li-title">{c.kn}</span>
                        <span className="small muted pi-sub">{c.en}{c.hi && c.hi.toLowerCase() !== c.en.toLowerCase() ? ` · ${c.hi}` : ""}</span>
                      </span>
                      <span className="small muted pi-size">
                        {isAdded ? <b className="added-tag">Added</b> : c.type === "loose" ? `per ${c.unit ?? "kg"}` : c.countUnit ? `per ${c.countUnit}` : sizesText(c.sizes)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
        {items && !loading && !(q && shown.length === 0) && (
          <button type="button" className="list-item create own-item" onClick={() => setAdding(q)}>
            <Icon.plus />
            <span className="grow">
              <b>Something missing? Add your own item</b>
              <span className="small muted"> · any name, size and price</span>
            </span>
          </button>
        )}
      </div>

      <div className="pack-foot">
        <button type="button" className="btn" onClick={onClose}>{skipLabel ?? "Cancel"}</button>
        <button type="button" className="btn primary grow" disabled={!total || loading} onClick={confirm}>
          Add <RollingNumber value={total} format={count} /> {total === 1 ? "item" : "items"}
        </button>
      </div>
      {adding !== null && (
        <AddProductSheet
          initialQuery={adding}
          onClose={() => setAdding(null)}
          onSaved={() => {
            setAdding(null);
            toast({ kind: "ok", text: "Added to your items" });
          }}
          onEdit={() => setAdding(null)}
        />
      )}
    </Sheet>
  );
}
