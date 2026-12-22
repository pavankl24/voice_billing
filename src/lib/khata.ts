// Credit that has been waiting: how old each customer's unpaid balance is, who is due
// a reminder, and the reminder text. Opeska never sends one by itself: the phone's SMS
// or WhatsApp opens with the message ready and the shopkeeper presses send.
import { money } from "./billing";
import type { Customer, KhataEntry, Settings } from "./types";
import { isValidUpiId, upiLink } from "./upi";

const DAY = 24 * 60 * 60 * 1000;
/** Remind once the oldest unpaid credit is this many days old… */
export const REMIND_AFTER_DAYS = 15;
/** …and not again for this many days after a reminder. */
export const REMIND_AGAIN_DAYS = 7;

export interface Due {
  customer: Customer;
  balance: number;
  /** days since the oldest credit that is still unpaid */
  days: number;
}

/** Balance and age of what a customer owes; payments clear the oldest credit first. */
export function dueOf(khata: KhataEntry[], customer: Customer, now = Date.now()): Due {
  const mine = khata.filter((e) => e.customerId === customer.id);
  const balance = Math.round(mine.reduce((a, e) => a + e.amount, 0) * 100) / 100;
  if (balance <= 0) return { customer, balance, days: 0 };
  let paid = mine.reduce((a, e) => a + Math.max(0, -e.amount), 0);
  const credits = mine.filter((e) => e.amount > 0).sort((a, b) => a.createdAt - b.createdAt);
  for (const c of credits) {
    paid -= c.amount;
    if (paid < -0.005) return { customer, balance, days: Math.max(0, Math.floor((now - c.createdAt) / DAY)) };
  }
  return { customer, balance, days: 0 };
}

/** Who to remind now, the biggest balance first. */
export function dueReminders(khata: KhataEntry[], customers: Customer[], now = Date.now()): Due[] {
  return customers
    .filter((c) => !c.remindedAt || now - c.remindedAt >= REMIND_AGAIN_DAYS * DAY)
    .map((c) => dueOf(khata, c, now))
    .filter((d) => d.balance > 0 && d.days >= REMIND_AFTER_DAYS)
    .sort((a, b) => b.balance - a.balance);
}

export function reminderTexts(customer: Customer, balance: number, { upiId, shopName }: Settings): { whatsapp: string; sms: string } {
  const upi = isValidUpiId(upiId);
  return {
    whatsapp:
      `ನಮಸ್ಕಾರ ${customer.name}, ${shopName} ಅಂಗಡಿಯಲ್ಲಿ ನಿಮ್ಮ ಬಾಕಿ ${money(balance)}.\n` +
      `Hello ${customer.name}, your balance at ${shopName} is ${money(balance)}.` +
      (upi ? `\nPay by UPI: ${upiLink(upiId, shopName, balance, "Khata")}` : ""),
    sms:
      `${shopName}: Dear ${customer.name}, your balance is Rs${Math.round(balance * 100) / 100}.` +
      (upi ? ` Pay by UPI to ${upiId}.` : "") + " Thank you",
  };
}

export const daysText = (days: number) => (days <= 0 ? "today" : days === 1 ? "1 day" : `${days} days`);
