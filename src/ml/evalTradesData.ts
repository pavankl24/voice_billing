// The phase-2 trade sentences (evalTrades.test.ts): five shops, each with its whole
// ready list ticked and a few prices set, and what each sentence should do to the bill.
import type { PackItem } from "../data/packs";
import { BAKERY_PACK } from "../data/packs/bakery";
import { HARDWARE_PACK } from "../data/packs/hardware";
import { NONVEG_HOTEL_PACK } from "../data/packs/nonvegHotel";
import { STREET_FOOD_PACK } from "../data/packs/streetFood";
import { VEGETABLES_PACK } from "../data/packs/vegetables";
import type { Action } from "../lib/parser";
import { packItemToProduct } from "../lib/shopSetup";
import type { Product } from "../lib/types";

/** A shop that ticked the whole pack; `prices`: id → price of its first variant (or per kg). */
export function shopOf(pack: PackItem[], prices: Record<string, number> = {}): Product[] {
  return pack.map((i) => {
    const p = packItemToProduct(i, i.id);
    const price = prices[i.id];
    if (price) {
      if (p.type === "loose") p.price = price;
      else p.variants = p.variants!.map((v, k) => (k === 0 ? { ...v, price } : v));
    }
    return p;
  });
}

const short = (id: string) => id.replace(/^(vg|nv|sf|bk|hw)-/, "");
/** "add pvc-pipe 2 ½ inch (6 m)": the size only when the item has more than one */
export function summariseTrade(a: Action): string {
  switch (a.type) {
    case "add":
    case "setQty": {
      const v = a.item.variant;
      const label = v && (a.item.product.variants?.length ?? 0) > 1 ? ` ${v.label}` : "";
      return `${a.type} ${short(a.item.product.id)} ${Math.round(a.item.qty * 1000) / 1000}${label}`;
    }
    case "remove":
      return `remove ${short(a.product.id)}`;
    case "changeQty":
      return `${a.sign > 0 ? "more" : "less"} ${a.product ? short(a.product.id) : "last"}${a.atoms.map((x) => ` ${x.value}${x.unit ?? ""}`).join("")}`;
    case "parcel":
      return `parcel ${a.on ? "on" : "off"}`;
    default:
      return a.type;
  }
}

