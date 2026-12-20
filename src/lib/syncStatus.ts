// State of the online backup (cloudSync.ts), kept apart so screens can show it
// without loading Firestore.
import { useSyncExternalStore } from "react";

export interface SyncStatus {
  /** off: not signed in / turned off · pending: changes waiting to go up (no internet?) */
  state: "off" | "connecting" | "synced" | "pending" | "error";
  /** changes not yet confirmed by the server */
  waiting: number;
  lastSynced?: number;
  error?: string;
}

let status: SyncStatus = { state: "off", waiting: 0 };
const statusListeners = new Set<() => void>();
export function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  statusListeners.forEach((l) => l());
}
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      statusListeners.add(l);
      return () => statusListeners.delete(l);
    },
    () => status,
  );
}
export function getStatus(): SyncStatus {
  return status;
}
