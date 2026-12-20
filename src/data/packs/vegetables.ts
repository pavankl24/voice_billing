// Vegetables and fruits pack: what a Karnataka tarakari / hannu angadi and a push-cart
// sell, with the names said at the counter: English · Kannada script · Kannada in Latin
// letters · Hindi · other names (also how a Kannada speech recogniser writes them:
// "ಟೊಮ್ಯಾಟೊ", "ಟಮಾಟರ್", "tamato").
//
// How each is sold:
//   loose (per kg)        most vegetables and fruits: "ಅರ್ಧ ಕೆಜಿ ಟೊಮೆಟೊ", "ಕಾಲು ಕೆಜಿ ಮೆಣಸಿನಕಾಯಿ",
//                         and by rupees: "ಹತ್ತು ರೂಪಾಯಿ ಶುಂಠಿ" (₹10 worth)
//   "1 bunch"             greens and herbs (ಕಟ್ಟು): "ಎರಡು ಕಟ್ಟು ಪಾಲಕ್", "ಹತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ" (₹10 of bunches)
//   "1 piece"             coconut, lemon, corn, cauliflower, pineapple…: "ಐದು ನಿಂಬೆಹಣ್ಣು"
//   "1 dozen" / "per kg"  bananas, oranges, mangoes: "ಎರಡು ಡಜನ್ ಬಾಳೆಹಣ್ಣು", "ಒಂದು ಕೆಜಿ ಬಾಳೆಹಣ್ಣು"
//   "per kg" / "1 piece"  pumpkin, ash gourd, watermelon, papaya, jackfruit (whole or cut)
// No prices: every shop sets its own. `popular` = ticked by default.
import { packSection } from "./make";
import type { PackItem } from "./index";

const section = packSection("vg");
const G = section("Leafy greens and herbs", { sizes: "1 bunch" });
const V = section("Vegetables", { loose: true });
const R = section("Roots and tubers", { loose: true });
const F = section("Fruits", { loose: true });
const S = section("Seasonal", { loose: true });

const PIECE = { sizes: "1 piece" };
const DOZEN = { sizes: "1 dozen|per kg", def: "1 dozen" };
const KG_OR_DOZEN = { sizes: "per kg|1 dozen", def: "per kg" };
const KG_OR_PIECE = { sizes: "per kg|1 piece", def: "per kg" };
const PIECE_OR_KG = { sizes: "1 piece|per kg", def: "1 piece" };

