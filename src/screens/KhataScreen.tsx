import { useMemo, useState } from "react";
import { Icon, Sheet } from "../components/ui";
import { money } from "../lib/billing";
import { customerBalance, setState, uid, useStore } from "../lib/store";
import type { Customer } from "../lib/types";
import { isValidUpiId, smsLink, upiLink, whatsappLink } from "../lib/upi";
import { CustomerPicker } from "./ReviewScreen";

export default function KhataScreen() {
  const state = useStore((s) => s);
  const [open, setOpen] = useState<Customer | null>(null);
  const [adding, setAdding] = useState(false);

  const rows = useMemo(
    () => state.customers.map((c) => ({ c, bal: customerBalance(state, c.id) })).sort((a, b) => b.bal - a.bal),
    [state],
  );
  const outstanding = rows.reduce((a, r) => a + Math.max(0, r.bal), 0);

  return (
    <div>
      <div className="stat wide" style={{ marginTop: 4 }}>
        <div className="k">To collect · ಬರಬೇಕಾದ ಸಾಲ</div>
        <div className="v" style={{ color: "#fbbf24" }}>{money(outstanding)}</div>
        <div className="small muted">
          {(() => {
            const n = rows.filter((r) => r.bal > 0).length;
            return n === 1 ? "1 customer owes money" : `${n} customers owe money`;
          })()}
        </div>
      </div>

      <div className="row" style={{ margin: "16px 2px 8px" }}>
        <div className="section-title grow" style={{ margin: 0 }}>Customers · ಗ್ರಾಹಕರು</div>
        <button className="btn sm" onClick={() => setAdding(true)}><Icon.plus /> Add</button>
      </div>
      <div className="stack">
        {rows.length === 0 && (
          <div className="muted" style={{ textAlign: "center", padding: 20 }}>
            No khata yet. When billing, say “Ramesh khatege haaku”.
          </div>
        )}
        {rows.map(({ c, bal }) => (
          <button key={c.id} className="list-item" onClick={() => setOpen(c)}>
            <div className="grow">
              <div style={{ fontWeight: 700, fontSize: 17 }}>{c.name}</div>
              <div className="small muted">{c.phone ?? "no phone"}</div>
            </div>
            <div style={{ fontWeight: 800, fontSize: 18, color: bal > 0 ? "#fbbf24" : "#86efac" }}>{money(bal)}</div>
          </button>
        ))}
      </div>

      {adding && <CustomerPicker onClose={() => setAdding(false)} onPick={() => setAdding(false)} />}
      {open && <CustomerSheet customer={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function CustomerSheet({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const state = useStore((s) => s);
  const bal = customerBalance(state, customer.id);
  const [amt, setAmt] = useState("");
  const entries = state.khata.filter((e) => e.customerId === customer.id).sort((a, b) => b.createdAt - a.createdAt);

  const receive = (method: "cash" | "upi") => {
    const a = parseFloat(amt);
    if (!(a > 0)) return;
    setState((s) => ({ ...s, khata: [...s.khata, { id: uid(), customerId: customer.id, createdAt: Date.now(), amount: -a, method }] }));
    setAmt("");
  };

  const { upiId, shopName } = state.settings;
  const reminder =
    `ನಮಸ್ಕಾರ ${customer.name}, ${shopName} ಅಂಗಡಿಯಲ್ಲಿ ನಿಮ್ಮ ಬಾಕಿ ${money(bal)}.\n` +
    `Hello ${customer.name}, your balance at ${shopName} is ${money(bal)}.` +
    (isValidUpiId(upiId) ? `\nPay by UPI: ${upiLink(upiId, shopName, bal, "Khata")}` : "");
  const smsReminder = `${shopName}: Dear ${customer.name}, your balance is Rs${Math.round(bal * 100) / 100}.` +
    (isValidUpiId(upiId) ? ` Pay by UPI to ${upiId}.` : "") + " Thank you";

  return (
    <Sheet title={customer.name} onClose={onClose}>
      <div className="stack">
        <div className="card" style={{ textAlign: "center" }}>
          <div className="muted small">Balance · ಬಾಕಿ</div>
          <div className="huge" style={{ color: bal > 0 ? "#fbbf24" : "#86efac" }}>{money(bal)}</div>
        </div>
        <label className="lbl">Payment received · ಹಣ ಬಂತು</label>
        <div className="row">
          <input className="field" inputMode="decimal" placeholder="Amount" value={amt} onChange={(e) => setAmt(e.target.value)} />
          <button className="btn sm ok" onClick={() => receive("cash")}>Cash</button>
          <button className="btn sm primary" onClick={() => receive("upi")}>UPI</button>
        </div>
        {bal > 0 && (
          <div className="row">
            <a className={`btn grow ${customer.phone ? "" : "disabled-link"}`} href={customer.phone ? smsLink(smsReminder, customer.phone) : undefined}>
              💬 SMS reminder
            </a>
            <a className="btn grow" style={{ background: "#128c7e", border: 0 }} href={whatsappLink(reminder, customer.phone)} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          </div>
        )}
        <div className="section-title">History</div>
        {entries.map((e) => (
          <div key={e.id} className="row small">
            <div className="grow muted">{new Date(e.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
            <b style={{ color: e.amount > 0 ? "#fbbf24" : "#86efac" }}>
              {e.amount > 0 ? `+${money(e.amount)} bill` : `−${money(-e.amount)} ${e.method?.toUpperCase() ?? ""}`}
            </b>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
