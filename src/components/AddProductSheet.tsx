// The + button on the Items page: add an item by voice, typing or barcode.
//   1. Say the name ("ಕಡಲೆ ಬೀಜ", "surf excel", "atta") → items it could be:
//      ones the shop already has, suggestions from the common-items list, and
//      always "Create new". Tap one (or say its number).
//   2. Say it the way the shop says it (SayItem.tsx). Skipped when the name was already
//      spoken in step 1, unless recordings are kept for training.
//   3. Say the price ("nalavattaidu", "ainooru gram eppattu") → "sari" saves.
//   Scan: known barcode → that item; unknown → looked up online → prefilled.
import { useEffect, useMemo, useRef, useState } from "react";
import type { CatalogItem } from "../data/masterCatalog";
import { findByBarcode, money } from "../lib/billing";
import { inShop, searchCatalog, searchShop, sizeFromLabel, spokenName } from "../lib/catalogSearch";
import { parseItemsCommand, readPriceSpeech } from "../lib/itemsVoice";
import { hasKannada, keyWords, transliterate } from "../lib/kannada";
import { isNumberWord, readNumber } from "../lib/numbers";
import { lookupBarcode } from "../lib/openFoodFacts";
import { clipText, readSaid, type Said } from "../lib/sayItem";
import { beep } from "../lib/sound";
import { getState, setState, uid, useStore } from "../lib/store";
import type { Product } from "../lib/types";
import {
  engine, listenNow, onAddSpeech, runItemsCommand, setVoiceContext, stopListening, toast, toggleListening, useVoice, voiceContext,
} from "../lib/voiceController";
import { saveAudioClip } from "../ml/learning";
import BarcodeLink from "./BarcodeLink";
import MicBanner, { useMicState } from "./MicBanner";
import SayItem, { SaidWords } from "./SayItem";
import Scanner from "./Scanner";
import VoiceOrb, { type OrbMode } from "./VoiceOrb";
import { Segmented, SkeletonRow } from "./motion";
import { Icon, SearchField, Sheet } from "./ui";

interface SizeRow {
  label: string;
  price: number;
  barcode?: string;
}

interface Draft {
  name: string;
  kn: string;
  aliases: string[];
  type: "loose" | "packed";
  unit: "kg" | "litre";
  price: number;
  sizes: SizeRow[];
  catalogId?: string;
  /** scanned but not found anywhere: offer "it's one of my items" */
  barcode?: string;
  /** the shop's own words for it, said aloud */
  said: Said[];
}

const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

function fromCatalog(c: CatalogItem): Draft {
  return {
    name: c.en,
    kn: c.kn,
    aliases: [c.knLatin, c.hi, ...c.aliases].filter(Boolean),
    type: c.type,
    unit: c.unit ?? "kg",
    price: 0,
    sizes: (c.sizes ?? ["1 pack"]).map((label) => ({ label, price: 0 })),
    catalogId: c.id,
    said: [],
  };
}

function fromSpoken(text: string): Draft {
  const said = spokenName(text) || text.trim();
  const kn = hasKannada(said) ? said : "";
  return {
    name: title(transliterate(said)),
    kn,
    aliases: said ? [said] : [],
    type: "loose",
    unit: "kg",
    price: 0,
    sizes: [{ label: "1 pack", price: 0 }],
    said: [],
  };
}

const priceOk = (d: Draft) => (d.type === "loose" ? d.price > 0 : d.sizes.some((s) => s.price > 0 && s.label.trim()));
const nameOk = (d: Draft) => Boolean(d.name.trim() || d.kn.trim());

/** "ondu" / "2" / "first" alone → pick that suggestion (1-based) */
function pickedNumber(text: string): number | undefined {
  const w = keyWords(text);
  if (w.length !== 1) return undefined;
  if (/^\d$/.test(w[0])) return Number(w[0]);
  if (!isNumberWord(w[0])) return undefined;
  const n = readNumber(w, 0)?.value;
  return n && Number.isInteger(n) && n <= 9 ? n : undefined;
}

