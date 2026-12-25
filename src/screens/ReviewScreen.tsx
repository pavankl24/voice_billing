import { useEffect, useMemo, useRef, useState } from "react";
import { CheckDraw, IconSwap, More } from "../components/fx";
import { haptic, ProgressButton, RollingNumber, Segmented } from "../components/motion";
import { Icon, Sheet, Toggle } from "../components/ui";
import { useAuth } from "../lib/auth";
import { billText, billTotal, findProduct, money, qtyText, saveBill, setStatus, smsText } from "../lib/billing";
import { keyWords, similarity } from "../lib/kannada";
import { customerBalance, getState, setState, uid, updateSettings, useStore } from "../lib/store";
import type { Bill, Payments } from "../lib/types";
import { indianMobile } from "../lib/phone";
import { askPhoneSms, canPhoneSms, openAppSettings, phoneSmsAllowed, sendPhoneSms } from "../lib/phoneSms";
import { channelsOf, resultText, sendBill, sendsBySim, sendsItself, stillToSend, type Results } from "../lib/sendBill";
import { canSendMessages, refreshPlan, usePlan } from "../lib/plan";
import { serverReady } from "../lib/server";
import { isValidUpiId, smsLink, upiLink, upiQr, whatsappLink } from "../lib/upi";
import { lineNeedsPrice } from "../lib/shopSetup";
import { onVoicePayment, toast } from "../lib/voiceController";

type Mode = "cash" | "upi" | "credit" | "split";

