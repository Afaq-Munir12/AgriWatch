// ============================================================
// AgriWatch crop calendar — sowing and harvest windows for every crop in
// cropTable.js, by region, at half-month resolution.
//
// Windows are written as "Nov1" (1–15 Nov) … "Nov2" (16–30 Nov).
// Every entry carries a source tag (CAL_SOURCES). Where no official table
// exists, the window is an AgriWatch estimate and is labelled as one.
// Harvest windows that are not given are worked out from the crop's growing
// days in cropTable.js (FAO-56 stage lengths) and labelled "from crop length".
// ============================================================

export const CAL_SOURCES = {
  AARI: "Ayub Agricultural Research Institute / Punjab Agriculture Department — variety sowing-time tables (aari.punjab.gov.pk, agripunjab.punjab.gov.pk)",
  PAD: "Punjab Agriculture Department advisories and production plans (as reported by APP / press, 2023–26)",
  SINDH: "Sindh Agriculture Department — district-wise sowing periods (agri.sindh.gov.pk/showing-period)",
  KP: "Khyber Pakhtunkhwa Agriculture Extension (Peshawar) and University of Agriculture Peshawar sowing-date studies",
  SUPARCO: "SUPARCO / Ministry of National Food Security — Pakistan Satellite Crop Monitoring bulletin (Apr 2025)",
  GIEWS: "FAO GIEWS country brief, Pakistan (2025–26)",
  FRUIT: "Fruit season reports: Dawn, TDAP and Balochistan agriculture officials (mango, citrus, dates, apple, grapes, cherry)",
  CROPLEN: "Worked out from the crop's growing days (FAO-56 stage lengths in the crop table)",
  ESTIMATE: "AgriWatch estimate from common practice — check with your local agriculture office",
};

export const REGIONS = [
  { id: "punjab", en: "Punjab & Islamabad", ur: "پنجاب و اسلام آباد" },
  { id: "sindh", en: "Sindh", ur: "سندھ" },
  { id: "kp", en: "Khyber Pakhtunkhwa (plains)", ur: "خیبر پختونخوا (میدانی)" },
  { id: "balochistan", en: "Balochistan", ur: "بلوچستان" },
  { id: "hills", en: "Hills (GB, AJK, upper KP)", ur: "پہاڑی علاقے (گلگت، آزاد کشمیر، بالائی کے پی)" },
];

export function regionOfProvince(province = "") {
  const p = String(province).toLowerCase();
  if (p.includes("sindh")) return "sindh";
  if (p.includes("khyber") || p.includes("kp") || p.includes("fata")) return "kp";
  if (p.includes("baloch")) return "balochistan";
  if (p.includes("gilgit") || p.includes("kashmir") || p.includes("ajk")) return "hills";
  return "punjab";
}

const N = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
/** "Nov1" → 21 (half-months 1…24) */
export function half(s) {
  const m = N[s.slice(0, 3)];
  const h = Number(s.slice(3) || 1);
  return (m - 1) * 2 + h;
}
const T = (en, ur) => ({ en, ur });
// a window: from / to half-month, optional label
const w = (from, to, label) => ({ from: half(from), to: half(to), label });

