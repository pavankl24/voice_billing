// App state kept on the phone (IndexedDB, see localDb.ts), so billing works without
// internet. When the owner is signed in, cloudSync.ts also backs it up online.
import { useSyncExternalStore } from "react";
import { STARTER_CATALOG } from "./catalog";
import { clearAll, diffRows, isEmpty, openDb, readAll, writeChanges, type Meta, type Rows } from "./localDb";
import type { Bill, BillLine, Customer, KhataEntry, Product, Settings } from "./types";

export type SessionStatus = "idle" | "active" | "review";

export interface ParkedBill {
  id: string;
  label: string;
  lines: BillLine[];
  createdAt: number;
  customerId?: string;
}

export interface HeardEntry {
  id: string;
  at: number;
  text: string;
  /** what happened: shown as a small chip */
  result: "added" | "command" | "ignored" | "check" | "waiting";
  /** the part with an item the shop doesn't have: "ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ" */
  missed?: string;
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
    /** who the open bill is for, when the shopkeeper said or picked it */
    customerId?: string;
    parked: ParkedBill[];
    heard: HeardEntry[];
  };
}

const KEY = "lekka-state-v1"; // old name kept so saved data still loads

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
  cloudBackup: true,
  // older phones have no shop type saved: they were all set up as grocery shops
  shopTypes: ["grocery"],
  suggest: true,
  sendSms: true,
  sendWhatsapp: true,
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

/** Fill in what older saved data lacks. */
function upgrade(s: Partial<State>): State {
  // Starter items gain new spoken names over time (regional words, Hindi…):
  // give them to phones that already have their own item list too.
  const starter = new Map(STARTER_CATALOG.map((p) => [p.id, p]));
  const products = (s.products ?? initial().products).map((p) => {
    // the parcel charge (PARCEL_ID in parcel.ts) is not an item: only items keep a Kannada name
    if (p.id === "parcel-charge" && p.kn) return { ...p, kn: "" };
    const extra = starter.get(p.id)?.aliases.filter((a) => !p.aliases.includes(a)) ?? [];
    return extra.length ? { ...p, aliases: [...p.aliases, ...extra] } : p;
  });
  return { ...initial(), ...s, products, settings: { ...DEFAULT_SETTINGS, ...s.settings } };
}

/** The first versions of the app kept everything in one localStorage entry. */
function loadLegacy(): State | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? upgrade(JSON.parse(raw) as State) : null;
  } catch {
    return null;
  }
}

// Where the data is saved: IndexedDB on phones and browsers (see localDb.ts);
// localStorage only where IndexedDB is missing.
let mode: "loading" | "indexeddb" | "localstorage" = typeof indexedDB === "undefined" ? "localstorage" : "loading";
let state: State = mode === "localstorage" ? (loadLegacy() ?? initial()) : initial();
const listeners = new Set<() => void>();
let saveTimer: number | undefined;
let db: IDBDatabase | null = null;
/** What is saved on the phone right now (to write only what changed). */
let savedRows: Rows | undefined;
let savedMeta: Meta | undefined;
let writing: Promise<void> = Promise.resolve();

/** Resolves once the data saved on this phone is loaded; the app shows after that. */
export const ready: Promise<void> = mode === "loading" ? hydrate() : Promise.resolve();

async function hydrate(): Promise<void> {
  db = await openDb();
  try {
    if (!db) throw new Error("no IndexedDB");
    const { meta, rows } = await readAll(db);
    mode = "indexeddb";
    if (meta) {
      state = upgrade({ ...rows, settings: meta.settings, session: meta.session as State["session"] });
      savedRows = rows;
      savedMeta = meta;
      persist(); // items that just gained spoken names
    } else {
      // first start with IndexedDB: move the old localStorage data over
      state = loadLegacy() ?? state;
      persist();
      await writing;
      localStorage.removeItem(KEY);
    }
  } catch {
    mode = "localstorage";
    state = loadLegacy() ?? state;
  }
  listeners.forEach((l) => l());
}

/** Write what changed since the last save. */
function persist() {
  clearTimeout(saveTimer);
  if (mode === "localstorage") {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("Could not save on this phone", e);
    }
    return;
  }
  if (mode !== "indexeddb" || !db) return;
  const s = state;
  const rows = diffRows(savedRows, s);
  const metaChanged = !savedMeta || savedMeta.settings !== s.settings || savedMeta.session !== s.session;
  if (isEmpty(rows) && !metaChanged) return;
  const meta = metaChanged ? { settings: s.settings, session: s.session } : undefined;
  savedRows = { bills: s.bills, khata: s.khata, customers: s.customers, products: s.products };
  if (meta) savedMeta = meta;
  const target = db;
  writing = writing
    .then(() => writeChanges(target, { ...rows, meta }))
    .catch((e) => console.warn("Could not save on this phone", e));
}

// Android may close a hidden app at any time: save at once when it goes to the background.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") persist();
  });
}

export function getState(): State {
  return state;
}

export function setState(update: (s: State) => State) {
  state = update(state);
  listeners.forEach((l) => l());
  clearTimeout(saveTimer);
  if (mode === "loading") return; // saved once loading finishes
  saveTimer = window.setTimeout(persist, 150);
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state));
}

/** Delete everything saved on this phone (the cloud backup is not touched). */
export function resetAll() {
  clearTimeout(saveTimer);
  localStorage.removeItem(KEY);
  if (db) {
    const target = db;
    writing = writing.then(() => clearAll(target)).catch(() => {});
  }
  savedRows = undefined;
  savedMeta = undefined;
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