export const VEGETABLES_PACK: PackItem[] = [
  // ── Leafy greens and herbs (by the bunch) ──
  G("Coriander", "ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪು", "kottambari soppu", "dhaniya patta",
    "kothambari|kottambari|ಕೊತ್ತಂಬರಿ|coriander leaves|dhaniya|dhania|ಕೊತ್ತುಂಬರಿ|kothmir|cilantro|kothambari soppu|ಕೊತ್ತಮರಿ", { pop: true }),
  G("Mint", "ಪುದೀನ", "pudeena", "pudina", "pudina|ಪುದಿನ|ಪುದೀನಾ|mint leaves|pudina soppu|pudeena soppu", { pop: true }),
  G("Curry Leaves", "ಕರಿಬೇವು", "karibevu", "kadi patta", "curry leaf|karibevu soppu|ಕರಿಬೇವಿನ ಸೊಪ್ಪು|kari bevu|ಕರಿಬೇವ್|kadi patta|karibevina soppu", { pop: true }),
  G("Spinach", "ಪಾಲಕ್ ಸೊಪ್ಪು", "paalak soppu", "palak", "palak|ಪಾಲಕ್|spinach|paalak|palak soppu|ಪಾಲಕ", { pop: true }),
  G("Dill Leaves", "ಸಬ್ಬಸಿಗೆ ಸೊಪ್ಪು", "sabbasige soppu", "suva bhaji", "sabbasige|ಸಬ್ಬಸಿಗೆ|sabsige|ಸಬ್ಸಿಗೆ|dill|shepu|suva", { pop: true }),
  G("Fenugreek Leaves", "ಮೆಂತ್ಯ ಸೊಪ್ಪು", "menthya soppu", "methi", "methi|methi leaves|ಮೆಂತೆ ಸೊಪ್ಪು|menthe soppu|ಮೆಂತ್ಯೆ ಸೊಪ್ಪು|menthya|methi bhaji", { pop: true }),
  G("Amaranth Leaves", "ದಂಟಿನ ಸೊಪ್ಪು", "dantina soppu", "chaulai", "dantu soppu|ದಂಟು ಸೊಪ್ಪು|dantina|amaranth|chaulai|dantu", { pop: true }),
  G("Red Amaranth", "ಹರಿವೆ ಸೊಪ್ಪು", "harive soppu", "lal chaulai", "harive|ಹರಿವೆ|red amaranth|harive soppu|keerai", { pop: true }),
  G("Spring Onion", "ಈರುಳ್ಳಿ ಸೊಪ್ಪು", "eerulli soppu", "hara pyaaz", "spring onion|ಸ್ಪ್ರಿಂಗ್ ಆನಿಯನ್|onion leaves|ulli soppu|green onion|eerulli soppu|ಉಳ್ಳಾಗಡ್ಡಿ ಸೊಪ್ಪು", { pop: true }),
  G("Gongura", "ಪುಂಡಿ ಸೊಪ್ಪು", "pundi soppu", "gongura", "gongura|ಗೊಂಗುರ|pundi|ಪುಂಡಿ|sorrel leaves|pundi palle"),
  G("Drumstick Leaves", "ನುಗ್ಗೆ ಸೊಪ್ಪು", "nugge soppu", "moringa patta", "moringa leaves|nugge ele|ನುಗ್ಗೆ ಎಲೆ|nugge soppu|drumstick leaf"),
  G("Agathi Leaves", "ಅಗಸೆ ಸೊಪ್ಪು", "agase soppu", "agasti patta", "agase|agathi|agathi keerai|ಅಗಸೆ ಎಲೆ"),
  G("Chukka Leaves", "ಚುಕ್ಕೆ ಸೊಪ್ಪು", "chukke soppu", "khatta palak", "chukke|chukka|chukka kura|chukki soppu"),
  G("Honagone Leaves", "ಹೊನಗೊನೆ ಸೊಪ್ಪು", "honagone soppu", "ponnaganti", "honagone|ಹೊನಗನ್ನೆ ಸೊಪ್ಪು|ponnaganti|honagonne"),
  G("Malabar Spinach", "ಬಸಳೆ ಸೊಪ್ಪು", "basale soppu", "poi saag", "basale|ಬಸಳೆ|basale soppu|malabar spinach|poi"),
  G("Colocasia Leaves", "ಕೆಸುವಿನ ಎಲೆ", "kesuvina ele", "arbi patta", "kesu ele|ಕೆಸು ಎಲೆ|patrode ele|ಪತ್ರೊಡೆ ಎಲೆ|arbi leaves|kesuvina soppu"),
  G("Lettuce", "ಲೆಟ್ಯೂಸ್", "letyoos", "salad patta", "lettuce|ಲೆಟಿಸ್|salad leaves"),
  G("Banana Leaf", "ಬಾಳೆ ಎಲೆ", "baale ele", "kele ka patta", "banana leaf|bale ele|ಬಾಳೆಲೆ|baale ele|banana leaves", { sizes: "1 piece|1 bunch", def: "1 piece", pop: true }),

  // ── Vegetables (per kg unless said) ──
  V("Tomato", "ಟೊಮೆಟೊ", "tometo", "tamatar",
    "tomato|ಟೊಮ್ಯಾಟೊ|ಟೊಮೇಟೊ|ಟಮಾಟರ್|tamato|ಟೊಮಾಟೊ|ಟೊಮೆಟೋ|tomatoes|tamatar|ಟಮೋಟ|ಟೊಮ್ಯಾಟೋ", { pop: true }),
  V("Green Chilli", "ಹಸಿ ಮೆಣಸಿನಕಾಯಿ", "hasi menasinakaayi", "hari mirch",
    "green chilli|menasinakai|ಮೆಣಸಿನಕಾಯಿ|chilli|ಹಸಿಮೆಣಸಿನಕಾಯಿ|mirchi|menasinkai|ಮೆಣಸಿನ್ಕಾಯಿ|hasi menasu|ಹಸಿ ಮೆಣಸು|green chillies|ಮೆಣಸಿನಕಾಯ್", { pop: true }),
  V("Capsicum", "ದೊಣ್ಣೆ ಮೆಣಸಿನಕಾಯಿ", "donne menasinakaayi", "shimla mirch",
    "capsicum|ಕ್ಯಾಪ್ಸಿಕಂ|ಕ್ಯಾಪ್ಸಿಕಮ್|donne menasu|ದೊಣ್ಣೆ ಮೆಣಸು|shimla mirchi|kapsikam|green capsicum|bell pepper", { pop: true }),
  V("Coloured Capsicum", "ಬಣ್ಣದ ಕ್ಯಾಪ್ಸಿಕಂ", "bannada capsicum", "lal peeli shimla mirch", "red capsicum|yellow capsicum|colour capsicum|ಕೆಂಪು ಕ್ಯಾಪ್ಸಿಕಂ|ಹಳದಿ ಕ್ಯಾಪ್ಸಿಕಂ"),
  V("Bajji Chilli", "ಬಜ್ಜಿ ಮೆಣಸಿನಕಾಯಿ", "bajji menasinakaayi", "bhavnagri mirch", "bajji mirchi|bajji menasu|ಬಜ್ಜಿ ಮೆಣಸು|bajji chilli|ಬಜ್ಜಿ ಮಿರ್ಚಿ"),
  V("Brinjal", "ಬದನೆಕಾಯಿ", "badanekaayi", "baingan",
    "brinjal|badanekai|ಬದನೆ|eggplant|baingan|ಬದ್ನೇಕಾಯಿ|badne kai|ಬದನೇಕಾಯಿ|badanekayi|ಬದನೆಕಾಯ್|badane", { pop: true }),
  V("Ladies Finger", "ಬೆಂಡೆಕಾಯಿ", "bendekaayi", "bhindi", "bhindi|okra|ladies finger|bendekai|ಬೆಂಡೆ|lady finger|ಬೆಂಡಿಕಾಯಿ|bende|ಬೆಂಡೇಕಾಯಿ", { pop: true }),
  V("Beans", "ಹುರುಳಿಕಾಯಿ", "hurulikaayi", "beans", "beans|ಬೀನ್ಸ್|french beans|hurulikai|ಹುರಳಿಕಾಯಿ|green beans|ಬೀನ್ಸು|ಹುರುಳಿಕಾಯ್", { pop: true }),
  V("Cluster Beans", "ಗೋರಿಕಾಯಿ", "gorikaayi", "gawar phali", "gorikai|guar|gavar|cluster beans|ಗೋರಿಕಾಯ್|gawar|ಗೋರಿಕಾಯಿ ಬೀನ್ಸ್", { pop: true }),
  V("Flat Beans", "ಚಪ್ಪರದ ಅವರೆಕಾಯಿ", "chapparada avarekaayi", "sem phali", "chapparada avare|flat beans|sem phali|ಚಪ್ಪರದವರೆ|broad beans|chappara avarekai"),
  V("Long Beans", "ಅಲಸಂದೆಕಾಯಿ", "alasandekaayi", "lobia phali", "alasande|long beans|yard long beans|ಅಲಸಂದೆ|alsande kai|chawli"),
  V("Double Beans", "ಡಬಲ್ ಬೀನ್ಸ್", "double beans", "lima beans", "double beans|ಡಬ್ಬಲ್ ಬೀನ್ಸ್|lima beans|ಸೀಮೆ ಅವರೆ|seeme avare"),
  V("Green Peas", "ಹಸಿ ಬಟಾಣಿ", "hasi bataani", "hari matar", "green peas|peas|matar|batani|ಬಟಾಣಿ|ಬಟಾಣಿ ಕಾಳು|hasi batani|ಗ್ರೀನ್ ಪೀಸ್|bataani", { pop: true }),
  V("Cabbage", "ಎಲೆಕೋಸು", "elekosu", "patta gobhi", "cabbage|ಕ್ಯಾಬೇಜ್|kosu|ಕೋಸು|patta gobi|elekos|ಎಲೆ ಕೋಸು|kyabej", { pop: true }),
  V("Cauliflower", "ಹೂಕೋಸು", "hookosu", "phool gobhi", "cauliflower|gobi|ಗೋಬಿ|hukosu|ಕಾಲಿಫ್ಲವರ್|phool gobi|hoo kosu|ಹೂ ಕೋಸು|cauli flower", { ...PIECE_OR_KG, pop: true }),
  V("Knol Khol", "ನವಿಲುಕೋಸು", "navilukosu", "ganth gobhi", "knol khol|navilu kosu|kohlrabi|ಗಡ್ಡೆಕೋಸು|gadde kosu|ನವಿಲು ಕೋಸು|nool kol"),
  V("Broccoli", "ಬ್ರೊಕೊಲಿ", "brokoli", "broccoli", "broccoli|ಬ್ರೋಕೋಲಿ|brokli|ಬ್ರೊಕೋಲಿ"),
  V("Cucumber", "ಸೌತೆಕಾಯಿ", "sautekaayi", "kheera", "cucumber|southekai|ಸೌತೆ|kheera|ಸವತೆಕಾಯಿ|savtekai|ಸೌತೇಕಾಯಿ|southe kai|khira", { pop: true }),
  V("Mangalore Cucumber", "ಮಂಗಳೂರು ಸೌತೆಕಾಯಿ", "mangaluru sautekaayi", "pila kheera", "magge|ಮಗ್ಗೆ|madras southekai|yellow cucumber|mangalore southekai|dosakaya"),
  V("Bitter Gourd", "ಹಾಗಲಕಾಯಿ", "haagalakaayi", "karela", "bitter gourd|hagalakai|karela|ಹಾಗಲ|haagal|ಹಾಗಲಕಾಯ್|hagal kai|karala", { pop: true }),
  V("Spine Gourd", "ಮಡಹಾಗಲಕಾಯಿ", "madahaagalakaayi", "kantola", "kantola|spine gourd|madahagalakai|ಮಡ ಹಾಗಲ|kakrol"),
  V("Bottle Gourd", "ಸೋರೆಕಾಯಿ", "sorekaayi", "lauki", "bottle gourd|sorekai|lauki|dudhi|ಸೋರೆ|ghiya|ಸೋರೇಕಾಯಿ|sore kai", { pop: true }),
  V("Ridge Gourd", "ಹೀರೆಕಾಯಿ", "heerekaayi", "turai", "ridge gourd|heerekai|ಹೀರೇಕಾಯಿ|turai|tori|hirekai|ಹೀರೆ", { pop: true }),
  V("Snake Gourd", "ಪಡವಲಕಾಯಿ", "padavalakaayi", "chichinda", "snake gourd|padavalakai|ಪಡುವಲಕಾಯಿ|padavala|chichinda|padval|ಪಡವಲ", { pop: true }),
  V("Ivy Gourd", "ತೊಂಡೆಕಾಯಿ", "tondekaayi", "kundru", "ivy gourd|tondekai|tindora|kundru|ತೊಂಡೇಕಾಯಿ|tondli|tonde kai|ತೊಂಡೆ", { pop: true }),
  V("Ash Gourd", "ಬೂದುಕುಂಬಳಕಾಯಿ", "boodukumbalakaayi", "petha",
    "ash gourd|budu kumbalakai|white pumpkin|petha|ಬೂದುಗುಂಬಳ|boodu kumbala|ಬೂದು ಕುಂಬಳಕಾಯಿ|budugumbala", { ...KG_OR_PIECE, pop: true }),
  V("Pumpkin", "ಸಿಹಿಕುಂಬಳಕಾಯಿ", "sihikumbalakaayi", "kaddu",
    "pumpkin|kumbalakai|ಕುಂಬಳಕಾಯಿ|kaddu|sihi kumbala|ಚೀನಿಕಾಯಿ|chinikai|yellow pumpkin|ಸಿಹಿ ಕುಂಬಳಕಾಯಿ|kumbala", { ...KG_OR_PIECE, pop: true }),
  V("Chow Chow", "ಸೀಮೆ ಬದನೆಕಾಯಿ", "seeme badanekaayi", "chayote", "chow chow|chayote|ಚೌ ಚೌ|seeme badane|bangalore brinjal|ಸೀಮೆಬದನೆ|ಚೌಚೌ|chouchou", { pop: true }),
  V("Drumstick", "ನುಗ್ಗೆಕಾಯಿ", "nuggekaayi", "sahjan", "drumstick|nuggekai|ನುಗ್ಗೆ|moringa|sahjan|nugge kai|ನುಗ್ಗೇಕಾಯಿ|drum stick|nugge", { pop: true }),
  V("Raw Banana", "ಬಾಳೆಕಾಯಿ", "baalekaayi", "kaccha kela", "raw banana|plantain|balekai|kacha kela|ಬಾಳೇಕಾಯಿ|bale kai|baale kaayi", { ...PIECE_OR_KG, pop: true }),
  V("Banana Stem", "ಬಾಳೆ ದಿಂಡು", "baale dindu", "kele ka tana", "banana stem|bale dindu|ದಿಂಡು|dindu|baale dindu", PIECE),
  V("Banana Flower", "ಬಾಳೆ ಹೂವು", "baale hoovu", "kele ka phool", "banana flower|bale hoovu|ಬಾಳೆಹೂ|bale hoo|banana blossom", PIECE),
  V("Lemon", "ನಿಂಬೆಹಣ್ಣು", "nimbehannu", "nimbu",
    "lemon|nimbe|ನಿಂಬೆ|nimbu|lime|limbu|ನಿಂಬೆಕಾಯಿ|nimbe hannu|ನಿಂಬೆ ಹಣ್ಣು|lemons|ಲಿಂಬೆಹಣ್ಣು|limbe hannu", { ...PIECE, pop: true }),
  V("Coconut", "ತೆಂಗಿನಕಾಯಿ", "tenginakaayi", "nariyal", "coconut|kaayi|ಕಾಯಿ|nariyal|tengina kai|ತೆಂಗಿನ ಕಾಯಿ|kobri kai|thengina kayi|ತೆಂಗಿನಕಾಯ್", { ...PIECE, pop: true }),
  V("Sweet Corn", "ಮೆಕ್ಕೆಜೋಳ", "mekkejoola", "bhutta", "sweet corn|ಸ್ವೀಟ್ ಕಾರ್ನ್|corn|bhutta|ಜೋಳದ ತೆನೆ|makka|mekke jola|ಮೆಕ್ಕೆ ಜೋಳ|jolada tene|ಕಾರ್ನ್", { ...PIECE, pop: true }),
  V("Baby Corn", "ಬೇಬಿ ಕಾರ್ನ್", "baby corn", "baby corn", "baby corn|ಬೇಬಿಕಾರ್ನ್|babycorn", { sizes: "1 packet|per kg", def: "1 packet" }),
  V("Mushroom", "ಅಣಬೆ", "anabe", "khumb", "mushroom|ಮಶ್ರೂಮ್|anabe|khumbi|mushrooms|ಅಣಬೆ ಪ್ಯಾಕೆಟ್|nayi kode", { sizes: "1 packet|per kg", def: "1 packet", pop: true }),
  V("Mixed Vegetables Pack", "ಮಿಕ್ಸ್ ತರಕಾರಿ", "mix tarakaari", "mixed sabzi", "mixed vegetables|sambar vegetables|ಸಾಂಬಾರ್ ತರಕಾರಿ|mix tarakari|cut vegetables|ಮಿಕ್ಸ್ ವೆಜಿಟೇಬಲ್", { sizes: "1 packet" }),
  V("Turkey Berry", "ಸುಂಡೆಕಾಯಿ", "sundekaayi", "bhurat", "sundekai|sundakkai|turkey berry|ಸುಂಡೆ|sunde kai"),
  V("Bird's Eye Chilli", "ಗಾಂಧಾರಿ ಮೆಣಸಿನಕಾಯಿ", "gaandhaari menasinakaayi", "dhani mirch", "gandhari menasu|bird eye chilli|ಗಾಂಧಾರಿ ಮೆಣಸು|kanthari"),

  // ── Roots and tubers ──
  R("Onion", "ಈರುಳ್ಳಿ", "eerulli", "pyaaz",
    "onion|ಉಳ್ಳಾಗಡ್ಡಿ|ullagaddi|irulli|kanda|pyaz|ಉಳ್ಳಿ|onions|eerulli|ಈರುಳ್ಳಿಗಡ್ಡೆ|ulli|ಈರುಳ್ಳ|neerulli|ನೀರುಳ್ಳಿ|pyaj", { pop: true }),
  R("Small Onion", "ಸಾಂಬಾರ್ ಈರುಳ್ಳಿ", "saambaar eerulli", "chhote pyaaz", "sambar onion|small onion|shallots|chota pyaz|ಸಣ್ಣ ಈರುಳ್ಳಿ|sanna eerulli|sambar eerulli|ಚಿಕ್ಕ ಈರುಳ್ಳಿ", { pop: true }),
  R("Potato", "ಆಲೂಗಡ್ಡೆ", "aaloogadde", "aloo",
    "potato|aloo|ಬಟಾಟೆ|batate|alugadde|ಆಲೂ|ಆಲುಗಡ್ಡೆ|batata|potatoes|aalu gadde|ಆಲೂ ಗಡ್ಡೆ|ಬಟಾಟಿ", { pop: true }),
  R("Baby Potato", "ಸಣ್ಣ ಆಲೂಗಡ್ಡೆ", "sanna aaloogadde", "chhote aloo", "baby potato|small potato|ಬೇಬಿ ಆಲೂ|baby aloo|sanna aloo"),
  R("Garlic", "ಬೆಳ್ಳುಳ್ಳಿ", "bellulli", "lahsun", "garlic|bellulli|ಬಳ್ಳೊಳ್ಳಿ|lahsun|lasun|ballolli|ಬೆಳ್ಳುಳ್ಳ|bellulli gadde|lehsun", { pop: true }),
  R("Ginger", "ಶುಂಠಿ", "shunti", "adrak", "ginger|shunti|ಶುಂಟಿ|adrak|hasi shunti|ಹಸಿ ಶುಂಠಿ|adrakh|shunthi", { pop: true }),
  R("Carrot", "ಗಜ್ಜರಿ", "gajjari", "gajar", "carrot|ಕ್ಯಾರೆಟ್|gajar|carret|ಕ್ಯಾರೆಟ್ಟು|carrots|ಕ್ಯಾರಟ್|kyaret|gajjari", { pop: true }),
  R("Beetroot", "ಬೀಟ್‌ರೂಟ್", "beetroot", "chukandar", "beetroot|beet|ಬೀಟ್ರೂಟ್|chukandar|ಬೀಟ್ ರೂಟ್|beet root|bitroot", { pop: true }),
  R("Radish", "ಮೂಲಂಗಿ", "moolangi", "mooli", "radish|mooli|mullangi|ಮುಲ್ಲಂಗಿ|moolangi|ಮೂಲಂಗೀ|muli", { pop: true }),
  R("Sweet Potato", "ಗೆಣಸು", "genasu", "shakarkand", "sweet potato|genasu|ಸಿಹಿ ಗೆಣಸು|shakarkandi|ಗೆಣಸ್|sihi genasu", { pop: true }),
  R("Tapioca", "ಮರಗೆಣಸು", "maragenasu", "kasaava", "tapioca|cassava|mara genasu|ಕಪ್ಪ|kappa|ಮರ ಗೆಣಸು"),
  R("Elephant Yam", "ಸುವರ್ಣಗಡ್ಡೆ", "suvarnagadde", "suran", "yam|elephant yam|suran|suvarna gadde|ಸುರಣ|jimikand|ಸುವರ್ಣ ಗಡ್ಡೆ"),
  R("Colocasia", "ಕೆಸುವಿನ ಗಡ್ಡೆ", "kesuvina gadde", "arbi", "arbi|colocasia|kesu gadde|taro|ಕೆಸುಗಡ್ಡೆ|ಕೆಸು ಗಡ್ಡೆ|arvi"),
  R("Peeled Garlic", "ಸುಲಿದ ಬೆಳ್ಳುಳ್ಳಿ", "sulida bellulli", "chhila lahsun", "peeled garlic|sulida bellulli|garlic peeled|ಸುಲಿದ ಬಳ್ಳೊಳ್ಳಿ"),
  R("Raw Turmeric", "ಹಸಿ ಅರಿಶಿನ", "hasi arishina", "kacchi haldi", "raw turmeric|hasi arishina|kacchi haldi|ಹಸಿ ಅರಿಶಿಣ|fresh turmeric"),

  // ── Fruits ──
  F("Banana", "ಬಾಳೆಹಣ್ಣು", "baalehannu", "kela",
    "banana|bale hannu|kela|ಬಾಳೆ ಹಣ್ಣು|balehannu|ಬಾಳೆಹಣ್ಣ|bananas|baale hannu|ಬಾಳೇಹಣ್ಣು|kele", { ...DOZEN, pop: true }),
  F("Yelakki Banana", "ಏಲಕ್ಕಿ ಬಾಳೆಹಣ್ಣು", "elakki baalehannu", "elaichi kela", "yelakki bale|ಏಲಕ್ಕಿ ಬಾಳೆ|elakki bale|yelakki banana|ಯಾಲಕ್ಕಿ ಬಾಳೆ|elakki balehannu", { ...DOZEN, pop: true }),
  F("Robusta Banana", "ಪಚ್ಚ ಬಾಳೆಹಣ್ಣು", "pachcha baalehannu", "hara kela", "pachha bale|robusta|ಪಚ್ಚಬಾಳೆ|pacha bale|robusta banana|ಪಚ್ಚ ಬಾಳೆ", DOZEN),
  F("Nendran Banana", "ನೇಂದ್ರ ಬಾಳೆಹಣ್ಣು", "neendra baalehannu", "nendran kela", "nendra bale|nendran|kerala banana|ನೇಂದ್ರ ಬಾಳೆ|nendra", KG_OR_DOZEN),
  F("Red Banana", "ಚಂದ್ರ ಬಾಳೆಹಣ್ಣು", "chandra baalehannu", "lal kela", "red banana|chandra bale|ಕೆಂಪು ಬಾಳೆ|kempu bale|ಚಂದ್ರ ಬಾಳೆ", DOZEN),
  F("Rasabale", "ರಸಬಾಳೆ", "rasabaale", "rasthali kela", "rasa bale|nanjangud rasabale|ನಂಜನಗೂಡು ರಸಬಾಳೆ|rasthali", DOZEN),
  F("Apple", "ಸೇಬು", "sebu", "seb", "apple|ಆಪಲ್|sebu hannu|ಸೇಬುಹಣ್ಣು|seb|aapal|apples|ಸೇಬು ಹಣ್ಣು|ಆಪಲ್ ಹಣ್ಣು", { pop: true }),
  F("Orange", "ಕಿತ್ತಳೆಹಣ್ಣು", "kittalehannu", "santra", "orange|kittale|ಕಿತ್ತಳೆ|santra|ಆರೆಂಜ್|narangi|ಕಿತ್ತಲೆ|kittale hannu|oranges|ಕಿತ್ತಳೆ ಹಣ್ಣು", { ...KG_OR_DOZEN, pop: true }),
  F("Mosambi", "ಮೂಸಂಬಿ", "moosambi", "mosambi", "mosambi|sweet lime|ಮೋಸಂಬಿ|musambi|ಮೊಸಂಬಿ|moosambi|mausambi", { pop: true }),
  F("Grapes", "ದ್ರಾಕ್ಷಿ", "draakshi", "angoor", "grapes|draksha|ದ್ರಾಕ್ಷಿಹಣ್ಣು|angur|green grapes|ದ್ರಾಕ್ಷೆ|drakshi|ದ್ರಾಕ್ಷಿ ಹಣ್ಣು", { pop: true }),
  F("Black Grapes", "ಕಪ್ಪು ದ್ರಾಕ್ಷಿ", "kappu draakshi", "kaale angoor", "black grapes|kappu draksha|kala angur|ಕರಿ ದ್ರಾಕ್ಷಿ|kari drakshi"),
  F("Pomegranate", "ದಾಳಿಂಬೆ", "daalimbe", "anaar", "pomegranate|dalimbe|anar|ದಾಳಿಂಬೆಹಣ್ಣು|anaar|ದಾಳಿಂಬೆ ಹಣ್ಣು|dalimbe hannu", { pop: true }),
  F("Papaya", "ಪರಂಗಿಹಣ್ಣು", "parangihannu", "papita", "papaya|parangi|ಪಪ್ಪಾಯ|papita|ಪರಂಗಿ|pappaya|ಪಪಾಯ|parangi hannu", { ...KG_OR_PIECE, pop: true }),
  F("Watermelon", "ಕಲ್ಲಂಗಡಿ", "kallangadi", "tarbooz", "watermelon|kallangadi hannu|tarbuz|ಕಲ್ಲಂಗಡಿಹಣ್ಣು|ವಾಟರ್ ಮೆಲನ್|kallangadi|tarbooj", { ...KG_OR_PIECE, pop: true }),
  F("Muskmelon", "ಕರಬೂಜ", "karabooja", "kharbooja", "muskmelon|kharbuja|ಖರಬೂಜ|karbuja|musk melon|karbooja", { pop: true }),
  F("Pineapple", "ಅನಾನಸ್", "anaanas", "ananas", "pineapple|ananas|ಅನಾನಸ್ಸು|painapple|ಪೈನಾಪಲ್|anasa", { ...PIECE, pop: true }),
  F("Guava", "ಸೀಬೆಹಣ್ಣು", "seebehannu", "amrood", "guava|seebe|ಪೇರಲ|perala|amrud|ಸೀಬೆ|seebe hannu|ಪೇರಲೆ|peru", { pop: true }),
  F("Sapota", "ಸಪೋಟ", "sapota", "chikoo", "chikku|chiku|sapota|ಚಿಕ್ಕು|ಸಪೋಟಾ|chikoo|sapota hannu", { pop: true }),
  F("Pear", "ಪಿಯರ್ ಹಣ್ಣು", "piyar hannu", "naashpati", "pear|naspati|ನಾಸ್ಪತಿ|ಪಿಯರ್|pears|nashpati"),
  F("Plum", "ಪ್ಲಮ್ ಹಣ್ಣು", "plam hannu", "aloo bukhara", "plum|ಪ್ಲಮ್|aloo bukhara|plums"),
  F("Kiwi", "ಕಿವಿ ಹಣ್ಣು", "kivi hannu", "kiwi", "kiwi|ಕಿವಿ|kiwi fruit", PIECE),
  F("Dragon Fruit", "ಡ್ರ್ಯಾಗನ್ ಫ್ರೂಟ್", "dragon fruit", "dragon fruit", "dragon fruit|ಡ್ರಾಗನ್ ಫ್ರೂಟ್|dragon", PIECE_OR_KG),
  F("Strawberry", "ಸ್ಟ್ರಾಬೆರಿ", "strawberry", "strawberry", "strawberry|strawberries|ಸ್ಟ್ರಾಬೆರ್ರಿ", { sizes: "1 box|per kg", def: "1 box" }),
  F("Fig", "ಅಂಜೂರ", "anjoora", "anjeer", "fig|anjeer|ಅಂಜೂರದ ಹಣ್ಣು|anjura|fresh fig|ಅಂಜೀರ್"),
  F("Avocado", "ಬೆಣ್ಣೆಹಣ್ಣು", "bennehannu", "avocado", "butter fruit|avocado|ಬಟರ್ ಫ್ರೂಟ್|benne hannu|ಅವಕಾಡೊ"),
  F("Tender Coconut", "ಎಳನೀರು", "elaneeru", "nariyal paani", "tender coconut|elaneer|ಎಳೆನೀರು|ele neeru|daab|ಎಳನೀರ್|elneer", { ...PIECE, pop: true }),
  F("Amla", "ನೆಲ್ಲಿಕಾಯಿ", "nellikaayi", "amla", "amla|gooseberry|nellikai|ನೆಲ್ಲಿ|indian gooseberry|ನೆಲ್ಲಿಕಾಯ್|avla"),
  F("Pomelo", "ಚಕ್ಕೋತ", "chakkota", "chakotra", "pomelo|chakota|ಚಕೋತ|chakotra", PIECE),

  // ── Seasonal ──
  S("Field Beans", "ಅವರೆಕಾಯಿ", "avarekaayi", "papdi", "avarekai|ಅವರೆ|avare|field beans|hyacinth beans|ಅವರೇಕಾಯಿ|avare kai|ಅವರೆಕಾಯ್", { pop: true }),
  S("Peeled Field Beans", "ಅವರೆಕಾಳು", "avarekaalu", "papdi dana", "avarekalu|hitikida avare|ಹಿತಕಿದ ಅವರೆ|avare kaalu|ಅವರೆ ಕಾಳು|peeled avare"),
  S("Fresh Groundnut", "ಹಸಿ ಕಡಲೆಕಾಯಿ", "hasi kadalekaayi", "kacchi moongphali", "hasi kadlekai|ಹಸಿ ಕಡ್ಲೆಕಾಯಿ|raw groundnut|kadalekai|ಕಡಲೆಕಾಯಿ|fresh peanut|kadlekai"),
  S("Green Chickpeas", "ಹಸಿ ಕಡಲೆ", "hasi kadale", "hara chana", "hara chana|green chana|choliya|hasi kadale|ಹಸಿರು ಕಡಲೆ|ಹಸಿ ಕಡ್ಲೆ"),
  S("Raw Mango", "ಮಾವಿನಕಾಯಿ", "maavinakaayi", "kacchi kairi", "raw mango|mavinakai|kairi|ಮಾವಿನಕಾಯ್|green mango|mavina kai|ಮಾವಿನ ಕಾಯಿ"),
  S("Mango", "ಮಾವಿನಹಣ್ಣು", "maavinahannu", "aam", "mango|mavinahannu|aam|ಮಾವು|ಮಾವಿನ ಹಣ್ಣು|mavu|mangoes|ಮ್ಯಾಂಗೋ|mavina hannu", { ...KG_OR_DOZEN, pop: true }),
  S("Alphonso Mango", "ಆಲ್ಫೋನ್ಸೋ ಮಾವು", "aalphonso maavu", "hapus aam", "alphonso|badami mavu|ಬಾದಾಮಿ ಮಾವು|badami|hapus|ಆಪೂಸ್|alphonso mango", KG_OR_DOZEN),
  S("Totapuri Mango", "ತೋತಾಪುರಿ ಮಾವು", "totaapuri maavu", "totapuri aam", "totapuri|ತೋತಾಪುರಿ|ginimoothi|ಗಿಣಿಮೂತಿ|totapuri mango", KG_OR_DOZEN),
  S("Raspuri Mango", "ರಸಪುರಿ ಮಾವು", "rasapuri maavu", "raspuri aam", "raspuri|ರಸಪುರಿ|rasapuri mango", KG_OR_DOZEN),
  S("Mallika Mango", "ಮಲ್ಲಿಕಾ ಮಾವು", "mallikaa maavu", "mallika aam", "mallika|ಮಲ್ಲಿಕಾ|mallika mango", KG_OR_DOZEN),
  S("Jackfruit", "ಹಲಸಿನಹಣ್ಣು", "halasinahannu", "kathal", "jackfruit|halasu|ಹಲಸು|kathal|ಹಲಸಿನ ಹಣ್ಣು|halasina hannu|jack fruit", KG_OR_PIECE),
  S("Jamun Fruit", "ನೇರಳೆಹಣ್ಣು", "neralehannu", "jamun phal", "nerale|ನೇರಳೆ|jambu nerale|black plum|nerale hannu|jamun fruit|ನೇರಳೆ ಹಣ್ಣು"),
  S("Custard Apple", "ಸೀತಾಫಲ", "seetaaphala", "sitaphal", "custard apple|sitaphal|seethapala|ಸೀತಾಫಲ ಹಣ್ಣು|seetha phala|sharifa"),
  S("Litchi", "ಲಿಚಿ", "lichi", "litchi", "litchi|lichi|ಲೀಚಿ|lychee"),
  S("Ber", "ಬೋರೆಹಣ್ಣು", "borehannu", "ber", "ber|bore hannu|ಬೋರೆ|elachi hannu|ಎಲಚಿಹಣ್ಣು|bore"),
  S("Sugarcane", "ಕಬ್ಬು", "kabbu", "ganna", "sugarcane|ganna|kabbu|sugar cane|ಕಬ್ಬಿನ ಜಲ್ಲೆ", PIECE),
  S("Wood Apple", "ಬೇಲದಹಣ್ಣು", "beeladahannu", "kaith", "wood apple|bela hannu|ಬೇಲದ ಹಣ್ಣು|kaitha|belada hannu", PIECE),
  S("Star Fruit", "ಕರಮಾಂಬಳ", "karamaambala", "kamrakh", "star fruit|karmal|kamrakh|ಕರಿಮಾಂಬಳ"),
  S("Raw Tamarind", "ಹಸಿ ಹುಣಸೆಕಾಯಿ", "hasi hunasekaayi", "kacchi imli", "hunasekai|raw tamarind|ಹುಣಸೆಕಾಯಿ|kacchi imli|hasi hunase"),
];
