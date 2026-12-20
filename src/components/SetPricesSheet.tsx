// "Set prices": a fast list of the items that have no price yet, one number field
// per item (or per pack size). The keyboard's Next key moves down the list. Every
// price is the shopkeeper's own; skipping is fine — an item without a price asks
// for it the first time it is billed.
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { money } from "../lib/billing";
import { missingPrice, savePrices } from "../lib/shopSetup";
import { getState, useStore } from "../lib/store";
import { toast } from "../lib/voiceController";
import { haptic, RollingNumber } from "./motion";
import { Sheet } from "./ui";

interface Field {
  key: string;
  label: string;
  /** price already set (packs where only some sizes are missing) */
  current?: number;
}

const count = (n: number) => String(n);

export default function SetPricesSheet({ ids, onClose, title = "Set prices · ಬೆಲೆ ಹಾಕಿ" }: {
  /** the items to price; default: every item of the shop that has no price */
  ids?: string[];
  onClose: () => void;
  title?: string;
}) {
  const products = useStore((s) => s.products);
  // the list is fixed when the sheet opens, so rows don't jump away while typing
  const [list] = useState(() => {
    const all = getState().products;
    const want = ids ? new Set(ids) : null;
    return all.filter((p) => (want ? want.has(p.id) : true) && missingPrice(p)).map((p) => p.id);
  });
  const rows = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    return list.flatMap((id) => {
      const p = byId.get(id);
      if (!p) return [];
      const fields: Field[] =
        p.type === "loose"
          ? [{ key: p.id, label: `per ${p.unit === "litre" ? "litre" : "kg"}` }]
          : (p.variants ?? []).map((v) => ({ key: `${p.id}/${v.id}`, label: v.label, current: v.price > 0 ? v.price : undefined }));
      return [{ p, fields }];
    });
  }, [list, products]);

  const [vals, setVals] = useState<Record<string, string>>({});
  const filled = Object.values(vals).filter((v) => parseFloat(v) > 0).length;
  const totalFields = rows.reduce((a, r) => a + r.fields.filter((f) => !f.current).length, 0);
  const box = useRef<HTMLDivElement>(null);

  const next = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const inputs = [...(box.current?.querySelectorAll<HTMLInputElement>("input[data-price]") ?? [])];
    const i = inputs.indexOf(e.currentTarget);
    const to = inputs[i + 1];
    if (to) {
      to.focus();
      to.scrollIntoView({ block: "center", behavior: "smooth" });
    } else e.currentTarget.blur();
  };

  const save = () => {
    const prices: Record<string, number> = {};
    for (const [k, v] of Object.entries(vals)) {
      const n = parseFloat(v);
      if (n > 0) prices[k] = Math.round(n * 100) / 100;
    }
    savePrices(prices);
    haptic([12, 30, 18]);
    const n = Object.keys(prices).length;
    if (n) toast({ kind: "ok", text: `Saved ${n} ${n === 1 ? "price" : "prices"} · ಬೆಲೆ ಉಳಿಸಲಾಗಿದೆ` });
    onClose();
  };

  return (
    <Sheet title={title} onClose={onClose} className="full prices-sheet">
      <div className="small muted">
        Type your selling price. <b>Next</b> on the keyboard moves down. Leave any empty — Opeska asks for it the first time you bill that item.
      </div>
      {rows.length === 0 ? (
        <div className="empty-card" style={{ marginTop: 12 }}><div>Every item has a price. 👍</div></div>
      ) : (
        <div className="stack rows price-rows" ref={box}>
          {rows.map(({ p, fields }) => (
            <div key={p.id} className="price-row">
              <div className="pr-name">
                <div className="kn li-title">{p.kn || p.name}</div>
                <div className="small muted">{p.name}</div>
              </div>
              <div className="pr-fields">
                {fields.map((f) => (
                  <label key={f.key} className="pr-field">
                    <span className="pr-label">{f.label}</span>
                    <span className="pr-input">
                      <span aria-hidden>₹</span>
                      <input
                        data-price
                        inputMode="decimal"
                        enterKeyHint="next"
                        autoComplete="off"
                        aria-label={`${p.name} ${f.label} price in rupees`}
                        placeholder={f.current ? String(f.current) : "—"}
                        value={vals[f.key] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^\d.]/g, "");
                          setVals((cur) => ({ ...cur, [f.key]: v }));
                        }}
                        onKeyDown={next}
                      />
                    </span>
                    {f.current !== undefined && <span className="small muted">now {money(f.current)}</span>}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="pack-foot">
        <button type="button" className="btn" onClick={onClose}>Skip for now</button>
        <button type="button" className="btn primary grow" disabled={!filled} onClick={save}>
          Save <RollingNumber value={filled} format={count} /> of {totalFields}
        </button>
      </div>
    </Sheet>
  );
}
