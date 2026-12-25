import { useEffect, useMemo, useRef, useState } from "react";
import AddProductSheet from "../components/AddProductSheet";
import { SaidWords, SaySheet } from "../components/SayItem";
import Scanner from "../components/Scanner";
import SetPricesSheet from "../components/SetPricesSheet";
import StarterPackSheet from "../components/StarterPackSheet";
import { bump, calm, foldAway, pulse, useFlipList } from "../components/feel";
import { More } from "../components/fx";
import { HoldButton, Segmented } from "../components/motion";
import { Icon, PinGate, SearchField, Sheet } from "../components/ui";
import { money, setPrice } from "../lib/billing";
import { PARCEL_ID } from "../lib/parcel";
import { missingPrice, shopTypesOf } from "../lib/shopSetup";
import { keyWords } from "../lib/kannada";
import { forgetAliases } from "../lib/parser";
import { clipText, type Said } from "../lib/sayItem";
import { saveAudioClip } from "../ml/learning";
import { speak } from "../lib/sound";
import { getState, setState, uid, useStore } from "../lib/store";
import type { Product, Variant } from "../lib/types";
import { onItemsCommand, toast } from "../lib/voiceController";

export default function ProductsScreen() {
  const pin = useStore((s) => s.settings.ownerPin);
  return (
    <PinGate pin={pin} what="Enter PIN to see and change items and prices">
      <Products />
    </PinGate>
  );
}

const unitShort = (p: Product) => (p.unit === "litre" ? "l" : "kg");

