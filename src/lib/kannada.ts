// Kannada script → Latin transliteration and a "sound key" used to compare
// spoken words, so "ಸಕ್ಕರೆ", "sakkare" and "sakare" all compare as equal.

const VOWELS: Record<string, string> = {
  "ಅ": "a", "ಆ": "aa", "ಇ": "i", "ಈ": "ii", "ಉ": "u", "ಊ": "uu", "ಋ": "ru",
  "ಎ": "e", "ಏ": "ee", "ಐ": "ai", "ಒ": "o", "ಓ": "oo", "ಔ": "au",
};

const CONSONANTS: Record<string, string> = {
  "ಕ": "k", "ಖ": "kh", "ಗ": "g", "ಘ": "gh", "ಙ": "n",
  "ಚ": "ch", "ಛ": "chh", "ಜ": "j", "ಝ": "jh", "ಞ": "n",
  "ಟ": "t", "ಠ": "th", "ಡ": "d", "ಢ": "dh", "ಣ": "n",
  "ತ": "t", "ಥ": "th", "ದ": "d", "ಧ": "dh", "ನ": "n",
  "ಪ": "p", "ಫ": "ph", "ಬ": "b", "ಭ": "bh", "ಮ": "m",
  "ಯ": "y", "ರ": "r", "ಱ": "r", "ಲ": "l", "ವ": "v",
  "ಶ": "sh", "ಷ": "sh", "ಸ": "s", "ಹ": "h", "ಳ": "l", "ೞ": "l",
};

const SIGNS: Record<string, string> = {
  "ಾ": "aa", "ಿ": "i", "ೀ": "ii", "ು": "u", "ೂ": "uu", "ೃ": "ru",
  "ೆ": "e", "ೇ": "ee", "ೈ": "ai", "ೊ": "o", "ೋ": "oo", "ೌ": "au",
};

const VIRAMA = "್";
const ANUSVARA = "ಂ";
const VISARGA = "ಃ";
const IGNORE = new Set(["಼", "‌", "‍", "ೕ", "ೖ"]);

export function hasKannada(s: string): boolean {
  return /[ಀ-೿]/.test(s);
}

/** Transliterate Kannada script to plain Latin letters. Other characters pass through. */
export function transliterate(input: string): string {
  let out = "";
  let pendingA = false; // last consonant still carries its inherent "a"
  for (const ch of input) {
    if (CONSONANTS[ch] !== undefined) {
      out += CONSONANTS[ch] + "a";
      pendingA = true;
    } else if (SIGNS[ch] !== undefined) {
      if (pendingA) out = out.slice(0, -1);
      out += SIGNS[ch];
      pendingA = false;
    } else if (ch === VIRAMA) {
      if (pendingA) out = out.slice(0, -1);
      pendingA = false;
    } else if (ch === ANUSVARA) {
      out += "m";
      pendingA = false;
    } else if (ch === VISARGA) {
      out += "h";
      pendingA = false;
    } else if (VOWELS[ch] !== undefined) {
      out += VOWELS[ch];
      pendingA = false;
    } else if (ch >= "೦" && ch <= "೯") {
      out += String(ch.charCodeAt(0) - "೦".charCodeAt(0));
      pendingA = false;
    } else if (IGNORE.has(ch)) {
      // skip
    } else {
      out += ch;
      pendingA = false;
    }
  }
  return out;
}

/** Lowercase Latin text with numbers kept, everything else turned into spaces. */
export function clean(input: string): string {
  return transliterate(input)
    .toLowerCase()
    .replace(/(\d),(\d{3})\b/g, "$1$2") // "1,000" → "1000"
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_, a, b) => (Number(b) ? String(Math.round((Number(a) / Number(b)) * 1000) / 1000) : `${a} ${b}`)) // "3/4" → 0.75
    .replace(/(?:₹|\brs\.?)\s*(\d+(?:\.\d+)?)/g, " $1 rs ") // "₹20" / "Rs. 20" → "20 rs": the amount comes first
    .replace(/₹/g, " rs ")
    .replace(/\bke\s*\.\s*ji\b/g, "keji") // "ಕೆ.ಜಿ"
    .replace(/\bk\s*\.\s*g\b/g, "kg")
    .replace(/(\d)\s*([a-z])/g, "$1 $2") // "2kg" → "2 kg"
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/[^a-z0-9.\s]/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Sound key for one word: forgiving about spelling, long vowels, doubled letters. */
export function soundKey(word: string): string {
  let w = word.toLowerCase();
  if (/^\d/.test(w)) return w;
  w = w
    .replace(/chh/g, "c")
    .replace(/ch/g, "c")
    .replace(/ck/g, "k")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/sh/g, "s")
    .replace(/bh/g, "b")
    .replace(/gh/g, "g")
    .replace(/kh/g, "k")
    .replace(/jh/g, "j")
    .replace(/ph/g, "f")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    .replace(/c/g, "k")
    .replace(/(.)\1+/g, "$1")
    .replace(/m(?=[dtgkjsn])/g, "n");
  return w;
}

/** Turn any spoken text (Kannada script or Latin) into a list of sound-key words. */
export function keyWords(input: string): string[] {
  const c = clean(input);
  if (!c) return [];
  return c.split(" ").map(soundKey).filter(Boolean);
}

/**
 * A looser key than soundKey, for words the recogniser half-missed: e/i and o/u
 * merged, "y"/"h" glides dropped, the last vowel dropped. "ಮೊಟ್ಟಿ" and "ಮೊಟ್ಟೆ"
 * (egg) both become "mut". Only used to suggest an item, never as a sure match.
 */
export function looseKey(key: string): string {
  return looseForm(key).replace(/[aiu]+$/, "");
}

/** looseKey with the last vowel kept: tells "ಮೊಟ್ಟಿ" (egg, muti) from "moth" (mut). */
export function looseForm(key: string): string {
  return key
    .replace(/e/g, "i")
    .replace(/o/g, "u")
    .replace(/(?<=[a-z])[yh]/g, "")
    .replace(/(.)\1+/g, "$1");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

/** 1 = identical, 0 = nothing alike */
export function similarity(a: string, b: string): number {
  const len = Math.max(a.length, b.length);
  if (len === 0) return 1;
  return 1 - levenshtein(a, b) / len;
}
