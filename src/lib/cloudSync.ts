// Online backup of the shop's data in Firebase Firestore, for owners signed in with
// Google or a phone number (not the demo).
//
// The phone stays the main copy: billing never waits for the internet. Each change
// (a new bill, a credit entry, an edited item) is sent in the background; with no
// signal Firestore keeps it in its own queue on the phone and sends it when the
// connection is back, even after the app was closed. A bill is a few KB, so a slow
// connection is enough.
//
// Data lives at shops/{owner's uid}/bills|khata|customers|products/{id}, plus the
// shop settings on shops/{uid}. firestore.rules lets only that owner read or write it.
// On a new phone (or after reinstalling) the first sign-in brings everything back.
import {
  clearIndexedDbPersistence,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  initializeFirestore,
  persistentLocalCache,
  terminate,
  writeBatch,
  type DocumentReference,
  type Firestore,
} from "firebase/firestore";
import { firebaseApp } from "./auth";
import { COLLECTIONS, diffRows, type Collection, type Rows } from "./localDb";
import { getState, setState, subscribe, type State } from "./store";
import { getStatus, setStatus } from "./syncStatus";
import type { Settings } from "./types";

let firestore: Firestore | undefined;
function fs(): Firestore | null {
  const app = firebaseApp();
  if (!app) return null;
  // persistentLocalCache: writes made offline survive closing the app
  firestore ??= initializeFirestore(app, { localCache: persistentLocalCache(), ignoreUndefinedProperties: true });
  return firestore;
}

// old names kept so saved data still loads
const dirtyKeyOf = (uid: string) => `vocora-sync-dirty-${uid}`;
const pulledKeyOf = (uid: string) => `vocora-sync-pulled-${uid}`;
/** stops the backup that is running now */
let stopCurrent: (() => void) | undefined;

const SETTINGS_KEY = "settings";
/** The PIN that locks owner screens stays on the phone. */
const cloudSettings = (s: Settings) => ({ ...s, ownerPin: "" });
const BATCH = 400; // Firestore allows 500 writes per batch

/**
 * Start backing up for this owner; returns a function that stops it.
 * Safe to call again after it was stopped (sign-out, sign-in).
 */
export function startCloudSync(uid: string): () => void {
  const db = fs();
  if (!db) return () => {};
  const shop = doc(db, "shops", uid);
  const dirtyKey = dirtyKeyOf(uid);
  const pulledKey = pulledKeyOf(uid);
  let stopped = false;

  // Changes not yet confirmed by the server, as "collection/id" (or "settings").
  // Kept in localStorage so a change made just before the app closed is sent next time.
  const dirty = new Map<string, number>(readKeys(dirtyKey).map((k) => [k, 0]));
  let version = 0;
  const saveDirty = () => {
    localStorage.setItem(dirtyKey, JSON.stringify([...dirty.keys()]));
    setStatus({ waiting: dirty.size, state: getStatus().state === "error" ? "error" : dirty.size ? "pending" : "synced" });
  };
  const mark = (key: string) => dirty.set(key, ++version);

  let baseline: Rows = rowsOf(getState());
  let baselineSettings: Settings = getState().settings;
  let timer: number | undefined;

  const track = () => {
    const s = getState();
    const ch = diffRows(baseline, s);
    for (const c of COLLECTIONS) {
      for (const r of ch.put[c]) mark(`${c}/${r.id}`);
      for (const id of ch.del[c]) mark(`${c}/${id}`);
    }
    if (s.settings !== baselineSettings) mark(SETTINGS_KEY);
    baseline = rowsOf(s);
    baselineSettings = s.settings;
    if (dirty.size) {
      saveDirty();
      clearTimeout(timer);
      timer = window.setTimeout(flush, 1500);
    }
  };

  const inFlight = new Map<string, number>();
  const flush = () => {
    if (stopped) return;
    const s = getState();
    const todo = [...dirty].filter(([k, v]) => inFlight.get(k) !== v);
    for (let i = 0; i < todo.length; i += BATCH) {
      const part = todo.slice(i, i + BATCH);
      const batch = writeBatch(db);
      for (const [key] of part) write(batch, shop, s, key);
      part.forEach(([k, v]) => inFlight.set(k, v));
      // resolves when the server has the change (later, if offline: the queue keeps it)
      batch
        .commit()
        .then(() => {
          for (const [k, v] of part) {
            if (dirty.get(k) === v) dirty.delete(k);
            if (inFlight.get(k) === v) inFlight.delete(k);
          }
          if (!stopped) {
            setStatus({ lastSynced: Date.now(), error: undefined, state: "synced" });
            saveDirty();
          }
        })
        .catch((e: unknown) => {
          part.forEach(([k]) => inFlight.delete(k));
          if (!stopped) setStatus({ state: "error", error: errorText(e) });
        });
    }
  };

  setStatus({ state: "connecting", waiting: dirty.size, error: undefined });
  let unsubscribe = () => {};

  // First sign-in on this phone: bring back what the cloud has, then send what only
  // the phone has.
  const start = localStorage.getItem(pulledKey) ? Promise.resolve() : pull();
  void start
    .then(() => {
      if (stopped) return;
      unsubscribe = subscribe(track);
      track();
      flush();
      if (!dirty.size) setStatus({ state: "synced", lastSynced: Date.now() });
    })
    .catch((e: unknown) => setStatus({ state: "error", error: errorText(e) }));

  async function pull() {
    const cloud = {} as Rows;
    let fromServer = true;
    for (const c of COLLECTIONS) {
      const snap = await getDocs(collection(shop, c));
      fromServer &&= !snap.metadata.fromCache;
      (cloud as Record<Collection, unknown[]>)[c] = snap.docs.map((d) => d.data());
    }
    const meta = await getDoc(shop);
    const saved = meta.data()?.[SETTINGS_KEY] as Settings | undefined;
    if (stopped) return;
    setState((s) => mergeCloud(s, cloud, saved));
    // Rows that came from the cloud are already there; everything else goes up.
    const s = getState();
    const ch = diffRows(cloud, s);
    for (const c of COLLECTIONS) for (const r of ch.put[c]) mark(`${c}/${r.id}`);
    if (!saved) mark(SETTINGS_KEY);
    baseline = rowsOf(s);
    baselineSettings = s.settings;
    saveDirty();
    if (fromServer) localStorage.setItem(pulledKey, "1"); // offline now: try again next start
  }

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    unsubscribe();
    setStatus({ state: "off", waiting: 0 });
  };
  stopCurrent = stop;
  return stop;
}