interface Props {
  onClose: () => void;
  /** after saving: highlight the new item in the list */
  onSaved: (productId: string) => void;
  /** an item the shop already has was picked: open it for editing */
  onEdit: (p: Product) => void;
  /** start with this name typed in (e.g. a search that found nothing in the ready list) */
  initialQuery?: string;
}

export default function AddProductSheet({ onClose, onSaved, onEdit, initialQuery }: Props) {
  const products = useStore((s) => s.products);
  const voice = useVoice();
  const [query, setQuery] = useState(initialQuery ?? "");
  const [draft, setDraft] = useState<Draft | null>(null);
  /** the "say it your way" step is open for the draft */
  const [saying, setSaying] = useState(false);
  /** the name being searched was spoken, not typed */
  const spokenQuery = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [looking, setLooking] = useState<string | null>(null);
  const [linkCode, setLinkCode] = useState<string | null>(null);

  const shopHits = useMemo(() => (query ? searchShop(query, products, 3) : []), [query, products]);
  const catHits = useMemo(() => (query ? searchCatalog(query, 5, (c) => inShop(c, products)) : []), [query, products]);
  const newName = spokenName(query) || query.trim();

  // The mic listens as soon as the sheet opens (once the phone allows it);
  // everything heard comes here.
  const [mic, setMic] = useMicState();
  useEffect(() => {
    // the page that opened this sheet gets the mic back when it closes
    const before = voiceContext();
    setVoiceContext("add");
    return () => {
      stopListening();
      setVoiceContext(before === "add" ? "items" : before);
    };
  }, []);
  useEffect(() => {
    if (mic === "granted") listenNow();
  }, [mic]);

  /** An item was picked (or a new one named): its own-words step comes before the price. */
  const pick = (d: Draft) => {
    const r = spokenQuery.current ? readSaid(query, products) : undefined;
    const said = r?.ok ? [r.said] : [];
    setDraft({ ...d, said });
    setSaying(!said.length || getState().settings.saveAudio);
  };

  const save = (d: Draft) => {
    if (!nameOk(d) || !priceOk(d)) {
      toast({ kind: "warn", text: nameOk(d) ? "Add a price first" : "Add a name first" });
      return;
    }
    const id = uid();
    const kn = d.kn.trim();
    const name = d.name.trim() || title(transliterate(kn));
    const said = [...new Set(d.said.map((s) => s.word))];
    const aliases = [...new Set([kn, ...d.aliases, ...said].map((a) => a.trim()).filter(Boolean))];
    const p: Product =
      d.type === "loose"
        ? { id, name, kn, aliases, type: "loose", unit: d.unit, price: d.price }
        : {
            id, name, kn, aliases, type: "packed",
            variants: d.sizes
              .filter((s) => s.price > 0 && s.label.trim())
              .map((s, i) => ({ id: `${id}-${i}`, label: s.label.trim(), size: sizeFromLabel(s.label), price: s.price, barcode: s.barcode })),
          };
    if (d.catalogId) p.catalogId = d.catalogId;
    if (said.length) p.said = said;
    if (getState().settings.saveAudio) for (const s of d.said) if (s.clip) void saveAudioClip(clipText(s, kn), s.clip).catch(() => {});
    // a barcode belongs to one pack only
    const codes = new Set(p.variants?.map((v) => v.barcode).filter(Boolean));
    setState((s) => ({
      ...s,
      products: [
        ...s.products.map((x) =>
          x.variants?.some((v) => v.barcode && codes.has(v.barcode))
            ? { ...x, variants: x.variants.map((v) => (v.barcode && codes.has(v.barcode) ? { ...v, barcode: undefined } : v)) }
            : x,
        ),
        p,
      ],
    }));
    if (getState().settings.beep) beep("ok");
    const what = p.type === "loose" ? `${money(p.price ?? 0)}/${p.unit === "litre" ? "l" : "kg"}` : p.variants!.map((v) => `${v.label} ${money(v.price)}`).join(", ");
    toast({ kind: "ok", text: `Saved ${kn || name}, ${what}` });
    onSaved(id);
    setDraft(null);
    setQuery("");
  };

  // ── voice ──
  const onFindSpeech = (alts: string[]) => {
    for (const alt of alts) {
      const cmd = parseItemsCommand(alt, products);
      if (cmd?.type === "scan") return setScanning(true);
      if (cmd?.type === "setPrice" && !cmd.needsSize) {
        onClose(); // "sakkare bele 48": change a price, like before
        runItemsCommand(cmd);
        return;
      }
    }
    const n = pickedNumber(alts[0]);
    if (n !== undefined && query) {
      const all = [...shopHits.map((h) => ({ shop: h.item })), ...catHits.map((h) => ({ cat: h.item }))];
      const hit = all[n - 1];
      if (hit && "shop" in hit && hit.shop) return onEdit(hit.shop);
      if (hit && "cat" in hit && hit.cat) return pick(fromCatalog(hit.cat));
      if (n === all.length + 1) return pick(fromSpoken(query)); // the last row: Create new
    }
    // the name: the alternative that matches something best
    let bestAlt = alts[0];
    let bestScore = -1;
    for (const a of alts) {
      const s = Math.max(searchCatalog(a, 1)[0]?.score ?? 0, searchShop(a, products, 1)[0]?.score ?? 0);
      if (s > bestScore) {
        bestScore = s;
        bestAlt = a;
      }
    }
    spokenQuery.current = true;
    setQuery(bestAlt);
  };

  const onPriceSpeech = (alts: string[], d: Draft) => {
    const ps = readPriceSpeech(alts[0]);
    if (ps.back) return setDraft(null);
    let next = d;
    if (ps.price !== undefined) {
      if (d.type === "loose") {
        next = { ...d, price: ps.price, unit: ps.perUnit ?? d.unit };
      } else {
        const sizes = [...d.sizes];
        let i = ps.size !== undefined ? sizes.findIndex((r) => sizeFromLabel(r.label) === ps.size) : sizes.findIndex((r) => !r.price);
        if (i < 0 && ps.size) {
          const label = ps.size >= 1000 ? `${ps.size / 1000} ${ps.perUnit === "litre" ? "l" : "kg"}` : `${ps.size} ${ps.perUnit === "litre" ? "ml" : "g"}`;
          sizes.push({ label, price: 0 });
          i = sizes.length - 1;
        }
        if (i < 0) i = 0;
        if (!sizes[i]) sizes[i] = { label: "1 pack", price: 0 };
        sizes[i] = { ...sizes[i], price: ps.price };
        next = { ...d, sizes };
      }
      setDraft(next);
      if (getState().settings.beep) beep("ok");
    } else if (!ps.save) {
      if (!nameOk(d)) {
        // no name yet (barcode not found): the words are the name
        const said = spokenName(alts[0]) || alts[0];
        setDraft({ ...d, name: title(transliterate(said)), kn: hasKannada(said) ? said : d.kn, aliases: [said] });
      } else toast({ kind: "info", text: `Heard “${alts[0]}”. Now say the price, like “nalavattaidu”` });
      return;
    }
    if (ps.save) save(next);
  };

  const handler = useRef<(alts: string[]) => void>(() => {});
  handler.current = (alts) => {
    if (saying) return; // SayItem is listening
    if (draft) onPriceSpeech(alts, draft);
    else onFindSpeech(alts);
  };
  useEffect(() => onAddSpeech((h) => handler.current(h.alts)), []);

  // ── barcode ──
  const onScan = (code: string) => {
    setScanning(false);
    const hit = findByBarcode(getState(), code);
    if (hit) {
      toast({ kind: "info", text: `Already in your list: ${hit.product.kn || hit.product.name}, ${hit.variant.label}` });
      onEdit(hit.product);
      return;
    }
    setLooking(code);
    lookupBarcode(code).then((found) => {
      setLooking(null);
      if (found) {
        // the common-items list may know its Kannada name ("Surf Excel" → ಸರ್ಫ್ ಪುಡಿ)
        const m = searchCatalog(found.name, 1)[0];
        const known = m && m.score >= 0.85 ? m.item : undefined;
        setDraft({
          name: found.name,
          kn: known?.kn ?? "",
          aliases: [found.name, ...(known ? [known.knLatin] : [])],
          type: "packed",
          unit: "kg",
          price: 0,
          sizes: [{ label: found.size ?? "1 pack", price: 0, barcode: code }],
          catalogId: known?.id,
          said: [],
        });
        setSaying(true);
      } else {
        toast({ kind: "info", text: "Not found online. Say or type the name." });
        setDraft({ name: "", kn: "", aliases: [], type: "packed", unit: "kg", price: 0, sizes: [{ label: "1 pack", price: 0, barcode: code }], barcode: code, said: [] });
      }
    });
    return `Barcode ${code}`;
  };

  const listening = voice.status === "listening";
  const orbMode: OrbMode = voice.status === "error" ? "error" : listening ? "listening" : "off";
  const heard = voice.interim || (voice.error ?? "");

  if (draft && saying) {
    const toPrice = () => {
      setSaying(false);
      if (mic === "granted") listenNow(); // recording switched the mic off
    };
    return (
      <Sheet title={draft.name || draft.kn} onClose={onClose}>
        <MicBanner state={mic} setState={setMic} onGranted={listenNow} compact />
        <SayItem
          name={draft.name || draft.kn}
          unit={draft.catalogId && draft.type === "loose" ? draft.unit : undefined}
          others={products}
          onSaid={(s) => {
            setDraft({ ...draft, said: [...draft.said.filter((x) => x.word !== s.word), s] });
            toPrice();
          }}
          onSkip={toPrice}
          skipLabel={draft.said.length ? "Next: price" : "Skip"}
        />
      </Sheet>
    );
  }

  return (
    <Sheet title={draft ? "Price" : "Add item"} onClose={onClose}>
      <MicBanner state={mic} setState={setMic} onGranted={listenNow} compact />
      <div className="add-voice">
        <VoiceOrb size={draft ? 64 : 92} mode={orbMode} level={() => engine.level()} onTap={toggleListening} />
        <div className="say-hint">
          {heard ? (
            <b>{heard}</b>
          ) : draft ? (
            <>Say the price: <b>“nalavattaidu”</b>{draft.type === "packed" && <>, <b>“ainooru gram eppattu”</b></>} then <b>“sari”</b></>
          ) : listening ? (
            <>Say the item: <b>“kadle beeja”</b>, <b>“godhi hittu”</b>, <b>“surf excel”</b></>
          ) : (
            <>Tap the mic and say the item name</>
          )}
        </div>
      </div>

      {!draft ? (
        <>
          <SearchField value={query} onChange={(v) => { spokenQuery.current = false; setQuery(v); }} placeholder="Or type the item name" onScan={() => setScanning(true)} />
          {looking && (
            <div className="lookup stack" aria-busy="true">
              <div className="small muted" role="status">Looking up barcode {looking}…</div>
              <SkeletonRow />
              <SkeletonRow lines={1} />
            </div>
          )}

          {query.trim() && (
            <div className="stack" style={{ marginTop: 8 }}>
              {shopHits.length > 0 && <div className="result-group">Already in your shop</div>}
              {shopHits.map(({ item: p }, i) => (
                <button key={p.id} className="list-item" onClick={() => onEdit(p)}>
                  <span className="pick-n">{i + 1}</span>
                  <div className="grow">
                    <div className="kn">{p.kn || p.name}</div>
                    <div className="small muted">{p.name}, tap to edit</div>
                  </div>
                  <div className="small" style={{ fontWeight: 700 }}>
                    {p.type === "loose" ? `${money(p.price ?? 0)}/${p.unit === "litre" ? "l" : "kg"}` : p.variants?.map((v) => v.label).join(", ")}
                  </div>
                </button>
              ))}
              {catHits.length > 0 && <div className="result-group">Suggestions</div>}
              {catHits.map(({ item: c }, i) => (
                <button key={c.id} className="list-item" onClick={() => pick(fromCatalog(c))}>
                  <span className="pick-n">{shopHits.length + i + 1}</span>
                  <div className="grow">
                    <div className="kn">{c.kn}</div>
                    <div className="small muted">{c.en}, {c.hi}</div>
                  </div>
                  <div className="small muted">{c.type === "loose" ? `per ${c.unit}` : c.sizes?.join(", ")}</div>
                </button>
              ))}
              {newName && (
                <button className="list-item create" onClick={() => pick(fromSpoken(query))}>
                  <span className="pick-n">{shopHits.length + catHits.length + 1}</span>
                  <div className="grow">
                    <Icon.plus /> Create new: <b>“{newName}”</b>
                  </div>
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <PriceStep draft={draft} onChange={setDraft} onBack={() => setDraft(null)} onSave={() => save(draft)} onLink={setLinkCode} onSay={() => setSaying(true)} />
      )}

      {scanning && <Scanner title="Scan the pack" onCode={onScan} onClose={() => setScanning(false)} />}
      {linkCode && (
        <BarcodeLink
          code={linkCode}
          onClose={() => setLinkCode(null)}
          onLinked={(pid) => {
            setLinkCode(null);
            setDraft(null);
            toast({ kind: "ok", text: "Barcode linked" });
            onSaved(pid);
          }}
        />
      )}
    </Sheet>
  );
}

function PriceStep({ draft: d, onChange, onBack, onSave, onLink, onSay }: {
  draft: Draft;
  onChange: (d: Draft) => void;
  onBack: () => void;
  onSave: () => void;
  onLink: (code: string) => void;
  onSay: () => void;
}) {
  const setSize = (i: number, patch: Partial<SizeRow>) => onChange({ ...d, sizes: d.sizes.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <div className="stack">
      <div className="row">
        <input className="field" value={d.kn} placeholder="Kannada name" onChange={(e) => onChange({ ...d, kn: e.target.value })} />
        <input className="field" value={d.name} placeholder="English name" onChange={(e) => onChange({ ...d, name: e.target.value })} />
      </div>
      {nameOk(d) && (
        <SaidWords words={d.said.map((s) => s.word)} onSay={onSay} onRemove={(w) => onChange({ ...d, said: d.said.filter((s) => s.word !== w) })} />
      )}
      <Segmented<Draft["type"]>
        label="Type"
        value={d.type}
        onChange={(type) => onChange({ ...d, type })}
        options={[
          { value: "loose", label: "Loose (by weight)" },
          { value: "packed", label: "Packed" },
        ]}
      />
      {d.type === "loose" ? (
        <div className="row">
          <input className="field big-price" inputMode="decimal" autoFocus placeholder="₹ price" value={d.price || ""} onChange={(e) => onChange({ ...d, price: parseFloat(e.target.value) || 0 })} />
          <select className="field" style={{ width: 130 }} value={d.unit} onChange={(e) => onChange({ ...d, unit: e.target.value as "kg" | "litre" })}>
            <option value="kg">per kg</option>
            <option value="litre">per litre</option>
          </select>
        </div>
      ) : (
        <>
          {d.sizes.map((s, i) => (
            <div key={i} className="row">
              <input className="field" value={s.label} placeholder="500 g" onChange={(e) => setSize(i, { label: e.target.value })} />
              <input className="field big-price" inputMode="decimal" placeholder="₹" style={{ width: 110 }} value={s.price || ""} onChange={(e) => setSize(i, { price: parseFloat(e.target.value) || 0 })} />
              {d.sizes.length > 1 && <button className="icon-btn" onClick={() => onChange({ ...d, sizes: d.sizes.filter((_, j) => j !== i) })} aria-label="Remove size">✕</button>}
            </div>
          ))}
          <div className="small muted">Leave a size empty if you don't sell it.{d.sizes.some((s) => s.barcode) && " The scanned barcode is saved with the first size."}</div>
          <button className="btn sm" onClick={() => onChange({ ...d, sizes: [...d.sizes, { label: "", price: 0 }] })}><Icon.plus /> Add size</button>
        </>
      )}
      {d.barcode && <button className="btn sm" onClick={() => onLink(d.barcode!)}>It's an item I already have</button>}
      <div className="row" style={{ marginTop: 6 }}>
        <button className="btn grow" onClick={onBack}>Back</button>
        <button className="btn primary grow" disabled={!priceOk(d) || !nameOk(d)} onClick={onSave}>Save</button>
      </div>
    </div>
  );
}
