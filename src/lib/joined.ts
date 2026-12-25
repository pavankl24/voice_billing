// Words said (or written by the recogniser) as one: "ಒಂದೊಳ್ಳೆ" = ಒಂದು + ಒಳ್ಳೆ, "ಎರಡ್ಕೆಜಿ" = ಎರಡು + ಕೆಜಿ,
// "ಒಂದರ್ಧ" = ಒಂದು + ಅರ್ಧ, "ಅರ್ಧಕೆಜಿ". No list of such words: a word is taken apart when it
// begins with a number and what is left is exactly a unit, another number or "good".
import { isNumberWord, readNumber, unitOf } from "./numbers";

/** "ಒಳ್ಳೆ", "ಒಳ್ಳೆಯ", "ಒಳ್ಳೆಯದು" as sound keys */
const GOOD_KEY = /^ole(ya|yadu|du)?$/;

/** The parts of a joined word (sound keys), or null when it is one word. `known`: it means something as it is. */
export function splitJoined(key: string, known: (key: string) => boolean): string[] | null {
  if (key.length < 5 || /\d/.test(key) || isNumberWord(key) || unitOf(key) || known(key)) return null;
  for (let i = key.length - 2; i >= 3; i--) {
    const [number, rest] = [key.slice(0, i), key.slice(i)];
    if (!isNumberWord(number)) continue;
    if (unitOf(rest)) return [number, rest];
    if (GOOD_KEY.test(rest)) return [number, "ole"];
    // "ಒಂದೆರಡು" (one or two: a couple) = 2, "ಒಂದರ್ಧ" (a half) = ½: "one" only means "about"
    if (isNumberWord(rest) && rest.length > 2 && readNumber([number], 0)?.value === 1) return [rest];
  }
  return null;
}
