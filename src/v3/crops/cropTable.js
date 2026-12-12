// AgriWatch crop table: growth stages, crop water factors and critical irrigation stages.
//
// Every number has a source code. They are listed in CROP_SOURCES below.
//   FAO56-T11  Allen et al. 1998, FAO Irrigation & Drainage Paper 56, Table 11 (stage lengths)
//   FAO56-T12  same paper, Table 12 (single crop coefficients Kc ini / mid / end)
//   FAO33-KY   Doorenbos & Kassam 1979, FAO I&D Paper 33, seasonal yield response factor Ky
//              (as collated by Moutonnet, FAO/IAEA 2002, Table 1)
//   SINDH-AGRI Agriculture Department, Government of Sindh, "Irrigation" guidance page
//   GIEWS/FEWS FAO GIEWS country brief and FEWS NET Pakistan context report (season timing)
//   ESTIMATE   no published table value found; AgriWatch estimate, must be checked by an agronomist
//
// stages: lengths in days for [initial, development, mid-season, late season].
// kc: [Kc ini, Kc mid, Kc end]. Where FAO gives a range we use the middle of it.
// sow: typical sowing window as [firstMonth, lastMonth] (1 = January). The farmer's own
//      sowing date always wins; the window is only used to suggest a default.
// critical: stages where a missed irrigation hurts yield most, as day-after-sowing ranges
//      when the source gives days, or as a stage key ("mid", "late") when it gives a stage.
// perennial: stage model does not apply; Kc is held at kc[1] all year.

export const CROP_SOURCES = {
  "FAO56-T11": "Allen, Pereira, Raes & Smith (1998). Crop evapotranspiration. FAO Irrigation and Drainage Paper 56, Table 11. https://www.fao.org/4/x0490e/x0490e0b.htm",
  "FAO56-T12": "Allen et al. (1998). FAO Irrigation and Drainage Paper 56, Table 12. https://www.fao.org/4/x0490e/x0490e0b.htm",
  "FAO33-KY": "Doorenbos & Kassam (1979). Yield response to water. FAO I&D Paper 33; values as in Moutonnet (2002), FAO/IAEA, Table 1. https://www.fao.org/4/Y3655E/y3655e04.htm",
  "SINDH-AGRI": "Agriculture Department, Government of Sindh. Irrigation. https://agri.sindh.gov.pk/irrigation",
  GIEWS: "FAO GIEWS Country Brief: Pakistan. https://www.fao.org/giews/countrybrief/country.jsp?code=PAK",
  FEWS: "FEWS NET (2026). Pakistan Context Report. https://fews.net/asia/pakistan/special-report/may-2026",
  ESTIMATE: "AgriWatch estimate. No published table value found. Needs agronomist review.",
};

