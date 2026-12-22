// The companion on the Bill screen: who the bill is for (with what they owe and their
// usual order in one tap), and small "often bought with this" chips. See companion.ts.
import { useMemo, useState } from "react";
import { addItem, lineFromItem, money, qtyText, setBillCustomer } from "../lib/billing";
import { nextItems, usualOrder } from "../lib/companion";
import { daysText, dueOf } from "../lib/khata";
import { useStore } from "../lib/store";
import { billUsual, clearWhichUsual, useVoice } from "../lib/voiceController";
import { CustomerPicker } from "../screens/ReviewScreen";
import { haptic } from "./motion";
import { Icon } from "./ui";

/** In the bill's header: choose who the bill is for. Gone once someone is chosen. */
export function CustomerButton() {
  const customerId = useStore((s) => s.session.customerId);
  const [picking, setPicking] = useState(false);
  return (
    <>
      {!customerId && (
        <button type="button" className="icon-btn cust-btn" aria-label="Who is this bill for? Choose a customer" onClick={() => setPicking(true)}>
          <PersonIcon />
        </button>
      )}
      {picking && (
        <CustomerPicker
          title="Who is this bill for? · ಯಾರ ಬಿಲ್?"
          onClose={() => setPicking(false)}
          onPick={(id) => {
            setBillCustomer(id);
            setPicking(false);
          }}
        />
      )}
    </>
  );
}

export function BillCustomer() {
  const customerId = useStore((s) => s.session.customerId);
  const lines = useStore((s) => s.session.lines);
  const bills = useStore((s) => s.bills);
  const products = useStore((s) => s.products);
  const customers = useStore((s) => s.customers);
  const khata = useStore((s) => s.khata);
  const { whichUsual } = useVoice();
  const customer = customers.find((c) => c.id === customerId);
  const usual = useMemo(() => (customerId ? usualOrder(bills, products, customerId) : undefined), [bills, products, customerId]);

  if (whichUsual) {
    return (
      <div className="size-ask" role="status">
        <div>Whose usual? · <b>ಯಾರದು?</b></div>
        <div className="chips">
          {whichUsual.map((id) => {
            const c = customers.find((x) => x.id === id);
            return c && (
              <button key={id} type="button" className="chip" onClick={() => billUsual(id)}>
                {c.name}{c.phone ? ` · ${c.phone.slice(-4)}` : ""}
              </button>
            );
          })}
          <button type="button" className="chip" onClick={clearWhichUsual}>None</button>
        </div>
      </div>
    );
  }
  if (!customer) return null;
  const due = dueOf(khata, customer);
  const left = usual?.items.filter((i) => !lines.some((l) => l.productId === i.product.id)).length ?? 0;
  return (
    <div className="cust-strip">
      <div className="who">
        <b>{customer.name}</b>
        {due.balance > 0 && <span className="owes">owes {money(due.balance)}{due.days > 0 && ` · ${daysText(due.days)}`}</span>}
      </div>
      {left > 0 && (
        <button type="button" className="btn sm" onClick={() => { haptic(10); billUsual(customer.id); }}>
          <Icon.plus /> {usual?.kind === "usual" ? "Usual" : "Last order"} ({left})
        </button>
      )}
      <button type="button" className="icon-btn ao-x" aria-label={`This bill is not for ${customer.name}`} onClick={() => setBillCustomer(undefined)}>
        ✕
      </button>
    </div>
  );
}

/** Up to three items likely to come next; one tap adds one. */
export function NextItems() {
  const on = useStore((s) => s.settings.suggest);
  const lines = useStore((s) => s.session.lines);
  const customerId = useStore((s) => s.session.customerId);
  const bills = useStore((s) => s.bills);
  const products = useStore((s) => s.products);
  const items = useMemo(() => (on ? nextItems(bills, products, lines, customerId) : []), [on, bills, products, lines, customerId]);
  const { whichUsual } = useVoice();
  if (!items.length || whichUsual) return null; // one question at a time: the bill needs the room
  return (
    <div className="next-items" role="group" aria-label="Often bought with this">
      <span className="small muted">ಇದರ ಜೊತೆ<br />Often with</span>
      <div className="chips">
        {items.map((item) => {
          const qty = qtyText(lineFromItem(item), item.product);
          return (
            <button
              key={item.product.id}
              type="button"
              className="chip"
              aria-label={`Add ${item.product.name}, ${qty}`}
              onClick={() => { haptic(10); addItem(item); }}
            >
              <Icon.plus /> {item.product.kn || item.product.name} <span className="muted small">{qty}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A person, in the same stroke style as the other icons. */
function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.9-3.7 3.9-5.5 7.5-5.5s6.6 1.8 7.5 5.5" />
    </svg>
  );
}
