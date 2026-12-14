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
// dormant: months (1-12) when a deciduous tree has no leaves; Kc drops to kc[0] then
//      (FAO-56 Table 12 gives Kc ini for leaf-out / bare-tree conditions).
// group: cereal, pulse, oilseed, fibre, sugar, fodder, vegetable, fruit, other (for the picker).
// root: [effective root depth m (shallow end of FAO-56 Table 22 range), depletion fraction p].
// proxyOf: FAO has no row for this crop; the values of the named, closely related crop are used.

export const CROP_SOURCES = {
  "FAO56-T11": "Allen, Pereira, Raes & Smith (1998). Crop evapotranspiration. FAO Irrigation and Drainage Paper 56, Table 11. https://www.fao.org/4/x0490e/x0490e0b.htm",
  "FAO56-T12": "Allen et al. (1998). FAO Irrigation and Drainage Paper 56, Table 12. https://www.fao.org/4/x0490e/x0490e0b.htm",
  "FAO33-KY": "Doorenbos & Kassam (1979). Yield response to water. FAO I&D Paper 33; values as in Moutonnet (2002), FAO/IAEA, Table 1. https://www.fao.org/4/Y3655E/y3655e04.htm",
  "SINDH-AGRI": "Agriculture Department, Government of Sindh. Irrigation. https://agri.sindh.gov.pk/irrigation",
  GIEWS: "FAO GIEWS Country Brief: Pakistan. https://www.fao.org/giews/countrybrief/country.jsp?code=PAK",
  FEWS: "FEWS NET (2026). Pakistan Context Report. https://fews.net/asia/pakistan/special-report/may-2026",
  "FAO56-T22": "Allen et al. (1998). FAO-56, Table 22: root depth and depletion fraction p. https://www.fao.org/4/x0490e/x0490e0e.htm",
  ESTIMATE: "AgriWatch estimate. No published table value found. Needs agronomist review.",
};

