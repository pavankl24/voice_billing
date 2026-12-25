// Bakery and sweets pack: Iyengar bakeries, sweet stalls and condiments shops of
// Karnataka. Names as said: English · Kannada script · Kannada in Latin letters ·
// Hindi/common · other names (also as a Kannada speech recogniser writes them:
// "ಮೈಸೂರ್ ಪಾಕ್", "ಮೈಸೂರು ಪಾಕ್", "mysore pak").
//
// How each is sold:
//   breads, rusk, khari        by the packet: "ಎರಡು ಬ್ರೆಡ್", "ಒಂದು ರಸ್ಕ್ ಪ್ಯಾಕೆಟ್"
//   buns, puffs, rolls          by the piece: "ಮೂರು ಎಗ್ ಪಫ್ಸ್"
//   cakes                       a piece (pastry), or ½ kg / 1 kg: "ಅರ್ಧ ಕೆಜಿ ಬ್ಲ್ಯಾಕ್ ಫಾರೆಸ್ಟ್"
//   biscuits                    by weight or packet: "ಕಾಲು ಕೆಜಿ ಬಟರ್ ಬಿಸ್ಕತ್", "ಒಂದು ಪ್ಯಾಕೆಟ್"
//   sweets                      by the piece or the kilo: "ಎರಡು ಜಾಮೂನು", "ಅರ್ಧ ಕೆಜಿ ಮೈಸೂರು ಪಾಕ್"
//   savouries (mixture, chakli) loose by weight, also by rupees: "ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಮಿಕ್ಸ್ಚರ್"
// No prices: every shop sets its own. `popular` = ticked by default.
import { packSection } from "./make";
import type { PackItem } from "./index";

const section = packSection("bk");
const BR = section("Breads", { sizes: "1 packet" });
const BN = section("Buns", { unit: "piece" });
const PF = section("Puffs and savoury bakes", { unit: "piece" });
const CK = section("Cakes and pastries", { sizes: "1 piece|500 g|1 kg", def: "1 piece" });
const BS = section("Biscuits and cookies", { sizes: "per kg|1 packet", def: "1 packet" });
const SW = section("Sweets", { sizes: "1 piece|per kg", def: "1 piece" });
const SV = section("Savouries and mixture", { loose: true });
const DR = section("Drinks and more", { unit: "cup" });

const PIECE = { unit: "piece" as const };
const PACKET = { sizes: "1 packet" };
const PER_KG_FIRST = { sizes: "per kg|1 piece", def: "per kg" };
const KG_CAKE = { sizes: "500 g|1 kg", def: "1 kg" };

