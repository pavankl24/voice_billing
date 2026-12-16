import { useEffect, useMemo, useState } from "react";
import { Icon, Sheet } from "../components/ui";
import { billText, billTotal, findProduct, money, qtyText, saveBill, setStatus, smsText } from "../lib/billing";
import { keyWords, similarity } from "../lib/kannada";
import { customerBalance, getState, setState, uid, updateSettings, useStore } from "../lib/store";
import type { Bill, Payments } from "../lib/types";
import { isValidUpiId, smsLink, upiLink, upiQr, whatsappLink } from "../lib/upi";
import { onVoicePayment } from "../lib/voiceController";

type Mode = "cash" | "upi" | "credit" | "split";

export default function ReviewScreen({ onSaved }: { onSaved: (b: Bill) => void }) {
  const lines = useStore((s) => s.session.lines);
  const settings = useStore((s) => s.settings);
  const customers = useStore((s) => s.customers);
  const total = billTotal(lines);

  const [mode, setMode] = useState<Mode>("cash");
  /** money actually received now (cash/UPI); empty = full amount */
  const [received, setReceived] = useState("");
  const [split, setSplit] = useState<Payments>({ cash: 0, upi: 0, credit: 0 });
  const [customerId, setCustomerId] = useState<string | undefined>();
  const [pickCustomer, setPickCustomer] = useState(false);
  const [suggestName, setSuggestName] = useState("");
  const [qr, setQr] = useState("");
  const [upiDraft, setUpiDraft] = useState("");

  const r2 = (n: number) => Math.round(n * 100) / 100;
  const got = received.trim() === "" ? total : Math.max(0, parseFloat(received) || 0);
  const paidNow = Math.min(got, total);
  const change = mode === "cash" ? r2(Math.max(0, got - total)) : 0;
  const pay: Payments =
    mode === "split"
      ? split
      : mode === "credit"
        ? { cash: 0, upi: 0, credit: total }
        : { cash: mode === "cash" ? r2(paidNow) : 0, upi: mode === "upi" ? r2(paidNow) : 0, credit: r2(total - paidNow) };
  const sum = r2(pay.cash + pay.upi + pay.credit);
  const remaining = r2(total - sum);
  const needCustomer = pay.credit > 0 && !customerId;
  const canSave = Math.abs(remaining) < 0.01 && !needCustomer;
  const customer = customers.find((c) => c.id === customerId);

  const findCustomer = (name: string) => {
    const k = keyWords(name).join("");
    const best = getState()
      .customers.map((c) => ({ c, s: similarity(keyWords(c.name).join(""), k) }))
      .sort((a, b) => b.s - a.s)[0];
    if (best && best.s >= 0.75) setCustomerId(best.c.id);
    else {
      setSuggestName(name.charAt(0).toUpperCase() + name.slice(1));
      setPickCustomer(true);
    }
  };

  // voice: "cash" · "UPI" · "Ramesh khatege haaku" · "saavira cash baaki Ramesh khatege"
  useEffect(
    () =>
      onVoicePayment(({ method, amount, name }) => {
        setMode(method);
        setReceived(amount !== undefined ? String(amount) : "");
        const t = billTotal(getState().session.lines);
        const owes = method === "credit" || (amount !== undefined && amount < t);
        if (owes && name) findCustomer(name);
        else if (owes) setPickCustomer(true);
      }),
    [],
  );

  const upiAmount = pay.upi;
  useEffect(() => {
    if (upiAmount > 0 && isValidUpiId(settings.upiId)) {
      upiQr(upiLink(settings.upiId, settings.shopName, upiAmount, "Bill")).then(setQr);
    } else setQr("");
  }, [upiAmount, settings.upiId, settings.shopName]);

  const choose = (m: Mode) => {
    setMode(m);
    setReceived("");
    if (m === "split") setSplit({ cash: total, upi: 0, credit: 0 });
    if (m === "credit" && !customerId) setPickCustomer(true);
  };

  // quick amounts a customer might hand over in cash
  const quick = useMemo(() => {
    const ups = [10, 50, 100, 500].map((s) => Math.ceil(total / s) * s).filter((v) => v > total);
    return [...new Set(ups)].slice(0, 3);
  }, [total]);

  const save = () => {
    const bill = saveBill(pay, pay.credit > 0 ? customerId : undefined);
    onSaved(bill);
  };

  return (
    <div className="screen review">
      <div className="row" style={{ marginBottom: 6 }}>
        <button className="icon-btn" onClick={() => setStatus("active")} aria-label="Back to bill"><Icon.back /></button>
        <div className="grow muted" style={{ fontWeight: 600 }}>{lines.length} items · back to edit</div>
        {settings.practice && <span className="badge">PRACTICE</span>}
      </div>

      <div className="card" style={{ textAlign: "center", background: "linear-gradient(135deg,#0c2d48,#1e1b4b)", borderColor: "#1e4a73" }}>
        <div className="muted" style={{ fontWeight: 600 }}>Total · ಒಟ್ಟು</div>
        <div className="huge">{money(total)}</div>
        <div className="small muted" style={{ marginTop: 6 }}>
          Say “cash”, “UPI”, “Ramesh khatege haaku” or “saavira cash, baaki Ramesh khatege”
        </div>
      </div>

      <div className="section-title">Payment · ಪಾವತಿ</div>
      <div className="pay-grid">
        <button className={`pay cash ${mode === "cash" ? "on" : ""}`} onClick={() => choose("cash")}>
          <span className="ico">💵</span>Cash<small>ನಗದು</small>
        </button>
        <button className={`pay upi ${mode === "upi" ? "on" : ""}`} onClick={() => choose("upi")}>
          <span className="ico">📱</span>UPI<small>ಯುಪಿಐ</small>
        </button>
        <button className={`pay credit ${mode === "credit" ? "on" : ""}`} onClick={() => choose("credit")}>
          <span className="ico">📒</span>Khata<small>ಸಾಲ</small>
        </button>
      </div>
      {(mode === "cash" || mode === "upi") && (
        <div className="card" style={{ marginTop: 10 }}>
          <label className="lbl" style={{ marginTop: 0 }}>Amount received · ಪಡೆದ ಹಣ</label>
          <div className="row">
            <input
              className="field"
              inputMode="decimal"
              placeholder={`${total} (full)`}
              value={received}
              onChange={(e) => setReceived(e.target.value.replace(/[^\d.]/g, ""))}
              style={{ fontSize: 22, fontWeight: 700 }}
            />
            {received && <button className="btn sm" onClick={() => setReceived("")}>Full</button>}
          </div>
          {mode === "cash" && (
            <div className="chips" style={{ marginTop: 8 }}>
              {quick.map((v) => (
                <button key={v} className={`chip ${parseFloat(received) === v ? "on" : ""}`} onClick={() => setReceived(String(v))}>{money(v)}</button>
              ))}
            </div>
          )}
          {change > 0 && <div className="remain good">Give back change · ಚಿಲ್ಲರೆ {money(change)}</div>}
          {pay.credit > 0 && (
            <div className="remain bad" style={{ background: "#3b2a06", color: "#fde68a" }}>
              {money(pay.credit)} not paid → goes to khata (loan)
            </div>
          )}
        </div>
      )}

      <button className={`chip ${mode === "split" ? "on" : ""}`} style={{ marginTop: 10 }} onClick={() => choose("split")}>
        ➗ Split: part cash, part UPI, part khata
      </button>

      {mode === "split" && (
        <div className="card" style={{ marginTop: 10 }}>
          {(["cash", "upi", "credit"] as const).map((m) => (
            <div className="split-row" key={m}>
              <span>{m === "cash" ? "💵 Cash" : m === "upi" ? "📱 UPI" : "📒 Khata"}</span>
              <div className="row">
                <input
                  className="field"
                  inputMode="decimal"
                  value={split[m] || ""}
                  placeholder="0"
                  onChange={(e) => setSplit({ ...split, [m]: Math.max(0, parseFloat(e.target.value) || 0) })}
                />
                <button className="btn sm" onClick={() => setSplit({ ...split, [m]: Math.max(0, Math.round((split[m] + remaining) * 100) / 100) })} title="Put the rest here">
                  Rest
                </button>
              </div>
            </div>
          ))}
          <div className={`remain ${Math.abs(remaining) < 0.01 ? "good" : "bad"}`}>
            {Math.abs(remaining) < 0.01 ? "Adds up ✓" : remaining > 0 ? `${money(remaining)} still to pay` : `${money(-remaining)} too much`}
          </div>
        </div>
      )}

      {pay.credit > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          <div className="row">
            <div className="grow">
              <div className="small muted">Khata (loan) for</div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{customer ? customer.name : "Choose customer"}</div>
              {customer && (
                <div className="small muted">
                  Owes now {money(customerBalance(getState(), customer.id))} → after {money(customerBalance(getState(), customer.id) + pay.credit)}
                </div>
              )}
            </div>
            <button className="btn sm" onClick={() => setPickCustomer(true)}>{customer ? "Change" : "Choose"}</button>
          </div>
        </div>
      )}

      {pay.upi > 0 && (
        <div className="card" style={{ marginTop: 10, textAlign: "center" }}>
          {qr ? (
            <>
              <div className="qr"><img src={qr} alt={`UPI QR for ${money(pay.upi)}`} /></div>
              <div style={{ marginTop: 8, fontWeight: 700 }}>Scan to pay {money(pay.upi)}</div>
              <div className="small muted">{settings.upiId}</div>
            </>
          ) : (
            <div className="stack">
              <div className="note warn">Add your shop's UPI ID once to show a QR with the exact amount.</div>
              <div className="row">
                <input className="field" placeholder="yourshop@okaxis" value={upiDraft} onChange={(e) => setUpiDraft(e.target.value)} />
                <button className="btn sm primary" disabled={!isValidUpiId(upiDraft)} onClick={() => updateSettings({ upiId: upiDraft.trim() })}>Save</button>
              </div>
            </div>
          )}
        </div>
      )}

      <details className="card" style={{ marginTop: 10 }}>
        <summary style={{ fontWeight: 700, cursor: "pointer" }}>Items ({lines.length})</summary>
        <div className="stack" style={{ marginTop: 10 }}>
          {lines.map((l) => {
            const p = findProduct(getState(), l.productId);
            return (
              <div key={l.id} className="row small">
                <div className="grow">{p?.kn} <span className="muted">{qtyText(l, p)}</span></div>
                <b>{money(l.amount)}</b>
              </div>
            );
          })}
        </div>
      </details>

      <button className="btn ok block" style={{ marginTop: 14, minHeight: 60, fontSize: 18 }} disabled={!canSave} onClick={save}>
        {needCustomer ? "Choose khata customer" : `Save bill · ${money(total)}`}
      </button>

      {pickCustomer && (
        <CustomerPicker
          initialName={suggestName}
          onClose={() => setPickCustomer(false)}
          onPick={(id) => { setCustomerId(id); setPickCustomer(false); }}
        />
      )}
    </div>
  );
}

