// Veg hotel / darshini pack: the dishes and drinks of Karnataka veg hotels,
// darshinis and veg restaurants, with the names people say at the counter:
// English · Kannada script · Kannada in Latin letters (as said) · Hindi/common
// name · other names, including how a Kannada speech recogniser spells them
// ("ಮಸಾಲೆ ದೋಸೆ", "ಮಸಾಲ ದೋಸಾ", "masale dose", "masala dosa").
//
// Each dish is a "packed" item counted in plates, cups, glasses or pieces
// ("ಎರಡು ಮಸಾಲೆ ದೋಸೆ" = 2 plates). Dishes sold as half and full plates (meals,
// biryani, fried rice, noodles, manchurian) have the sizes "half" and "full": the
// voice reads "ಹಾಫ್ ಮೀಲ್ಸ್" / "ಫುಲ್ ಮೀಲ್ಸ್", and "ಎರಡು ಮೀಲ್ಸ್" is two full. Those
// have no countUnit, so their two sizes become the item's two plates.
// No prices: every hotel sets its own. `popular` = ticked by default (what a
// typical darshini sells).
//
// Names that are also everyday words are left out on purpose: "ಅನ್ನ" alone
// (sounds like "ಅಣ್ಣ", brother) and "ಊಟ" alone is kept only with meals because
// "ಊಟ ಆಯ್ತಾ?" without an amount is read as talk.
import type { PackItem } from "./index";