export const BAKERY_PACK: PackItem[] = [
  // ── Breads (by the packet) ──
  BR("Bread", "ಬ್ರೆಡ್", "bread", "double roti", "bread|ಬ್ರೆಡ್ಡು|white bread|bread packet|ಬ್ರೆಡ್ ಪ್ಯಾಕೆಟ್|double roti|sandwich bread|bred", { pop: true }),
  BR("Milk Bread", "ಮಿಲ್ಕ್ ಬ್ರೆಡ್", "milk bread", "milk bread", "milk bread|ಹಾಲಿನ ಬ್ರೆಡ್|milk bred", { pop: true }),
  BR("Brown Bread", "ಬ್ರೌನ್ ಬ್ರೆಡ್", "brown bread", "brown bread", "brown bread|ಬ್ರೌನ್ ಬ್ರೆಡ್ಡು", { pop: true }),
  BR("Wheat Bread", "ಗೋಧಿ ಬ್ರೆಡ್", "godhi bread", "atta bread", "wheat bread|atta bread|godi bread|ಗೋದಿ ಬ್ರೆಡ್"),
  BR("Sweet Bread", "ಸ್ವೀಟ್ ಬ್ರೆಡ್", "sweet bread", "meethi bread", "sweet bread|sihi bread|ಸಿಹಿ ಬ್ರೆಡ್"),
  BR("Fruit Bread", "ಫ್ರೂಟ್ ಬ್ರೆಡ್", "fruit bread", "fruit bread", "fruit bread|tutti frutti bread|ಟುಟ್ಟಿ ಫ್ರೂಟಿ ಬ್ರೆಡ್"),
  BR("Multigrain Bread", "ಮಲ್ಟಿಗ್ರೇನ್ ಬ್ರೆಡ್", "multigrain bread", "multigrain bread", "multigrain bread|multi grain bread"),
  BR("Pav", "ಪಾವ್", "paav", "pav", "pav|pao|ಪಾವ್ ಬನ್|pav bun|laadi pav|ladi pav", { sizes: "1 packet|1 piece", def: "1 packet", pop: true }),
  BR("Rusk", "ರಸ್ಕ್", "rask", "rusk", "rusk|ರಸ್ಕು|toast rusk|milk rusk|ಮಿಲ್ಕ್ ರಸ್ಕ್|suji rusk", { sizes: "1 packet|per kg", def: "1 packet", pop: true }),
  BR("Khari", "ಖಾರಿ", "khaari", "khari", "khari|ಕಾರಿ|khari biscuit|ಖಾರಿ ಬಿಸ್ಕತ್|puff khari|kari biscuit", { sizes: "1 packet|per kg", def: "1 packet", pop: true }),
  BR("Toast", "ಟೋಸ್ಟ್", "toast", "toast", "toast|ಟೋಸ್ಟು|bread toast|dry toast"),
  BR("Burger Bun", "ಬರ್ಗರ್ ಬನ್", "burger ban", "burger bun", "burger bun|burger buns|ಬರ್ಗರ್ ಬನ್ಸ್"),
  BR("Pizza Base", "ಪಿಜ್ಜಾ ಬೇಸ್", "pizza base", "pizza base", "pizza base|pizza bread|ಪಿಜ್ಜಾ ಬ್ರೆಡ್"),
  BR("Garlic Bread", "ಗಾರ್ಲಿಕ್ ಬ್ರೆಡ್", "garlic bread", "garlic bread", "garlic bread|ಬೆಳ್ಳುಳ್ಳಿ ಬ್ರೆಡ್"),
  BR("Bread Sticks", "ಬ್ರೆಡ್ ಸ್ಟಿಕ್ಸ್", "bread sticks", "bread sticks", "bread sticks|breadsticks|ಬ್ರೆಡ್ ಸ್ಟಿಕ್"),

  // ── Buns (by the piece) ──
  BN("Bun", "ಬನ್", "ban", "bun", "bun|plain bun|ಬನ್ನು|ಪ್ಲೇನ್ ಬನ್|buns|ಬನ್ಸ್", { pop: true }),
  BN("Sweet Bun", "ಸ್ವೀಟ್ ಬನ್", "sweet ban", "meetha bun", "sweet bun|sihi bun|ಸಿಹಿ ಬನ್|sakkare bun", { pop: true }),
  BN("Cream Bun", "ಕ್ರೀಮ್ ಬನ್", "kreem ban", "cream bun", "cream bun|ಕ್ರೀಂ ಬನ್|cream buns|krim bun", { pop: true }),
  BN("Jam Bun", "ಜಾಮ್ ಬನ್", "jaam ban", "jam bun", "jam bun|ಜಾಮ್ ಬನ್ನು"),
  BN("Masala Bun", "ಮಸಾಲ ಬನ್", "masaala ban", "masala bun", "masala bun|ಮಸಾಲೆ ಬನ್|khara bun|ಖಾರ ಬನ್", { pop: true }),
  BN("Butter Bun", "ಬಟರ್ ಬನ್", "butter ban", "butter bun", "butter bun|benne bun|ಬೆಣ್ಣೆ ಬನ್"),
  BN("Coconut Bun", "ಕಾಯಿ ಬನ್", "kaayi ban", "nariyal bun", "coconut bun|kayi bun|ಕೊಬ್ಬರಿ ಬನ್|kobbari bun"),
  BN("Dilpasand", "ದಿಲ್‌ಪಸಂದ್", "dilpasand", "dilpasand", "dilpasand|dil pasand|ದಿಲ್ ಪಸಂದ್|ದಿಲ್ಪಸಂದ್", { pop: true }),
  BN("Dilkhush", "ದಿಲ್‌ಖುಷ್", "dilkhush", "dilkhush", "dilkhush|dil khush|ದಿಲ್ ಖುಷ್|ದಿಲ್ಖುಷ್|dilkush", { pop: true }),
  BN("Fruit Bun", "ಫ್ರೂಟ್ ಬನ್", "fruit ban", "fruit bun", "fruit bun|tutti frutti bun|ಟುಟ್ಟಿ ಫ್ರೂಟಿ ಬನ್"),
  BN("Benne Biscuit", "ಬೆಣ್ಣೆ ಬಿಸ್ಕತ್", "benne biskat", "butter biscuit bun", "benne biscuit|benne biskat|ಬೆಣ್ಣೆ ಬಿಸ್ಕೆಟ್"),

  // ── Puffs and savoury bakes ──
  PF("Veg Puff", "ವೆಜ್ ಪಫ್ಸ್", "veg pafs", "veg puff", "veg puff|veg puffs|puff|puffs|ಪಫ್ಸ್|ಪಫ್|ವೆಜ್ ಪಫ್|vegetable puff|pups|ಪಪ್ಸ್", { pop: true }),
  PF("Egg Puff", "ಎಗ್ ಪಫ್ಸ್", "eg pafs", "egg puff", "egg puff|egg puffs|ಎಗ್ ಪಫ್|motte puff|ಮೊಟ್ಟೆ ಪಫ್ಸ್|egg pups", { pop: true }),
  PF("Chicken Puff", "ಚಿಕನ್ ಪಫ್ಸ್", "chikan pafs", "chicken puff", "chicken puff|chicken puffs|ಚಿಕನ್ ಪಫ್", { pop: true }),
  PF("Paneer Puff", "ಪನೀರ್ ಪಫ್ಸ್", "paneer pafs", "paneer puff", "paneer puff|paneer puffs|ಪನೀರ್ ಪಫ್"),
  PF("Mushroom Puff", "ಮಶ್ರೂಮ್ ಪಫ್ಸ್", "mashroom pafs", "mushroom puff", "mushroom puff|mushroom puffs|ಅಣಬೆ ಪಫ್ಸ್"),
  PF("Curry Puff", "ಕರಿ ಪಫ್", "kari paf", "curry puff", "curry puff|curry puffs|kari puff"),
  PF("Samosa", "ಸಮೋಸ", "samosa", "samosa", "samosa|ಸಮೋಸಾ|samosas|ಸಮೋಸೆ|aloo samosa|onion samosa", { pop: true }),
  PF("Veg Roll", "ವೆಜ್ ರೋಲ್", "veg rol", "veg roll", "veg roll|vegetable roll|ವೆಜ್ ರೋಲ್ಸ್"),
  PF("Chicken Roll", "ಚಿಕನ್ ರೋಲ್", "chikan rol", "chicken roll", "chicken roll|ಚಿಕನ್ ರೋಲ್ಸ್"),
  PF("Veg Sandwich", "ವೆಜ್ ಸ್ಯಾಂಡ್‌ವಿಚ್", "veg saandvich", "veg sandwich", "veg sandwich|sandwich|ಸ್ಯಾಂಡ್ವಿಚ್|bread sandwich"),
  PF("Pizza", "ಪಿಜ್ಜಾ", "pijjaa", "pizza", "pizza|veg pizza|ಪಿಜ್ಜ|mini pizza|ಮಿನಿ ಪಿಜ್ಜಾ"),
  PF("Veg Burger", "ವೆಜ್ ಬರ್ಗರ್", "veg barger", "veg burger", "veg burger|burger|ಬರ್ಗರ್"),
  PF("Kachori", "ಕಚೋರಿ", "kachori", "kachori", "kachori|ಕಚೋರೀ|dal kachori"),
  PF("Bread Pakoda", "ಬ್ರೆಡ್ ಪಕೋಡ", "bread pakoda", "bread pakora", "bread pakoda|bread pakora|bread bajji|ಬ್ರೆಡ್ ಬಜ್ಜಿ"),
  PF("Cutlet", "ಕಟ್ಲೆಟ್", "katlet", "cutlet", "cutlet|veg cutlet|ಕಟ್ಲೆಟ್ಟು|katlet"),

  // ── Cakes and pastries (a piece, or ½ kg / 1 kg) ──
  CK("Black Forest Cake", "ಬ್ಲ್ಯಾಕ್ ಫಾರೆಸ್ಟ್ ಕೇಕ್", "blaak phaarest keek", "black forest cake", "black forest|ಬ್ಲಾಕ್ ಫಾರೆಸ್ಟ್|black forest cake|black forest pastry|ಬ್ಲ್ಯಾಕ್ ಫಾರೆಸ್ಟ್", { pop: true }),
  CK("White Forest Cake", "ವೈಟ್ ಫಾರೆಸ್ಟ್ ಕೇಕ್", "vait phaarest keek", "white forest cake", "white forest|ವೈಟ್ ಫಾರೆಸ್ಟ್|white forest cake|white forest pastry"),
  CK("Pineapple Cake", "ಪೈನಾಪಲ್ ಕೇಕ್", "painaapal keek", "pineapple cake", "pineapple cake|pineapple pastry|ಅನಾನಸ್ ಕೇಕ್|ಪೈನಾಪಲ್ ಪೇಸ್ಟ್ರಿ", { pop: true }),
  CK("Butterscotch Cake", "ಬಟರ್‌ಸ್ಕಾಚ್ ಕೇಕ್", "butterscotch keek", "butterscotch cake", "butterscotch cake|butter scotch cake|butterscotch pastry|ಬಟರ್ ಸ್ಕಾಚ್ ಕೇಕ್", { pop: true }),
  CK("Chocolate Cake", "ಚಾಕೊಲೇಟ್ ಕೇಕ್", "chaakoleet keek", "chocolate cake", "chocolate cake|chocolate pastry|ಚಾಕಲೇಟ್ ಕೇಕ್|choco cake|chocolate truffle|ಚಾಕೊಲೇಟ್ ಟ್ರಫಲ್", { pop: true }),
  CK("Red Velvet Cake", "ರೆಡ್ ವೆಲ್ವೆಟ್ ಕೇಕ್", "red velvet keek", "red velvet cake", "red velvet|red velvet cake|red velvet pastry|ರೆಡ್ ವೆಲ್ವೆಟ್"),
  CK("Strawberry Cake", "ಸ್ಟ್ರಾಬೆರಿ ಕೇಕ್", "strawberry keek", "strawberry cake", "strawberry cake|strawberry pastry"),
  CK("Mango Cake", "ಮ್ಯಾಂಗೋ ಕೇಕ್", "maango keek", "mango cake", "mango cake|mango pastry|ಮಾವಿನ ಕೇಕ್"),
  CK("Vanilla Cake", "ವೆನಿಲ್ಲಾ ಕೇಕ್", "venilla keek", "vanilla cake", "vanilla cake|vanilla pastry|ವೆನಿಲಾ ಕೇಕ್"),
  CK("Fresh Fruit Cake", "ಫ್ರೆಶ್ ಫ್ರೂಟ್ ಕೇಕ್", "fresh fruit keek", "fresh fruit cake", "fresh fruit cake|fruit pastry|fresh fruit pastry"),
  CK("Birthday Cake", "ಬರ್ತ್‌ಡೇ ಕೇಕ್", "barthde keek", "birthday cake", "birthday cake|ಬರ್ತ್ ಡೇ ಕೇಕ್|cake|ಕೇಕ್|ಕೇಕು|keek", KG_CAKE),
  CK("Plum Cake", "ಪ್ಲಮ್ ಕೇಕ್", "plam keek", "plum cake", "plum cake|fruit cake|ಫ್ರೂಟ್ ಕೇಕ್|christmas cake|rich plum cake", { sizes: "1 piece|500 g|1 kg", def: "1 piece", pop: true }),
  CK("Tea Cake", "ಟೀ ಕೇಕ್", "tee keek", "tea cake", "tea cake|ಟೀ ಕೇಕು|sponge cake|ಸ್ಪಾಂಜ್ ಕೇಕ್|vanilla tea cake", { pop: true }),
  CK("Honey Cake", "ಹನಿ ಕೇಕ್", "hani keek", "honey cake", "honey cake|ಜೇನು ಕೇಕ್|honey cake piece", { pop: true }),
  CK("Cup Cake", "ಕಪ್ ಕೇಕ್", "kap keek", "cup cake", "cup cake|cupcake|ಕಪ್‌ಕೇಕ್|cupcakes", PIECE),
  CK("Muffin", "ಮಫಿನ್", "maphin", "muffin", "muffin|muffins|chocolate muffin|ಮಫಿನ್ಸ್", PIECE),
  CK("Brownie", "ಬ್ರೌನಿ", "brauni", "brownie", "brownie|brownies|chocolate brownie|ಬ್ರೌನೀ", PIECE),
  CK("Doughnut", "ಡೋನಟ್", "doonat", "doughnut", "doughnut|donut|ಡೋನಟ್ಸ್|donuts|ಡೋನಟ್ಟು", PIECE),
  CK("Cream Roll", "ಕ್ರೀಮ್ ರೋಲ್", "kreem rol", "cream roll", "cream roll|ಕ್ರೀಂ ರೋಲ್|cream rolls|cone", { ...PIECE, pop: true }),
  CK("Swiss Roll", "ಸ್ವಿಸ್ ರೋಲ್", "svis rol", "swiss roll", "swiss roll|jam roll|ಜಾಮ್ ರೋಲ್", { sizes: "1 piece|1 packet", def: "1 piece" }),
  CK("Pastry", "ಪೇಸ್ಟ್ರಿ", "pestri", "pastry", "pastry|pastries|ಪೇಸ್ಟ್ರೀ|cake pastry", PIECE),
  CK("Dry Cake", "ಡ್ರೈ ಕೇಕ್", "drai keek", "dry cake", "dry cake|ಒಣ ಕೇಕ್|cake slice|ಕೇಕ್ ಪೀಸ್", PER_KG_FIRST),
  CK("Eggless Cake", "ಎಗ್‌ಲೆಸ್ ಕೇಕ್", "egless keek", "eggless cake", "eggless cake|egg less cake|ಎಗ್ಲೆಸ್ ಕೇಕ್|eggless pastry"),
  CK("Photo Cake", "ಫೋಟೋ ಕೇಕ್", "photo keek", "photo cake", "photo cake|ಫೋಟೊ ಕೇಕ್", KG_CAKE),
  CK("Jar Cake", "ಜಾರ್ ಕೇಕ್", "jaar keek", "jar cake", "jar cake|cake jar", PIECE),

  // ── Biscuits and cookies (by weight or packet) ──
  BS("Butter Biscuit", "ಬಟರ್ ಬಿಸ್ಕತ್", "butter biskat", "butter biscuit", "butter biscuit|butter biscuits|ಬಟರ್ ಬಿಸ್ಕೆಟ್|butter cookies", { pop: true }),
  BS("Coconut Biscuit", "ಕಾಯಿ ಬಿಸ್ಕತ್", "kaayi biskat", "nariyal biscuit", "coconut biscuit|kayi biscuit|ಕೊಬ್ಬರಿ ಬಿಸ್ಕತ್|kobbari biscuit|coconut cookies|ಕಾಯಿ ಬಿಸ್ಕೆಟ್", { pop: true }),
  BS("Osmania Biscuit", "ಉಸ್ಮಾನಿಯಾ ಬಿಸ್ಕತ್", "usmaaniyaa biskat", "osmania biscuit", "osmania biscuit|osmania|ಓಸ್ಮಾನಿಯಾ|ಉಸ್ಮಾನಿಯ ಬಿಸ್ಕೆಟ್"),
  BS("Salt Biscuit", "ಉಪ್ಪು ಬಿಸ್ಕತ್", "uppu biskat", "namkeen biscuit", "salt biscuit|uppu biscuit|ಸಾಲ್ಟ್ ಬಿಸ್ಕತ್|khara biscuit|ಖಾರ ಬಿಸ್ಕತ್"),
  BS("Jeera Biscuit", "ಜೀರಿಗೆ ಬಿಸ್ಕತ್", "jeerige biskat", "jeera biscuit", "jeera biscuit|jeerige biscuit|ಜೀರಾ ಬಿಸ್ಕತ್|cumin cookies"),
  BS("Cashew Biscuit", "ಗೋಡಂಬಿ ಬಿಸ್ಕತ್", "godambi biskat", "kaju biscuit", "cashew biscuit|kaju biscuit|ಕಾಜು ಬಿಸ್ಕತ್|godambi biscuit|cashew cookies", { pop: true }),
  BS("Badam Biscuit", "ಬಾದಾಮಿ ಬಿಸ್ಕತ್", "baadaami biskat", "badam biscuit", "badam biscuit|almond biscuit|ಬಾದಾಮ್ ಬಿಸ್ಕತ್"),
  BS("Nankhatai", "ನಾನ್‌ಖಟಾಯಿ", "naankhataayi", "nankhatai", "nankhatai|nan khatai|ನಾನ್ ಖಟಾಯಿ|ನಾನ್ಕಟಾಯಿ"),
  BS("Choco Chip Cookies", "ಚೋಕೊ ಚಿಪ್ ಕುಕೀಸ್", "choco chip kukis", "choco chip cookies", "choco chip cookies|chocolate cookies|choco chip|ಚಾಕೊ ಚಿಪ್ಸ್ ಕುಕೀಸ್|cookies|ಕುಕೀಸ್"),
  BS("Fruit Biscuit", "ಫ್ರೂಟ್ ಬಿಸ್ಕತ್", "fruit biskat", "karachi biscuit", "fruit biscuit|karachi biscuit|ಕರಾಚಿ ಬಿಸ್ಕತ್|tutti frutti biscuit|fruit cookies"),
  BS("Ragi Biscuit", "ರಾಗಿ ಬಿಸ್ಕತ್", "raagi biskat", "ragi biscuit", "ragi biscuit|ragi cookies|ರಾಗಿ ಬಿಸ್ಕೆಟ್"),
  BS("Atta Biscuit", "ಗೋಧಿ ಬಿಸ್ಕತ್", "godhi biskat", "atta biscuit", "atta biscuit|wheat biscuit|godi biscuit|ಆಟಾ ಬಿಸ್ಕತ್"),
  BS("Milk Biscuit", "ಮಿಲ್ಕ್ ಬಿಸ್ಕತ್", "milk biskat", "milk biscuit", "milk biscuit|haalu biscuit|ಹಾಲಿನ ಬಿಸ್ಕತ್"),
  BS("Ghee Biscuit", "ತುಪ್ಪದ ಬಿಸ್ಕತ್", "tuppada biskat", "ghee biscuit", "ghee biscuit|tuppa biscuit|ಘೀ ಬಿಸ್ಕತ್"),
  BS("Masala Biscuit", "ಮಸಾಲ ಬಿಸ್ಕತ್", "masaala biskat", "masala biscuit", "masala biscuit|masale biscuit|ಮಸಾಲೆ ಬಿಸ್ಕತ್|methi biscuit|ಮೆಂತ್ಯ ಬಿಸ್ಕತ್"),
  BS("Badam Pista Cookies", "ಬಾದಾಮ್ ಪಿಸ್ತಾ ಕುಕೀಸ್", "baadaam pistaa kukis", "badam pista cookies", "badam pista cookies|pista cookies|ಪಿಸ್ತಾ ಬಿಸ್ಕತ್|pista biscuit"),
  BS("Coconut Macaroon", "ಕೊಬ್ಬರಿ ಮಕರೂನ್", "kobbari makaroon", "coconut macaroon", "macaroon|coconut macaroon|ಮಕರೂನ್|makrun"),
  BS("Biscuit Packet", "ಬಿಸ್ಕತ್ ಪ್ಯಾಕೆಟ್", "biskat paaket", "biscuit packet", "biscuit|biscuits|ಬಿಸ್ಕತ್|ಬಿಸ್ಕೆಟ್|biskat|biscuit packet|ಬಿಸ್ಕತ್ತು", PACKET),

  // ── Sweets (by the piece or the kilo) ──
  SW("Mysore Pak", "ಮೈಸೂರು ಪಾಕ್", "maisooru paak", "mysore pak", "mysore pak|mysorepak|ಮೈಸೂರ್ ಪಾಕ್|mysore paak|ಮೈಸೂರು ಪಾಕು", { pop: true }),
  SW("Ghee Mysore Pak", "ತುಪ್ಪದ ಮೈಸೂರು ಪಾಕ್", "tuppada maisooru paak", "ghee mysore pak", "ghee mysore pak|soft mysore pak|ತುಪ್ಪದ ಮೈಸೂರ್ ಪಾಕ್|ಘೀ ಮೈಸೂರ್ ಪಾಕ್", { pop: true }),
  SW("Dharwad Peda", "ಧಾರವಾಡ ಪೇಡ", "dhaaravaada peeda", "dharwad peda", "dharwad peda|dharwad pedha|ಧಾರವಾಡ ಪೇಡಾ|dharwadi peda", { pop: true }),
  SW("Milk Peda", "ಹಾಲಿನ ಪೇಡ", "haalina peeda", "doodh peda", "peda|ಪೇಡ|ಪೇಡಾ|milk peda|doodh peda|haalu peda|kesar peda|ಕೇಸರಿ ಪೇಡ", { pop: true }),
  SW("Gulab Jamun", "ಜಾಮೂನು", "jaamoonu", "gulab jamun", "gulab jamun|jamoon|ಜಾಮೂನ್|ಗುಲಾಬ್ ಜಾಮೂನ್|jamun|jamoonu|ಜಾಮೂನ", { pop: true }),
  SW("Kala Jamun", "ಕಾಲಾ ಜಾಮೂನು", "kaalaa jaamoonu", "kala jamun", "kala jamun|black jamun|ಕಾಲಾ ಜಾಮೂನ್|kala jamoon"),
  SW("Rasgulla", "ರಸಗುಲ್ಲ", "rasagulla", "rasgulla", "rasgulla|rasagolla|ರಸಗೊಲ್ಲ|rasagulla|ರಸ್ಗುಲ್ಲಾ", { pop: true }),
  SW("Rasmalai", "ರಸಮಲಾಯಿ", "rasamalaayi", "rasmalai", "rasmalai|rasamalai|ರಸ್ಮಲಾಯ್|ras malai"),
  SW("Jalebi", "ಜಿಲೇಬಿ", "jileebi", "jalebi", "jalebi|jilebi|ಜಿಲೆಬಿ|ಜಲೇಬಿ", PER_KG_FIRST),
  SW("Jahangir", "ಜಹಾಂಗೀರ್", "jahaangeer", "imarti", "jahangir|jangiri|jangri|imarti|ಜಾಂಗೀರ್|ಜಾಂಗ್ರಿ", PER_KG_FIRST),
  SW("Badusha", "ಬಾದುಷಾ", "baadushaa", "balushahi", "badusha|balushahi|ಬಾದುಷ|baadusha|ಬಾಲುಷಾಹಿ"),
  SW("Boondi Laddu", "ಬೂಂದಿ ಲಾಡು", "boondi laadu", "boondi ladoo", "laddu|ಲಾಡು|ladoo|boondi laddu|ಲಡ್ಡು|ಬೂಂದಿ ಲಡ್ಡು|boondi ladu", { pop: true }),
  SW("Motichoor Laddu", "ಮೋತಿಚೂರ್ ಲಾಡು", "moticoor laadu", "motichoor ladoo", "motichoor laddu|motichur ladoo|ಮೋತಿಚೂರ್ ಲಡ್ಡು"),
  SW("Besan Laddu", "ಕಡಲೆಹಿಟ್ಟಿನ ಉಂಡೆ", "kadalehittina unde", "besan ladoo", "besan laddu|besan ladoo|ಬೇಸನ್ ಲಾಡು|kadle hittu unde|ಕಡ್ಲೆಹಿಟ್ಟಿನ ಉಂಡೆ"),
  SW("Rava Laddu", "ರವೆ ಉಂಡೆ", "rave unde", "rava ladoo", "rava laddu|rava ladoo|ರವಾ ಲಾಡು|rave unde|ರವೆ ಲಾಡು"),
  SW("Dry Fruit Laddu", "ಡ್ರೈ ಫ್ರೂಟ್ ಲಾಡು", "drai fruit laadu", "dry fruit ladoo", "dry fruit laddu|dryfruit ladoo|ಡ್ರೈ ಫ್ರೂಟ್ಸ್ ಲಾಡು|dates laddu"),
  SW("Kaju Katli", "ಕಾಜು ಕತ್ಲಿ", "kaaju katli", "kaju katli", "kaju katli|kaju barfi|ಕಾಜು ಬರ್ಫಿ|kaju katri|ಗೋಡಂಬಿ ಬರ್ಫಿ|cashew barfi", { pop: true }),
  SW("Coconut Barfi", "ಕೊಬ್ಬರಿ ಮಿಠಾಯಿ", "kobbari mithaayi", "nariyal barfi", "coconut barfi|kobbari mithai|ಕಾಯಿ ಬರ್ಫಿ|kayi barfi|coconut burfi|ಕೊಬ್ಬರಿ ಬರ್ಫಿ"),
  SW("Milk Barfi", "ಹಾಲಿನ ಬರ್ಫಿ", "haalina barphi", "doodh barfi", "milk barfi|barfi|ಬರ್ಫಿ|burfi|doodh barfi|milk burfi"),
  SW("Kalakand", "ಕಲಾಕಂದ್", "kalaakand", "kalakand", "kalakand|kalakhand|ಕಲಾಕಂದ|milk cake|ಮಿಲ್ಕ್ ಕೇಕ್"),
  SW("Soan Papdi", "ಸೋನ್ ಪಾಪ್ಡಿ", "soon paapdi", "soan papdi", "soan papdi|son papdi|ಸೋನ್ ಪಪ್ಡಿ|sohan papdi|ಸೋಹನ್ ಪಾಪ್ಡಿ", { sizes: "1 box|per kg", def: "1 box" }),
  SW("Chiroti", "ಚಿರೋಟಿ", "chirooti", "chiroti", "chiroti|chirote|ಚಿರೋಟೆ"),
  SW("Holige", "ಹೋಳಿಗೆ", "hoolige", "puran poli", "holige|obbattu|ಒಬ್ಬಟ್ಟು|bele holige|ಬೇಳೆ ಹೋಳಿಗೆ|kayi holige|ಕಾಯಿ ಹೋಳಿಗೆ|puran poli|holge"),
  SW("Karadantu", "ಕರದಂಟು", "karadantu", "karadantu", "karadantu|gokak karadantu|ಗೋಕಾಕ್ ಕರದಂಟು|karadant"),
  SW("Kunda", "ಕುಂದಾ", "kundaa", "kunda", "kunda|belgaum kunda|ಬೆಳಗಾವಿ ಕುಂದಾ|ಕುಂದ"),
  SW("Carrot Halwa", "ಕ್ಯಾರೆಟ್ ಹಲ್ವಾ", "kyaaret halvaa", "gajar halwa", "carrot halwa|gajar halwa|ಗಜ್ಜರಿ ಹಲ್ವಾ|carrot halva"),
  SW("Kashi Halwa", "ಕಾಶಿ ಹಲ್ವಾ", "kaashi halvaa", "petha halwa", "kashi halwa|ash gourd halwa|ಕುಂಬಳಕಾಯಿ ಹಲ್ವಾ|kashi halva"),
  SW("Badam Halwa", "ಬಾದಾಮಿ ಹಲ್ವಾ", "baadaami halvaa", "badam halwa", "badam halwa|ಬಾದಾಮ್ ಹಲ್ವಾ|badam halva"),
  SW("Chum Chum", "ಚಮ್ ಚಮ್", "cham cham", "chum chum", "chum chum|cham cham|ಚಂ ಚಂ"),
  SW("Kova", "ಕೋವಾ", "koovaa", "khoya", "kova|khoya|ಖೋವಾ|kova sweet|gulkand kova"),
  SW("Kajjaya", "ಕಜ್ಜಾಯ", "kajjaaya", "adhirasam", "kajjaya|athirasam|adhirasam|ಕಜ್ಜಾಯ್"),
  SW("Shankarpali", "ಶಂಕರಪೋಳಿ", "shankarapooli", "shakarpara", "shankarpali|shakarpara|ಶಂಕರಪಾಳಿ|shankarpoli", PER_KG_FIRST),
  SW("Karjikayi", "ಕರ್ಜಿಕಾಯಿ", "karjikaayi", "gujiya", "karjikayi|karjikai|gujiya|ಕರಿಗಡುಬು|karigadubu"),

  // ── Savouries and mixture (loose, by weight or rupees) ──
  SV("Mixture", "ಮಿಕ್ಸ್ಚರ್", "mikschar", "namkeen", "mixture|ಮಿಕ್ಚರ್|mixcher|namkeen|ಮಿಕ್ಸರ್|khara mixture|ಖಾರ ಮಿಕ್ಸ್ಚರ್|mikchar", { pop: true }),
  SV("Madras Mixture", "ಮದ್ರಾಸ್ ಮಿಕ್ಸ್ಚರ್", "madraas mikschar", "madras mixture", "madras mixture|ಮದ್ರಾಸ್ ಮಿಕ್ಚರ್"),
  SV("Bombay Mixture", "ಬಾಂಬೆ ಮಿಕ್ಸ್ಚರ್", "baambe mikschar", "bombay mixture", "bombay mixture|ಬಾಂಬೆ ಮಿಕ್ಚರ್|chiwda|ಚಿವಡಾ"),
  SV("Avalakki Mixture", "ಅವಲಕ್ಕಿ ಮಿಕ್ಸ್ಚರ್", "avalakki mikschar", "poha chivda", "avalakki mixture|poha mixture|poha chivda|ಅವಲಕ್ಕಿ ಚೂಡಾ|avalakki chooda"),
  SV("Corn Flakes Mixture", "ಕಾರ್ನ್ ಫ್ಲೇಕ್ಸ್ ಮಿಕ್ಸ್ಚರ್", "corn flakes mikschar", "cornflakes chivda", "corn flakes mixture|cornflakes mixture|ಕಾರ್ನ್ ಮಿಕ್ಸ್ಚರ್"),
  SV("Khara Boondi", "ಖಾರ ಬೂಂದಿ", "khaara boondi", "namkeen boondi", "khara boondi|kara boondi|ಕಾರ ಬೂಂದಿ|boondi|ಬೂಂದಿ|masala boondi", { pop: true }),
  SV("Kodubale", "ಕೋಡುಬಳೆ", "koodubale", "kodubale", "kodubale|ಕೋಡ್ಬಳೆ|kodbale|ring murukku|ಕೋಡುಬಳೆ ಖಾರ", { pop: true }),
  SV("Chakli", "ಚಕ್ಕುಲಿ", "chakkuli", "chakli", "chakli|chakkuli|ಚಕ್ಲಿ|murukku|ಮುರುಕು|chakkli", { pop: true }),
  SV("Nippattu", "ನಿಪ್ಪಟ್ಟು", "nippattu", "thattai", "nippattu|nippat|ನಿಪ್ಪಟ್|thattai|ಚಿಪ್ಪಟ್ಟು", { pop: true }),
  SV("Khara Sev", "ಖಾರ ಸೇವ್", "khaara seev", "sev", "khara sev|sev|ಸೇವ್|kara sev|ಕಾರ ಸೇವ್|om podi|ಓಂ ಪುಡಿ|omapodi|ಓಮಪುಡಿ"),
  SV("Kara Kadale", "ಖಾರ ಕಡಲೆ", "khaara kadale", "masala chana", "kara kadale|khara kadle|ಖಾರ ಕಡ್ಲೆ|masala chana|chana dal fry|ಕಡಲೆಬೇಳೆ ಖಾರ"),
  SV("Masala Groundnut", "ಮಸಾಲ ಕಡಲೆಕಾಯಿ", "masaala kadalekaayi", "masala peanut", "masala groundnut|masala peanut|ಮಸಾಲ ಕಡ್ಲೆಕಾಯಿ|masala kadlekai|ಖಾರ ಕಡಲೆಕಾಯಿ"),
  SV("Congress Kadlekai", "ಕಾಂಗ್ರೆಸ್ ಕಡಲೆಕಾಯಿ", "kaangres kadalekaayi", "congress peanut", "congress kadlekai|congress peanut|ಕಾಂಗ್ರೆಸ್ ಕಡ್ಲೆಕಾಯಿ|congress", { pop: true }),
  SV("Banana Chips", "ಬಾಳೆಕಾಯಿ ಚಿಪ್ಸ್", "baalekaayi chips", "kela chips", "banana chips|balekai chips|ನೇಂದ್ರ ಚಿಪ್ಸ್|kerala chips|ಬಾಳೆಕಾಯ್ ಚಿಪ್ಸ್|nendra chips", { pop: true }),
  SV("Potato Chips", "ಆಲೂ ಚಿಪ್ಸ್", "aaloo chips", "aloo chips", "potato chips|aloo chips|ಆಲೂಗಡ್ಡೆ ಚಿಪ್ಸ್|chips|ಚಿಪ್ಸ್|batate chips"),
  SV("Tapioca Chips", "ಮರಗೆಣಸು ಚಿಪ್ಸ್", "maragenasu chips", "tapioca chips", "tapioca chips|kappa chips|ಕಪ್ಪ ಚಿಪ್ಸ್"),
  SV("Masala Cashew", "ಮಸಾಲ ಗೋಡಂಬಿ", "masaala godambi", "masala kaju", "masala cashew|masala kaju|ಮಸಾಲ ಕಾಜು|fried cashew"),
  SV("Kharjura Roll", "ಖರ್ಜೂರ ರೋಲ್", "kharjoora rol", "dates roll", "dates roll|kharjura roll|ಖರ್ಜೂರದ ರೋಲ್", { sizes: "1 piece|per kg", def: "1 piece" }),
  SV("Hurigadale", "ಹುರಿಗಡಲೆ", "hurigadale", "bhuna chana", "hurigadale|putani|ಪುಟಾಣಿ|hurikadle"),
  SV("Mandakki", "ಮಂಡಕ್ಕಿ", "mandakki", "murmura", "mandakki|puffed rice|murmura|ಕಡ್ಲೆಪುರಿ|kadlepuri|churumuri mandakki"),

  // ── Drinks and more ──
  DR("Tea", "ಟೀ", "tee", "chai", "tea|ಟೀ|chai|ಚಾಯ್|chaha|ಚಹಾ|ಚಹ", { pop: true }),
  DR("Coffee", "ಕಾಫಿ", "kaafi", "coffee", "coffee|ಕಾಫಿ|kaapi|ಕಾಪಿ|filter coffee", { pop: true }),
  DR("Badam Milk", "ಬಾದಾಮಿ ಹಾಲು", "baadaami haalu", "badam doodh", "badam milk|badami haalu|ಬಾದಾಮ್ ಮಿಲ್ಕ್|badam haalu", { unit: "glass" }),
  DR("Milkshake", "ಮಿಲ್ಕ್ ಶೇಕ್", "milk sheek", "milkshake", "milkshake|milk shake|ಮಿಲ್ಕ್‌ಶೇಕ್|shake", { unit: "glass" }),
  DR("Cool Drink", "ಕೂಲ್ ಡ್ರಿಂಕ್ಸ್", "cool drinks", "cold drink", "cool drink|cool drinks|soft drink|ಕೂಲ್ ಡ್ರಿಂಕ್|cold drink", PIECE),
  DR("Water Bottle", "ನೀರಿನ ಬಾಟಲ್", "neerina baatal", "paani bottle", "water bottle|bisleri|ನೀರು ಬಾಟಲ್|mineral water|ವಾಟರ್ ಬಾಟಲ್", PIECE),
  DR("Ice Cream Cup", "ಐಸ್ ಕ್ರೀಮ್", "ice cream", "ice cream", "ice cream|icecream|ಐಸ್‌ಕ್ರೀಮ್|ಐಸ್ಕ್ರೀಮ್|ice cream cup|cone ice cream|ಕೋನ್ ಐಸ್ ಕ್ರೀಮ್"),
  DR("Chocolate", "ಚಾಕೊಲೇಟ್", "chaakoleet", "chocolate", "chocolate|ಚಾಕಲೇಟ್|dairy milk|ಡೈರಿ ಮಿಲ್ಕ್|choclate|ಚಾಕ್ಲೇಟ್", PIECE),
  DR("Birthday Candles", "ಕ್ಯಾಂಡಲ್", "kyaandal", "candle", "candle|candles|birthday candle|ಮೇಣದಬತ್ತಿ|ಕ್ಯಾಂಡಲ್ಸ್", PACKET),
  DR("Eggs", "ಮೊಟ್ಟೆ", "motte", "anda", "egg|eggs|ಎಗ್|motte|anda|ಮೊಟ್ಟಿ", { sizes: "1 piece|1 dozen", def: "1 piece" }),
  DR("Milk Packet", "ಹಾಲು", "haalu", "doodh", "milk|haalu|ಹಾಲು ಪ್ಯಾಕೆಟ್|milk packet|nandini milk|ನಂದಿನಿ ಹಾಲು", { sizes: "500 ml|1 l", def: "500 ml" }),
  DR("Curd Packet", "ಮೊಸರು", "mosaru", "dahi", "curd|mosaru|dahi|ಮೊಸರು ಪ್ಯಾಕೆಟ್|curd packet", { sizes: "200 g|500 g", def: "500 g" }),
];
