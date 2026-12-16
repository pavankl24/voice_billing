import { useEffect, useMemo, useRef, useState } from "react";
import BarcodeLink from "../components/BarcodeLink";
import Scanner from "../components/Scanner";
import VoiceOrb, { type OrbMode } from "../components/VoiceOrb";
import { Icon, Sheet } from "../components/ui";
import {
  addScanned, billTotal, learnAlias, money, parkCurrent, qtyText, removeLine,
  resumeParked, setPrice, setStatus, updateLine,
} from "../lib/billing";
import { keyWords } from "../lib/kannada";
import { beep } from "../lib/sound";
import { getState, useStore } from "../lib/store";
import { lineCorrected, lineRemoved } from "../ml/learning";
import type { BillLine, Product } from "../lib/types";
import { speechSupported } from "../lib/voice";
import { clearPendingPrice, engine, handleSpeech, toggleListening, useVoice } from "../lib/voiceController";

const EXAMPLES = [
  "eradu kg sakkare ondu packet haalu",
  "ardha kg togari bele",
  "hattu rupayi kothambari",
  "ondu cothas coffee",
  "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ",
];

export default function BillScreen() {
  const session = useStore((s) => s.session);
  const products = useStore((s) => s.products);
  const settings = useStore((s) => s.settings);
  const voice = useVoice();
  const [editing, setEditing] = useState<string | null>(null);
  const [typing, setTyping] = useState(!speechSupported);
  const [typed, setTyped] = useState("");
  const [scanning, setScanning] = useState(false);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);

  const total = billTotal(session.lines);
  const listening = voice.status === "listening";
  const orbMode: OrbMode =
    voice.status === "error" ? "error" : !listening || voice.asleep ? "off" : session.status === "active" ? "listening" : "waiting";
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  let hint = settings.wakeWord ? "Mic is off · tap the orb to listen" : "Tap the orb and speak";
  if (voice.error) hint = voice.error;
  else if (listening && voice.asleep) hint = '💤 Sleeping · say "Hey Lekka" or tap the orb to wake';
  else if (listening && session.status === "idle")
    hint = settings.autoStart ? 'Say "Hey Lekka" or just say the first item' : 'Say "Hey Lekka" to start a bill';
  else if (listening) hint = 'Listening… say the items · "Lekka stop" to pause';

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
    waiting: 'say "Hey Lekka" first',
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

  const editLine = session.lines.find((l) => l.id === editing);

  // New lines are added at the bottom: scroll there so the shopkeeper sees them.
  const linesRef = useRef<HTMLDivElement>(null);
  const lineCount = useRef(session.lines.length);
  useEffect(() => {
    if (session.lines.length > lineCount.current) {
      const el = linesRef.current;
      el?.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
    lineCount.current = session.lines.length;
  }, [session.lines.length]);

  // A pack whose size wasn't said ("Surf Excel"): ask right above the mic, always in view.
  const sizeLine = [...session.lines].reverse().find((l) => !l.variantId && byId.get(l.productId)?.type === "packed");
  const sizeProduct = sizeLine && byId.get(sizeLine.productId);

  return (
    <div className="bill-screen">
      {session.parked.length > 0 && (
        <div className="parked">
          <span className="chip on">Now · {money(total)}</span>
          {session.parked.map((p) => (
            <button key={p.id} className="chip" onClick={() => resumeParked(p.id)}>
              <Icon.hold /> {p.label} · {money(billTotal(p.lines))}
            </button>
          ))}
        </div>
      )}

      <div className="bill-lines" ref={linesRef}>
        {session.lines.length === 0 ? (
          <div className="empty">
            <div style={{ fontSize: 17, fontWeight: 700, color: "var(--text)", marginBottom: 6 }}>
              {session.status === "active" ? "Bill is open — say the items" : "Speak to make a bill"}
            </div>
            <div className="small" style={{ marginBottom: 10 }}>Try saying (or tap one to test):</div>
            {EXAMPLES.map((e) => (
              <button key={e} className="say" onClick={() => tryExample(e)}>“{e}”</button>
            ))}
          </div>
        ) : (
          session.lines.map((l, i) => (
            <LineRow key={l.id} n={i + 1} line={l} product={byId.get(l.productId)} onTap={() => setEditing(l.id)} />
          ))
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
                {v.label} · {money(v.price)}
              </button>
            ))}
          </div>
        </div>
      )}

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
          <div className="transcript">{voice.interim}</div>
        ) : recent ? (
          <div className={`transcript heard-now ${recent.result}`}>
            Heard: “{recent.text}” <span>· {heardNote}</span>
          </div>
        ) : (
          <div className="transcript dim">{hint}</div>
        )}
        <div className="dock-row">
          <div className="dock-side">
            <button className="btn sm" onClick={() => setScanning(true)} aria-label="Scan barcode">
              ▮▯▮ Scan
            </button>
            <button className="btn sm" onClick={() => setTyping((v) => !v)} aria-label="Type instead">
              <Icon.keyboard /> Type
            </button>
            <button className="btn sm" onClick={parkCurrent} disabled={!session.lines.length}>
              <Icon.hold /> Hold
            </button>
          </div>
          <VoiceOrb size={150} mode={orbMode} level={() => engine.level()} onTap={toggleListening} />
          <div className="dock-side right">
            <div className="total-pill">
              <div className="lbl2">Total</div>
              <div className="val">{money(total)}</div>
            </div>
            <button className="btn sm ok" disabled={!session.lines.length} onClick={() => setStatus("review")}>
              ✓ Done
            </button>
          </div>
        </div>
      </div>

      {editLine && (
        <LineEditor line={editLine} products={products} onClose={() => setEditing(null)} />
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
      {voice.pendingPrice && (
        <Sheet title="Change price? · ಬೆಲೆ ಬದಲಿಸಬೇಕೆ?" onClose={clearPendingPrice}>
          <PriceConfirm />
        </Sheet>
      )}
    </div>
  );
}

