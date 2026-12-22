import { useEffect, useMemo, useRef, useState } from "react";
import { BillCustomer, CustomerButton, NextItems } from "../components/BillCompanion";
import BarcodeLink from "../components/BarcodeLink";
import NewItemOffer from "../components/NewItemOffer";
import Scanner from "../components/Scanner";
import VoiceOrb, { type OrbMode } from "../components/VoiceOrb";
import { foldAway, useFlipList, useRubberBand } from "../components/feel";
import { Carousel, IconSwap, SwipeRow, useDragReorder } from "../components/fx";
import { haptic, HoldButton, RollingNumber } from "../components/motion";
import { Icon, Sheet } from "../components/ui";
import {
  addScanned, billTotal, learnAlias, money, parkCurrent, qtyText, removeLine,
  resumeParked, setPrice, setStatus, updateLine,
} from "../lib/billing";
import { keyWords } from "../lib/kannada";
import { beep } from "../lib/sound";
import { getState, setState, useStore } from "../lib/store";
import { lineCorrected, lineRemoved } from "../ml/learning";
import type { BillLine, Product } from "../lib/types";
import { isParcelLine, PARCEL_ID, parcelSetting, setParcel } from "../lib/parcel";
import { isFoodShop, lineNeedsPrice, priceLine, shopTypesOf } from "../lib/shopSetup";
import { speechSupported } from "../lib/voice";
import { clearPendingPrice, engine, handleSpeech, toast, toggleListening, useVoice } from "../lib/voiceController";

const EXAMPLES = [
  "eradu kg sakkare ondu packet haalu",
  "ardha kg togari bele",
  "hattu rupayi kothambari",
  "ondu cothas coffee",
  "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ",
];

/** Move a line of the open bill (drag lift, or Move up/down in the editor). UI-only reorder. */
function moveLine(from: number, to: number) {
  setState((s) => {
    const lines = [...s.session.lines];
    if (from < 0 || from >= lines.length || to < 0 || to >= lines.length || from === to) return s;
    const [l] = lines.splice(from, 1);
    lines.splice(to, 0, l);
    return { ...s, session: { ...s.session, lines } };
  });
}

/** Remove a line the owner threw away (a learning signal), folding its row away first. */
function dropLine(id: string, row?: Element | null) {
  foldAway(row, () => {
    lineRemoved(id);
    removeLine(id);
  });
}

/** Lines already shown once: they don't replay their entrance when re-rendered or reordered. */
const shownLines = new Set<string>();

