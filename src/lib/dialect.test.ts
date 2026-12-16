// Dialect stress test: fast, clipped, regional Karnataka shop speech, as
// Chrome's kn-IN recogniser would hand it to the parser (mostly Kannada
// script, sometimes Latin). Each case says what the shopkeeper clearly means:
// a list of adds ({ id, qty } — kg/litre for loose items, packets for packed
// items) or "ignore" when nothing must be added.
import { describe, expect, it } from "vitest";
import { STARTER_CATALOG } from "./catalog";
import { parseUtterance, type Action } from "./parser";

type Add = { id: string; qty: number };
type Expected = Add[] | "ignore";
type Case = [utterance: string, expected: Expected];

const a = (id: string, qty: number): Add => ({ id, qty });
const r3 = (n: number) => Math.round(n * 1000) / 1000;

function check(text: string, expected: Expected) {
  const result = parseUtterance(text, STARTER_CATALOG);
  const got = result.actions.flatMap((x: Action) =>
    x.type === "add" ? [{ id: x.item.product.id, qty: r3(x.item.qty) }] : [],
  );
  if (expected === "ignore") {
    expect(got).toEqual([]);
  } else {
    expect(got).toEqual(expected.map((e) => ({ id: e.id, qty: r3(e.qty) })));
  }
}

describe("fast / clipped numbers (Latin)", () => {
  it.each<Case>([
    ["ond kg sakkare", [a("sugar", 1)]],
    ["erd kg akki", [a("rice", 2)]],
    ["yerd kg akki", [a("rice", 2)]],
    ["erad kilo akki", [a("rice", 2)]],
    ["erdu packet haalu", [a("milk", 2)]],
    ["mur kg eerulli", [a("onion", 3)]],
    ["moor packet haalu", [a("milk", 3)]],
    ["nalk motte", [a("egg", 4)]],
    ["nalk kg akki", [a("rice", 4)]],
    ["aid motte", [a("egg", 5)]],
    ["aar motte", [a("egg", 6)]],
    ["ent motte", [a("egg", 8)]],
    ["hatt motte", [a("egg", 10)]],
    ["aid nooru gram bella", [a("jaggery", 0.5)]],
    ["aidu nooru gram bella", [a("jaggery", 0.5)]],
    ["ainoor gram ragi", [a("ragi", 0.5)]],
    ["innoor gram rave", [a("rava", 0.2)]],
    ["nooraivattu gram rave", [a("rava", 0.15)]],
    ["ardh kg sakkare", [a("sugar", 0.5)]],
    ["ond vare kg akki", [a("rice", 1.5)]],
    ["erd vare kg akki", [a("rice", 2.5)]],
    ["mooru vare kg akki", [a("rice", 3.5)]],
    ["ondoovare kg sakkare", [a("sugar", 1.5)]],
    ["kaal kg rave", [a("rava", 0.25)]],
    ["mukkal kg togari bele", [a("toor-dal", 0.75)]],
    ["ond kaal kg sakkare", [a("sugar", 1.25)]],
  ])("%s", check);
});

