import type { ShopType } from "../data/packs";

export type Unit = "kg" | "litre";

export interface Variant {
  id: string;
  /** e.g. "250 g", "500 ml", "₹10" */
  label: string;
  /** Size in grams (weight) or millilitres (volume); 0 when the pack has no size (e.g. a ₹10 biscuit) */
  size: number;
  price: number;
  /** EAN/UPC printed on the pack, linked by scanning once */
  barcode?: string;
}

export interface Product {
  id: string;
  /** English name, shown under the Kannada name */
  name: string;
  /** Kannada name in Kannada script */
  kn: string;
  /** Spoken names: Latin spellings and Kannada script. Learned aliases are added here too. */
  aliases: string[];
  /** The shop's own words for it, said aloud when it was added (sayItem.ts); also in aliases */
  said?: string[];
  type: "loose" | "packed";
  /** Loose only: what the price is per */
  unit?: Unit;
  /** Loose only: price per kg or litre */
  price?: number;
  /** Packed only */
  variants?: Variant[];
  /** Packed only: used when no size is spoken ("ondu packet haalu" → 500 ml). Without it the app asks. */
  defaultVariantId?: string;
  /** Set when the item was added from the common-items list (masterCatalog) */
  catalogId?: string;
}

export interface BillLine {
  id: string;
  productId: string;
  /** Packed: chosen variant. Undefined means the owner still has to pick one. */
  variantId?: string;
  /** Loose: kg or litre. Packed: number of packets. */
  qty: number;
  /** Price per unit (per kg/litre for loose, per packet for packed) at the time of billing */
  rate: number;
  amount: number;
  /** What was heard for this line, used to learn new aliases on correction */
  heard: string;
  /** true when the match was uncertain or a variant is missing: shown in yellow */
  check: boolean;
  /** said aloud (not typed, scanned or tapped): the Free plan counts bills with these */
  spoken?: boolean;
  /** Loose items billed by rupee amount ("hattu rupayi kothambari") */
  byAmount?: boolean;
}

export interface Payments {
  cash: number;
  upi: number;
  credit: number;
}

export interface Bill {
  id: string;
  createdAt: number;
  lines: BillLine[];
  total: number;
  payments: Payments;
  customerId?: string;
  practice?: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  /** when a khata reminder was last opened to send (see khata.ts) */
  remindedAt?: number;
  /** agreed to get every bill by SMS / WhatsApp: sent by itself when the bill is saved (false: asked not to) */
  autoBill?: boolean;
}

export interface KhataEntry {
  id: string;
  customerId: string;
  createdAt: number;
  /** positive = credit given (customer owes more), negative = payment received */
  amount: number;
  method?: "cash" | "upi";
  billId?: string;
  note?: string;
}

export interface Settings {
  shopName: string;
  upiId: string;
  ownerPin: string;
  /** Hands-free: the mic listens all the time (no wake word). Off = tap the orb to listen. */
  wakeWord: boolean;
  /** Kept for saved settings; the first item said always opens a bill now (no wake word). */
  autoStart: boolean;
  speakTotal: boolean;
  beep: boolean;
  practice: boolean;
  /** Opt-in: keep short voice clips (item names, billing sentences) to retrain speech recognition */
  saveAudio: boolean;
  lang: string;
  setupDone: boolean;
  /** Back up bills, credit, customers and items online (Firestore) when signed in */
  cloudBackup: boolean;
  /** What the shop is (grocery, veg hotel…): decides which ready lists it picks items from. */
  shopTypes: ShopType[];
  /** Hotels: extra charge for parcel (take-away). Missing = no parcel charge. See parcel.ts */
  parcel?: ParcelSetting;
  /** Show items often bought together with the ones on the bill (companion.ts) */
  suggest: boolean;
  /** How bills go out through Opeska's server (sendBill.ts) */
  sendSms: boolean;
  sendWhatsapp: boolean;
  /** Bills by SMS from this phone's SIM (phoneSms.ts). Missing = not asked yet */
  phoneSms?: boolean;
}

/** off: no parcel charge · bill: one charge per bill · plate: a charge per plate/cup */
export interface ParcelSetting {
  mode: "off" | "bill" | "plate";
  /** ₹ per bill or per plate */
  charge: number;
}
