// App state kept on the phone (localStorage), so billing works without internet.
import { useSyncExternalStore } from "react";
import { STARTER_CATALOG } from "./catalog";
import type { Bill, BillLine, Customer, KhataEntry, Product, Settings } from "./types";

export type SessionStatus = "idle" | "active" | "review";

export interface ParkedBill {
  id: string;
  label: string;
  lines: BillLine[];
  createdAt: number;
}

export interface HeardEntry {
  id: string;
  at: number;
  text: string;
  /** what happened: shown as a small chip */
  result: "added" | "command" | "ignored" | "check" | "waiting";
}

export interface State {
  products: Product[];
  bills: Bill[];
  customers: Customer[];
  khata: KhataEntry[];
  settings: Settings;
  session: {
    status: SessionStatus;
    lines: BillLine[];
    startedAt?: number;
    parked: ParkedBill[];
    heard: HeardEntry[];
  };
}

const KEY = "lekka-state-v1";

export const DEFAULT_SETTINGS: Settings = {
  shopName: "",
  upiId: "",
  ownerPin: "",
  wakeWord: true,
  autoStart: true,
  speakTotal: true,
  beep: true,
  practice: false,
  saveAudio: false,
  lang: "kn-IN",
  setupDone: false,
};

function initial(): State {
  return {
    products: structuredClone(STARTER_CATALOG),
    bills: [],
    customers: [],
    khata: [],
    settings: { ...DEFAULT_SETTINGS },
    session: { status: "idle", lines: [], parked: [], heard: [] },
  };
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initial();
    const s = JSON.parse(raw) as State;
    // Starter items gain new spoken names over time (regional words, Hindi…):
    // give them to phones that already have their own item list too.
    const starter = new Map(STARTER_CATALOG.map((p) => [p.id, p]));
    const products = (s.products ?? []).map((p) => {
      const extra = starter.get(p.id)?.aliases.filter((a) => !p.aliases.includes(a)) ?? [];
      return extra.length ? { ...p, aliases: [...p.aliases, ...extra] } : p;
    });
    return { ...initial(), ...s, products, settings: { ...DEFAULT_SETTINGS, ...s.settings } };
  } catch {
    return initial();
  }
}

let state: State = load();
const listeners = new Set<() => void>();
let saveTimer: number | undefined;

export function getState(): State {
  return state;
}

export function setState(update: (s: State) => State) {
  state = update(state);
  listeners.forEach((l) => l());
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => localStorage.setItem(KEY, JSON.stringify(state)), 150);
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state));
}

export function resetAll() {
  localStorage.removeItem(KEY);
  state = initial();
  listeners.forEach((l) => l());
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

export function customerBalance(s: State, customerId: string): number {
  return s.khata.filter((e) => e.customerId === customerId).reduce((a, e) => a + e.amount, 0);
}
