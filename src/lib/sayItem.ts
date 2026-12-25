// "Say it your way": when an item is added, the shopkeeper says it as they do at
// the counter ("ondu Gold Winner"). The word they use becomes one of the item's
// names, so billing knows it at once; with "Save voice clips" on, the recording is
// kept with the item's proper spelling, to train speech recognition on the shop's slang.
import { scoreName, spokenName } from "./catalogSearch";
import { hasKannada, keyWords } from "./kannada";
import { COMMAND_WORDS } from "./parser";
import type { Product } from "./types";

export interface Said {
  /** the shop's own word for the item, without the amount: "goldinnar" */
  word: string;
  /** everything that was said: "ondu goldinnar" */
  heard: string;
  /** the recording, only while "Save voice clips" is on */
  clip?: Blob;
}

export type SaidResult =
  | { ok: true; said: Said }
  /** only an amount or a command was said */
  | { ok: false; why: "noName" }
  /** another item already goes by exactly this name: billing could not tell them apart */
  | { ok: false; why: "taken"; by: Product };

const key = (s: string) => keyWords(s).join("");

export function readSaid(text: string, others: readonly Product[]): SaidResult {
  const heard = text.trim().replace(/\s+/g, " ");
  const word = spokenName(heard);
  const words = keyWords(word);
  if (!words.length || words.every((w) => COMMAND_WORDS.has(w))) return { ok: false, why: "noName" };
  const k = words.join("");
  const by = others.find((p) => [p.name, p.kn, ...p.aliases].some((n) => key(n) === k));
  return by ? { ok: false, why: "taken", by } : { ok: true, said: { word, heard } };
}

/** This much alike: the same name, only heard or spelled a little differently. */
const SAME_NAME = 0.75;

/**
 * The words a recording is saved with. Where the shop's word is the item's name said
 * their own way ("ಗೋಲ್ಡಿನ್ನರ್"), the item's proper spelling is used, so training
 * teaches "this sound is that item". A different word ("cheeni" for sugar) stays as said.
 */
export function clipText(said: Said, kn: string): string {
  const proper = kn.trim();
  if (!hasKannada(proper) || scoreName(keyWords(said.word), keyWords(proper)) < SAME_NAME) return said.heard;
  const at = said.heard.indexOf(said.word);
  return at < 0 ? said.heard : said.heard.slice(0, at) + proper + said.heard.slice(at + said.word.length);
}