export const CROPS = [
  {
    id: "wheat", group: "cereal", en: "Wheat", ur: "گندم", season: "rabi",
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
    id: "rice", group: "cereal", en: "Rice", ur: "چاول", season: "kharif",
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
    id: "cotton", group: "fibre", en: "Cotton", ur: "کپاس", season: "kharif",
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
    id: "sugarcane", group: "sugar", en: "Sugarcane", ur: "گنا", season: "annual",
    sow: [2, 3], sowSrc: "FEWS",
    stages: [35, 60, 190, 120], stagesSrc: "FAO56-T11", // virgin cane, low latitudes
    kc: [0.4, 1.25, 0.75], kcSrc: "FAO56-T12",
    ky: 1.2, kySrc: "FAO33-KY",
    irrigations: "Every 15 days in winter, weekly in summer",
    critical: [{ stage: "ini", en: "Sprouting and early growth", ur: "اگاؤ اور ابتدائی بڑھوتری" }],
    criticalSrc: "FAO33-KY", // stage Ky 0.75 in the initial period, highest of all stages
  },
  {
    id: "maize", group: "cereal", en: "Maize", ur: "مکئی", season: "kharif",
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
    id: "sorghum", group: "cereal", en: "Sorghum (jowar)", ur: "جوار", season: "kharif",
    sow: [5, 7], sowSrc: "FAO56-T11",
    stages: [20, 35, 40, 30], stagesSrc: "FAO56-T11", // "USA, Pakis., Med."
    kc: [0.3, 1.05, 0.55], kcSrc: "FAO56-T12",       // Kc ini: FAO group value for cereals
    ky: null,
    irrigations: "3-4",
    critical: [],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "millet", group: "cereal", en: "Millet (bajra)", ur: "باجرہ", season: "kharif",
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
    id: "gram", group: "pulse", en: "Gram (chickpea)", ur: "چنا", season: "rabi",
    sow: [10, 11], sowSrc: "ESTIMATE",
    stages: [20, 30, 50, 30], stagesSrc: "ESTIMATE",
    kc: [0.4, 1.0, 0.35], kcSrc: "FAO56-T12",
    ky: null,
    irrigations: "1 (2 on light soil)",
    critical: [{ stage: "dev", en: "Just before flowering", ur: "پھول آنے سے پہلے" }],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "mustard", group: "oilseed", en: "Mustard / rapeseed", ur: "سرسوں / توریا", season: "rabi",
    sow: [9, 10], sowSrc: "ESTIMATE",
    stages: [20, 30, 50, 30], stagesSrc: "ESTIMATE",
    kc: [0.35, 1.08, 0.35], kcSrc: "FAO56-T12", // rapeseed / canola row
    ky: null,
    irrigations: "3-4, every 25-30 days",
    critical: [],
    criticalSrc: "SINDH-AGRI",
  },
  {
    id: "potato", group: "vegetable", en: "Potato", ur: "آلو", season: "rabi",
    sow: [10, 11], sowSrc: "FAO56-T11",
    stages: [25, 30, 45, 30], stagesSrc: "FAO56-T11", // "(Semi) arid climate", Jan/Nov
    kc: [0.5, 1.15, 0.75], kcSrc: "FAO56-T12",
    ky: 1.1, kySrc: "FAO33-KY",
    irrigations: null,
    critical: [{ stage: "ini", en: "Early growth", ur: "ابتدائی بڑھوتری" }],
    criticalSrc: "FAO33-KY", // stage Ky 0.60 initial vs 0.70 mid; both high
  },
  {
    id: "onion", group: "vegetable", en: "Onion", ur: "پیاز", season: "rabi",
    sow: [10, 1], sowSrc: "FAO56-T11",
    stages: [20, 35, 110, 45], stagesSrc: "FAO56-T11", // "Arid region; Calif.", Oct/Jan
    kc: [0.7, 1.05, 0.75], kcSrc: "FAO56-T12",
    ky: null,
    irrigations: null,
    critical: [],
    criticalSrc: null,
  },
  {
    id: "berseem", group: "fodder", en: "Berseem (fodder)", ur: "برسیم", season: "rabi",
    sow: [10, 11], sowSrc: "ESTIMATE",
    stages: [20, 30, 100, 30], stagesSrc: "ESTIMATE",
    kc: [0.4, 0.9, 0.85], kcSrc: "FAO56-T12", // berseem clover hay, averaged over cuttings
    ky: null,
    irrigations: null,
    critical: [],
    criticalSrc: null,
  },
  {
    id: "citrus", group: "fruit", en: "Citrus (kinnow, malta, lemon)", ur: "کینو / مالٹا / لیموں", season: "orchard", perennial: true,
    kc: [0.7, 0.65, 0.7], kcSrc: "FAO56-T12", // no ground cover, 70% canopy
    ky: null,
    irrigations: null,
    critical: [],
    criticalSrc: null,
  },
  {
    id: "dates", group: "fruit", en: "Date palm", ur: "کھجور", season: "orchard", perennial: true,
    kc: [0.9, 0.95, 0.95], kcSrc: "FAO56-T12",
    ky: null,
    irrigations: null,
    critical: [],
    criticalSrc: null,
  },
];


// ---------------- more crops grown in Pakistan (added Dec 2026) ----------------
// Stage lengths are FAO-56 Table 11 rows for Pakistan / India / arid / Mediterranean climates
// where FAO has them; Kc from Table 12; root depth and p from Table 22. Sowing windows are the
// usual Pakistani months and are marked ESTIMATE until checked against provincial calendars.
const T11 = "FAO56-T11", T12 = "FAO56-T12", T22 = "FAO56-T22", EST = "ESTIMATE";
const crop = (id, group, season, en, ur, sow, stages, stagesSrc, kc, kcSrc, root, rootSrc, extra = {}) => ({
  id, group, season, en, ur,
  ...(sow ? { sow, sowSrc: EST } : {}),
  ...(stages ? { stages, stagesSrc } : {}),
  kc, kcSrc, root, rootSrc, ky: null, irrigations: null, critical: [], criticalSrc: null, ...extra,
});
const tree = (id, en, ur, kc, kcSrc, root, rootSrc, extra = {}) =>
  crop(id, "fruit", "orchard", en, ur, null, null, null, kc, kcSrc, root, rootSrc, { perennial: true, ...extra });
