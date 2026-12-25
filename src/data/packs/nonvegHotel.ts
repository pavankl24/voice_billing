// Non-veg hotel pack: Karnataka military hotels, biryani points, Mangalore-style fish
// hotels and family restaurants. Names as said at the counter: English · Kannada script
// · Kannada in Latin letters · Hindi/common · other names, also as a Kannada speech
// recogniser writes them ("ಚಿಕನ್ ಬಿರಿಯಾನಿ", "ಚಿಕ್ಕನ್ ಬಿರ್ಯಾನಿ", "chicken biriyani").
//
// Same structure as the veg hotel pack: dishes counted in plates / pieces / cups; dishes
// sold as half and full have the sizes "half" and "full" ("ಹಾಫ್ ಚಿಕನ್ ಬಿರಿಯಾನಿ", "ಎರಡು ಫುಲ್
// ಗ್ರಿಲ್"), and the ones many places also sell by the kilo add "per kg" ("ಒಂದು ಕೆಜಿ ಚಿಕನ್
// ಬಿರಿಯಾನಿ", "ಅರ್ಧ ಕೆಜಿ ಕಬಾಬ್"). Kababs go by plate or piece ("ಎರಡು ಪೀಸ್ ಕಬಾಬ್"). Those have
// no countUnit, so their sizes stay the item's variants. Parcel works as in any hotel.
// No prices: every hotel sets its own. `popular` = ticked by default.
import { packSection } from "./make";
import type { PackItem } from "./index";

const section = packSection("nv");
const BR = section("Biryani and rice", { unit: "plate" });
const CS = section("Chicken starters", { unit: "plate" });
const CG = section("Chicken gravies", { unit: "plate" });
const MT = section("Mutton", { unit: "plate" });
const FS = section("Fish and seafood", { unit: "plate" });
const EG = section("Egg", { unit: "plate" });
const TD = section("Kababs and tandoor", { unit: "plate" });
const RB = section("Breads and parotta", { unit: "piece" });
const ML = section("Meals", { unit: "plate" });
const CH = section("Chinese", { hf: true });
const SP = section("Soups", { unit: "cup" });
const BV = section("Beverages", { unit: "glass" });
const SW = section("Sweets", { unit: "cup" });

const HF = { hf: true };
const HF_KG = { hf: true, sizes: "per kg" };
const PLATE_PIECE_KG = { sizes: "1 plate|1 piece|per kg", def: "1 plate" };
const PLATE_PIECE = { sizes: "1 plate|1 piece", def: "1 plate" };
const PIECE = { unit: "piece" as const };

