// ============================================================
// AgriWatch — plain-language layer for farmers and the public.
//
// The models speak in SPI, probabilities and vegetation indices. Farmers and
// residents need three things instead: what is happening, how sure we are,
// and what to do. Every function here turns one technical reading into a
// short sentence in English and Urdu. Admin screens keep the raw numbers.
//
// Nothing here changes a forecast: it only re-words it. Thresholds are the
// same ones the models and the WMO drought scale already use.
// ============================================================
import { CROP_BY_ID, findCrop } from "../crops/cropTable";

const T = (en, ur) => ({ en, ur });
export const say = (text, lang) => (text ? (lang === "ur" ? text.ur : text.en) : "");

// Traffic-light tones used by every simple card.
export const TONE = {
  good: { color: "#2f8f2f", bg: "#eaf5e6" },
  watch: { color: "#b98900", bg: "#fff6d8" },
  warn: { color: "#d4661c", bg: "#ffeedd" },
  bad: { color: "#c0392b", bg: "#fde8e4" },
  info: { color: "#2a74b5", bg: "#e6f0fa" },
  none: { color: "#7b857d", bg: "#f0f1ec" },
};

// ---------- small helpers ----------
const fin = (v) => v != null && Number.isFinite(Number(v));

export function monthName(iso, lang, withYear = false) {
  if (!iso) return "";
  const d = new Date(`${String(iso).slice(0, 7)}-01T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(lang === "ur" ? "ur-PK" : "en-GB", { month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}

export function dayName(iso, lang) {
  if (!iso) return "";
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(lang === "ur" ? "ur-PK" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** A probability as words a farmer can use: "low (about 1 in 50)". */
export function chanceWords(p) {
  if (!fin(p)) return T("not known", "معلوم نہیں");
  const v = Math.max(0, Math.min(1, Number(p)));
  const word = v < 0.05 ? T("very low", "بہت کم") : v < 0.2 ? T("low", "کم") : v < 0.4 ? T("possible", "ممکن") : v < 0.6 ? T("likely", "زیادہ") : T("very likely", "بہت زیادہ");
  let odds;
  if (v < 0.05) odds = T("less than 1 in 20", "20 میں سے 1 سے بھی کم");
  else if (v < 0.15) {
    const n = Math.max(2, Math.round(1 / v));
    odds = T(`about 1 in ${n}`, `تقریباً ${n} میں سے 1`);
  } else {
    const n = Math.max(1, Math.min(10, Math.round(v * 10)));
    odds = T(`about ${n} in 10`, `تقریباً 10 میں سے ${n}`);
  }
  return { en: `${word.en} (${odds.en})`, ur: `${word.ur} (${odds.ur})`, word, odds };
}

/** "about 3/4 of the usual", "about 4 times the usual" from a percent of normal. */
export function usualWords(pct) {
  if (!fin(pct)) return null;
  const v = Number(pct);
  // phrases are completed with "rain" / "بارش"
  if (v >= 150) {
    const x = Math.round((v / 100) * 2) / 2;
    return T(`about ${x} times the usual`, `معمول سے تقریباً ${x} گنا زیادہ`);
  }
  if (v >= 115) return T("a little more than the usual", "معمول سے کچھ زیادہ");
  if (v >= 85) return T("about the usual", "تقریباً معمول جتنی");
  if (v >= 62) return T("about three-quarters of the usual", "معمول کی تقریباً تین چوتھائی");
  if (v >= 37) return T("about half the usual", "معمول کی تقریباً آدھی");
  if (v >= 12) return T("about a quarter of the usual", "معمول کی تقریباً چوتھائی");
  return T("almost none of the usual", "نہ ہونے کے برابر");
}

// ---------- 1. the forecast month's rain (rainfall-drought forecast) ----------
// The forecast for a month is issued at the start of that month, so it is "this month" for most of it.
// Sentences name the month ("in December") so they stay right whatever the date.
// en/ur: "December" or "this month"; inEn/inUr: "in December" / "دسمبر میں" or "this month" / "اس مہینے"
const monthOf = (iso) => (iso
  ? { en: monthName(iso, "en"), ur: monthName(iso, "ur"), inEn: `in ${monthName(iso, "en")}`, inUr: `${monthName(iso, "ur")} میں` }
  : { en: "this month", ur: "یہ مہینہ", inEn: "this month", inUr: "اس مہینے" });
export function nextMonthRain(row) {
  if (!row) return null;
  const g = Number(row.warning_group) || 0;
  const review = Boolean(row.warning_spi_review_required);
  const chance = chanceWords(row.p_drought);
  const month = row.target_date;
  if (g >= 2 && !review) {
    return { level: 3, tone: "bad", month, chance,
      title: T("A very dry month is likely", "بہت خشک مہینے کا امکان ہے"),
      short: T("Very dry month likely", "بہت خشک مہینہ متوقع"),
      detail: T(`Chance of a dry month: ${chance.en}.`, `خشک مہینے کا امکان: ${chance.ur}۔`) };
  }
  if (g >= 1 && !review) {
    return { level: 2, tone: "warn", month, chance,
      title: T("A drier month than usual is likely", "معمول سے زیادہ خشک مہینے کا امکان ہے"),
      short: T("Dry month likely", "خشک مہینہ متوقع"),
      detail: T(`Chance of a dry month: ${chance.en}.`, `خشک مہینے کا امکان: ${chance.ur}۔`) };
  }
  if (g >= 1) {
    // warning raised, but the most likely rain is still near normal
    return { level: 1, tone: "watch", month, chance,
      title: T("A dry month is possible — be prepared, not alarmed", "خشک مہینہ ممکن ہے — تیار رہیں، پریشان نہ ہوں"),
      short: T("Dry month possible", "خشک مہینہ ممکن"),
      detail: T(`Most likely the rain will be close to normal, but the chance of a dry month (${chance.odds.en}) is higher than usual.`, `زیادہ امکان یہی ہے کہ بارش معمول کے قریب ہو، مگر خشک مہینے کا امکان (${chance.odds.ur}) معمول سے زیادہ ہے۔`) };
  }
  const p = Number(row.p_drought) || 0;
  return { level: 0, tone: "good", month, chance,
    title: T("Normal rain expected", "معمول کے مطابق بارش متوقع"),
    short: T("Normal rain expected", "معمول کی بارش"),
    detail: p < 0.2
      ? T(`Chance of a dry month is ${chance.en}.`, `خشک مہینے کا امکان ${chance.ur} ہے۔`)
      : T(`Most likely normal, but there is some chance of a dry month (${chance.odds.en}).`, `زیادہ امکان معمول کا ہے، مگر خشک مہینے کا کچھ امکان بھی ہے (${chance.odds.ur})۔`) };
}

// ---------- 2. rain in the last 30 days ----------
const RAIN30 = {
  "much below": { tone: "bad", dry: 2, t: T("Much less rain than usual", "معمول سے بہت کم بارش") },
  below: { tone: "warn", dry: 1, t: T("Less rain than usual", "معمول سے کم بارش") },
  "near normal": { tone: "good", dry: 0, t: T("About normal rain", "تقریباً معمول کی بارش") },
  above: { tone: "info", dry: -1, t: T("More rain than usual", "معمول سے زیادہ بارش") },
  "much above": { tone: "info", dry: -2, t: T("Much more rain than usual", "معمول سے بہت زیادہ بارش") },
  "dry season": { tone: "none", dry: 0, t: T("Dry season — little rain is normal now", "خشک موسم — ابھی کم بارش معمول ہے") },
};
export function recentRain(r) {
  if (!r) return null;
  const c = RAIN30[r.category] || RAIN30["near normal"];
  const mm = fin(r.rain_mm) ? Math.round(Number(r.rain_mm)) : null;
  const normal = fin(r.normal_mm) ? Math.round(Number(r.normal_mm)) : null;
  const detail = mm == null ? null : r.category === "dry season"
    ? T(`${mm} mm fell in 30 days (usually about ${normal} mm).`, `30 دن میں ${mm} ملی میٹر بارش (عام طور پر تقریباً ${normal} ملی میٹر)۔`)
    : T(`${mm} mm fell in 30 days — usually about ${normal} mm.`, `30 دن میں ${mm} ملی میٹر بارش ہوئی — عام طور پر تقریباً ${normal} ملی میٹر۔`);
  return { tone: c.tone, dry: c.dry, title: c.t, detail, asOf: r.as_of_date, category: r.category };
}

// ---------- 3. the last six months (observed drought) ----------
const NOW = {
  wet: { level: 0, tone: "info", t: T("Wetter than usual", "معمول سے زیادہ گیلا") },
  normal: { level: 0, tone: "good", t: T("Normal — no drought", "معمول کے مطابق — خشک سالی نہیں") },
  mild: { level: 1, tone: "watch", t: T("A little drier than usual", "معمول سے کچھ زیادہ خشک") },
  moderate: { level: 2, tone: "warn", t: T("Dry spell — drier than usual", "خشک دور — معمول سے زیادہ خشک") },
  severe: { level: 3, tone: "bad", t: T("Much drier than usual", "معمول سے بہت زیادہ خشک") },
  extreme: { level: 3, tone: "bad", t: T("Extremely dry", "انتہائی خشک") },
};
export function lastMonths(d) {
  if (!d) return null;
  if (d.assessed === false || !NOW[d.category]) {
    return { level: null, tone: "none", title: T("Not checked this season", "اس موسم میں جانچ نہیں ہوئی"),
      detail: T("This area normally gets almost no rain in these months.", "اس علاقے میں ان مہینوں میں عام طور پر تقریباً بارش نہیں ہوتی۔") };
  }
  const c = NOW[d.category];
  const u = usualWords(d.pct_6m);
  return { level: c.level, tone: c.tone, title: c.t, month: d.month,
    detail: u ? T(`The last 6 months brought ${u.en} rain.`, `پچھلے 6 مہینوں میں ${u.ur} بارش ہوئی۔`) : null };
}

// ---------- 4. crops (satellite health + crop-stress forecast) ----------
const HEALTH = {
  healthy: { level: 0, tone: "good", t: T("Crops look healthy", "فصلیں صحت مند نظر آتی ہیں") },
  mild: { level: 1, tone: "watch", t: T("Crops show a little stress", "فصلوں پر تھوڑا دباؤ") },
  moderate: { level: 2, tone: "warn", t: T("Crops are under stress", "فصلیں دباؤ میں ہیں") },
  severe: { level: 3, tone: "bad", t: T("Crops are under heavy stress", "فصلوں پر شدید دباؤ") },
  extreme: { level: 3, tone: "bad", t: T("Crops are under very heavy stress", "فصلوں پر بہت شدید دباؤ") },
};
const CROP_RISK = {
  low: { level: 0, t: T("low", "کم") },
  medium: { level: 1, t: T("medium", "درمیانہ") },
  high: { level: 2, t: T("high", "زیادہ") },
};
export function cropsNow(health, crop) {
  if (!health && !crop) return null;
  const h = health ? HEALTH[health.category] || HEALTH.healthy : null;
  const r = crop ? CROP_RISK[crop.risk_level] || CROP_RISK.low : null;
  const level = Math.max(h?.level ?? 0, r ? r.level + (r.level ? 1 : 0) : 0);
  const tone = level >= 3 ? "bad" : level === 2 ? "warn" : level === 1 ? "watch" : "good";
  const title = h ? h.t : r.level ? T("Crops may come under stress", "فصلیں دباؤ میں آ سکتی ہیں") : T("No crop stress expected", "فصلوں پر دباؤ متوقع نہیں");
  const parts = [];
  if (h) parts.push(T(`Satellite check from ${monthName(health.month, "en")}.`, `${monthName(health.month, "ur")} کی سیٹلائٹ جانچ۔`));
  if (r) { const m = monthOf(crop.target_month); parts.push(T(`Risk of crop stress ${m.inEn}: ${r.t.en}.`, `${m.inUr} فصل پر دباؤ کا خطرہ: ${r.t.ur}۔`)); }
  return { level, tone, title, detail: { en: parts.map((x) => x.en).join(" "), ur: parts.map((x) => x.ur).join(" ") }, riskLevel: r?.level ?? null };
}

// ---------- the overall picture ----------
// 0 all clear · 1 be careful · 2 prepare · 3 act now
export const STATUS = [
  { tone: "good", label: T("All clear", "سب ٹھیک ہے"), icon: "sun" },
  { tone: "watch", label: T("Be careful", "محتاط رہیں"), icon: "cloudSun" },
  { tone: "warn", label: T("Prepare", "تیاری کریں"), icon: "alert" },
  { tone: "bad", label: T("Act now", "ابھی اقدام کریں"), icon: "alert" },
];

export function overall({ forecast, drought, rain30, health, crop, role = "farmer" }) {
  const next = nextMonthRain(forecast);
  const m = monthOf(forecast?.target_date);
  const past = lastMonths(drought);
  const recent = recentRain(rain30);
  const crops = role === "public" ? null : cropsNow(health, crop);
  const n = next?.level ?? 0;
  const p = past?.level ?? 0;
  const c = crops?.level ?? 0;

  let level = 0;
  if (n >= 3 || (n >= 2 && p >= 3)) level = 3;
  else if (n >= 2 || (n >= 1 && p >= 2) || c >= 3) level = 2;
  else if (n >= 1 || p >= 2 || c >= 2 || recent?.dry >= 2) level = 1;

  let headline;
  if (level === 3 && role === "public") headline = T("A very dry month is likely. Save water and look after animals now.", "بہت خشک مہینے کا امکان ہے۔ ابھی پانی بچائیں اور جانوروں کا خیال رکھیں۔");
  else if (level === 3) headline = T("A very dry month is likely. Protect your crops and animals now.", "بہت خشک مہینے کا امکان ہے۔ ابھی اپنی فصلوں اور جانوروں کی حفاظت کریں۔");
  else if (level === 2 && n >= 2) headline = T("A drier month than usual is coming. Plan your water now.", "معمول سے زیادہ خشک مہینہ آ رہا ہے۔ ابھی سے پانی کی منصوبہ بندی کریں۔");
  else if (level === 2 && c >= 3) headline = T("Crops in your area are under stress. Check your fields.", "آپ کے علاقے میں فصلیں دباؤ میں ہیں۔ اپنے کھیت دیکھیں۔");
  else if (level === 2) headline = T(`It has been dry, and ${m.en} may be dry too. Save water.`, `موسم خشک رہا ہے اور ${m.ur} بھی خشک ہو سکتا ہے۔ پانی بچائیں۔`);
  else if (level === 1 && n >= 1) headline = T("A dry month is possible. Be prepared, not alarmed.", "خشک مہینہ ممکن ہے۔ تیار رہیں، پریشان نہ ہوں۔");
  else if (level === 1 && p >= 2) headline = T(`The last few months were dry, but ${m.en} looks normal.`, `پچھلے چند مہینے خشک رہے، مگر ${m.ur} معمول کے مطابق لگتا ہے۔`);
  else if (level === 1 && c >= 2) headline = T("Crops show some stress. Keep an eye on your fields.", "فصلوں پر کچھ دباؤ ہے۔ اپنے کھیتوں پر نظر رکھیں۔");
  else if (level === 1) headline = T("Recent rain was low. Use water carefully.", "حالیہ بارش کم رہی۔ پانی احتیاط سے استعمال کریں۔");
  else headline = T(`No drought expected ${m.inEn}.`, `${m.inUr} خشک سالی کا خطرہ نہیں۔`);

  // one supporting line that ties the cards together
  const bits = [];
  if (recent && recent.dry <= -1) bits.push(T("Recent rain was good.", "حالیہ بارش اچھی رہی۔"));
  else if (recent && recent.dry >= 1) bits.push(T("Recent rain was below normal.", "حالیہ بارش معمول سے کم رہی۔"));
  if (past && p >= 2 && level <= 1) bits.push(T("Ground water and canal flows may still be lower than usual.", "زیر زمین پانی اور نہری پانی اب بھی معمول سے کم ہو سکتا ہے۔"));
  if (crops && c === 0 && role !== "public") bits.push(T("Crops look healthy from space.", "سیٹلائٹ سے فصلیں صحت مند نظر آتی ہیں۔"));

  return { level, status: STATUS[level], headline, support: { en: bits.map((b) => b.en).join(" "), ur: bits.map((b) => b.ur).join(" ") }, next, past, recent, crops };
}

// ---------- what to do ----------
function criticalStages(cropName) {
  const c = CROP_BY_ID[cropName] || findCrop(cropName);
  if (!c?.critical?.length) return null;
  return { crop: c, en: c.critical.map((x) => x.en).join(", "), ur: c.critical.map((x) => x.ur).join("، ") };
}

export function actions({ level, recent, role = "farmer", cropName = "" }) {
  const out = [];
  const add = (icon, en, ur, link) => out.push({ icon, text: T(en, ur), link });
  const wetRecently = recent && recent.dry <= -1;

  if (role === "public") {
    if (level === 0) {
      add("check", "No special action needed this month.", "اس مہینے کسی خاص اقدام کی ضرورت نہیں۔");
      add("drop", "Use water wisely at home — every drop helps farmers too.", "گھر میں پانی سمجھداری سے استعمال کریں — اس سے کسانوں کو بھی فائدہ ہوتا ہے۔");
    } else {
      add("drop", "Save water at home: fix leaking taps and reuse washing water for plants.", "گھر میں پانی بچائیں: ٹپکتی ٹونٹیاں ٹھیک کریں، دھلائی کا پانی پودوں کو دیں۔");
      add("cow", "Keep drinking water and shade for animals.", "جانوروں کے لیے پینے کا پانی اور سایہ رکھیں۔");
      if (level >= 2) add("jar", "Store some drinking water for your family.", "اپنے گھر والوں کے لیے پینے کا کچھ پانی محفوظ رکھیں۔");
      if (level >= 2) add("megaphone", "Follow PDMA and district administration announcements.", "PDMA اور ضلعی انتظامیہ کے اعلانات پر عمل کریں۔");
      if (level >= 3) add("people", "Check on elderly neighbours and families who keep livestock.", "بزرگ پڑوسیوں اور مویشی پالنے والے خاندانوں کا حال پوچھیں۔");
    }
    add("calendar", "Check again next week — rain is updated every day.", "اگلے ہفتے دوبارہ دیکھیں — بارش کی معلومات روزانہ اپڈیٹ ہوتی ہیں۔");
    return out;
  }

  const stages = criticalStages(cropName);
  if (level === 0) {
    add("plan", "Follow your normal irrigation plan.", "اپنے معمول کے آبپاشی پلان پر عمل کریں۔", "/farmer/schedule");
    if (wetRecently) add("soil", "Recent rain was good: check the soil before the next watering — you may be able to skip it and save water.", "حالیہ بارش اچھی تھی: اگلے پانی سے پہلے مٹی دیکھیں — شاید پانی چھوڑ کر بچت ہو سکے۔");
    else add("drop", "Water early in the morning or in the evening so less water is lost.", "صبح سویرے یا شام کو پانی دیں تاکہ کم پانی ضائع ہو۔");
  } else {
    // most urgent first: the card shows the top few
    if (level >= 3) add("megaphone", "Talk to your agriculture extension office and follow PDMA announcements.", "زراعت توسیع دفتر سے بات کریں اور PDMA کے اعلانات پر عمل کریں۔");
    if (level >= 2) add("canal", "Take your full canal turn (warabandi); if you use a tubewell, budget fuel or power for extra hours.", "اپنی نہری باری (وارہ بندی) پوری لیں؛ ٹیوب ویل ہو تو اضافی گھنٹوں کے لیے ایندھن یا بجلی کا انتظام رکھیں۔");
    if (level >= 2) add("cow", "Store fodder and drinking water for your animals.", "جانوروں کے لیے چارہ اور پینے کا پانی جمع کریں۔");
    if (wetRecently) add("soil", "Recent rain was good: check the soil before the next watering — you may be able to delay it.", "حالیہ بارش اچھی تھی: اگلے پانی سے پہلے مٹی دیکھیں — شاید پانی کچھ دن مؤخر ہو سکے۔");
    if (stages) add("sprout", `Save water for the stages that matter most for ${stages.crop.en.toLowerCase()}: ${stages.en}.`, `${stages.crop.ur} کے لیے سب سے اہم مراحل کے لیے پانی بچا کر رکھیں: ${stages.ur}۔`);
    add("drop", "Don't waste water: clean and repair your water channel (khal).", "پانی ضائع نہ کریں: اپنا کھال صاف اور مرمت کریں۔");
    add("plan", "Open your irrigation plan — it already counts the forecast and saves water where it can.", "اپنا آبپاشی پلان کھولیں — اس میں پیش گوئی شامل ہے اور جہاں ممکن ہو پانی بچاتا ہے۔", "/farmer/schedule");
    add("eye", "Walk your fields: look for wilting or yellow leaves in the afternoon.", "کھیتوں کا چکر لگائیں: دوپہر کو مرجھائے یا پیلے پتے دیکھیں۔");
  }
  add("report", "Seeing damage? Report it so officials know.", "نقصان دیکھ رہے ہیں؟ رپورٹ کریں تاکہ حکام کو معلوم ہو۔", "/farmer/complaints");
  return out;
}

// ---------- map labels ----------
export const MAP_LABELS = {
  rain: [T("Normal rain expected", "معمول کی بارش متوقع"), T("Dry month possible", "خشک مہینہ ممکن"), T("Very dry month likely", "بہت خشک مہینہ متوقع")],
};

/** One short line per reading for the small card on the map. */
export function mapReadings(detail, lang, showCrop) {
  if (!detail) return null;
  const out = [];
  const n = nextMonthRain(detail.forecast);
  if (n) { const m = monthOf(detail.forecast?.target_date); out.push({ k: lang === "ur" ? `${m.inUr} بارش` : `Rain ${m.inEn}`, v: say(n.short, lang), c: TONE[n.tone].color }); }
  const r = recentRain(detail.rain30);
  if (r) out.push({ k: lang === "ur" ? "پچھلے 30 دن" : "Last 30 days", v: say(r.title, lang), c: TONE[r.tone].color });
  const p = lastMonths(detail.drought);
  if (p && p.level != null) out.push({ k: lang === "ur" ? "پچھلے 6 مہینے" : "Last 6 months", v: say(p.title, lang), c: TONE[p.tone].color });
  if (showCrop) {
    const c = cropsNow(detail.health, detail.crop);
    if (c) out.push({ k: lang === "ur" ? "فصلیں" : "Crops", v: say(c.title, lang), c: TONE[c.tone].color });
  }
  return out;
}

// ---------- the "Listen" script ----------
// One short spoken report per place: where, the overall picture, the four
// readings and what to do. Built from the same sentences the screen shows,
// so the voice never says anything the cards don't.
const stop = (s, lang) => {
  const t = String(s || "").trim();
  if (!t) return "";
  return /[.!?۔؟]$/.test(t) ? t : `${t}${lang === "ur" ? "۔" : "."}`;
};

export function spokenText({ o, steps = [], lang = "en", place = "", nextMonth = "", role = "farmer" }) {
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const part = (label, item) => (item ? [stop(`${label}: ${say(item.title, lang)}`, lang), stop(say(item.detail, lang), lang)] : []);
  const ordinals = ur ? ["پہلا", "دوسرا", "تیسرا", "چوتھا", "پانچواں"] : ["First", "Second", "Third", "Fourth", "Fifth"];
  return [
    place ? L(`Here is the update for ${place}.`, `${place} کے لیے آج کی معلومات۔`) : L("Here is today's update.", "آج کی معلومات۔"),
    stop(L(`Status: ${say(o.status.label, "en")}`, `حالت: ${say(o.status.label, "ur")}`), lang),
    stop(say(o.headline, lang), lang),
    stop(say(o.support, lang), lang),
    ...part(nextMonth ? L(`Rain in ${nextMonth}`, `${nextMonth} میں بارش`) : L("Rain this month", "اس مہینے بارش"), o.next),
    ...part(L("Rain in the last 30 days", "پچھلے 30 دن کی بارش"), o.recent),
    ...part(L("The last 6 months", "پچھلے 6 مہینے"), o.past),
    ...(role === "public" ? [] : part(L("Crops in your area", "آپ کے علاقے کی فصلیں"), o.crops)),
    steps.length ? L("What you should do:", "آپ کو کیا کرنا چاہیے:") : "",
    ...steps.map((a, i) => {
      const t = say(a.text, lang);
      return stop(ur ? `${ordinals[i] || i + 1}، ${t}` : `${ordinals[i] || i + 1}, ${t.charAt(0).toLowerCase()}${t.slice(1)}`, lang);
    }),
    L("This is a research forecast, not an official government alert.", "یہ تحقیقی پیش گوئی ہے، سرکاری الرٹ نہیں۔"),
  ].filter(Boolean).join(" ");
}