type Case = [string, string[]];
export const TRADES: { name: string; shop: Product[]; cases: Case[] }[] = [
  {
    name: "vegetables",
    shop: shopOf(VEGETABLES_PACK, { "vg-coriander": 10, "vg-ginger": 100, "vg-mint": 5 }),
    cases: [
      ["ಅರ್ಧ ಕೆಜಿ ಟೊಮೆಟೊ ಒಂದು ಕೆಜಿ ಈರುಳ್ಳಿ", ["add tomato 0.5", "add onion 1"]],
      ["ಕಾಲು ಕೆಜಿ ಹಸಿ ಮೆಣಸಿನಕಾಯಿ", ["add green-chilli 0.25"]],
      ["ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ", ["add coriander 2"]],
      ["ಹತ್ತು ರೂಪಾಯಿ ಪುದೀನ", ["add mint 2"]],
      ["ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಶುಂಠಿ", ["add ginger 0.2"]],
      ["ಎರಡು ಕಟ್ಟು ಪಾಲಕ್ ಸೊಪ್ಪು", ["add spinach 2"]],
      ["ಕೊತ್ತಂಬರಿ ಒಂದು ಕಟ್ಟು ಕೊಡಿ", ["add coriander 1"]],
      ["ಮೂರು ಕಟ್ಟು ಮೆಂತ್ಯ ಸೊಪ್ಪು ಎರಡು ಕಟ್ಟು ಸಬ್ಬಸಿಗೆ", ["add fenugreek-leaves 3", "add dill-leaves 2"]],
      ["ಒಂದು ಡಜನ್ ಬಾಳೆಹಣ್ಣು", ["add banana 1 1 dozen"]],
      ["ಅರ್ಧ ಡಜನ್ ಬಾಳೆಹಣ್ಣು", ["add banana 0.5 1 dozen"]],
      ["ಅರ್ಧ ಕೆಜಿ ಬಾಳೆಹಣ್ಣು", ["add banana 0.5 per kg"]],
      ["ಎರಡು ಡಜನ್ ಏಲಕ್ಕಿ ಬಾಳೆಹಣ್ಣು", ["add yelakki-banana 2 1 dozen"]],
      ["ಐದು ನಿಂಬೆಹಣ್ಣು", ["add lemon 5"]],
      ["ಎರಡು ತೆಂಗಿನಕಾಯಿ", ["add coconut 2"]],
      ["ಎಳನೀರು ಎರಡು", ["add tender-coconut 2"]],
      ["ಮೂರು ಸ್ವೀಟ್ ಕಾರ್ನ್", ["add sweet-corn 3"]],
      ["one kg potato half kg carrot", ["add potato 1", "add carrot 0.5"]],
      ["ಬೀನ್ಸ್ ಕಾಲು ಕೆಜಿ ಕೊಡಿ", ["add beans 0.25"]],
      ["half kg green chilli", ["add green-chilli 0.5"]],
      ["ಎರಡು ಕೆಜಿ ಆಲೂಗಡ್ಡೆ ಒಂದು ಕೆಜಿ ಟೊಮೆಟೊ ಅರ್ಧ ಕೆಜಿ ಬೀನ್ಸ್", ["add potato 2", "add tomato 1", "add beans 0.5"]],
      ["ಎರಡು ಕೆಜಿ ಸೇಬು", ["add apple 2"]],
      ["ಒಂದು ಕೆಜಿ ಅವರೆಕಾಯಿ", ["add field-beans 1"]],
      ["ಎರಡು ಕೆಜಿ ಮಾವಿನಹಣ್ಣು", ["add mango 2 per kg"]],
      ["ಒಂದು ಡಜನ್ ಮಾವಿನಹಣ್ಣು", ["add mango 1 1 dozen"]],
      ["ಒಂದು ಹೂಕೋಸು", ["add cauliflower 1 1 piece"]],
      ["ಈರುಳ್ಳಿ ಎರಡು ಕೆಜಿ ಬೇಡ ಒಂದು ಕೆಜಿ ಸಾಕು", ["setQty onion 1"]],
      ["ಟೊಮೆಟೊ ಬೇಡ", ["remove tomato"]],
      ["ಆಲೂಗಡ್ಡೆ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", ["more potato 1kg"]],
      ["ಟೊಮೆಟೊ ಫ್ರೆಶ್ ಇದೆಯಾ", []],
      ["ಇವತ್ತು ಈರುಳ್ಳಿ ರೇಟ್ ಎಷ್ಟು", []],
      ["ಒಂದು ಕವರ್ ಕೊಡಿ", []],
    ],
  },
  {
    name: "non-veg hotel",
    shop: shopOf(NONVEG_HOTEL_PACK),
    cases: [
      ["ಎರಡು ಚಿಕನ್ ಬಿರಿಯಾನಿ", ["add chicken-biryani 2 full"]],
      ["ಒಂದು ಹಾಫ್ ಮಟನ್ ಬಿರಿಯಾನಿ", ["add mutton-biryani 1 half"]],
      ["ಒಂದು ಕೆಜಿ ಚಿಕನ್ ಬಿರಿಯಾನಿ ಪಾರ್ಸೆಲ್", ["add chicken-biryani 1 per kg", "parcel on"]],
      ["ಅರ್ಧ ಕೆಜಿ ಕಬಾಬ್", ["add chicken-kabab 0.5 per kg"]],
      ["ಎರಡು ಪ್ಲೇಟ್ ಕಬಾಬ್", ["add chicken-kabab 2 1 plate"]],
      ["ನಾಲ್ಕು ಪೀಸ್ ಕಬಾಬ್", ["add chicken-kabab 4 1 piece"]],
      ["one plate chicken kabab two chicken lollipop", ["add chicken-kabab 1 1 plate", "add chicken-lollipop 2 1 plate"]],
      ["ಮೂರು ಪರೋಟ ಒಂದು ಚಿಕನ್ ಕರಿ", ["add parotta 3", "add chicken-curry 1"]],
      ["ಒಂದು ಫುಲ್ ತಂದೂರಿ", ["add tandoori-chicken 1 full"]],
      ["ಹಾಫ್ ಗ್ರಿಲ್ ಚಿಕನ್", ["add grill-chicken 1 half"]],
      ["ಎರಡು ಮೀನು ಫ್ರೈ", ["add fish-fry 2"]],
      ["ಒಂದು ಬಂಗುಡೆ ಫ್ರೈ ಒಂದು ಫಿಶ್ ಥಾಲಿ", ["add bangude-fry 1", "add fish-thali 1"]],
      ["ಮುದ್ದೆ ಎರಡು ನಾಟಿ ಕೋಳಿ ಸಾರು ಒಂದು", ["add ragi-mudde 2", "add nati-koli-saaru 1"]],
      ["ಎರಡು ಆಮ್ಲೆಟ್ ಮೂರು ಬೇಯಿಸಿದ ಮೊಟ್ಟೆ", ["add omelette 2", "add boiled-egg 3"]],
      ["ಒಂದು ಹಾಫ್ ಚಿಕನ್ ಫ್ರೈಡ್ ರೈಸ್ ಒಂದು ಚಿಲ್ಲಿ ಚಿಕನ್", ["add chicken-fried-rice 1 half", "add chilli-chicken 1 full"]],
      ["ದೊನ್ನೆ ಬಿರಿಯಾನಿ ಮೂರು ಪಾರ್ಸೆಲ್", ["add donne-biryani 3 full", "parcel on"]],
      ["ಮಟನ್ ಚಾಪ್ಸ್ ಒಂದು ಪ್ಲೇಟ್", ["add mutton-chops 1"]],
      ["ಎರಡು ಬಟರ್ ನಾನ್ ಒಂದು ಬಟರ್ ಚಿಕನ್", ["add butter-naan 2", "add butter-chicken 1"]],
      ["ಐದು ಚಪಾತಿ ಎರಡು ಚಿಕನ್ ಸೂಪ್", ["add chapati 5", "add chicken-soup 2"]],
      ["two chicken biryani one chicken 65", ["add chicken-biryani 2 full", "add chicken-65 1"]],
      ["ಒಂದು ಚಿಕನ್ ಶವರ್ಮಾ ಎರಡು ಸೋಡಾ", ["add chicken-shawarma 1", "add lime-soda 2"]],
      ["ಹಾಫ್ ಚಿಕನ್ ಬಿರಿಯಾನಿ ಒಂದು ಕೂಲ್ ಡ್ರಿಂಕ್ಸ್", ["add chicken-biryani 1 half", "add cool-drink 1"]],
      ["ಎರಡು ಮಟನ್ ಊಟ ಇಲ್ಲೇ ತಿಂತಾರೆ", ["add mutton-meals 2", "parcel off"]],
      ["ಎರಡು ಲೆಗ್ ಪೀಸ್", ["add chicken-leg-piece 2"]],
      ["ಚಿಕನ್ ಬಿರಿಯಾನಿ ಬೇಡ", ["remove chicken-biryani"]],
      ["ಇನ್ನೊಂದು ಪರೋಟ", ["more parotta"]],
      ["ಬೋನ್‌ಲೆಸ್ ಇದೆಯಾ", []],
      ["ಮಸಾಲೆ ಕಡಿಮೆ ಹಾಕಿ", []],
      ["ಚಿಕನ್ ಫ್ರೆಶ್ ಆ", []],
    ],
  },
  {
    name: "street food",
    shop: shopOf(STREET_FOOD_PACK),
    cases: [
      ["ಎರಡು ಪಾನಿಪುರಿ ಒಂದು ಮಸಾಲ ಪುರಿ", ["add pani-puri 2", "add masala-puri 1"]],
      ["ಮೂರು ಮಸಾಲೆ ಪುರಿ ಪಾರ್ಸೆಲ್", ["add masala-puri 3", "parcel on"]],
      ["ಒಂದು ಭೇಲ್ ಪುರಿ ಒಂದು ಸೇವ್ ಪುರಿ", ["add bhel-puri 1", "add sev-puri 1"]],
      ["ಹಾಫ್ ಗೋಬಿ", ["add gobi-manchurian 1 half"]],
      ["ಒಂದು ಫುಲ್ ಗೋಬಿ ಮಂಚೂರಿ", ["add gobi-manchurian 1 full"]],
      ["ಎರಡು ಎಗ್ ರೈಸ್", ["add egg-rice 2 full"]],
      ["ಒಂದು ಹಾಫ್ ಎಗ್ ರೈಸ್ ಒಂದು ಹಾಫ್ ನೂಡಲ್ಸ್", ["add egg-rice 1 half", "add veg-noodles 1 half"]],
      ["ನಾಲ್ಕು ಮಿರ್ಚಿ ಬಜ್ಜಿ", ["add mirchi-bajji 4"]],
      ["ಎರಡು ಪ್ಲೇಟ್ ಗೋಳಿ ಬಜೆ", ["add goli-baje 2"]],
      ["ಒಂದು ಪ್ಲೇಟ್ ವೆಜ್ ಮೋಮೋಸ್ ಒಂದು ಚಿಕನ್ ಮೋಮೋಸ್", ["add veg-momos 1", "add chicken-momos 1"]],
      ["two egg roll one veg roll", ["add egg-roll 2", "add veg-roll 1"]],
      ["ಮೂರು ಕಬ್ಬಿನ ಹಾಲು", ["add sugarcane-juice 3"]],
      ["ಎರಡು ಗ್ಲಾಸ್ ಮೂಸಂಬಿ ಜ್ಯೂಸ್", ["add mosambi-juice 2"]],
      ["ಒಂದು ಚುರುಮುರಿ", ["add churmuri 1"]],
      ["ಗಿರ್ಮಿಟ್ ಒಂದು ಮಿರ್ಚಿ ಎರಡು", ["add girmit 1", "add mirchi-bajji 2"]],
      ["ಎರಡು ಸಮೋಸ ಎರಡು ಟೀ", ["add samosa 2", "add tea 2"]],
      ["ಒಂದು ಪಾವ್ ಭಾಜಿ ಎರಡು ವಡಾ ಪಾವ್", ["add pav-bhaji 1", "add vada-pav 2"]],
      ["ಬ್ರೆಡ್ ಆಮ್ಲೆಟ್ ಒಂದು ಟೀ ಒಂದು", ["add bread-omelette 1", "add tea 1"]],
      ["ಒಂದು ಮಸಾಲ ಮ್ಯಾಗಿ ಒಂದು ಕೋಲ್ಡ್ ಕಾಫಿ", ["add masala-maggi 1", "add cold-coffee 1"]],
      ["ಎರಡು ಎಗ್ ರೈಸ್ ಒಂದು ಗೋಬಿ ಪಾರ್ಸೆಲ್ ಮಾಡಿ", ["add egg-rice 2 full", "add gobi-manchurian 1 full", "parcel on"]],
      ["one masala soda", ["add masala-soda 1"]],
      ["ಎರಡು ಕಾರ್ನ್ ಚಾಟ್ ಒಂದು ಪಾಪ್ಡಿ ಚಾಟ್", ["add corn-chaat 2", "add papdi-chaat 1"]],
      ["ಎರಡು ದಹಿ ಪುರಿ ಒಂದು ಪಾನಿಪುರಿ ಪಾರ್ಸೆಲ್ ಬೇಡ", ["add dahi-puri 2", "add pani-puri 1", "parcel off"]],
      ["ಒಂದು ಚಿಕನ್ ಕಬಾಬ್ ಹಾಫ್ ಚಿಕನ್ ಫ್ರೈಡ್ ರೈಸ್", ["add chicken-kabab 1 1 plate", "add chicken-fried-rice 1 half"]],
      ["ಎರಡು ಫ್ರೆಂಚ್ ಫ್ರೈಸ್", ["add french-fries 2"]],
      ["ಪಾನಿಪುರಿ ಇನ್ನೊಂದು ಪ್ಲೇಟ್", ["more pani-puri 1piece"]],
      ["ಖಾರ ಜಾಸ್ತಿ ಹಾಕಿ", []],
      ["ಈರುಳ್ಳಿ ಹಾಕಬೇಡಿ", []],
      ["ಸ್ಪೂನ್ ಕೊಡಿ", []],
    ],
  },
  {
    name: "bakery",
    shop: shopOf(BAKERY_PACK, { "bk-mixture": 200 }),
    cases: [
      ["ಎರಡು ಬ್ರೆಡ್ ಒಂದು ಬನ್", ["add bread 2", "add bun 1"]],
      ["ಅರ್ಧ ಕೆಜಿ ಮೈಸೂರು ಪಾಕ್", ["add mysore-pak 0.5 per kg"]],
      ["ಎರಡು ಮೈಸೂರು ಪಾಕ್", ["add mysore-pak 2 1 piece"]],
      ["ಒಂದು ಕೆಜಿ ಬ್ಲ್ಯಾಕ್ ಫಾರೆಸ್ಟ್ ಕೇಕ್", ["add black-forest-cake 1 1 kg"]],
      ["ಅರ್ಧ ಕೆಜಿ ಪೈನಾಪಲ್ ಕೇಕ್", ["add pineapple-cake 1 500 g"]],
      ["ಎರಡು ಬ್ಲ್ಯಾಕ್ ಫಾರೆಸ್ಟ್", ["add black-forest-cake 2 1 piece"]],
      ["ಎರಡು ಕೆಜಿ ಪ್ಲಮ್ ಕೇಕ್", ["add plum-cake 2 1 kg"]],
      ["ಮೂರು ಎಗ್ ಪಫ್ಸ್ ಎರಡು ವೆಜ್ ಪಫ್ಸ್", ["add egg-puff 3", "add veg-puff 2"]],
      ["ಕಾಲು ಕೆಜಿ ಮಿಕ್ಸ್ಚರ್", ["add mixture 0.25"]],
      ["ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಮಿಕ್ಸ್ಚರ್", ["add mixture 0.1"]],
      ["ಕಾಲು ಕೆಜಿ ಖಾರ ಬೂಂದಿ ಕಾಲು ಕೆಜಿ ಕೋಡುಬಳೆ", ["add khara-boondi 0.25", "add kodubale 0.25"]],
      ["ಅರ್ಧ ಕೆಜಿ ಬಟರ್ ಬಿಸ್ಕತ್", ["add butter-biscuit 0.5 per kg"]],
      ["ಒಂದು ಪ್ಯಾಕೆಟ್ ರಸ್ಕ್", ["add rusk 1 1 packet"]],
      ["ನಾಲ್ಕು ಜಾಮೂನು", ["add gulab-jamun 4 1 piece"]],
      ["ಅರ್ಧ ಕೆಜಿ ಧಾರವಾಡ ಪೇಡ", ["add dharwad-peda 0.5 per kg"]],
      ["ಒಂದು ಕೆಜಿ ಜಿಲೇಬಿ", ["add jalebi 1 per kg"]],
      ["ಎರಡು ದಿಲ್‌ಪಸಂದ್ ಒಂದು ದಿಲ್‌ಖುಷ್", ["add dilpasand 2", "add dilkhush 1"]],
      ["ಒಂದು ಹನಿ ಕೇಕ್ ಎರಡು ಟೀ ಕೇಕ್", ["add honey-cake 1 1 piece", "add tea-cake 2 1 piece"]],
      ["two cream bun one coffee", ["add cream-bun 2", "add coffee 1"]],
      ["ಮೂರು ಸಮೋಸ ಎರಡು ಕಾಫಿ", ["add samosa 3", "add coffee 2"]],
      ["ಆರು ಕ್ರೀಮ್ ರೋಲ್", ["add cream-roll 6"]],
      ["ಒಂದು ಡಜನ್ ಮೊಟ್ಟೆ", ["add eggs 1 1 dozen"]],
      ["ಎರಡು ಹಾಲು", ["add milk-packet 2 500 ml"]],
      ["ಒಂದು ಕೆಜಿ ಬರ್ತ್‌ಡೇ ಕೇಕ್ ಒಂದು ಪ್ಯಾಕೆಟ್ ಕ್ಯಾಂಡಲ್", ["add birthday-cake 1 1 kg", "add birthday-candles 1"]],
      ["ಮೈಸೂರು ಪಾಕ್ ಬೇಡ", ["remove mysore-pak"]],
      ["ಕೇಕ್ ಮೇಲೆ ಹೆಸರು ಬರೀರಿ", []],
      ["ಎಗ್‌ಲೆಸ್ ಇದೆಯಾ", []],
      ["ನಾಳೆ ಸಂಜೆ ಬೇಕು", []],
    ],
  },
  {
    name: "hardware",
    shop: shopOf(HARDWARE_PACK),
    cases: [
      ["ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಎರಡು", ["add pvc-pipe 2 ½ inch (6 m)"]],
      ["half inch pipe two", ["add pvc-pipe 2 ½ inch (6 m)"]],
      ["ಒಂದೂವರೆ ಇಂಚು ಪೈಪ್ ಎರಡು ಲೆಂತ್", ["add pvc-pipe 2 1½ inch (6 m)"]],
      ["ಮುಕ್ಕಾಲು ಇಂಚು ಎಲ್ಬೋ ನಾಲ್ಕು", ["add elbow 4 ¾ inch"]],
      ["ಎರಡು ಅರ್ಧ ಇಂಚು ಎಲ್ಬೋ", ["add elbow 2 ½ inch"]],
      ["ಒಂದು ಇಂಚು ಟೀ ಮೂರು ಒಂದು ಇಂಚು ಕಪ್ಲರ್ ಎರಡು", ["add tee 3 1 inch", "add coupler 2 1 inch"]],
      ["ಮುಕ್ಕಾಲು ಇಂಚು ಬಾಲ್ ವಾಲ್ವ್", ["add ball-valve 1 ¾ inch"]],
      ["two inch screw ondu box", ["add wood-screw 1 2 inch box"]],
      ["ಎರಡು ಇಂಚು ಸ್ಕ್ರೂ ಹತ್ತು", ["add wood-screw 10 2 inch"]],
      ["ಅರ್ಧ ಕೆಜಿ ಎರಡು ಇಂಚು ಮೊಳೆ", ["add nails 0.5 2 inch (per kg)"]],
      ["ಆರು ಎಂಎಂ ಗಿಟ್ಟಿ ಒಂದು ಪ್ಯಾಕೆಟ್", ["add wall-plug 1 6 mm packet"]],
      ["ಹತ್ತು ಮೀಟರ್ ವೈರ್ ಒಂದೂವರೆ ಎಂಎಂ", ["add wire 10 1.5 sq mm (per m)"]],
      ["ಒಂದು ಕಾಯಿಲ್ ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್", ["add wire 1 1.5 sq mm coil (90 m)"]],
      ["ಫಿನೋಲೆಕ್ಸ್ ಎರಡೂವರೆ ಎಂಎಂ ವೈರ್ ಇಪ್ಪತ್ತು ಮೀಟರ್", ["add finolex-wire 20 2.5 sq mm (per m)"]],
      ["ಹದಿನಾರು ಆಂಪಿಯರ್ ಸಾಕೆಟ್ ಎರಡು", ["add socket 2 16 A"]],
      ["ಒಂಬತ್ತು ವ್ಯಾಟ್ ಬಲ್ಬ್ ಮೂರು", ["add led-bulb 3 9 W"]],
      ["9 watt bulb 3", ["add led-bulb 3 9 W"]],
      ["ನಾಲ್ಕು ಲೀಟರ್ ಪೇಂಟ್", ["add emulsion-paint 1 4 l"]],
      ["ನಾಲ್ಕು ಲೀಟರ್ ಏಷ್ಯನ್ ಪೇಂಟ್ ಎರಡು", ["add asian-paints-tractor-emulsion 2 4 l"]],
      ["ಒಂದು ಲೀಟರ್ ಥಿನ್ನರ್", ["add thinner 1 1 l"]],
      ["ಇಪ್ಪತ್ತು ಕೆಜಿ ವಾಲ್ ಪುಟ್ಟಿ", ["add wall-putty 1 20 kg"]],
      ["ಎರಡು ಇಂಚು ಬ್ರಷ್ ಒಂದು ಒಂಬತ್ತು ಇಂಚು ರೋಲರ್ ಒಂದು", ["add paint-brush 1 2 inch", "add paint-roller 1 9 inch"]],
      ["ಹತ್ತು ಚೀಲ ಸಿಮೆಂಟ್", ["add cement 10"]],
      ["ಐದು ಚೀಲ ಅಲ್ಟ್ರಾಟೆಕ್ ಸಿಮೆಂಟ್", ["add ultratech-cement 5"]],
      ["ಹತ್ತು ಮೀಟರ್ ಹಗ್ಗ", ["add nylon-rope 10 per m"]],
      ["ಎರಡು ಕೆಜಿ ಬೈಂಡಿಂಗ್ ವೈರ್", ["add binding-wire 2"]],
      ["ಹದಿನೆಂಟು ಇಂಚು ಕನೆಕ್ಷನ್ ಪೈಪ್ ಎರಡು", ["add connection-pipe 2 18 inch"]],
      ["ಅರ್ಧ ಇಂಚು ಹೋಸ್ ಪೈಪ್ ಹದಿನೈದು ಮೀಟರ್", ["add garden-hose 15 ½ inch (per m)"]],
      ["ಒಂದು ಟೆಫ್ಲಾನ್ ಟೇಪ್ ಎರಡು ಎಂಸೀಲ್", ["add teflon-tape 1", "add mseal 2"]],
      ["ಎಲ್ಬೋ ಬೇಡ", ["remove elbow"]],
      ["ಯಾವ ಬ್ರಾಂಡ್ ಬೇಕು", []],
      ["ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಇದೆಯಾ", []],
      ["ಪ್ಲಂಬರ್ ಬರ್ತಾನೆ", []],
    ],
  },
];

