// Shop-type packs: ready product lists a shopkeeper ticks from when setting up, so
// they don't add every item by hand. Only the items a shop ticks go into its own list
// (and only those are listened for by voice); the packs themselves are just a
// catalogue. No prices: every shop sets its own. Each pack is loaded on demand so
// the app stays small and works offline.
import type { CatalogItem } from "../masterCatalog";

export type ShopType = "grocery" | "vegetables" | "veg-hotel" | "nonveg-hotel" | "street-food" | "bakery" | "hardware";

export interface ShopTypeInfo {
  id: ShopType;
  en: string;
  kn: string;
  /** false: listed as "coming soon" */
  ready: boolean;
}

/** Order shown in setup. Medical shops are left out on purpose for now. */
export const SHOP_TYPES: ShopTypeInfo[] = [
  { id: "grocery", en: "Grocery / kirana", kn: "ದಿನಸಿ ಅಂಗಡಿ", ready: true },
  { id: "veg-hotel", en: "Veg hotel / darshini", kn: "ಸಸ್ಯಾಹಾರಿ ಹೋಟೆಲ್", ready: true },
  { id: "vegetables", en: "Vegetables and fruits", kn: "ತರಕಾರಿ ಮತ್ತು ಹಣ್ಣು", ready: true },
  { id: "nonveg-hotel", en: "Non-veg hotel", kn: "ಮಾಂಸಾಹಾರಿ ಹೋಟೆಲ್", ready: true },
  { id: "street-food", en: "Street food / chaats", kn: "ಚಾಟ್ಸ್ / ಫಾಸ್ಟ್ ಫುಡ್", ready: true },
  { id: "bakery", en: "Bakery and sweets", kn: "ಬೇಕರಿ ಮತ್ತು ಸಿಹಿ", ready: true },
  { id: "hardware", en: "Hardware", kn: "ಹಾರ್ಡ್‌ವೇರ್", ready: true },
];

export interface PackItem extends CatalogItem {
  /** Section in the picker, e.g. "Rice and grains", "Breakfast", "Beverages" */
  category: string;
  /** In the starter pack: ticked by default */
  popular?: boolean;
  /** Packed items sold by count rather than pack size: "2 masala dosa" = 2 plates */
  countUnit?: "plate" | "piece" | "cup" | "glass";
  /** Of several sizes, the one used when none is said ("ಎರಡು ಬಾಳೆಹಣ್ಣು" = 2 dozen) */
  defaultSize?: string;
}

export async function loadPack(type: ShopType): Promise<PackItem[]> {
  switch (type) {
    case "grocery":
      return (await import("./grocery")).GROCERY_PACK;
    case "veg-hotel":
      return (await import("./vegHotel")).VEG_HOTEL_PACK;
    case "vegetables":
      return (await import("./vegetables")).VEGETABLES_PACK;
    case "nonveg-hotel":
      return (await import("./nonvegHotel")).NONVEG_HOTEL_PACK;
    case "street-food":
      return (await import("./streetFood")).STREET_FOOD_PACK;
    case "bakery":
      return (await import("./bakery")).BAKERY_PACK;
    case "hardware":
      return (await import("./hardware")).HARDWARE_PACK;
    default:
      return [];
  }
}