export default function BillScreen({ onOpenSettings }: { onOpenSettings?: (focus?: "parcel") => void } = {}) {
  const session = useStore((s) => s.session);
  const products = useStore((s) => s.products);
  const settings = useStore((s) => s.settings);
  const voice = useVoice();
  const [editing, setEditing] = useState<{ id: string; from: HTMLElement | null } | null>(null);
  const [typing, setTyping] = useState(!speechSupported);
  const [typed, setTyped] = useState("");
  const [scanning, setScanning] = useState(false);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);
  const [pricing, setPricing] = useState<{ id: string; from: HTMLElement | null } | null>(null);

  const total = billTotal(session.lines);
  const listening = voice.status === "listening";
  const orbMode: OrbMode =
    voice.status === "error" ? "error" : !listening || voice.asleep ? "off" : session.status === "active" ? "listening" : "waiting";
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  let hint = settings.wakeWord ? "Mic is off · tap the orb to listen" : "Tap the orb and speak";
  if (voice.error) hint = voice.error;
  else if (listening && session.status === "idle") hint = "Listening… say the first item to start a bill";
  else if (listening) hint = "Listening… say the items · tap the orb to pause";

  // For 5 seconds after each phrase, show exactly what the phone heard and what happened.
  const last = session.heard[0];
  const [, tick] = useState(0);
  useEffect(() => {
    if (!last) return;
    const t = setTimeout(() => tick((n) => n + 1), 5000 - (Date.now() - last.at));
    return () => clearTimeout(t);
  }, [last]);
  const recent = last && Date.now() - last.at < 5000 ? last : undefined;
  const heardNote = recent && {
    added: "✓ added",
    check: "⚠ check the yellow line",
    command: "✓ done",
    ignored: "not understood as billing",
    waiting: "not added",
  }[recent.result];

  const submitTyped = () => {
    if (!typed.trim()) return;
    if (session.status === "idle") setStatus("active");
    handleSpeech([typed]);
    setTyped("");
  };

  const onScan = (code: string) => {
    const hit = addScanned(code);
    if (hit) {
      if (settings.beep) beep("ok");
      return `✓ ${hit.product.kn || hit.product.name} · ${hit.variant.label} · ${money(hit.variant.price)}`;
    }
    if (settings.beep) beep("warn");
    setUnknownCode(code);
    return `New barcode ${code}: pick the item below`;
  };

  const tryExample = (t: string) => {
    if (session.status === "idle") setStatus("active");
    engine.pulse(1);
    handleSpeech([t]);
  };

  const editLine = editing ? session.lines.find((l) => l.id === editing.id) : undefined;
  const priceFor = pricing ? session.lines.find((l) => l.id === pricing.id) : undefined;
  const unpriced = session.lines.filter((l) => lineNeedsPrice(l, byId.get(l.productId)));
  // hotels: parcel (take-away) is a charge line the Parcel button or "parcel" adds
  const food = isFoodShop(shopTypesOf(settings));
  const parcelLine = session.lines.find(isParcelLine);
  const itemCount = session.lines.filter((l) => !isParcelLine(l)).length;
  const toggleParcel = () => {
    haptic(8);
    if (parcelLine) {
      setParcel(false);
      return;
    }
    if (session.status === "idle") setStatus("active");
    if (!setParcel(true)) {
      toast({ kind: "info", text: "Set a parcel charge in Settings first · ಪಾರ್ಸೆಲ್ ಶುಲ್ಕ" });
      onOpenSettings?.("parcel");
    }
  };

  // New lines are added at the bottom: scroll there so the shopkeeper sees them.
  const linesRef = useRef<HTMLDivElement>(null);
  useRubberBand(linesRef);
  useFlipList(linesRef, session.lines.map((l) => l.id).join());
  const lift = useDragReorder(linesRef, moveLine);
  const lineIds = session.lines.map((l) => l.id).join();
  useEffect(() => {
    // after their entrance has played (re-renders mid-entrance must not cut it short)
    const t = setTimeout(() => lineIds.split(",").forEach((id) => id && shownLines.add(id)), 700);
    return () => clearTimeout(t);
  }, [lineIds]);
  const lineCount = useRef(session.lines.length);
  useEffect(() => {
    if (session.lines.length > lineCount.current) {
      haptic(10);
      const el = linesRef.current;
      el?.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
    lineCount.current = session.lines.length;
  }, [session.lines.length]);

  // A pack whose size wasn't said ("Surf Excel"): ask right above the mic, always in view.
  const sizeLine = [...session.lines].reverse().find((l) => !l.variantId && byId.get(l.productId)?.type === "packed");
  const sizeProduct = sizeLine && byId.get(sizeLine.productId);

  // "Hold to clear": throw away the whole open bill (nothing is saved).
  const clearBill = () => {
    for (const l of getState().session.lines) removeLine(l.id);
    setStatus("idle");
  };

  // the dock is in focus while the mic listens to an open bill
  const focusDock = listening && !voice.asleep && session.status === "active";
  const canResume = !session.lines.length && session.parked.length > 0;
  const lastParked = session.parked[session.parked.length - 1];

  return (
    <div className={`bill-screen ${focusDock ? "focus-dock" : ""}`}>
      {session.parked.length > 0 && (
        <Carousel
          label="Bills on hold"
          onOpen={(id, el) => id !== "now" && foldAway(el, () => resumeParked(id), "x")}
          cards={[
            {
              id: "now",
              current: true,
              title: "Now",
              sub: <RollingNumber value={total} format={money} />,
              aria: `Current bill, ${money(total)}`,
            },
            ...session.parked.map((p) => ({
              id: p.id,
              title: <><Icon.hold /> {p.label}</>,
              sub: money(billTotal(p.lines)),
              aria: `${p.label} on hold, ${money(billTotal(p.lines))}, ${p.lines.length} items. Tap to bring to the centre, tap again to resume`,
            })),
          ]}
        />
      )}

      {(session.lines.length > 0 || session.status === "active") && (
        <div className="bill-head">
          <div className="grow">
            <b>{itemCount === 1 ? "1 item" : `${itemCount} items`}</b>
            {!food && session.lines.length > 0 && <span className="muted small"> · tap to fix</span>}
          </div>
          <CustomerButton />
          {food && (
            <button
              type="button"
              className={`chip parcel-chip ${parcelLine ? "on" : ""}`}
              role="switch"
              aria-checked={Boolean(parcelLine)}
              aria-label={parcelLine ? "Parcel is on: tap to make it eat-here" : "Parcel (take-away): tap to add the parcel charge"}
              onClick={toggleParcel}
            >
              <IconSwap k={parcelLine ? "on" : "off"}>{parcelLine ? <Icon.check /> : <ParcelIcon />}</IconSwap>
              Parcel
            </button>
          )}
          {session.lines.length > 0 && <HoldButton className="sm ghost" label="Hold to clear the whole bill" onConfirm={clearBill}>
            Hold to clear
          </HoldButton>}
        </div>
      )}

      <BillCustomer />

      <div className="bill-lines" ref={linesRef}>
        {session.lines.length === 0 ? (
          <div className="empty">
            <div className="empty-wave" aria-hidden><i /><i /><i /><i /><i /></div>
            <div className="empty-title">
              {session.status === "active" ? "Bill is open — say the items" : "Speak to make a bill"}
            </div>
            <div className="small">Try saying (or tap one to test):</div>
            <div className="say-list">
              {EXAMPLES.map((e) => (
                <button key={e} className="say" onClick={() => tryExample(e)}>“{e}”</button>
              ))}
            </div>
          </div>
        ) : (
          session.lines.map((l, i) => {
            const product = byId.get(l.productId);
            if (isParcelLine(l)) {
              return (
                <SwipeRow
                  key={l.id}
                  flip={l.id}
                  className={`line charge ${shownLines.has(l.id) ? "seen" : ""}`}
                  label={`Parcel charge, ${money(l.amount)}. Swipe left to remove`}
                  onTap={() => {}}
                  actions={[{ id: "remove", label: "Remove", aria: "Remove the parcel charge", icon: <Icon.trash />, tone: "danger", run: () => setParcel(false) }]}
                >
                  <span className="n charge-n" aria-hidden><ParcelIcon /></span>
                  <div className="grow">
                    <div className="charge-name">Parcel charge · ಪಾರ್ಸೆಲ್ ಶುಲ್ಕ</div>
                    <div className="sub">{parcelSetting().mode === "plate" ? `${l.qty} × ${money(l.rate)} per plate` : "per bill"}</div>
                  </div>
                  <div className="amt">{money(l.amount)}</div>
                </SwipeRow>
              );
            }
            return (
              <SwipeRow
                key={l.id}
                flip={l.id}
                className={`line ${l.check ? "check" : ""} ${shownLines.has(l.id) ? "seen" : ""}`}
                label={`Line ${i + 1}: ${product?.name ?? "item"}, ${money(l.amount)}. Tap to fix`}
                onTap={(el) => setEditing({ id: l.id, from: el })}
                lift={session.lines.length > 1 ? lift : undefined}
                actions={[
                  { id: "edit", label: "Edit", aria: `Edit ${product?.name ?? "line"}`, icon: <Icon.edit />, tone: "accent", run: (row) => setEditing({ id: l.id, from: row.querySelector<HTMLElement>(".swipe-fg") }) },
                  { id: "remove", label: "Remove", aria: `Remove ${product?.name ?? "line"}`, icon: <Icon.trash />, tone: "danger", run: (row) => dropLine(l.id, row) },
                ]}
              >
                <LineRow n={i + 1} line={l} product={product} onPrice={(from) => setPricing({ id: l.id, from })} />
              </SwipeRow>
            );
          })
        )}
      </div>

      {sizeLine && sizeProduct && (
        <div className="size-ask">
          <div>
            <b>{sizeProduct.kn || sizeProduct.name}</b> — which size? <span className="small muted">Say it (“ondu kg”) or tap</span>
          </div>
          <div className="chips">
            {sizeProduct.variants?.map((v) => (
              <button key={v.id} className="chip" onClick={() => updateLine(sizeLine.id, { variantId: v.id, check: false })}>
                {v.label}{v.price > 0 ? ` · ${money(v.price)}` : ""}
              </button>
            ))}
          </div>
        </div>
      )}

      {!sizeLine && <NextItems />}

      <NewItemOffer />

      <div className="heard">
        {session.heard.slice(0, 6).map((h) => (
          <span key={h.id} className={`h ${h.result}`} title={h.text}>
            {h.result === "ignored" ? "💬 " : h.result === "waiting" ? "⏸ " : ""}{h.text}
          </span>
        ))}
      </div>

      {typing && (
        <form className="typebar" onSubmit={(e) => { e.preventDefault(); submitTyped(); }}>
          <input
            className="field"
            placeholder="Type what you'd say… e.g. eradu kg sakkare"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoFocus={speechSupported}
          />
          <button className="btn primary" type="submit" aria-label="Add">↵</button>
        </form>
      )}

      <div className="voice-dock">
        {voice.interim && !voice.asleep ? (
          <div className="transcript live-words">{voice.interim}</div>
        ) : recent ? (
          <div className={`transcript heard-now ${recent.result}`}>
            Heard: “{recent.text}” <span>· {heardNote}</span>
          </div>
        ) : (
          <div className="transcript dim">{hint}</div>
        )}
        <div className="dock-row">
          <div className="dock-side">
            <button className="btn sm tool" onClick={() => setScanning(true)} aria-label="Scan barcode">
              <Icon.scan /> Scan
            </button>
            <button className={`btn sm tool ${typing ? "on" : ""}`} onClick={() => setTyping((v) => !v)} aria-label="Type instead" aria-pressed={typing}>
              <Icon.keyboard /> Type
            </button>
            <button
              className="btn sm tool"
              onClick={canResume && lastParked ? () => resumeParked(lastParked.id) : parkCurrent}
              disabled={!session.lines.length && !canResume}
              aria-label={canResume ? "Resume the bill on hold" : "Hold this bill"}
            >
              <IconSwap k={canResume ? "resume" : "hold"}>{canResume ? <Icon.play /> : <Icon.hold />}</IconSwap>
              {canResume ? "Resume" : "Hold"}
            </button>
          </div>
          <VoiceOrb size={150} mode={orbMode} asleep={listening && voice.asleep} level={() => engine.level()} onTap={toggleListening} />
          <div className="dock-side right">
            <div className="total-pill">
              <div className="lbl2">Total · ಒಟ್ಟು</div>
              <div className="val"><RollingNumber value={total} format={money} duration={420} /></div>
            </div>
            <button
              type="button"
              className="btn sm ok done-btn"
              disabled={!session.lines.length}
              onClick={() => {
                haptic(10);
                const first = unpriced[0];
                if (first) {
                  // a bill can't go out with an item at ₹0: ask for its price first
                  const p = byId.get(first.productId);
                  toast({ kind: "warn", text: `Price for ${p?.kn || p?.name || "this item"} first · ಬೆಲೆ ಹಾಕಿ` });
                  const row = linesRef.current?.querySelector<HTMLElement>(`[data-flip="${first.id}"] .swipe-fg`);
                  // bring the line into view first, so the price sheet grows out of it
                  row?.scrollIntoView({ block: "nearest" });
                  setPricing({ id: first.id, from: row ?? null });
                  return;
                }
                setStatus("review");
              }}
            >
              <Icon.check /> Done
            </button>
          </div>
        </div>
      </div>

      {editLine && editing && (
        <LineEditor
          line={editLine}
          index={session.lines.indexOf(editLine)}
          count={session.lines.length}
          from={editing.from}
          products={products}
          onClose={() => setEditing(null)}
        />
      )}
      {scanning && (
        <Scanner title="Scan packs · each scan adds one" continuous onCode={onScan} onClose={() => setScanning(false)} />
      )}
      {unknownCode && (
        <BarcodeLink
          code={unknownCode}
          onClose={() => setUnknownCode(null)}
          onLinked={() => {
            addScanned(unknownCode);
            setUnknownCode(null);
          }}
        />
      )}
      {priceFor && pricing && (
        <LinePrice line={priceFor} product={byId.get(priceFor.productId)} from={pricing.from} onClose={() => setPricing(null)} />
      )}
      {voice.pendingPrice && (
        <Sheet title="Change price? · ಬೆಲೆ ಬದಲಿಸಬೇಕೆ?" onClose={clearPendingPrice}>
          <PriceConfirm />
        </Sheet>
      )}
    </div>
  );
}

