// The shop's data on the phone, in IndexedDB. localStorage (what the app used first)
// holds only about 5 MB, which a busy shop fills with bills in about a month;
// IndexedDB grows with the phone's free space. Each bill, credit entry, customer and
// item is its own record, so saving one new bill writes one record, not everything.
import type { Bill, Customer, KhataEntry, Product, Settings } from "./types";

export const COLLECTIONS = ["bills", "khata", "customers", "products"] as const;
export type Collection = (typeof COLLECTIONS)[number];
export interface Rows {
  bills: Bill[];
  khata: KhataEntry[];
  customers: Customer[];
  products: Product[];
}

/** Everything else the app keeps: settings and the bill in progress. */
export interface Meta {
  settings: Settings;
  session: unknown;
}

export interface Changes {
  meta?: Meta;
  put: { [C in Collection]: Rows[C] };
  del: { [C in Collection]: string[] };
}

const NAME = "vocora-data"; // old name kept so saved data still loads
const META = "meta";

export function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore(META);
      for (const c of COLLECTIONS) db.createObjectStore(c, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

const all = <T>(store: IDBObjectStore) =>
  new Promise<T[]>((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });

/** Everything saved on this phone; meta is undefined when nothing was ever saved. */
export async function readAll(db: IDBDatabase): Promise<{ meta?: Meta; rows: Rows }> {
  const tx = db.transaction([META, ...COLLECTIONS], "readonly");
  const metaReq = tx.objectStore(META).get(META);
  const [bills, khata, customers, products] = await Promise.all(COLLECTIONS.map((c) => all(tx.objectStore(c))));
  await done(tx);
  return {
    meta: metaReq.result as Meta | undefined,
    rows: { bills, khata, customers, products } as Rows,
  };
}

export async function writeChanges(db: IDBDatabase, ch: Changes): Promise<void> {
  const tx = db.transaction([META, ...COLLECTIONS], "readwrite");
  if (ch.meta) tx.objectStore(META).put(ch.meta, META);
  for (const c of COLLECTIONS) {
    const store = tx.objectStore(c);
    for (const row of ch.put[c]) store.put(row);
    for (const id of ch.del[c]) store.delete(id);
  }
  await done(tx);
}

export async function clearAll(db: IDBDatabase): Promise<void> {
  const tx = db.transaction([META, ...COLLECTIONS], "readwrite");
  tx.objectStore(META).clear();
  for (const c of COLLECTIONS) tx.objectStore(c).clear();
  await done(tx);
}

/**
 * What changed between two versions of the data. The app never edits a record in
 * place (every change makes a new object), so "changed" means "a different object".
 */
export function diffRows(prev: Rows | undefined, next: Rows): Pick<Changes, "put" | "del"> {
  const put = {} as Changes["put"];
  const del = {} as Changes["del"];
  for (const c of COLLECTIONS) {
    const before = new Map<string, unknown>((prev?.[c] ?? []).map((r) => [r.id, r]));
    const now = next[c] as { id: string }[];
    (put as Record<Collection, unknown[]>)[c] = now.filter((r) => before.get(r.id) !== r);
    const ids = new Set(now.map((r) => r.id));
    del[c] = [...before.keys()].filter((id) => !ids.has(id));
  }
  return { put, del };
}

export function isEmpty(ch: Pick<Changes, "put" | "del">): boolean {
  return COLLECTIONS.every((c) => ch.put[c].length === 0 && ch.del[c].length === 0);
}