function Products() {
  const all = useStore((s) => s.products);
  // the parcel charge is a bill line, not an item the shop sells
  const products = useMemo(() => all.filter((p) => p.id !== PARCEL_ID), [all]);
  const [q, setQ] = useState("");
  const [finding, setFinding] = useState(false);
  const [editing, setEditing] = useState<{ p: Product; from: HTMLElement | null } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [fromList, setFromList] = useState(false);
  const [pricing, setPricing] = useState<string[] | "all" | null>(null);
  const shopTypes = useStore((s) => s.settings.shopTypes);
  const unpriced = useMemo(() => products.filter(missingPrice).length, [products]);

  const show = (id: string) => {
    setQ("");
    setFlash(id);
    setTimeout(() => document.getElementById(`prod-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 2500);
  };

  // price commands said in the + sheet ("sakkare bele 48", "togari bele eshtu?")
  useEffect(
    () =>
      onItemsCommand((cmd) => {
        if (cmd.type === "scan" || cmd.type === "new") setAdding(true);
        else if (cmd.type === "ask") {
          const p = cmd.product;
          show(p.id);
          if (p.type === "loose") speak(`${p.kn || p.name} ${p.price} ರೂಪಾಯಿ`, `${p.name} ${p.price} rupees per ${p.unit}`);
          else speak(p.variants?.map((v) => `${v.label} ${v.price} ರೂಪಾಯಿ`).join(", ") ?? "", p.variants?.map((v) => `${v.label} ${v.price} rupees`).join(", ") ?? "");
        } else if (cmd.type === "setPrice") {
          const p = cmd.product;
          show(p.id);
          if (cmd.needsSize) {
            toast({ kind: "warn", text: `Which size? Say e.g. “${p.name} ${p.variants?.[0]?.label} … rupayi”` });
            return;
          }
          const old = p.type === "loose" ? p.price : cmd.variant?.price;
          setPrice(p.id, cmd.price, cmd.variant?.id);
          toast({ kind: "ok", text: `${p.kn || p.name}${cmd.variant ? ` ${cmd.variant.label}` : ""}: ${money(old ?? 0)} to ${money(cmd.price)}` });
        }
      }),
    [],
  );

  const list = useMemo(() => {
    const k = keyWords(q).join("");
    if (!k) return products;
    return products.filter(
      (p) => [p.name, p.kn, ...p.aliases].some((a) => keyWords(a).join("").includes(k)) || p.variants?.some((v) => v.barcode?.includes(q.trim())),
    );
  }, [products, q]);
  // rows glide to close the gap when one is deleted (not while a search filters them)
  useFlipList(listRef, list.map((p) => p.id).join(), !q);

  return (
    <div>
      <div className="list-head">
        <div className="screen-title grow">Items <span className="count">{products.length}</span></div>
        <button className="btn primary add-btn" onClick={() => setAdding(true)} aria-label="Add item by voice, scan or typing">
          <Icon.plus /> Add
        </button>
      </div>
      <SearchField value={q} onChange={setQ} placeholder="Search items" onScan={() => setFinding(true)} />
      {!q && (
        <div className="items-actions">
          <button type="button" className="btn sm" onClick={() => setFromList(true)} aria-label="Add items from the ready list for your shop">
            <Icon.items /> Add from list
          </button>
          {unpriced > 0 && (
            <button type="button" className="btn sm price-need" onClick={() => setPricing("all")}>
              ₹ Set prices <span className="need-n">{unpriced}</span>
            </button>
          )}
        </div>
      )}
      <div className="stack rows" ref={listRef} style={{ position: "relative" }}>
        {q && list.length === 0 && <div className="empty-card"><div>No item matches “{q}”</div></div>}
        {list.map((p) => (
          <button key={p.id} id={`prod-${p.id}`} data-flip={p.id} className={`list-item ${flash === p.id ? "flash" : ""}`} onClick={(e) => setEditing({ p, from: e.currentTarget })}>
            <div className="grow">
              <div className="kn li-title">{p.kn || p.name}</div>
              <div className="small muted">
                {p.name}
                {p.variants?.some((v) => v.barcode) && ", has barcode"}
              </div>
            </div>
            <div className="small price-col">
              {p.type === "loose"
                ? (p.price ?? 0) > 0
                  ? `${money(p.price ?? 0)}/${unitShort(p)}`
                  : <span className="no-price">price?</span>
                : p.variants?.map((v) => (
                    <div key={v.id}>
                      {v.label}, {v.price > 0 ? money(v.price) : <span className="no-price">price?</span>}
                    </div>
                  ))}
            </div>
          </button>
        ))}
      </div>

      {finding && (
        <Scanner
          title="Find an item"
          onCode={(code) => {
            setFinding(false);
            setQ(code);
            return code;
          }}
          onClose={() => setFinding(false)}
        />
      )}
      {fromList && (
        <StarterPackSheet
          types={shopTypesOf({ shopTypes })}
          onClose={() => setFromList(false)}
          onDone={(added) => {
            setFromList(false);
            if (added.length) setTimeout(() => setPricing(added.map((p) => p.id)), 360);
          }}
        />
      )}
      {pricing && <SetPricesSheet ids={pricing === "all" ? undefined : pricing} onClose={() => setPricing(null)} />}
      {editing && <ProductSheet product={editing.p} from={editing.from} onClose={() => setEditing(null)} />}
      {adding && (
        <AddProductSheet
          onClose={() => setAdding(false)}
          onSaved={show}
          onEdit={(p) => {
            setAdding(false);
            setEditing({ p, from: document.getElementById(`prod-${p.id}`) });
          }}
        />
      )}
    </div>
  );
}

function ProductSheet({ product, from, onClose }: { product: Product; from: HTMLElement | null; onClose: () => void }) {
  const exists = useStore((s) => s.products.some((p) => p.id === product.id));
  const [p, setP] = useState<Product>(structuredClone(product));
  const [aliasText, setAliasText] = useState(product.aliases.filter((a) => a !== product.kn).join(", "));
  const [scanFor, setScanFor] = useState<number | null>(null);
  // the shop's own words for it (sayItem.ts): kept before, and said just now
  const [said, setSaid] = useState<Said[]>(() => (product.said ?? []).map((word) => ({ word, heard: word })));
  const [saying, setSaying] = useState(false);
  const all = useStore((s) => s.products);
  const others = useMemo(() => all.filter((x) => x.id !== product.id && x.id !== PARCEL_ID), [all, product.id]);

  const setVariant = (i: number, patch: Partial<Variant>) =>
    setP((cur) => ({ ...cur, variants: cur.variants?.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));

  const valid =
    (p.name.trim() || p.kn.trim()) &&
    (p.type === "loose" ? (p.price ?? 0) > 0 : (p.variants?.length ?? 0) > 0 && p.variants!.every((v) => v.label.trim() && v.price > 0));

  const save = () => {
    const words = said.map((s) => s.word);
    // a word taken off here is no longer one of its names
    const gone = new Set((product.said ?? []).filter((w) => !words.includes(w)));
    const typed = aliasText.split(",").map((a) => a.trim()).filter((a) => !gone.has(a));
    const aliases = [...new Set([p.kn.trim(), ...typed, ...words])].filter(Boolean);
    const cleanP: Product = { ...p, name: p.name.trim() || p.kn.trim(), kn: p.kn.trim(), aliases };
    if (words.length) cleanP.said = words;
    else delete cleanP.said;
    if (getState().settings.saveAudio) for (const s of said) if (s.clip) void saveAudioClip(clipText(s, cleanP.kn), s.clip).catch(() => {});
    if (cleanP.type === "loose") {
      delete cleanP.variants;
      delete cleanP.defaultVariantId;
    } else {
      delete cleanP.price;
      delete cleanP.unit;
    }
    // a barcode belongs to one pack only
    const codes = new Set(cleanP.variants?.map((v) => v.barcode).filter(Boolean));
    forgetAliases(product);
    setState((s) => {
      const stripped = s.products.map((x) =>
        x.id !== cleanP.id && x.variants?.some((v) => v.barcode && codes.has(v.barcode))
          ? { ...x, variants: x.variants.map((v) => (v.barcode && codes.has(v.barcode) ? { ...v, barcode: undefined } : v)) }
          : x,
      );
      return { ...s, products: exists ? stripped.map((x) => (x.id === cleanP.id ? cleanP : x)) : [...stripped, cleanP] };
    });
    toast({ kind: "ok", text: `${cleanP.kn || cleanP.name} saved` });
    onClose();
    // the form shrinks back into its row; then the row pulses: saved
    const k = calm("item-save", {}, bump("item-save"));
    setTimeout(() => pulse(document.getElementById(`prod-${cleanP.id}`), k, "accent"), from ? 340 : 60);
  };

  const remove = () => {
    // delete collapse: the form shrinks back into its row, the row folds away, the list closes up
    onClose();
    setTimeout(
      () => foldAway(document.getElementById(`prod-${p.id}`), () => setState((s) => ({ ...s, products: s.products.filter((x) => x.id !== p.id) }))),
      from ? 340 : 0,
    );
  };

  return (
    <Sheet title={exists ? "Edit item" : "New item"} onClose={onClose} from={from}>
      <label className="lbl">Kannada name</label>
      <input className="field" value={p.kn} onChange={(e) => setP({ ...p, kn: e.target.value })} placeholder="ಸಕ್ಕರೆ" />
      <label className="lbl">English name</label>
      <input className="field" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Sugar" />
      {(p.name.trim() || p.kn.trim()) && (
        <SaidWords words={said.map((s) => s.word)} onSay={() => setSaying(true)} onRemove={(w) => setSaid((c) => c.filter((s) => s.word !== w))} />
      )}

      <label className="lbl">Type</label>
      <Segmented<Product["type"]>
        label="Type"
        value={p.type}
        onChange={(t) =>
          t === "loose"
            ? setP({ ...p, type: "loose", unit: p.unit ?? "kg", price: p.price ?? 0 })
            : setP({ ...p, type: "packed", variants: p.variants?.length ? p.variants : [{ id: uid(), label: "", size: 0, price: 0 }] })
        }
        options={[
          { value: "loose", label: "Loose (by weight)" },
          { value: "packed", label: "Packed (packets)" },
        ]}
      />

      {p.type === "loose" ? (
        <div className="row" style={{ marginTop: 10 }}>
          <input className="field" inputMode="decimal" value={p.price || ""} placeholder="Price" onChange={(e) => setP({ ...p, price: parseFloat(e.target.value) || 0 })} />
          <select className="field" value={p.unit} onChange={(e) => setP({ ...p, unit: e.target.value as "kg" | "litre" })} style={{ width: 130 }}>
            <option value="kg">per kg</option>
            <option value="litre">per litre</option>
          </select>
        </div>
      ) : (
        <div className="stack" style={{ marginTop: 10 }}>
          <div className="small muted">Pack sizes, like coffee 250 g and 500 g. Size in grams or ml (0 if none). Scan each pack's barcode once.</div>
          {p.variants?.map((v, i) => (
            <div key={v.id} className="card" style={{ padding: 10 }}>
              <div className="row pack-size">
                <input className="field wide" value={v.label} placeholder="250 g" onChange={(e) => setVariant(i, { label: e.target.value })} />
                <input className="field" inputMode="numeric" value={v.size || ""} placeholder="size" onChange={(e) => setVariant(i, { size: parseFloat(e.target.value) || 0 })} />
                <input className="field" inputMode="decimal" value={v.price || ""} placeholder="₹" onChange={(e) => setVariant(i, { price: parseFloat(e.target.value) || 0 })} />
                <button className="icon-btn" onClick={() => setP({ ...p, variants: p.variants?.filter((_, j) => j !== i) })} aria-label="Remove size">✕</button>
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                <input className="field" inputMode="numeric" value={v.barcode ?? ""} placeholder="Barcode (scan or type)" onChange={(e) => setVariant(i, { barcode: e.target.value.trim() || undefined })} />
                <button className="btn sm" onClick={() => setScanFor(i)}><Icon.scan /> Scan</button>
              </div>
            </div>
          ))}
          <button className="btn sm" onClick={() => setP({ ...p, variants: [...(p.variants ?? []), { id: uid(), label: "", size: 0, price: 0 }] })}>
            <Icon.plus /> Add size
          </button>
        </div>
      )}

      {/* rare options, folded away (Hick's law): other spoken names, default pack size */}
      <More label="Other names, default size">
        <label className="lbl" style={{ margin: "0 2px" }}>Other names people say (comma between them). Names Opeska learns appear here too.</label>
        <textarea className="field" rows={2} value={aliasText} onChange={(e) => setAliasText(e.target.value)} placeholder="sakkare, cheeni" />
        {p.type === "packed" && (p.variants?.length ?? 0) > 1 && (
          <>
            <label className="lbl" style={{ margin: "0 2px" }}>If no size is said</label>
            <select className="field" value={p.defaultVariantId ?? ""} onChange={(e) => setP({ ...p, defaultVariantId: e.target.value || undefined })}>
              <option value="">Ask me which size</option>
              {p.variants?.map((v) => <option key={v.id} value={v.id}>Use {v.label || "?"}</option>)}
            </select>
          </>
        )}
      </More>

      <div className="row" style={{ marginTop: 16 }}>
        {exists && (
          <HoldButton className="danger" label={`Hold to delete ${p.kn || p.name}`} onConfirm={remove}>
            Hold to delete
          </HoldButton>
        )}
        <button className="btn primary grow" disabled={!valid} onClick={save}>Save</button>
      </div>

      {saying && (
        <SaySheet
          name={p.name.trim() || p.kn.trim()}
          unit={p.type === "loose" ? p.unit : undefined}
          others={others}
          onSaid={(s) => {
            setSaid((c) => [...c.filter((x) => x.word !== s.word), s]);
            setSaying(false);
          }}
          onClose={() => setSaying(false)}
        />
      )}
      {scanFor !== null && (
        <Scanner
          title="Scan this pack's barcode"
          onCode={(code) => {
            setVariant(scanFor, { barcode: code });
            setScanFor(null);
            return `Barcode ${code}`;
          }}
          onClose={() => setScanFor(null)}
        />
      )}
    </Sheet>
  );
}