export const CROPS = [
  {
    id: "wheat", en: "Wheat", ur: "گندم", season: "rabi",
    sow: [10, 12], sowSrc: "GIEWS",
    stages: [25, 35, 65, 40], stagesSrc: "FAO56-T11", // "Grains (small), Pakistan, Oct/Nov"
    kc: [0.7, 1.15, 0.33], kcSrc: "FAO56-T12",       // winter wheat, non-frozen soil; end 0.25-0.4
    ky: 1.0, kySrc: "FAO33-KY",
    irrigations: "4-5",
    critical: [
      { from: 21, to: 28, en: "Crown root (first watering)", ur: "جڑیں بننا (پہلا پانی)" },
      { stage: "dev", en: "Tillering", ur: "شاخیں نکلنا" },
      { stage: "mid", en: "Heading and milky grain", ur: "بالیاں اور دودھیا دانہ" },
    ],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "rice", en: "Rice", ur: "چاول", season: "kharif",
    sow: [6, 7], sowSrc: "FEWS",
    stages: [30, 30, 60, 30], stagesSrc: "FAO56-T11",
    kc: [1.05, 1.2, 0.75], kcSrc: "FAO56-T12",
    ky: null,
    irrigations: "Keep standing water",
    critical: [
      { from: 0, to: 10, en: "Just after transplanting", ur: "پنیری لگانے کے فوراً بعد" },
      { stage: "dev", en: "Tillering", ur: "شاخیں نکلنا" },
      { stage: "mid", en: "Grain filling", ur: "دانہ بھرنا" },
    ],
    criticalSrc: "SINDH-AGRI",
    note: { en: "Rice is grown in standing water. The calculator shows crop use only, not the extra water for ponding.", ur: "چاول کھڑے پانی میں اگتا ہے۔ حساب میں صرف فصل کا استعمال دکھایا گیا ہے۔" },
  },
  {
    id: "cotton", en: "Cotton", ur: "کپاس", season: "kharif",
    sow: [3, 5], sowSrc: "FAO56-T11",
    stages: [30, 50, 60, 55], stagesSrc: "FAO56-T11", // "Egypt; Pakistan; Calif.", Mar-May
    kc: [0.35, 1.18, 0.6], kcSrc: "FAO56-T12",
    ky: 0.85, kySrc: "FAO33-KY",
    irrigations: "7-8",
    critical: [
      { from: 35, to: 40, en: "First watering", ur: "پہلا پانی" },
      { stage: "mid", en: "Flowering to first boll opening", ur: "پھول سے پہلا ٹینڈا کھلنے تک" },
    ],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "sugarcane", en: "Sugarcane", ur: "گنا", season: "annual",
    sow: [2, 3], sowSrc: "FEWS",
    stages: [35, 60, 190, 120], stagesSrc: "FAO56-T11", // virgin cane, low latitudes
    kc: [0.4, 1.25, 0.75], kcSrc: "FAO56-T12",
    ky: 1.2, kySrc: "FAO33-KY",
    irrigations: "Every 15 days in winter, weekly in summer",
    critical: [{ stage: "ini", en: "Sprouting and early growth", ur: "اگاؤ اور ابتدائی بڑھوتری" }],
    criticalSrc: "FAO33-KY", // stage Ky 0.75 in the initial period, highest of all stages
  },
  {
    id: "maize", en: "Maize", ur: "مکئی", season: "kharif",
    sow: [7, 8], sowSrc: "GIEWS",
    stages: [20, 35, 40, 30], stagesSrc: "FAO56-T11", // India (dry, cool) row: closest climate
    kc: [0.3, 1.2, 0.48], kcSrc: "FAO56-T12",
    ky: 1.25, kySrc: "FAO33-KY",
    irrigations: "6-8",
    critical: [
      { from: 21, to: 28, en: "First watering", ur: "پہلا پانی" },
      { stage: "mid", en: "Milky grain and grain filling", ur: "دودھیا دانہ اور دانہ بھرنا" },
    ],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "sorghum", en: "Sorghum (jowar)", ur: "جوار", season: "kharif",
    sow: [5, 7], sowSrc: "FAO56-T11",
    stages: [20, 35, 40, 30], stagesSrc: "FAO56-T11", // "USA, Pakis., Med."
    kc: [0.3, 1.05, 0.55], kcSrc: "FAO56-T12",       // Kc ini: FAO group value for cereals
    ky: null,
    irrigations: "3-4",
    critical: [],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "millet", en: "Millet (bajra)", ur: "باجرہ", season: "kharif",
    sow: [6, 7], sowSrc: "FAO56-T11",
    stages: [15, 25, 40, 25], stagesSrc: "FAO56-T11", // "Pakistan", June
    kc: [0.3, 1.0, 0.3], kcSrc: "ESTIMATE",
    ky: null,
    irrigations: "3-4",
    critical: [
      { from: 28, to: 32, en: "Watering at 30 days", ur: "30 دن پر پانی" },
      { from: 48, to: 52, en: "Watering at 50 days", ur: "50 دن پر پانی" },
      { from: 68, to: 72, en: "Watering at 70 days", ur: "70 دن پر پانی" },
    ],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "gram", en: "Gram (chickpea)", ur: "چنا", season: "rabi",
    sow: [10, 11], sowSrc: "ESTIMATE",
    stages: [20, 30, 50, 30], stagesSrc: "ESTIMATE",
    kc: [0.4, 1.0, 0.35], kcSrc: "FAO56-T12",
    ky: null,
    irrigations: "1 (2 on light soil)",
    critical: [{ stage: "dev", en: "Just before flowering", ur: "پھول آنے سے پہلے" }],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "mustard", en: "Mustard / rapeseed", ur: "سرسوں / توریا", season: "rabi",
    sow: [9, 10], sowSrc: "ESTIMATE",
    stages: [20, 30, 50, 30], stagesSrc: "ESTIMATE",
    kc: [0.35, 1.08, 0.35], kcSrc: "FAO56-T12", // rapeseed / canola row
    ky: null,
    irrigations: "3-4, every 25-30 days",
    critical: [],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "potato", en: "Potato", ur: "آلو", season: "rabi",
    sow: [10, 11], sowSrc: "FAO56-T11",
    stages: [25, 30, 45, 30], stagesSrc: "FAO56-T11", // "(Semi) arid climate", Jan/Nov
    kc: [0.5, 1.15, 0.75], kcSrc: "FAO56-T12",
    ky: 1.1, kySrc: "FAO33-KY",
    irrigations: null,
    critical: [{ stage: "ini", en: "Early growth", ur: "ابتدائی بڑھوتری" }],
    criticalSrc: "FAO33-KY", // stage Ky 0.60 initial vs 0.70 mid; both high
  },
  {
    id: "onion", en: "Onion", ur: "پیاز", season: "rabi",
    sow: [10, 1], sowSrc: "FAO56-T11",
    stages: [20, 35, 110, 45], stagesSrc: "FAO56-T11", // "Arid region; Calif.", Oct/Jan
    kc: [0.7, 1.05, 0.75], kcSrc: "FAO56-T12",
    ky: null,
    irrigations: null,
    critical: [],
    criticalSrc: null,
  },
  {
    id: "berseem", en: "Berseem (fodder)", ur: "برسیم", season: "rabi",
    sow: [10, 11], sowSrc: "ESTIMATE",
    stages: [20, 30, 100, 30], stagesSrc: "ESTIMATE",
    kc: [0.4, 0.9, 0.85], kcSrc: "FAO56-T12", // berseem clover hay, averaged over cuttings
    ky: null,
    irrigations: null,
    critical: [],
    criticalSrc: null,
  },
  {
    id: "citrus", en: "Citrus (kinnow)", ur: "کینو / مالٹا", season: "orchard", perennial: true,
    kc: [0.7, 0.65, 0.7], kcSrc: "FAO56-T12", // no ground cover, 70% canopy
    ky: null,
    irrigations: null,
    critical: [],
    criticalSrc: null,
  },
  {
    id: "dates", en: "Date palm", ur: "کھجور", season: "orchard", perennial: true,
    kc: [0.9, 0.95, 0.95], kcSrc: "FAO56-T12",
    ky: null,
    irrigations: null,
    critical: [],
    criticalSrc: null,
  },
];

