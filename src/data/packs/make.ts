// Small helper the shop-type packs share: one line per item (English · Kannada script ·
// Kannada in Latin letters as said · Hindi/common name · other names "a|b|c"), with how
// it is sold:
//   loose            per kg (or litre): "ಅರ್ಧ ಕೆಜಿ ಟೊಮೆಟೊ", "ಹತ್ತು ರೂಪಾಯಿ ಶುಂಠಿ"
//   unit             counted dishes: plate / piece / cup / glass ("ಎರಡು ಮಸಾಲೆ ದೋಸೆ")
//   hf               half and full plates (+ optional more sizes, e.g. "per kg")
//   sizes            variants, labels read by lib/measures.ts: "½ inch (6 m)", "4 l", "9 W",
//                    "1.5 sq mm (per m)", "per kg", "1 dozen", "1 bunch", "1 piece", "1 box"
//   def              of several sizes, the one used when none is said
// No prices anywhere: every shop sets its own.
import type { PackItem } from "./index";

type CountUnit = NonNullable<PackItem["countUnit"]>;
export interface Opts {
  pop?: boolean;
  loose?: boolean;
  litre?: boolean;
  unit?: CountUnit;
  hf?: boolean;
  sizes?: string;
  def?: string;
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const list = (s: string) => s.split("|").map((x) => x.trim()).filter(Boolean);
const ONE: Record<CountUnit, string> = { plate: "1 plate", cup: "cup", glass: "glass", piece: "1 piece" };

/** `section(category, defaults)(en, kn, knLatin, hi, aliases, opts)` → a pack item with id `${prefix}-${slug(en)}` */
export function packSection(prefix: string) {
  return (category: string, base: Opts = {}) =>
    (en: string, kn: string, knLatin: string, hi: string, aliases = "", o: Opts = {}): PackItem => {
      const own = o.sizes !== undefined || o.hf !== undefined || o.unit !== undefined;
      const opt: Opts = own ? { ...base, loose: o.loose ?? false, sizes: undefined, hf: undefined, unit: undefined, def: undefined, ...o } : { ...base, ...o };
      const item: PackItem = { id: `${prefix}-${slug(en)}`, en, kn, knLatin, hi, aliases: list(aliases), type: opt.loose ? "loose" : "packed", category };
      if (opt.loose) item.unit = opt.litre ? "litre" : "kg";
      else if (opt.hf) item.sizes = ["half", "full", ...list(opt.sizes ?? "")];
      else if (opt.sizes) {
        item.sizes = list(opt.sizes);
        if (opt.def) item.defaultSize = opt.def;
      } else {
        item.countUnit = opt.unit ?? "plate";
        item.sizes = [ONE[item.countUnit]];
      }
      if (opt.pop) item.popular = true;
      return item;
    };
}
