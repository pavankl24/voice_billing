// Shared by the training-data generator (Node) and the model on the phone, so
// the model always sees words exactly the way it was trained on them.
import { keyWords } from "../lib/kannada";

/**
 * One tag per word:
 *   O        not part of a bill line (filler, talk, "kodi", "anna")
 *   IB / II  item name: first word / following words
 *   QN / QP  amount (number, fraction, unit, size, rupees) of the NEXT / PREVIOUS item
 *   ON / OP  OLD amount being corrected away ("eradu kg beda, mooru kg maadi")
 *   RN / RP  "remove" word for the NEXT / PREVIOUS item ("tegi", "beda", "byaada")
 * Pointing amounts at the next or previous item is what lets the model handle
 * any word order, also mixed in one sentence.
 */
export const TAGS = ["O", "IB", "II", "QN", "QP", "ON", "OP", "RN", "RP"] as const;
export type Tag = (typeof TAGS)[number];

export const MAX_TOKENS = 32;
export const MAX_CHARS = 12;
export const HASH_BUCKETS = 4096;
const CHARS = "abcdefghijklmnopqrstuvwxyz0123456789.";
export const CHAR_VOCAB = CHARS.length + 2; // 0 = padding, last = unknown

/** The words the model reads: the app's own sound keys ("ಸಕ್ಕರೆ" and "sakkare" → "sakare"). */
export function tokenize(text: string): string[] {
  return keyWords(text).slice(0, MAX_TOKENS);
}

/** FNV-1a hash of a word into 1..HASH_BUCKETS-1 (0 = padding). */
export function hashToken(t: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 1 + (h % (HASH_BUCKETS - 1));
}

export function charIds(t: string): number[] {
  const ids = new Array(MAX_CHARS).fill(0);
  for (let i = 0; i < Math.min(t.length, MAX_CHARS); i++) {
    const k = CHARS.indexOf(t[i]);
    ids[i] = k < 0 ? CHARS.length + 1 : k + 1;
  }
  return ids;
}
