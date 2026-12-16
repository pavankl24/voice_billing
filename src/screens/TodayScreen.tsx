import { useMemo, useState } from "react";
import { PinGate, Sheet } from "../components/ui";
import { billText, findProduct, money, qtyText, smsText } from "../lib/billing";
import { speak } from "../lib/sound";
import { useStore } from "../lib/store";
import type { Bill } from "../lib/types";
import { whatsappLink } from "../lib/upi";

const dayStart = (offset: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d.getTime();
};

export default function TodayScreen() {
  const pin = useStore((s) => s.settings.ownerPin);
  return (
    <PinGate pin={pin} what="Enter PIN to see the day's money">
      <Today />
    </PinGate>
  );
}

function Today() {
  const state = useStore((s) => s);
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<Bill | null>(null);
  const from = dayStart(offset);
  const to = dayStart(offset + 1);

  const t = useMemo(() => {
    const bills = state.bills.filter((b) => b.createdAt >= from && b.createdAt < to);
    const received = state.khata.filter((e) => e.amount < 0 && e.createdAt >= from && e.createdAt < to);
    const sum = (f: (b: Bill) => number) => bills.reduce((a, b) => a + f(b), 0);
    const recv = (m: "cash" | "upi") => received.filter((e) => e.method === m).reduce((a, e) => a - e.amount, 0);
    return {
      bills: [...bills].reverse(),
      sales: sum((b) => b.total),
      cash: sum((b) => b.payments.cash) + recv("cash"),
      upi: sum((b) => b.payments.upi) + recv("upi"),
      creditGiven: sum((b) => b.payments.credit),
      creditBack: recv("cash") + recv("upi"),
    };
  }, [state.bills, state.khata, from, to]);

  const label = offset === 0 ? "Today · ಇಂದು" : offset === -1 ? "Yesterday · ನಿನ್ನೆ" : new Date(from).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

  return (
    <div>
      <div className="row" style={{ margin: "4px 0 12px" }}>
        <button className="btn sm" onClick={() => setOffset(offset - 1)}>‹</button>
        <div className="grow" style={{ textAlign: "center", fontWeight: 700, fontSize: 18 }}>{label}</div>
        <button className="btn sm" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}>›</button>
      </div>

      <div className="stats">
        <div className="stat wide">
          <div className="k">Total sales · ಒಟ್ಟು ಮಾರಾಟ</div>
          <div className="v">{money(t.sales)}</div>
          <div className="small muted">{t.bills.length === 1 ? "1 bill" : `${t.bills.length} bills`}</div>
        </div>
        <div className="stat"><div className="k">💵 Cash</div><div className="v">{money(t.cash)}</div></div>
        <div className="stat"><div className="k">📱 UPI</div><div className="v">{money(t.upi)}</div></div>
        <div className="stat"><div className="k">📒 Khata given</div><div className="v" style={{ color: "#fbbf24" }}>{money(t.creditGiven)}</div></div>
        <div className="stat"><div className="k">↩ Khata received</div><div className="v" style={{ color: "#86efac" }}>{money(t.creditBack)}</div></div>
      </div>

      <button
        className="btn block"
        style={{ marginTop: 12 }}
        onClick={() =>
          speak(
            `ಇಂದು ಒಟ್ಟು ${Math.round(t.sales)} ರೂಪಾಯಿ. ನಗದು ${Math.round(t.cash)}. ಯುಪಿಐ ${Math.round(t.upi)}. ಸಾಲ ${Math.round(t.creditGiven)}.`,
            `Total ${Math.round(t.sales)} rupees. Cash ${Math.round(t.cash)}. UPI ${Math.round(t.upi)}. Khata ${Math.round(t.creditGiven)}.`,
          )
        }
      >
        🔊 Read out the summary
      </button>

      <div className="section-title">Bills · ಬಿಲ್‌ಗಳು</div>
      <div className="stack">
        {t.bills.length === 0 && <div className="muted" style={{ textAlign: "center", padding: 20 }}>No bills yet</div>}
        {t.bills.map((b) => (
          <button key={b.id} className="list-item" onClick={() => setOpen(b)}>
            <div className="grow">
              <div style={{ fontWeight: 700 }}>{money(b.total)}</div>
              <div className="small muted">
                {new Date(b.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} · {b.lines.length} items
                {b.customerId && ` · ${state.customers.find((c) => c.id === b.customerId)?.name}`}
              </div>
            </div>
            <div className="row" style={{ gap: 4 }}>
              {b.payments.cash > 0 && <span className="dot" style={{ background: "var(--ok)" }} title="cash" />}
              {b.payments.upi > 0 && <span className="dot" style={{ background: "var(--accent)" }} title="UPI" />}
              {b.payments.credit > 0 && <span className="dot" style={{ background: "var(--warn)" }} title="khata" />}
            </div>
          </button>
        ))}
      </div>

      {open && (
        <Sheet title={`Bill · ${money(open.total)}`} onClose={() => setOpen(null)}>
          <div className="stack">
            {open.lines.map((l) => {
              const p = findProduct(state, l.productId);
              return (
                <div key={l.id} className="row">
                  <div className="grow"><b>{p?.kn}</b> <span className="muted small">{p?.name} · {qtyText(l, p)}</span></div>
                  <b>{money(l.amount)}</b>
                </div>
              );
            })}
            <div className="small muted">
              {(["cash", "upi", "credit"] as const).filter((m) => open.payments[m] > 0).map((m) => `${m === "credit" ? "Khata" : m.toUpperCase()} ${money(open.payments[m])}`).join(" · ")}
            </div>
            <div className="row">
              <a className="btn grow" href={`sms:?body=${encodeURIComponent(smsText(open, state))}`}>💬 SMS</a>
              <a className="btn grow" style={{ background: "#128c7e", border: 0 }} href={whatsappLink(billText(open, state))} target="_blank" rel="noreferrer">
                WhatsApp
              </a>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