const WINTER_BARE = [12, 1, 2]; // deciduous fruit trees are leafless in Dec-Feb in most of Pakistan

CROPS.push(
  // cereals
  crop("barley", "cereal", "rabi", "Barley", "جو", [10, 11], [15, 25, 50, 30], T11, [0.3, 1.15, 0.25], T12, [1.0, 0.55], T22),
  crop("oats", "fodder", "rabi", "Oats (fodder)", "جئی", [10, 11], [15, 25, 50, 30], T11, [0.3, 1.15, 0.25], T12, [1.0, 0.55], T22),
  // pulses
  crop("lentil", "pulse", "rabi", "Lentil (masoor)", "مسور", [10, 11], [25, 35, 70, 40], T11, [0.4, 1.1, 0.3], T12, [0.6, 0.5], T22),
  crop("mung", "pulse", "kharif", "Mung bean", "مونگ", [6, 7], [20, 30, 30, 20], T11, [0.4, 1.05, 0.48], T12, [0.6, 0.45], T22),
  crop("mash", "pulse", "kharif", "Mash (black gram)", "ماش", [7, 8], [20, 30, 30, 20], T11, [0.4, 1.05, 0.48], T12, [0.6, 0.45], T22, { proxyOf: "green gram (mung)" }),
  crop("cowpea", "pulse", "kharif", "Cowpea (lobia)", "لوبیا", [6, 7], [20, 30, 30, 20], T11, [0.4, 1.05, 0.48], T12, [0.6, 0.45], T22),
  crop("peas", "vegetable", "rabi", "Peas (matar)", "مٹر", [10, 11], [20, 30, 35, 15], T11, [0.5, 1.15, 1.1], T12, [0.6, 0.35], T22),
  crop("guar", "pulse", "kharif", "Guar (cluster bean)", "گوارا", [6, 7], [15, 25, 35, 20], T11, [0.4, 1.15, 0.35], T12, [0.6, 0.45], T22, { proxyOf: "dry beans (FAO's Pakistan row)" }),
  crop("soybean", "pulse", "kharif", "Soybean", "سویابین", [6, 7], [20, 30, 60, 25], EST, [0.4, 1.15, 0.5], T12, [0.6, 0.5], T22),
  // oilseeds
  crop("canola", "oilseed", "rabi", "Canola", "کینولا", [10, 11], [20, 30, 50, 30], EST, [0.35, 1.08, 0.35], T12, [1.0, 0.6], T22),
  crop("sunflower", "oilseed", "rabi", "Sunflower (spring)", "سورج مکھی", [1, 2], [25, 35, 45, 25], T11, [0.35, 1.08, 0.35], T12, [0.8, 0.45], T22),
  crop("sesame", "oilseed", "kharif", "Sesame (til)", "تل", [6, 7], [20, 30, 40, 20], T11, [0.35, 1.1, 0.25], T12, [1.0, 0.6], T22),
  crop("groundnut", "oilseed", "kharif", "Groundnut (peanut)", "مونگ پھلی", [4, 5], [35, 45, 35, 25], T11, [0.4, 1.15, 0.6], T12, [0.5, 0.5], T22),
  crop("safflower", "oilseed", "rabi", "Safflower", "کسم", [10, 11], [35, 55, 60, 40], T11, [0.35, 1.08, 0.25], T12, [1.0, 0.6], T22),
  crop("linseed", "oilseed", "rabi", "Linseed (alsi)", "السی", [10, 11], [30, 40, 100, 50], T11, [0.35, 1.1, 0.25], T12, [1.0, 0.5], T22),
  crop("castor", "oilseed", "kharif", "Castor", "ارنڈ", [3, 4], [25, 40, 65, 50], T11, [0.35, 1.15, 0.55], T12, [1.0, 0.5], T22),
  // sugar, fibre and other field crops
  crop("sugarbeet", "sugar", "rabi", "Sugar beet", "چقندر", [10, 11], [35, 60, 70, 40], T11, [0.35, 1.2, 0.7], T12, [0.7, 0.55], T22),
  crop("tobacco", "other", "kharif", "Tobacco", "تمباکو", [2, 3], [20, 30, 30, 30], EST, [0.5, 1.1, 0.8], EST, [0.5, 0.5], EST),
  crop("turmeric", "other", "kharif", "Turmeric (haldi)", "ہلدی", [4, 5], [40, 60, 90, 60], EST, [0.5, 1.05, 0.7], EST, [0.4, 0.45], EST),
  // fodder
  crop("lucerne", "fodder", "annual", "Lucerne (alfalfa)", "لوسرن / رجکا", null, null, null, [0.4, 0.95, 0.9], T12, [1.0, 0.55], T22, { perennial: true }),
  crop("sudangrass", "fodder", "kharif", "Sorghum-Sudan grass (chari)", "چری / سڈان گھاس", [4, 7], [25, 25, 15, 10], T11, [0.5, 0.9, 0.85], T12, [1.0, 0.55], T22,
    { note: { en: "Stages are to the first cutting. After each cut, set the sowing date to the cutting date.", ur: "مراحل پہلی کٹائی تک ہیں۔ ہر کٹائی کے بعد کٹائی کی تاریخ کو بوائی کی تاریخ رکھیں۔" } }),
  // vegetables
  crop("tomato", "vegetable", "rabi", "Tomato", "ٹماٹر", [1, 2], [30, 40, 40, 25], T11, [0.6, 1.15, 0.8], T12, [0.7, 0.4], T22),
  crop("chillies", "vegetable", "kharif", "Chillies", "مرچ", [2, 3], [30, 40, 110, 30], T11, [0.6, 1.05, 0.9], T12, [0.5, 0.3], T22, { proxyOf: "sweet pepper" }),
  crop("brinjal", "vegetable", "kharif", "Brinjal (eggplant)", "بینگن", [2, 3], [30, 40, 40, 20], T11, [0.6, 1.05, 0.9], T12, [0.7, 0.45], T22),
  crop("okra", "vegetable", "kharif", "Okra (bhindi)", "بھنڈی", [2, 4], [20, 30, 40, 20], EST, [0.5, 1.0, 0.8], EST, [0.5, 0.45], EST),
  crop("cucumber", "vegetable", "kharif", "Cucumber", "کھیرا", [2, 3], [20, 30, 40, 15], T11, [0.6, 1.0, 0.75], T12, [0.7, 0.5], T22),
  crop("pumpkin", "vegetable", "kharif", "Pumpkin", "حلوہ کدو", [2, 3], [20, 30, 30, 20], T11, [0.5, 1.0, 0.8], T12, [1.0, 0.35], T22),
  crop("bottlegourd", "vegetable", "kharif", "Bottle gourd (lauki)", "لوکی / گھیا", [2, 3], [25, 35, 25, 15], T11, [0.5, 0.95, 0.75], T12, [0.6, 0.5], T22, { proxyOf: "squash / zucchini" }),
  crop("bittergourd", "vegetable", "kharif", "Bitter gourd (karela)", "کریلا", [2, 3], [20, 30, 40, 15], T11, [0.6, 1.0, 0.75], T12, [0.7, 0.5], T22, { proxyOf: "cucumber" }),
  crop("tinda", "vegetable", "kharif", "Round gourd (tinda)", "ٹینڈا", [2, 3], [25, 35, 25, 15], T11, [0.5, 0.95, 0.75], T12, [0.6, 0.5], T22, { proxyOf: "squash / zucchini" }),
  crop("tori", "vegetable", "kharif", "Ridge gourd (tori)", "توری", [2, 3], [25, 35, 25, 15], T11, [0.5, 0.95, 0.75], T12, [0.6, 0.5], T22, { proxyOf: "squash / zucchini" }),
  crop("melon", "vegetable", "kharif", "Melon (kharbooza)", "خربوزہ", [2, 3], [30, 45, 65, 20], T11, [0.5, 1.05, 0.75], T12, [0.8, 0.4], T22),
  crop("watermelon", "vegetable", "kharif", "Watermelon (tarbooz)", "تربوز", [2, 3], [10, 20, 20, 30], T11, [0.4, 1.0, 0.75], T12, [0.8, 0.4], T22),
  crop("cauliflower", "vegetable", "rabi", "Cauliflower (phool gobhi)", "پھول گوبھی", [8, 10], [35, 50, 40, 15], T11, [0.7, 1.05, 0.95], T12, [0.4, 0.45], T22),
  crop("cabbage", "vegetable", "rabi", "Cabbage (band gobhi)", "بند گوبھی", [9, 10], [40, 60, 50, 15], T11, [0.7, 1.05, 0.95], T12, [0.5, 0.45], T22),
  crop("carrot", "vegetable", "rabi", "Carrot (gajar)", "گاجر", [8, 10], [20, 30, 50, 20], T11, [0.7, 1.05, 0.95], T12, [0.5, 0.35], T22),
  crop("radish", "vegetable", "rabi", "Radish (mooli)", "مولی", [8, 11], [10, 10, 15, 5], T11, [0.7, 0.9, 0.85], T12, [0.3, 0.3], T22),
  crop("turnip", "vegetable", "rabi", "Turnip (shaljam)", "شلجم", [8, 10], [15, 25, 30, 10], EST, [0.5, 1.1, 0.95], T12, [0.5, 0.5], T22),
  crop("spinach", "vegetable", "rabi", "Spinach (palak)", "پالک", [9, 11], [20, 30, 40, 10], T11, [0.7, 1.0, 0.95], T12, [0.3, 0.2], T22),
  crop("lettuce", "vegetable", "rabi", "Lettuce (salad)", "سلاد", [10, 11], [25, 35, 30, 10], T11, [0.7, 1.0, 0.95], T12, [0.3, 0.3], T22),
  crop("garlic", "vegetable", "rabi", "Garlic (lehsan)", "لہسن", [9, 10], [25, 35, 90, 30], EST, [0.7, 1.0, 0.7], T12, [0.3, 0.3], T22),
  crop("coriander", "vegetable", "rabi", "Coriander (dhania)", "دھنیا", [10, 11], [15, 25, 40, 15], EST, [0.6, 1.0, 0.9], EST, [0.3, 0.3], EST),
  crop("fenugreek", "vegetable", "rabi", "Fenugreek (methi)", "میتھی", [10, 11], [15, 20, 30, 10], EST, [0.5, 1.0, 0.9], EST, [0.3, 0.35], EST),
  crop("sweetpotato", "vegetable", "kharif", "Sweet potato (shakarkandi)", "شکر قندی", [4, 5], [20, 30, 60, 40], T11, [0.5, 1.15, 0.65], T12, [1.0, 0.65], T22),
  crop("strawberry", "fruit", "rabi", "Strawberry", "اسٹرابیری", [9, 10], [30, 40, 80, 30], EST, [0.4, 0.85, 0.75], T12, [0.2, 0.2], T22),
  crop("mint", "vegetable", "annual", "Mint (podina)", "پودینہ", null, null, null, [0.6, 1.15, 1.1], T12, [0.4, 0.4], T22, { perennial: true }),
  // fruit trees and vines
  tree("mango", "Mango", "آم", [0.6, 0.8, 0.7], EST, [1.2, 0.5], EST),
  tree("guava", "Guava (amrood)", "امرود", [0.6, 0.75, 0.7], EST, [1.0, 0.5], EST),
  tree("banana", "Banana", "کیلا", [1.0, 1.2, 1.1], T12, [0.5, 0.35], T22),
  tree("apple", "Apple", "سیب", [0.45, 0.95, 0.7], T12, [1.0, 0.5], T22, { dormant: WINTER_BARE }),
  tree("pear", "Pear (nashpati)", "ناشپاتی", [0.45, 0.95, 0.7], T12, [1.0, 0.5], T22, { dormant: WINTER_BARE }),
  tree("cherry", "Cherry", "چیری", [0.45, 0.95, 0.7], T12, [1.0, 0.5], T22, { dormant: WINTER_BARE }),
  tree("apricot", "Apricot (khubani)", "خوبانی", [0.45, 0.9, 0.65], T12, [1.0, 0.5], T22, { dormant: WINTER_BARE }),
  tree("peach", "Peach (aaru)", "آڑو", [0.45, 0.9, 0.65], T12, [1.0, 0.5], T22, { dormant: WINTER_BARE }),
  tree("plum", "Plum (aloo bukhara)", "آلو بخارا / آلوچہ", [0.45, 0.9, 0.65], T12, [1.0, 0.5], T22, { dormant: WINTER_BARE }),
  tree("grapes", "Grapes (angoor)", "انگور", [0.3, 0.85, 0.45], T12, [1.0, 0.35], T22, { dormant: WINTER_BARE }),
  tree("pomegranate", "Pomegranate (anar)", "انار", [0.4, 0.8, 0.6], EST, [1.0, 0.5], EST, { dormant: WINTER_BARE }),
  tree("olive", "Olive (zaitoon)", "زیتون", [0.65, 0.7, 0.7], T12, [1.2, 0.65], T22),
  tree("almond", "Almond (badam)", "بادام", [0.4, 0.9, 0.65], T12, [1.0, 0.4], EST, { dormant: WINTER_BARE }),
  tree("walnut", "Walnut (akhrot)", "اخروٹ", [0.5, 1.1, 0.65], T12, [1.7, 0.5], T22, { dormant: WINTER_BARE }),
  tree("pistachio", "Pistachio (pista)", "پستہ", [0.4, 1.1, 0.45], T12, [1.0, 0.4], T22, { dormant: WINTER_BARE }),
  tree("ber", "Ber (jujube)", "بیر", [0.4, 0.7, 0.6], EST, [1.0, 0.6], EST),
  tree("loquat", "Loquat (lokat)", "لوکاٹ", [0.6, 0.75, 0.7], EST, [1.0, 0.5], EST),
);