describe("Kannada script as Chrome outputs it", () => {
  it.each<Case>([
    ["ಒಂದ್ ಕೆಜಿ ಸಕ್ಕರೆ", [a("sugar", 1)]],
    ["ಎರಡ್ ಕೆಜಿ ಅಕ್ಕಿ", [a("rice", 2)]],
    ["ಎರ್ಡ್ ಕೆಜಿ ಅಕ್ಕಿ", [a("rice", 2)]],
    ["ಮೂರ್ ಕೆಜಿ ಈರುಳ್ಳಿ", [a("onion", 3)]],
    ["ನಾಲ್ಕ್ ಮೊಟ್ಟೆ", [a("egg", 4)]],
    ["ಹತ್ತ್ ಮೊಟ್ಟೆ", [a("egg", 10)]],
    ["ಹತ್ತು ಮೊಟ್ಟೆ", [a("egg", 10)]],
    ["ಅರ್ಧ ಕೇಜಿ ತೊಗರಿ ಬೇಳೆ", [a("toor-dal", 0.5)]],
    ["ಐನೂರು ಗ್ರಾಂ ಬೆಲ್ಲ", [a("jaggery", 0.5)]],
    ["ಐದ್ ನೂರು ಗ್ರಾಂ ಬೆಲ್ಲ", [a("jaggery", 0.5)]],
    ["ಐನೂರ್ ಗ್ರಾಂ ಬೆಲ್ಲ", [a("jaggery", 0.5)]],
    ["ಇನ್ನೂರು ಗ್ರಾಂ ರವೆ", [a("rava", 0.2)]],
    ["ಕಾಲ್ ಕೆಜಿ ರವೆ", [a("rava", 0.25)]],
    ["ಮುಕ್ಕಾಲ್ ಕೆಜಿ ಸಕ್ಕರೆ", [a("sugar", 0.75)]],
    ["ಒಂದೂವರೆ ಕೆಜಿ ಸಕ್ಕರೆ", [a("sugar", 1.5)]],
    ["ಎರಡೂವರೆ ಕೆಜಿ ಅಕ್ಕಿ", [a("rice", 2.5)]],
    ["ಒಂದು ಕಿಲೋ ಅಕ್ಕಿ", [a("rice", 1)]],
    ["ಒಂದು ಕೆ.ಜಿ ಸಕ್ಕರೆ", [a("sugar", 1)]],
    ["1/2 ಕೆಜಿ ಸಕ್ಕರೆ", [a("sugar", 0.5)]],
    ["ಸಕ್ಕರೆ ಎರಡು ಕೆಜಿ", [a("sugar", 2)]],
    ["ಒಂದು ಲೀಟರ್ ಹಾಲು", [a("milk", 1)]],
    ["ಒಂದು ಲೀಟರು ಹಾಲು", [a("milk", 1)]],
    ["ಅರ್ಧ ಲೀಟರ್ ಹಾಲು", [a("milk", 1)]],
    ["ಐನೂರು ಎಂಎಲ್ ಹಾಲು", [a("milk", 1)]],
    ["ಎರಡು ಪ್ಯಾಕೆಟ್ ಹಾಲು", [a("milk", 2)]],
    ["ಎರಡು ಪ್ಯಾಕೇಟ್ ಹಾಲು", [a("milk", 2)]],
    ["ಎರಡು ಪ್ಯಾಕೆಟ್ಟು ಹಾಲು", [a("milk", 2)]],
    ["2 ಪ್ಯಾಕೆಟ್ ಹಾಲು", [a("milk", 2)]],
    ["ಹಾಲು ಒಂದ್ ಪ್ಯಾಕೆಟ್", [a("milk", 1)]],
    ["ಒಂದು ಪ್ಯಾಕೆಟ್ ಮೊಸರು", [a("curd", 1)]],
    ["ಅರ್ಧ ಡಜನ್ ಮೊಟ್ಟೆ", [a("egg", 6)]],
    ["ಎರಡು ಲೀಟರ್ ಕಡಲೆಕಾಯಿ ಎಣ್ಣೆ", [a("gn-oil", 2)]],
    ["ಒಂದು ಕೆಜಿ ಉಪ್ಪು", [a("salt", 1)]],
    ["ಐದು ಮ್ಯಾಗಿ", [a("maggi", 5)]],
    ["ಒಂದು ಕೆಜಿ ಸಕ್ಕರೆ ಮತ್ತು ಎರಡು ಪ್ಯಾಕೆಟ್ ಹಾಲು", [a("sugar", 1), a("milk", 2)]],
  ])("%s", check);
});

describe("Dharwad / North Karnataka", () => {
  it.each<Case>([
    ["ond kg sakkri kodri", [a("sugar", 1)]],
    ["ಒಂದು ಕೆಜಿ ಸಕ್ರಿ", [a("sugar", 1)]],
    ["ಒಂದ್ ಕಿಲೋ ಸಕ್ಕರಿ ಕೊಡ್ರಿ", [a("sugar", 1)]],
    ["yerd kg akki haakri", [a("rice", 2)]],
    ["ardha kilo shenga kodri", [a("groundnut", 0.5)]],
    ["shenga ond kilo", [a("groundnut", 1)]],
    ["ಅರ್ಧ ಕೆಜಿ ಶೇಂಗಾ", [a("groundnut", 0.5)]],
    ["ond kilo ullagaddi kodri", [a("onion", 1)]],
    ["ಒಂದು ಕೆಜಿ ಉಳ್ಳಾಗಡ್ಡಿ", [a("onion", 1)]],
    ["yerd kilo batate kodri", [a("potato", 2)]],
    ["ಒಂದು ಕೆಜಿ ಬಟಾಟೆ", [a("potato", 1)]],
    ["ond packet haal kodri", [a("milk", 1)]],
    ["ond kilo godi hittu kodri", [a("atta", 1)]],
    ["ond kilo avalakki kodri", [a("poha", 1)]],
    ["ardha kilo bella mattu kaal kilo chaha pudi", [a("jaggery", 0.5), a("redlabel", 1)]],
    ["ond kilo jola kodri", "ignore"],
    ["ಎರಡು ಕೆಜಿ ಜೋಳ", "ignore"],
    ["sakkare byaada", "ignore"],
    ["haalu byada", "ignore"],
    ["ಸಕ್ಕರೆ ಬ್ಯಾಡ", "ignore"],
    ["sakkare bekagilla", "ignore"],
  ])("%s", check);
});

