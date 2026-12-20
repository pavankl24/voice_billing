// Hardware pack: a Karnataka hardware, plumbing, electrical and paint shop. Size, grade
// and brand matter, so most items have their common sizes as variants, and the voice
// picks the variant from the size words (lib/measures.ts):
//   "ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಎರಡು" / "half inch pipe two"   → PVC pipe ½ inch, 2 lengths
//   "ಮುಕ್ಕಾಲು ಇಂಚು ಎಲ್ಬೋ ನಾಲ್ಕು"                    → elbow ¾ inch × 4
//   "two inch screw ondu box"                     → 2 inch screws, 1 box
//   "ಹತ್ತು ಮೀಟರ್ ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್"                → 1.5 sq mm wire by the metre, 10 m
//   "ಒಂದು ಕಾಯಿಲ್ ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್"               → the 90 m coil
//   "ನಾಲ್ಕು ಲೀಟರ್ ಏಷ್ಯನ್ ಪೇಂಟ್"                     → the 4 litre tin
//   "9 ವ್ಯಾಟ್ ಬಲ್ಬ್ ಮೂರು"                          → 9 W LED bulb × 3
//   "ಅರ್ಧ ಕೆಜಿ ಎರಡು ಇಂಚು ಮೊಳೆ"                      → 2 inch nails, ½ kg
//   "ಹತ್ತು ಚೀಲ ಸಿಮೆಂಟ್"                            → 10 bags
// Labels: "½ inch (6 m)" = a 6 m length of ½" pipe; "(per m)" / "per kg" = any amount;
// "coil (90 m)", "box", "1 bag". Sand and aggregate by the load are left out.
// Names as said: English · Kannada script · Kannada in Latin letters · Hindi · other names
// (also as a Kannada speech recogniser writes them: "ಪೈಪ್", "ಪೈಪು", "ಎಲ್ಬೋ", "ಎಲ್ಬೊ").
// No prices: every shop sets its own. `popular` = ticked by default.
import { packSection } from "./make";
import type { PackItem } from "./index";

const section = packSection("hw");
const PV = section("PVC pipes and fittings");
const CP = section("CPVC, GI and valves");
const SN = section("Taps and sanitary");
const EW = section("Electrical wires and switches");
const LT = section("Lights and fans");
const FX = section("Screws, nails and bolts");
const LK = section("Locks, hinges and door fittings");
const PT = section("Paint and painting");
const TL = section("Tools");
const CM = section("Cement, putty and adhesives");
const GD = section("Hose, rope and wire");

const ONE = { sizes: "1 piece" };
const IN = (sizes: string, length?: string) => ({ sizes: sizes.split("|").map((s) => (length ? `${s} inch (${length})` : `${s} inch`)).join("|") });
/** pipe and fitting sizes */
const P9 = "½|¾|1|1¼|1½|2|2½|3|4";
const P6 = "½|¾|1|1¼|1½|2";
const CPVC = "½|¾|1|1¼|1½|2";
const WIRE = (gauges: string) =>
  ({ sizes: gauges.split("|").flatMap((g) => [`${g} sq mm (per m)`, `${g} sq mm coil (90 m)`]).join("|") });
const SCREW = (sizes: string) => ({ sizes: sizes.split("|").flatMap((s) => [`${s} inch`, `${s} inch box`]).join("|") });
const NAIL = (sizes: string) => ({ sizes: sizes.split("|").map((s) => `${s} inch (per kg)`).join("|") });
const MM = (sizes: string) => ({ sizes: sizes.split("|").map((s) => `${s} mm`).join("|") });
const W = (sizes: string) => ({ sizes: sizes.split("|").map((s) => `${s} W`).join("|") });
const AMP = (sizes: string) => ({ sizes: sizes.split("|").map((s) => `${s} A`).join("|") });
const BAG = { sizes: "1 bag" };