// ---- per-crop data ------------------------------------------------------
// def: Indus plains default. Region keys override it. kind: "sow" | "plant" | "nursery" | "transplant".
export const CALENDAR = {
  wheat: {
    def: { sow: [w("Nov1", "Nov2")], harvest: [w("Apr1", "May1")], src: "AARI", hsrc: "GIEWS", lateNote: T("After 20 November yield drops about 1% a day.", "20 نومبر کے بعد پیداوار روزانہ تقریباً 1٪ کم ہوتی ہے۔") },
    punjab: { sow: [w("Nov1", "Nov2", T("Irrigated: 1–20 Nov (late up to 10 Dec)", "نہری: 1 تا 20 نومبر (دیر سے 10 دسمبر تک)")), w("Oct2", "Nov1", T("Barani: 15 Oct – 15 Nov", "بارانی: 15 اکتوبر تا 15 نومبر"))], harvest: [w("Apr1", "May1")], src: "AARI", hsrc: "SUPARCO" },
    sindh: { sow: [w("Nov1", "Nov2", T("South Sindh: 1–20 Nov", "زیریں سندھ: 1 تا 20 نومبر")), w("Nov1", "Dec2", T("North Sindh: 7 Nov – 30 Dec", "بالائی سندھ: 7 نومبر تا 30 دسمبر"))], harvest: [w("Mar1", "Mar2", T("South", "زیریں")), w("Apr1", "May2", T("North", "بالائی"))], src: "SINDH", hsrc: "SINDH" },
    kp: { sow: [w("Oct2", "Nov2", T("25 Oct – end of Nov", "25 اکتوبر تا نومبر کے آخر تک"))], harvest: [w("May1", "Jun1")], src: "KP", hsrc: "ESTIMATE" },
    hills: { sow: [w("Oct1", "Oct2")], harvest: [w("Jun1", "Jul2")], src: "ESTIMATE", hsrc: "ESTIMATE" },
  },
  rice: {
    def: { nursery: [w("May2", "Jun2")], transplant: [w("Jun2", "Jul2")], harvest: [w("Oct1", "Nov2")], src: "AARI", hsrc: "ESTIMATE" },
    punjab: { nursery: [w("May2", "Jun1", T("Coarse: 20 May – 7 Jun", "موٹا چاول: 20 مئی تا 7 جون")), w("Jun1", "Jun2", T("Basmati: 1–20 Jun", "باسمتی: 1 تا 20 جون"))], transplant: [w("Jun2", "Jul2")], harvest: [w("Oct1", "Nov2")], src: "AARI", hsrc: "ESTIMATE" },
    sindh: { sow: [w("Apr2", "May1", T("South (Hyderabad, Badin, Thatta): 15 Apr – 15 May", "زیریں سندھ: 15 اپریل تا 15 مئی")), w("Jun2", "Jul1", T("North (Larkana, Jacobabad, Dadu): 15 Jun – 15 Jul", "بالائی سندھ: 15 جون تا 15 جولائی"))], harvest: [w("Sep1", "Oct2", T("South", "زیریں")), w("Nov1", "Nov2", T("North", "بالائی"))], src: "SINDH", hsrc: "SINDH" },
  },
  cotton: {
    def: { sow: [w("Apr1", "May2")], harvest: [w("Sep1", "Nov2")], src: "AARI", hsrc: "ESTIMATE", lateNote: T("Late-sown cotton yields less; finish by the end of May.", "دیر سے بوئی گئی کپاس کم پیداوار دیتی ہے؛ مئی کے آخر تک کاشت مکمل کریں۔") },
    punjab: { sow: [w("Apr1", "May2", T("1 Apr – 31 May (early cotton by 31 Mar in suitable districts)", "1 اپریل تا 31 مئی (موزوں اضلاع میں اگیتی کپاس 31 مارچ تک)"))], harvest: [w("Sep1", "Nov2")], src: "AARI", hsrc: "ESTIMATE" },
    sindh: { sow: [w("Mar2", "Apr1", T("Badin, Thatta: 15 Mar – 15 Apr", "بدین، ٹھٹھہ: 15 مارچ تا 15 اپریل")), w("May2", "Jun1", T("Sanghar, Nawabshah: 15 May – 15 Jun", "سانگھڑ، نواب شاہ: 15 مئی تا 15 جون")), w("Jun1", "Jul1", T("Sukkur, Ghotki, Khairpur, Dadu: June", "سکھر، گھوٹکی، خیرپور، دادو: جون"))], harvest: [w("Sep2", "Oct2", T("South", "زیریں")), w("Oct2", "Dec1", T("Middle & north", "وسطی و بالائی"))], src: "SINDH", hsrc: "SINDH" },
  },
  sugarcane: {
    def: { plant: [w("Feb2", "Mar2", T("Spring", "بہاریہ")), w("Sep1", "Oct1", T("Autumn", "ستمبر کاشت"))], harvest: [w("Nov2", "Mar1")], src: "AARI", hsrc: "ESTIMATE" },
    sindh: { plant: [w("Feb1", "Mar2", T("Spring: 10 Feb – 30 Mar", "بہاریہ: 10 فروری تا 30 مارچ")), w("Aug2", "Oct2", T("Autumn: Sep – Oct", "خزاں: ستمبر تا اکتوبر"))], harvest: [w("Dec1", "Feb2")], src: "SINDH", hsrc: "SINDH" },
  },
  maize: {
    def: { sow: [w("Jan2", "Feb2", T("Spring: 15 Jan – end Feb", "بہاریہ: 15 جنوری تا فروری کے آخر")), w("Jul2", "Aug1", T("Autumn: 15 Jul – 15 Aug", "خریف: 15 جولائی تا 15 اگست"))], harvest: [w("Jun1", "Jul2", T("Spring crop", "بہاریہ فصل")), w("Oct2", "Nov2", T("Autumn crop", "خریف فصل"))], src: "AARI", hsrc: "SUPARCO" },
    kp: { sow: [w("May2", "Jun1", T("25 May – 15 Jun", "25 مئی تا 15 جون"))], harvest: [w("Sep1", "Oct1")], src: "KP", hsrc: "ESTIMATE" },
    hills: { sow: [w("May1", "Jun1")], harvest: [w("Sep1", "Oct2")], src: "ESTIMATE", hsrc: "ESTIMATE" },
  },
  sorghum: { def: { sow: [w("Jun1", "Jul2")], harvest: [w("Oct1", "Nov1")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  millet: { def: { sow: [w("Jun2", "Jul2")], harvest: [w("Sep2", "Oct2")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  gram: {
    def: { sow: [w("Oct1", "Nov1")], harvest: [w("Apr1", "Apr2")], src: "PAD", hsrc: "PAD" },
    punjab: { sow: [w("Sep2", "Nov1", T("By zone: 25 Sep (Attock, Chakwal) to 15 Nov (south)", "زون کے مطابق: 25 ستمبر (اٹک، چکوال) سے 15 نومبر (جنوب)"))], harvest: [w("Apr1", "Apr2")], src: "PAD", hsrc: "PAD" },
    sindh: { sow: [w("Oct2", "Nov2")], harvest: [w("Mar2", "Apr1")], src: "SINDH", hsrc: "SINDH" },
  },
  mustard: { def: { sow: [w("Oct1", "Oct2")], harvest: [w("Mar1", "Apr1")], src: "AARI", hsrc: "ESTIMATE" } },
  canola: { def: { sow: [w("Sep2", "Oct2")], harvest: [w("Mar1", "Apr1")], src: "AARI", hsrc: "ESTIMATE" } },
  potato: {
    def: { plant: [w("Sep2", "Oct2", T("Autumn crop", "خزاں کی فصل")), w("Jan1", "Jan2", T("Spring crop", "بہار کی فصل"))], harvest: [w("Jan1", "Feb2"), w("Apr2", "May1")], src: "ESTIMATE", hsrc: "ESTIMATE" },
    hills: { plant: [w("Mar1", "Apr2")], harvest: [w("Aug1", "Sep2")], src: "ESTIMATE", hsrc: "ESTIMATE" },
  },
  onion: { def: { nursery: [w("Oct2", "Nov2")], transplant: [w("Dec1", "Jan2")], harvest: [w("Apr1", "May2")], src: "AARI", hsrc: "ESTIMATE" } },
  berseem: { def: { sow: [w("Oct1", "Nov1")], harvest: [w("Dec1", "Apr2", T("Cuttings every 4–6 weeks", "ہر 4 سے 6 ہفتے کٹائی"))], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  barley: {
    def: { sow: [w("Oct2", "Nov2")], harvest: [w("Mar2", "Apr2")], src: "ESTIMATE", hsrc: "ESTIMATE" },
    sindh: { sow: [w("Oct2", "Nov1", T("South: 15 Oct – 15 Nov", "زیریں: 15 اکتوبر تا 15 نومبر")), w("Nov1", "Nov2", T("North: November", "بالائی: نومبر"))], harvest: [w("Feb2", "Apr2")], src: "SINDH", hsrc: "SINDH" },
  },
  oats: { def: { sow: [w("Oct1", "Nov2")], harvest: [w("Jan1", "Mar2", T("Green fodder cuttings", "سبز چارے کی کٹائی"))], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  lentil: { def: { sow: [w("Oct2", "Nov1")], harvest: [w("Mar2", "Apr2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  mung: {
    def: { sow: [w("Mar2", "Mar2", T("Spring: 15–30 Mar", "بہاریہ: 15 تا 30 مارچ")), w("Jul1", "Jul2", T("Irrigated: July (barani: 20 Jun – 10 Jul)", "نہری: جولائی (بارانی: 20 جون تا 10 جولائی)"))], harvest: [w("Jun1", "Jun2"), w("Sep2", "Oct2")], src: "PAD", hsrc: "CROPLEN" },
  },
  mash: { def: { sow: [w("Jul1", "Aug1")], harvest: [w("Oct1", "Nov1")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  cowpea: { def: { sow: [w("Jun1", "Jul2")], harvest: [w("Sep2", "Oct2")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  peas: { def: { sow: [w("Sep2", "Oct1", T("Early: last week Sep – 1st week Oct", "اگیتی: ستمبر کا آخری ہفتہ تا اکتوبر کا پہلا ہفتہ")), w("Oct2", "Nov1", T("Late: last week Oct – 1st week Nov", "پچھیتی: اکتوبر کا آخری ہفتہ تا نومبر کا پہلا ہفتہ"))], harvest: [w("Dec1", "Feb2", T("Green pods", "سبز پھلیاں"))], src: "AARI", hsrc: "ESTIMATE" } },
  guar: { def: { sow: [w("Jun2", "Jul2")], harvest: [w("Oct1", "Nov1")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  soybean: {
    def: { sow: [w("Feb1", "Mar1", T("Spring", "بہاریہ")), w("Jun2", "Jul1", T("Kharif", "خریف"))], harvest: [w("Jun1", "Jul1"), w("Oct2", "Nov2")], src: "SINDH", hsrc: "CROPLEN" },
  },
  sunflower: {
    def: { sow: [w("Jan1", "Feb1", T("Spring: Jan (north Punjab to 15 Feb)", "بہاریہ: جنوری (شمالی پنجاب 15 فروری تک)"))], harvest: [w("May1", "Jun1")], src: "PAD", hsrc: "CROPLEN" },
    sindh: { sow: [w("Feb1", "Feb2", T("Spring: February", "بہاریہ: فروری")), w("Aug1", "Aug2", T("Autumn: August", "خزاں: اگست"))], harvest: [w("May2", "Jun2"), w("Nov2", "Dec2")], src: "SINDH", hsrc: "CROPLEN" },
  },
  sesame: { def: { sow: [w("May1", "Jun1")], harvest: [w("Sep1", "Oct1")], src: "AARI", hsrc: "CROPLEN" } },
  groundnut: { def: { sow: [w("Apr1", "May2")], harvest: [w("Sep2", "Oct2")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  safflower: { def: { sow: [w("Oct1", "Nov1")], harvest: [w("Apr1", "May1")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  linseed: { def: { sow: [w("Oct2", "Nov1")], harvest: [w("Apr1", "May1")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  castor: { def: { sow: [w("Mar1", "Apr2")], harvest: [w("Sep1", "Nov2", T("Picked in rounds", "کئی چنائیوں میں"))], src: "ESTIMATE", hsrc: "CROPLEN" } },
  sugarbeet: { def: { sow: [w("Oct1", "Nov1")], harvest: [w("Apr1", "May2")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  tobacco: { def: { transplant: [w("Feb1", "Mar2")], harvest: [w("May1", "Jul1")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  turmeric: { def: { plant: [w("Mar2", "Mar2", T("Last fortnight of March", "مارچ کا آخری پندرھواڑہ"))], harvest: [w("Dec1", "Jan2")], src: "AARI", hsrc: "CROPLEN" } },
  lucerne: { perennial: true, def: { sow: [w("Oct1", "Nov1")], harvest: [w("Feb1", "Nov2", T("Cut every 4–5 weeks", "ہر 4 سے 5 ہفتے کٹائی"))], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  sudangrass: { def: { sow: [w("Mar1", "Jul1")], harvest: [w("May1", "Oct2", T("Several cuttings", "کئی کٹائیاں"))], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  tomato: { def: { nursery: [w("Oct2", "Oct2", T("Nursery late Oct → transplant late Nov", "پنیری اکتوبر کے آخر میں → نومبر کے آخر میں منتقلی")), w("Nov1", "Nov2", T("Nursery mid-Nov → transplant 1–7 Feb", "پنیری وسط نومبر → 1 تا 7 فروری منتقلی"))], transplant: [w("Nov2", "Nov2"), w("Feb1", "Feb1")], harvest: [w("Mar1", "May2")], src: "AARI", hsrc: "ESTIMATE" } },
  chillies: { def: { nursery: [w("Oct2", "Nov2")], transplant: [w("Feb1", "Feb2")], harvest: [w("May1", "Oct2", T("Green then red picking", "پہلے سبز پھر سرخ چنائی"))], src: "AARI", hsrc: "ESTIMATE" } },
  brinjal: { def: { nursery: [w("Feb2", "Feb2"), w("Jun2", "Jun2")], transplant: [w("Apr1", "Apr2"), w("Jul1", "Aug2")], harvest: [w("Jun1", "Aug2"), w("Sep2", "Dec1")], src: "AARI", hsrc: "ESTIMATE" } },
  okra: { def: { sow: [w("Feb1", "Mar2", T("1st crop", "پہلی فصل")), w("Jun1", "Jul2", T("2nd crop", "دوسری فصل"))], harvest: [w("Apr2", "Jul1"), w("Aug1", "Oct1")], src: "AARI", hsrc: "ESTIMATE" } },
  cucumber: { def: { sow: [w("Feb1", "Mar2", T("1st crop", "پہلی فصل")), w("Jul1", "Jul2", T("2nd crop", "دوسری فصل"))], harvest: [w("Apr2", "Jun1"), w("Sep1", "Oct1")], src: "AARI", hsrc: "CROPLEN" } },
  pumpkin: { def: { sow: [w("Feb1", "Mar2")], harvest: [w("May1", "Jun2")], src: "PAD", hsrc: "CROPLEN" } },
  bottlegourd: { def: { sow: [w("Feb1", "Mar2"), w("Jun1", "Jul2")], harvest: [w("Apr2", "Jun2"), w("Aug2", "Oct2")], src: "PAD", hsrc: "ESTIMATE" } },
  bittergourd: { def: { sow: [w("Feb2", "Apr2"), w("Jun1", "Jul2")], harvest: [w("May1", "Jul1"), w("Aug2", "Oct2")], src: "AARI", hsrc: "ESTIMATE" } },
  tinda: { def: { sow: [w("Mar1", "Apr2", T("Early crop", "اگیتی فصل")), w("Jun2", "Jul1", T("Late crop: mid-Jun – mid-Jul", "پچھیتی: وسط جون تا وسط جولائی"))], harvest: [w("May1", "Jun2"), w("Aug2", "Oct1")], src: "AARI", hsrc: "ESTIMATE" } },
  tori: { def: { sow: [w("Feb1", "Mar2"), w("Jun1", "Jul2")], harvest: [w("Apr2", "Jun2"), w("Aug2", "Oct2")], src: "PAD", hsrc: "ESTIMATE" } },
  melon: { def: { sow: [w("Feb1", "Mar2")], harvest: [w("May1", "Jul1")], src: "AARI", hsrc: "ESTIMATE" } },
  watermelon: { def: { sow: [w("Feb1", "Mar2")], harvest: [w("May1", "Jun2")], src: "AARI", hsrc: "CROPLEN" } },
  cauliflower: { def: { nursery: [w("Aug1", "Sep2")], transplant: [w("Sep1", "Oct2")], harvest: [w("Nov1", "Feb2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  cabbage: { def: { nursery: [w("Sep1", "Oct1")], transplant: [w("Oct1", "Nov1")], harvest: [w("Dec2", "Mar1")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  carrot: { def: { sow: [w("Sep1", "Oct2")], harvest: [w("Dec1", "Feb2")], src: "AARI", hsrc: "CROPLEN" } },
  radish: { def: { sow: [w("Jul1", "Aug2", T("40-day type: Jul–Aug", "40 دن والی: جولائی تا اگست")), w("Sep1", "Nov2", T("Winter types: Sep–Nov", "سردیوں والی: ستمبر تا نومبر"))], harvest: [w("Aug2", "Sep2"), w("Oct2", "Jan2")], src: "AARI", hsrc: "CROPLEN" } },
  turnip: { def: { sow: [w("Sep1", "Oct2")], harvest: [w("Nov2", "Jan2")], src: "AARI", hsrc: "CROPLEN" } },
  spinach: { def: { sow: [w("Jul1", "Aug2", T("Desi palak: Jul–Aug", "دیسی پالک: جولائی تا اگست")), w("Sep1", "Oct2", T("Winter sowing: Sep–Oct", "سردیوں کی کاشت: ستمبر تا اکتوبر"))], harvest: [w("Sep1", "Mar1", T("Cut many times", "کئی بار کٹائی"))], src: "AARI", hsrc: "ESTIMATE" } },
  lettuce: { def: { sow: [w("Oct1", "Nov2")], harvest: [w("Dec2", "Feb2")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  garlic: { def: { plant: [w("Oct1", "Oct1", T("1st half of October", "اکتوبر کا پہلا نصف"))], harvest: [w("Apr1", "May1")], src: "AARI", hsrc: "CROPLEN" } },
  coriander: { def: { sow: [w("Sep1", "Oct2")], harvest: [w("Nov1", "Feb2", T("Leaves; seed in Apr", "پتے؛ بیج اپریل میں"))], src: "AARI", hsrc: "ESTIMATE" } },
  fenugreek: { def: { sow: [w("Oct1", "Oct2")], harvest: [w("Dec1", "Feb2")], src: "AARI", hsrc: "CROPLEN" } },
  sweetpotato: { def: { plant: [w("Apr1", "May2")], harvest: [w("Sep1", "Oct2")], src: "ESTIMATE", hsrc: "CROPLEN" } },
  strawberry: { def: { plant: [w("Sep2", "Oct2")], harvest: [w("Feb1", "Apr2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  mint: { perennial: true, def: { plant: [w("Feb1", "Mar2")], harvest: [w("Apr1", "Oct2", T("Cut regularly", "باقاعدگی سے کٹائی"))], src: "ESTIMATE", hsrc: "ESTIMATE" } },

  // ---- fruit trees: picking season; planting in the dormant or monsoon window ----
  citrus: { perennial: true, def: { plant: [w("Feb1", "Mar2"), w("Aug2", "Sep2")], harvest: [w("Nov1", "Mar2", T("Kinnow peaks Dec–Feb", "کینو کا عروج دسمبر تا فروری"))], src: "ESTIMATE", hsrc: "FRUIT" } },
  dates: { perennial: true, def: { plant: [w("Feb2", "Mar2")], harvest: [w("Jul1", "Sep2")], src: "ESTIMATE", hsrc: "FRUIT" } },
  mango: { perennial: true, def: { plant: [w("Feb2", "Mar2"), w("Aug1", "Sep1")], harvest: [w("May2", "Sep1", T("Sindh from late May, Punjab Jun–Aug", "سندھ مئی کے آخر سے، پنجاب جون تا اگست"))], src: "ESTIMATE", hsrc: "FRUIT" } },
  guava: { perennial: true, def: { plant: [w("Feb2", "Mar2"), w("Aug1", "Sep1")], harvest: [w("Aug1", "Sep2", T("Rainy-season crop", "برسات کی فصل")), w("Nov1", "Feb1", T("Winter crop (best)", "سردیوں کی فصل (بہترین)"))], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  banana: { perennial: true, def: { plant: [w("Feb2", "Mar2"), w("Aug1", "Sep1")], harvest: [w("Jan1", "Dec2", T("All year, peak in winter", "سارا سال، سردیوں میں زیادہ"))], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  apple: { perennial: true, def: { plant: [w("Dec2", "Feb2", T("While trees are bare", "جب درخت بے پتے ہوں"))], harvest: [w("Jul1", "Nov1", T("Early to late varieties", "اگیتی سے پچھیتی اقسام"))], src: "ESTIMATE", hsrc: "FRUIT" } },
  pear: { perennial: true, def: { plant: [w("Dec2", "Feb2")], harvest: [w("Jul1", "Sep2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  cherry: { perennial: true, def: { plant: [w("Dec2", "Feb2")], harvest: [w("May1", "Jul1")], src: "ESTIMATE", hsrc: "FRUIT" } },
  apricot: { perennial: true, def: { plant: [w("Dec2", "Feb2")], harvest: [w("May2", "Jul2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  peach: { perennial: true, def: { plant: [w("Dec2", "Feb2")], harvest: [w("May2", "Aug1")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  plum: { perennial: true, def: { plant: [w("Dec2", "Feb2")], harvest: [w("Jun1", "Aug1")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  grapes: { perennial: true, def: { plant: [w("Jan1", "Feb2")], harvest: [w("Jun1", "Sep2")], src: "ESTIMATE", hsrc: "FRUIT" } },
  pomegranate: { perennial: true, def: { plant: [w("Jan2", "Mar1")], harvest: [w("Sep1", "Nov2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  olive: { perennial: true, def: { plant: [w("Feb1", "Mar2"), w("Aug2", "Sep2")], harvest: [w("Sep2", "Nov2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  almond: { perennial: true, def: { plant: [w("Dec2", "Feb1")], harvest: [w("Aug1", "Sep2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  walnut: { perennial: true, def: { plant: [w("Dec2", "Feb1")], harvest: [w("Sep1", "Oct2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  pistachio: { perennial: true, def: { plant: [w("Dec2", "Feb1")], harvest: [w("Aug2", "Sep2")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  ber: { perennial: true, def: { plant: [w("Feb2", "Mar2"), w("Jul2", "Aug2")], harvest: [w("Jan1", "Apr1")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
  loquat: { perennial: true, def: { plant: [w("Feb1", "Mar1"), w("Aug2", "Sep2")], harvest: [w("Mar2", "May1")], src: "ESTIMATE", hsrc: "ESTIMATE" } },
};

export const ACTIVITY = {
  sow: T("Sow", "بوائی"),
  plant: T("Plant", "لگائیں"),
  nursery: T("Nursery", "پنیری"),
  transplant: T("Transplant", "منتقلی"),
  harvest: T("Harvest", "کٹائی / چنائی"),
};

/** The calendar for one crop in one region (falls back to the plains default). */
export function cropCalendar(id, region) {
  const c = CALENDAR[id];
  if (!c) return null;
  const r = c[region];
  return { ...(r || c.def), perennial: Boolean(c.perennial), regional: Boolean(r), lateNote: r?.lateNote || c.def.lateNote };
}

// ---- time helpers ----
/** today as a half-month index 1…24 */
export function halfOf(date = new Date()) {
  return date.getMonth() * 2 + (date.getDate() <= 15 ? 1 : 2);
}
/** is half h inside a window that may wrap the year end (e.g. Nov2 → Mar1)? */
export function inWin(h, win) {
  return win.from <= win.to ? h >= win.from && h <= win.to : h >= win.from || h <= win.to;
}
/** halves from h forward to the start of the window (0 if inside) */
export function halvesUntil(h, win) {
  if (inWin(h, win)) return 0;
  return (win.from - h + 24) % 24;
}
/** halves since the window ended (0 if inside) */
export function halvesSince(h, win) {
  if (inWin(h, win)) return 0;
  return (h - win.to + 24) % 24;
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_UR = ["جنوری", "فروری", "مارچ", "اپریل", "مئی", "جون", "جولائی", "اگست", "ستمبر", "اکتوبر", "نومبر", "دسمبر"];
export function halfLabel(hv, lang, edge = "start") {
  const m = Math.ceil(hv / 2) - 1;
  const first = hv % 2 === 1;
  const day = edge === "start" ? (first ? 1 : 16) : (first ? 15 : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m]);
  return lang === "ur" ? `${day} ${MONTHS_UR[m]}` : `${day} ${MONTHS_EN[m]}`;
}
export function winLabel(win, lang) {
  return `${halfLabel(win.from, lang, "start")} – ${halfLabel(win.to, lang, "end")}`;
}
export const MONTH_SHORT = { en: MONTHS_EN, ur: MONTHS_UR };
