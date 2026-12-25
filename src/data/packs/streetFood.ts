// Street food / chaats pack: chaat carts, gobi and egg-rice stalls, bajji corners, momo
// and roll counters, juice shops of Karnataka towns. Names as said: English · Kannada
// script · Kannada in Latin letters · Hindi/common · other names (also as a Kannada speech
// recogniser writes them: "ಪಾನಿಪುರಿ", "ಪಾನಿ ಪೂರಿ", "golgappa").
//
// Counted in plates ("ಎರಡು ಮಸಾಲ ಪುರಿ"), pieces (bajji, samosa, rolls), glasses (juice);
// gobi, fried rice and noodles also half / full ("ಹಾಫ್ ಗೋಬಿ", "ಒಂದು ಫುಲ್ ಎಗ್ ರೈಸ್").
// Parcel works as in a hotel. No prices: every stall sets its own.
import { packSection } from "./make";
import type { PackItem } from "./index";

const section = packSection("sf");
const CT = section("Chaats", { unit: "plate" });
const BJ = section("Bajji and fried snacks", { unit: "piece" });
const CN = section("Gobi, rice and noodles", { hf: true });
const MR = section("Momos, rolls and burgers", { unit: "plate" });
const SN = section("Sandwich and egg", { unit: "plate" });
const JU = section("Juices and shakes", { unit: "glass" });
const OT = section("Tea, soda and more", { unit: "cup" });

const PIECE = { unit: "piece" as const };
const PLATE = { unit: "plate" as const };