export const HARDWARE_PACK: PackItem[] = [
  // ── PVC pipes and fittings ──
  PV("PVC Pipe", "ಪಿವಿಸಿ ಪೈಪ್", "pivisi paip", "pvc pipe", "pvc pipe|pipe|ಪೈಪ್|ಪೈಪು|ಪೈಪ|paipu|pvc|ಪಿವಿಸಿ|water pipe|ನೀರಿನ ಪೈಪ್|pressure pipe|ಪಿವಿಸಿ ಪೈಪು", { ...IN(P9, "6 m"), pop: true }),
  PV("SWR Drain Pipe", "ಡ್ರೈನೇಜ್ ಪೈಪ್", "drainej paip", "drainage pipe", "drainage pipe|swr pipe|drain pipe|ಡ್ರೈನೇಜ್ ಪೈಪು|ಎಸ್ಡಬ್ಲ್ಯುಆರ್ ಪೈಪ್|sewer pipe|ಗಲೀಜು ನೀರಿನ ಪೈಪ್", IN("2½|3|4|6", "3 m")),
  PV("Elbow", "ಎಲ್ಬೋ", "elbo", "elbow", "elbow|elbo|ಎಲ್ಬೊ|ಎಲ್ಬೋವ್|pvc elbow|ಪಿವಿಸಿ ಎಲ್ಬೋ|elbows|ಎಲ್ಬೋಗಳು", { ...IN(P9), pop: true }),
  PV("Tee", "ಟೀ", "tee", "tee joint", "tee|ಟೀ ಜಾಯಿಂಟ್|tee joint|pvc tee|ಪಿವಿಸಿ ಟೀ|t joint|ಟಿ ಜಾಯಿಂಟ್", { ...IN(P9), pop: true }),
  PV("Coupler", "ಕಪ್ಲರ್", "kaplar", "coupling", "coupler|coupling|ಕಪ್ಲಿಂಗ್|pipe socket|pvc socket|ಕಪ್ಲರು|kapling|joint", { ...IN(P9), pop: true }),
  PV("Reducer", "ರಿಡ್ಯೂಸರ್", "ridyusar", "reducer", "reducer|ರೆಡ್ಯೂಸರ್|reducing socket|ರಿಡ್ಯೂಸರು|reduser", IN("¾ x ½|1 x ½|1 x ¾|1½ x 1|2 x 1|2 x 1½")),
  PV("End Cap", "ಎಂಡ್ ಕ್ಯಾಪ್", "end kyaap", "end cap", "end cap|endcap|ಕ್ಯಾಪ್|cap|pipe cap|ಮುಚ್ಚಳ ಕ್ಯಾಪ್|ಎಂಡ್‌ಕ್ಯಾಪ್", IN(P9)),
  PV("MTA", "ಎಂಟಿಎ", "em ti e", "male thread adapter", "mta|male thread adapter|ಮೇಲ್ ಥ್ರೆಡ್|male adapter|em tea", { ...IN(P6), pop: true }),
  PV("FTA", "ಎಫ್‌ಟಿಎ", "ef ti e", "female thread adapter", "fta|female thread adapter|ಫೀಮೇಲ್ ಥ್ರೆಡ್|female adapter|ef tea", IN(P6)),
  PV("Union", "ಯೂನಿಯನ್", "yooniyan", "union", "union|pvc union|ಯುನಿಯನ್|union joint", IN(P6)),
  PV("Bend", "ಬೆಂಡ್", "bend", "bend", "bend|pipe bend|pvc bend|ಬೆಂಡು|long bend", IN(P9)),
  PV("Pipe Plug", "ಪೈಪ್ ಪ್ಲಗ್", "paip plag", "pipe plug", "threaded plug|end plug|pipe plug cap", IN(P6)),
  PV("Nipple", "ನಿಪ್ಪಲ್", "nippal", "nipple", "nipple|ನಿಪ್ಪಲ್ಲು|pipe nipple|hex nipple|ಹೆಕ್ಸ್ ನಿಪ್ಪಲ್", IN(P6)),
  PV("Pipe Clamp", "ಪೈಪ್ ಕ್ಲ್ಯಾಂಪ್", "paip klaamp", "pipe clamp", "pipe clamp|clamp|ಕ್ಲ್ಯಾಂಪ್|ಕ್ಲಾಂಪ್|saddle|ಸ್ಯಾಡಲ್|pipe clip|klamp", IN(P6)),
  PV("Solvent Cement", "ಸಾಲ್ವೆಂಟ್ ಸಿಮೆಂಟ್", "saalvent siment", "solvent cement", "solvent|solvent cement|ಸಾಲ್ವೆಂಟ್|pvc solution|pipe gum|ಪೈಪ್ ಗಮ್|solution|ಸೊಲ್ಯೂಷನ್", { sizes: "50 ml|100 ml|250 ml|500 ml|1 l", pop: true }),
  PV("Teflon Tape", "ಟೆಫ್ಲಾನ್ ಟೇಪ್", "teflaan teep", "teflon tape", "teflon tape|teflon|ಟೆಫ್ಲಾನ್|thread tape|ಥ್ರೆಡ್ ಟೇಪ್|seal tape|ptfe tape|ಟೆಪ್ಲಾನ್", { ...ONE, pop: true }),
  PV("Ball Valve", "ಬಾಲ್ ವಾಲ್ವ್", "baal vaalv", "ball valve", "ball valve|ಬಾಲ್ ವಾಲ್|pvc valve|valve|ವಾಲ್ವ್|ball valv|ಬಾಲ್‌ವಾಲ್ವ್", { ...IN(P6), pop: true }),
  PV("Foot Valve", "ಫುಟ್ ವಾಲ್ವ್", "fut vaalv", "foot valve", "foot valve|ಫೂಟ್ ವಾಲ್ವ್|foot valv|ಪುಟ್ ವಾಲ್ವ್|footvalve|ಫುಟ್‌ವಾಲ್ವ್", IN("1|1¼|1½|2|2½|3")),
  PV("Non Return Valve", "ನಾನ್ ರಿಟರ್ನ್ ವಾಲ್ವ್", "naan ritarn vaalv", "nrv", "non return valve|nrv|ಎನ್‌ಆರ್‌ವಿ|check valve|ಚೆಕ್ ವಾಲ್ವ್", IN("½|¾|1|1¼|1½|2")),
  PV("Floor Trap", "ಫ್ಲೋರ್ ಟ್ರ್ಯಾಪ್", "floor traap", "nahani trap", "floor trap|nahani trap|ನಹಣಿ ಟ್ರ್ಯಾಪ್|nahani|ಫ್ಲೋರ್ ಟ್ರಾಪ್|drain trap|jali trap", IN("2½|3|4")),
  PV("Gully Trap", "ಗಲ್ಲಿ ಟ್ರ್ಯಾಪ್", "galli traap", "gully trap", "gully trap|galli trap|ಗಲ್ಲಿ ಟ್ರಾಪ್|p trap|ಪಿ ಟ್ರ್ಯಾಪ್", IN("3|4")),
  PV("Door Bend", "ಡೋರ್ ಬೆಂಡ್", "door bend", "door bend", "door bend|swr bend|drain bend|ಡ್ರೈನೇಜ್ ಬೆಂಡ್", IN("2½|3|4")),
  PV("Y Tee", "ವೈ ಟೀ", "vai tee", "y tee", "y tee|y joint|ವೈ ಜಾಯಿಂಟ್|wye|y tee swr", IN("3|4")),

  // ── CPVC, GI and valves ──
  CP("CPVC Pipe", "ಸಿಪಿವಿಸಿ ಪೈಪ್", "sipivisi paip", "cpvc pipe", "cpvc pipe|cpvc|ಸಿಪಿವಿಸಿ|hot water pipe|ಬಿಸಿ ನೀರಿನ ಪೈಪ್|ಸಿಪಿವಿಸಿ ಪೈಪು", { ...IN(CPVC, "3 m"), pop: true }),
  CP("CPVC Elbow", "ಸಿಪಿವಿಸಿ ಎಲ್ಬೋ", "sipivisi elbo", "cpvc elbow", "cpvc elbow|cpvc elbo|ಸಿಪಿವಿಸಿ ಎಲ್ಬೊ", IN(CPVC)),
  CP("CPVC Tee", "ಸಿಪಿವಿಸಿ ಟೀ", "sipivisi tee", "cpvc tee", "cpvc tee|cpvc t|ಸಿಪಿವಿಸಿ ಟಿ", IN(CPVC)),
  CP("CPVC Coupler", "ಸಿಪಿವಿಸಿ ಕಪ್ಲರ್", "sipivisi kaplar", "cpvc coupler", "cpvc coupler|cpvc coupling|cpvc socket|ಸಿಪಿವಿಸಿ ಸಾಕೆಟ್", IN(CPVC)),
  CP("CPVC MTA", "ಸಿಪಿವಿಸಿ ಎಂಟಿಎ", "sipivisi em ti e", "cpvc mta", "cpvc mta|cpvc male adapter|cpvc male thread", IN("½|¾|1")),
  CP("CPVC FTA", "ಸಿಪಿವಿಸಿ ಎಫ್‌ಟಿಎ", "sipivisi ef ti e", "cpvc fta", "cpvc fta|cpvc female adapter|cpvc female thread", IN("½|¾|1")),
  CP("CPVC Ball Valve", "ಸಿಪಿವಿಸಿ ಬಾಲ್ ವಾಲ್ವ್", "sipivisi baal vaalv", "cpvc ball valve", "cpvc ball valve|cpvc valve|ಸಿಪಿವಿಸಿ ವಾಲ್ವ್", IN("½|¾|1")),
  CP("CPVC Solvent", "ಸಿಪಿವಿಸಿ ಸಾಲ್ವೆಂಟ್", "sipivisi saalvent", "cpvc solvent", "cpvc solvent|cpvc solution|cpvc gum|ಸಿಪಿವಿಸಿ ಗಮ್", { sizes: "50 ml|100 ml|250 ml" }),
  CP("GI Pipe", "ಜಿಐ ಪೈಪ್", "ji ai paip", "gi pipe", "gi pipe|iron pipe|ಕಬ್ಬಿಣದ ಪೈಪ್|galvanised pipe|ಜಿ ಐ ಪೈಪ್|ಜಿಐ ಪೈಪು", IN("½|¾|1|1¼|1½|2", "6 m")),
  CP("GI Elbow", "ಜಿಐ ಎಲ್ಬೋ", "ji ai elbo", "gi elbow", "gi elbow|iron elbow|ಜಿ ಐ ಎಲ್ಬೋ", IN("½|¾|1|1¼|1½|2")),
  CP("GI Tee", "ಜಿಐ ಟೀ", "ji ai tee", "gi tee", "gi tee|iron tee|ಜಿ ಐ ಟೀ", IN("½|¾|1|1¼|1½|2")),
  CP("GI Socket", "ಜಿಐ ಸಾಕೆಟ್", "ji ai saaket", "gi socket", "gi socket|gi coupler|iron socket|ಜಿ ಐ ಸಾಕೆಟ್", IN("½|¾|1|1¼|1½|2")),
  CP("Brass Gate Valve", "ಗೇಟ್ ವಾಲ್ವ್", "geet vaalv", "gate valve", "gate valve|brass valve|ಬ್ರಾಸ್ ವಾಲ್ವ್|ಗೇಟ್ ವಾಲ್|gate valv", IN("½|¾|1|1¼|1½|2")),
  CP("Float Valve", "ಫ್ಲೋಟ್ ವಾಲ್ವ್", "flot vaalv", "ball cock", "float valve|ball cock|ಬಾಲ್ ಕಾಕ್|tank float|ಟ್ಯಾಂಕ್ ಬಾಲ್|float|ಫ್ಲೋಟ್", IN("½|¾|1")),

  // ── Taps and sanitary ──
  SN("Bib Cock", "ನಲ್ಲಿ", "nalli", "tap", "tap|bib cock|bibcock|nalli|ಟ್ಯಾಪ್|ನಳ|nala|water tap|ಬಿಬ್ ಕಾಕ್|ನಲ್ಲಿ ಟ್ಯಾಪ್", { sizes: "plastic|brass|steel", pop: true }),
  SN("Pillar Cock", "ಪಿಲ್ಲರ್ ಕಾಕ್", "pillar kaak", "pillar tap", "pillar cock|pillar tap|basin tap|ಬೇಸಿನ್ ಟ್ಯಾಪ್|ಪಿಲ್ಲರ್ ಟ್ಯಾಪ್", ONE),
  SN("Angle Valve", "ಆಂಗಲ್ ವಾಲ್ವ್", "aangal vaalv", "angle valve", "angle valve|angle cock|ಆಂಗಲ್ ಕಾಕ್|angle valv|ಆಂಗಲ್ ವಾಲ್", { ...ONE, pop: true }),
  SN("Two Way Tap", "ಟು ವೇ ಟ್ಯಾಪ್", "tu vee tyaap", "two way tap", "two way tap|2 way tap|two way cock|ಟು ವೇ ಕಾಕ್|washing machine tap", ONE),
  SN("Sink Tap", "ಸಿಂಕ್ ಟ್ಯಾಪ್", "sink tyaap", "sink cock", "sink tap|sink cock|kitchen tap|ಕಿಚನ್ ಟ್ಯಾಪ್|swan neck tap", ONE),
  SN("Wall Mixer", "ವಾಲ್ ಮಿಕ್ಸರ್", "vaal miksar", "wall mixer", "wall mixer|mixer|ಮಿಕ್ಸರ್|diverter|ಡೈವರ್ಟರ್|hot cold mixer", ONE),
  SN("Shower", "ಶವರ್", "shavar", "shower", "shower|overhead shower|ಶವರ್ ಹೆಡ್|shower head|shavar", ONE),
  SN("Health Faucet", "ಹೆಲ್ತ್ ಫಾಸೆಟ್", "helt phaaset", "health faucet", "health faucet|hand shower|ಹ್ಯಾಂಡ್ ಶವರ್|jet spray|ಜೆಟ್ ಸ್ಪ್ರೇ|health fausset|ಹೆಲ್ತ್ ಫಾಸೆಟ್ಟು", { ...ONE, pop: true }),
  SN("Connection Pipe", "ಕನೆಕ್ಷನ್ ಪೈಪ್", "kanekshan paip", "connection pipe", "connection pipe|connection|ಕನೆಕ್ಷನ್|flexible pipe|ಫ್ಲೆಕ್ಸಿಬಲ್ ಪೈಪ್|connector pipe|ಕನೆಕ್ಷನ್ ಪೈಪು", { ...IN("12|18|24"), pop: true }),
  SN("Waste Pipe", "ವೇಸ್ಟ್ ಪೈಪ್", "veest paip", "waste pipe", "waste pipe|basin waste pipe|ವೇಸ್ಟ್ ಪೈಪು|waste coupling|ವೇಸ್ಟ್ ಕಪ್ಲಿಂಗ್", ONE),
  SN("Bottle Trap", "ಬಾಟಲ್ ಟ್ರ್ಯಾಪ್", "baatal traap", "bottle trap", "bottle trap|ಬಾಟಲ್ ಟ್ರಾಪ್|basin trap", ONE),
  SN("Wash Basin", "ವಾಶ್ ಬೇಸಿನ್", "vaash beesin", "wash basin", "wash basin|basin|ಬೇಸಿನ್|washbasin|ವಾಷ್ ಬೇಸಿನ್", ONE),
  SN("Kitchen Sink", "ಕಿಚನ್ ಸಿಂಕ್", "kichan sink", "kitchen sink", "kitchen sink|sink|ಸಿಂಕ್|steel sink|ಸ್ಟೀಲ್ ಸಿಂಕ್", ONE),
  SN("Western Toilet", "ವೆಸ್ಟರ್ನ್ ಟಾಯ್ಲೆಟ್", "vestarn taaylet", "commode", "western toilet|commode|ಕಮೋಡ್|ewc|western closet|ವೆಸ್ಟರ್ನ್ ಕಮೋಡ್", ONE),
  SN("Indian Toilet", "ಇಂಡಿಯನ್ ಟಾಯ್ಲೆಟ್", "indiyan taaylet", "indian toilet", "indian toilet|iwc|indian closet|orissa pan|ಒರಿಸ್ಸಾ ಪ್ಯಾನ್", ONE),
  SN("Flush Tank", "ಫ್ಲಶ್ ಟ್ಯಾಂಕ್", "flash tyaank", "flush tank", "flush tank|cistern|ಸಿಸ್ಟರ್ನ್|flush|ಫ್ಲಶ್|ಪ್ಲಶ್ ಟ್ಯಾಂಕ್", ONE),
  SN("Toilet Seat Cover", "ಸೀಟ್ ಕವರ್", "seet kavar", "seat cover", "seat cover|toilet seat|ಟಾಯ್ಲೆಟ್ ಸೀಟ್|commode seat cover", ONE),
  SN("Towel Rod", "ಟವೆಲ್ ರಾಡ್", "tavel raad", "towel rod", "towel rod|towel stand|ಟವೆಲ್ ಸ್ಟ್ಯಾಂಡ್|towel ring|ಟವಲ್ ರಾಡ್", { sizes: "18 inch|24 inch" }),
  SN("Soap Dish", "ಸೋಪ್ ಡಿಶ್", "soop dish", "soap dish", "soap dish|soap stand|ಸೋಪ್ ಸ್ಟ್ಯಾಂಡ್|soap case", ONE),
  SN("Water Tank", "ನೀರಿನ ಟ್ಯಾಂಕ್", "neerina tyaank", "water tank", "water tank|tank|ಟ್ಯಾಂಕ್|sintex|ಸಿಂಟೆಕ್ಸ್|ಟ್ಯಾಂಕು|overhead tank|syntax tank", { sizes: "500 l|750 l|1000 l|1500 l|2000 l" }),
  SN("Jet Pipe", "ಜೆಟ್ ಪೈಪ್", "jet paip", "jet pipe", "jet pipe|health faucet pipe|shower tube|ಶವರ್ ಪೈಪ್", ONE),

  // ── Electrical wires and switches ──
  EW("Wire", "ವೈರ್", "vair", "taar", "wire|ವೈರು|ವಯರ್|electric wire|current wire|ಕರೆಂಟ್ ವೈರ್|house wire|ವೈರ|copper wire|taar|wiring wire", { ...WIRE("0.75|1|1.5|2.5|4|6"), pop: true }),
  EW("Finolex Wire", "ಫಿನೋಲೆಕ್ಸ್ ವೈರ್", "finoleks vair", "finolex wire", "finolex wire|finolex|ಫಿನೋಲೆಕ್ಸ್|finolax|ಫಿನೊಲೆಕ್ಸ್ ವೈರ್", { ...WIRE("1|1.5|2.5|4"), pop: true }),
  EW("Havells Wire", "ಹ್ಯಾವೆಲ್ಸ್ ವೈರ್", "hyaavels vair", "havells wire", "havells wire|havells|ಹ್ಯಾವೆಲ್ಸ್|havels|ಹೆವೆಲ್ಸ್ ವೈರ್", WIRE("1|1.5|2.5|4")),
  EW("Polycab Wire", "ಪಾಲಿಕ್ಯಾಬ್ ವೈರ್", "paalikyaab vair", "polycab wire", "polycab wire|polycab|ಪಾಲಿಕ್ಯಾಬ್|polykab|ಪಾಲಿಕ್ಯಾಬ್ ವೈರು", WIRE("1|1.5|2.5|4")),
  EW("Anchor Wire", "ಆಂಕರ್ ವೈರ್", "aankar vair", "anchor wire", "anchor wire|anchor|ಆಂಕರ್|ಆಂಕರ್ ವೈರು", WIRE("1|1.5|2.5|4")),
  EW("Twin Flexible Wire", "ಟ್ವಿನ್ ವೈರ್", "tvin vair", "twin wire", "twin wire|flexible wire|twin flex|ಫ್ಲೆಕ್ಸಿಬಲ್ ವೈರ್|ಡಬಲ್ ವೈರ್|double wire|2 core wire", { sizes: "per m|coil (90 m)", def: "per m" }),
  EW("Speaker and TV Cable", "ಕೇಬಲ್ ವೈರ್", "keebal vair", "cable", "cable|tv cable|cable wire|ಕೇಬಲ್|coaxial cable|ಟಿವಿ ಕೇಬಲ್|dish cable", { sizes: "per m|coil (90 m)", def: "per m" }),
  EW("Earth Wire", "ಅರ್ತ್ ವೈರ್", "art vair", "earthing wire", "earth wire|earthing wire|ಅರ್ಥ್ ವೈರ್|gi earth wire", { sizes: "per m|per kg", def: "per m" }),
  EW("Switch", "ಸ್ವಿಚ್", "svich", "switch", "switch|ಸ್ವಿಚ್ಚು|switches|ಸ್ವಿಚ್‌ಗಳು|modular switch|ಮಾಡ್ಯುಲರ್ ಸ್ವಿಚ್|light switch|svich", { ...AMP("6|16"), pop: true }),
  EW("Socket", "ಸಾಕೆಟ್", "saaket", "socket", "socket|ಸಾಕೆಟ್ಟು|plug socket|ಪ್ಲಗ್ ಸಾಕೆಟ್|power socket|5 pin socket|ಸಾಕಿಟ್", { ...AMP("6|16"), pop: true }),
  EW("Switch Board", "ಸ್ವಿಚ್ ಬೋರ್ಡ್", "svich boord", "switch board", "switch board|switchboard|board|ಬೋರ್ಡ್|ಸ್ವಿಚ್‌ಬೋರ್ಡ್|modular box|ಮಾಡ್ಯುಲರ್ ಬಾಕ್ಸ್|gang box", { sizes: "2 module|4 module|6 module|8 module|12 module" }),
  EW("Bulb Holder", "ಹೋಲ್ಡರ್", "hooldar", "holder", "holder|bulb holder|ಬಲ್ಬ್ ಹೋಲ್ಡರ್|batten holder|ಪೆಂಡೆಂಟ್ ಹೋಲ್ಡರ್|angle holder|ಹೋಲ್ಡರು", { ...ONE, pop: true }),
  EW("Plug Top", "ಪ್ಲಗ್ ಟಾಪ್", "plag taap", "plug", "plug top|plug|ಪ್ಲಗ್|ಪ್ಲಗ್ಗು|3 pin plug|three pin plug|ಮೂರು ಪಿನ್ ಪ್ಲಗ್", { ...AMP("6|16"), pop: true }),
  EW("Extension Board", "ಎಕ್ಸ್‌ಟೆನ್ಶನ್ ಬೋರ್ಡ್", "ekstenshan boord", "extension board", "extension board|extension|ಎಕ್ಸ್ಟೆನ್ಶನ್|spike guard|ಸ್ಪೈಕ್ ಗಾರ್ಡ್|extension box|multi plug|ಮಲ್ಟಿ ಪ್ಲಗ್", { ...ONE, pop: true }),
  EW("MCB", "ಎಂಸಿಬಿ", "em si bi", "mcb", "mcb|ಎಂ ಸಿ ಬಿ|circuit breaker|breaker|ಬ್ರೇಕರ್|trip switch|em c b", AMP("6|10|16|20|32")),
  EW("Distribution Box", "ಡಿಬಿ ಬಾಕ್ಸ್", "di bi baaks", "db box", "db box|distribution box|mcb box|ಎಂಸಿಬಿ ಬಾಕ್ಸ್|ಡಿ ಬಿ ಬಾಕ್ಸ್", { sizes: "4 way|6 way|8 way|12 way" }),
  EW("Kit Kat Fuse", "ಕಿಟ್‌ಕ್ಯಾಟ್ ಫ್ಯೂಸ್", "kitkyaat fyooj", "kitkat fuse", "kitkat fuse|fuse|ಫ್ಯೂಸ್|kit kat|fuse carrier|ಫ್ಯೂಸು", AMP("16|32|63")),
  EW("Fuse Wire", "ಫ್ಯೂಸ್ ವೈರ್", "fyooj vair", "fuse wire", "fuse wire|fuse taar|ಫ್ಯೂಜ್ ವೈರ್", ONE),
  EW("Insulation Tape", "ಇನ್ಸುಲೇಶನ್ ಟೇಪ್", "insuleeshan teep", "insulation tape", "insulation tape|electrical tape|ಪ್ಲಾಸ್ಟರ್ ಟೇಪ್|plaster tape|black tape|ಕರಿ ಟೇಪ್|insulation|ಇನ್ಸುಲೇಷನ್ ಟೇಪ್", { ...ONE, pop: true }),
  EW("Conduit Pipe", "ಕಂಡ್ಯೂಟ್ ಪೈಪ್", "kandyuut paip", "conduit pipe", "conduit pipe|conduit|ಕಂಡ್ಯೂಟ್|electrical pipe|wiring pipe|ವೈರಿಂಗ್ ಪೈಪ್|ಕಾಂಡ್ಯೂಟ್ ಪೈಪ್", { sizes: "20 mm (3 m)|25 mm (3 m)|32 mm (3 m)" }),
  EW("Conduit Bend", "ಕಂಡ್ಯೂಟ್ ಬೆಂಡ್", "kandyuut bend", "conduit bend", "conduit bend|electrical bend|wiring bend", MM("20|25|32")),
  EW("Junction Box", "ಜಂಕ್ಷನ್ ಬಾಕ್ಸ್", "jankshan baaks", "junction box", "junction box|junction|ಜಂಕ್ಷನ್|round box|fan box|ಫ್ಯಾನ್ ಬಾಕ್ಸ್", MM("20|25")),
  EW("Casing Capping", "ಕೇಸಿಂಗ್ ಕ್ಯಾಪಿಂಗ್", "keesing kyaaping", "casing capping", "casing capping|casing|ಕೇಸಿಂಗ್|wire casing|ವೈರ್ ಕೇಸಿಂಗ್", MM("12|20|25|32")),
  EW("Cable Tie", "ಕೇಬಲ್ ಟೈ", "keebal tai", "cable tie", "cable tie|cable ties|zip tie|ಟೈ|nylon tie", { sizes: "1 packet" }),
  EW("Wire Clip", "ವೈರ್ ಕ್ಲಿಪ್", "vair klip", "wire clip", "wire clip|clip|ಕ್ಲಿಪ್|cable clip|ಕೇಬಲ್ ಕ್ಲಿಪ್|clips", { sizes: "1 packet" }),
  EW("Tester", "ಟೆಸ್ಟರ್", "tesar", "line tester", "tester|line tester|ಟೆಸ್ಟರು|current tester|screwdriver tester|ಕರೆಂಟ್ ಟೆಸ್ಟರ್", { ...ONE, pop: true }),
  EW("Battery", "ಬ್ಯಾಟರಿ", "byaatari", "cell", "battery|cell|ಸೆಲ್|batteries|ಬ್ಯಾಟ್ರಿ|torch cell|aa battery|ಪೆನ್ಸಿಲ್ ಸೆಲ್", { sizes: "AA|AAA|D cell" }),
  EW("Doorbell", "ಕಾಲಿಂಗ್ ಬೆಲ್", "kaaling bel", "doorbell", "calling bell|doorbell|door bell|bell|ಬೆಲ್|ಕಾಲಿಂಗ್ ಬೆಲ್ಲು", ONE),

  // ── Lights and fans ──
  LT("LED Bulb", "ಎಲ್‌ಇಡಿ ಬಲ್ಬ್", "el i di balb", "led bulb", "led bulb|bulb|ಬಲ್ಬ್|ಬಲ್ಬು|led|ಎಲ್ಇಡಿ|ಎಲ್ ಇ ಡಿ ಬಲ್ಬ್|light bulb|led light|ಬಲ್ಪ್", { ...W("5|7|9|12|15|20"), pop: true }),
  LT("Tube Light", "ಟ್ಯೂಬ್ ಲೈಟ್", "tyoob lait", "tube light", "tube light|tubelight|tube|ಟ್ಯೂಬ್|ಟ್ಯೂಬ್‌ಲೈಟ್|led tube|batten|ಬ್ಯಾಟನ್|ಟ್ಯೂಬ್ ಲೈಟು", { ...W("10|20|36"), pop: true }),
  LT("LED Panel Light", "ಪ್ಯಾನಲ್ ಲೈಟ್", "pyaanal lait", "panel light", "panel light|led panel|ಪ್ಯಾನೆಲ್ ಲೈಟ್|ceiling light|down light|ಡೌನ್ ಲೈಟ್|slim panel", W("6|12|15|18|22")),
  LT("Zero Bulb", "ಜೀರೋ ಬಲ್ಬ್", "jeero balb", "night bulb", "zero bulb|night lamp|ನೈಟ್ ಲ್ಯಾಂಪ್|zero watt bulb|ಜೀರೋ ವ್ಯಾಟ್|night bulb|small bulb", ONE),
  LT("Flood Light", "ಫ್ಲಡ್ ಲೈಟ್", "flad lait", "flood light", "flood light|focus light|ಫೋಕಸ್ ಲೈಟ್|ಫ್ಲಡ್‌ಲೈಟ್|halogen", W("20|30|50|100")),
  LT("Street Light", "ಸ್ಟ್ರೀಟ್ ಲೈಟ್", "street lait", "street light", "street light|ಬೀದಿ ದೀಪ|road light", W("20|30|50")),
  LT("Emergency Light", "ಎಮರ್ಜೆನ್ಸಿ ಲೈಟ್", "emarjensi lait", "emergency light", "emergency light|emergency lamp|ಎಮರ್ಜೆನ್ಸಿ|rechargeable light|ರೀಚಾರ್ಜ್ ಲೈಟ್", ONE),
  LT("Torch", "ಟಾರ್ಚ್", "taarch", "torch", "torch|torch light|ಟಾರ್ಚು|flashlight|ಬ್ಯಾಟರಿ ಲೈಟ್|battery light", ONE),
  LT("Ceiling Fan", "ಸೀಲಿಂಗ್ ಫ್ಯಾನ್", "seeling fyaan", "ceiling fan", "ceiling fan|fan|ಫ್ಯಾನ್|ಫ್ಯಾನು|pankha|ಪಂಕ|celing fan", { sizes: "900 mm|1200 mm|1400 mm", def: "1200 mm", pop: true }),
  LT("Wall Fan", "ವಾಲ್ ಫ್ಯಾನ್", "vaal fyaan", "wall fan", "wall fan|bracket fan|ಗೋಡೆ ಫ್ಯಾನ್", ONE),
  LT("Table Fan", "ಟೇಬಲ್ ಫ್ಯಾನ್", "teebal fyaan", "table fan", "table fan|ಟೇಬಲ್ ಫ್ಯಾನು|pedestal fan|stand fan|ಸ್ಟ್ಯಾಂಡ್ ಫ್ಯಾನ್", ONE),
  LT("Exhaust Fan", "ಎಕ್ಸಾಸ್ಟ್ ಫ್ಯಾನ್", "eksaast fyaan", "exhaust fan", "exhaust fan|exhaust|ಎಕ್ಸಾಸ್ಟ್|ventilation fan|ಎಗ್ಸಾಸ್ಟ್ ಫ್ಯಾನ್", IN("6|9|12")),
  LT("Fan Regulator", "ರೆಗ್ಯುಲೇಟರ್", "regyuleetar", "regulator", "regulator|fan regulator|ಫ್ಯಾನ್ ರೆಗ್ಯುಲೇಟರ್|ರೆಗುಲೇಟರ್|dimmer", { ...ONE, pop: true }),
  LT("Fan Capacitor", "ಫ್ಯಾನ್ ಕೆಪಾಸಿಟರ್", "fyaan kepaasitar", "capacitor", "capacitor|fan capacitor|condenser|ಕಂಡೆನ್ಸರ್|ಕೆಪಾಸಿಟರು|kandenser", { sizes: "2.25 mfd|3.15 mfd|4 mfd" }),
  LT("Ceiling Rose", "ಸೀಲಿಂಗ್ ರೋಸ್", "seeling roos", "ceiling rose", "ceiling rose|rose|ಸೀಲಿಂಗ್ ರೋಜ್", ONE),

  // ── Screws, nails and bolts ──
  FX("Wood Screw", "ಸ್ಕ್ರೂ", "skru", "screw", "screw|screws|ಸ್ಕ್ರೂಗಳು|wood screw|ಮರದ ಸ್ಕ್ರೂ|skru|ಸ್ಕ್ರೂವ್|tirupu|ತಿರುಪು ಮೊಳೆ", { ...SCREW("¾|1|1½|2|2½|3"), pop: true }),
  FX("Self Drilling Screw", "ಸೆಲ್ಫ್ ಡ್ರಿಲ್ಲಿಂಗ್ ಸ್ಕ್ರೂ", "self drilling skru", "self drilling screw", "self drilling screw|roofing screw|ರೂಫಿಂಗ್ ಸ್ಕ್ರೂ|sheet screw|ಶೀಟ್ ಸ್ಕ್ರೂ|self tapping screw", SCREW("¾|1|1½|2|2½")),
  FX("Drywall Screw", "ಡ್ರೈವಾಲ್ ಸ್ಕ್ರೂ", "draivaal skru", "gypsum screw", "drywall screw|gypsum screw|ಜಿಪ್ಸಮ್ ಸ್ಕ್ರೂ|black screw", SCREW("1|1½|2")),
  FX("Nails", "ಮೊಳೆ", "mole", "nail", "nails|mole|ಮೊಳೆಗಳು|wire nail|ವೈರ್ ಮೊಳೆ|ಮೊಳಿ", { ...NAIL("1|1½|2|2½|3|4|5"), pop: true }),
  FX("Concrete Nails", "ಕಾಂಕ್ರೀಟ್ ಮೊಳೆ", "kaankreet mole", "concrete nail", "concrete nail|concrete nails|steel nail|ಸ್ಟೀಲ್ ಮೊಳೆ|wall nail|ಗೋಡೆ ಮೊಳೆ|masonry nail", { sizes: "1 inch box|1½ inch box|2 inch box|2½ inch box|3 inch box" }),
  FX("Roofing Nails", "ರೂಫಿಂಗ್ ಮೊಳೆ", "roofing mole", "umbrella nail", "roofing nail|umbrella nail|ಛತ್ರಿ ಮೊಳೆ|sheet nail|ಶೀಟ್ ಮೊಳೆ", NAIL("2½|3|4")),
  FX("Nut Bolt", "ನಟ್ ಬೋಲ್ಟ್", "nat boolt", "nut bolt", "nut bolt|bolt|ಬೋಲ್ಟ್|ನಟ್ ಬೋಲ್ಟು|nut and bolt|ನಟ್ಟು ಬೋಲ್ಟು|nutbolt", { ...MM("6|8|10|12|16"), pop: true }),
  FX("Nut", "ನಟ್", "nat", "nut", "nut|nuts|ನಟ್ಟು|hex nut|ಹೆಕ್ಸ್ ನಟ್", MM("6|8|10|12|16")),
  FX("Washer", "ವಾಷರ್", "vaashar", "washer", "washer|washers|ವಾಶರ್|ವಾಷರು|ring washer", MM("6|8|10|12|16")),
  FX("Wall Plug", "ಗಿಟ್ಟಿ", "gitti", "wall plug", "gitti|wall plug|rawl plug|ರಾವಲ್ ಪ್ಲಗ್|plastic gitti|ಪ್ಲಾಸ್ಟಿಕ್ ಗಿಟ್ಟಿ|ಗಿಟ್ಟಿಗಳು|fischer|gutti|ಗುಟ್ಟಿ", { sizes: "6 mm|8 mm|10 mm|6 mm packet|8 mm packet", pop: true }),
  FX("Anchor Fastener", "ಆಂಕರ್ ಬೋಲ್ಟ್", "aankar boolt", "anchor fastener", "anchor bolt|anchor fastener|fastener|ಫಾಸ್ಟನರ್|ಆಂಕರ್ ಫಾಸ್ಟನರ್|expansion bolt", MM("8|10|12|16")),
  FX("J Bolt", "ಜೆ ಬೋಲ್ಟ್", "je boolt", "j bolt", "j bolt|j hook|ಜೆ ಹುಕ್|hook bolt|roof bolt", MM("6|8")),
  FX("Hook", "ಹುಕ್", "huk", "hook", "hook|hooks|ಕೊಕ್ಕೆ|kokke|cup hook|ಹುಕ್ಕು|wall hook", ONE),
  FX("Eye Bolt", "ಐ ಬೋಲ್ಟ್", "ai boolt", "eye bolt", "eye bolt|eye hook|ಐ ಹುಕ್", MM("6|8|10")),
  FX("Rivet", "ರಿವೆಟ್", "rivet", "rivet", "rivet|rivets|ರಿಪಿಟ್|blind rivet", { sizes: "1 packet" }),

  // ── Locks, hinges and door fittings ──
  LK("Padlock", "ಬೀಗ", "beega", "taala", "padlock|lock|beega|ಬೀಗ|ತಾಳ|taala|ಪ್ಯಾಡ್‌ಲಾಕ್|ಲಾಕ್|beeg|godrej lock|ಗೋದ್ರೆಜ್ ಬೀಗ", { ...MM("25|40|50|65"), pop: true }),
  LK("Mortise Lock", "ಮಾರ್ಟಿಸ್ ಲಾಕ್", "maartis laak", "mortise lock", "mortise lock|door lock|ಡೋರ್ ಲಾಕ್|mortice lock|main door lock", ONE),
  LK("Cylindrical Lock", "ಸಿಲಿಂಡರ್ ಲಾಕ್", "silindar laak", "knob lock", "cylindrical lock|knob lock|ನಾಬ್ ಲಾಕ್|round lock|bathroom lock", ONE),
  LK("Butt Hinge", "ಹಿಂಜ್", "hinj", "kabja", "hinge|hinges|ಹಿಂಜು|kabja|ಕಬ್ಜಾ|butt hinge|door hinge", { ...IN("3|4|5"), pop: true }),
  LK("Auto Hinge", "ಆಟೋ ಹಿಂಜ್", "aato hinj", "cabinet hinge", "auto hinge|cabinet hinge|soft close hinge|ಕಬೋರ್ಡ್ ಹಿಂಜ್|cupboard hinge", ONE),
  LK("Tower Bolt", "ಟವರ್ ಬೋಲ್ಟ್", "tavar boolt", "tower bolt", "tower bolt|chitkani|ಚಿಟಕನಿ|bolt latch|ಟವರ್ ಬೋಲ್ಟು", { ...IN("4|6|8|10|12"), pop: true }),
  LK("Aldrop", "ಆಲ್ಡ್ರಾಪ್", "aaldraap", "aldrop", "aldrop|aldrop latch|ಆಲ್ಡ್ರೋಪ್|kundi|ಕುಂಡಿ", IN("8|10|12")),
  LK("Door Handle", "ಡೋರ್ ಹ್ಯಾಂಡಲ್", "door hyaandal", "handle", "door handle|handle|ಹ್ಯಾಂಡಲ್|ಹ್ಯಾಂಡಲು|pull handle", { ...IN("4|6|8|10"), pop: true }),
  LK("Cabinet Handle", "ಕಬೋರ್ಡ್ ಹ್ಯಾಂಡಲ್", "kaboord hyaandal", "drawer handle", "cabinet handle|drawer handle|cupboard handle|ಡ್ರಾಯರ್ ಹ್ಯಾಂಡಲ್", ONE),
  LK("Drawer Channel", "ಡ್ರಾಯರ್ ಚಾನಲ್", "draayar chaanal", "drawer slide", "drawer channel|telescopic channel|channel slide|ಚಾನಲ್|drawer slide", IN("12|14|16|18|20")),
  LK("Door Stopper", "ಡೋರ್ ಸ್ಟಾಪರ್", "door staapar", "door stopper", "door stopper|stopper|ಸ್ಟಾಪರ್|door stop|magnet stopper", ONE),
  LK("Magnetic Catch", "ಮ್ಯಾಗ್ನೆಟ್ ಕ್ಯಾಚ್", "myaagnet kyaach", "magnet catch", "magnet catch|magnetic catch|ಮ್ಯಾಗ್ನೆಟ್|cupboard magnet", ONE),
  LK("Door Closer", "ಡೋರ್ ಕ್ಲೋಸರ್", "door kloosar", "door closer", "door closer|closer|ಕ್ಲೋಸರ್|auto door closer", ONE),
  LK("Curtain Bracket", "ಕರ್ಟನ್ ಬ್ರಾಕೆಟ್", "kartan braaket", "curtain bracket", "curtain bracket|curtain support|ಕರ್ಟನ್ ಸಪೋರ್ಟ್|parde bracket", { sizes: "1 pair" }),
  LK("Curtain Rod", "ಕರ್ಟನ್ ರಾಡ್", "kartan raad", "curtain rod", "curtain rod|parde rod|ಕರ್ಟನ್ ಪೈಪ್|curtain pipe", { sizes: "4 ft|5 ft|6 ft|8 ft" }),
  LK("Door Eye Viewer", "ಡೋರ್ ಐ", "door ai", "door eye", "door eye|magic eye|peep hole|ಮ್ಯಾಜಿಕ್ ಐ|door viewer", ONE),

  // ── Paint and painting ──
  PT("Emulsion Paint", "ಎಮಲ್ಷನ್ ಪೇಂಟ್", "emalshan peent", "emulsion", "paint|ಪೇಂಟ್|ಪೇಂಟು|emulsion|emulsion paint|ಎಮಲ್ಷನ್|wall paint|ಗೋಡೆ ಪೇಂಟ್|interior paint|peint|ಪೈಂಟ್", { sizes: "1 l|4 l|10 l|20 l", pop: true }),
  PT("Asian Paints Tractor Emulsion", "ಏಷ್ಯನ್ ಟ್ರ್ಯಾಕ್ಟರ್ ಎಮಲ್ಷನ್", "eeshyan traakar emalshan", "asian tractor", "asian paints|asian paint|ಏಷ್ಯನ್ ಪೇಂಟ್|ಏಷ್ಯನ್ ಪೇಂಟ್ಸ್|tractor emulsion|asian tractor|ಟ್ರ್ಯಾಕ್ಟರ್ ಎಮಲ್ಷನ್|ಏಷಿಯನ್ ಪೇಂಟ್", { sizes: "1 l|4 l|10 l|20 l", pop: true }),
  PT("Asian Paints Apex Exterior", "ಏಷ್ಯನ್ ಏಪೆಕ್ಸ್", "eeshyan eepeks", "apex exterior", "apex|apex exterior|ಏಪೆಕ್ಸ್|asian apex|exterior paint|ಎಕ್ಸ್ಟೀರಿಯರ್ ಪೇಂಟ್|ace exterior|ಏಸ್ ಪೇಂಟ್", { sizes: "1 l|4 l|10 l|20 l" }),
  PT("Berger Paint", "ಬರ್ಜರ್ ಪೇಂಟ್", "barjar peent", "berger", "berger|berger paint|ಬರ್ಜರ್|bison emulsion|ಬೈಸನ್|berger bison|ಬರ್ಗರ್ ಪೇಂಟ್", { sizes: "1 l|4 l|10 l|20 l" }),
  PT("Nerolac Paint", "ನೆರೋಲ್ಯಾಕ್ ಪೇಂಟ್", "nerolyaak peent", "nerolac", "nerolac|nerolac paint|ನೆರೋಲಾಕ್|nerolak|beauty emulsion|ನೆರೋಲ್ಯಾಕ್", { sizes: "1 l|4 l|10 l|20 l" }),
  PT("Dulux Paint", "ಡ್ಯೂಲಕ್ಸ್ ಪೇಂಟ್", "dyulaks peent", "dulux", "dulux|dulux paint|ಡುಲಕ್ಸ್|ಡ್ಯೂಲಕ್ಸ್", { sizes: "1 l|4 l|10 l|20 l" }),
  PT("Enamel Paint", "ಎನಾಮೆಲ್ ಪೇಂಟ್", "enaamel peent", "enamel paint", "enamel|enamel paint|ಎನಾಮಲ್|oil paint|ಆಯಿಲ್ ಪೇಂಟ್|synthetic enamel|apcolite|ಅಪ್ಕೊಲೈಟ್|ಎನಾಮೆಲ್", { sizes: "100 ml|200 ml|500 ml|1 l|4 l", pop: true }),
  PT("White Enamel Paint", "ಬಿಳಿ ಎನಾಮೆಲ್ ಪೇಂಟ್", "bili enaamel peent", "white enamel", "white paint|ಬಿಳಿ ಪೇಂಟ್|white enamel|bili paint|ವೈಟ್ ಪೇಂಟ್|ಬಿಳಿ ಎನಾಮೆಲ್", { sizes: "100 ml|200 ml|500 ml|1 l|4 l", pop: true }),
  PT("Black Enamel Paint", "ಕಪ್ಪು ಎನಾಮೆಲ್ ಪೇಂಟ್", "kappu enaamel peent", "black enamel", "black paint|ಕಪ್ಪು ಪೇಂಟ್|black enamel|kappu paint|ಬ್ಲಾಕ್ ಪೇಂಟ್|kari paint|ಕರಿ ಪೇಂಟ್", { sizes: "100 ml|200 ml|500 ml|1 l|4 l", pop: true }),
  PT("Silver Paint", "ಸಿಲ್ವರ್ ಪೇಂಟ್", "silvar peent", "aluminium paint", "silver paint|aluminium paint|ಅಲ್ಯೂಮಿನಿಯಂ ಪೇಂಟ್|silver colour paint|ಬೆಳ್ಳಿ ಬಣ್ಣ", { sizes: "100 ml|200 ml|500 ml|1 l" }),
  PT("Red Oxide Primer", "ರೆಡ್ ಆಕ್ಸೈಡ್", "red aaksaid", "red oxide", "red oxide|red oxide primer|ರೆಡ್ ಆಕ್ಸೈಡ್ ಪ್ರೈಮರ್|metal primer|ಕೆಂಪು ಪ್ರೈಮರ್|red primer", { sizes: "500 ml|1 l|4 l|20 l", pop: true }),
  PT("Wall Primer", "ವಾಲ್ ಪ್ರೈಮರ್", "vaal praimar", "wall primer", "primer|wall primer|ಪ್ರೈಮರ್|cement primer|ಸಿಮೆಂಟ್ ಪ್ರೈಮರ್|white primer|ಪ್ರೈಮರು", { sizes: "1 l|4 l|10 l|20 l", pop: true }),
  PT("Wood Primer", "ವುಡ್ ಪ್ರೈಮರ್", "vud praimar", "wood primer", "wood primer|ಮರದ ಪ್ರೈಮರ್|pink primer", { sizes: "500 ml|1 l|4 l" }),
  PT("Distemper", "ಡಿಸ್ಟೆಂಪರ್", "distempar", "distemper", "distemper|tractor distemper|ಡಿಸ್ಟೆಂಪರು|oil bound distemper", { sizes: "1 kg|5 kg|10 kg|20 kg" }),
  PT("Wood Varnish", "ವಾರ್ನಿಷ್", "vaarnish", "varnish", "varnish|wood varnish|ವಾರ್ನಿಶ್|melamine|ಮೆಲಮೈನ್|wood polish|ವುಡ್ ಪಾಲಿಶ್|touchwood", { sizes: "200 ml|500 ml|1 l|4 l" }),
  PT("Thinner", "ಥಿನ್ನರ್", "thinnar", "thinner", "thinner|ಥಿನ್ನರು|tinner|ಟಿನ್ನರ್|nc thinner|paint thinner", { sizes: "500 ml|1 l|5 l", pop: true }),
  PT("Turpentine", "ಟರ್ಪೆಂಟೈನ್", "tarpentain", "turpentine", "turpentine|turpentine oil|ಟರ್ಪೆಂಟೈನ್ ಎಣ್ಣೆ|mineral turpentine|ಟರ್ಪಂಟೈನ್", { sizes: "500 ml|1 l|5 l" }),
  PT("Stainer", "ಸ್ಟೇನರ್", "steenar", "stainer", "stainer|colour stainer|tinter|ಟಿಂಟರ್|ಬಣ್ಣ|colour|kalar|ಕಲರ್", { sizes: "50 ml|100 ml|200 ml" }),
  PT("Paint Brush", "ಪೇಂಟ್ ಬ್ರಷ್", "peent brash", "paint brush", "brush|paint brush|ಬ್ರಷ್|ಬ್ರಶ್|ಪೇಂಟ್ ಬ್ರಶ್|ಬ್ರಷ್ಷು|kunche|ಕುಂಚ", { ...IN("1|1½|2|3|4|5"), pop: true }),
  PT("Paint Roller", "ಪೇಂಟ್ ರೋಲರ್", "peent roolar", "roller", "roller|paint roller|ರೋಲರ್|ರೋಲರು|ರೋಲ್ಲರ್", { ...IN("4|7|9"), pop: true }),
  PT("Putty Knife", "ಪಟ್ಟಿ ಬ್ಲೇಡ್", "patti bleed", "putty knife", "putty knife|putty blade|spatula|ಸ್ಪ್ಯಾಚುಲಾ|scraper|ಸ್ಕ್ರೇಪರ್|patti|ಪಟ್ಟಿ", IN("2|3|4|6")),
  PT("Sandpaper", "ಉಪ್ಪು ಕಾಗದ", "uppu kaagada", "regmal", "sandpaper|sand paper|uppu kagada|emery paper|ಎಮರಿ ಪೇಪರ್|regmal|polish paper|ಪಾಲಿಶ್ ಪೇಪರ್|ಸ್ಯಾಂಡ್ ಪೇಪರ್", { sizes: "80|100|120|150|180|220", pop: true }),
  PT("Masking Tape", "ಮಾಸ್ಕಿಂಗ್ ಟೇಪ್", "maasking teep", "masking tape", "masking tape|paper tape|ಪೇಪರ್ ಟೇಪ್|ಮಾಸ್ಕಿಂಗ್", IN("1|2")),
  PT("Wall Putty", "ವಾಲ್ ಪುಟ್ಟಿ", "vaal putti", "wall putty", "wall putty|putty|ಪುಟ್ಟಿ|birla putty|ಬಿರ್ಲಾ ಪುಟ್ಟಿ|ಪುಟ್ಟಿ ಚೀಲ|jk putty|ಜೆಕೆ ಪುಟ್ಟಿ", { sizes: "1 kg|5 kg|20 kg|40 kg", pop: true }),
  PT("Spray Paint", "ಸ್ಪ್ರೇ ಪೇಂಟ್", "spree peent", "spray paint", "spray paint|spray|ಸ್ಪ್ರೇ|aerosol paint|ಸ್ಪ್ರೇ ಪೇಂಟು", ONE),

  // ── Tools ──
  TL("Hammer", "ಸುತ್ತಿಗೆ", "suttige", "hathoda", "hammer|ಹ್ಯಾಮರ್|suttige|hathoda|ಸುತ್ತಿಗಿ|claw hammer|ಹತೋಡಾ", { sizes: "small|medium|big", pop: true }),
  TL("Screwdriver", "ಸ್ಕ್ರೂ ಡ್ರೈವರ್", "skru draivar", "pechkas", "screwdriver|screw driver|ಸ್ಕ್ರೂಡ್ರೈವರ್|ಡ್ರೈವರ್|pechkas|ಪೇಚ್‌ಕಸ್|screw driver set", { ...ONE, pop: true }),
  TL("Plier", "ಪ್ಲೈಯರ್", "plaiyar", "plass", "plier|pliers|ಪ್ಲೈಯರು|cutting plier|ಕಟಿಂಗ್ ಪ್ಲೈಯರ್|combination plier|plass|ಪ್ಲಾಸ್|ಕಟ್ಟಿಂಗ್ ಪ್ಲೈಯರ್", { ...IN("6|8"), pop: true }),
  TL("Nose Plier", "ನೋಸ್ ಪ್ಲೈಯರ್", "noos plaiyar", "nose plier", "nose plier|long nose plier|ಲಾಂಗ್ ನೋಸ್", ONE),
  TL("Spanner", "ಸ್ಪ್ಯಾನರ್", "spyaanar", "spanner", "spanner|ಸ್ಪಾನರ್|double end spanner|ring spanner|ರಿಂಗ್ ಸ್ಪ್ಯಾನರ್|ಸ್ಪ್ಯಾನರು|pana|ಪಾನಾ", MM("8|10|12|13|14|17|19|22")),
  TL("Spanner Set", "ಸ್ಪ್ಯಾನರ್ ಸೆಟ್", "spyaanar set", "spanner set", "spanner set|tool kit|ಟೂಲ್ ಕಿಟ್|ಸ್ಪಾನರ್ ಸೆಟ್", ONE),
  TL("Pipe Wrench", "ಪೈಪ್ ರೆಂಚ್", "paip rench", "pipe wrench", "pipe wrench|wrench|ರೆಂಚ್|ಪೈಪ್ ರಿಂಚ್|pipe spanner|ಸ್ಟಿಲ್ಸನ್", IN("10|12|14|18|24")),
  TL("Adjustable Wrench", "ಅಡ್ಜಸ್ಟಬಲ್ ಸ್ಪ್ಯಾನರ್", "adjastabal spyaanar", "adjustable spanner", "adjustable wrench|adjustable spanner|ಅಡ್ಜಸ್ಟಬಲ್ ರೆಂಚ್|adjust spanner", IN("8|10|12")),
  TL("Allen Key Set", "ಅಲೆನ್ ಕೀ", "alen kee", "allen key", "allen key|allen key set|ಅಲನ್ ಕೀ|hex key", ONE),
  TL("Hacksaw Frame", "ಹ್ಯಾಕ್ಸಾ", "hyaaksaa", "hacksaw", "hacksaw|hack saw|ಹ್ಯಾಕ್‌ಸಾ|hacksaw frame|ಹಾಕ್ಸಾ|ಹ್ಯಾಕ್ಸಾ ಫ್ರೇಮ್", { ...ONE, pop: true }),
  TL("Hacksaw Blade", "ಹ್ಯಾಕ್ಸಾ ಬ್ಲೇಡ್", "hyaaksaa bleed", "hacksaw blade", "hacksaw blade|blade|ಬ್ಲೇಡ್|ಬ್ಲೇಡು|saw blade|ಹಾಕ್ಸಾ ಬ್ಲೇಡ್", { ...ONE, pop: true }),
  TL("Wood Saw", "ಗರಗಸ", "garagasa", "aari", "wood saw|saw|garagasa|ಗರಗಸಾ|aari|ಆರಿ|hand saw", ONE),
  TL("Measuring Tape", "ಮೆಷರಿಂಗ್ ಟೇಪ್", "mesharing teep", "measuring tape", "measuring tape|measure tape|tape measure|ಅಳತೆ ಟೇಪ್|alate tape|ಮೆಜರಿಂಗ್ ಟೇಪ್|measurement tape|ಇಂಚುಪಟ್ಟಿ", { sizes: "3 m|5 m|7.5 m|15 m|30 m", pop: true }),
  TL("Spirit Level", "ಲೆವೆಲ್", "leval", "spirit level", "spirit level|level|ಲೆವಲ್|water level|ವಾಟರ್ ಲೆವೆಲ್|level tube|ಲೆವೆಲ್ ಪೈಪ್", ONE),
  TL("Trowel", "ಕರಣಿ", "karani", "karni", "trowel|karani|ಕರಣೆ|karni|ಕರ್ಣಿ|masonry trowel", IN("6|8|10")),
  TL("Spade", "ಸಲಿಕೆ", "salike", "phawda", "spade|shovel|ಸಲಿಕೆ|salike|ಸಲಕೆ|phawda|mamti|ಮಮ್ಟಿ", { ...ONE, pop: true }),
  TL("Pickaxe", "ಗುದ್ದಲಿ", "guddali", "gaiti", "pickaxe|pick axe|guddali|ಗುದ್ದಲ|gaiti|ಗೈತಿ|pikaas", ONE),
  TL("Crowbar", "ಹಾರೆ", "haare", "sabbal", "crowbar|haare|ಹಾರೆ ಕೋಲು|sabbal|ಸಬ್ಬಲ್|bar", ONE),
  TL("Sickle", "ಕುಡುಗೋಲು", "kudugoolu", "hansiya", "sickle|kudugolu|ಕುಡಗೋಲು|hansiya|kudgolu|ಕುಡುಗೋಲ್", ONE),
  TL("Axe", "ಕೊಡಲಿ", "kodali", "kulhadi", "axe|kodali|ಕೊಡ್ಲಿ|kulhadi|ಕುಲ್ಹಾಡಿ|kodli", ONE),
  TL("Chisel", "ಉಳಿ", "uli", "chheni", "chisel|uli|ಉಳಿಗಳು|chheni|wood chisel|cold chisel", IN("½|¾|1")),
  TL("Drill Machine", "ಡ್ರಿಲ್ ಮಷಿನ್", "dril mashin", "drill machine", "drill machine|drill|ಡ್ರಿಲ್|ಡ್ರಿಲ್ಲಿಂಗ್ ಮಷಿನ್|hammer drill|ಹ್ಯಾಮರ್ ಡ್ರಿಲ್|ಡ್ರಿಲ್ ಮೆಷಿನ್", ONE),
  TL("Drill Bit", "ಡ್ರಿಲ್ ಬಿಟ್", "dril bit", "drill bit", "drill bit|bit|ಬಿಟ್|ಡ್ರಿಲ್ ಬಿಟ್ಟು|masonry bit|ವಾಲ್ ಬಿಟ್|wall bit", { ...MM("4|5|6|8|10|12"), pop: true }),
  TL("Cutting Wheel", "ಕಟಿಂಗ್ ವೀಲ್", "kating veel", "cutting wheel", "cutting wheel|cutting blade|ಕಟಿಂಗ್ ಬ್ಲೇಡ್|cutting disc|ಕಟ್ಟಿಂಗ್ ವೀಲ್|marble cutter blade", IN("4|7|14")),
  TL("Grinding Wheel", "ಗ್ರೈಂಡಿಂಗ್ ವೀಲ್", "grainding veel", "grinding wheel", "grinding wheel|grinding disc|ಗ್ರೈಂಡಿಂಗ್ ಡಿಸ್ಕ್|flap disc", IN("4|7")),
  TL("Angle Grinder", "ಗ್ರೈಂಡರ್", "graindar", "angle grinder", "angle grinder|grinder|ಗ್ರೈಂಡರು|cutting machine|ಕಟಿಂಗ್ ಮಷಿನ್", ONE),
  TL("Gloves", "ಗ್ಲೌಸ್", "glaus", "dastane", "gloves|glove|ಗ್ಲೌಸು|hand gloves|ಹ್ಯಾಂಡ್ ಗ್ಲೌಸ್|cotton gloves|rubber gloves", { sizes: "1 pair" }),
  TL("Bucket", "ಬಕೆಟ್", "baket", "balti", "bucket|ಬಕೆಟ್ಟು|balti|ಬಾಲ್ದಿ|mortar pan|ಬಾಂಡ್ಲಿ|tasla|ತಸ್ಲ", { sizes: "plastic|iron" }),
  TL("Mason Thread", "ನೂಲು", "noolu", "suta", "mason thread|line thread|noolu|ನೂಲಿನ ದಾರ|line dori|ಲೈನ್ ದಾರ", ONE),
  TL("Wire Brush", "ವೈರ್ ಬ್ರಷ್", "vair brash", "wire brush", "wire brush|steel brush|ವೈರ್ ಬ್ರಶ್", ONE),
  TL("Ladder", "ಏಣಿ", "eeni", "seedhi", "ladder|eni|ಲ್ಯಾಡರ್|seedhi|aluminium ladder|ಅಲ್ಯೂಮಿನಿಯಂ ಏಣಿ", { sizes: "5 ft|6 ft|8 ft|10 ft" }),

  // ── Cement, putty and adhesives ──
  CM("Cement", "ಸಿಮೆಂಟ್", "siment", "cement", "cement|ಸಿಮೆಂಟು|simentu|ಸಿಮೆಂಟ್ ಚೀಲ|cement bag|opc|ppc|ಸೀಮೆಂಟ್", { ...BAG, pop: true }),
  CM("UltraTech Cement", "ಅಲ್ಟ್ರಾಟೆಕ್ ಸಿಮೆಂಟ್", "altraatek siment", "ultratech cement", "ultratech|ultra tech|ಅಲ್ಟ್ರಾಟೆಕ್|ultratech cement|ಅಲ್ಟ್ರಾ ಟೆಕ್", { ...BAG, pop: true }),
  CM("ACC Cement", "ಎಸಿಸಿ ಸಿಮೆಂಟ್", "e si si siment", "acc cement", "acc cement|acc|ಎಸಿಸಿ|ಎ ಸಿ ಸಿ ಸಿಮೆಂಟ್", BAG),
  CM("Ramco Cement", "ರಾಮ್ಕೋ ಸಿಮೆಂಟ್", "raamko siment", "ramco cement", "ramco cement|ramco|ರಾಮ್ಕೋ|ರಾಮ್ಕೊ", BAG),
  CM("Dalmia Cement", "ಡಾಲ್ಮಿಯಾ ಸಿಮೆಂಟ್", "daalmiyaa siment", "dalmia cement", "dalmia cement|dalmia|ಡಾಲ್ಮಿಯಾ|ಡಾಲ್ಮಿಯ", BAG),
  CM("Birla Shakti Cement", "ಬಿರ್ಲಾ ಶಕ್ತಿ ಸಿಮೆಂಟ್", "birlaa shakti siment", "birla cement", "birla cement|birla shakti|ಬಿರ್ಲಾ ಸಿಮೆಂಟ್|ಬಿರ್ಲಾ ಶಕ್ತಿ", BAG),
  CM("Zuari Cement", "ಜುವಾರಿ ಸಿಮೆಂಟ್", "juvaari siment", "zuari cement", "zuari cement|zuari|ಜುವಾರಿ|ಝುವಾರಿ", BAG),
  CM("White Cement", "ವೈಟ್ ಸಿಮೆಂಟ್", "vait siment", "white cement", "white cement|ಬಿಳಿ ಸಿಮೆಂಟ್|birla white|ಬಿರ್ಲಾ ವೈಟ್|bili cement", { sizes: "1 kg|5 kg|20 kg", pop: true }),
  CM("Tile Adhesive", "ಟೈಲ್ ಅಡ್ಹೆಸಿವ್", "tail adhesiv", "tile adhesive", "tile adhesive|tile gum|ಟೈಲ್ ಗಮ್|tile fix|ಟೈಲ್ ಫಿಕ್ಸ್|adhesive", { sizes: "1 bag (20 kg)" }),
  CM("Tile Grout", "ಟೈಲ್ ಗ್ರೌಟ್", "tail graut", "grout", "grout|tile grout|joint filler|ಜಾಯಿಂಟ್ ಫಿಲ್ಲರ್|tile joint", { sizes: "1 kg|5 kg" }),
  CM("Waterproofing", "ವಾಟರ್‌ಪ್ರೂಫಿಂಗ್", "vaatarpruuphing", "waterproofing", "waterproofing|water proofing|dr fixit|ಡಾಕ್ಟರ್ ಫಿಕ್ಸಿಟ್|fixit|ವಾಟರ್ ಪ್ರೂಫ್|leak proof", { sizes: "1 l|5 l|10 l|20 l" }),
  CM("POP", "ಪಿಒಪಿ", "pi o pi", "plaster of paris", "pop|plaster of paris|ಪ್ಲಾಸ್ಟರ್ ಆಫ್ ಪ್ಯಾರಿಸ್|ಪಿ ಓ ಪಿ", { sizes: "1 kg|5 kg|25 kg" }),
  CM("Fevicol", "ಫೆವಿಕಾಲ್", "phevikaal", "fevicol", "fevicol|ಫೆವಿಕೋಲ್|gum|ಗಮ್|wood glue|ವುಡ್ ಗ್ಲೂ|fevicol sh|glue|ಗ್ಲೂ", { sizes: "50 g|100 g|250 g|500 g|1 kg|5 kg", pop: true }),
  CM("Fevikwik", "ಫೆವಿಕ್ವಿಕ್", "phevikvik", "fevikwik", "fevikwik|feviquick|ಫೆವಿಕ್ವಿಕ್ಕು|super glue|instant glue|quick fix", { ...ONE, pop: true }),
  CM("Mseal", "ಎಂಸೀಲ್", "emseel", "mseal", "mseal|em seal|ಎಮ್‌ಸೀಲ್|ಎಮ್ಸೀಲ್|emsil|leak seal", { sizes: "1 piece", pop: true }),
  CM("Araldite", "ಅರಾಲ್ಡೈಟ್", "araaldait", "araldite", "araldite|ಅರಾಲ್ಡೈಟು|epoxy|ಎಪಾಕ್ಸಿ|araldite tube", ONE),
  CM("Silicone Sealant", "ಸಿಲಿಕಾನ್", "silikaan", "silicone", "silicone|silicon|ಸಿಲಿಕೋನ್|sealant|ಸೀಲಂಟ್|glass silicone", { ...ONE, pop: true }),
  CM("Sealant Gun", "ಸಿಲಿಕಾನ್ ಗನ್", "silikaan gan", "sealant gun", "silicone gun stand|caulking gun|ಸಿಲಿಕಾನ್ ಗನ್", ONE),
  CM("Cement Paint", "ಸಿಮೆಂಟ್ ಪೇಂಟ್", "siment peent", "cement paint", "cement paint|snowcem|ಸ್ನೋಸೆಮ್|ಸಿಮೆಂಟ್ ಪೇಂಟು", { sizes: "1 kg|5 kg|20 kg" }),
  CM("Lime Powder", "ಸುಣ್ಣದ ಪುಡಿ", "sunnada pudi", "chuna powder", "lime powder|sunnada pudi|ಸುಣ್ಣದ ಕಲ್ಲು|calcium|sunna|ಸುಣ್ಣ|lime wash|chuna", { sizes: "1 kg|5 kg|25 kg" }),

  // ── Hose, rope and wire ──
  GD("Garden Hose", "ಹೋಸ್ ಪೈಪ್", "hoos paip", "hose pipe", "hose pipe|hose|ಹೋಸ್|garden pipe|ಗಾರ್ಡನ್ ಪೈಪ್|rubber pipe|ರಬ್ಬರ್ ಪೈಪ್|plastic pipe|ಪ್ಲಾಸ್ಟಿಕ್ ಪೈಪ್|braided pipe", { ...IN("½|¾|1", "per m"), pop: true }),
  GD("Suction Hose", "ಸಕ್ಷನ್ ಪೈಪ್", "sakshan paip", "suction pipe", "suction pipe|suction hose|ಸಕ್ಷನ್ ಹೋಸ್|motor pipe|ಮೋಟಾರ್ ಪೈಪ್", IN("1|1¼|1½|2", "per m")),
  GD("Nylon Rope", "ಹಗ್ಗ", "hagga", "rassi", "rope|hagga|ಹಗ್ಗಾ|nylon rope|ನೈಲಾನ್ ಹಗ್ಗ|rassi|ರಸ್ಸಿ|plastic rope|ಪ್ಲಾಸ್ಟಿಕ್ ಹಗ್ಗ|nylon hagga", { sizes: "per m|per kg", def: "per m", pop: true }),
  GD("Coir Rope", "ತೆಂಗಿನ ನಾರಿನ ಹಗ್ಗ", "tengina naarina hagga", "nariyal rassi", "coir rope|naarina hagga|ನಾರಿನ ಹಗ್ಗ|coconut rope|kayar", { sizes: "per m|per kg", def: "per kg" }),
  GD("Binding Wire", "ಬೈಂಡಿಂಗ್ ವೈರ್", "bainding vair", "binding wire", "binding wire|ಕಟ್ಟುವ ತಂತಿ|tie wire|ಬೈಂಡಿಂಗ್|black wire|ಬೈಂಡಿಂಗ್ ತಂತಿ", { loose: true, pop: true }),
  GD("GI Wire", "ಜಿಐ ತಂತಿ", "ji ai tanti", "gi wire", "gi wire|ತಂತಿ|tanti|iron wire|ಕಬ್ಬಿಣದ ತಂತಿ|cloth wire|ಬಟ್ಟೆ ಒಣಗಿಸುವ ತಂತಿ|galvanised wire", { loose: true }),
  GD("Barbed Wire", "ಮುಳ್ಳು ತಂತಿ", "mullu tanti", "kaante ki taar", "barbed wire|mullu tanti|ಮುಳ್ಳುತಂತಿ|fencing wire|ಫೆನ್ಸಿಂಗ್ ವೈರ್|kaante taar", { loose: true }),
  GD("Chain", "ಸರಪಳಿ", "sarapali", "zanjeer", "chain|ಚೈನ್|sarapali|ಸರಪಣಿ|zanjeer|iron chain|dog chain|ನಾಯಿ ಚೈನ್", { sizes: "per m|per kg", def: "per m" }),
  GD("Wire Mesh", "ಜಾಲರಿ", "jaalari", "jaali", "wire mesh|mesh|ಜಾಲರಿ ತಂತಿ|jaali|ಜಾಲಿ|chicken mesh|ಚಿಕನ್ ಮೆಶ್|mosquito mesh|ಸೊಳ್ಳೆ ಜಾಲರಿ", { sizes: "per ft|per m", def: "per ft" }),
  GD("Tarpaulin", "ಟಾರ್ಪಾಲ್", "taarpaal", "tirpal", "tarpaulin|tarpal|ಟಾರ್ಪಾಲಿನ್|tirpal|plastic sheet|ಪ್ಲಾಸ್ಟಿಕ್ ಶೀಟ್|silpaulin", { sizes: "per ft|1 piece", def: "1 piece" }),
  GD("Hose Clip", "ಹೋಸ್ ಕ್ಲಿಪ್", "hoos klip", "hose clamp", "hose clip|hose clamp|ಹೋಸ್ ಕ್ಲ್ಯಾಂಪ್|jubilee clip|pipe clip screw", IN("½|¾|1|1½|2")),
  GD("Sprinkler", "ಸ್ಪ್ರಿಂಕ್ಲರ್", "sprinklar", "sprinkler", "sprinkler|ಸ್ಪ್ರಿಂಕ್ಲರು|water sprinkler|garden sprinkler", ONE),
];