export function CustomerPicker({ onPick, onClose, initialName = "" }: { onPick: (id: string) => void; onClose: () => void; initialName?: string }) {
  const customers = useStore((s) => s.customers);
  const state = useStore((s) => s);
  const [q, setQ] = useState(initialName);
  const [phone, setPhone] = useState("");
  const list = useMemo(() => {
    const k = keyWords(q).join("");
    return customers.filter((c) => !k || keyWords(c.name).join("").includes(k) || (c.phone ?? "").includes(q));
  }, [customers, q]);

  const addNew = () => {
    const id = uid();
    setState((s) => ({ ...s, customers: [...s.customers, { id, name: q.trim(), phone: phone.trim() || undefined }] }));
    onPick(id);
  };

  return (
    <Sheet title="Khata customer · ಗ್ರಾಹಕ" onClose={onClose}>
      <div className="stack">
        <input className="field" placeholder="Name · ಹೆಸರು" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        {list.map((c) => (
          <button key={c.id} className="list-item" onClick={() => onPick(c.id)}>
            <div className="grow">
              <div style={{ fontWeight: 700 }}>{c.name}</div>
              <div className="small muted">{c.phone ?? "no phone"}</div>
            </div>
            <span className="small" style={{ color: "#fbbf24", fontWeight: 700 }}>{money(customerBalance(state, c.id))}</span>
          </button>
        ))}
        {q.trim() && !customers.some((c) => c.name.toLowerCase() === q.trim().toLowerCase()) && (
          <div className="card stack">
            <div style={{ fontWeight: 700 }}>New customer: {q.trim()}</div>
            <input className="field" inputMode="tel" placeholder="Phone (for SMS / WhatsApp)" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <button className="btn primary" onClick={addNew}><Icon.plus /> Add & use</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function DoneSheet({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const state = useStore((s) => s);
  const customer = state.customers.find((c) => c.id === bill.customerId);
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const digits = phone.replace(/\D/g, "");
  const okPhone = digits.length >= 10;

  // remember a khata customer's number for next time
  const rememberPhone = () => {
    if (customer && okPhone && customer.phone !== phone.trim()) {
      setState((s) => ({ ...s, customers: s.customers.map((c) => (c.id === customer.id ? { ...c, phone: phone.trim() } : c)) }));
    }
  };

  return (
    <Sheet onClose={onClose}>
      <div style={{ textAlign: "center", padding: "6px 0 14px" }}>
        <div style={{ fontSize: 46 }}>✅</div>
        <div className="huge">{money(bill.total)}</div>
        <div className="muted">{bill.practice ? "Practice bill (not saved)" : "Bill saved"}</div>
        {bill.payments.credit > 0 && customer && (
          <div className="small" style={{ color: "#fde68a", marginTop: 4 }}>{money(bill.payments.credit)} added to {customer.name}'s khata</div>
        )}
      </div>
      <div className="stack">
        <label className="lbl" style={{ margin: 0 }}>Send the bill to the customer? (optional)</label>
        <input className="field" inputMode="tel" placeholder="Customer mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <div className="row">
          <a
            className={`btn grow ${okPhone ? "" : "disabled-link"}`}
            href={okPhone ? smsLink(smsText(bill, state), phone) : undefined}
            onClick={rememberPhone}
          >
            💬 SMS
          </a>
          <a
            className="btn grow"
            style={{ background: "#128c7e", border: 0 }}
            href={whatsappLink(billText(bill, state), phone)}
            target="_blank"
            rel="noreferrer"
            onClick={rememberPhone}
          >
            WhatsApp
          </a>
        </div>
        <div className="small muted">SMS works on every phone, even without WhatsApp. Your phone's SMS app opens with the bill ready; you press send.</div>
        <button className="btn block" onClick={() => printBill(billText(bill, state))}>🖨 Print</button>
        <button className="btn primary block" onClick={onClose}>Next bill</button>
      </div>
    </Sheet>
  );
}

function printBill(text: string) {
  const w = window.open("", "_blank", "width=320,height=600");
  if (!w) return;
  const pre = w.document.createElement("pre");
  pre.style.cssText = "font:14px monospace;white-space:pre-wrap;width:58mm";
  pre.textContent = text.replace(/\*/g, "");
  w.document.body.appendChild(pre);
  w.print();
}
