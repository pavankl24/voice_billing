import { useMemo, useRef, useState, type ReactNode } from "react";
import { Scramble, useSwipePager } from "../components/fx";
import { RollingNumber } from "../components/motion";
import { Icon, PinGate, Sheet } from "../components/ui";
import { billText, findProduct, money, qtyText, smsText } from "../lib/billing";
import { speak } from "../lib/sound";
import { useStore } from "../lib/store";
import type { Bill, KhataEntry } from "../lib/types";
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

type TileKind = "sales" | "cash" | "upi" | "credit" | "back";

function Today() {
  const state = useStore((s) => s);
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<{ bill: Bill; from: HTMLElement } | null>(null);
  const [tile, setTile] = useState<{ kind: TileKind; from: HTMLElement } | null>(null);
  const from = dayStart(offset);
  const to = dayStart(offset + 1);
  // swipe sideways for another day; there is no tomorrow, so that edge rubber-bands back
  const pager = useRef<HTMLDivElement>(null);
  useSwipePager(pager, { canPrev: true, canNext: offset < 0, onPage: (d) => setOffset((o) => Math.min(0, o + d)) });

  const t = useMemo(() => {
    const bills = state.bills.filter((b) => b.createdAt >= from && b.createdAt < to);
    const received = state.khata.filter((e) => e.amount < 0 && e.createdAt >= from && e.createdAt < to);
    const sum = (f: (b: Bill) => number) => bills.reduce((a, b) => a + f(b), 0);
    const recv = (m: "cash" | "upi") => received.filter((e) => e.method === m).reduce((a, e) => a - e.amount, 0);
    return {
      received,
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
      <div className="day-nav">
        <button className="icon-btn" aria-label="Previous day" onClick={() => setOffset(offset - 1)}><Icon.chevL /></button>
        <div className="grow day-label" aria-live="polite">
          <Scramble key={label} text={label} once={`day:${label}`} />
        </div>
        <button className="icon-btn" aria-label="Next day" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}><Icon.chevR /></button>
      </div>

      <div className="stats" ref={pager}>
        <button
          type="button"
          className="stat wide"
          onClick={(e) => setTile({ kind: "sales", from: e.currentTarget })}
          aria-label={`Total sales ${money(t.sales)}, ${t.bills.length} bills. Show bills`}
        >
          <div className="k">Total sales · ಒಟ್ಟು ಮಾರಾಟ</div>
          <div className="v"><RollingNumber key={offset} value={t.sales} format={money} from={0} /></div>
          <div className="small muted">{t.bills.length === 1 ? "1 bill" : `${t.bills.length} bills`}</div>
        </button>
        <Tile k={<><span className="dot cash" aria-hidden /> 💵 Cash</>} name="Cash" value={t.cash} onOpen={(el) => setTile({ kind: "cash", from: el })} />
        <Tile k={<><span className="dot upi" aria-hidden /> 📱 UPI</>} name="UPI" value={t.upi} onOpen={(el) => setTile({ kind: "upi", from: el })} />
        <Tile k="📒 Khata given" name="Khata given" value={t.creditGiven} color="var(--warn)" onOpen={(el) => setTile({ kind: "credit", from: el })} />
        <Tile k="↩ Khata received" name="Khata received" value={t.creditBack} color="var(--ok)" onOpen={(el) => setTile({ kind: "back", from: el })} />
      </div>
      <div className="day-hint" aria-hidden>Swipe for other days · tap a box for details</div>

      <button
        className="btn block speak-btn"
        onClick={() =>
          speak(
            `ಇಂದು ಒಟ್ಟು ${Math.round(t.sales)} ರೂಪಾಯಿ. ನಗದು ${Math.round(t.cash)}. ಯುಪಿಐ ${Math.round(t.upi)}. ಸಾಲ ${Math.round(t.creditGiven)}.`,
            `Total ${Math.round(t.sales)} rupees. Cash ${Math.round(t.cash)}. UPI ${Math.round(t.upi)}. Khata ${Math.round(t.creditGiven)}.`,
          )
        }
      >
        <Icon.speaker /> Read out the summary
      </button>

      <div className="section-title">Bills · ಬಿಲ್‌ಗಳು</div>
      <div className="stack rows">
        {t.bills.length === 0 && (
          <div className="empty-card">
            <Icon.bill />
            <div>No bills yet</div>
          </div>
        )}
        {t.bills.map((b) => (
          <button key={b.id} className="list-item" onClick={(e) => setOpen({ bill: b, from: e.currentTarget })}>
            <div className="grow">
              <div className="li-title">{money(b.total)}</div>
              <div className="small muted">
                {time(b.createdAt)} · {b.lines.length} items
                {b.customerId && ` · ${state.customers.find((c) => c.id === b.customerId)?.name}`}
              </div>
            </div>
            <div className="row" style={{ gap: 4 }}>
              {b.payments.cash > 0 && <span className="pay-tag cash" title="cash">CASH</span>}
              {b.payments.upi > 0 && <span className="pay-tag upi" title="UPI">UPI</span>}
              {b.payments.credit > 0 && <span className="pay-tag credit" title="khata">KHATA</span>}
            </div>
          </button>
        ))}
      </div>

      {tile && <TileSheet kind={tile.kind} from={tile.from} bills={t.bills} received={t.received} totals={t} onClose={() => setTile(null)} />}
      {open && <BillSheet bill={open.bill} from={open.from} onClose={() => setOpen(null)} />}
    </div>
  );
}

const time = (at: number) => new Date(at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

/** A stat tile; tapping it grows the tile into its detail. */
function Tile({ k, name, value, color, onOpen }: { k: ReactNode; name: string; value: number; color?: string; onOpen: (el: HTMLElement) => void }) {
  return (
    <button type="button" className="stat" onClick={(e) => onOpen(e.currentTarget)} aria-label={`${name} ${money(value)}. Show details`}>
      <div className="k">{k}</div>
      <div className="v" style={color ? { color } : undefined}><RollingNumber value={value} format={money} /></div>
    </button>
  );
}

/** The tile, grown: which bills and payments make up that number. */
function TileSheet({ kind, from, bills, received, totals, onClose }: {
  kind: TileKind;
  from: HTMLElement;
  bills: Bill[];
  received: KhataEntry[];
  totals: { sales: number; cash: number; upi: number; creditGiven: number; creditBack: number };
  onClose: () => void;
}) {
  const customers = useStore((s) => s.customers);
  const who = (id?: string) => customers.find((c) => c.id === id)?.name ?? "";
  const meta = {
    sales: { title: "Total sales", value: totals.sales },
    cash: { title: "Cash", value: totals.cash },
    upi: { title: "UPI", value: totals.upi },
    credit: { title: "Khata given", value: totals.creditGiven },
    back: { title: "Khata received", value: totals.creditBack },
  }[kind];
  const fromBills = bills
    .map((b) => ({
      id: b.id,
      left: `${time(b.createdAt)} · ${b.lines.length} items${b.customerId ? ` · ${who(b.customerId)}` : ""}`,
      amount: kind === "sales" ? b.total : kind === "cash" ? b.payments.cash : kind === "upi" ? b.payments.upi : b.payments.credit,
    }))
    .filter((r) => r.amount > 0);
  const fromKhata = received
    .filter((e) => kind === "back" || e.method === kind)
    .map((e) => ({ id: e.id, left: `${time(e.createdAt)} · khata from ${who(e.customerId)} · ${e.method?.toUpperCase() ?? ""}`, amount: -e.amount }));
  const rows = kind === "back" ? fromKhata : kind === "cash" || kind === "upi" ? [...fromBills, ...fromKhata] : fromBills;
  return (
    <Sheet title={meta.title} onClose={onClose} from={from}>
      <div className="stack">
        <div className="big"><RollingNumber value={meta.value} format={money} from={0} /></div>
        {rows.length === 0 ? (
          <div className="muted small">Nothing yet for this day.</div>
        ) : (
          <div>
            {rows.map((r) => (
              <div key={r.id} className="detail-row">
                <div className="grow small muted">{r.left}</div>
                <b>{money(r.amount)}</b>
              </div>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** A bill row, grown into the bill. */
function BillSheet({ bill, from, onClose }: { bill: Bill; from: HTMLElement; onClose: () => void }) {
  const state = useStore((s) => s);
  return (
    <Sheet title={`Bill · ${money(bill.total)}`} onClose={onClose} from={from}>
      <div className="stack">
        {bill.lines.map((l) => {
          const p = findProduct(state, l.productId);
          return (
            <div key={l.id} className="row">
              <div className="grow"><b>{p?.kn}</b> <span className="muted small">{p?.name} · {qtyText(l, p)}</span></div>
              <b>{money(l.amount)}</b>
            </div>
          );
        })}
        <div className="small muted">
          {(["cash", "upi", "credit"] as const).filter((m) => bill.payments[m] > 0).map((m) => `${m === "credit" ? "Khata" : m.toUpperCase()} ${money(bill.payments[m])}`).join(" · ")}
        </div>
        <div className="row">
          <a className="btn grow" href={`sms:?body=${encodeURIComponent(smsText(bill, state))}`}>💬 SMS</a>
          <a className="btn grow wa" href={whatsappLink(billText(bill, state))} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </div>
      </div>
    </Sheet>
  );
}
