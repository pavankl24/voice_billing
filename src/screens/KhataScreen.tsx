import { useMemo, useRef, useState } from "react";
import { pulse, useFlipList } from "../components/feel";
import { AvatarFan, Scramble, SwipeRow } from "../components/fx";
import { RollingNumber, SearchExpand } from "../components/motion";
import { Icon, Sheet } from "../components/ui";
import { keyWords } from "../lib/kannada";
import { money } from "../lib/billing";
import { customerBalance, setState, uid, useStore } from "../lib/store";
import type { Customer } from "../lib/types";
import { isValidUpiId, smsLink, upiLink, whatsappLink } from "../lib/upi";
import { CustomerPicker } from "./ReviewScreen";

export default function KhataScreen() {
  const state = useStore((s) => s);
  const [open, setOpen] = useState<{ c: Customer; from: HTMLElement | null; settle?: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(
    () => state.customers.map((c) => ({ c, bal: customerBalance(state, c.id) })).sort((a, b) => b.bal - a.bal),
    [state],
  );
  const outstanding = rows.reduce((a, r) => a + Math.max(0, r.bal), 0);
  const owing = rows.filter((r) => r.bal > 0);
  const shown = useMemo(() => {
    const k = keyWords(q).join("");
    if (!k && !q.trim()) return rows;
    return rows.filter(({ c }) => (k && keyWords(c.name).join("").includes(k)) || (q.trim() && (c.phone ?? "").includes(q.trim())));
  }, [rows, q]);
  // rows glide when one moves or goes (not while a search filters them)
  useFlipList(listRef, shown.map((r) => r.c.id).join(), !q);

  const rowOf = (id: string) => listRef.current?.querySelector<HTMLElement>(`[data-flip="${id}"] .swipe-fg`) ?? null;

  return (
    <div>
      <div className="stat wide owe-hero">
        <div className="k">To collect · ಬರಬೇಕಾದ ಸಾಲ</div>
        <div className="v" style={{ color: "var(--warn)" }}><RollingNumber value={outstanding} format={money} from={0} /></div>
        <div className="small muted">
          {owing.length === 1 ? "1 customer owes money" : `${owing.length} customers owe money`}
        </div>
        {/* who owes: a stack of faces that fans out with names */}
        <AvatarFan
          label={`${owing.length} customers owe money`}
          people={owing.map((r) => r.c)}
          onPick={(id, el) => {
            const c = state.customers.find((x) => x.id === id);
            if (c) setOpen({ c, from: rowOf(id) ?? el });
          }}
        />
      </div>

      <div className="list-head">
        <SearchExpand value={q} onChange={setQ} placeholder="Search name or phone" label="Search customers">
          <div className="section-title" style={{ margin: 0 }}><Scramble text="Customers · ಗ್ರಾಹಕರು" once="title:customers" /></div>
        </SearchExpand>
        <button className="btn sm" onClick={() => setAdding(true)}><Icon.plus /> Add</button>
      </div>
      <div className="stack rows" ref={listRef} style={{ position: "relative" }}>
        {rows.length === 0 && (
          <div className="empty-card">
            <Icon.khata />
            <div>No khata yet. When billing, say “Ramesh khatege haaku”.</div>
          </div>
        )}
        {rows.length > 0 && shown.length === 0 && <div className="empty-card"><div>No customer matches “{q}”</div></div>}
        {shown.map(({ c, bal }) => (
          <SwipeRow
            key={c.id}
            flip={c.id}
            className="list-item"
            label={`${c.name}, ${bal > 0 ? `owes ${money(bal)}` : "nothing owed"}. Open`}
            onTap={(el) => setOpen({ c, from: el })}
            actions={[
              ...(c.phone
                ? [{
                    id: "call", label: "Call", aria: `Call ${c.name}`, icon: <Icon.phone />, tone: "ok" as const,
                    run: () => {
                      window.location.href = `tel:${c.phone}`;
                    },
                  }]
                : []),
              {
                id: "settle", label: "Settle", aria: `Settle ${c.name}'s balance`, icon: <Icon.wallet />, tone: "accent" as const,
                run: (row: HTMLElement) => setOpen({ c, from: row.querySelector<HTMLElement>(".swipe-fg"), settle: true }),
              },
            ]}
          >
            <span className="avatar" aria-hidden>{c.name.trim().charAt(0).toUpperCase() || "?"}</span>
            <div className="grow">
              <div className="li-title">{c.name}</div>
              <div className="small muted">{c.phone ?? "no phone"}</div>
            </div>
            <div style={{ fontWeight: 800, fontSize: 18, color: bal > 0 ? "var(--warn)" : "var(--ok)" }}>
              <RollingNumber value={bal} format={money} />
            </div>
          </SwipeRow>
        ))}
      </div>

      {adding && <CustomerPicker onClose={() => setAdding(false)} onPick={() => setAdding(false)} />}
      {open && <CustomerSheet customer={open.c} from={open.from} settle={open.settle} onClose={() => setOpen(null)} />}
    </div>
  );
}

function CustomerSheet({ customer, from, settle, onClose }: { customer: Customer; from: HTMLElement | null; settle?: boolean; onClose: () => void }) {
  const state = useStore((s) => s);
  const bal = customerBalance(state, customer.id);
  // "Settle" (swipe) fills in the whole balance; the owner still picks Cash or UPI
  const [amt, setAmt] = useState(settle && bal > 0 ? String(Math.round(bal * 100) / 100) : "");
  const entries = state.khata.filter((e) => e.customerId === customer.id).sort((a, b) => b.createdAt - a.createdAt);
  const hero = useRef<HTMLDivElement>(null);

  const receive = (method: "cash" | "upi") => {
    const a = parseFloat(amt);
    if (!(a > 0)) return;
    setState((s) => ({ ...s, khata: [...s.khata, { id: uid(), customerId: customer.id, createdAt: Date.now(), amount: -a, method }] }));
    setAmt("");
    pulse(hero.current, 0.8); // the balance card pulses: the payment is in
  };

  const { upiId, shopName } = state.settings;
  const reminder =
    `ನಮಸ್ಕಾರ ${customer.name}, ${shopName} ಅಂಗಡಿಯಲ್ಲಿ ನಿಮ್ಮ ಬಾಕಿ ${money(bal)}.\n` +
    `Hello ${customer.name}, your balance at ${shopName} is ${money(bal)}.` +
    (isValidUpiId(upiId) ? `\nPay by UPI: ${upiLink(upiId, shopName, bal, "Khata")}` : "");
  const smsReminder = `${shopName}: Dear ${customer.name}, your balance is Rs${Math.round(bal * 100) / 100}.` +
    (isValidUpiId(upiId) ? ` Pay by UPI to ${upiId}.` : "") + " Thank you";

  return (
    <Sheet title={customer.name} onClose={onClose} from={from}>
      <div className="stack">
        <div ref={hero} className={`card total-hero plain ${bal > 0 ? "" : "clear"}`}>
          <div className="muted small">Balance · ಬಾಕಿ</div>
          <div className="huge" style={{ color: bal > 0 ? "var(--warn)" : "var(--ok)" }}><RollingNumber value={bal} format={money} /></div>
        </div>
        <label className="lbl">Payment received · ಹಣ ಬಂತು</label>
        <div className="row">
          <input className="field" inputMode="decimal" placeholder="Amount" value={amt} onChange={(e) => setAmt(e.target.value)} autoFocus={settle} />
          <button className="btn sm ok" onClick={() => receive("cash")}>Cash</button>
          <button className="btn sm primary" onClick={() => receive("upi")}>UPI</button>
        </div>
        {bal > 0 && (
          <div className="row">
            <a className={`btn grow ${customer.phone ? "" : "disabled-link"}`} href={customer.phone ? smsLink(smsReminder, customer.phone) : undefined}>
              💬 SMS reminder
            </a>
            <a className="btn grow wa" href={whatsappLink(reminder, customer.phone)} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          </div>
        )}
        <div className="section-title">History</div>
        {entries.map((e) => (
          <div key={e.id} className="row small">
            <div className="grow muted">{new Date(e.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
            <b style={{ color: e.amount > 0 ? "var(--warn)" : "var(--ok)" }}>
              {e.amount > 0 ? `+${money(e.amount)} bill` : `−${money(-e.amount)} ${e.method?.toUpperCase() ?? ""}`}
            </b>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