function LineRow({ n, line, product, onTap }: { n: number; line: BillLine; product?: Product; onTap: () => void }) {
  const needsVariant = product?.type === "packed" && !line.variantId;
  return (
    <div className={`line ${line.check ? "check" : ""}`} onClick={onTap} role="button" tabIndex={0}>
      <span className="n">{n}</span>
      <div className="grow">
        <div className="name">{product?.kn ?? "?"}</div>
        <div className="sub">
          {product?.name} · {qtyText(line, product)}
          {product?.type === "loose" && !line.byAmount && ` · ${money(line.rate)}/${product.unit === "litre" ? "l" : "kg"}`}
        </div>
        {needsVariant && (
          <div className="variant-pick" onClick={(e) => e.stopPropagation()}>
            {product?.variants?.map((v) => (
              <button key={v.id} className="chip" onClick={() => updateLine(line.id, { variantId: v.id, check: false })}>
                {v.label} · {money(v.price)}
              </button>
            ))}
          </div>
        )}
        {line.check && !needsVariant && <div className="fix">Check this · tap to fix</div>}
      </div>
      <div className="amt">{needsVariant ? "—" : money(line.amount)}</div>
    </div>
  );
}

function LineEditor({ line, products, onClose }: { line: BillLine; products: Product[]; onClose: () => void }) {
  const product = products.find((p) => p.id === line.productId);
  const [changing, setChanging] = useState(false);
  const [q, setQ] = useState("");
  // Learning loop: when the editor closes, a changed item or quantity is a correction
  // of what Lekka understood; a deleted line is a removal. (Choosing a pack size that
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
  const results = q.trim()
    ? products.filter((p) => {
        const k = keyWords(q).join("");
        return [p.name, p.kn, ...p.aliases].some((a) => keyWords(a).join("").includes(k));
      })
    : products;

  const pick = (p: Product) => {
    learnAlias(p.id, line.heard); // remember: this is what the owner calls it
    const variantId = p.type === "packed" ? p.defaultVariantId ?? (p.variants?.length === 1 ? p.variants[0].id : undefined) : undefined;
    updateLine(line.id, { productId: p.id, variantId, check: p.type === "packed" && !variantId, byAmount: p.type === "loose" ? line.byAmount : false });
    onClose();
  };

  return (
    <Sheet title={`${product.kn} · ${product.name}`} onClose={onClose}>
      {!changing ? (
        <div className="stack">
          {line.heard && <div className="small muted">Heard: “{line.heard}”</div>}
          {product.type === "packed" && (
            <div className="chips">
              {product.variants?.map((v) => (
                <button key={v.id} className={`chip ${v.id === line.variantId ? "on" : ""}`} onClick={() => updateLine(line.id, { variantId: v.id, check: false })}>
                  {v.label} · {money(v.price)}
                </button>
              ))}
            </div>
          )}
          <div className="row" style={{ justifyContent: "center", gap: 18, margin: "8px 0" }}>
            <button className="btn" style={{ width: 64, fontSize: 26 }} onClick={() => line.qty - step > 0 && updateLine(line.id, { qty: +(line.qty - step).toFixed(3), byAmount: false, check: false })}>−</button>
            <div style={{ textAlign: "center", minWidth: 120 }}>
              <div className="big">{qtyText(line, product)}</div>
              <div className="muted">{money(line.amount)}</div>
            </div>
            <button className="btn" style={{ width: 64, fontSize: 26 }} onClick={() => updateLine(line.id, { qty: +(line.qty + step).toFixed(3), byAmount: false, check: false })}>+</button>
          </div>
          <button className="btn block" onClick={() => setChanging(true)}>Wrong item? Change · ಬೇರೆ ಸಾಮಾನು</button>
          <div className="row">
            <button className="btn danger grow" onClick={() => { removeLine(line.id); onClose(); }}>Remove · ತೆಗಿ</button>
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
                <span className="small muted">{p.type === "loose" ? `${money(p.price ?? 0)}/${p.unit === "litre" ? "l" : "kg"}` : p.variants?.map((v) => v.label).join(" · ")}</span>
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