/** Delete this owner's whole online backup, and Firestore's own copy of it on this phone. */
export async function deleteBackup(uid: string): Promise<void> {
  stopCurrent?.();
  const db = fs();
  if (!db) return;
  // if this fails half-way, the next start of the app sends everything up again
  localStorage.removeItem(pulledKeyOf(uid));
  localStorage.removeItem(dirtyKeyOf(uid));
  const shop = doc(db, "shops", uid);
  try {
    for (const c of COLLECTIONS) {
      const { docs } = await inTime(getDocsFromServer(collection(shop, c)));
      for (let i = 0; i < docs.length; i += BATCH) {
        const batch = writeBatch(db);
        docs.slice(i, i + BATCH).forEach((d) => batch.delete(d.ref));
        await inTime(batch.commit());
      }
    }
    await inTime(deleteDoc(shop));
  } catch (e) {
    // no database was ever made: there is no backup to delete
    if ((e as { code?: string }).code !== "not-found") throw new Error(`The online backup could not be deleted. ${errorText(e)}`);
  }
  firestore = undefined;
  await terminate(db);
  await clearIndexedDbPersistence(db).catch(() => {}); // another tab has it open: it clears itself later
}

/** Firestore waits for ever without internet; deleting must say so instead. */
function inTime<T>(p: Promise<T>): Promise<T> {
  return Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("No answer from the internet. Try again.")), 30_000))]);
}

/** Add what the cloud has and this phone doesn't. On both, the phone's copy wins. */
export function mergeCloud(s: State, cloud: Rows, settings?: Settings): State {
  const merged = { ...s };
  for (const c of COLLECTIONS) {
    const have = new Set((s[c] as { id: string }[]).map((r) => r.id));
    const extra = (cloud[c] as { id: string }[]).filter((r) => !have.has(r.id));
    if (!extra.length) continue;
    const rows: { id: string; createdAt?: number }[] = [...(s[c] as { id: string }[]), ...extra];
    if (c === "bills" || c === "khata") rows.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
    (merged as Record<Collection, unknown[]>)[c] = rows;
  }
  // A fresh phone takes the shop's settings from the cloud (its own PIN stays).
  if (settings && !s.settings.setupDone) merged.settings = { ...s.settings, ...settings, ownerPin: s.settings.ownerPin };
  return merged;
}

function write(batch: ReturnType<typeof writeBatch>, shop: DocumentReference, s: State, key: string) {
  if (key === SETTINGS_KEY) {
    batch.set(shop, { [SETTINGS_KEY]: cloudSettings(s.settings), updatedAt: Date.now() }, { merge: true });
    return;
  }
  const [c, id] = key.split("/") as [Collection, string];
  if (!COLLECTIONS.includes(c)) return;
  const row = (s[c] as { id: string }[]).find((r) => r.id === id);
  const ref = doc(collection(shop, c), id);
  if (row) batch.set(ref, row);
  else batch.delete(ref);
}

const rowsOf = (s: State): Rows => ({ bills: s.bills, khata: s.khata, customers: s.customers, products: s.products });

function readKeys(key: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]") as string[];
  } catch {
    return [];
  }
}

function errorText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  if (code === "permission-denied") return "The cloud refused the backup: publish firestore.rules in the Firebase console.";
  if (code === "unavailable") return "No internet: the backup will go up when the connection is back.";
  return (e as Error)?.message ?? String(e);
}
