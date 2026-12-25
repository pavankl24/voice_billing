// Problems the app ran into, kept on this phone only (the last 20). They leave it only when
// the shopkeeper sends them with "Report a problem", which shows the text first.
import { Capacitor } from "@capacitor/core";

export interface Problem {
  at: number;
  text: string;
  /** the same problem again and again is kept once, with a count */
  times: number;
}

const KEY = "opeska:problems";
const MAX = 20;
export const SUPPORT_EMAIL = ((import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) ?? "").trim();
export const APP_VERSION = __APP_VERSION__;

/** No phone numbers, amounts of 5+ digits, email addresses or UPI IDs in a report. */
export const mask = (s: string): string => s.replace(/[\w.+-]+@[\w.-]+/g, "[id]").replace(/\d(?:[\s-]?\d){4,}/g, "[number]");

export function problems(): Problem[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function logProblem(where: string, error: unknown): void {
  const e = error instanceof Error ? error : null;
  const stack = (e?.stack ?? "")
    .split("\n")
    .filter((l) => /^\s*at /.test(l))
    .slice(0, 4)
    .map((l) => l.trim().replace(/https?:\/\/[^/]+/, ""));
  const text = [mask(`${where}: ${e ? `${e.name}: ${e.message}` : String(error)}`.slice(0, 300)), ...stack].join("\n");
  const list = problems();
  const last = list.at(-1);
  if (last?.text === text) list[list.length - 1] = { ...last, at: Date.now(), times: last.times + 1 };
  else list.push({ at: Date.now(), text, times: 1 });
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    // storage full: the app matters more than its log
  }
}

export function clearProblems(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

/** Note every error that nothing else caught. */
export function watchForProblems(): void {
  window.addEventListener("error", (e) => logProblem("app", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => logProblem("background", e.reason));
}

/** Exactly what a report says; the shopkeeper sees this before sending. */
export function reportText(note: string): string {
  const phone = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const list = problems()
    .slice(-5)
    .map((p) => `${new Date(p.at).toISOString().slice(0, 16)}${p.times > 1 ? ` (${p.times} times)` : ""} ${p.text}`);
  return [
    note.trim() || "(no description)",
    "",
    `Opeska ${APP_VERSION} · ${Capacitor.getPlatform()}`,
    phone,
    ...(list.length ? ["", "Problems the app noticed:", ...list] : []),
  ].join("\n");
}
