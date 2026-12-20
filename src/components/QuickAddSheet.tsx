// "Add ‘ಮಸಾಲೆ ದೋಸೆ’ to your items?" — while billing, an item that was said but isn't
// in the shop's list yet (it is in the ready list for the shop's type). One tap
// opens this, prefilled, with the price field ready; saving adds it to the list
// and to the open bill with the quantity that was said.
import { useState } from "react";
import type { CatalogItem } from "../data/masterCatalog";
import type { PackItem } from "../data/packs";
import { money, qtyText } from "../lib/billing";
import { beep } from "../lib/sound";
import { billNewItem, heardName, packItemToProduct } from "../lib/shopSetup";
import { getState, setState, uid } from "../lib/store";
import type { Product } from "../lib/types";
import { toast } from "../lib/voiceController";
import { haptic } from "./motion";
import { Sheet } from "./ui";

export default function QuickAddSheet({ item, heard, onClose }: {
  item: CatalogItem & Partial<PackItem>;
  /** what was said ("ondu masala dose"): its quantity goes on the bill */
  heard: string;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Product>(() => packItemToProduct(item, uid()));
  const [prices, setPrices] = useState<Record<string, string>>({});
  const num = (k: string) => parseFloat(prices[k] ?? "") || 0;
  const ok = (draft.name.trim() || draft.kn.trim()) && (draft.type === "loose" ? num(draft.id) > 0 : draft.variants!.some((v) => num(v.id) > 0));

  const save = () => {
    if (!ok) return;
    const said = heardName(heard);
    const aliases = [...new Set([draft.kn.trim(), ...draft.aliases, said].filter(Boolean))];
    const p: Product =
      draft.type === "loose"
        ? { ...draft, name: draft.name.trim() || draft.kn.trim(), kn: draft.kn.trim(), aliases, price: num(draft.id) }
        : {
            ...draft,
            name: draft.name.trim() || draft.kn.trim(),
            kn: draft.kn.trim(),
            aliases,
            variants: draft.variants!.filter((v) => num(v.id) > 0).map((v) => ({ ...v, price: num(v.id) })),
          };
    if (p.type === "packed") {
      if (p.variants!.length === 1) p.defaultVariantId = p.variants![0].id;
      else delete p.defaultVariantId;
    }
    setState((s) => ({ ...s, products: [...s.products, p] }));
    const line = billNewItem(p, heard);
    if (getState().settings.beep) beep("ok");
    haptic([12, 30, 18]);
    toast({
      kind: "ok",
      text: line ? `${p.kn || p.name} saved · ${qtyText(line, p)} added to the bill` : `${p.kn || p.name} saved to your items`,
    });
    onClose();
  };

  const field = (k: string, label: string, first: boolean) => (
    <label key={k} className="pr-field quick">
      <span className="pr-label">{label}</span>
      <span className="pr-input big">
        <span aria-hidden>₹</span>
        <input
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoFocus={first}
          aria-label={`Price ${label} in rupees`}
          placeholder="price"
          value={prices[k] ?? ""}
          onChange={(e) => setPrices((c) => ({ ...c, [k]: e.target.value.replace(/[^\d.]/g, "") }))}
          onKeyDown={(e) => e.key === "Enter" && ok && save()}
        />
      </span>
    </label>
  );

  return (
    <Sheet title="New item · ಹೊಸ ಸಾಮಾನು" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {heard && <div className="small muted">Heard: “{heard}”</div>}
        <div className="row">
          <input className="field kn-field" aria-label="Kannada name" value={draft.kn} placeholder="ಕನ್ನಡ ಹೆಸರು" onChange={(e) => setDraft({ ...draft, kn: e.target.value })} />
          <input className="field" aria-label="English name" value={draft.name} placeholder="English name" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </div>
        <div className="small muted">Your selling price{draft.type === "packed" && (draft.variants?.length ?? 0) > 1 ? " — leave a size empty if you don't sell it" : ""}:</div>
        <div className="pr-fields">
          {draft.type === "loose"
            ? field(draft.id, `per ${draft.unit === "litre" ? "litre" : "kg"}`, true)
            : draft.variants!.map((v, i) => field(v.id, v.label, i === 0))}
        </div>
        <div className="row" style={{ marginTop: 4 }}>
          <button type="button" className="btn grow" onClick={onClose}>Not now</button>
          <button type="submit" className="btn primary grow" disabled={!ok}>
            Save &amp; add{draft.type === "loose" && num(draft.id) > 0 ? ` · ${money(num(draft.id))}` : ""}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