function LineRow({ n, line, product, onPrice }: { n: number; line: BillLine; product?: Product; onPrice: (from: HTMLElement | null) => void }) {
  const needsVariant = product?.type === "packed" && !line.variantId;
  const noPrice = lineNeedsPrice(line, product);
  return (
    <>
      <span className="n">{n}</span>
      <div className="grow">
        <div className="name">{product?.kn ?? "?"}</div>
        <div className="sub">
          {product?.name} · {qtyText(line, product)}
          {product?.type === "loose" && !line.byAmount && !noPrice && ` · ${money(line.rate)}/${product.unit === "litre" ? "l" : "kg"}`}
        </div>
        {needsVariant && (
          <div className="variant-pick" onClick={(e) => e.stopPropagation()}>
            {product?.variants?.map((v) => (
              <button key={v.id} className="chip" onClick={() => updateLine(line.id, { variantId: v.id, check: false })}>
                {v.label}{v.price > 0 ? ` · ${money(v.price)}` : ""}
              </button>
            ))}
          </div>
        )}
        {line.check && !needsVariant && !noPrice && <div className="fix">Check this · tap to fix</div>}
      </div>
      {noPrice ? (
        <button
          type="button"
          className="price-ask"
          data-own-tap
          aria-label={`${product?.name ?? "Item"} has no price yet. Tap to type it`}
          onClick={(e) => {
            e.stopPropagation();
            onPrice(e.currentTarget.closest<HTMLElement>(".swipe-fg"));
          }}
        >
          price?
        </button>
      ) : (
        <div className="amt">{needsVariant ? "—" : money(line.amount)}</div>
      )}
    </>
  );
}