describe("Bengaluru / Mysuru", () => {
  it.each<Case>([
    ["ond kg sakre kodi", [a("sugar", 1)]],
    ["ardha kg togri bele", [a("toor-dal", 0.5)]],
    ["eradu packet nandini haalu", [a("milk", 2)]],
    ["ondu cover haalu", [a("milk", 1)]],
    ["ondu kg eerulli mattu ardha kg tomato", [a("onion", 1), a("tomato", 0.5)]],
    ["ardha kg kadlebele", [a("chana-dal", 0.5)]],
    ["kaal kg uddina bele", [a("urad-dal", 0.25)]],
    ["ondu kg hesru bele", [a("moong-dal", 1)]],
    ["eradu maggi ondu good day", [a("maggi", 2), a("goodday", 1)]],
    ["ondu kg akki mattu ondu packet uppu", [a("rice", 1), a("salt", 1)]],
    ["ondu packet mosru", [a("curd", 1)]],
    ["ondu kg sakkarenu kodi", [a("sugar", 1)]],
    ["ondu kg akkinu kodi", [a("rice", 1)]],
    ["ಒಂದು ಕೆಜಿ ಅಕ್ಕಿನ ಕೊಡಿ", [a("rice", 1)]],
    ["ಹಾಲನ್ನು ಎರಡು ಪ್ಯಾಕೆಟ್ ಕೊಡಿ", [a("milk", 2)]],
    ["ಕೊತ್ತಂಬ್ರಿ ಹತ್ತು ರೂಪಾಯಿ", [a("coriander", 10 / 80)]],
  ])("%s", check);
});

describe("Kalaburagi / Hindi mix", () => {
  it.each<Case>([
    ["ek kilo chawal", [a("rice", 1)]],
    ["paanch kilo chawal", [a("rice", 5)]],
    ["do kilo cheeni", [a("sugar", 2)]],
    ["ಎರಡು ಕೆಜಿ ಚೀನಿ", [a("sugar", 2)]],
    ["sava kilo cheeni", [a("sugar", 1.25)]],
    ["ek kilo shakkar", [a("sugar", 1)]],
    ["ಏಕ್ ಕಿಲೋ ಸಕ್ಕರೆ", [a("sugar", 1)]],
    ["aadha kilo toor dal", [a("toor-dal", 0.5)]],
    ["ಆಧಾ ಕಿಲೋ ಸಕ್ಕರೆ", [a("sugar", 0.5)]],
    ["paav kilo sakkare", [a("sugar", 0.25)]],
    ["dedh kilo atta", [a("atta", 1.5)]],
    ["ಡೇಢ್ ಕಿಲೋ ಅಕ್ಕಿ", [a("rice", 1.5)]],
    ["dhai kilo atta", [a("atta", 2.5)]],
    ["teen packet doodh", [a("milk", 3)]],
    ["ek packet maggi", [a("maggi", 1)]],
    ["do kilo aloo", [a("potato", 2)]],
    ["ek kilo pyaaz", [a("onion", 1)]],
    ["chaar anda", [a("egg", 4)]],
    ["ek kilo gud", [a("jaggery", 1)]],
    ["do kilo cheeni aur ek kilo atta", [a("sugar", 2), a("atta", 1)]],
  ])("%s", check);
});

describe("coastal", () => {
  it.each<Case>([
    ["ond kayi kodi", "ignore"],
    ["ond packet halu kodla", [a("milk", 1)]],
    ["akki ond kilo kodi maraya", [a("rice", 1)]],
    ["ond kilo bella kodle", [a("jaggery", 1)]],
    ["ardha kilo sakkare kodla mattu ond packet halu", [a("sugar", 0.5), a("milk", 1)]],
  ])("%s", check);
});

describe("several items, quantity before or after", () => {
  it.each<Case>([
    ["ondu kg sakkare eradu kg akki ardha kg togari bele", [a("sugar", 1), a("rice", 2), a("toor-dal", 0.5)]],
    ["sakkare ondu kg akki eradu kg haalu ondu packet", [a("sugar", 1), a("rice", 2), a("milk", 1)]],
    ["ondu kg sakkare and two packet milk", [a("sugar", 1), a("milk", 2)]],
    ["eradu kg sakkare akki ondu kg", [a("sugar", 2), a("rice", 1)]],
    ["haalu eradu packet mosaru ondu packet", [a("milk", 2), a("curd", 1)]],
    ["sakkare akki bella", [a("sugar", 1), a("rice", 1), a("jaggery", 1)]],
    ["eradu packet haalu matte ondu bread", [a("milk", 2), a("bread", 1)]],
    ["ond kg sakkare erdu packet haalu", [a("sugar", 1), a("milk", 2)]],
    ["ಒಂದು ಕೆಜಿ ಸಕ್ಕರೆ ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು", [a("sugar", 1), a("rice", 2), a("milk", 1)]],
    ["mooru kg alla eradu kg sakkare", [a("sugar", 2)]],
  ])("%s", check);
});

