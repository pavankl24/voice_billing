// Grocery / kirana pack: the master catalogue, sorted into the sections a
// shopkeeper thinks in, with the everyday items ticked by default (popular).
// No prices: every shop sets its own.
import { MASTER_CATALOG } from "../masterCatalog";
import type { PackItem } from "./index";

/** Sections of the master list that are split further for the picker. */
const MOVE: Record<string, string> = {
  // "Rice and grains" → flours and rava
  "ragi-flour": "Flours and rava",
  "wheat-flour-atta": "Flours and rava",
  maida: "Flours and rava",
  "rava-sooji": "Flours and rava",
  "chiroti-rava": "Flours and rava",
  "wheat-rava-dalia": "Flours and rava",
  "rice-rava": "Flours and rava",
  "rice-flour": "Flours and rava",
  "besan-gram-flour": "Flours and rava",
  "jowar-flour": "Flours and rava",
  // "Spices and masala" → dry fruits
  "dry-coconut-copra": "Dry fruits",
  cashew: "Dry fruits",
  raisins: "Dry fruits",
  almonds: "Dry fruits",
  dates: "Dry fruits",
  // "Dairy and eggs" → bakery
  bread: "Bakery",
  bun: "Bakery",
  rusk: "Bakery",
  cake: "Bakery",
  // "Pooja items" → home and stationery
  "mosquito-coil": "Home and stationery",
  battery: "Home and stationery",
  pen: "Home and stationery",
  notebook: "Home and stationery",
  "betel-leaves": "Home and stationery",
  "areca-nut": "Home and stationery",
};

/** The order sections appear in the picker. */
export const GROCERY_CATEGORIES = [
  "Rice and grains",
  "Flours and rava",
  "Dals and pulses",
  "Sugar, salt and jaggery",
  "Oils and ghee",
  "Spices and masala",
  "Dry fruits",
  "Dairy and eggs",
  "Bakery",
  "Beverages",
  "Snacks and biscuits",
  "Cleaning and washing",
  "Personal care",
  "Pooja items",
  "Home and stationery",
  "Vegetables",
  "Fruits",
];

/** Everyday kirana items: ticked by default in the starter pack. */
export const GROCERY_POPULAR = new Set([
  // rice, grains, flours
  "rice", "sona-masuri-rice", "idli-rice", "ragi", "poha-avalakki", "puffed-rice-mandakki", "sabudana", "vermicelli-shavige",
  "wheat-flour-atta", "maida", "rava-sooji", "rice-flour", "besan-gram-flour", "ragi-flour",
  // dals
  "toor-dal", "moong-dal", "urad-dal", "chana-dal", "green-gram", "bengal-gram-kala-chana", "roasted-gram-putani", "groundnut",
  // sugar, salt
  "sugar", "jaggery", "salt",
  // oils
  "sunflower-oil", "groundnut-oil", "coconut-oil", "ghee",
  // spices
  "turmeric-powder", "chilli-powder", "dry-red-chilli", "coriander-seeds", "cumin-jeera", "mustard-seeds", "fenugreek-methi-seeds",
  "cardamom", "tamarind", "asafoetida-hing", "sambar-powder", "rasam-powder", "dry-coconut-copra", "cashew",
  // dairy, bakery
  "milk", "curd", "butter", "eggs", "bread",
  // drinks
  "tea-powder", "coffee-powder", "cold-drink", "water-bottle",
  // snacks
  "maggi-noodles", "parle-g", "marie-biscuit", "biscuits", "chips", "pickle", "papad-happala",
  // cleaning, personal care
  "bath-soap", "detergent-powder", "detergent-bar", "dishwash-bar", "toothpaste", "shampoo", "hair-oil",
  // pooja, home
  "agarbatti", "camphor", "matchbox",
  // what most kiranas keep from the vegetable side
  "onion", "potato", "tomato", "coconut",
]);

const rank = new Map(GROCERY_CATEGORIES.map((c, i) => [c, i]));

export const GROCERY_PACK: PackItem[] = MASTER_CATALOG.map((c, i) => ({
  item: {
    ...c,
    category: MOVE[c.id] ?? c.category ?? "Other",
    popular: GROCERY_POPULAR.has(c.id) || undefined,
  } as PackItem,
  i,
}))
  // keep the list's own order inside each section
  .sort((a, b) => (rank.get(a.item.category) ?? 99) - (rank.get(b.item.category) ?? 99) || a.i - b.i)
  .map((x) => x.item);