export const CROP_BY_ID = Object.fromEntries(CROPS.map((c) => [c.id, c]));

// Older farmer_fields rows store the crop as free text ("Wheat", "گندم", "kapas").
const ALIASES = {
  wheat: "wheat", gandum: "wheat", "گندم": "wheat",
  rice: "rice", paddy: "rice", chawal: "rice", "چاول": "rice", "دھان": "rice",
  cotton: "cotton", kapas: "cotton", "کپاس": "cotton",
  sugarcane: "sugarcane", cane: "sugarcane", ganna: "sugarcane", "گنا": "sugarcane", "گنّا": "sugarcane",
  maize: "maize", corn: "maize", makai: "maize", "مکئی": "maize",
  sorghum: "sorghum", jowar: "sorghum", "جوار": "sorghum",
  millet: "millet", bajra: "millet", "باجرہ": "millet",
  gram: "gram", chickpea: "gram", chana: "gram", "چنا": "gram",
  mustard: "mustard", rapeseed: "mustard", canola: "mustard", sarson: "mustard", toria: "mustard", "سرسوں": "mustard",
  potato: "potato", aloo: "potato", "آلو": "potato",
  onion: "onion", piaz: "onion", "پیاز": "onion",
  berseem: "berseem", fodder: "berseem", "برسیم": "berseem",
  citrus: "citrus", kinnow: "citrus", orange: "citrus", "کینو": "citrus",
  dates: "dates", "date palm": "dates", khajoor: "dates", "کھجور": "dates",
};

export function findCrop(name) {
  if (!name) return null;
  const k = String(name).trim().toLowerCase();
  if (CROP_BY_ID[k]) return CROP_BY_ID[k];
  if (ALIASES[k]) return CROP_BY_ID[ALIASES[k]];
  const hit = Object.keys(ALIASES).find((a) => k.includes(a));
  return hit ? CROP_BY_ID[ALIASES[hit]] : null;
}

// Fields marked ESTIMATE, so the page can show "needs expert check" honestly.
export function estimatedParts(crop) {
  const out = [];
  if (crop.sowSrc === "ESTIMATE") out.push("sowing window");
  if (crop.stagesSrc === "ESTIMATE") out.push("stage lengths");
  if (crop.kcSrc === "ESTIMATE") out.push("water factor");
  return out;
}
