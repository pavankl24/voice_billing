// A scanned barcode that the app doesn't know yet: pick which pack it is, once.
import { useState } from "react";
import { money, setBarcode } from "../lib/billing";
import { keyWords } from "../lib/kannada";
import { useStore } from "../lib/store";
import { Sheet } from "./ui";

interface Props {
  code: string;
  onLinked: (productId: string, variantId: string) => void;
  onClose: () => void;
  /** optional: create a brand new item for this barcode */
  onNew?: () => void;
}

export default function BarcodeLink({ code, onLinked, onClose, onNew }: Props) {
  const products = useStore((s) => s.products);
  const [q, setQ] = useState("");
  const k = keyWords(q).join("");
  const packed = products.filter(
    (p) => p.type === "packed" && (!k || [p.name, p.kn, ...p.aliases].some((a) => keyWords(a).join("").includes(k))),
  );
  return (
    <Sheet title="New barcode · which item is it?" onClose={onClose}>
      <div className="stack">
        <div className="note small">
          Barcode <b>{code}</b> isn't linked yet. Pick the pack once; next time scanning adds it straight away.
        </div>
        {onNew && <button className="btn primary block" onClick={onNew}>+ New item with this barcode</button>}
        <input className="field" placeholder="Search packed items" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="stack" style={{ maxHeight: 320, overflowY: "auto" }}>
          {packed.flatMap((p) =>
            (p.variants ?? []).map((v) => (
              <button
                key={v.id}
                className="list-item"
                onClick={() => {
                  setBarcode(p.id, v.id, code);
                  onLinked(p.id, v.id);
                }}
              >
                <div className="grow">
                  <div className="kn">{p.kn || p.name}</div>
                  <div className="small muted">{p.name} · {v.label}{v.barcode ? " · has a barcode" : ""}</div>
                </div>
                <b>{money(v.price)}</b>
              </button>
            )),
          )}
        </div>
      </div>
    </Sheet>
  );
}