export default function ReviewScreen({ onSaved }: { onSaved: (b: Bill) => void }) {
  const lines = useStore((s) => s.session.lines);
  const settings = useStore((s) => s.settings);
  const customers = useStore((s) => s.customers);
  const total = billTotal(lines);
  const products = useStore((s) => s.products);
  const noPrice = lines.filter((l) => lineNeedsPrice(l, products.find((p) => p.id === l.productId)));

  const [mode, setMode] = useState<Mode>("cash");
  /** money actually received now (cash/UPI); empty = full amount */
  const [received, setReceived] = useState("");
  const [split, setSplit] = useState<Payments>({ cash: 0, upi: 0, credit: 0 });
  const [customerId, setCustomerId] = useState<string | undefined>(() => getState().session.customerId);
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
      onVoicePayment(({ method, amount, name, amountOnly }) => {
        // only the money was said: UPI stays UPI
        setMode((m) => (amountOnly && m === "upi" ? m : method));
        setReceived(amount !== undefined ? String(amount) : "");
        const t = billTotal(getState().session.lines);
        const owes = method === "credit" || (amount !== undefined && amount < t);
        if (owes && name) findCustomer(name);
        else if (owes && !getState().session.customerId) setPickCustomer(true);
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
    if (!canSave) return;
    const bill = saveBill(pay, pay.credit > 0 ? customerId : getState().session.customerId);
    onSaved(bill);
  };

  return (
    <div className="screen review">
      <div className="row" style={{ marginBottom: 6 }}>
        <button className="icon-btn" onClick={() => setStatus("active")} aria-label="Back to bill"><Icon.back /></button>
        <div className="grow muted" style={{ fontWeight: 600 }}>{lines.length === 1 ? "1 item" : `${lines.length} items`}</div>
        {settings.practice && <span className="badge">Practice</span>}
      </div>

      <div className="card total-hero">
        <div className="muted" style={{ fontWeight: 600 }}>Total</div>
        <div className="huge"><RollingNumber value={total} format={money} /></div>
        <div className="small muted" style={{ marginTop: 6 }}>
          Say “cash”, “UPI”, “Ramesh khatege haaku” or “saavira cash, baaki Ramesh khatege”
        </div>
      </div>

      {noPrice.length > 0 && (
        <div className="note warn no-price-note" role="alert">
          <b>{noPrice.length === 1 ? "1 item has" : `${noPrice.length} items have`} no price</b> and count as ₹0:{" "}
          {noPrice.map((l) => products.find((p) => p.id === l.productId)).map((p) => p?.kn || p?.name).filter(Boolean).join(", ")}.{" "}
          <button type="button" className="link-btn" onClick={() => setStatus("active")}>Go back and tap “price?”</button>
        </div>
      )}

      <div className="section-title">Payment</div>
      <Segmented<Mode>
        className="pay-seg"
        label="Payment method"
        value={mode === "split" ? undefined : mode}
        onChange={choose}
        options={[
          { value: "cash", aria: "Cash", label: <>Cash</> },
          { value: "upi", aria: "UPI", label: <>UPI</> },
          { value: "credit", aria: "Khata", label: <>Khata</> },
        ]}
      />
      {(mode === "cash" || mode === "upi") && (
        <div className="card" style={{ marginTop: 10 }}>
          <label className="lbl" style={{ marginTop: 0 }}>Amount received</label>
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
          {change > 0 && <div className="remain good">Give back change {money(change)}</div>}
          {pay.credit > 0 && (
            <div className="remain owe">
              {money(pay.credit)} not paid. It goes to khata.
            </div>
          )}
        </div>
      )}

      <button className={`chip split-chip ${mode === "split" ? "on" : ""}`} aria-pressed={mode === "split"} onClick={() => choose("split")}>
        Split between cash, UPI and khata
      </button>

      {mode === "split" && (
        <div className="card" style={{ marginTop: 10 }}>
          {(["cash", "upi", "credit"] as const).map((m) => (
            <div className="split-row" key={m}>
              <span>{m === "cash" ? "Cash" : m === "upi" ? "UPI" : "Khata"}</span>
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
            {Math.abs(remaining) < 0.01 ? "Adds up" : remaining > 0 ? `${money(remaining)} still to pay` : `${money(-remaining)} too much`}
          </div>
        </div>
      )}

      {pay.credit > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          <div className="row">
            <div className="grow">
              <div className="small muted">Khata of</div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{customer ? customer.name : "Choose customer"}</div>
              {customer && (
                <div className="small muted">
                  Owes {money(customerBalance(getState(), customer.id))} now, {money(customerBalance(getState(), customer.id) + pay.credit)} after this bill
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
              <div className="row" style={{ justifyContent: "center", gap: 4 }}>
                <span className="small muted">{settings.upiId}</span>
                <CopyButton text={settings.upiId} label="Copy UPI ID" />
              </div>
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
                <div className="grow">{p?.kn || p?.name} <span className="muted">{qtyText(l, p)}</span></div>
                <b>{money(l.amount)}</b>
              </div>
            );
          })}
        </div>
      </details>

      <div className="save-bar">
      <ProgressButton
        className="btn ok block save-btn"
        disabled={!canSave}
        minBusyMs={0}
        doneMs={340}
        doneLabel="Saved"
        onRun={() => true}
        onSuccess={() => haptic([12, 40, 18])}
        onDone={() => save()}
      >
        {needCustomer ? "Choose khata customer" : `Save bill of ${money(total)}`}
      </ProgressButton>
      </div>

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

/** Copy, then the copy icon morphs into a drawn tick for a moment. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1600);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <button
      type="button"
      className="icon-btn copy-btn"
      aria-label={done ? "Copied" : label}
      onClick={() => {
        void navigator.clipboard?.writeText(text).catch(() => {});
        setDone(true);
      }}
    >
      <IconSwap k={done ? "ok" : "copy"}>{done ? <CheckDraw size={20} ring={false} /> : <Icon.copy />}</IconSwap>
    </button>
  );
}

export function CustomerPicker({ onPick, onClose, initialName = "", title = "Khata customer" }: { onPick: (id: string) => void; onClose: () => void; initialName?: string; title?: string }) {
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
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        <input className="field" placeholder="Name" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        {list.map((c) => (
          <button key={c.id} className="list-item" onClick={() => onPick(c.id)}>
            <div className="grow">
              <div style={{ fontWeight: 700 }}>{c.name}</div>
              <div className="small muted">{c.phone ?? "no phone"}</div>
            </div>
            <span className="small" style={{ color: "var(--warn)", fontWeight: 700 }}>{money(customerBalance(state, c.id))}</span>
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

/** Bills already sent by themselves (the server also refuses to send one twice). */
const autoSent = new Set<string>();

export function DoneSheet({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const state = useStore((s) => s);
  const customer = state.customers.find((c) => c.id === bill.customerId);
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const digits = phone.replace(/\D/g, "");
  const okPhone = digits.length >= 10;
  const { user } = useAuth();
  const plan = usePlan();
  const [direct] = useState(() => // decided once: using the last message must not change this sheet
    // Opeska can send it by itself: server set up, signed in, messages left, and SMS or WhatsApp on
    serverReady && canSendMessages(plan) && Boolean(user) && user?.via !== "demo" && !bill.practice && channelsOf(state).length > 0);
  /** the SMS can go from this phone's SIM, without opening the SMS app */
  const [sim, setSim] = useState(Boolean(state.settings.phoneSms));
  useEffect(() => void canPhoneSms().then(setSim), []);
  const bySim = !direct && sim && !bill.practice;
  /** the shopkeeper (or the phone) said no to SMS */
  const [refused, setRefused] = useState(false);
  const closed = useRef(false);
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState<Results>({});
  const [sent, setSent] = useState<{ ok: boolean; text: string } | null>(null);
  const left = stillToSend(channelsOf(state), results);

  // remember a khata customer's number for next time
  const rememberPhone = () => {
    if (customer && okPhone && customer.phone !== phone.trim()) {
      setState((s) => ({ ...s, customers: s.customers.map((c) => (c.id === customer.id ? { ...c, phone: phone.trim() } : c)) }));
    }
  };

  /** Asks for the SMS permission first when it is missing. False when it wasn't given. */
  const maySend = async () => {
    if (!bySim || (await phoneSmsAllowed())) return true;
    const ok = await askPhoneSms();
    updateSettings({ phoneSms: ok });
    setRefused(!ok);
    return ok;
  };
  const send = async () => {
    setSending(true);
    setSent(null);
    rememberPhone();
    const result = await (bySim ? sendPhoneSms(indianMobile(phone)!, smsText(bill, state)).then((): Results => ({ sms: "sent" })) : sendBill(bill, state, phone, left)).then(
      (r) => {
        const all = { ...results, ...r };
        setResults(all);
        return resultText(all);
      },
      (e: Error) => ({ ok: false, text: e.message }),
    );
    setSent(result);
    setSending(false);
    if (direct && plan?.on && user) void refreshPlan(user.uid); // messages left
    // the sheet may be closed by now: say it there too when the bill didn't go
    if (!result.ok) toast({ kind: "warn", text: `Bill for ${customer?.name ?? phone}: ${result.text}` });
    else if (closed.current) toast({ kind: "ok", text: `Bill sent to ${customer?.name ?? phone}` });
  };
  const canSend = (bySim || (direct && left.length > 0)) && !sending && !sent?.ok && Boolean(indianMobile(phone));
  /** One tap: the bill goes to the customer by itself while the next one starts. */
  const sendAndNext = async () => {
    if (!(await maySend())) return;
    if (bySim && !state.settings.phoneSms) updateSettings({ phoneSms: true });
    closed.current = true;
    void send();
    onClose();
  };
  useEffect(() => {
    if (!(!direct && state.settings.phoneSms ? sendsBySim(bill, customer) : direct && sendsItself(bill, customer)) || autoSent.has(bill.id)) return;
    autoSent.add(bill.id);
    void send();
  }, []);

  return (
    <Sheet onClose={onClose}>
      <div className="done-head">
        <div className="done-badge" aria-hidden><CheckDraw size={72} /></div>
        <div className="huge"><RollingNumber value={bill.total} format={money} /></div>
        <div className="muted done-title">
          {bill.practice ? "Practice bill (not saved)" : "Bill saved"}
        </div>
        {bill.payments.credit > 0 && customer && (
          <div className="small" style={{ color: "var(--warn)", marginTop: 4 }}>{money(bill.payments.credit)} added to {customer.name}'s khata</div>
        )}
      </div>
      <div className="stack">
        <label className="lbl" style={{ margin: 0 }}>{sent?.ok ? "Bill sent to" : "Customer's mobile number, to send the bill"}</label>
        <input className="field" inputMode="tel" placeholder="10-digit number" value={phone} disabled={sending} onChange={(e) => {
          setPhone(e.target.value);
          setResults({}); // another number: nothing has gone to it yet
          setSent(null);
        }} />
        {(direct || bySim) && (
          <>
            {sending && <div className="note" role="status">Sending the bill…</div>}
            {sent && <div className={`note ${sent.ok ? "" : "warn"}`} role="status">{sent.text}{!sent.ok && <div className="small">You can also send it from your own phone, below.</div>}</div>}
            {refused && (
              <div className="note warn" role="alert">
                SMS is not allowed for Opeska, so the bill was not sent. In the phone's settings tap Permissions, then SMS, then Allow.
                <button type="button" className="btn block" style={{ marginTop: 8 }} onClick={openAppSettings}>Open phone settings</button>
              </div>
            )}
            {customer && (
              <Toggle
                on={bySim ? customer.autoBill !== false : Boolean(customer.autoBill)}
                onChange={(v) => {
                  rememberPhone();
                  setState((s) => ({ ...s, customers: s.customers.map((c) => (c.id === customer.id ? { ...c, autoBill: v } : c)) }));
                }}
                title={`Send ${customer.name} every bill by itself`}
                sub="Turn on only if the customer agreed to get bills this way."
              />
            )}
          </>
        )}
        {!direct && serverReady && customer?.autoBill && !canSendMessages(plan) && !bill.practice && (
          <div className="note warn">No messages left, so {customer.name}'s bill didn't go by itself. Buy more in Settings → your plan, or send it below.</div>
        )}
        {canSend && <button className="btn primary block next-bill" onClick={() => void sendAndNext()}>{bySim ? "Send SMS and next bill" : "Send and next bill"}</button>}
        {(!direct || (sent && !sent.ok)) && <div className="row">
          {(!bySim || refused) && <a
            className={`btn grow ${okPhone ? "" : "disabled-link"}`}
            href={okPhone ? smsLink(smsText(bill, state), phone) : undefined}
            onClick={rememberPhone}
          >
            SMS
          </a>}
          <a
            className="btn grow wa"
            href={whatsappLink(billText(bill, state), phone)}
            target="_blank"
            rel="noreferrer"
            onClick={rememberPhone}
          >
            {bySim ? "Send on WhatsApp too" : "WhatsApp"}
          </a>
        </div>}
        <button className={`btn block next-bill ${canSend ? "" : "primary"}`} onClick={onClose}>{canSend ? "Next bill without sending" : "Next bill"}</button>
        <More label="Print, how SMS works">
          <div className="small muted">{direct ? "Opeska sends the bill from its own number. A bill is never sent twice to the same number." : bySim ? "The SMS goes from this phone's SIM. WhatsApp opens with the bill ready, because WhatsApp lets only registered businesses send by themselves." : "SMS works on every phone, even without WhatsApp. Your phone's SMS app opens with the bill ready; you press send."}</div>
          <button className="btn block" onClick={() => printBill(billText(bill, state))}>Print</button>
        </More>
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