// Root zone for the first 14 crops (kept here so every crop has it in one place).
const FIRST_ROOTS = {
  wheat: [1.0, 0.55], cotton: [1.0, 0.65], sugarcane: [1.2, 0.65], maize: [1.0, 0.55],
  sorghum: [1.0, 0.55], millet: [1.0, 0.55], gram: [0.6, 0.5], mustard: [1.0, 0.6],
  potato: [0.4, 0.35], onion: [0.3, 0.3], berseem: [0.6, 0.5], citrus: [1.2, 0.5], dates: [1.5, 0.5],
};
for (const c of CROPS) if (!c.root && FIRST_ROOTS[c.id]) { c.root = FIRST_ROOTS[c.id]; c.rootSrc = T22; }

export const CROP_GROUPS = [
  { id: "cereal", en: "Grains", ur: "اناج" },
  { id: "pulse", en: "Pulses", ur: "دالیں" },
  { id: "oilseed", en: "Oilseeds", ur: "تیل دار" },
  { id: "vegetable", en: "Vegetables", ur: "سبزیاں" },
  { id: "fruit", en: "Fruits", ur: "پھل" },
  { id: "fodder", en: "Fodder", ur: "چارہ" },
  { id: "fibre", en: "Cotton", ur: "کپاس" },
  { id: "sugar", en: "Sugar", ur: "چینی والی" },
  { id: "other", en: "Other", ur: "دیگر" },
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
  jau: "barley", "جو": "barley", jai: "oats", oat: "oats", "جئی": "oats",
  masoor: "lentil", "مسور": "lentil", moong: "mung", "مونگ": "mung", urad: "mash", "black gram": "mash", "ماش": "mash",
  lobia: "cowpea", "لوبیا": "cowpea", matar: "peas", pea: "peas", "مٹر": "peas", gwar: "guar", "گوارا": "guar", soya: "soybean",
  sunflower: "sunflower", "سورج مکھی": "sunflower", til: "sesame", "تل": "sesame", peanut: "groundnut", "مونگ پھلی": "groundnut",
  kasumbha: "safflower", "کسم": "safflower", alsi: "linseed", flax: "linseed", "السی": "linseed", arand: "castor", "ارنڈ": "castor",
  "sugar beet": "sugarbeet", chukandar: "sugarbeet", "چقندر": "sugarbeet", "تمباکو": "tobacco", haldi: "turmeric", "ہلدی": "turmeric",
  alfalfa: "lucerne", rijka: "lucerne", "لوسرن": "lucerne", chari: "sudangrass", "چری": "sudangrass",
  tamatar: "tomato", "ٹماٹر": "tomato", chilli: "chillies", chili: "chillies", mirch: "chillies", "مرچ": "chillies",
  baingan: "brinjal", eggplant: "brinjal", "بینگن": "brinjal", bhindi: "okra", "بھنڈی": "okra", kheera: "cucumber", "کھیرا": "cucumber",
  kaddu: "pumpkin", "کدو": "pumpkin", lauki: "bottlegourd", ghiya: "bottlegourd", "لوکی": "bottlegourd", karela: "bittergourd", "کریلا": "bittergourd",
  "ٹینڈا": "tinda", "توری": "tori", kharbooza: "melon", "خربوزہ": "melon", tarbooz: "watermelon", "تربوز": "watermelon",
  gobhi: "cauliflower", "گوبھی": "cauliflower", "پھول گوبھی": "cauliflower", "بند گوبھی": "cabbage", gajar: "carrot", "گاجر": "carrot", mooli: "radish", "مولی": "radish",
  shaljam: "turnip", "شلجم": "turnip", palak: "spinach", "پالک": "spinach", salad: "lettuce", lehsan: "garlic", "لہسن": "garlic",
  dhania: "coriander", "دھنیا": "coriander", methi: "fenugreek", "میتھی": "fenugreek", "شکر قندی": "sweetpotato", podina: "mint", "پودینہ": "mint",
  aam: "mango", "آم": "mango", amrood: "guava", "امرود": "guava", kela: "banana", "کیلا": "banana", seb: "apple", "سیب": "apple",
  nashpati: "pear", "ناشپاتی": "pear", khubani: "apricot", "خوبانی": "apricot", aaru: "peach", "آڑو": "peach", aloocha: "plum", "آلو بخارا": "plum",
  angoor: "grapes", grape: "grapes", "انگور": "grapes", anar: "pomegranate", "انار": "pomegranate", zaitoon: "olive", "زیتون": "olive",
  badam: "almond", "بادام": "almond", akhrot: "walnut", "اخروٹ": "walnut", pista: "pistachio", "پستہ": "pistachio", jujube: "ber", "بیر": "ber",
  lokat: "loquat", "لوکاٹ": "loquat", lemon: "citrus", malta: "citrus", "مالٹا": "citrus",
  // names used in the Pakistan Bureau of Statistics crop tables (yield estimates)
  mattar: "peas", mong: "mung", mosambi: "citrus", orange: "citrus", grapefruit: "citrus", "musk melon": "melon",
  "r&m seed": "mustard", "rape and mustard": "mustard", sesamum: "sesame", "water melon": "watermelon",
  "bitter gourd": "bittergourd", "bottle gourd": "bottlegourd", castorseed: "castor", guarseed: "guar",
  "lady finger": "okra", "luffa gourd": "tori", soyabean: "soybean",
};

export function findCrop(name) {
  if (!name) return null;
  const k = String(name).trim().toLowerCase();
  if (CROP_BY_ID[k]) return CROP_BY_ID[k];
  if (ALIASES[k]) return CROP_BY_ID[ALIASES[k]];
  const byName = CROPS.find((c) => c.en.toLowerCase() === k || c.ur === k);
  if (byName) return byName;
  // longest alias inside the text wins ("sugar beet" before "beet", "پھول گوبھی" before "گوبھی")
  const hit = Object.keys(ALIASES).filter((a) => a.length > 2 && k.includes(a)).sort((a, b) => b.length - a.length)[0];
  return hit ? CROP_BY_ID[ALIASES[hit]] : null;
}

// Fields marked ESTIMATE, so the page can show "needs expert check" honestly.
export function estimatedParts(crop) {
  const out = [];
  if (crop.sowSrc === "ESTIMATE") out.push("sowing window");
  if (crop.stagesSrc === "ESTIMATE") out.push("stage lengths");
  if (crop.kcSrc === "ESTIMATE") out.push("water factor");
  if (crop.rootSrc === "ESTIMATE") out.push("root depth");
  if (crop.proxyOf) out.push(`values borrowed from ${crop.proxyOf}`);
  return out;
}
