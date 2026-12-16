import { useEffect, useMemo, useState } from "react";
import BarcodeLink from "../components/BarcodeLink";
import Scanner from "../components/Scanner";
import VoiceOrb, { type OrbMode } from "../components/VoiceOrb";
import { Icon, PinGate, Sheet } from "../components/ui";
import { findByBarcode, money, setPrice } from "../lib/billing";
import { keyWords } from "../lib/kannada";
import { forgetAliases } from "../lib/parser";
import { speak } from "../lib/sound";
import { getState, setState, uid, useStore } from "../lib/store";
import type { Product, Variant } from "../lib/types";
import { engine, onItemsCommand, toast, toggleListening, useVoice } from "../lib/voiceController";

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
  const products = useStore((s) => s.products);
  const voice = useVoice();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);

  const show = (id: string) => {
    setQ("");
    setFlash(id);
    setTimeout(() => document.getElementById(`prod-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 2500);
  };

  // voice commands on this page
  useEffect(
    () =>
      onItemsCommand((cmd) => {
        if (cmd.type === "scan") setScanning(true);
        else if (cmd.type === "new") setEditing(cmd.draft);
        else if (cmd.type === "ask") {
          const p = cmd.product;
          show(p.id);
          if (p.type === "loose") speak(`${p.kn} ${p.price} ರೂಪಾಯಿ`, `${p.name} ${p.price} rupees per ${p.unit}`);
          else speak(p.variants?.map((v) => `${v.label} ${v.price}`).join(", ") ?? "", p.variants?.map((v) => `${v.label} ${v.price} rupees`).join(", ") ?? "");
        } else if (cmd.type === "setPrice") {
          const p = cmd.product;
          show(p.id);
          if (cmd.needsSize) {
            toast({ kind: "warn", text: `Which size? Say e.g. “${p.name} ${p.variants?.[0]?.label} … rupayi”` });
            return;
          }
          const old = p.type === "loose" ? p.price : cmd.variant?.price;
          setPrice(p.id, cmd.price, cmd.variant?.id);
          toast({ kind: "ok", text: `${p.kn || p.name}${cmd.variant ? ` ${cmd.variant.label}` : ""}: ${money(old ?? 0)} → ${money(cmd.price)}` });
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

  const blank = (): Product => ({ id: uid(), name: "", kn: "", aliases: [], type: "loose", unit: "kg", price: 0 });

  const onScan = (code: string) => {
    setScanning(false);
    const hit = findByBarcode(getState(), code);
    if (hit) {
      setEditing(hit.product);
      return `${hit.product.name} · ${hit.variant.label}`;
    }
    setUnknownCode(code);
    return `New barcode ${code}`;
  };

  const listening = voice.status === "listening";
  const orbMode: OrbMode = voice.status === "error" ? "error" : listening ? "listening" : "off";

  return (
    <div>
      <div className="row" style={{ margin: "4px 0 12px" }}>
        <input className="field" placeholder="Search name or barcode" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn primary" onClick={() => setEditing(blank())} aria-label="Add item"><Icon.plus /></button>
      </div>
      <div className="stack">
        {list.map((p) => (
          <button key={p.id} id={`prod-${p.id}`} className={`list-item ${flash === p.id ? "flash" : ""}`} onClick={() => setEditing(p)}>
            <div className="grow">
              <div className="kn" style={{ fontSize: 17 }}>{p.kn || p.name}</div>
              <div className="small muted">
                {p.name} · {p.type === "loose" ? "Loose" : "Packed"}
                {p.variants?.some((v) => v.barcode) && " · ▮▯▮ barcode"}
              </div>
            </div>
            <div className="small" style={{ textAlign: "right", fontWeight: 700 }}>
              {p.type === "loose"
                ? `${money(p.price ?? 0)}/${unitShort(p)}`
                : p.variants?.map((v) => <div key={v.id}>{v.label} · {money(v.price)}</div>)}
            </div>
          </button>
        ))}
      </div>

      <div className="voice-bar">
        <button className="btn sm" onClick={() => setScanning(true)}>▮▯▮ Scan</button>
        <VoiceOrb size={78} mode={orbMode} level={() => engine.level()} onTap={toggleListening} />
        <div className="say-hint">
          {voice.interim ? (
            <b>{voice.interim}</b>
          ) : voice.error ? (
            voice.error
          ) : listening ? (
            <>Say <b>“sakkare bele 48”</b>, <b>“togari bele eshtu?”</b> or <b>“hosa product …”</b></>
          ) : (
            <>Tap the mic to change prices or add items by voice</>
          )}
        </div>
      </div>

      {editing && <ProductSheet product={editing} onClose={() => setEditing(null)} />}
      {scanning && <Scanner title="Scan a pack" onCode={onScan} onClose={() => setScanning(false)} />}
      {unknownCode && (
        <BarcodeLink
          code={unknownCode}
          onClose={() => setUnknownCode(null)}
          onLinked={(pid) => {
            setUnknownCode(null);
            toast({ kind: "ok", text: "Barcode linked ✓" });
            show(pid);
          }}
          onNew={() => {
            const id = uid();
            setEditing({ id, name: "", kn: "", aliases: [], type: "packed", variants: [{ id: `${id}-0`, label: "", size: 0, price: 0, barcode: unknownCode }] });
            setUnknownCode(null);
          }}
        />
      )}
    </div>
  );
}

function ProductSheet({ product, onClose }: { product: Product; onClose: () => void }) {
  const exists = useStore((s) => s.products.some((p) => p.id === product.id));
  const [p, setP] = useState<Product>(structuredClone(product));
  const [aliasText, setAliasText] = useState(product.aliases.filter((a) => a !== product.kn).join(", "));
  const [scanFor, setScanFor] = useState<number | null>(null);

  const setVariant = (i: number, patch: Partial<Variant>) =>
    setP((cur) => ({ ...cur, variants: cur.variants?.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));

  const valid =
    (p.name.trim() || p.kn.trim()) &&
    (p.type === "loose" ? (p.price ?? 0) > 0 : (p.variants?.length ?? 0) > 0 && p.variants!.every((v) => v.label.trim() && v.price > 0));

  const save = () => {
    const aliases = [p.kn, ...aliasText.split(",").map((a) => a.trim())].filter(Boolean);
    const cleanP: Product = { ...p, name: p.name.trim() || p.kn.trim(), kn: p.kn.trim(), aliases };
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
  };

  const remove = () => {
    setState((s) => ({ ...s, products: s.products.filter((x) => x.id !== p.id) }));
    onClose();
  };

  return (
    <Sheet title={exists ? "Edit item" : "New item"} onClose={onClose}>
      <label className="lbl">Kannada name · ಕನ್ನಡ ಹೆಸರು</label>
      <input className="field" value={p.kn} onChange={(e) => setP({ ...p, kn: e.target.value })} placeholder="ಸಕ್ಕರೆ" />
      <label className="lbl">English name</label>
      <input className="field" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Sugar" />
      <label className="lbl">Other names people say (comma separated) — learned names appear here too</label>
      <textarea className="field" rows={2} value={aliasText} onChange={(e) => setAliasText(e.target.value)} placeholder="sakkare, cheeni" />

      <label className="lbl">Type</label>
      <div className="chips">
        <button className={`chip ${p.type === "loose" ? "on" : ""}`} onClick={() => setP({ ...p, type: "loose", unit: p.unit ?? "kg", price: p.price ?? 0 })}>Loose (by weight)</button>
        <button
          className={`chip ${p.type === "packed" ? "on" : ""}`}
          onClick={() => setP({ ...p, type: "packed", variants: p.variants?.length ? p.variants : [{ id: uid(), label: "", size: 0, price: 0 }] })}
        >
          Packed (packets)
        </button>
      </div>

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
          <div className="small muted">Pack sizes — e.g. coffee 250 g and 500 g. Size in grams or ml (0 if none). Scan each pack's barcode once.</div>
          {p.variants?.map((v, i) => (
            <div key={v.id} className="card" style={{ padding: 10 }}>
              <div className="row">
                <input className="field" value={v.label} placeholder="250 g" onChange={(e) => setVariant(i, { label: e.target.value })} />
                <input className="field" inputMode="numeric" value={v.size || ""} placeholder="size" style={{ width: 76 }} onChange={(e) => setVariant(i, { size: parseFloat(e.target.value) || 0 })} />
                <input className="field" inputMode="decimal" value={v.price || ""} placeholder="₹" style={{ width: 76 }} onChange={(e) => setVariant(i, { price: parseFloat(e.target.value) || 0 })} />
                <button className="icon-btn" onClick={() => setP({ ...p, variants: p.variants?.filter((_, j) => j !== i) })} aria-label="Remove size">✕</button>
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                <input className="field" inputMode="numeric" value={v.barcode ?? ""} placeholder="Barcode (scan or type)" onChange={(e) => setVariant(i, { barcode: e.target.value.trim() || undefined })} />
                <button className="btn sm" onClick={() => setScanFor(i)}>▮▯▮ Scan</button>
              </div>
            </div>
          ))}
          <button className="btn sm" onClick={() => setP({ ...p, variants: [...(p.variants ?? []), { id: uid(), label: "", size: 0, price: 0 }] })}>
            <Icon.plus /> Add size
          </button>
          {(p.variants?.length ?? 0) > 1 && (
            <>
              <label className="lbl">If no size is said</label>
              <select className="field" value={p.defaultVariantId ?? ""} onChange={(e) => setP({ ...p, defaultVariantId: e.target.value || undefined })}>
                <option value="">Ask me which size</option>
                {p.variants?.map((v) => <option key={v.id} value={v.id}>Use {v.label || "?"}</option>)}
              </select>
            </>
          )}
        </div>
      )}

      <div className="row" style={{ marginTop: 16 }}>
        {exists && <button className="btn danger" onClick={remove}>Delete</button>}
        <button className="btn primary grow" disabled={!valid} onClick={save}>Save</button>
      </div>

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