describe("money amounts", () => {
  it.each<Case>([
    ["hatt rupayi kothambari", [a("coriander", 10 / 80)]],
    ["das rupaye kothambari", [a("coriander", 10 / 80)]],
    ["ಹತ್ತು ರೂಪಾಯಿದು ಕೊತ್ತಂಬರಿ", [a("coriander", 10 / 80)]],
    ["₹10 ಕೊತ್ತಂಬರಿ", [a("coriander", 10 / 80)]],
    ["kothambari soppu ippattu rupayi", [a("coriander", 20 / 80)]],
    ["₹20 menasinakayi", [a("chilli", 20 / 60)]],
    ["ippatt rupayi menasinakai", [a("chilli", 20 / 60)]],
    ["ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಮೆಣಸಿನಕಾಯಿ", [a("chilli", 20 / 60)]],
    ["20 rupees chilli", [a("chilli", 20 / 60)]],
    ["aivatt rupayi eerulli", [a("onion", 50 / 40)]],
    ["ಐವತ್ತು ರೂಪಾಯಿ ಈರುಳ್ಳಿ", [a("onion", 50 / 40)]],
    ["nooru rupayi tomato", [a("tomato", 100 / 30)]],
    ["₹50 ಬೆಲ್ಲ", [a("jaggery", 50 / 70)]],
    ["ಹತ್ತು ರೂಪಾಯಿ ಗುಡ್ ಡೇ", [a("goodday", 1)]],
    ["ಐದು ರೂಪಾಯಿ ಪಾರ್ಲೆ ಜಿ", [a("parleg", 1)]],
  ])("%s", check);
});

describe("polite filler does not break parsing", () => {
  it.each<Case>([
    ["anna ondu kg sakkare kodi", [a("sugar", 1)]],
    ["amma eradu packet haalu beku", [a("milk", 2)]],
    ["swalpa ardha kg bella kodi", [a("jaggery", 0.5)]],
    ["please ondu kg akki kodi", [a("rice", 1)]],
    ["ondu kg sakkare haaki", [a("sugar", 1)]],
    ["sakkare ondu kg kodi please", [a("sugar", 1)]],
    ["nange ondu kg sakkare beku", [a("sugar", 1)]],
    ["akka ond packet mosaru kodi", [a("curd", 1)]],
    ["ondu kg sakkare kodappa", [a("sugar", 1)]],
    ["sir ondu packet haalu", [a("milk", 1)]],
    ["ಅಣ್ಣ ಒಂದು ಕೆಜಿ ಸಕ್ಕರೆ ಕೊಡಿ", [a("sugar", 1)]],
    ["ಸ್ವಲ್ಪ ಅರ್ಧ ಕೆಜಿ ಬೆಲ್ಲ ಕೊಡಿ", [a("jaggery", 0.5)]],
    ["ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು ಬೇಕು", [a("milk", 1)]],
    ["anna sakkare ondu kg akki eradu kg", [a("sugar", 1), a("rice", 2)]],
    ["amma haalu eradu packet mosaru ondu packet", [a("milk", 2), a("curd", 1)]],
  ])("%s", check);
});

describe("shop chatter adds nothing", () => {
  it.each<Case>([
    ["hegiddira anna", "ignore"],
    ["nimma maga yelli odtidane", "ignore"],
    ["nimma magalu chennagi odtidaala", "ignore"],
    ["bus stop hatra iddini", "ignore"],
    ["naale bartini", "ignore"],
    ["oota aayta", "ignore"],
    ["yen samachara", "ignore"],
    ["ond nimisha iri", "ignore"],
    ["eradu dina aaytu nimmanna nodi", "ignore"],
    ["hattu gante ge angadi muchtini", "ignore"],
    ["chutta kodi", "ignore"],
    ["kya haal hai bhai", "ignore"],
    ["ಹೇಗಿದ್ದೀರಾ", "ignore"],
    ["ಊಟ ಆಯ್ತಾ", "ignore"],
    ["ಬಸ್ ಸ್ಟಾಪ್ ಹತ್ರ", "ignore"],
    ["ಮಳೆ ಬರ್ತಿದೆ", "ignore"],
    ["ಏನ್ ಬೇಕು ಅಣ್ಣ", "ignore"],
    // chatter that names a product but is not an order
    ["sakkare bele jaasti aagide", "ignore"],
    ["haalu innu bandilla", "ignore"],
    ["ಸಕ್ಕರೆ ಖಾಲಿ ಆಗಿದೆ", "ignore"],
  ])("%s", check);
});