export const NONVEG_HOTEL_PACK: PackItem[] = [
  // ── Biryani and rice ──
  BR("Chicken Biryani", "ಚಿಕನ್ ಬಿರಿಯಾನಿ", "chikan biriyaani", "chicken biryani",
    "chicken biryani|chicken biriyani|ಚಿಕನ್ ಬಿರ್ಯಾನಿ|ಚಿಕ್ಕನ್ ಬಿರಿಯಾನಿ|chikken biryani|ಕೋಳಿ ಬಿರಿಯಾನಿ|koli biryani", { ...HF_KG, pop: true }),
  BR("Mutton Biryani", "ಮಟನ್ ಬಿರಿಯಾನಿ", "matan biriyaani", "mutton biryani",
    "mutton biryani|mutton biriyani|ಮಟನ್ ಬಿರ್ಯಾನಿ|ಮಟ್ಟನ್ ಬಿರಿಯಾನಿ|kuri biryani|ಕುರಿ ಬಿರಿಯಾನಿ|ಮಾಂಸದ ಬಿರಿಯಾನಿ", { ...HF_KG, pop: true }),
  BR("Donne Biryani", "ದೊನ್ನೆ ಬಿರಿಯಾನಿ", "donne biriyaani", "donne biryani",
    "donne biryani|donne biriyani|ದೊನ್ನೆ ಬಿರ್ಯಾನಿ|chicken donne biryani|ಚಿಕನ್ ದೊನ್ನೆ ಬಿರಿಯಾನಿ|military biryani|ಮಿಲಿಟರಿ ಬಿರಿಯಾನಿ", { ...HF_KG, pop: true }),
  BR("Mutton Donne Biryani", "ಮಟನ್ ದೊನ್ನೆ ಬಿರಿಯಾನಿ", "matan donne biriyaani", "mutton donne biryani", "mutton donne biryani|mutton donne biriyani|ಮಟನ್ ದೊನ್ನೆ ಬಿರ್ಯಾನಿ", HF_KG),
  BR("Egg Biryani", "ಎಗ್ ಬಿರಿಯಾನಿ", "eg biriyaani", "anda biryani",
    "egg biryani|egg biriyani|ಎಗ್ ಬಿರ್ಯಾನಿ|ಮೊಟ್ಟೆ ಬಿರಿಯಾನಿ|motte biryani|anda biryani", { ...HF, pop: true }),
  BR("Fish Biryani", "ಫಿಶ್ ಬಿರಿಯಾನಿ", "fish biriyaani", "machli biryani", "fish biryani|fish biriyani|ಮೀನು ಬಿರಿಯಾನಿ|meenu biryani|ಫಿಶ್ ಬಿರ್ಯಾನಿ", HF),
  BR("Prawns Biryani", "ಪ್ರಾನ್ಸ್ ಬಿರಿಯಾನಿ", "praans biriyaani", "jhinga biryani", "prawns biryani|prawn biryani|ಸಿಗಡಿ ಬಿರಿಯಾನಿ|sigadi biryani|ಪ್ರಾನ್ ಬಿರಿಯಾನಿ", HF),
  BR("Hyderabadi Chicken Biryani", "ಹೈದರಾಬಾದಿ ಬಿರಿಯಾನಿ", "haidaraabaadi biriyaani", "hyderabadi biryani",
    "hyderabadi biryani|hyderabad biryani|ಹೈದ್ರಾಬಾದಿ ಬಿರಿಯಾನಿ|dum biryani|ದಮ್ ಬಿರಿಯಾನಿ|chicken dum biryani", HF_KG),
  BR("Ambur Biryani", "ಆಂಬೂರ್ ಬಿರಿಯಾನಿ", "aamboor biriyaani", "ambur biryani", "ambur biryani|ambur biriyani|ಅಂಬೂರ್ ಬಿರಿಯಾನಿ", HF_KG),
  BR("Kheema Biryani", "ಖೀಮಾ ಬಿರಿಯಾನಿ", "kheemaa biriyaani", "keema biryani", "keema biryani|kheema biryani|ಕೀಮಾ ಬಿರಿಯಾನಿ", HF),
  BR("Chicken Pulao", "ಚಿಕನ್ ಪಲಾವ್", "chikan palaav", "chicken pulao", "chicken pulao|chicken palav|ಚಿಕನ್ ಪುಲಾವ್|chicken pulav", HF),
  BR("Mutton Pulao", "ಮಟನ್ ಪಲಾವ್", "matan palaav", "mutton pulao", "mutton pulao|mutton palav|ಮಟನ್ ಪುಲಾವ್|mutton pulav", HF),
  BR("Biryani Rice", "ಬಿರಿಯಾನಿ ರೈಸ್", "biriyaani rais", "biryani chawal", "biryani rice|kuska|ಕುಸ್ಕಾ|bagara rice|ಬಗಾರ ರೈಸ್|plain biryani|ಖಾಲಿ ಬಿರಿಯಾನಿ|khali biryani", { ...HF, pop: true }),
  BR("Ghee Rice", "ತುಪ್ಪದ ಅನ್ನ", "tuppada anna", "ghee rice", "ghee rice|ಘೀ ರೈಸ್|tuppa anna|nei choru"),
  BR("Jeera Rice", "ಜೀರಾ ರೈಸ್", "jeeraa rais", "jeera rice", "jeera rice|ಜೀರಿಗೆ ಅನ್ನ|jeera rice plate"),
  BR("Plain Rice", "ಬಿಳಿ ಅನ್ನ", "bili anna", "sada chawal", "plain rice|white rice|ಪ್ಲೇನ್ ರೈಸ್|extra rice|ಎಕ್ಸ್ಟ್ರಾ ರೈಸ್|rice plate", { pop: true }),

  // ── Chicken starters ──
  CS("Chicken Kabab", "ಚಿಕನ್ ಕಬಾಬ್", "chikan kabaab", "chicken kebab",
    "chicken kabab|kabab|ಕಬಾಬ್|chicken kebab|ಚಿಕನ್ ಕಬಾಬ್ಬು|kebab|ಕಬಾಬು|kabaab", { ...PLATE_PIECE_KG, pop: true }),
  CS("Chicken 65", "ಚಿಕನ್ 65", "chikan sixty five", "chicken 65", "chicken 65|chicken sixty five|ಚಿಕನ್ ಸಿಕ್ಸ್ಟಿ ಫೈವ್", { pop: true }),
  CS("Chilli Chicken", "ಚಿಲ್ಲಿ ಚಿಕನ್", "chilli chikan", "chilli chicken", "chilli chicken|chili chicken|ಚಿಲ್ಲಿ ಚಿಕ್ಕನ್|chilly chicken|dry chilli chicken", { ...HF, pop: true }),
  CS("Pepper Chicken", "ಪೆಪ್ಪರ್ ಚಿಕನ್", "pepper chikan", "kali mirch chicken", "pepper chicken|ಮೆಣಸು ಚಿಕನ್|pepper chicken dry|chicken pepper fry|ಪೆಪ್ಪರ್ ಚಿಕನ್ ಡ್ರೈ", { pop: true }),
  CS("Chicken Lollipop", "ಚಿಕನ್ ಲಾಲಿಪಾಪ್", "chikan laalipaap", "chicken lollipop", "chicken lollipop|lollipop|ಲಾಲಿಪಾಪ್|ಲಾಲಿಪಪ್|lolly pop", { ...PLATE_PIECE, pop: true }),
  CS("Chicken Manchurian", "ಚಿಕನ್ ಮಂಚೂರಿ", "chikan manchoori", "chicken manchurian", "chicken manchurian|chicken manchuri|ಚಿಕನ್ ಮಂಚೂರಿಯನ್", HF),
  CS("Chicken Sukka", "ಚಿಕನ್ ಸುಕ್ಕ", "chikan sukka", "chicken sukka", "chicken sukka|chicken sukha|ಕೋಳಿ ಸುಕ್ಕ|koli sukka|chicken dry", { pop: true }),
  CS("Chicken Ghee Roast", "ಚಿಕನ್ ಘೀ ರೋಸ್ಟ್", "chikan ghee roast", "chicken ghee roast", "chicken ghee roast|ghee roast chicken|ಕೋಳಿ ತುಪ್ಪ ರೋಸ್ಟ್|mangalore ghee roast"),
  CS("Chicken Chops", "ಚಿಕನ್ ಚಾಪ್ಸ್", "chikan chaaps", "chicken chops", "chicken chops|chicken chaps|ಚಿಕನ್ ಚಾಪ್ಸು|ಚಿಕನ್ ಚಾಪ್ಸ"),
  CS("Chicken Fry", "ಚಿಕನ್ ಫ್ರೈ", "chikan frai", "chicken fry", "chicken fry|ಕೋಳಿ ಫ್ರೈ|koli fry|ಚಿಕನ್ ಪ್ರೈ|fried chicken", { pop: true }),
  CS("Chicken Leg Piece", "ಚಿಕನ್ ಲೆಗ್ ಪೀಸ್", "chikan leg piece", "chicken leg", "leg piece|chicken leg|ಲೆಗ್ ಪೀಸ್|leg piece fry|ಲೆಗ್ಪೀಸ್", PIECE),
  CS("Chicken Wings", "ಚಿಕನ್ ವಿಂಗ್ಸ್", "chikan wings", "chicken wings", "chicken wings|wings|ವಿಂಗ್ಸ್|chicken wing"),
  CS("Chicken Liver Fry", "ಚಿಕನ್ ಲಿವರ್ ಫ್ರೈ", "chikan liver frai", "kaleji fry", "liver fry|chicken liver|ಲಿವರ್ ಫ್ರೈ|kaleji|ಕಲೇಜಿ|chicken kaleji"),
  CS("Chicken Gizzard Fry", "ಚಿಕನ್ ಗಿಜಾರ್ಡ್ ಫ್ರೈ", "chikan gizzard frai", "pota fry", "gizzard fry|chicken gizzard|pota|ಪೋಟ ಫ್ರೈ|gijjard"),
  CS("Chicken Popcorn", "ಚಿಕನ್ ಪಾಪ್‌ಕಾರ್ನ್", "chikan popcorn", "chicken popcorn", "chicken popcorn|popcorn chicken|ಚಿಕನ್ ಪಾಪ್ ಕಾರ್ನ್"),
  CS("Dragon Chicken", "ಡ್ರ್ಯಾಗನ್ ಚಿಕನ್", "dragon chikan", "dragon chicken", "dragon chicken|ಡ್ರಾಗನ್ ಚಿಕನ್"),
  CS("Lemon Chicken", "ಲೆಮನ್ ಚಿಕನ್", "lemon chikan", "lemon chicken", "lemon chicken|ನಿಂಬೆ ಚಿಕನ್|chicken lemon"),
  CS("Garlic Chicken", "ಗಾರ್ಲಿಕ್ ಚಿಕನ್", "garlic chikan", "lahsuni chicken", "garlic chicken|ಬೆಳ್ಳುಳ್ಳಿ ಚಿಕನ್|chicken garlic"),
  CS("Chicken Pakoda", "ಚಿಕನ್ ಪಕೋಡ", "chikan pakoda", "chicken pakora", "chicken pakoda|chicken pakora|ಚಿಕನ್ ಪಕೋಡಾ"),
  CS("Andhra Chicken Fry", "ಆಂಧ್ರ ಚಿಕನ್ ಫ್ರೈ", "aandhra chikan frai", "andhra chicken", "andhra chicken|andhra chicken fry|ಆಂಧ್ರ ಚಿಕನ್"),

  // ── Chicken gravies ──
  CG("Chicken Curry", "ಚಿಕನ್ ಕರಿ", "chikan kari", "chicken curry", "chicken curry|ಕೋಳಿ ಸಾರು|koli saaru|chicken saaru|ಚಿಕನ್ ಸಾರು|ಚಿಕನ್ ಕರ್ರಿ|chicken gravy", { pop: true }),
  CG("Nati Koli Saaru", "ನಾಟಿ ಕೋಳಿ ಸಾರು", "naati koli saaru", "desi chicken curry", "nati koli saaru|nati chicken|ನಾಟಿ ಕೋಳಿ|naati koli|country chicken curry|nati koli curry|ನಾಟಿ ಚಿಕನ್", { pop: true }),
  CG("Butter Chicken", "ಬಟರ್ ಚಿಕನ್", "butter chikan", "murgh makhani", "butter chicken|ಬಟರ್ ಚಿಕ್ಕನ್|murgh makhani|chicken butter masala", { pop: true }),
  CG("Chicken Masala", "ಚಿಕನ್ ಮಸಾಲ", "chikan masaala", "chicken masala", "chicken masala|ಚಿಕನ್ ಮಸಾಲಾ|chicken masale|ಕೋಳಿ ಮಸಾಲೆ", { pop: true }),
  CG("Kadai Chicken", "ಕಡಾಯಿ ಚಿಕನ್", "kadaayi chikan", "kadai chicken", "kadai chicken|kadhai chicken|ಕಡಾಯ್ ಚಿಕನ್|karahi chicken"),
  CG("Chicken Chettinad", "ಚಿಕನ್ ಚೆಟ್ಟಿನಾಡ್", "chikan chettinaad", "chettinad chicken", "chicken chettinad|chettinad chicken|ಚೆಟ್ಟಿನಾಡ್ ಚಿಕನ್"),
  CG("Chicken Tikka Masala", "ಚಿಕನ್ ಟಿಕ್ಕಾ ಮಸಾಲ", "chikan tikkaa masaala", "chicken tikka masala", "chicken tikka masala|tikka masala|ಟಿಕ್ಕಾ ಮಸಾಲಾ"),
  CG("Chicken Kolhapuri", "ಚಿಕನ್ ಕೊಲ್ಹಾಪುರಿ", "chikan kolhaapuri", "chicken kolhapuri", "chicken kolhapuri|kolhapuri chicken|ಕೊಲ್ಲಾಪುರಿ ಚಿಕನ್"),
  CG("Chicken Kurma", "ಚಿಕನ್ ಕುರ್ಮಾ", "chikan kurmaa", "chicken korma", "chicken kurma|chicken korma|ಚಿಕನ್ ಕೂರ್ಮ"),
  CG("Chicken Hyderabadi", "ಚಿಕನ್ ಹೈದರಾಬಾದಿ", "chikan haidaraabaadi", "chicken hyderabadi", "chicken hyderabadi|hyderabadi chicken"),
  CG("Chicken Saagwala", "ಚಿಕನ್ ಪಾಲಕ್", "chikan paalak", "palak chicken", "palak chicken|chicken palak|chicken saagwala"),
  CG("Kori Gassi", "ಕೋರಿ ಗಸಿ", "kori gasi", "mangalorean chicken curry", "kori gassi|kori gasi|ಕೋಳಿ ಗಸಿ"),
  CG("Chicken Kheema", "ಚಿಕನ್ ಖೀಮಾ", "chikan kheemaa", "chicken keema", "chicken keema|chicken kheema|ಚಿಕನ್ ಕೀಮಾ"),
  CG("Chicken Handi", "ಚಿಕನ್ ಹಂಡಿ", "chikan handi", "chicken handi", "chicken handi|handi chicken|ಹಂಡಿ ಚಿಕನ್", HF),

  // ── Mutton ──
  MT("Mutton Curry", "ಮಟನ್ ಕರಿ", "matan kari", "mutton curry", "mutton curry|mutton saaru|ಮಟನ್ ಸಾರು|ಕುರಿ ಸಾರು|kuri saaru|mamsada saaru|ಮಾಂಸದ ಸಾರು", { pop: true }),
  MT("Mutton Pepper Fry", "ಮಟನ್ ಪೆಪ್ಪರ್ ಫ್ರೈ", "matan pepper frai", "mutton kali mirch", "mutton pepper fry|pepper mutton|ಮಟನ್ ಪೆಪ್ಪರ್|ಮೆಣಸು ಮಟನ್", { pop: true }),
  MT("Mutton Sukka", "ಮಟನ್ ಸುಕ್ಕ", "matan sukka", "mutton sukha", "mutton sukka|mutton sukha|ಮಟನ್ ಸುಕ್ಕಾ|mutton dry|kuri sukka", { pop: true }),
  MT("Mutton Chops", "ಮಟನ್ ಚಾಪ್ಸ್", "matan chaaps", "mutton chops", "mutton chops|mutton chaps|ಮಟನ್ ಚಾಪ್ಸು|ಚಾಪ್ಸ್|chops", { pop: true }),
  MT("Mutton Fry", "ಮಟನ್ ಫ್ರೈ", "matan frai", "mutton fry", "mutton fry|ಕುರಿ ಫ್ರೈ|ಮಟನ್ ಪ್ರೈ|mamsa fry"),
  MT("Mutton Kheema", "ಮಟನ್ ಖೀಮಾ", "matan kheemaa", "keema", "keema|kheema|ಖೀಮಾ|ಕೀಮಾ|mutton keema|kheema fry|ಖೀಮ"),
  MT("Kheema Balls", "ಖೀಮಾ ಉಂಡೆ", "kheemaa unde", "kofta", "kheema balls|keema balls|kheema unde|ಕೀಮಾ ಉಂಡೆ|mutton kofta|kola urundai"),
  MT("Boti Fry", "ಬೋಟಿ ಫ್ರೈ", "boti frai", "boti fry", "boti|ಬೋಟಿ|boti fry|ಬೋಟಿ ಗೊಜ್ಜು|boti curry|ಬೋಟಿ ಸಾರು"),
  MT("Thale Mamsa", "ತಲೆ ಮಾಂಸ", "tale maamsa", "siri gosht", "thale mamsa|tale mamsa|ತಲೆಮಾಂಸ|head meat|siri|thalakari|ತಲೆ ಮಾಂಸ ಫ್ರೈ"),
  MT("Mutton Liver Fry", "ಮಟನ್ ಲಿವರ್ ಫ್ರೈ", "matan liver frai", "mutton kaleji", "mutton liver|mutton kaleji|ಮಟನ್ ಲಿವರ್|liver curry|ಈರಲು ಫ್ರೈ|eeralu fry"),
  MT("Brain Fry", "ಬ್ರೈನ್ ಫ್ರೈ", "brain frai", "bheja fry", "brain fry|bheja fry|ಭೇಜಾ ಫ್ರೈ|mutton brain|ಮೆದುಳು ಫ್ರೈ|medulu fry"),
  MT("Paya", "ಪಾಯ", "paaya", "paya", "paya|ಪಾಯಾ|paya soup|leg soup|kaal soup|ಕಾಲ್ ಸೂಪ್|aatukal paya|trotters", { unit: "cup" }),
  MT("Mutton Rogan Josh", "ಮಟನ್ ರೋಗನ್ ಜೋಶ್", "matan rogan josh", "rogan josh", "rogan josh|mutton rogan josh|ರೋಗನ್ ಜೋಶ್"),
  MT("Mutton Masala", "ಮಟನ್ ಮಸಾಲ", "matan masaala", "mutton masala", "mutton masala|ಮಟನ್ ಮಸಾಲಾ|kuri masale|ಕುರಿ ಮಸಾಲೆ"),
  MT("Mutton Ghee Roast", "ಮಟನ್ ಘೀ ರೋಸ್ಟ್", "matan ghee roast", "mutton ghee roast", "mutton ghee roast|ghee roast mutton"),
  MT("Mutton Biryani Gravy", "ಮಟನ್ ಗ್ರೇವಿ", "matan grevi", "mutton gravy", "mutton grevi|ಮಟನ್ ಗ್ರೇವಿ|extra gravy mutton"),
  MT("Mutton Kurma", "ಮಟನ್ ಕುರ್ಮಾ", "matan kurmaa", "mutton korma", "mutton kurma|mutton korma"),

  // ── Fish and seafood ──
  FS("Fish Fry", "ಮೀನು ಫ್ರೈ", "meenu frai", "machli fry", "fish fry|ಫಿಶ್ ಫ್ರೈ|meen fry|ಮೀನ್ ಫ್ರೈ|fish|ಮೀನು|meenu|fried fish|ಫಿಶ್", { pop: true, unit: "piece" }),
  FS("Fish Curry", "ಮೀನು ಸಾರು", "meenu saaru", "machli curry", "fish curry|meenu saaru|ಫಿಶ್ ಕರಿ|meen saaru|ಮೀನ್ ಸಾರು|meen gassi|fish gravy", { pop: true }),
  FS("Bangude Fry", "ಬಂಗುಡೆ ಫ್ರೈ", "bangude frai", "bangda fry", "bangude|ಬಂಗುಡೆ|mackerel|bangda|mackerel fry|bangude fry|ಬಂಗುಡೆ ಮೀನು", { pop: true, unit: "piece" }),
  FS("Anjal Fry", "ಅಂಜಲ್ ಫ್ರೈ", "anjal frai", "surmai fry", "anjal|ಅಂಜಲ್|seer fish|surmai|anjal fry|kingfish fry|ಅಂಜಲ್ ಮೀನು", { pop: true, unit: "piece" }),
  FS("Pomfret Fry", "ಮಾಂಜಿ ಫ್ರೈ", "maanji frai", "paplet fry", "pomfret|pomfret fry|manji|ಮಾಂಜಿ|paplet|ಪಾಂಫ್ರೆಟ್|ಮಾಂಜಿ ಮೀನು", { unit: "piece" }),
  FS("Kane Fry", "ಕಾಣೆ ಫ್ರೈ", "kaane frai", "ladyfish fry", "kane|ಕಾಣೆ|lady fish|kane fry|kane rava fry|ಕಾಣೆ ಮೀನು", { unit: "piece" }),
  FS("Sardine Fry", "ಬೂತಾಯಿ ಫ್ರೈ", "bootaayi frai", "mathi fry", "bhoothai|ಬೂತಾಯಿ|sardine|tarle|ತಾರ್ಲೆ|mathi|sardine fry", { unit: "piece" }),
  FS("Fish Tawa Fry", "ಫಿಶ್ ತವಾ ಫ್ರೈ", "fish tavaa frai", "fish tawa fry", "tawa fry|fish tawa fry|ತವಾ ಫ್ರೈ|rava fry|fish rava fry|ರವಾ ಫ್ರೈ", { unit: "piece" }),
  FS("Prawns Fry", "ಸಿಗಡಿ ಫ್ರೈ", "sigadi frai", "jhinga fry", "prawns fry|prawn fry|sigadi|ಸಿಗಡಿ|ಪ್ರಾನ್ಸ್ ಫ್ರೈ|prawns|ಪ್ರಾನ್ಸ್|yetti|ಏಡಿ ಸಿಗಡಿ", { pop: true }),
  FS("Prawns Ghee Roast", "ಸಿಗಡಿ ಘೀ ರೋಸ್ಟ್", "sigadi ghee roast", "prawns ghee roast", "prawns ghee roast|prawn ghee roast|ಪ್ರಾನ್ಸ್ ಘೀ ರೋಸ್ಟ್"),
  FS("Prawns Masala", "ಸಿಗಡಿ ಮಸಾಲ", "sigadi masaala", "prawns masala", "prawns masala|prawn curry|sigadi saaru|ಸಿಗಡಿ ಸಾರು|ಪ್ರಾನ್ಸ್ ಮಸಾಲಾ"),
  FS("Crab Masala", "ಏಡಿ ಮಸಾಲ", "eedi masaala", "kekda masala", "crab|ಏಡಿ|edi|crab masala|crab curry|ಏಡಿ ಸಾರು|kekda"),
  FS("Squid Fry", "ಬೊಂಡಾಸ್ ಫ್ರೈ", "bondaas frai", "squid fry", "squid|bondas|ಬೊಂಡಾಸ್|calamari|squid fry|kane bondas"),
  FS("Chilli Fish", "ಚಿಲ್ಲಿ ಫಿಶ್", "chilli fish", "chilli fish", "chilli fish|chili fish|ಚಿಲ್ಲಿ ಮೀನು"),
  FS("Fish Thali", "ಫಿಶ್ ಥಾಲಿ", "fish thaali", "fish thali", "fish thali|fish meals|ಮೀನು ಊಟ|meen oota|ಫಿಶ್ ಮೀಲ್ಸ್|fish oota|fish curry meals|ಫಿಶ್ ಕರಿ ಮೀಲ್ಸ್", { pop: true }),
  FS("Clams Sukka", "ಮರುವಾಯಿ ಸುಕ್ಕ", "maruvaayi sukka", "teesryo", "clams|maruvai|ಮರುವಾಯಿ|clams sukka|teesryo"),

  // ── Egg ──
  EG("Omelette", "ಆಮ್ಲೆಟ್", "aamlet", "omelette", "omelette|omlet|ಆಮ್ಲೆಟ್ಟು|omelet|ಆಮ್ಲೇಟ್|masala omelette|ಮಸಾಲ ಆಮ್ಲೆಟ್|aamlet", { pop: true }),
  EG("Double Omelette", "ಡಬಲ್ ಆಮ್ಲೆಟ್", "dabal aamlet", "double omelette", "double omelette|double omlet|ಡಬ್ಬಲ್ ಆಮ್ಲೆಟ್"),
  EG("Boiled Egg", "ಬೇಯಿಸಿದ ಮೊಟ್ಟೆ", "beeyisida motte", "ubla anda", "boiled egg|egg|ಮೊಟ್ಟೆ|motte|ಎಗ್|anda|ಬಾಯಿಲ್ಡ್ ಎಗ್|boiled motte|ಮೊಟ್ಟಿ", { pop: true, unit: "piece" }),
  EG("Egg Curry", "ಎಗ್ ಕರಿ", "eg kari", "anda curry", "egg curry|motte saaru|ಮೊಟ್ಟೆ ಸಾರು|anda curry|egg gravy|ಎಗ್ ಕರ್ರಿ", { pop: true }),
  EG("Egg Masala", "ಎಗ್ ಮಸಾಲ", "eg masaala", "anda masala", "egg masala|ಎಗ್ ಮಸಾಲಾ|motte masale|ಮೊಟ್ಟೆ ಮಸಾಲೆ"),
  EG("Egg Bhurji", "ಎಗ್ ಬುರ್ಜಿ", "eg burji", "anda bhurji", "egg bhurji|egg burji|ಎಗ್ ಭುರ್ಜಿ|motte palya|ಮೊಟ್ಟೆ ಪಲ್ಯ|scrambled egg", { pop: true }),
  EG("Egg Fry", "ಎಗ್ ಫ್ರೈ", "eg frai", "anda fry", "egg fry|fried egg|ಮೊಟ್ಟೆ ಫ್ರೈ|half boil|ಹಾಫ್ ಬಾಯಿಲ್|bull eye|egg half fry", { unit: "piece" }),
  EG("Egg Chilli", "ಎಗ್ ಚಿಲ್ಲಿ", "eg chilli", "egg chilli", "egg chilli|chilli egg|ಚಿಲ್ಲಿ ಎಗ್"),
  EG("Egg Kheema", "ಎಗ್ ಖೀಮಾ", "eg kheemaa", "egg keema", "egg keema|egg kheema|ಎಗ್ ಕೀಮಾ"),
  EG("Egg Bonda", "ಎಗ್ ಬೋಂಡಾ", "eg bondaa", "egg pakora", "egg bonda|ಮೊಟ್ಟೆ ಬೋಂಡಾ|egg bajji|ಎಗ್ ಬಜ್ಜಿ", PIECE),

  // ── Kababs and tandoor ──
  TD("Tandoori Chicken", "ತಂದೂರಿ ಚಿಕನ್", "tandoori chikan", "tandoori murgh", "tandoori chicken|tandoori|ತಂದೂರಿ|ತಂದೂರಿ ಚಿಕ್ಕನ್|tandoor chicken", { ...HF, pop: true }),
  TD("Grill Chicken", "ಗ್ರಿಲ್ ಚಿಕನ್", "gril chikan", "grilled chicken", "grill chicken|grilled chicken|grill|ಗ್ರಿಲ್|ಗ್ರಿಲ್ಲ್ ಚಿಕನ್|al faham|ಅಲ್ ಫಹಮ್|alfaham", { ...HF, pop: true }),
  TD("Chicken Tikka", "ಚಿಕನ್ ಟಿಕ್ಕಾ", "chikan tikkaa", "chicken tikka", "chicken tikka|tikka|ಟಿಕ್ಕಾ|chicken tikka kabab|ಚಿಕನ್ ಟಿಕ್ಕ", { pop: true }),
  TD("Malai Tikka", "ಮಲಾಯಿ ಟಿಕ್ಕಾ", "malaayi tikkaa", "murgh malai tikka", "malai tikka|chicken malai tikka|ಮಲೈ ಟಿಕ್ಕಾ|malai kabab"),
  TD("Hariyali Kabab", "ಹರಿಯಾಲಿ ಕಬಾಬ್", "hariyaali kabaab", "hariyali kebab", "hariyali kabab|hariyali tikka|green kabab"),
  TD("Seekh Kabab", "ಸೀಖ್ ಕಬಾಬ್", "seekh kabaab", "seekh kebab", "seekh kabab|sheek kabab|seek kabab|ಶೀಕ್ ಕಬಾಬ್", PLATE_PIECE),
  TD("Reshmi Kabab", "ರೇಷ್ಮಿ ಕಬಾಬ್", "reeshmi kabaab", "reshmi kebab", "reshmi kabab|reshmi kebab"),
  TD("Mutton Kabab", "ಮಟನ್ ಕಬಾಬ್", "matan kabaab", "mutton kebab", "mutton kabab|mutton kebab|ಮಟನ್ ಕಬಾಬು", PLATE_PIECE_KG),
  TD("Fish Kabab", "ಫಿಶ್ ಕಬಾಬ್", "fish kabaab", "fish kebab", "fish kabab|fish kebab|ಮೀನು ಕಬಾಬ್", PLATE_PIECE_KG),
  TD("Tangdi Kabab", "ತಂಗ್ಡಿ ಕಬಾಬ್", "tangdi kabaab", "tangdi kebab", "tangdi kabab|tangdi|ತಂಗಡಿ ಕಬಾಬ್|leg kabab", PLATE_PIECE),
  TD("Shawarma Plate", "ಶವರ್ಮಾ ಪ್ಲೇಟ್", "shavarmaa plate", "shawarma plate", "shawarma plate|plate shawarma|ಶವರ್ಮ ಪ್ಲೇಟ್|arabic shawarma plate"),
  TD("Chicken Shawarma", "ಚಿಕನ್ ಶವರ್ಮಾ", "chikan shavarmaa", "chicken shawarma", "chicken shawarma|shawarma|ಶವರ್ಮ|ಶವರ್ಮಾ|shawarma roll|ಶವರ್ಮಾ ರೋಲ್", { ...PIECE, pop: true }),

  // ── Breads and parotta ──
  RB("Parotta", "ಪರೋಟ", "parota", "parotha", "parotta|parota|porotta|ಪರೋಟಾ|ಪರೊಟ|barota|ಬರೋಟ|kerala parotta|ಕೇರಳ ಪರೋಟ|malabar parotta|layer parotta", { pop: true }),
  RB("Chapati", "ಚಪಾತಿ", "chapaati", "roti", "chapati|chapathi|ಚಪಾತಿ|roti|ರೋಟಿ|phulka|ಫುಲ್ಕ|chappati", { pop: true }),
  RB("Butter Naan", "ಬಟರ್ ನಾನ್", "butter naan", "butter naan", "butter naan|naan|ನಾನ್|butter nan|ಬಟರ್ ನಾನ", { pop: true }),
  RB("Garlic Naan", "ಗಾರ್ಲಿಕ್ ನಾನ್", "garlic naan", "garlic naan", "garlic naan|garlic nan|ಗಾರ್ಲಿಕ್ ನಾನ"),
  RB("Tandoori Roti", "ತಂದೂರಿ ರೋಟಿ", "tandoori roti", "tandoori roti", "tandoori roti|tandoor roti|ತಂದೂರಿ ರೊಟ್ಟಿ|butter roti|ಬಟರ್ ರೋಟಿ"),
  RB("Rumali Roti", "ರುಮಾಲಿ ರೋಟಿ", "rumaali roti", "rumali roti", "rumali roti|roomali roti|ರೂಮಾಲಿ ರೋಟಿ|rumali"),
  RB("Kothu Parotta", "ಕೊತ್ತು ಪರೋಟ", "kottu parota", "kothu parotta", "kothu parotta|kottu parotta|chicken kothu parotta|egg kothu parotta|ಕೊತ್ತು ಪರೋಟಾ", { unit: "plate" }),
  RB("Ceylon Parotta", "ಸಿಲೋನ್ ಪರೋಟ", "silon parota", "ceylon parotta", "ceylon parotta|egg parotta|ಎಗ್ ಪರೋಟ|chicken ceylon parotta"),
  RB("Neer Dosa", "ನೀರ್ ದೋಸೆ", "neer dose", "neer dosa", "neer dosa|ನೀರು ದೋಸೆ|neeru dose|ನೀರ್ ದೋಸಾ", { unit: "plate" }),
  RB("Kori Rotti", "ಕೋರಿ ರೊಟ್ಟಿ", "kori rotti", "rice wafer", "kori rotti wafer|ಕೋರಿ ರೊಟ್ಟಿ ಒಣ", { unit: "plate" }),
  RB("Ragi Mudde", "ರಾಗಿ ಮುದ್ದೆ", "raagi mudde", "ragi ball", "mudde|ಮುದ್ದೆ|ragi mudde|ragi ball|ರಾಗಿ ಮುದ್ದೆ ಸಾರು", { pop: true }),
  RB("Appam", "ಅಪ್ಪಂ", "appam", "appam", "appam|ಆಪ್ಪಂ|vellayappam|palappam|ಅಪ್ಪ"),
  RB("Idiyappam", "ಒತ್ತು ಶಾವಿಗೆ", "ottu shaavige", "idiyappam", "idiyappam|string hoppers|ottu shavige|ಇಡಿಯಪ್ಪಂ", { unit: "plate" }),
  RB("Jolada Rotti", "ಜೋಳದ ರೊಟ್ಟಿ", "joolada rotti", "jowar roti", "jolada rotti|jowar roti|ಜೋಳದ ರೋಟಿ|jolad rotti"),

  // ── Meals ──
  ML("Chicken Meals", "ಚಿಕನ್ ಊಟ", "chikan oota", "chicken thali", "chicken meals|chicken oota|ಚಿಕನ್ ಮೀಲ್ಸ್|chicken thali|koli oota|ಕೋಳಿ ಊಟ", { pop: true }),
  ML("Mutton Meals", "ಮಟನ್ ಊಟ", "matan oota", "mutton thali", "mutton meals|mutton oota|ಮಟನ್ ಮೀಲ್ಸ್|mutton thali|ಮಾಂಸದ ಊಟ", { pop: true }),
  ML("Non Veg Meals", "ನಾನ್ ವೆಜ್ ಊಟ", "naan veg oota", "non veg thali", "non veg meals|nonveg meals|ನಾನ್ವೆಜ್ ಮೀಲ್ಸ್|military meals|ಮಿಲಿಟರಿ ಊಟ|non veg thali"),
  ML("Egg Meals", "ಎಗ್ ಊಟ", "eg oota", "egg thali", "egg meals|egg oota|ಎಗ್ ಮೀಲ್ಸ್|motte oota"),
  ML("Mudde Oota", "ಮುದ್ದೆ ಊಟ", "mudde oota", "ragi ball meals", "mudde oota|mudde meals|ಮುದ್ದೆ ಮೀಲ್ಸ್|mudde koli saaru|ಮುದ್ದೆ ನಾಟಿ ಕೋಳಿ"),
  ML("Veg Meals", "ವೆಜ್ ಊಟ", "veg oota", "veg thali", "veg meals|veg oota|ವೆಜ್ ಮೀಲ್ಸ್|meals|ಮೀಲ್ಸ್|oota|ಊಟ", HF),
  ML("Dal Fry", "ದಾಲ್ ಫ್ರೈ", "daal frai", "dal fry", "dal fry|daal fry|ದಾಲ್|dal|ದಾಲ್ ತಡ್ಕಾ|dal tadka"),
  ML("Curd Rice", "ಮೊಸರನ್ನ", "mosaranna", "dahi chawal", "curd rice|mosaranna|ಮೊಸರು ಅನ್ನ|ಕರ್ಡ್ ರೈಸ್"),
  ML("Rasam", "ಸಾರು", "saaru", "rasam", "rasam|saaru|ತಿಳಿಸಾರು|ರಸಂ", { unit: "cup" }),
  ML("Curd", "ಮೊಸರು", "mosaru", "dahi", "curd|dahi|mosaru|curd cup|ಮೊಸರು ಕಪ್|raita|ರಾಯಿತ", { unit: "cup" }),
  ML("Extra Gravy", "ಗ್ರೇವಿ", "greevi", "gravy", "gravy|extra gravy|ಎಕ್ಸ್ಟ್ರಾ ಗ್ರೇವಿ|shorba|ಶೋರ್ಬಾ|salna|ಸಾಲ್ನಾ", { unit: "cup" }),

  // ── Chinese (half / full) ──
  CH("Chicken Fried Rice", "ಚಿಕನ್ ಫ್ರೈಡ್ ರೈಸ್", "chikan fraid rais", "chicken fried rice", "chicken fried rice|chicken rice|ಚಿಕನ್ ರೈಸ್|ಚಿಕನ್ ಫ್ರೈಡ್ ರೈಸು|chicken fry rice", { pop: true }),
  CH("Egg Fried Rice", "ಎಗ್ ಫ್ರೈಡ್ ರೈಸ್", "eg fraid rais", "egg fried rice", "egg fried rice|egg rice|ಎಗ್ ರೈಸ್|ಎಗ್ ಫ್ರೈಡ್ ರೈಸು|egg fry rice", { pop: true }),
  CH("Mutton Fried Rice", "ಮಟನ್ ಫ್ರೈಡ್ ರೈಸ್", "matan fraid rais", "mutton fried rice", "mutton fried rice|mutton rice|ಮಟನ್ ರೈಸ್"),
  CH("Prawns Fried Rice", "ಪ್ರಾನ್ಸ್ ಫ್ರೈಡ್ ರೈಸ್", "praans fraid rais", "prawns fried rice", "prawns fried rice|prawn fried rice|prawns rice"),
  CH("Mixed Fried Rice", "ಮಿಕ್ಸ್ ಫ್ರೈಡ್ ರೈಸ್", "miks fraid rais", "mixed fried rice", "mixed fried rice|mix fried rice|ಮಿಕ್ಸ್ಡ್ ಫ್ರೈಡ್ ರೈಸ್"),
  CH("Schezwan Chicken Fried Rice", "ಶೇಜ್ವಾನ್ ಚಿಕನ್ ರೈಸ್", "shezvaan chikan rais", "schezwan chicken rice", "schezwan chicken rice|schezwan chicken fried rice|ಶೆಜ್ವಾನ್ ಚಿಕನ್ ರೈಸ್"),
  CH("Chicken Noodles", "ಚಿಕನ್ ನೂಡಲ್ಸ್", "chikan noodals", "chicken noodles", "chicken noodles|chicken hakka noodles|ಚಿಕನ್ ನೂಡಲ್ಸು|chicken chowmein", { pop: true }),
  CH("Egg Noodles", "ಎಗ್ ನೂಡಲ್ಸ್", "eg noodals", "egg noodles", "egg noodles|egg hakka noodles|ಎಗ್ ನೂಡಲ್ಸು"),
  CH("Veg Fried Rice", "ವೆಜ್ ಫ್ರೈಡ್ ರೈಸ್", "veg fraid rais", "veg fried rice", "veg fried rice|veg rice|ವೆಜ್ ರೈಸ್|fried rice|ಫ್ರೈಡ್ ರೈಸ್"),
  CH("Gobi Manchurian", "ಗೋಬಿ ಮಂಚೂರಿ", "gobi manchoori", "gobi manchurian", "gobi manchurian|gobi manchuri|ಗೋಬಿ ಮಂಚೂರಿಯನ್|gobi|ಗೋಬಿ"),

  // ── Soups ──
  SP("Chicken Soup", "ಚಿಕನ್ ಸೂಪ್", "chikan soop", "chicken soup", "chicken soup|ಕೋಳಿ ಸೂಪ್|chicken clear soup|ಚಿಕನ್ ಸೂಪು", { pop: true }),
  SP("Mutton Soup", "ಮಟನ್ ಸೂಪ್", "matan soop", "mutton soup", "mutton soup|ಕುರಿ ಸೂಪ್|mutton bone soup|ಮಟನ್ ಸೂಪು"),
  SP("Chicken Manchow Soup", "ಚಿಕನ್ ಮನ್ಚೌ ಸೂಪ್", "chikan manchow soop", "chicken manchow soup", "chicken manchow soup|manchow soup|ಮನ್ಚೌ ಸೂಪ್"),
  SP("Chicken Hot and Sour Soup", "ಚಿಕನ್ ಹಾಟ್ ಅಂಡ್ ಸೌರ್ ಸೂಪ್", "chikan hot and sour soop", "chicken hot and sour", "chicken hot and sour|hot and sour soup|hot n sour"),
  SP("Rasam Soup", "ರಸಂ ಸೂಪ್", "rasam soop", "rasam soup", "rasam soup|pepper rasam|ಮೆಣಸು ಸಾರು"),

  // ── Beverages ──
  BV("Tea", "ಟೀ", "tee", "chai", "tea|ಟೀ|chai|ಚಾಯ್|chaha|ಚಹಾ", { pop: true, unit: "cup" }),
  BV("Coffee", "ಕಾಫಿ", "kaafi", "coffee", "coffee|ಕಾಫಿ|kaapi|ಕಾಪಿ|filter coffee", { pop: true, unit: "cup" }),
  BV("Lime Soda", "ನಿಂಬೆ ಸೋಡಾ", "nimbe sodaa", "nimbu soda", "lime soda|nimbu soda|soda|ಸೋಡಾ|lemon soda|ಲೆಮನ್ ಸೋಡಾ", { pop: true }),
  BV("Fresh Lime Juice", "ನಿಂಬೆ ಜ್ಯೂಸ್", "nimbe juice", "nimbu pani", "lime juice|lemon juice|nimbe juice|nimbu pani|fresh lime"),
  BV("Buttermilk", "ಮಜ್ಜಿಗೆ", "majjige", "chaas", "buttermilk|majjige|masala majjige|chaas|ಮಸಾಲ ಮಜ್ಜಿಗೆ", { pop: true }),
  BV("Sweet Lassi", "ಲಸ್ಸಿ", "lassi", "lassi", "lassi|sweet lassi|ಸ್ವೀಟ್ ಲಸ್ಸಿ"),
  BV("Cool Drink", "ಕೂಲ್ ಡ್ರಿಂಕ್ಸ್", "cool drinks", "cold drink", "cool drink|cool drinks|soft drink|ಕೂಲ್ ಡ್ರಿಂಕ್|cold drink|pepsi|ಪೆಪ್ಸಿ|coke|ಕೋಕ್|thums up|ಥಮ್ಸ್ ಅಪ್|sprite|ಸ್ಪ್ರೈಟ್", { pop: true, unit: "piece" }),
  BV("Water Bottle", "ನೀರಿನ ಬಾಟಲ್", "neerina baatal", "paani bottle", "water bottle|bisleri|ನೀರು ಬಾಟಲ್|mineral water|ವಾಟರ್ ಬಾಟಲ್", { pop: true, unit: "piece" }),
  BV("Mint Lime", "ಮಿಂಟ್ ಲೈಮ್", "mint laim", "mint lime", "mint lime|pudina juice|mint lemonade|ಪುದೀನ ಜ್ಯೂಸ್"),

  // ── Sweets ──
  SW("Gulab Jamun", "ಜಾಮೂನು", "jaamoonu", "gulab jamun", "gulab jamun|jamoon|ಜಾಮೂನ್|ಗುಲಾಬ್ ಜಾಮೂನ್|jamun", { unit: "piece" }),
  SW("Phirni", "ಫಿರ್ನಿ", "phirni", "phirni", "phirni|firni|ಫಿರನಿ"),
  SW("Double Ka Meetha", "ಡಬಲ್ ಕಾ ಮೀಠಾ", "dabal kaa meetaa", "double ka meetha", "double ka meetha|double ka mitha|bread halwa|ಬ್ರೆಡ್ ಹಲ್ವಾ"),
  SW("Kheer", "ಪಾಯಸ", "paayasa", "kheer", "payasa|kheer|ಖೀರ್|shavige payasa|semiya kheer"),
  SW("Ice Cream", "ಐಸ್ ಕ್ರೀಮ್", "ice cream", "ice cream", "ice cream|icecream|ಐಸ್‌ಕ್ರೀಮ್|ಐಸ್ಕ್ರೀಮ್"),
  SW("Caramel Custard", "ಕ್ಯಾರಮೆಲ್ ಕಸ್ಟರ್ಡ್", "caramel custard", "caramel custard", "caramel custard|custard|ಕಸ್ಟರ್ಡ್|caramel pudding"),
];