type Unit = NonNullable<PackItem["countUnit"]>;
interface Opts {
  pop?: boolean;
  /** counted in (default by section: plate; drinks: cup / glass) */
  unit?: Unit;
  /** half and full plates */
  hf?: boolean;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const list = (s: string) => s.split("|").map((x) => x.trim()).filter(Boolean);
const SIZE: Record<Unit, string> = { plate: "1 plate", cup: "cup", glass: "glass", piece: "1 piece" };

function section(category: string, unit: Unit) {
  return (en: string, kn: string, knLatin: string, hi: string, aliases = "", o: Opts = {}): PackItem => {
    const item: PackItem = {
      id: `vh-${slug(en)}`, en, kn, knLatin, hi, aliases: list(aliases), type: "packed", category,
    };
    if (o.hf) item.sizes = ["half", "full"];
    else {
      item.countUnit = o.unit ?? unit;
      item.sizes = [SIZE[item.countUnit]];
    }
    if (o.pop) item.popular = true;
    return item;
  };
}

const B = section("Breakfast", "plate");
const DO = section("Dosa", "plate");
const M = section("Meals and rice", "plate");
const N = section("North Indian", "plate");
const C = section("Chinese", "plate");
const S = section("Snacks", "plate");
const BV = section("Hot drinks", "cup");
const J = section("Juices and cool drinks", "glass");
const SW = section("Sweets", "piece");
const IC = section("Ice creams", "cup");
const X = section("Extras", "cup");

export const VEG_HOTEL_PACK: PackItem[] = [
  // ── Breakfast ──
  B("Idli", "ಇಡ್ಲಿ", "idli", "idli", "idly|iddli|ಇಡ್ಲೀ|idli plate", { pop: true }),
  B("Idli Vada", "ಇಡ್ಲಿ ವಡೆ", "idli vade", "idli vada", "idli vada|idli wada|ಇಡ್ಲಿ ವಡಾ|idly vada|ಇಡ್ಲಿವಡೆ", { pop: true }),
  B("Medu Vada", "ಉದ್ದಿನ ವಡೆ", "uddina vade", "medu vada", "vada|vade|ವಡೆ|ವಡಾ|medu vada|uddina vada|ಮೆದು ವಡೆ|uddin vade", { pop: true, unit: "piece" }),
  B("Sambar Vada", "ಸಾಂಬಾರ್ ವಡೆ", "saambaar vade", "sambar vada", "vada sambar|ವಡೆ ಸಾಂಬಾರ್|sambar vade|ಸಾಂಬಾರ್ ವಡಾ|sambar vada", { pop: true }),
  B("Sambar Idli", "ಸಾಂಬಾರ್ ಇಡ್ಲಿ", "saambaar idli", "sambar idli", "idli sambar|ಇಡ್ಲಿ ಸಾಂಬಾರ್|sambar idly"),
  B("Rava Idli", "ರವೆ ಇಡ್ಲಿ", "rave idli", "rava idli", "rava idly|ರವಾ ಇಡ್ಲಿ|rava idli", { pop: true }),
  B("Thatte Idli", "ತಟ್ಟೆ ಇಡ್ಲಿ", "tatte idli", "thatte idli", "plate idli|tatte idli|bidadi idli"),
  B("Button Idli", "ಬಟನ್ ಇಡ್ಲಿ", "button idli", "mini idli", "mini idli|ಮಿನಿ ಇಡ್ಲಿ|button idly"),
  B("Khara Bath", "ಖಾರಾಬಾತ್", "khaaraa baath", "rava upma", "khara bath|ಖಾರ ಬಾತ್|ಖಾರಾ ಬಾತ್|kara bath|ಕಾರಾಬಾತ್|ಕಾರ ಬಾತ್", { pop: true }),
  B("Kesari Bath", "ಕೇಸರಿಬಾತ್", "kesari baath", "sooji halwa", "kesari bath|ಕೇಸರಿ ಬಾತ್|kesri bath|sheera|ಶೀರಾ|kesari", { pop: true }),
  B("Chow Chow Bath", "ಚೌ ಚೌ ಬಾತ್", "chow chow baath", "upma and sheera", "chow chow bath|ಚೌಚೌ ಬಾತ್|chau chau bath|khara kesari|ಖಾರ ಕೇಸರಿ", { pop: true }),
  B("Upma", "ಉಪ್ಪಿಟ್ಟು", "uppittu", "upma", "upma|ಉಪ್ಮಾ|uppit|ಉಪ್ಪಿಟ್", { pop: true }),
  B("Ven Pongal", "ಖಾರ ಪೊಂಗಲ್", "khaara pongal", "pongal", "pongal|ಪೊಂಗಲ್|ven pongal|khara pongal|ಪೊಂಗಲ್ಲು", { pop: true }),
  B("Sweet Pongal", "ಸಿಹಿ ಪೊಂಗಲ್", "sihi pongal", "meetha pongal", "sweet pongal|sakkare pongal|ಸಕ್ಕರೆ ಪೊಂಗಲ್|chakra pongal"),
  B("Poori", "ಪೂರಿ", "poori", "puri", "puri|poori sagu|ಪೂರಿ ಸಾಗು|poori saagu|puri bhaji", { pop: true }),
  B("Avalakki", "ಅವಲಕ್ಕಿ", "avalakki", "poha", "poha|ಪೋಹಾ|avalakki oggarane|ಅವಲಕ್ಕಿ ಒಗ್ಗರಣೆ|kanda poha|avalakki bath"),
  B("Shavige Bath", "ಶಾವಿಗೆ ಬಾತ್", "shaavige baath", "semiya upma", "shavige bath|semiya upma|vermicelli upma|ಸೇಮಿಯಾ ಉಪ್ಮಾ|ಶಾವಿಗೆ ಉಪ್ಪಿಟ್ಟು"),
  B("Ottu Shavige", "ಒತ್ತು ಶಾವಿಗೆ", "ottu shaavige", "idiyappam", "idiyappam|string hoppers|ottu shavige|akki shavige|ಅಕ್ಕಿ ಶಾವಿಗೆ"),
  B("Akki Rotti", "ಅಕ್ಕಿ ರೊಟ್ಟಿ", "akki rotti", "chawal roti", "akki roti|rice roti|ಅಕ್ಕಿ ರೋಟಿ"),
  B("Ragi Rotti", "ರಾಗಿ ರೊಟ್ಟಿ", "raagi rotti", "nachni roti", "ragi roti|ರಾಗಿ ರೋಟಿ"),
  B("Mangalore Buns", "ಮಂಗಳೂರು ಬನ್ಸ್", "mangaluru buns", "banana puri", "buns|ಬನ್ಸ್|mangalore buns|ಮಂಗಳೂರ್ ಬನ್ಸ್|banana buns"),
  B("Kadubu", "ಕಡುಬು", "kadubu", "idli kadubu", "kadubu|idli kadubu|kotte kadubu|ಕೊಟ್ಟೆ ಕಡುಬು"),
  B("Bread Toast", "ಬ್ರೆಡ್ ಟೋಸ್ಟ್", "bread toast", "bread toast", "toast|ಟೋಸ್ಟ್|bread butter toast"),
  B("Bread Jam", "ಬ್ರೆಡ್ ಜಾಮ್", "bread jaam", "bread jam", "bread jam|jam bread"),

  // ── Dosa ──
  DO("Masala Dosa", "ಮಸಾಲೆ ದೋಸೆ", "masaale dose", "masala dosa",
    "masala dosa|masale dose|masala dose|ಮಸಾಲ ದೋಸಾ|ಮಸಾಲಾ ದೋಸೆ|ಮಸಾಲೆ ದೋಸಾ|ಮಸಾಲ ದೋಸೆ|masal dose|ಮಸಾಲ್ ದೋಸೆ|masaladosa", { pop: true }),
  DO("Plain Dosa", "ಸಾದಾ ದೋಸೆ", "saadaa dose", "sada dosa",
    "plain dosa|sada dosa|ಸಾದ ದೋಸೆ|ಪ್ಲೇನ್ ದೋಸೆ|plain dose|saada dose|khali dose|ಖಾಲಿ ದೋಸೆ|dose|dosa|ದೋಸೆ|ದೋಸಾ", { pop: true }),
  DO("Set Dosa", "ಸೆಟ್ ದೋಸೆ", "set dose", "set dosa", "set dosa|ಸೆಟ್ ದೋಸಾ|set dose|setdose", { pop: true }),
  DO("Rava Dosa", "ರವೆ ದೋಸೆ", "rave dose", "rava dosa", "rava dosa|ರವಾ ದೋಸೆ|rava dose|ರವಾ ದೋಸಾ", { pop: true }),
  DO("Onion Rava Dosa", "ಈರುಳ್ಳಿ ರವೆ ದೋಸೆ", "eerulli rave dose", "onion rava dosa", "onion rava dosa|ಆನಿಯನ್ ರವಾ ದೋಸೆ|onion rava dose|ಆನಿಯನ್ ರವೆ ದೋಸೆ"),
  DO("Rava Masala Dosa", "ರವೆ ಮಸಾಲೆ ದೋಸೆ", "rave masaale dose", "rava masala dosa", "rava masala dosa|ರವಾ ಮಸಾಲಾ ದೋಸೆ|rava masala dose|ರವಾ ಮಸಾಲೆ ದೋಸೆ"),
  DO("Onion Dosa", "ಈರುಳ್ಳಿ ದೋಸೆ", "eerulli dose", "pyaaz dosa", "onion dosa|ಆನಿಯನ್ ದೋಸೆ|onion dose|ಈರುಳ್ಳಿ ದೋಸಾ"),
  DO("Benne Masala Dosa", "ಬೆಣ್ಣೆ ಮಸಾಲೆ ದೋಸೆ", "benne masaale dose", "butter masala dosa",
    "benne masala dosa|butter masala dosa|ಬಟರ್ ಮಸಾಲಾ ದೋಸೆ|benne masale dose|ಬಟರ್ ಮಸಾಲೆ ದೋಸೆ|butter masala dose|ಬೆಣ್ಣೆ ಮಸಾಲ ದೋಸೆ", { pop: true }),
  DO("Benne Dosa", "ಬೆಣ್ಣೆ ದೋಸೆ", "benne dose", "butter dosa", "butter dosa|benne dose|davangere benne dose|ದಾವಣಗೆರೆ ಬೆಣ್ಣೆ ದೋಸೆ|ಬಟರ್ ದೋಸೆ"),
  DO("Mysore Masala Dosa", "ಮೈಸೂರು ಮಸಾಲೆ ದೋಸೆ", "mysooru masaale dose", "mysore masala dosa",
    "mysore masala dosa|mysore masala|ಮೈಸೂರ್ ಮಸಾಲಾ ದೋಸೆ|mysore masala dose|ಮೈಸೂರು ಮಸಾಲ ದೋಸೆ|ಮೈಸೂರ್ ಮಸಾಲೆ ದೋಸೆ", { pop: true }),
  DO("Paper Dosa", "ಪೇಪರ್ ದೋಸೆ", "paper dose", "paper dosa", "paper dosa|paper dose|ಪೇಪರ್ ದೋಸಾ|paper plain"),
  DO("Paper Masala Dosa", "ಪೇಪರ್ ಮಸಾಲೆ ದೋಸೆ", "paper masaale dose", "paper masala dosa", "paper masala dosa|paper masala|ಪೇಪರ್ ಮಸಾಲಾ ದೋಸೆ|paper masale dose"),
  DO("Ghee Roast Dosa", "ತುಪ್ಪದ ದೋಸೆ", "tuppada dose", "ghee roast dosa", "ghee roast|ghee roast dosa|ಘೀ ರೋಸ್ಟ್|tuppa dose|ತುಪ್ಪ ದೋಸೆ|ghee dosa"),
  DO("Open Butter Masala", "ಓಪನ್ ಬಟರ್ ಮಸಾಲೆ", "open butter masaale", "open butter masala dosa", "open butter masala|open dosa|ಓಪನ್ ದೋಸೆ|open masala dosa"),
  DO("Neer Dosa", "ನೀರ್ ದೋಸೆ", "neer dose", "neer dosa", "neer dosa|ನೀರು ದೋಸೆ|neeru dose|ನೀರ್ ದೋಸಾ"),
  DO("Ragi Dosa", "ರಾಗಿ ದೋಸೆ", "raagi dose", "ragi dosa", "ragi dosa|ragi dose|ರಾಗಿ ದೋಸಾ"),
  DO("Wheat Dosa", "ಗೋಧಿ ದೋಸೆ", "godhi dose", "gehun dosa", "wheat dosa|godhi dose|godi dose|ಗೋದಿ ದೋಸೆ"),
  DO("Paneer Dosa", "ಪನೀರ್ ದೋಸೆ", "paneer dose", "paneer dosa", "paneer dosa|paneer dose|ಪನೀರ್ ದೋಸಾ"),
  DO("Paneer Masala Dosa", "ಪನೀರ್ ಮಸಾಲೆ ದೋಸೆ", "paneer masaale dose", "paneer masala dosa", "paneer masala dosa|paneer masala dose"),
  DO("Uttappam", "ಉತ್ತಪ್ಪ", "uttappa", "uttapam", "uttappam|uthappam|uttapam|ಉತ್ತಪ್ಪಂ|uttappa|ಊತಪ್ಪ", { pop: true }),
  DO("Onion Uttappam", "ಈರುಳ್ಳಿ ಉತ್ತಪ್ಪ", "eerulli uttappa", "onion uttapam", "onion uttappa|onion uttappam|ಆನಿಯನ್ ಉತ್ತಪ್ಪ"),

  // ── Meals and rice ──
  M("Meals", "ಊಟ", "oota", "thali", "meals|ಮೀಲ್ಸ್|ಮೀಲ್ಸು|full meals|ಫುಲ್ ಮೀಲ್ಸ್|south indian meals|oota|limited meals|ಲಿಮಿಟೆಡ್ ಮೀಲ್ಸ್|mils", { pop: true, hf: true }),
  M("Mini Meals", "ಮಿನಿ ಮೀಲ್ಸ್", "mini meals", "mini thali", "mini meals|mini oota|ಮಿನಿ ಊಟ|mini mils", { pop: true }),
  M("South Indian Thali", "ಸೌತ್ ಇಂಡಿಯನ್ ಥಾಲಿ", "south indian thaali", "south indian thali", "south indian thali|south thali|ಸೌತ್ ಥಾಲಿ"),
  M("North Indian Thali", "ನಾರ್ತ್ ಇಂಡಿಯನ್ ಥಾಲಿ", "north indian thaali", "north indian thali", "north indian thali|north thali|ನಾರ್ತ್ ಥಾಲಿ|north indian meals"),
  M("Chapati Meals", "ಚಪಾತಿ ಊಟ", "chapaati oota", "roti thali", "chapati meals|chapathi meals|ಚಪಾತಿ ಮೀಲ್ಸ್|roti meals"),
  M("Jolada Rotti Meals", "ಜೋಳದ ರೊಟ್ಟಿ ಊಟ", "jolada rotti oota", "jowar roti thali", "jolada rotti meals|rotti oota|ರೊಟ್ಟಿ ಊಟ|ಜೋಳದ ರೊಟ್ಟಿ ಮೀಲ್ಸ್|north karnataka meals"),
  M("Ragi Mudde", "ರಾಗಿ ಮುದ್ದೆ", "raagi mudde", "ragi ball", "mudde|ಮುದ್ದೆ|ragi mudde|ragi ball|mudde oota|ಮುದ್ದೆ ಊಟ"),
  M("Bisi Bele Bath", "ಬಿಸಿಬೇಳೆ ಬಾತ್", "bisibele baath", "bisi bele bath",
    "bisi bele bath|ಬಿಸಿ ಬೇಳೆ ಬಾತ್|bisibele bath|bisibelebath|ಬಿಸಿಬೇಳೆಬಾತ್|bisi bele baath|ಬಿಸಿಬೆಳೆ ಬಾತ್", { pop: true }),
  M("Lemon Rice", "ಚಿತ್ರಾನ್ನ", "chitraanna", "nimbu chawal", "lemon rice|chitranna|ಲೆಮನ್ ರೈಸ್|nimbe chitranna|ನಿಂಬೆ ಚಿತ್ರಾನ್ನ|chitrana", { pop: true }),
  M("Puliyogare", "ಪುಳಿಯೊಗರೆ", "puliyogare", "imli chawal", "puliyogare|tamarind rice|puliogare|huli anna|ಹುಳಿ ಅನ್ನ|ಪುಳಿಯೋಗರೆ", { pop: true }),
  M("Vangi Bath", "ವಾಂಗೀಬಾತ್", "vaangii baath", "baingan rice", "vangi bath|ವಾಂಗಿ ಬಾತ್|brinjal rice|vangibath"),
  M("Tomato Bath", "ಟೊಮೆಟೊ ಬಾತ್", "tomato baath", "tamatar rice", "tomato bath|tomato rice|ಟಮಾಟೊ ಬಾತ್|ಟೊಮ್ಯಾಟೊ ಬಾತ್|ಟೊಮೇಟೊ ಬಾತ್"),
  M("Coconut Rice", "ತೆಂಗಿನಕಾಯಿ ಅನ್ನ", "tenginakaayi anna", "nariyal chawal", "coconut rice|kaayi anna|ಕಾಯಿ ಅನ್ನ|kayi chitranna"),
  M("Curd Rice", "ಮೊಸರನ್ನ", "mosaranna", "dahi chawal", "curd rice|mosaranna|ಮೊಸರು ಅನ್ನ|ಕರ್ಡ್ ರೈಸ್|mosranna|ಮೊಸ್ರನ್ನ", { pop: true }),
  M("Sambar Rice", "ಸಾಂಬಾರ್ ಅನ್ನ", "saambaar anna", "sambar chawal", "sambar rice|sambar anna|ಸಾಂಬಾರ್ ರೈಸ್|saambar anna"),
  M("Rasam Rice", "ಸಾರನ್ನ", "saaranna", "rasam chawal", "rasam rice|saaranna|ಸಾರು ಅನ್ನ|ರಸಂ ರೈಸ್"),
  M("Plain Rice", "ಬಿಳಿ ಅನ್ನ", "bili anna", "sada chawal", "plain rice|white rice|ಪ್ಲೇನ್ ರೈಸ್|rice plate|extra rice|ಎಕ್ಸ್ಟ್ರಾ ರೈಸ್"),
  M("Ghee Rice", "ತುಪ್ಪದ ಅನ್ನ", "tuppada anna", "ghee rice", "ghee rice|ಘೀ ರೈಸ್|tuppa anna"),
  M("Veg Pulao", "ವೆಜ್ ಪಲಾವ್", "veg palaav", "veg pulao", "pulao|pulav|palav|ಪಲಾವ್|ಪುಲಾವ್|veg pulao|veg pulav|ವೆಜ್ ಪುಲಾವ್", { pop: true }),
  M("Veg Biryani", "ವೆಜ್ ಬಿರಿಯಾನಿ", "veg biriyaani", "veg biryani",
    "biryani|biriyani|ಬಿರಿಯಾನಿ|ಬಿರ್ಯಾನಿ|veg biryani|veg biriyani|ವೆಜ್ ಬಿರ್ಯಾನಿ|vegetable biryani", { pop: true, hf: true }),
  M("Paneer Biryani", "ಪನೀರ್ ಬಿರಿಯಾನಿ", "paneer biriyaani", "paneer biryani", "paneer biryani|paneer biriyani|ಪನೀರ್ ಬಿರ್ಯಾನಿ", { hf: true }),
  M("Mushroom Biryani", "ಅಣಬೆ ಬಿರಿಯಾನಿ", "anabe biriyaani", "mushroom biryani", "mushroom biryani|ಮಶ್ರೂಮ್ ಬಿರಿಯಾನಿ|anabe biryani", { hf: true }),
  M("Jolada Rotti", "ಜೋಳದ ರೊಟ್ಟಿ", "jolada rotti", "jowar roti", "jolada rotti|jowar roti|ಜೋಳದ ರೋಟಿ|jolad rotti", { unit: "piece" }),

  // ── North Indian ──
  N("Chapati", "ಚಪಾತಿ", "chapaati", "chapati", "chapathi|chapati|ಚಪಾತಿ|phulka|ಫುಲ್ಕಾ", { pop: true, unit: "piece" }),
  N("Chapati Kurma", "ಚಪಾತಿ ಕುರ್ಮಾ", "chapaati kurmaa", "chapati kurma", "chapati kurma|chapathi kurma|chapati sagu|ಚಪಾತಿ ಸಾಗು|chapathi saagu", { pop: true }),
  N("Parotta", "ಪರೋಟ", "parota", "parotta", "parotta|porotta|kerala parotta|ಪರೋಟಾ|barota|ಬರೋಟ|ಪರೋಟ್ಟ", { unit: "piece" }),
  N("Aloo Paratha", "ಆಲೂ ಪರಾಠಾ", "aaloo paraataa", "aloo paratha", "aloo paratha|aloo parota|ಆಲೂ ಪರೋಟ|alu paratha", { unit: "piece" }),
  N("Tandoori Roti", "ತಂದೂರಿ ರೋಟಿ", "tandoori roti", "tandoori roti", "roti|ರೋಟಿ|tandoori roti|tandoor roti", { unit: "piece" }),
  N("Butter Roti", "ಬಟರ್ ರೋಟಿ", "butter roti", "butter roti", "butter roti|ಬಟರ್ ರೊಟ್ಟಿ", { unit: "piece" }),
  N("Naan", "ನಾನ್", "naan", "naan", "naan|nan|plain naan|ಪ್ಲೇನ್ ನಾನ್", { unit: "piece" }),
  N("Butter Naan", "ಬಟರ್ ನಾನ್", "butter naan", "butter naan", "butter naan|butter nan", { unit: "piece" }),
  N("Garlic Naan", "ಗಾರ್ಲಿಕ್ ನಾನ್", "garlic naan", "lahsun naan", "garlic naan|garlic nan|ಬೆಳ್ಳುಳ್ಳಿ ನಾನ್", { unit: "piece" }),
  N("Kulcha", "ಕುಲ್ಚಾ", "kulchaa", "kulcha", "kulcha|plain kulcha|ಕುಲ್ಚ", { unit: "piece" }),
  N("Butter Kulcha", "ಬಟರ್ ಕುಲ್ಚಾ", "butter kulchaa", "butter kulcha", "butter kulcha|ಬಟರ್ ಕುಲ್ಚ", { unit: "piece" }),
  N("Paneer Butter Masala", "ಪನೀರ್ ಬಟರ್ ಮಸಾಲಾ", "paneer butter masaalaa", "paneer butter masala", "paneer butter masala|ಪನೀರ್ ಬಟರ್ ಮಸಾಲ|paneer butter|pbm"),
  N("Kadai Paneer", "ಕಡಾಯಿ ಪನೀರ್", "kadaayi paneer", "kadai paneer", "kadai paneer|kadhai paneer|ಕಡಾಯ್ ಪನೀರ್"),
  N("Palak Paneer", "ಪಾಲಕ್ ಪನೀರ್", "paalak paneer", "palak paneer", "palak paneer|ಪಾಲಕ್ ಪನ್ನೀರ್"),
  N("Paneer Tikka Masala", "ಪನೀರ್ ಟಿಕ್ಕಾ ಮಸಾಲಾ", "paneer tikkaa masaalaa", "paneer tikka masala", "paneer tikka masala|ಪನೀರ್ ಟಿಕ್ಕ ಮಸಾಲ"),
  N("Paneer Tikka", "ಪನೀರ್ ಟಿಕ್ಕಾ", "paneer tikkaa", "paneer tikka", "paneer tikka|ಪನೀರ್ ಟಿಕ್ಕ"),
  N("Mushroom Masala", "ಅಣಬೆ ಮಸಾಲೆ", "anabe masaale", "mushroom masala", "mushroom masala|ಮಶ್ರೂಮ್ ಮಸಾಲಾ|anabe masala"),
  N("Veg Kurma", "ವೆಜ್ ಕುರ್ಮಾ", "veg kurmaa", "veg korma", "veg kurma|veg korma|kurma|ಕುರ್ಮ|ವೆಜ್ ಕುರ್ಮ"),
  N("Mixed Veg Curry", "ಮಿಕ್ಸ್ ವೆಜ್", "mix veg", "mixed vegetable", "mix veg|mixed veg|mixed veg curry|ಮಿಕ್ಸ್ ವೆಜ್ ಕರಿ|mix vegetable"),
  N("Veg Kolhapuri", "ವೆಜ್ ಕೊಲ್ಹಾಪುರಿ", "veg kolhaapuri", "veg kolhapuri", "veg kolhapuri|kolhapuri|ಕೊಲ್ಹಾಪುರಿ"),
  N("Aloo Gobi", "ಆಲೂ ಗೋಬಿ", "aaloo gobi", "aloo gobi", "aloo gobi|alu gobi|ಆಲೂ ಗೋಬಿ ಮಸಾಲ"),
  N("Bhindi Masala", "ಬೆಂಡೆಕಾಯಿ ಮಸಾಲೆ", "bendekaayi masaale", "bhindi masala", "bhindi masala|bhindi fry|bende masala|ಬೆಂಡೆ ಮಸಾಲ"),
  N("Malai Kofta", "ಮಲಾಯ್ ಕೋಫ್ತಾ", "malaay koftaa", "malai kofta", "malai kofta|ಮಲೈ ಕೋಫ್ತಾ|kofta"),
  N("Chana Masala", "ಚನಾ ಮಸಾಲಾ", "chanaa masaalaa", "chana masala", "chana masala|chole|ಚೋಲೆ|chole masala|ಚೋಲೆ ಮಸಾಲ"),
  N("Chole Bhature", "ಚೋಲೆ ಬಟೂರೆ", "chole batoore", "chole bhature", "chole bhature|chola bhatura|ಚೋಲೆ ಬಟೂರಾ|chole batura|ಚೋಲೆ ಭಟೂರೆ"),
  N("Dal Fry", "ದಾಲ್ ಫ್ರೈ", "daal fry", "dal fry", "dal fry|daal fry|ದಾಲ್ ಪ್ರೈ|dal", { pop: true }),
  N("Dal Tadka", "ದಾಲ್ ತಡ್ಕಾ", "daal tadkaa", "dal tadka", "dal tadka|dal tadaka|ದಾಲ್ ತಡ್ಕ"),
  N("Dal Makhani", "ದಾಲ್ ಮಖನಿ", "daal makhani", "dal makhani", "dal makhani|ದಾಲ್ ಮಖಾನಿ"),
  N("Dal Khichdi", "ದಾಲ್ ಖಿಚಡಿ", "daal khichadi", "dal khichdi", "dal khichdi|khichdi|ಖಿಚಡಿ|kichdi"),
  N("Jeera Rice", "ಜೀರಾ ರೈಸ್", "jeeraa rice", "jeera rice", "jeera rice|ಜೀರಿಗೆ ಅನ್ನ|jira rice"),

  // ── Chinese ──
  C("Veg Fried Rice", "ವೆಜ್ ಫ್ರೈಡ್ ರೈಸ್", "veg fried rice", "veg fried rice",
    "fried rice|ಫ್ರೈಡ್ ರೈಸ್|veg fried rice|ಪ್ರೈಡ್ ರೈಸ್|fry rice|ಫ್ರೈ ರೈಸ್|ವೆಜ್ ಪ್ರೈಡ್ ರೈಸ್", { pop: true, hf: true }),
  C("Schezwan Fried Rice", "ಶೆಜ್ವಾನ್ ಫ್ರೈಡ್ ರೈಸ್", "shezwaan fried rice", "schezwan fried rice", "schezwan fried rice|schezwan rice|szechuan fried rice|shezwan rice|ಶೆಜ್ವಾನ್ ರೈಸ್", { hf: true }),
  C("Paneer Fried Rice", "ಪನೀರ್ ಫ್ರೈಡ್ ರೈಸ್", "paneer fried rice", "paneer fried rice", "paneer fried rice|paneer rice", { hf: true }),
  C("Mushroom Fried Rice", "ಮಶ್ರೂಮ್ ಫ್ರೈಡ್ ರೈಸ್", "mushroom fried rice", "mushroom fried rice", "mushroom fried rice|anabe fried rice", { hf: true }),
  C("Gobi Fried Rice", "ಗೋಬಿ ಫ್ರೈಡ್ ರೈಸ್", "gobi fried rice", "gobi fried rice", "gobi fried rice|gobi rice", { hf: true }),
  C("Veg Noodles", "ವೆಜ್ ನೂಡಲ್ಸ್", "veg noodles", "veg noodles",
    "noodles|ನೂಡಲ್ಸ್|veg noodles|hakka noodles|veg hakka noodles|ಹಕ್ಕಾ ನೂಡಲ್ಸ್|chowmein|ನೂಡಲ್ಸು", { pop: true, hf: true }),
  C("Schezwan Noodles", "ಶೆಜ್ವಾನ್ ನೂಡಲ್ಸ್", "shezwaan noodles", "schezwan noodles", "schezwan noodles|szechuan noodles|shezwan noodles", { hf: true }),
  C("Paneer Noodles", "ಪನೀರ್ ನೂಡಲ್ಸ್", "paneer noodles", "paneer noodles", "paneer noodles", { hf: true }),
  C("Gobi Manchurian", "ಗೋಬಿ ಮಂಚೂರಿ", "gobi manchoori", "gobi manchurian",
    "gobi manchurian|gobi manchuri|ಗೋಬಿ ಮಂಚೂರಿಯನ್|gobi|ಗೋಬಿ|cauliflower manchurian|gobi dry|ಗೋಬಿ ಮಂಚೂರಿ ಡ್ರೈ", { pop: true, hf: true }),
  C("Veg Manchurian", "ವೆಜ್ ಮಂಚೂರಿ", "veg manchoori", "veg manchurian", "veg manchurian|veg manchuri|ವೆಜ್ ಮಂಚೂರಿಯನ್|manchurian", { hf: true }),
  C("Paneer Manchurian", "ಪನೀರ್ ಮಂಚೂರಿ", "paneer manchoori", "paneer manchurian", "paneer manchurian|paneer manchuri", { hf: true }),
  C("Mushroom Manchurian", "ಮಶ್ರೂಮ್ ಮಂಚೂರಿ", "mushroom manchoori", "mushroom manchurian", "mushroom manchurian|mushroom manchuri|anabe manchuri", { hf: true }),
  C("Baby Corn Manchurian", "ಬೇಬಿ ಕಾರ್ನ್ ಮಂಚೂರಿ", "baby corn manchoori", "baby corn manchurian", "baby corn manchurian|babycorn manchuri|baby corn", { hf: true }),
  C("Chilli Paneer", "ಚಿಲ್ಲಿ ಪನೀರ್", "chilli paneer", "chilli paneer", "chilli paneer|paneer chilli|ಪನೀರ್ ಚಿಲ್ಲಿ", { hf: true }),
  C("Chilli Gobi", "ಚಿಲ್ಲಿ ಗೋಬಿ", "chilli gobi", "chilli gobi", "chilli gobi|gobi chilli|ಗೋಬಿ ಚಿಲ್ಲಿ", { hf: true }),
  C("Gobi 65", "ಗೋಬಿ 65", "gobi sixty five", "gobi 65", "gobi 65|gobi sixty five"),
  C("Paneer 65", "ಪನೀರ್ 65", "paneer sixty five", "paneer 65", "paneer 65|paneer sixty five"),
  C("Veg Spring Roll", "ವೆಜ್ ಸ್ಪ್ರಿಂಗ್ ರೋಲ್", "veg spring roll", "veg spring roll", "spring roll|veg spring roll|ಸ್ಪ್ರಿಂಗ್ ರೋಲ್"),
  C("Sweet Corn Soup", "ಸ್ವೀಟ್ ಕಾರ್ನ್ ಸೂಪ್", "sweet corn soup", "sweet corn soup", "sweet corn soup|corn soup|ಕಾರ್ನ್ ಸೂಪ್", { unit: "cup" }),
  C("Tomato Soup", "ಟೊಮೆಟೊ ಸೂಪ್", "tomato soup", "tamatar soup", "tomato soup|ಟಮಾಟೊ ಸೂಪ್|ಟೊಮ್ಯಾಟೊ ಸೂಪ್", { unit: "cup" }),
  C("Hot and Sour Soup", "ಹಾಟ್ ಅಂಡ್ ಸೋರ್ ಸೂಪ್", "hot and sour soup", "hot and sour soup", "hot and sour soup|hot n sour soup|hot and sour", { unit: "cup" }),
  C("Manchow Soup", "ಮನ್ಚೌ ಸೂಪ್", "manchow soup", "manchow soup", "manchow soup|manchow|ಮಂಚೌ ಸೂಪ್", { unit: "cup" }),

  // ── Snacks ──
  S("Mysore Bonda", "ಮೈಸೂರು ಬೋಂಡಾ", "mysooru bondaa", "mysore bonda", "mysore bonda|bonda|ಬೋಂಡಾ|ಬೋಂಡ|ಮೈಸೂರ್ ಬೋಂಡ|mysore bajji|goli baje|ಗೋಳಿ ಬಜೆ", { pop: true }),
  S("Aloo Bonda", "ಆಲೂ ಬೋಂಡಾ", "aaloo bondaa", "batata vada", "aloo bonda|batata vada|ಬಟಾಟೆ ವಡೆ|alu bonda|potato bonda", { unit: "piece" }),
  S("Mirchi Bajji", "ಮೆಣಸಿನಕಾಯಿ ಬಜ್ಜಿ", "menasinakaayi bajji", "mirchi bajji",
    "mirchi bajji|ಮಿರ್ಚಿ ಬಜ್ಜಿ|menasinakai bajji|chilli bajji|mirchi|ಮಿರ್ಚಿ|menasinkayi bajji", { pop: true, unit: "piece" }),
  S("Onion Bajji", "ಈರುಳ್ಳಿ ಬಜ್ಜಿ", "eerulli bajji", "pyaaz bhajiya", "onion bajji|ಆನಿಯನ್ ಬಜ್ಜಿ|eerulli bajji", { unit: "piece" }),
  S("Potato Bajji", "ಆಲೂಗಡ್ಡೆ ಬಜ್ಜಿ", "aaloogadde bajji", "aloo bhajiya", "aloo bajji|potato bajji|batate bajji|ಬಟಾಟೆ ಬಜ್ಜಿ", { unit: "piece" }),
  S("Bajji", "ಬಜ್ಜಿ", "bajji", "bhajiya", "bajji|mix bajji|mixed bajji|ಮಿಕ್ಸ್ ಬಜ್ಜಿ|bhajji", { pop: true }),
  S("Onion Pakoda", "ಈರುಳ್ಳಿ ಪಕೋಡ", "eerulli pakoda", "pyaaz pakoda", "onion pakoda|pakoda|ಪಕೋಡ|pakora|ಈರುಳ್ಳಿ ಪಕೋಡಾ|ಪಕೋಡಾ|onion pakora"),
  S("Paneer Pakoda", "ಪನೀರ್ ಪಕೋಡ", "paneer pakoda", "paneer pakora", "paneer pakoda|paneer pakora"),
  S("Bread Pakoda", "ಬ್ರೆಡ್ ಪಕೋಡ", "bread pakoda", "bread pakora", "bread pakoda|bread pakora|bread bajji|ಬ್ರೆಡ್ ಬಜ್ಜಿ"),
  S("Samosa", "ಸಮೋಸ", "samosa", "samosa", "samosa|ಸಮೋಸಾ|samose|ಸಮೋಸೆ", { pop: true, unit: "piece" }),
  S("Kachori", "ಕಚೋರಿ", "kachori", "kachori", "kachori|ಕಚೋರಿ|kachodi", { unit: "piece" }),
  S("Veg Cutlet", "ವೆಜ್ ಕಟ್ಲೆಟ್", "veg katlet", "veg cutlet", "cutlet|ಕಟ್ಲೆಟ್|veg cutlet|katlet"),
  S("Masala Vada", "ಮಸಾಲೆ ವಡೆ", "masaale vade", "dal vada", "masala vada|masale vade|dal vada|ambode|ಅಂಬೊಡೆ|ಮಸಾಲ ವಡೆ|chattambade", { pop: true, unit: "piece" }),
  S("Maddur Vada", "ಮದ್ದೂರು ವಡೆ", "maddooru vade", "maddur vada", "maddur vada|maddur vade|ಮದ್ದೂರ್ ವಡೆ|ಮದ್ದೂರು ವಡಾ", { unit: "piece" }),
  S("Sabudana Vada", "ಸಬ್ಬಕ್ಕಿ ವಡೆ", "sabbakki vade", "sabudana vada", "sabudana vada|sabbakki vada|ಸಾಬುದಾನ ವಡಾ", { unit: "piece" }),
  S("Vada Pav", "ವಡಾ ಪಾವ್", "vadaa paav", "vada pav", "vada pav|vada paav|ವಡಾಪಾವ್|wada pav", { unit: "piece" }),
  S("Pav Bhaji", "ಪಾವ್ ಬಾಜಿ", "paav baaji", "pav bhaji", "pav bhaji|paav bhaji|ಪಾವ್ ಭಾಜಿ|pao bhaji"),
  S("Veg Sandwich", "ವೆಜ್ ಸ್ಯಾಂಡ್ವಿಚ್", "veg sandwich", "veg sandwich", "sandwich|ಸ್ಯಾಂಡ್ವಿಚ್|veg sandwich|sandwitch"),
  S("French Fries", "ಫ್ರೆಂಚ್ ಫ್ರೈಸ್", "french fries", "french fries", "french fries|finger chips|ಫಿಂಗರ್ ಚಿಪ್ಸ್|fries"),

  // ── Hot drinks ──
  BV("Filter Coffee", "ಫಿಲ್ಟರ್ ಕಾಫಿ", "filter kaafi", "coffee",
    "coffee|ಕಾಫಿ|kaafi|kaapi|ಕಾಪಿ|filter coffee|ಫಿಲ್ಟರ್ ಕಾಪಿ|kofi|kafi|ಕಾಫೀ", { pop: true }),
  BV("By-Two Coffee", "ಬೈಟು ಕಾಫಿ", "baitu kaafi", "half coffee", "by two coffee|bytwo coffee|ಬೈ ಟು ಕಾಫಿ|bytu coffee|ಬೈಟು ಕಾಪಿ|by two", { pop: true }),
  BV("Tea", "ಟೀ", "tee", "chai", "tea|ಟೀ|chai|ಚಾಯ್|chaha|ಚಹಾ|ಚಹ|tee", { pop: true }),
  BV("Masala Tea", "ಮಸಾಲಾ ಟೀ", "masaalaa tee", "masala chai", "masala tea|masala chai|ಮಸಾಲ ಟೀ|ಮಸಾಲೆ ಚಹಾ"),
  BV("Ginger Tea", "ಶುಂಠಿ ಟೀ", "shunti tee", "adrak chai", "ginger tea|adrak chai|shunti tea|ಜಿಂಜರ್ ಟೀ|ಶುಂಠಿ ಚಹಾ"),
  BV("Lemon Tea", "ಲೆಮನ್ ಟೀ", "lemon tee", "nimbu chai", "lemon tea|nimbe tea|ನಿಂಬೆ ಟೀ"),
  BV("Green Tea", "ಗ್ರೀನ್ ಟೀ", "green tee", "green tea", "green tea"),
  BV("Black Coffee", "ಬ್ಲಾಕ್ ಕಾಫಿ", "black kaafi", "black coffee", "black coffee|ಕರಿ ಕಾಫಿ|kari kaapi"),
  BV("Black Tea", "ಬ್ಲಾಕ್ ಟೀ", "black tee", "kali chai", "black tea|ಕಟ್ಟನ್ ಚಹಾ|kattan chai"),
  BV("Boost", "ಬೂಸ್ಟ್", "boost", "boost", "boost|ಬೂಷ್ಟ್", { pop: true }),
  BV("Horlicks", "ಹಾರ್ಲಿಕ್ಸ್", "haarliks", "horlicks", "horlicks|horlics|ಹಾರ್ಲಿಕ್ಸು", { pop: true }),
  BV("Bournvita", "ಬೋರ್ನ್ವಿಟಾ", "bournvitaa", "bournvita", "bournvita|bornvita|ಬೋರ್ನ್ ವಿಟಾ"),
  BV("Hot Milk", "ಬಿಸಿ ಹಾಲು", "bisi haalu", "garam doodh", "milk|ಹಾಲು|haalu|hot milk|bisi haalu|doodh|halu", { pop: true }),
  BV("Badam Milk", "ಬಾದಾಮಿ ಹಾಲು", "baadaami haalu", "badam doodh",
    "badam milk|ಬಾದಾಮ್ ಮಿಲ್ಕ್|badam haalu|badami halu|ಬಾದಾಮ್ ಹಾಲು|badam", { pop: true, unit: "glass" }),
  BV("Ragi Malt", "ರಾಗಿ ಮಾಲ್ಟ್", "raagi malt", "ragi malt", "ragi malt|ragi ganji|ರಾಗಿ ಗಂಜಿ|ragi java|ರಾಗಿ ಅಂಬಲಿ", { unit: "glass" }),

  // ── Juices and cool drinks ──
  J("Buttermilk", "ಮಜ್ಜಿಗೆ", "majjige", "chaas",
    "buttermilk|butter milk|majjige|masala majjige|ಮಸಾಲ ಮಜ್ಜಿಗೆ|chaas|ಮಜ್ಜಿಗಿ|majjigi|ಮಸಾಲೆ ಮಜ್ಜಿಗೆ", { pop: true }),
  J("Lassi", "ಲಸ್ಸಿ", "lassi", "lassi", "lassi|sweet lassi|ಸ್ವೀಟ್ ಲಸ್ಸಿ|ಲಸ್ಸೀ", { pop: true }),
  J("Mango Lassi", "ಮ್ಯಾಂಗೋ ಲಸ್ಸಿ", "mango lassi", "aam lassi", "mango lassi|mavina lassi|ಮಾವಿನ ಲಸ್ಸಿ"),
  J("Rose Milk", "ರೋಸ್ ಮಿಲ್ಕ್", "rose milk", "rose milk", "rose milk|ರೋಸ್ ಹಾಲು"),
  J("Cold Coffee", "ಕೋಲ್ಡ್ ಕಾಫಿ", "cold kaafi", "cold coffee", "cold coffee|ಕೋಲ್ಡ್ ಕಾಪಿ|iced coffee"),
  J("Lime Soda", "ನಿಂಬೆ ಸೋಡಾ", "nimbe sodaa", "nimbu soda", "lime soda|nimbu soda|soda|ಸೋಡಾ|lemon soda|ಲೆಮನ್ ಸೋಡಾ|ನಿಂಬು ಸೋಡಾ", { pop: true }),
  J("Lime Juice", "ನಿಂಬೆ ಹಣ್ಣಿನ ಜ್ಯೂಸ್", "nimbe hannina juice", "nimbu pani", "lime juice|lemon juice|nimbe juice|ನಿಂಬೆ ಜ್ಯೂಸ್|nimbu pani|ಲೆಮನ್ ಜ್ಯೂಸ್"),
  J("Panaka", "ಪಾನಕ", "paanaka", "panakam", "panaka|panakam|bella panaka|ಬೆಲ್ಲದ ಪಾನಕ"),
  J("Mosambi Juice", "ಮೂಸಂಬಿ ಜ್ಯೂಸ್", "moosambi juice", "mosambi juice", "mosambi juice|sweet lime juice|ಮೋಸಂಬಿ ಜ್ಯೂಸ್|musambi juice|mosambi"),
  J("Orange Juice", "ಕಿತ್ತಳೆ ಜ್ಯೂಸ್", "kittale juice", "santra juice", "orange juice|ಆರೆಂಜ್ ಜ್ಯೂಸ್|kittale juice"),
  J("Watermelon Juice", "ಕಲ್ಲಂಗಡಿ ಜ್ಯೂಸ್", "kallangadi juice", "tarbooz juice", "watermelon juice|kallangadi juice|ವಾಟರ್ ಮೆಲನ್ ಜ್ಯೂಸ್"),
  J("Pineapple Juice", "ಅನಾನಸ್ ಜ್ಯೂಸ್", "anaanas juice", "ananas juice", "pineapple juice|ananas juice|ಪೈನಾಪಲ್ ಜ್ಯೂಸ್"),
  J("Apple Juice", "ಸೇಬು ಜ್ಯೂಸ್", "sebu juice", "seb juice", "apple juice|ಆಪಲ್ ಜ್ಯೂಸ್|sebu juice"),
  J("Grape Juice", "ದ್ರಾಕ್ಷಿ ಜ್ಯೂಸ್", "draakshi juice", "angoor juice", "grape juice|grapes juice|ದ್ರಾಕ್ಷಿ ಹಣ್ಣಿನ ಜ್ಯೂಸ್|draksha juice"),
  J("Pomegranate Juice", "ದಾಳಿಂಬೆ ಜ್ಯೂಸ್", "daalimbe juice", "anaar juice", "pomegranate juice|anar juice|dalimbe juice"),
  J("Mango Juice", "ಮಾವಿನಹಣ್ಣಿನ ಜ್ಯೂಸ್", "maavinahannina juice", "aam juice", "mango juice|ಮ್ಯಾಂಗೋ ಜ್ಯೂಸ್|mavina juice"),
  J("Sugarcane Juice", "ಕಬ್ಬಿನ ಹಾಲು", "kabbina haalu", "ganne ka ras", "sugarcane juice|kabbu juice|ಕಬ್ಬಿನ ಜ್ಯೂಸ್|kabbina juice"),
  J("Tender Coconut", "ಎಳನೀರು", "elaneeru", "nariyal pani", "tender coconut|elaneer|ಎಳನೀರ್|ಎಳ ನೀರು|elaneeru", { unit: "piece" }),
  J("Banana Milkshake", "ಬಾಳೆಹಣ್ಣಿನ ಮಿಲ್ಕ್ ಶೇಕ್", "baalehannina milkshake", "banana shake", "banana milkshake|banana shake|ಬನಾನ ಶೇಕ್"),
  J("Chikoo Milkshake", "ಸಪೋಟ ಮಿಲ್ಕ್ ಶೇಕ್", "sapota milkshake", "chikoo shake", "chikoo shake|sapota shake|chikku shake|ಚಿಕ್ಕು ಶೇಕ್"),
  J("Mango Milkshake", "ಮ್ಯಾಂಗೋ ಮಿಲ್ಕ್ ಶೇಕ್", "mango milkshake", "mango shake", "mango shake|mango milkshake|ಮಾವಿನ ಶೇಕ್"),
  J("Chocolate Milkshake", "ಚಾಕೊಲೇಟ್ ಮಿಲ್ಕ್ ಶೇಕ್", "chocolate milkshake", "chocolate shake", "chocolate shake|chocolate milkshake|ಚಾಕಲೇಟ್ ಶೇಕ್"),
  J("Water Bottle", "ನೀರಿನ ಬಾಟಲ್", "neerina baatal", "paani bottle", "water bottle|bisleri|ನೀರು ಬಾಟಲ್|mineral water|ವಾಟರ್ ಬಾಟಲ್|neeru bottle", { pop: true, unit: "piece" }),
  J("Cool Drink", "ಕೂಲ್ ಡ್ರಿಂಕ್ಸ್", "cool drinks", "cold drink", "cool drink|cool drinks|soft drink|ಕೂಲ್ ಡ್ರಿಂಕ್|cold drink", { unit: "piece" }),

  // ── Sweets ──
  SW("Mysore Pak", "ಮೈಸೂರು ಪಾಕ್", "mysooru paak", "mysore pak", "mysore pak|mysorepak|ಮೈಸೂರ್ ಪಾಕ್|mysore paak"),
  SW("Gulab Jamun", "ಜಾಮೂನು", "jaamoonu", "gulab jamun", "gulab jamun|jamoon|ಜಾಮೂನ್|ಗುಲಾಬ್ ಜಾಮೂನ್|jamun|jamoonu", { pop: true }),
  SW("Jalebi", "ಜಿಲೇಬಿ", "jilebi", "jalebi", "jalebi|jilebi|ಜಿಲೆಬಿ|ಜಲೇಬಿ", { unit: "plate" }),
  SW("Jangiri", "ಜಾಂಗೀರ್", "jaangiir", "imarti", "jangiri|jangri|imarti|ಜಹಾಂಗೀರ್"),
  SW("Rasgulla", "ರಸಗುಲ್ಲ", "rasagulla", "rasgulla", "rasgulla|rasagolla|ರಸಗೊಲ್ಲ"),
  SW("Payasa", "ಪಾಯಸ", "paayasa", "kheer", "payasa|payasam|kheer|ಖೀರ್|semiya payasa|shavige payasa|ಶಾವಿಗೆ ಪಾಯಸ", { unit: "cup" }),
  SW("Holige", "ಹೋಳಿಗೆ", "hoolige", "puran poli", "holige|obbattu|ಒಬ್ಬಟ್ಟು|bele holige|ಬೇಳೆ ಹೋಳಿಗೆ|kayi holige|ಕಾಯಿ ಹೋಳಿಗೆ|puran poli"),
  SW("Carrot Halwa", "ಕ್ಯಾರೆಟ್ ಹಲ್ವಾ", "carrot halvaa", "gajar halwa", "carrot halwa|gajar halwa|ಗಾಜರ್ ಹಲ್ವಾ|carrot halva", { unit: "cup" }),
  SW("Badam Halwa", "ಬಾದಾಮಿ ಹಲ್ವಾ", "baadaami halvaa", "badam halwa", "badam halwa|ಬಾದಾಮ್ ಹಲ್ವಾ|badam halva", { unit: "cup" }),
  SW("Rava Laddu", "ರವೆ ಉಂಡೆ", "rave unde", "rava laddu", "rava laddu|rava ladoo|ರವಾ ಲಾಡು|rave unde"),
  SW("Boondi Laddu", "ಬೂಂದಿ ಲಾಡು", "boondi laadu", "boondi ladoo", "laddu|ಲಾಡು|ladoo|boondi laddu|ಲಡ್ಡು|motichoor laddu"),
  SW("Dharwad Peda", "ಧಾರವಾಡ ಪೇಡ", "dhaaravaada peda", "dharwad peda", "dharwad peda|peda|ಪೇಡ|ಪೇಡಾ|dharwad pedha"),
  SW("Chiroti", "ಚಿರೋಟಿ", "chiroti", "chiroti", "chiroti|chirote|ಚಿರೋಟಿ"),
  SW("Basundi", "ಬಾಸುಂದಿ", "baasundi", "basundi", "basundi|ಬಾಸುಂದೀ", { unit: "cup" }),
  SW("Fruit Salad", "ಫ್ರೂಟ್ ಸಲಾಡ್", "fruit salad", "fruit salad", "fruit salad|ಫ್ರೂಟ್ಸ್ ಸಲಾಡ್", { unit: "cup" }),

  // ── Ice creams ──
  IC("Ice Cream", "ಐಸ್ ಕ್ರೀಮ್", "ice cream", "ice cream", "ice cream|icecream|ಐಸ್‌ಕ್ರೀಮ್|ಐಸ್ಕ್ರೀಮ್|ಐಸ್ ಕ್ರೀಂ"),
  IC("Vanilla Ice Cream", "ವೆನಿಲ್ಲಾ ಐಸ್ ಕ್ರೀಮ್", "vanilla ice cream", "vanilla ice cream", "vanilla|ವೆನಿಲಾ|vanilla ice cream|ವೆನಿಲ್ಲಾ"),
  IC("Chocolate Ice Cream", "ಚಾಕೊಲೇಟ್ ಐಸ್ ಕ್ರೀಮ್", "chocolate ice cream", "chocolate ice cream", "chocolate ice cream|ಚಾಕಲೇಟ್ ಐಸ್ ಕ್ರೀಮ್"),
  IC("Strawberry Ice Cream", "ಸ್ಟ್ರಾಬೆರಿ ಐಸ್ ಕ್ರೀಮ್", "strawberry ice cream", "strawberry ice cream", "strawberry ice cream|strawberry"),
  IC("Butterscotch Ice Cream", "ಬಟರ್ ಸ್ಕಾಚ್ ಐಸ್ ಕ್ರೀಮ್", "butterscotch ice cream", "butterscotch ice cream", "butterscotch|butter scotch|ಬಟರ್‌ಸ್ಕಾಚ್|butterscotch ice cream"),
  IC("Mango Ice Cream", "ಮ್ಯಾಂಗೋ ಐಸ್ ಕ್ರೀಮ್", "mango ice cream", "mango ice cream", "mango ice cream"),
  IC("Gadbad Ice Cream", "ಗಡ್ ಬಡ್ ಐಸ್ ಕ್ರೀಮ್", "gadbad ice cream", "gadbad ice cream", "gadbad|ಗಡ್ಬಡ್|gad bad|gadbad ice cream", { unit: "glass" }),
  IC("Falooda", "ಫಲೂದಾ", "phaloodaa", "falooda", "falooda|faluda|ಫಾಲೂದಾ|royal falooda", { unit: "glass" }),
  IC("Kulfi", "ಕುಲ್ಫಿ", "kulphi", "kulfi", "kulfi|ಕುಲ್ಫೀ|malai kulfi", { unit: "piece" }),
  IC("Fruit Salad with Ice Cream", "ಫ್ರೂಟ್ ಸಲಾಡ್ ಐಸ್ ಕ್ರೀಮ್", "fruit salad ice cream", "fruit salad with ice cream", "fruit salad ice cream|fruit salad with ice cream"),
  IC("Jamun with Ice Cream", "ಜಾಮೂನ್ ಐಸ್ ಕ್ರೀಮ್", "jaamoon ice cream", "gulab jamun with ice cream", "jamun ice cream|jamoon ice cream|gulab jamun ice cream"),

  // ── Extras ──
  X("Curd", "ಮೊಸರು", "mosaru", "dahi", "curd|dahi|mosaru|ಮೊಸರು ಕಪ್|curd cup|extra curd|mosru", { pop: true }),
  X("Papad", "ಹಪ್ಪಳ", "happala", "papad", "papad|ಪಾಪಡ್|happala|ಹಪ್ಳ|appala", { pop: true, unit: "piece" }),
  X("Masala Papad", "ಮಸಾಲಾ ಪಾಪಡ್", "masaalaa paapad", "masala papad", "masala papad|ಮಸಾಲ ಪಾಪಡ್", { unit: "piece" }),
  X("Extra Chutney", "ಚಟ್ನಿ", "chatni", "chutney", "chutney|extra chutney|chatni|ಚಟ್ನೀ|kayi chutney|ಕಾಯಿ ಚಟ್ನಿ"),
  X("Extra Sambar", "ಸಾಂಬಾರ್", "saambaar", "sambar", "sambar|extra sambar|ಸಾಂಬಾರು|saambar|ಸಾಂಬಾರ", { pop: true }),
  X("Rasam", "ತಿಳಿಸಾರು", "tilisaaru", "rasam", "rasam|saaru|ಸಾರು|ರಸಂ|tili saaru"),
  X("Extra Palya", "ಪಲ್ಯ", "palya", "sabzi", "palya|sabji|sabzi|extra palya|ಎಕ್ಸ್ಟ್ರಾ ಪಲ್ಯ"),
  X("Sagu", "ಸಾಗು", "saagu", "vegetable sagu", "sagu|saagu|veg sagu|ವೆಜ್ ಸಾಗು"),
  X("Ghee", "ತುಪ್ಪ", "tuppa", "ghee", "ghee|extra ghee|tuppa|ಘೀ", { unit: "piece" }),
  X("Butter", "ಬೆಣ್ಣೆ", "benne", "makhan", "butter|benne|ಬಟರ್|extra butter", { unit: "piece" }),
  X("Pickle", "ಉಪ್ಪಿನಕಾಯಿ", "uppinakaayi", "achar", "pickle|achar|uppinakai|ಉಪ್ಪಿನಕಾಯ್", { unit: "piece" }),
  X("Raita", "ಮೊಸರು ಬಜ್ಜಿ", "mosaru bajji", "raita", "raita|raitha|ರಾಯಿತ|ರಾಯ್ತ|mosaru bajji"),
  X("Green Salad", "ಗ್ರೀನ್ ಸಲಾಡ್", "green salad", "salad", "green salad|salad|ಸಲಾಡ್|onion salad", { unit: "plate" }),
];