function LineEditor({ line, index, count, from, products, onClose }: {
  line: BillLine;
  index: number;
  count: number;
  /** the line that was tapped: it grows into this editor */
  from: HTMLElement | null;
  products: Product[];
  onClose: () => void;
}) {
  const product = products.find((p) => p.id === line.productId);
  const [changing, setChanging] = useState(false);
  const [q, setQ] = useState("");
  // Learning loop: when the editor closes, a changed item or quantity is a correction
  // of what Opeska understood; a deleted line is a removal. (Choosing a pack size that
  // was never said is not a correction.)
  const first = useRef(line);
  useEffect(
    () => () => {
      const was = first.current;
      const now = getState().session.lines.find((l) => l.id === was.id);
      if (!now) lineRemoved(was.id);
      else if (now.productId !== was.productId || now.qty !== was.qty || (was.variantId && now.variantId !== was.variantId)) lineCorrected(now);
    },
    [],
  );
  if (!product) return null;
  const step = product.type === "loose" ? 0.25 : 1;
  const sellable = products.filter((p) => p.id !== PARCEL_ID);
  const results = q.trim()
    ? sellable.filter((p) => {
        const k = keyWords(q).join("");
        return [p.name, p.kn, ...p.aliases].some((a) => keyWords(a).join("").includes(k));
      })
    : sellable;

  const pick = (p: Product) => {
    learnAlias(p.id, line.heard); // remember: this is what the owner calls it
    const variantId = p.type === "packed" ? p.defaultVariantId ?? (p.variants?.length === 1 ? p.variants[0].id : undefined) : undefined;
    updateLine(line.id, { productId: p.id, variantId, check: p.type === "packed" && !variantId, byAmount: p.type === "loose" ? line.byAmount : false });
    onClose();
  };

  return (
    <Sheet title={`${product.kn} · ${product.name}`} onClose={onClose} from={from}>
      {!changing ? (
        <div className="stack">
          {line.heard && <div className="small muted">Heard: “{line.heard}”</div>}
          {product.type === "packed" && (
            <div className="chips">
              {product.variants?.map((v) => (
                <button key={v.id} className={`chip ${v.id === line.variantId ? "on" : ""}`} onClick={() => updateLine(line.id, { variantId: v.id, check: false })}>
                  {v.label}{v.price > 0 ? ` · ${money(v.price)}` : ""}
                </button>
              ))}
            </div>
          )}
          <div className="row" style={{ justifyContent: "center", gap: 18, margin: "8px 0" }}>
            <button className="btn qty-btn" aria-label="Less" onClick={() => line.qty - step > 0 && updateLine(line.id, { qty: +(line.qty - step).toFixed(3), byAmount: false, check: false })}>−</button>
            <div style={{ textAlign: "center", minWidth: 120 }}>
              <div className="big">{qtyText(line, product)}</div>
              <div className="muted"><RollingNumber value={line.amount} format={money} /></div>
            </div>
            <button className="btn qty-btn" aria-label="More" onClick={() => updateLine(line.id, { qty: +(line.qty + step).toFixed(3), byAmount: false, check: false })}>+</button>
          </div>
          <button className="btn block" onClick={() => setChanging(true)}>Wrong item? Change · ಬೇರೆ ಸಾಮಾನು</button>
          {count > 1 && (
            <div className="row move-row">
              <button className="btn sm" disabled={index <= 0} onClick={() => moveLine(index, index - 1)} aria-label="Move this line up">
                <Icon.up /> Move up
              </button>
              <button className="btn sm" disabled={index >= count - 1} onClick={() => moveLine(index, index + 1)} aria-label="Move this line down">
                <Icon.down /> Move down
              </button>
            </div>
          )}
          <div className="row">
            <button
              className="btn danger grow"
              onClick={() => {
                // the editor shrinks back into its line, then the line folds away
                const row = from?.closest(".swipe");
                onClose();
                setTimeout(() => dropLine(line.id, row), row ? 330 : 0);
              }}
            >
              Remove · ತೆಗಿ
            </button>
            <button className="btn ok grow" onClick={() => { updateLine(line.id, { check: false }); onClose(); }}>OK ✓</button>
          </div>
        </div>
      ) : (
        <div className="stack">
          <input className="field" placeholder="Search item… ಹುಡುಕಿ" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          <div className="small muted">The app will remember that “{line.heard}” means the item you pick.</div>
          <div className="stack" style={{ maxHeight: 340, overflowY: "auto" }}>
            {results.map((p) => (
              <button key={p.id} className="list-item" onClick={() => pick(p)}>
                <div className="grow">
                  <div className="kn">{p.kn}</div>
                  <div className="small muted">{p.name}</div>
                </div>
                <span className="small muted">{p.type === "loose" ? ((p.price ?? 0) > 0 ? `${money(p.price ?? 0)}/${p.unit === "litre" ? "l" : "kg"}` : "price?") : p.variants?.map((v) => v.label).join(" · ")}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function PriceConfirm() {
  const voice = useVoice();
  const pin = useStore((s) => s.settings.ownerPin);
  const [typed, setTyped] = useState("");
  const pc = voice.pendingPrice;
  if (!pc) return null;
  const p = pc.product;
  const old = p.type === "loose" ? p.price : pc.variant?.price;
  const needsVariant = p.type === "packed" && !pc.variant && (p.variants?.length ?? 0) > 1;
  const okPin = !pin || typed === pin;
  return (
    <div className="stack">
      <div className="card">
        <div className="kn" style={{ fontSize: 20 }}>{p.kn} {pc.variant ? `· ${pc.variant.label}` : ""}</div>
        <div className="big">{money(old ?? 0)} → {money(pc.price)}</div>
      </div>
      {needsVariant && <div className="note warn">Say the pack size too, e.g. “cothas ainooru gram bele …”</div>}
      {pin && <input className="field" type="password" inputMode="numeric" placeholder="Owner PIN" value={typed} onChange={(e) => setTyped(e.target.value)} />}
      <div className="row">
        <button className="btn grow" onClick={clearPendingPrice}>Cancel</button>
        <button
          className="btn primary grow"
          disabled={!okPin || needsVariant}
          onClick={() => {
            setPrice(p.id, pc.price, pc.variant?.id ?? p.variants?.[0]?.id);
            clearPendingPrice();
          }}
        >
          Change price
        </button>
      </div>
    </div>
  );
}

/** "price?" on a bill line: type the price once; it is saved to the item and fills the line. */
function LinePrice({ line, product, from, onClose }: { line: BillLine; product?: Product; from: HTMLElement | null; onClose: () => void }) {
  const [v, setV] = useState("");
  const n = parseFloat(v) || 0;
  if (!product) return null;
  const variant = product.variants?.find((x) => x.id === line.variantId);
  const per = product.type === "loose" ? `per ${product.unit === "litre" ? "litre" : "kg"}` : variant ? `for ${variant.label}` : "each";
  const save = () => {
    if (!(n > 0)) return;
    priceLine(line.id, Math.round(n * 100) / 100);
    if (getState().settings.beep) beep("ok");
    haptic([12, 30, 18]);
    toast({ kind: "ok", text: `${product.kn || product.name}: ${money(n)} ${per} · saved` });
    onClose();
  };
  return (
    <Sheet title={`${product.kn || product.name} · price`} onClose={onClose} from={from}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="small muted">
          {product.name} has no price yet. Type your selling price {per} — it is saved to the item, so this is asked only once.
        </div>
        <label className="pr-input big">
          <span aria-hidden>₹</span>
          <input
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            autoFocus
            aria-label={`Price ${per} in rupees`}
            placeholder="price"
            value={v}
            onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, ""))}
          />
        </label>
        <div className="row">
          <button type="button" className="btn grow" onClick={onClose}>Later</button>
          <button type="submit" className="btn primary grow" disabled={!(n > 0)}>Save price</button>
        </div>
      </form>
    </Sheet>
  );
}

/** A take-away box, in the same stroke style as the other icons. */
function ParcelIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9h16l-1.6 10.2a1 1 0 0 1-1 .8H6.6a1 1 0 0 1-1-.8z" />
      <path d="M8 9l1.5-4h5L16 9M10 13h4" />
    </svg>
  );
}
