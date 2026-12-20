import type { Product } from "./types";

// Starter list of common Karnataka kirana items. Prices are SAMPLE values:
// the owner changes them in Products or by voice ("sakkare bele nalavattaidu maadi").

const loose = (id: string, name: string, kn: string, aliases: string[], price: number, unit: "kg" | "litre" = "kg"): Product => ({
  id, name, kn, aliases: [kn, ...aliases], type: "loose", unit, price,
});

const packed = (
  id: string, name: string, kn: string, aliases: string[],
  variants: [label: string, size: number, price: number][],
  defaultIndex?: number,
): Product => {
  const vs = variants.map(([label, size, price], i) => ({ id: `${id}-${i}`, label, size, price }));
  return {
    id, name, kn, aliases: [kn, ...aliases], type: "packed", variants: vs,
    defaultVariantId: defaultIndex === undefined ? undefined : vs[defaultIndex].id,
  };
};

export const STARTER_CATALOG: Product[] = [
  loose("sugar", "Sugar", "ಸಕ್ಕರೆ", ["sakkare", "sugar", "cheeni", "ಚೀನಿ", "chini", "shakkar", "sakkri", "sakri", "ಸಕ್ರಿ", "ಸಕ್ಕರಿ", "ಸಕ್ರೆ"], 45),
  loose("rice", "Rice (Sona Masuri)", "ಅಕ್ಕಿ", ["akki", "rice", "sona masuri", "chawal", "ಚಾವಲ್", "chaawal"], 58),
  loose("toor-dal", "Toor dal", "ತೊಗರಿ ಬೇಳೆ", ["togari bele", "togaribele", "toor dal", "tur dal", "arhar dal", "togri bele", "togari byaali", "togri byaali", "ತೊಗರಿ ಬ್ಯಾಳಿ"], 160),
  loose("moong-dal", "Moong dal", "ಹೆಸರು ಬೇಳೆ", ["hesaru bele", "moong dal", "hesru bele", "hesaru byaali", "ಹೆಸರು ಬ್ಯಾಳಿ"], 130),
  loose("urad-dal", "Urad dal", "ಉದ್ದಿನ ಬೇಳೆ", ["uddina bele", "urad dal", "uddu bele", "ಉದ್ದು"], 140),
  loose("chana-dal", "Chana dal", "ಕಡಲೆ ಬೇಳೆ", ["kadale bele", "chana dal", "kadle bele", "kadli byaali", "ಕಡ್ಲಿ ಬ್ಯಾಳಿ"], 95),
  loose("groundnut", "Groundnut", "ಕಡಲೆ ಬೀಜ", ["kadale beeja", "kadle beeja", "kadlekai", "kadalekaayi beeja", "groundnut", "shenga", "ಶೇಂಗಾ", "moongphali", "peanut"], 140),
  loose("ragi", "Ragi", "ರಾಗಿ", ["ragi"], 45),
  loose("atta", "Wheat flour", "ಗೋಧಿ ಹಿಟ್ಟು", ["godhi hittu", "godi hittu", "ಗೋದಿ ಹಿಟ್ಟು", "atta", "aata", "ಆಟಾ", "wheat flour"], 48),
  loose("rava", "Rava", "ರವೆ", ["rave", "rava", "sooji", "ಸೂಜಿ", "suji"], 50),
  loose("poha", "Poha", "ಅವಲಕ್ಕಿ", ["avalakki", "poha", "ಪೋಹಾ", "pohe"], 55),
  loose("cardamom", "Cardamom", "ಏಲಕ್ಕಿ", ["elakki", "yelakki", "elaichi", "cardamom"], 3000),
  loose("jaggery", "Jaggery", "ಬೆಲ್ಲ", ["bella", "jaggery", "gud", "ಗುಡ್", "gur"], 70),
  loose("onion", "Onion", "ಈರುಳ್ಳಿ", ["eerulli", "irulli", "neerulli", "ullagaddi", "ullaagaddi", "ಉಳ್ಳಾಗಡ್ಡಿ", "ulli", "ಉಳ್ಳಿ", "onion", "pyaaz", "pyaz", "ಪ್ಯಾಜ್"], 40),
  loose("tomato", "Tomato", "ಟೊಮೆಟೊ", ["tomato", "ಟೊಮೇಟೊ", "ಟಮಾಟ", "tamata", "tamatar", "ಟಮಾಟರ್"], 30),
  loose("potato", "Potato", "ಆಲೂಗಡ್ಡೆ", ["aalugadde", "alugedde", "potato", "batate", "ಬಟಾಟೆ", "ಬಟಾಟಿ", "aloo", "ಆಲೂ"], 35),
  loose("coriander", "Coriander", "ಕೊತ್ತಂಬರಿ", ["kothambari", "kottambari", "kothambari soppu", "kottambri", "coriander", "dhaniya", "ಧನಿಯಾ"], 80),
  loose("chilli", "Green chilli", "ಹಸಿ ಮೆಣಸಿನಕಾಯಿ", ["menasinakai", "hasi menasinakai", "menasu", "chilli", "hari mirchi", "mirchi", "ಮಿರ್ಚಿ", "menasinkaayi"], 60),
  loose("gn-oil", "Groundnut oil (loose)", "ಕಡಲೆಕಾಯಿ ಎಣ್ಣೆ", ["kadlekai enne", "groundnut oil", "shenga enne", "shenga enni", "ಶೇಂಗಾ ಎಣ್ಣೆ", "olle enne", "ಒಳ್ಳೆಣ್ಣೆ"], 180, "litre"),

  packed("milk", "Nandini milk", "ನಂದಿನಿ ಹಾಲು", ["haalu", "halu", "milk", "nandini", "nandini haalu", "ಹಾಲು", "ಹಾಲ್", "doodh", "ದೂಧ್"],
    [["500 ml", 500, 24], ["1 litre", 1000, 48]], 0),
  packed("curd", "Nandini curd", "ಮೊಸರು", ["mosaru", "curd", "mosru", "dahi", "ದಹಿ"], [["200 g", 200, 12], ["500 g", 500, 26]], 1),
  packed("cothas", "Cothas coffee", "ಕೊತಾಸ್ ಕಾಫಿ", ["cothas", "kothas", "cothas coffee", "coffee pudi", "ಕಾಫಿ ಪುಡಿ", "kaapi pudi"],
    [["250 g", 250, 160], ["500 g", 500, 310]]),
  packed("bru", "Bru instant coffee", "ಬ್ರೂ ಕಾಫಿ", ["bru", "bru coffee", "ಬ್ರೂ", "true coffee", "ಟ್ರೂ ಕಾಫಿ", "brew coffee", "bro coffee", "ಬ್ರೋ ಕಾಫಿ"], [["50 g", 50, 110], ["100 g", 100, 210]]),
  packed("redlabel", "Red Label tea", "ರೆಡ್ ಲೇಬಲ್ ಟೀ", ["red label", "tea pudi", "tea powder", "ಟೀ ಪುಡಿ", "chaha pudi"],
    [["250 g", 250, 140], ["500 g", 500, 275]]),
  packed("salt", "Tata salt", "ಉಪ್ಪು", ["uppu", "salt", "tata salt", "namak", "ನಮಕ್"], [["1 kg", 1000, 28]]),
  packed("goldwinner", "Gold Winner oil", "ಗೋಲ್ಡ್ ವಿನ್ನರ್ ಎಣ್ಣೆ", ["gold winner", "sunflower oil", "ಗೋಲ್ಡ್ ವಿನ್ನರ್"],
    [["500 ml", 500, 85], ["1 litre", 1000, 160]]),
  packed("kobbari", "Coconut oil", "ಕೊಬ್ಬರಿ ಎಣ್ಣೆ", ["kobbari enne", "coconut oil", "parachute"], [["200 ml", 200, 95], ["500 ml", 500, 220]]),
  packed("goodday", "Good Day biscuit", "ಗುಡ್ ಡೇ", ["good day", "goodday"], [["₹10", 0, 10], ["₹30", 0, 30]], 0),
  packed("parleg", "Parle-G", "ಪಾರ್ಲೆ ಜಿ", ["parle g", "parle", "parleji"], [["₹5", 0, 5], ["₹10", 0, 10]], 1),
  packed("maggi", "Maggi", "ಮ್ಯಾಗಿ", ["maggi", "megi"], [["70 g", 70, 14]]),
  packed("bread", "Bread", "ಬ್ರೆಡ್", ["bread", "bred"], [["400 g", 400, 40]]),
  packed("egg", "Egg", "ಮೊಟ್ಟೆ", ["motte", "egg", "eggs", "anda", "ಅಂಡಾ", "ಅಂಡೆ"], [["1 egg", 0, 7]]),
  packed("lux", "Lux soap", "ಲಕ್ಸ್ ಸೋಪ್", ["lux", "lux soap"], [["100 g", 100, 35]]),
  packed("surf", "Surf Excel", "ಸರ್ಫ್ ಎಕ್ಸೆಲ್", ["surf", "surf excel"], [["500 g", 500, 70], ["1 kg", 1000, 135]]),
  packed("colgate", "Colgate", "ಕೋಲ್ಗೇಟ್", ["colgate", "kolget"], [["100 g", 100, 55], ["200 g", 200, 105]]),
  packed("agarbatti", "Agarbatti", "ಊದಿನಕಡ್ಡಿ", ["agarbatti", "oodinakaddi"], [["1 pack", 0, 10]]),
  packed("matchbox", "Matchbox", "ಬೆಂಕಿ ಪೊಟ್ಟಣ", ["benki potna", "benki pottana", "matchbox"], [["1 box", 0, 2]]),
];
