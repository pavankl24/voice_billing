// Common kirana items, used ONLY to suggest names when the shopkeeper adds a new
// item from the + button (the shop's own list is separate). No prices here: every
// shop sets its own. Each entry: English · Kannada script · Kannada in Latin
// letters (how it is said) · Hindi · other names people say · loose or pack sizes.
// To add items, copy a line. Kannada names should be checked by a Kannada reader.

export interface CatalogItem {
  id: string;
  en: string;
  kn: string;
  knLatin: string;
  hi: string;
  aliases: string[];
  type: "loose" | "packed";
  /** loose: sold per kg or litre */
  unit?: "kg" | "litre";
  /** packed: common pack sizes, e.g. "500 g", "1 l", "1 pack" */
  sizes?: string[];
  /** Section of the list ("Rice and grains", "Beverages"…), used by the starter-pack picker */
  category?: string;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const list = (s?: string) => (s ? s.split("|").map((x) => x.trim()).filter(Boolean) : []);

/** Loose item sold by weight (kg) or volume (litre). */
const L = (en: string, kn: string, knLatin: string, hi: string, aliases?: string, unit: "kg" | "litre" = "kg"): CatalogItem => ({
  id: slug(en), en, kn, knLatin, hi, aliases: list(aliases), type: "loose", unit,
});
/** Packed item with its common pack sizes ("500 g|1 kg"). */
const P = (en: string, kn: string, knLatin: string, hi: string, sizes: string, aliases?: string): CatalogItem => ({
  id: slug(en), en, kn, knLatin, hi, aliases: list(aliases), type: "packed", sizes: list(sizes),
});

/**
 * Brand and English names as a phone set to Kannada writes them ("ಕೋಲ್ಗೇಟ್", "ಸರ್ಫ್ ಎಕ್ಸೆಲ್"),
 * by item id. In Latin letters they often sound too different to match ("ಬ್ರಷ್" / "brush").
 */
const SPOKEN: Record<string, string> = {
  rice: "ರೈಸ್", sugar: "ಶುಗರ್", onion: "ಆನಿಯನ್", eggs: "ಎಗ್|ಎಗ್ಸ್", "wheat-flour-atta": "ಆಟಾ",
  salt: "ಟಾಟಾ ಸಾಲ್ಟ್|ಟಾಟಾ ಉಪ್ಪು|ಸಾಲ್ಟ್",
  "chilli-powder": "ಮೆಣಸಿನ ಪುಡಿ|menasina pudi|ಮೆಣಸಿನಪುಡಿ|ಮೆಣಸಿನಕಾಯಿ ಪುಡಿ|khara pudi|ಖಾರ ಪುಡಿ|ಚಿಲ್ಲಿ ಪೌಡರ್",
  "black-pepper": "ಕರಿ ಮೆಣಸಿನ ಪುಡಿ|kari menasina pudi|ಕಾಳು ಮೆಣಸು|kaalu menasu|ಕಾಳು ಮೆಣಸಿನ ಪುಡಿ|pepper powder|ಪೆಪ್ಪರ್",
  ghee: "ಘೀ|ನಂದಿನಿ ತುಪ್ಪ|nandini tuppa", milk: "ಮಿಲ್ಕ್|ನಂದಿನಿ ಹಾಲು", curd: "ನಂದಿನಿ ಮೊಸರು|ಕರ್ಡ್", butter: "ಬಟರ್|ಅಮುಲ್ ಬೆಣ್ಣೆ|ನಂದಿನಿ ಬೆಣ್ಣೆ",
  "coconut-oil": "ಪ್ಯಾರಾಶೂಟ್", "sunflower-oil": "ಫ್ರೀಡಂ ಎಣ್ಣೆ|ಸನ್‌ಪ್ಯೂರ್|ಫಾರ್ಚೂನ್ ಎಣ್ಣೆ",
  "tea-powder": "ರೆಡ್ ಲೇಬಲ್|ಟಾಟಾ ಟೀ|ತಾಜ್ ಮಹಲ್|ಟೀ ಪೌಡರ್", "coffee-powder": "ಕೋಥಾಸ್|ಕಾಫಿ ಪೌಡರ್", "instant-coffee": "ನೆಸ್ಕೆಫೆ|ನೆಸ್ಕಫೆ|ಬ್ರೂ",
  "cold-drink": "ಪೆಪ್ಸಿ|ಸ್ಪ್ರೈಟ್|ಥಮ್ಸ್ ಅಪ್|ಮಾಜಾ|ಫ್ರೂಟಿ|ಫ್ಯಾಂಟಾ|ಕೋಕ್|ಕೋಕಾ ಕೋಲಾ", "water-bottle": "ಬಿಸ್ಲೇರಿ|ವಾಟರ್ ಬಾಟಲ್",
  "maggi-noodles": "ನೂಡಲ್ಸ್", "parle-g": "ಪಾರ್ಲೆ|ಪಾರ್ಲೆಜಿ", "marie-biscuit": "ಮೇರಿ ಗೋಲ್ಡ್|ಮೇರಿ", chips: "ಲೇಸ್|ಕುರ್ಕುರೆ|ಬಿಂಗೋ",
  chocolate: "ಡೈರಿ ಮಿಲ್ಕ್|ಕಿಟ್‌ಕ್ಯಾಟ್|ಕಿಟ್ ಕ್ಯಾಟ್|ಫೈವ್ ಸ್ಟಾರ್|ಮಂಚ್", "tomato-ketchup": "ಕೆಚಪ್|ಟೊಮೆಟೊ ಸಾಸ್|ಕಿಸಾನ್ ಸಾಸ್",
  "bath-soap": "ಸೋಪ್|ಲಕ್ಸ್|ಲೈಫ್‌ಬಾಯ್|ಲೈಫ್ ಬಾಯ್|ಸಂತೂರ್|ಡೆಟಾಲ್ ಸೋಪ್|ಸಿಂಥಾಲ್|ಹಮಾಮ್|ಮೆಡಿಮಿಕ್ಸ್",
  "detergent-powder": "ಸರ್ಫ್ ಎಕ್ಸೆಲ್|ಸರ್ಫ್|surf|ಏರಿಯಲ್|ಟೈಡ್|ನಿರ್ಮಾ|ವಾಷಿಂಗ್ ಪೌಡರ್|ರಿನ್ ಪೌಡರ್",
  "detergent-bar": "rin|rin soap|ರಿನ್|ರಿನ್ ಸೋಪ್|ರಿನ್ ಸೋಪು|ರಿನ್ ಬಾರ್|surf bar|ಸರ್ಫ್ ಬಾರ್",
  "dishwash-bar": "ವಿಮ್ ಬಾರ್|vim|ವಿಮ್|vim soap|ವಿಮ್ ಸೋಪ್", "dishwash-liquid": "ವಿಮ್ ಲಿಕ್ವಿಡ್",
  "floor-cleaner": "ಲೈಜಾಲ್|ಫಿನಾಯಿಲ್", "toilet-cleaner": "ಹಾರ್ಪಿಕ್",
  toothpaste: "ಕೋಲ್ಗೇಟ್|ಕೋಲ್‌ಗೇಟ್|ಕೋಲ್ಗೇಟ್ ಪೇಸ್ಟ್|colgate paste|ಪೆಪ್ಸೋಡೆಂಟ್|ಕ್ಲೋಸ್ ಅಪ್|ಸೆನ್ಸೋಡೈನ್|ಪೇಸ್ಟ್", toothbrush: "ಬ್ರಷ್|ಕೋಲ್ಗೇಟ್ ಬ್ರಷ್",
  shampoo: "ಕ್ಲಿನಿಕ್ ಪ್ಲಸ್|ಸನ್‌ಸಿಲ್ಕ್|ಸನ್ ಸಿಲ್ಕ್", "sanitary-pads": "ವಿಸ್ಪರ್|ಸ್ಟೇಫ್ರೀ", diapers: "ಪ್ಯಾಂಪರ್ಸ್|ಹಗ್ಗೀಸ್",
};

/** Every item of one section of the list gets that section as its category. */
const section = (category: string, items: CatalogItem[]): CatalogItem[] =>
  items.map((c) => ({ ...c, aliases: [...c.aliases, ...list(SPOKEN[c.id])], category }));

export const MASTER_CATALOG: CatalogItem[] = [
  // ── Rice, grains, flours ──
  ...section("Rice and grains", [
  L("Rice", "ಅಕ್ಕಿ", "akki", "chawal", "rice"),
  L("Sona Masuri Rice", "ಸೋನಾ ಮಸೂರಿ ಅಕ್ಕಿ", "sona masuri akki", "sona masoori chawal", "sona masoori"),
  L("Raw Rice", "ಹಸಿ ಅಕ್ಕಿ", "hasi akki", "kachcha chawal"),
  L("Boiled Rice", "ಕುಸುಬಲಕ್ಕಿ", "kusubalakki", "ubla chawal", "boiled akki|kusubalu akki"),
  L("Basmati Rice", "ಬಾಸ್ಮತಿ ಅಕ್ಕಿ", "basmati akki", "basmati chawal", "basmati"),
  L("Idli Rice", "ಇಡ್ಲಿ ಅಕ್ಕಿ", "idli akki", "idli chawal"),
  L("Brown Rice", "ಕೆಂಪಕ್ಕಿ", "kempakki", "brown chawal", "kempu akki"),
  L("Ragi", "ರಾಗಿ", "ragi", "nachni", "finger millet"),
  L("Ragi Flour", "ರಾಗಿ ಹಿಟ್ಟು", "ragi hittu", "nachni atta", "ragi powder"),
  L("Wheat", "ಗೋಧಿ", "godhi", "gehun", "godi"),
  L("Wheat Flour (Atta)", "ಗೋಧಿ ಹಿಟ್ಟು", "godhi hittu", "atta", "atta|chapati hittu|godi hittu"),
  L("Maida", "ಮೈದಾ", "maida", "maida", "maida hittu|all purpose flour"),
  L("Rava (Sooji)", "ರವೆ", "rave", "sooji", "bombay rava|suji|rava|upma rava"),
  L("Chiroti Rava", "ಚಿರೋಟಿ ರವೆ", "chiroti rave", "barik sooji", "chiroti rava"),
  L("Wheat Rava (Dalia)", "ಗೋಧಿ ರವೆ", "godhi rave", "dalia", "daliya|godi rava"),
  L("Rice Rava", "ಅಕ್ಕಿ ರವೆ", "akki rave", "chawal rava", "akki tari"),
  L("Rice Flour", "ಅಕ್ಕಿ ಹಿಟ್ಟು", "akki hittu", "chawal ka atta"),
  L("Besan (Gram Flour)", "ಕಡಲೆ ಹಿಟ್ಟು", "kadale hittu", "besan", "besan|gram flour"),
  L("Jowar", "ಜೋಳ", "jola", "jowar", "jonna"),
  L("Jowar Flour", "ಜೋಳದ ಹಿಟ್ಟು", "jolada hittu", "jowar atta"),
  L("Bajra", "ಸಜ್ಜೆ", "sajje", "bajra", "pearl millet"),
  L("Maize", "ಮೆಕ್ಕೆ ಜೋಳ", "mekke jola", "makka", "corn|makka"),
  L("Poha (Avalakki)", "ಅವಲಕ್ಕಿ", "avalakki", "poha", "aval|beaten rice|poha"),
  L("Puffed Rice (Mandakki)", "ಮಂಡಕ್ಕಿ", "mandakki", "murmura", "kadlepuri|churumuri|puri"),
  L("Sabudana", "ಸಬ್ಬಕ್ಕಿ", "sabbakki", "sabudana", "sago|sabakki"),
  L("Foxtail Millet", "ನವಣೆ", "navane", "kangni", "navane akki"),
  L("Little Millet", "ಸಾಮೆ", "saame", "kutki", "same akki"),
  L("Kodo Millet", "ಹಾರಕ", "haraka", "kodo"),
  P("Vermicelli (Shavige)", "ಶಾವಿಗೆ", "shavige", "sevai", "200 g|500 g", "semiya|vermicelli|shavige"),
  P("Oats", "ಓಟ್ಸ್", "oats", "oats", "500 g|1 kg", "quaker|saffola oats"),
  P("Corn Flakes", "ಕಾರ್ನ್ ಫ್ಲೇಕ್ಸ್", "corn flakes", "corn flakes", "250 g|500 g", "kelloggs"),
  ]),

  // ── Dals and pulses ──
  ...section("Dals and pulses", [
  L("Toor Dal", "ತೊಗರಿ ಬೇಳೆ", "togari bele", "arhar dal", "tur dal|toor|togari"),
  L("Moong Dal", "ಹೆಸರು ಬೇಳೆ", "hesaru bele", "moong dal", "moong|hesru bele"),
  L("Green Gram", "ಹೆಸರು ಕಾಳು", "hesaru kalu", "sabut moong", "green moong|hesru kalu"),
  L("Urad Dal", "ಉದ್ದಿನ ಬೇಳೆ", "uddina bele", "urad dal", "urad|uddu bele"),
  L("Whole Urad", "ಉದ್ದು", "uddu", "sabut urad", "black gram"),
  L("Chana Dal", "ಕಡಲೆ ಬೇಳೆ", "kadale bele", "chana dal", "kadle bele"),
  L("Bengal Gram (Kala Chana)", "ಕಡಲೆ ಕಾಳು", "kadale kalu", "kala chana", "kadle kalu|chana"),
  L("Kabuli Chana", "ಕಾಬೂಲಿ ಕಡಲೆ", "kabuli kadale", "kabuli chana", "chole|chickpeas|white chana"),
  L("Roasted Gram (Putani)", "ಹುರಿಗಡಲೆ", "hurigadale", "bhuna chana", "putani|hurigadle|dalia chana"),
  L("Masoor Dal", "ಮಸೂರ್ ಬೇಳೆ", "masoor bele", "masoor dal", "masoor|red lentil"),
  L("Horse Gram", "ಹುರುಳಿ", "huruli", "kulthi", "hurali"),
  L("Cowpea (Alasande)", "ಅಲಸಂದೆ", "alasande", "lobia", "alsande|black eyed beans"),
  L("Field Beans (Avarekalu)", "ಅವರೆ ಕಾಳು", "avare kalu", "sem ke beej", "avarekalu|avarekai"),
  L("Rajma", "ರಾಜ್ಮಾ", "rajma", "rajma", "kidney beans"),
  L("Dry Peas (Batani)", "ಬಟಾಣಿ", "batani", "sukhi matar", "dry peas|white peas"),
  L("Groundnut", "ಕಡಲೆ ಬೀಜ", "kadale beeja", "moongphali", "shenga|peanut|kadle beeja|ground nut"),
  L("Moth Beans", "ಮಡಕೆ ಕಾಳು", "madake kalu", "moth", "matki"),
  P("Soya Chunks", "ಸೋಯಾ", "soya", "soya badi", "200 g|1 kg", "meal maker|soya chunks|nutrela"),
  ]),

  // ── Sugar, salt, jaggery ──
  ...section("Sugar, salt and jaggery", [
  L("Sugar", "ಸಕ್ಕರೆ", "sakkare", "cheeni", "chini|shakkar"),
  L("Jaggery", "ಬೆಲ್ಲ", "bella", "gud", "jaggery|gur"),
  L("Jaggery Powder", "ಬೆಲ್ಲದ ಪುಡಿ", "bellada pudi", "gud powder"),
  L("Sugar Candy", "ಕಲ್ಲು ಸಕ್ಕರೆ", "kallu sakkare", "mishri", "kalsakkare"),
  P("Salt", "ಉಪ್ಪು", "uppu", "namak", "1 kg", "tata salt|iodised salt|namak"),
  L("Crystal Salt", "ಕಲ್ಲುಪ್ಪು", "kalluppu", "khada namak", "kallu uppu|rock salt"),
  ]),

  // ── Spices and dry fruits ──
  ...section("Spices and masala", [
  L("Turmeric Powder", "ಅರಿಶಿನ ಪುಡಿ", "arishina pudi", "haldi", "arisina|haldi|turmeric"),
  L("Chilli Powder", "ಖಾರದ ಪುಡಿ", "kharada pudi", "lal mirch powder", "menasinakai pudi|chilli powder|mirchi powder"),
  L("Dry Red Chilli", "ಒಣ ಮೆಣಸಿನಕಾಯಿ", "ona menasinakayi", "sukhi lal mirch", "byadagi|guntur|red chilli|ona menasu"),
  L("Coriander Seeds", "ಕೊತ್ತಂಬರಿ ಬೀಜ", "kottambari beeja", "dhaniya", "dhaniya|kothambari beeja"),
  L("Coriander Powder", "ಧನಿಯಾ ಪುಡಿ", "dhaniya pudi", "dhaniya powder", "kottambari pudi"),
  L("Cumin (Jeera)", "ಜೀರಿಗೆ", "jeerige", "jeera", "jeera|cumin"),
  L("Mustard Seeds", "ಸಾಸಿವೆ", "sasive", "rai", "sasuve|mustard|rai"),
  L("Fenugreek (Methi seeds)", "ಮೆಂತ್ಯ", "menthya", "methi dana", "menthe|methi"),
  L("Black Pepper", "ಕರಿಮೆಣಸು", "karimenasu", "kali mirch", "menasu|pepper|kali mirchi"),
  L("Cardamom", "ಏಲಕ್ಕಿ", "elakki", "elaichi", "yelakki|elaichi"),
  L("Cloves", "ಲವಂಗ", "lavanga", "laung", "lavang|cloves"),
  L("Cinnamon", "ಚಕ್ಕೆ", "chakke", "dalchini", "dalchini|cinnamon"),
  L("Tamarind", "ಹುಣಸೆ ಹಣ್ಣು", "hunase hannu", "imli", "hunse|imli|tamarind"),
  L("Asafoetida (Hing)", "ಇಂಗು", "ingu", "hing", "hing|asafoetida"),
  L("Fennel (Saunf)", "ಸೋಂಪು", "sompu", "saunf", "saunf|fennel"),
  L("Poppy Seeds", "ಗಸಗಸೆ", "gasagase", "khus khus", "khas khas"),
  L("Sesame (Til)", "ಎಳ್ಳು", "ellu", "til", "til|sesame"),
  L("Bay Leaf", "ಪಲಾವ್ ಎಲೆ", "palav ele", "tej patta", "biryani ele|tej patta"),
  L("Dry Coconut (Copra)", "ಕೊಬ್ಬರಿ", "kobbari", "khopra", "copra|kobri|dry coconut"),
  L("Cashew", "ಗೋಡಂಬಿ", "godambi", "kaju", "kaju|cashew"),
  L("Raisins", "ಒಣ ದ್ರಾಕ್ಷಿ", "ona drakshi", "kishmish", "kishmish|raisin|draksha"),
  L("Almonds", "ಬಾದಾಮಿ", "badami", "badam", "badam|almond"),
  L("Dates", "ಖರ್ಜೂರ", "kharjura", "khajur", "khajur|dates"),
  P("Garam Masala", "ಗರಂ ಮಸಾಲ", "garam masala", "garam masala", "50 g|100 g", "mtr masala|everest"),
  P("Sambar Powder", "ಸಾಂಬಾರ್ ಪುಡಿ", "sambar pudi", "sambar masala", "100 g|200 g|500 g", "sambar masala|mtr sambar"),
  P("Rasam Powder", "ಸಾರಿನ ಪುಡಿ", "sarina pudi", "rasam masala", "100 g|200 g", "rasam powder|saaru pudi"),
  P("Chicken Masala", "ಚಿಕನ್ ಮಸಾಲ", "chicken masala", "chicken masala", "50 g|100 g"),
  P("Puliyogare Mix", "ಪುಳಿಯೋಗರೆ ಗೊಜ್ಜು", "puliyogare gojju", "imli rice mix", "100 g|200 g", "puliogare|puliyogare"),
  P("Bajji Bonda Mix", "ಬಜ್ಜಿ ಮಿಕ್ಸ್", "bajji mix", "pakoda mix", "200 g|500 g", "bonda mix"),
  P("Gulab Jamun Mix", "ಜಾಮೂನ್ ಮಿಕ್ಸ್", "jamun mix", "gulab jamun mix", "100 g|200 g", "jamoon mix|mtr jamun"),
  ]),

  // ── Oils and ghee ──
  ...section("Oils and ghee", [
  P("Sunflower Oil", "ಸೂರ್ಯಕಾಂತಿ ಎಣ್ಣೆ", "suryakanti enne", "sunflower tel", "1 l|5 l", "gold winner|freedom|sunpure|sunflower oil|fortune|sunflower enne|ಸನ್ ಫ್ಲವರ್ ಎಣ್ಣೆ|ಸನ್ ಫ್ಲವರ್ ಆಯಿಲ್|ಗೋಲ್ಡ್ ವಿನ್ನರ್|ಫ್ರೀಡಂ"),
  L("Groundnut Oil", "ಕಡಲೆಕಾಯಿ ಎಣ್ಣೆ", "kadalekayi enne", "moongphali tel", "shenga enne|groundnut oil", "litre"),
  P("Coconut Oil", "ಕೊಬ್ಬರಿ ಎಣ್ಣೆ", "kobbari enne", "nariyal tel", "100 ml|200 ml|500 ml", "parachute|coconut oil|tengina enne"),
  L("Sesame Oil", "ಎಳ್ಳೆಣ್ಣೆ", "ellenne", "til tel", "gingelly|ellu enne|til oil", "litre"),
  L("Palm Oil", "ಪಾಮ್ ಎಣ್ಣೆ", "pam enne", "palm tel", "palm oil|palmolein", "litre"),
  P("Rice Bran Oil", "ರೈಸ್ ಬ್ರಾನ್ ಎಣ್ಣೆ", "rice bran enne", "rice bran tel", "1 l|5 l", "rice bran oil"),
  P("Mustard Oil", "ಸಾಸಿವೆ ಎಣ್ಣೆ", "sasive enne", "sarson tel", "500 ml|1 l", "mustard oil|sarson"),
  P("Ghee", "ತುಪ್ಪ", "tuppa", "ghee", "200 ml|500 ml|1 l", "nandini ghee|ghee"),
  P("Vanaspati (Dalda)", "ಡಾಲ್ಡಾ", "dalda", "vanaspati", "500 g|1 kg", "vanaspati"),
  P("Lamp Oil", "ದೀಪದ ಎಣ್ಣೆ", "deepada enne", "diya tel", "500 ml|1 l", "deepa enne|pooja oil"),
  ]),

  // ── Milk, dairy, bakery ──
  ...section("Dairy and eggs", [
  P("Milk", "ಹಾಲು", "haalu", "doodh", "500 ml|1 l", "nandini|milk|halu"),
  P("Curd", "ಮೊಸರು", "mosaru", "dahi", "200 g|500 g|1 kg", "curd|dahi|mosru"),
  P("Butter", "ಬೆಣ್ಣೆ", "benne", "makhan", "100 g|500 g", "amul butter|butter"),
  P("Paneer", "ಪನೀರ್", "paneer", "paneer", "200 g|500 g"),
  P("Buttermilk", "ಮಜ್ಜಿಗೆ", "majjige", "chaas", "200 ml|500 ml", "majige|chaas|buttermilk"),
  P("Milk Powder", "ಹಾಲಿನ ಪುಡಿ", "halina pudi", "doodh powder", "200 g|500 g", "milk powder|everyday"),
  P("Bread", "ಬ್ರೆಡ್", "bread", "double roti", "400 g|800 g", "bread|pav"),
  P("Bun", "ಬನ್", "bun", "bun", "1 pc", "bun|sweet bun"),
  P("Rusk", "ರಸ್ಕ್", "rusk", "toast", "200 g|300 g", "toast|rusk"),
  P("Eggs", "ಮೊಟ್ಟೆ", "motte", "anda", "1 pc|6 pc|30 pc", "egg|anda|motte"),
  P("Cake", "ಕೇಕ್", "cake", "cake", "1 pc", "cup cake|slice cake"),
  P("Ice Cream", "ಐಸ್ ಕ್ರೀಮ್", "ice cream", "ice cream", "1 pc", "kulfi|cone"),
  ]),

  // ── Tea, coffee, drinks ──
  ...section("Beverages", [
  P("Tea Powder", "ಟೀ ಪುಡಿ", "tea pudi", "chai patti", "100 g|250 g|500 g|1 kg", "red label|tata tea|3 roses|brooke bond|taj mahal|chai"),
  P("Coffee Powder", "ಕಾಫಿ ಪುಡಿ", "coffee pudi", "coffee", "100 g|200 g|500 g", "filter coffee|cothas|coffee"),
  P("Instant Coffee", "ಬ್ರೂ ಕಾಫಿ", "bru coffee", "instant coffee", "50 g|100 g|200 g", "bru|nescafe|true coffee|ಟ್ರೂ ಕಾಫಿ|brew coffee|bro coffee"),
  P("Horlicks", "ಹಾರ್ಲಿಕ್ಸ್", "horlicks", "horlicks", "200 g|500 g|1 kg"),
  P("Boost", "ಬೂಸ್ಟ್", "boost", "boost", "200 g|500 g"),
  P("Bournvita", "ಬೋರ್ನ್‌ವೀಟಾ", "bournvita", "bournvita", "200 g|500 g|1 kg", "bournvita"),
  P("Cold Drink", "ಕೂಲ್ ಡ್ರಿಂಕ್", "cool drink", "cold drink", "250 ml|750 ml|2 l", "coke|pepsi|sprite|thums up|7up|maaza|frooti|fanta|mirinda|cool drink"),
  P("Water Bottle", "ನೀರಿನ ಬಾಟಲ್", "neerina bottle", "paani ki bottle", "500 ml|1 l|2 l", "bisleri|kinley|aquafina|water"),
  P("Fruit Juice", "ಜ್ಯೂಸ್", "juice", "juice", "200 ml|1 l", "real juice|tropicana|frooti"),
  ]),

  // ── Snacks, biscuits, instant food ──
  ...section("Snacks and biscuits", [
  P("Maggi Noodles", "ಮ್ಯಾಗಿ", "maggi", "maggi", "70 g|280 g", "maggi|noodles|top ramen"),
  P("Yippee Noodles", "ಯಿಪ್ಪೀ", "yippee", "yippee", "70 g|280 g", "yippee noodles|sunfeast yippee"),
  P("Parle-G", "ಪಾರ್ಲೆ ಜಿ", "parle g", "parle g", "1 pack", "parle|parle ji|glucose biscuit"),
  P("Good Day", "ಗುಡ್ ಡೇ", "good day", "good day", "1 pack", "goodday|britannia good day"),
  P("Marie Biscuit", "ಮೇರಿ ಬಿಸ್ಕೆಟ್", "marie biscuit", "marie biscuit", "1 pack", "marie gold|marie"),
  P("Bourbon", "ಬೋರ್ಬನ್", "bourbon", "bourbon", "1 pack", "bourbon biscuit"),
  P("Monaco", "ಮೊನಾಕೊ", "monaco", "monaco", "1 pack", "salt biscuit|monaco"),
  P("Hide & Seek", "ಹೈಡ್ ಅಂಡ್ ಸೀಕ್", "hide and seek", "hide and seek", "1 pack", "hide seek"),
  P("Biscuits", "ಬಿಸ್ಕೆಟ್", "biscuit", "biscuit", "1 pack", "biscuit|cookies"),
  P("Chips", "ಚಿಪ್ಸ್", "chips", "chips", "1 pack", "lays|kurkure|bingo|uncle chips|chips"),
  L("Mixture", "ಮಿಕ್ಸ್ಚರ್", "mixture", "namkeen", "khara mixture|namkeen|chuda"),
  P("Chocolate", "ಚಾಕೊಲೇಟ್", "chocolate", "chocolate", "1 pc", "dairy milk|5 star|kitkat|munch|perk|eclairs"),
  P("Pickle", "ಉಪ್ಪಿನಕಾಯಿ", "uppinakayi", "achar", "200 g|500 g|1 kg", "achar|pickle|mango pickle"),
  P("Papad (Happala)", "ಹಪ್ಪಳ", "happala", "papad", "1 pack|200 g", "papad|appalam"),
  P("Jam", "ಜಾಮ್", "jam", "jam", "200 g|500 g", "kissan jam|mixed fruit jam"),
  P("Tomato Ketchup", "ಸಾಸ್", "sauce", "sauce", "200 g|500 g|1 kg", "ketchup|tomato sauce|kissan|maggi sauce"),
  P("Honey", "ಜೇನುತುಪ್ಪ", "jenutuppa", "shahad", "250 g|500 g", "honey|dabur honey|jenu"),
  P("Idli Dosa Batter", "ದೋಸೆ ಹಿಟ್ಟು", "dose hittu", "dosa batter", "500 g|1 kg", "idli hittu|dosa batter|id batter"),
  P("Baking Soda", "ಅಡುಗೆ ಸೋಡಾ", "aduge soda", "meetha soda", "100 g", "cooking soda|baking soda|soda pudi"),
  P("Condensed Milk", "ಮಿಲ್ಕ್‌ಮೇಡ್", "milkmaid", "condensed milk", "400 g", "milkmaid"),
  ]),

  // ── Soap, washing, cleaning ──
  ...section("Cleaning and washing", [
  P("Bath Soap", "ಸೋಪು", "sopu", "nahane ka sabun", "1 pc", "lux|lifebuoy|santoor|dettol soap|cinthol|hamam|medimix|pears|soap"),
  P("Mysore Sandal Soap", "ಮೈಸೂರು ಸ್ಯಾಂಡಲ್ ಸೋಪು", "mysore sandal sopu", "mysore sandal sabun", "1 pc", "mysore sandal|sandal soap"),
  P("Detergent Powder", "ಸರ್ಫ್ ಪುಡಿ", "surf pudi", "kapde dhone ka powder", "500 g|1 kg", "surf excel|ariel|tide|wheel|rin powder|nirma|ghadi|washing powder"),
  P("Detergent Bar", "ಬಟ್ಟೆ ಸೋಪು", "batte sopu", "kapde ka sabun", "1 pc", "rin bar|wheel bar|501|sunlight|washing soap"),
  P("Dishwash Bar", "ಪಾತ್ರೆ ಸೋಪು", "patre sopu", "bartan sabun", "1 pc", "vim bar|exo|pril bar|dish bar"),
  P("Dishwash Liquid", "ಪಾತ್ರೆ ತೊಳೆಯುವ ಲಿಕ್ವಿಡ್", "patre liquid", "bartan liquid", "250 ml|500 ml", "vim liquid|pril"),
  P("Floor Cleaner", "ಫ್ಲೋರ್ ಕ್ಲೀನರ್", "floor cleaner", "phenyl", "500 ml|1 l", "lizol|phenyl|floor liquid"),
  P("Toilet Cleaner", "ಟಾಯ್ಲೆಟ್ ಕ್ಲೀನರ್", "toilet cleaner", "toilet cleaner", "500 ml|1 l", "harpic"),
  P("Hand Wash", "ಹ್ಯಾಂಡ್ ವಾಶ್", "hand wash", "hand wash", "200 ml", "dettol handwash|lifebuoy handwash"),
  P("Broom", "ಪೊರಕೆ", "porake", "jhadu", "1 pc", "jhadu|broom"),
  ]),

  // ── Personal care ──
  ...section("Personal care", [
  P("Toothpaste", "ಟೂತ್‌ಪೇಸ್ಟ್", "toothpaste", "toothpaste", "100 g|200 g", "colgate|pepsodent|close up|sensodyne|dabur red|paste"),
  P("Toothbrush", "ಟೂತ್‌ಬ್ರಷ್", "toothbrush", "toothbrush", "1 pc", "brush|colgate brush"),
  P("Shampoo", "ಶಾಂಪೂ", "shampoo", "shampoo", "1 sachet|180 ml", "clinic plus|sunsilk|head and shoulders|chik|shampoo"),
  P("Hair Oil", "ತಲೆ ಎಣ್ಣೆ", "tale enne", "baalon ka tel", "100 ml|200 ml", "parachute|dabur amla|hair oil"),
  P("Talcum Powder", "ಪೌಡರ್", "powder", "powder", "100 g|200 g", "ponds|cuticura|talc"),
  P("Sanitary Pads", "ಪ್ಯಾಡ್", "pad", "pad", "1 pack", "whisper|stayfree|pads"),
  P("Diapers", "ಡೈಪರ್", "diaper", "diaper", "1 pack", "pampers|huggies|mamypoko"),
  P("Shaving Blade", "ಬ್ಲೇಡ್", "blade", "blade", "1 pc", "gillette|7 o clock"),
  ]),

  // ── Pooja and home ──
  ...section("Pooja items", [
  P("Agarbatti", "ಊದುಬತ್ತಿ", "udubatti", "agarbatti", "1 pack", "agarbatti|cycle|incense"),
  P("Camphor", "ಕರ್ಪೂರ", "karpura", "kapur", "1 pack", "karpoora|kapoor"),
  P("Kumkum", "ಕುಂಕುಮ", "kumkuma", "kumkum", "1 pack", "kumkum|sindoor"),
  P("Cotton Wicks", "ಹತ್ತಿ ಬತ್ತಿ", "hatti batti", "baati", "1 pack", "deepa batti|wicks"),
  P("Matchbox", "ಬೆಂಕಿ ಪೊಟ್ಟಣ", "benki pottana", "machis", "1 pc", "matchbox|benki potna|machis"),
  P("Candle", "ಮೇಣದ ಬತ್ತಿ", "menada batti", "mombatti", "1 pc", "candle"),
  P("Mosquito Coil", "ಸೊಳ್ಳೆ ಕಾಯಿಲ್", "solle coil", "machhar coil", "1 pack", "good knight|all out|mortein|coil"),
  P("Battery", "ಬ್ಯಾಟರಿ", "battery", "cell", "1 pc", "cell|eveready|duracell"),
  P("Pen", "ಪೆನ್", "pen", "pen", "1 pc", "reynolds|pen"),
  P("Notebook", "ನೋಟ್‌ಬುಕ್", "notebook", "copy", "1 pc", "book|classmate"),
  L("Betel Leaves", "ವೀಳ್ಯದೆಲೆ", "veelyadele", "paan patta", "veeledele|paan|ele"),
  L("Areca Nut", "ಅಡಿಕೆ", "adike", "supari", "supari|adke"),
  ]),

  // ── Vegetables ──
  ...section("Vegetables", [
  L("Onion", "ಈರುಳ್ಳಿ", "eerulli", "pyaz", "ulli|eerulli|onion|kanda"),
  L("Sambar Onion", "ಸಾಂಬಾರ್ ಈರುಳ್ಳಿ", "sambar eerulli", "chhota pyaz", "small onion"),
  L("Tomato", "ಟೊಮೆಟೊ", "tomato", "tamatar", "tamata|tometo"),
  L("Potato", "ಆಲೂಗಡ್ಡೆ", "aalugadde", "aloo", "aloo|batate|potato"),
  L("Garlic", "ಬೆಳ್ಳುಳ್ಳಿ", "bellulli", "lahsun", "lehsun|garlic"),
  L("Ginger", "ಶುಂಠಿ", "shunti", "adrak", "adrak|ginger"),
  L("Green Chilli", "ಹಸಿ ಮೆಣಸಿನಕಾಯಿ", "hasi menasinakayi", "hari mirch", "menasinakai|green chilli|hasimenasu"),
  L("Coriander Leaves", "ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪು", "kottambari soppu", "hara dhaniya", "kothambari|dhaniya patta|coriander"),
  L("Curry Leaves", "ಕರಿಬೇವು", "karibevu", "kadi patta", "karibevu soppu|curry leaves"),
  L("Mint", "ಪುದೀನ", "pudina", "pudina", "mint"),
  P("Lemon", "ನಿಂಬೆ ಹಣ್ಣು", "nimbe hannu", "nimbu", "1 pc", "nimbe|lime|nimbu"),
  L("Carrot", "ಕ್ಯಾರೆಟ್", "carrot", "gajar", "gajar"),
  L("Beans", "ಬೀನ್ಸ್", "beans", "beans", "huralikai|french beans"),
  L("Brinjal", "ಬದನೆಕಾಯಿ", "badanekayi", "baingan", "badane|baingan|eggplant"),
  L("Ladies Finger", "ಬೆಂಡೆಕಾಯಿ", "bendekayi", "bhindi", "bende|bhindi|okra"),
  L("Cabbage", "ಎಲೆಕೋಸು", "elekosu", "patta gobhi", "kosu|cabbage"),
  L("Cauliflower", "ಹೂಕೋಸು", "hookosu", "phool gobhi", "gobi|cauliflower"),
  L("Cucumber", "ಸೌತೆಕಾಯಿ", "soutekayi", "kheera", "southekai|kheera"),
  L("Drumstick", "ನುಗ್ಗೆಕಾಯಿ", "nuggekayi", "sahjan", "nugge|drumstick"),
  L("Pumpkin", "ಕುಂಬಳಕಾಯಿ", "kumbalakayi", "kaddu", "kumbala|kaddu"),
  L("Bottle Gourd", "ಸೋರೆಕಾಯಿ", "sorekayi", "lauki", "sore|lauki|dudhi"),
  L("Bitter Gourd", "ಹಾಗಲಕಾಯಿ", "hagalakayi", "karela", "hagala|karela"),
  L("Ridge Gourd", "ಹೀರೆಕಾಯಿ", "heerekayi", "turai", "heere|turai"),
  L("Capsicum", "ದೊಣ್ಣೆ ಮೆಣಸಿನಕಾಯಿ", "donne menasinakayi", "shimla mirch", "capsicum|donne menasu"),
  L("Radish", "ಮೂಲಂಗಿ", "moolangi", "mooli", "mooli|radish"),
  L("Beetroot", "ಬೀಟ್‌ರೂಟ್", "beetroot", "chukandar", "beet"),
  L("Sweet Potato", "ಗೆಣಸು", "genasu", "shakarkand", "sihi genasu"),
  L("Spinach", "ಪಾಲಕ್ ಸೊಪ್ಪು", "palak soppu", "palak", "palak|spinach"),
  L("Methi Leaves", "ಮೆಂತ್ಯ ಸೊಪ್ಪು", "menthya soppu", "methi patta", "menthe soppu|methi"),
  L("Green Peas", "ಹಸಿ ಬಟಾಣಿ", "hasi batani", "hari matar", "matar|green peas"),
  P("Coconut", "ತೆಂಗಿನಕಾಯಿ", "tenginakayi", "nariyal", "1 pc", "kayi|coconut|nariyal|tengu"),
  ]),

  // ── Fruits ──
  ...section("Fruits", [
  L("Banana", "ಬಾಳೆಹಣ್ಣು", "balehannu", "kela", "bale hannu|kela|banana"),
  L("Apple", "ಸೇಬು", "sebu", "seb", "apple|seb"),
  L("Orange", "ಕಿತ್ತಳೆ", "kittale", "santra", "orange|santra"),
  L("Grapes", "ದ್ರಾಕ್ಷಿ", "drakshi", "angoor", "grapes|angur"),
  L("Pomegranate", "ದಾಳಿಂಬೆ", "dalimbe", "anar", "anar|pomegranate"),
  L("Mango", "ಮಾವಿನ ಹಣ್ಣು", "mavina hannu", "aam", "mavu|aam|mango"),
  L("Papaya", "ಪರಂಗಿ ಹಣ್ಣು", "parangi hannu", "papita", "papaya|papita"),
  L("Watermelon", "ಕಲ್ಲಂಗಡಿ", "kallangadi", "tarbooz", "watermelon|tarbuj"),
  L("Guava", "ಸೀಬೆ ಹಣ್ಣು", "seebe hannu", "amrood", "seebe|peru|guava"),
  ]),
];