export const STREET_FOOD_PACK: PackItem[] = [
  // ── Chaats ──
  CT("Pani Puri", "ಪಾನಿಪುರಿ", "paanipuri", "golgappa", "pani puri|panipuri|ಪಾನಿ ಪೂರಿ|ಪಾನಿ ಪುರಿ|golgappa|gol gappa|puchka|ಗೋಲ್ಗಪ್ಪ|paani poori|ಪಾಣಿಪುರಿ", { pop: true }),
  CT("Masala Puri", "ಮಸಾಲ ಪುರಿ", "masaala puri", "masala puri", "masala puri|masalpuri|ಮಸಾಲೆ ಪುರಿ|ಮಸಾಲ್ ಪುರಿ|masale puri|ಮಸಾಲಾ ಪೂರಿ|masala poori", { pop: true }),
  CT("Bhel Puri", "ಭೇಲ್ ಪುರಿ", "bhel puri", "bhel puri", "bhel puri|bhel|ಭೇಲ್|ಬೇಲ್ ಪುರಿ|bel puri|ಭೇಲ್‌ಪುರಿ|bhelpuri", { pop: true }),
  CT("Sev Puri", "ಸೇವ್ ಪುರಿ", "seev puri", "sev puri", "sev puri|sevpuri|ಸೇವ್ ಪೂರಿ|shev puri", { pop: true }),
  CT("Dahi Puri", "ದಹಿ ಪುರಿ", "dahi puri", "dahi puri", "dahi puri|dahipuri|ದಹೀ ಪುರಿ|mosaru puri|ದಹಿ ಪೂರಿ", { pop: true }),
  CT("Churmuri", "ಚುರುಮುರಿ", "churumuri", "masala murmura", "churmuri|churumuri|ಚುರ್ಮುರಿ|mandakki churumuri|ಮಂಡಕ್ಕಿ ಚುರುಮುರಿ|kadlepuri churumuri", { pop: true }),
  CT("Pav Bhaji", "ಪಾವ್ ಭಾಜಿ", "paav bhaaji", "pav bhaji", "pav bhaji|pavbhaji|ಪಾವ್ ಬಾಜಿ|pao bhaji|ಪಾವ್‌ಭಾಜಿ", { pop: true }),
  CT("Vada Pav", "ವಡಾ ಪಾವ್", "vadaa paav", "vada pav", "vada pav|vadapav|ವಡಾಪಾವ್|wada pav|ವಡ ಪಾವ್", { pop: true, unit: "piece" }),
  CT("Samosa Chaat", "ಸಮೋಸ ಚಾಟ್", "samosa chaat", "samosa chaat", "samosa chaat|samosa chat|ಸಮೋಸಾ ಚಾಟ್", { pop: true }),
  CT("Kachori Chaat", "ಕಚೋರಿ ಚಾಟ್", "kachori chaat", "kachori chaat", "kachori chaat|kachori chat|ಕಚೋರಿ ಚಾಟ್ಸ್"),
  CT("Aloo Tikki", "ಆಲೂ ಟಿಕ್ಕಿ", "aaloo tikki", "aloo tikki", "aloo tikki|alu tikki|tikki chaat|ಆಲೂ ಟಿಕ್ಕಿ ಚಾಟ್"),
  CT("Ragda Patties", "ರಗಡಾ ಪ್ಯಾಟೀಸ್", "ragadaa patees", "ragda pattice", "ragda patties|ragda pattice|ರಗ್ಡಾ ಪ್ಯಾಟೀಸ್|ragada"),
  CT("Papdi Chaat", "ಪಾಪ್ಡಿ ಚಾಟ್", "paapdi chaat", "papdi chaat", "papdi chaat|papdi chat|ಪಾಪಡಿ ಚಾಟ್"),
  CT("Dahi Papdi Chaat", "ದಹಿ ಪಾಪ್ಡಿ ಚಾಟ್", "dahi paapdi chaat", "dahi papdi chaat", "dahi papdi chaat|dahi papdi|ದಹಿ ಪಾಪಡಿ"),
  CT("Corn Chaat", "ಕಾರ್ನ್ ಚಾಟ್", "corn chaat", "corn chaat", "corn chaat|masala corn|ಮಸಾಲ ಕಾರ್ನ್|sweet corn cup|ಸ್ವೀಟ್ ಕಾರ್ನ್ ಕಪ್|corn cup", { pop: true, unit: "cup" }),
  CT("Nippattu Masala", "ನಿಪ್ಪಟ್ಟು ಮಸಾಲ", "nippattu masaala", "nippattu masala", "nippattu masala|nippat masala|ನಿಪ್ಪಟ್ ಮಸಾಲ|masala nippattu|ನಿಪ್ಪಟ್ಟು ಮಸಾಲೆ"),
  CT("Kodubale Masala", "ಕೋಡುಬಳೆ ಮಸಾಲ", "kodubale masaala", "kodubale chaat", "kodubale masala|ಕೋಡುಬಳೆ ಮಸಾಲೆ|masala kodubale"),
  CT("Girmit", "ಗಿರ್ಮಿಟ್", "girmit", "girmit", "girmit|girmitt|ಗಿರಮಿಟ್|ಗಿರ್ಮಿಟ್ಟು|mandakki girmit|ಮಂಡಕ್ಕಿ ಗಿರ್ಮಿಟ್", { pop: true }),
  CT("Dabeli", "ದಾಬೇಲಿ", "daabeli", "dabeli", "dabeli|kutchi dabeli|ದಬೇಲಿ", PIECE),
  CT("Bread Chaat", "ಬ್ರೆಡ್ ಚಾಟ್", "bread chaat", "bread chaat", "bread chaat|bread masala|ಬ್ರೆಡ್ ಮಸಾಲ"),
  CT("Mandakki Oggarane", "ಮಂಡಕ್ಕಿ ಒಗ್ಗರಣೆ", "mandakki oggarane", "murmura upma", "mandakki oggarane|suseela|ಸುಸಲಾ|susla|vaggarane mandakki|ಒಗ್ಗರಣೆ ಮಂಡಕ್ಕಿ"),
  CT("Mirchi Mandakki", "ಮಿರ್ಚಿ ಮಂಡಕ್ಕಿ", "mirchi mandakki", "mirchi murmura", "mirchi mandakki|mandakki mirchi|ಮಂಡಕ್ಕಿ ಮಿರ್ಚಿ|mandakki menasinakayi"),

  // ── Bajji and fried snacks ──
  BJ("Mirchi Bajji", "ಮೆಣಸಿನಕಾಯಿ ಬಜ್ಜಿ", "menasinakaayi bajji", "mirchi bajji",
    "mirchi bajji|menasinakai bajji|ಮಿರ್ಚಿ ಬಜ್ಜಿ|chilli bajji|ಮಿರ್ಚಿ|mirchi|menasinkai bajji|ಮೆಣಸಿನಕಾಯ್ ಬಜ್ಜಿ|mirapakaya bajji", { pop: true }),
  BJ("Cut Mirchi", "ಕಟ್ ಮಿರ್ಚಿ", "kat mirchi", "cut mirchi", "cut mirchi|kat mirchi|ಕಟ್ಟ್ ಮಿರ್ಚಿ|cut menasinakai|ಕಟ್ ಮೆಣಸಿನಕಾಯಿ", { pop: true, unit: "plate" }),
  BJ("Onion Bajji", "ಈರುಳ್ಳಿ ಬಜ್ಜಿ", "eerulli bajji", "pyaaz bhajiya", "onion bajji|eerulli bajji|ಆನಿಯನ್ ಬಜ್ಜಿ|ullagaddi bajji|ಉಳ್ಳಾಗಡ್ಡಿ ಬಜ್ಜಿ|onion bhaji", { pop: true }),
  BJ("Aloo Bajji", "ಆಲೂ ಬಜ್ಜಿ", "aaloo bajji", "aloo bhajiya", "aloo bajji|potato bajji|ಆಲೂಗಡ್ಡೆ ಬಜ್ಜಿ|batate bajji|ಬಟಾಟೆ ಬಜ್ಜಿ", { pop: true }),
  BJ("Banana Bajji", "ಬಾಳೆಕಾಯಿ ಬಜ್ಜಿ", "baalekaayi bajji", "kela bhajiya", "banana bajji|balekai bajji|raw banana bajji|ಬಾಳೇಕಾಯಿ ಬಜ್ಜಿ|plantain bajji"),
  BJ("Capsicum Bajji", "ಕ್ಯಾಪ್ಸಿಕಂ ಬಜ್ಜಿ", "kyaapsikam bajji", "capsicum bhajiya", "capsicum bajji|donne menasu bajji|ದೊಣ್ಣೆ ಮೆಣಸಿನಕಾಯಿ ಬಜ್ಜಿ"),
  BJ("Egg Bajji", "ಎಗ್ ಬಜ್ಜಿ", "eg bajji", "anda bhajiya", "egg bajji|motte bajji|ಮೊಟ್ಟೆ ಬಜ್ಜಿ|egg bonda|ಎಗ್ ಬೋಂಡಾ"),
  BJ("Bread Bajji", "ಬ್ರೆಡ್ ಬಜ್ಜಿ", "bread bajji", "bread pakora", "bread bajji|bread pakoda|bread pakora|ಬ್ರೆಡ್ ಪಕೋಡ"),
  BJ("Aloo Bonda", "ಆಲೂ ಬೋಂಡಾ", "aaloo bondaa", "batata vada", "aloo bonda|bonda|ಬೋಂಡಾ|batata vada|potato bonda|ಆಲೂ ಬೊಂಡ", { pop: true }),
  BJ("Goli Baje", "ಗೋಳಿ ಬಜೆ", "goli baje", "mangalore bonda", "goli baje|goli bajje|ಗೋಳಿಬಜೆ|mangalore bonda|ಮಂಗಳೂರು ಬೋಂಡಾ|goli bajji", { unit: "plate" }),
  BJ("Masala Vada", "ಮಸಾಲೆ ವಡೆ", "masaale vade", "dal vada", "masala vada|masale vade|ಮಸಾಲ ವಡೆ|chattambade|ಚಟ್ಟಂಬಡೆ|dal vada|paruppu vada|ambode|ಆಂಬೊಡೆ"),
  BJ("Onion Pakoda", "ಈರುಳ್ಳಿ ಪಕೋಡ", "eerulli pakoda", "pyaaz pakora", "onion pakoda|pakoda|ಪಕೋಡ|ಪಕೋಡಾ|pakora|onion pakora|eerulli pakoda|ಈರುಳ್ಳಿ ಪಕೋಡಾ", { pop: true, unit: "plate" }),
  BJ("Samosa", "ಸಮೋಸ", "samosa", "samosa", "samosa|ಸಮೋಸಾ|samosas|ಸಮೋಸೆ|onion samosa|aloo samosa", { pop: true }),
  BJ("Kachori", "ಕಚೋರಿ", "kachori", "kachori", "kachori|ಕಚೋರೀ|dal kachori|pyaz kachori"),
  BJ("Gobi Pakoda", "ಗೋಬಿ ಪಕೋಡ", "gobi pakoda", "gobi pakora", "gobi pakoda|cauliflower pakoda|ಗೋಬಿ ಪಕೋಡಾ", PLATE),
  BJ("Paneer Pakoda", "ಪನೀರ್ ಪಕೋಡ", "paneer pakoda", "paneer pakora", "paneer pakoda|paneer pakora|ಪನೀರ್ ಪಕೋಡಾ", PLATE),
  BJ("French Fries", "ಫ್ರೆಂಚ್ ಫ್ರೈಸ್", "french frais", "french fries", "french fries|fries|ಫ್ರೈಸ್|finger chips|ಫಿಂಗರ್ ಚಿಪ್ಸ್|peri peri fries", { pop: true, unit: "plate" }),
  BJ("Boiled Groundnut", "ಬೇಯಿಸಿದ ಕಡಲೆಕಾಯಿ", "beeyisida kadalekaayi", "ubli moongphali", "boiled groundnut|boiled peanuts|ಬೇಯಿಸಿದ ಕಡ್ಲೆಕಾಯಿ|bendha kadlekai|ಬೆಂದ ಕಡಲೆಕಾಯಿ", { unit: "cup" }),
  BJ("Masala Peanuts", "ಮಸಾಲ ಕಡಲೆಕಾಯಿ", "masaala kadalekaayi", "masala moongphali", "masala peanuts|masala kadlekai|ಖಾರ ಕಡಲೆಕಾಯಿ|kara kadlekai|ಮಸಾಲ ಕಡ್ಲೆಕಾಯಿ", { unit: "cup" }),
  BJ("Sweet Corn", "ಸ್ವೀಟ್ ಕಾರ್ನ್", "sweet corn", "bhutta", "sweet corn|bhutta|ಬುಟ್ಟಾ|ಸುಟ್ಟ ಜೋಳ|sutta jola|roasted corn|butta"),

  // ── Gobi, rice and noodles (half / full) ──
  CN("Gobi Manchurian", "ಗೋಬಿ ಮಂಚೂರಿ", "gobi manchoori", "gobi manchurian", "gobi manchurian|gobi manchuri|ಗೋಬಿ ಮಂಚೂರಿಯನ್|gobi|ಗೋಬಿ|gobi dry|ಗೋಬಿ ಡ್ರೈ|gobi manjuri|ಗೋಬಿ ಮಂಜೂರಿ", { pop: true }),
  CN("Gobi 65", "ಗೋಬಿ 65", "gobi sixty five", "gobi 65", "gobi 65|gobi sixty five"),
  CN("Gobi Chilli", "ಗೋಬಿ ಚಿಲ್ಲಿ", "gobi chilli", "chilli gobi", "gobi chilli|chilli gobi|ಚಿಲ್ಲಿ ಗೋಬಿ"),
  CN("Mushroom Manchurian", "ಮಶ್ರೂಮ್ ಮಂಚೂರಿ", "mashroom manchoori", "mushroom manchurian", "mushroom manchurian|mushroom manchuri|ಅಣಬೆ ಮಂಚೂರಿ|mushroom chilli|ಮಶ್ರೂಮ್ ಚಿಲ್ಲಿ", { pop: true }),
  CN("Baby Corn Manchurian", "ಬೇಬಿ ಕಾರ್ನ್ ಮಂಚೂರಿ", "baby corn manchoori", "baby corn manchurian", "baby corn manchurian|babycorn manchuri|ಬೇಬಿ ಕಾರ್ನ್|baby corn chilli"),
  CN("Paneer Chilli", "ಪನೀರ್ ಚಿಲ್ಲಿ", "paneer chilli", "chilli paneer", "paneer chilli|chilli paneer|ಚಿಲ್ಲಿ ಪನೀರ್|paneer manchurian|ಪನೀರ್ ಮಂಚೂರಿ"),
  CN("Egg Rice", "ಎಗ್ ರೈಸ್", "eg rais", "egg fried rice", "egg rice|egg fried rice|ಎಗ್ ಫ್ರೈಡ್ ರೈಸ್|ಮೊಟ್ಟೆ ರೈಸ್|motte rice|ಎಗ್ ರೈಸು|egg fry rice", { pop: true }),
  CN("Veg Fried Rice", "ವೆಜ್ ಫ್ರೈಡ್ ರೈಸ್", "veg fraid rais", "veg fried rice", "veg fried rice|fried rice|ಫ್ರೈಡ್ ರೈಸ್|veg rice|ವೆಜ್ ರೈಸ್|ಫ್ರೈಡ್ ರೈಸು", { pop: true }),
  CN("Chicken Fried Rice", "ಚಿಕನ್ ಫ್ರೈಡ್ ರೈಸ್", "chikan fraid rais", "chicken fried rice", "chicken fried rice|chicken rice|ಚಿಕನ್ ರೈಸ್|chicken fry rice", { pop: true }),
  CN("Gobi Rice", "ಗೋಬಿ ರೈಸ್", "gobi rais", "gobi fried rice", "gobi rice|gobi fried rice|ಗೋಬಿ ಫ್ರೈಡ್ ರೈಸ್"),
  CN("Schezwan Fried Rice", "ಶೇಜ್ವಾನ್ ಫ್ರೈಡ್ ರೈಸ್", "shezvaan fraid rais", "schezwan fried rice", "schezwan fried rice|schezwan rice|ಶೆಜ್ವಾನ್ ರೈಸ್|shezwan rice|ಶೇಜ್ವಾನ್ ರೈಸ್"),
  CN("Jeera Rice", "ಜೀರಾ ರೈಸ್", "jeeraa rais", "jeera rice", "jeera rice|ಜೀರಿಗೆ ರೈಸ್"),
  CN("Veg Noodles", "ವೆಜ್ ನೂಡಲ್ಸ್", "veg noodals", "veg noodles", "veg noodles|noodles|ನೂಡಲ್ಸ್|hakka noodles|ಹಕ್ಕಾ ನೂಡಲ್ಸ್|chowmein|ನೂಡಲ್ಸು|nudels", { pop: true }),
  CN("Egg Noodles", "ಎಗ್ ನೂಡಲ್ಸ್", "eg noodals", "egg noodles", "egg noodles|egg hakka noodles|ಎಗ್ ನೂಡಲ್ಸು|motte noodles", { pop: true }),
  CN("Chicken Noodles", "ಚಿಕನ್ ನೂಡಲ್ಸ್", "chikan noodals", "chicken noodles", "chicken noodles|chicken hakka noodles|ಚಿಕನ್ ನೂಡಲ್ಸು"),
  CN("Schezwan Noodles", "ಶೇಜ್ವಾನ್ ನೂಡಲ್ಸ್", "shezvaan noodals", "schezwan noodles", "schezwan noodles|shezwan noodles|ಶೆಜ್ವಾನ್ ನೂಡಲ್ಸ್"),
  CN("Chicken Kabab", "ಚಿಕನ್ ಕಬಾಬ್", "chikan kabaab", "chicken kebab", "chicken kabab|kabab|ಕಬಾಬ್|chicken kebab|kebab|ಕಬಾಬು", { pop: true, sizes: "1 plate|1 piece|per kg", hf: false, def: "1 plate" }),
  CN("Chicken 65", "ಚಿಕನ್ 65", "chikan sixty five", "chicken 65", "chicken 65|chicken sixty five"),
  CN("Chilli Chicken", "ಚಿಲ್ಲಿ ಚಿಕನ್", "chilli chikan", "chilli chicken", "chilli chicken|chili chicken|chilly chicken"),
  CN("Chicken Lollipop", "ಚಿಕನ್ ಲಾಲಿಪಾಪ್", "chikan laalipaap", "chicken lollipop", "chicken lollipop|lollipop|ಲಾಲಿಪಾಪ್", { sizes: "1 plate|1 piece", hf: false, def: "1 plate" }),
  CN("Egg Chilli", "ಎಗ್ ಚಿಲ್ಲಿ", "eg chilli", "egg chilli", "egg chilli|chilli egg|ಮೊಟ್ಟೆ ಚಿಲ್ಲಿ"),

  // ── Momos, rolls and burgers ──
  MR("Veg Momos", "ವೆಜ್ ಮೋಮೋಸ್", "veg momos", "veg momos", "veg momos|momos|ಮೋಮೋಸ್|momo|ಮೋಮೋ|veg momo|steamed momos", { pop: true }),
  MR("Chicken Momos", "ಚಿಕನ್ ಮೋಮೋಸ್", "chikan momos", "chicken momos", "chicken momos|chicken momo|ಚಿಕನ್ ಮೋಮೋ", { pop: true }),
  MR("Paneer Momos", "ಪನೀರ್ ಮೋಮೋಸ್", "paneer momos", "paneer momos", "paneer momos|paneer momo"),
  MR("Fried Momos", "ಫ್ರೈಡ್ ಮೋಮೋಸ್", "fraid momos", "fried momos", "fried momos|fried momo|ಫ್ರೈ ಮೋಮೋಸ್|kurkure momos"),
  MR("Egg Roll", "ಎಗ್ ರೋಲ್", "eg rol", "egg roll", "egg roll|egg rolls|ಎಗ್ ರೋಲ್ಸ್|anda roll|ಮೊಟ್ಟೆ ರೋಲ್", { pop: true, unit: "piece" }),
  MR("Veg Roll", "ವೆಜ್ ರೋಲ್", "veg rol", "veg roll", "veg roll|veg frankie|ವೆಜ್ ಫ್ರಾಂಕಿ|vegetable roll|frankie", { pop: true, unit: "piece" }),
  MR("Chicken Roll", "ಚಿಕನ್ ರೋಲ್", "chikan rol", "chicken roll", "chicken roll|chicken frankie|ಚಿಕನ್ ಫ್ರಾಂಕಿ|chicken kathi roll", { pop: true, unit: "piece" }),
  MR("Paneer Roll", "ಪನೀರ್ ರೋಲ್", "paneer rol", "paneer roll", "paneer roll|paneer frankie|paneer kathi roll", PIECE),
  MR("Chicken Shawarma", "ಚಿಕನ್ ಶವರ್ಮಾ", "chikan shavarmaa", "chicken shawarma", "chicken shawarma|shawarma|ಶವರ್ಮ|ಶವರ್ಮಾ|shawarma roll|ಶವರ್ಮಾ ರೋಲ್", { pop: true, unit: "piece" }),
  MR("Veg Burger", "ವೆಜ್ ಬರ್ಗರ್", "veg barger", "veg burger", "veg burger|burger|ಬರ್ಗರ್|aloo tikki burger|ಬರ್ಗರು", PIECE),
  MR("Chicken Burger", "ಚಿಕನ್ ಬರ್ಗರ್", "chikan barger", "chicken burger", "chicken burger|ಚಿಕನ್ ಬರ್ಗರು", PIECE),
  MR("Masala Maggi", "ಮಸಾಲ ಮ್ಯಾಗಿ", "masaala maggi", "masala maggi", "maggi|ಮ್ಯಾಗಿ|masala maggi|ಮ್ಯಾಗಿ ನೂಡಲ್ಸ್|maggi noodles|veg maggi", { pop: true }),
  MR("Cheese Maggi", "ಚೀಸ್ ಮ್ಯಾಗಿ", "chees maggi", "cheese maggi", "cheese maggi|ಚೀಸ್ ಮ್ಯಾಗಿ ನೂಡಲ್ಸ್"),
  MR("Egg Maggi", "ಎಗ್ ಮ್ಯಾಗಿ", "eg maggi", "egg maggi", "egg maggi|ಮೊಟ್ಟೆ ಮ್ಯಾಗಿ"),

  // ── Sandwich and egg ──
  SN("Veg Sandwich", "ವೆಜ್ ಸ್ಯಾಂಡ್‌ವಿಚ್", "veg saandvich", "veg sandwich", "veg sandwich|sandwich|ಸ್ಯಾಂಡ್ವಿಚ್|ಸ್ಯಾಂಡ್ ವಿಚ್|sandwitch|bread sandwich", { pop: true }),
  SN("Grilled Sandwich", "ಗ್ರಿಲ್ಡ್ ಸ್ಯಾಂಡ್‌ವಿಚ್", "grild saandvich", "grilled sandwich", "grilled sandwich|grill sandwich|ಗ್ರಿಲ್ ಸ್ಯಾಂಡ್ವಿಚ್|toast sandwich"),
  SN("Cheese Sandwich", "ಚೀಸ್ ಸ್ಯಾಂಡ್‌ವಿಚ್", "chees saandvich", "cheese sandwich", "cheese sandwich|cheese grill sandwich|ಚೀಸ್ ಸ್ಯಾಂಡ್ವಿಚ್"),
  SN("Chicken Sandwich", "ಚಿಕನ್ ಸ್ಯಾಂಡ್‌ವಿಚ್", "chikan saandvich", "chicken sandwich", "chicken sandwich|ಚಿಕನ್ ಸ್ಯಾಂಡ್ವಿಚ್"),
  SN("Bread Omelette", "ಬ್ರೆಡ್ ಆಮ್ಲೆಟ್", "bread aamlet", "bread omelette", "bread omelette|bread omlet|ಬ್ರೆಡ್ ಆಮ್ಲೇಟ್|bread egg|ಬ್ರೆಡ್ ಆಮ್ಲೆಟ್ಟು", { pop: true }),
  SN("Omelette", "ಆಮ್ಲೆಟ್", "aamlet", "omelette", "omelette|omlet|ಆಮ್ಲೆಟ್ಟು|omelet|ಆಮ್ಲೇಟ್|masala omelette|aamlet", { pop: true }),
  SN("Boiled Egg", "ಬೇಯಿಸಿದ ಮೊಟ್ಟೆ", "beeyisida motte", "ubla anda", "boiled egg|egg|ಮೊಟ್ಟೆ|motte|ಎಗ್|anda|ಬಾಯಿಲ್ಡ್ ಎಗ್", { pop: true, unit: "piece" }),
  SN("Egg Bhurji", "ಎಗ್ ಬುರ್ಜಿ", "eg burji", "anda bhurji", "egg bhurji|egg burji|ಎಗ್ ಭುರ್ಜಿ|motte palya|ಮೊಟ್ಟೆ ಪಲ್ಯ"),
  SN("Egg Masala", "ಎಗ್ ಮಸಾಲ", "eg masaala", "anda masala", "egg masala|ಎಗ್ ಮಸಾಲಾ|motte masale"),
  SN("Bun Omelette", "ಬನ್ ಆಮ್ಲೆಟ್", "ban aamlet", "bun omelette", "bun omelette|bun omlet|ಬನ್ ಆಮ್ಲೇಟ್"),
  SN("Bread Butter Jam", "ಬ್ರೆಡ್ ಬಟರ್ ಜಾಮ್", "bread butter jaam", "bread butter jam", "bread butter jam|bread jam|bread butter|ಬ್ರೆಡ್ ಜಾಮ್|ಬ್ರೆಡ್ ಬಟರ್"),

  // ── Juices and shakes ──
  JU("Sugarcane Juice", "ಕಬ್ಬಿನ ಹಾಲು", "kabbina haalu", "ganne ka ras", "sugarcane juice|kabbu juice|ಕಬ್ಬಿನ ಜ್ಯೂಸ್|kabbina juice|ganne ka juice|ಕಬ್ಬಿನ ಹಾಲ್", { pop: true }),
  JU("Lime Juice", "ನಿಂಬೆ ಜ್ಯೂಸ್", "nimbe juice", "nimbu pani", "lime juice|lemon juice|nimbe juice|ನಿಂಬೆ ಹಣ್ಣಿನ ಜ್ಯೂಸ್|nimbu pani|ಲೆಮನ್ ಜ್ಯೂಸ್|nimbe panaka", { pop: true }),
  JU("Mosambi Juice", "ಮೂಸಂಬಿ ಜ್ಯೂಸ್", "moosambi juice", "mosambi juice", "mosambi juice|sweet lime juice|ಮೋಸಂಬಿ ಜ್ಯೂಸ್|musambi juice|mosambi", { pop: true }),
  JU("Orange Juice", "ಕಿತ್ತಳೆ ಜ್ಯೂಸ್", "kittale juice", "santra juice", "orange juice|ಆರೆಂಜ್ ಜ್ಯೂಸ್|kittale juice"),
  JU("Watermelon Juice", "ಕಲ್ಲಂಗಡಿ ಜ್ಯೂಸ್", "kallangadi juice", "tarbooz juice", "watermelon juice|kallangadi juice|ವಾಟರ್ ಮೆಲನ್ ಜ್ಯೂಸ್", { pop: true }),
  JU("Pineapple Juice", "ಅನಾನಸ್ ಜ್ಯೂಸ್", "anaanas juice", "ananas juice", "pineapple juice|ananas juice|ಪೈನಾಪಲ್ ಜ್ಯೂಸ್"),
  JU("Grape Juice", "ದ್ರಾಕ್ಷಿ ಜ್ಯೂಸ್", "draakshi juice", "angoor juice", "grape juice|grapes juice|draksha juice"),
  JU("Pomegranate Juice", "ದಾಳಿಂಬೆ ಜ್ಯೂಸ್", "daalimbe juice", "anaar juice", "pomegranate juice|anar juice|dalimbe juice"),
  JU("Muskmelon Juice", "ಕರಬೂಜ ಜ್ಯೂಸ್", "karabooja juice", "kharbooja juice", "muskmelon juice|musk melon juice|karbuja juice|ಖರಬೂಜ ಜ್ಯೂಸ್"),
  JU("Mango Juice", "ಮಾವಿನಹಣ್ಣಿನ ಜ್ಯೂಸ್", "maavinahannina juice", "aam juice", "mango juice|ಮ್ಯಾಂಗೋ ಜ್ಯೂಸ್|mavina juice"),
  JU("Mixed Fruit Juice", "ಮಿಕ್ಸ್ ಫ್ರೂಟ್ ಜ್ಯೂಸ್", "miks fruit juice", "mixed fruit juice", "mixed fruit juice|mix fruit juice|ಮಿಕ್ಸ್ಡ್ ಫ್ರೂಟ್ ಜ್ಯೂಸ್|fruit juice"),
  JU("Carrot Juice", "ಕ್ಯಾರೆಟ್ ಜ್ಯೂಸ್", "kyaaret juice", "gajar juice", "carrot juice|gajjari juice|gajar juice"),
  JU("Banana Milkshake", "ಬಾಳೆಹಣ್ಣಿನ ಮಿಲ್ಕ್ ಶೇಕ್", "baalehannina milkshake", "banana shake", "banana milkshake|banana shake|ಬನಾನ ಶೇಕ್"),
  JU("Chikoo Milkshake", "ಸಪೋಟ ಮಿಲ್ಕ್ ಶೇಕ್", "sapota milkshake", "chikoo shake", "chikoo shake|sapota shake|chikku shake|ಚಿಕ್ಕು ಶೇಕ್"),
  JU("Mango Milkshake", "ಮ್ಯಾಂಗೋ ಮಿಲ್ಕ್ ಶೇಕ್", "maango milkshake", "mango shake", "mango shake|mango milkshake|ಮಾವಿನ ಶೇಕ್"),
  JU("Chocolate Milkshake", "ಚಾಕೊಲೇಟ್ ಮಿಲ್ಕ್ ಶೇಕ್", "chaakoleet milkshake", "chocolate shake", "chocolate shake|chocolate milkshake|ಚಾಕಲೇಟ್ ಶೇಕ್"),
  JU("Badam Milk", "ಬಾದಾಮಿ ಹಾಲು", "baadaami haalu", "badam doodh", "badam milk|badami haalu|ಬಾದಾಮ್ ಮಿಲ್ಕ್|badam haalu|ಬಾದಾಮ್ ಹಾಲು|badam"),
  JU("Rose Milk", "ರೋಸ್ ಮಿಲ್ಕ್", "roos milk", "rose milk", "rose milk|ರೋಸ್ ಹಾಲು"),
  JU("Cold Coffee", "ಕೋಲ್ಡ್ ಕಾಫಿ", "kold kaafi", "cold coffee", "cold coffee|ಕೋಲ್ಡ್ ಕಾಪಿ|iced coffee"),
  JU("Falooda", "ಫಲೂದಾ", "phaloodaa", "falooda", "falooda|faluda|ಫಾಲೂದಾ|royal falooda"),
  JU("Buttermilk", "ಮಜ್ಜಿಗೆ", "majjige", "chaas", "buttermilk|majjige|masala majjige|chaas|ಮಸಾಲ ಮಜ್ಜಿಗೆ|ಮಜ್ಜಿಗಿ", { pop: true }),
  JU("Lassi", "ಲಸ್ಸಿ", "lassi", "lassi", "lassi|sweet lassi|ಸ್ವೀಟ್ ಲಸ್ಸಿ|mango lassi|ಮ್ಯಾಂಗೋ ಲಸ್ಸಿ"),
  JU("Jigarthanda", "ಜಿಗರ್‌ಥಂಡಾ", "jigarthandaa", "jigarthanda", "jigarthanda|jigar thanda|ಜಿಗರ್ ಥಂಡಾ"),

  // ── Tea, soda and more ──
  OT("Tea", "ಟೀ", "tee", "chai", "tea|ಟೀ|chai|ಚಾಯ್|chaha|ಚಹಾ|ಚಹ|tee", { pop: true }),
  OT("Coffee", "ಕಾಫಿ", "kaafi", "coffee", "coffee|ಕಾಫಿ|kaapi|ಕಾಪಿ|filter coffee", { pop: true }),
  OT("Lemon Tea", "ಲೆಮನ್ ಟೀ", "lemon tee", "nimbu chai", "lemon tea|nimbe tea|ನಿಂಬೆ ಟೀ"),
  OT("Masala Soda", "ಮಸಾಲ ಸೋಡಾ", "masaala sodaa", "masala soda", "masala soda|goli soda|ಗೋಲಿ ಸೋಡಾ|ಮಸಾಲೆ ಸೋಡಾ|soda|ಸೋಡಾ", { pop: true, unit: "glass" }),
  OT("Lime Soda", "ನಿಂಬೆ ಸೋಡಾ", "nimbe sodaa", "nimbu soda", "lime soda|lemon soda|nimbu soda|ಲೆಮನ್ ಸೋಡಾ|ನಿಂಬು ಸೋಡಾ", { unit: "glass" }),
  OT("Kulfi", "ಕುಲ್ಫಿ", "kulphi", "kulfi", "kulfi|ಕುಲ್ಫೀ|malai kulfi|matka kulfi", { unit: "piece" }),
  OT("Ice Cream", "ಐಸ್ ಕ್ರೀಮ್", "ice cream", "ice cream", "ice cream|icecream|ಐಸ್‌ಕ್ರೀಮ್|ಐಸ್ಕ್ರೀಮ್|ಐಸ್ ಕ್ರೀಂ|ice cream cup"),
  OT("Water Bottle", "ನೀರಿನ ಬಾಟಲ್", "neerina baatal", "paani bottle", "water bottle|bisleri|ನೀರು ಬಾಟಲ್|mineral water|ವಾಟರ್ ಬಾಟಲ್", { pop: true, unit: "piece" }),
  OT("Cool Drink", "ಕೂಲ್ ಡ್ರಿಂಕ್ಸ್", "cool drinks", "cold drink", "cool drink|cool drinks|soft drink|ಕೂಲ್ ಡ್ರಿಂಕ್|cold drink", { unit: "piece" }),
];
