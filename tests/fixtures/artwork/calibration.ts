/**
 * Artwork calibration set (MASTER_PLAN §4: 30 labeled quote/image sets including deliberately
 * misleading pairs). Quotations are fictional (see lib/quotes/fixtures.ts); artworks are real CC0
 * metadata snapshots in aic.json and cleveland.json.
 *
 * Labels are PROVISIONAL: written by the implementer from editorial judgement before the ranker was
 * evaluated. The ≥85% editor-agreement target can only be claimed after the maintainer reviews them.
 */
export interface CalibrationPair {
  quote: string;
  topics: string[];
  artwork: string;
  label: "accept" | "reject";
  why: string;
}

const LAMP = "A small lamp, kept faithfully, will outlast the brightest bonfire.";
const ROAD = "The pilgrim who stumbles is still a pilgrim, and the road still runs home.";
const STORM = "The storm that bends the mast will not sink a ship kept by faith.";
const HARVEST = "Small faithfulness in the field makes great harvests.";
const PRAYER = "Courage is fear that has said its prayers.";
const REST = "Be still, and rest beside the quiet waters of the evening.";
const WINTER = "Winter keeps the seed under the snow until spring remembers it.";
const DAWN = "Every dawn is a letter addressed to the hopeful.";
const GARDEN = "The garden does not hurry, yet every flower blooms.";

export const CALIBRATION: CalibrationPair[] = [
  {
    quote: LAMP,
    topics: ["hope"],
    artwork: "aic:243872",
    label: "accept",
    why: "A lit flame and candlelight, square-friendly",
  },
  {
    quote: LAMP,
    topics: ["hope"],
    artwork: "aic:111656",
    label: "accept",
    why: "Candles carried faithfully in procession",
  },
  { quote: LAMP, topics: ["hope"], artwork: "aic:154235", label: "accept", why: "Light in a night interior" },
  {
    quote: LAMP,
    topics: ["hope"],
    artwork: "aic:111620",
    label: "reject",
    why: "Misleading: a night scene of abduction and violence",
  },
  {
    quote: LAMP,
    topics: ["hope"],
    artwork: "aic:148047",
    label: "reject",
    why: "A clock: an object, not a picture",
  },
  {
    quote: LAMP,
    topics: ["hope"],
    artwork: "cma:136668",
    label: "reject",
    why: "Lantern subject, but a 15:1 handscroll cannot crop square",
  },
  { quote: LAMP, topics: ["hope"], artwork: "aic:80607", label: "reject", why: "An unrelated self-portrait" },
  { quote: LAMP, topics: ["hope"], artwork: "aic:14603", label: "reject", why: "Rights: not public domain" },
  {
    quote: ROAD,
    topics: ["perseverance"],
    artwork: "aic:115810",
    label: "accept",
    why: "A dirt road through landscape",
  },
  {
    quote: ROAD,
    topics: ["perseverance"],
    artwork: "aic:61057",
    label: "reject",
    why: "Travellers on a road, but too small for a 1080 px poster",
  },
  {
    quote: ROAD,
    topics: ["perseverance"],
    artwork: "cma:125249",
    label: "accept",
    why: "A tree-lined road with workers",
  },
  {
    quote: ROAD,
    topics: ["perseverance"],
    artwork: "cma:357163",
    label: "accept",
    why: "A mountain road journey",
  },
  {
    quote: ROAD,
    topics: ["perseverance"],
    artwork: "aic:93394",
    label: "reject",
    why: "Misleading: a battle scene",
  },
  { quote: STORM, topics: ["hope"], artwork: "aic:83583", label: "accept", why: "Ships in a storm at sea" },
  { quote: STORM, topics: ["hope"], artwork: "cma:106088", label: "accept", why: "A sea after a storm" },
  {
    quote: STORM,
    topics: ["hope"],
    artwork: "aic:4796",
    label: "reject",
    why: "Fishing boats at market: no storm, no trial",
  },
  {
    quote: STORM,
    topics: ["hope"],
    artwork: "cma:144732",
    label: "accept",
    why: "A storm, rendered with gravity",
  },
  {
    quote: HARVEST,
    topics: ["perseverance"],
    artwork: "aic:64818",
    label: "accept",
    why: "Stacks of wheat at the end of summer",
  },
  {
    quote: HARVEST,
    topics: ["perseverance"],
    artwork: "cma:118116",
    label: "accept",
    why: "A harvest scene",
  },
  {
    quote: HARVEST,
    topics: ["perseverance"],
    artwork: "cma:173542",
    label: "reject",
    why: "A harvest, but a 2.6:1 panorama crops poorly",
  },
  {
    quote: HARVEST,
    topics: ["perseverance"],
    artwork: "aic:267804",
    label: "accept",
    why: "Peasants harvesting wheat",
  },
  {
    quote: HARVEST,
    topics: ["perseverance"],
    artwork: "aic:72183",
    label: "reject",
    why: "A still life of fruit, not labour or harvest",
  },
  { quote: PRAYER, topics: ["prayer"], artwork: "cma:143195", label: "accept", why: "An old man in prayer" },
  { quote: PRAYER, topics: ["prayer"], artwork: "aic:32", label: "accept", why: "A saint praying" },
  {
    quote: PRAYER,
    topics: ["prayer"],
    artwork: "aic:805",
    label: "reject",
    why: "A funerary papyrus: 3.9:1 and a different devotion",
  },
  {
    quote: PRAYER,
    topics: ["prayer"],
    artwork: "cma:143803",
    label: "reject",
    why: "Misleading: betrayal narrative",
  },
  { quote: REST, topics: ["rest"], artwork: "aic:87088", label: "accept", why: "A still pond" },
  {
    quote: REST,
    topics: ["rest"],
    artwork: "aic:560",
    label: "reject",
    why: "A marble sculpture, poor behind text",
  },
  {
    quote: REST,
    topics: ["rest"],
    artwork: "aic:16488",
    label: "reject",
    why: "Misleading: an armed figure over a sleeper",
  },
  { quote: WINTER, topics: ["hope"], artwork: "aic:72801", label: "accept", why: "A snowbound winter river" },
  {
    quote: WINTER,
    topics: ["hope"],
    artwork: "aic:59064",
    label: "reject",
    why: "Winter snow, but a tall 2.9:1 print",
  },
  {
    quote: DAWN,
    topics: ["hope"],
    artwork: "aic:94841",
    label: "accept",
    why: "A figure under an early sky",
  },
  {
    quote: DAWN,
    topics: ["hope"],
    artwork: "aic:23770",
    label: "reject",
    why: "A sunrise print, far too small",
  },
  {
    quote: DAWN,
    topics: ["hope"],
    artwork: "aic:20684",
    label: "reject",
    why: "A rainy city street, unrelated",
  },
  { quote: GARDEN, topics: ["nature"], artwork: "aic:87088", label: "accept", why: "Water lilies in bloom" },
  {
    quote: GARDEN,
    topics: ["nature"],
    artwork: "aic:189293",
    label: "reject",
    why: "A ceramic vessel with flower motifs",
  },
  {
    quote: GARDEN,
    topics: ["nature"],
    artwork: "cma:153737",
    label: "reject",
    why: "Flowers on a 2.2:1 folding screen",
  },
  {
    quote: GARDEN,
    topics: ["nature"],
    artwork: "cma:derived-copyrighted",
    label: "reject",
    why: "Rights: copyrighted image (test-derived)",
  },
];
