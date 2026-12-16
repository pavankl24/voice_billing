// Reads a JSON array of sentences on stdin and prints each the way the bill reads it:
// the app's sound-key words (src/lib/kannada.ts keyWords), with amounts as numbers and
// units in one spelling (src/lib/numbers.ts), so "eradu kilo", "ಎರಡು ಕೆಜಿ" and "2 kg"
// all become "2 kg". Used by asr/lekka_asr/metrics.py:  npx tsx asr/keywords.ts < sentences.json
import { keyWords } from "../src/lib/kannada";
import { readNumber, unitOf } from "../src/lib/numbers";

function billWords(text: string): string {
  const words = keyWords(text);
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    const n = readNumber(words, i);
    if (n && n.len > 0) {
      out.push(String(n.value));
      i += n.len;
      continue;
    }
    out.push(unitOf(words[i]) ?? words[i]);
    i++;
  }
  return out.join(" ");
}

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  const texts: unknown = JSON.parse(input || "[]");
  if (!Array.isArray(texts)) throw new Error("expected a JSON array of strings");
  process.stdout.write(JSON.stringify(texts.map((t) => billWords(String(t)))));
});
