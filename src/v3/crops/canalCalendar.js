// Government canal closure calendar (annual maintenance / desilting closures).
//
// Every closure has the season it was announced for and a source. When the closure for the
// coming season has not been announced yet, closuresFor() repeats last season's dates one year
// later and marks them "expected", so the farmer is warned early but told to confirm.
// The farmer can always type their own dates (from the irrigation office or the patwari),
// which always win over this table.
//
// To add next season's official dates: add an entry to `closures` with season "2026-27".

export const CANAL_SOURCES = {
  "APP-2025": "APP / IRSA canal closure programme, 23 Dec 2025. https://www.app.com.pk/?p=1134578",
  "URDUPOINT-2018": "Punjab Irrigation Department closure schedule, UrduPoint, 17 Dec 2018. https://www.urdupoint.com/en/agriculture/canal-closure-schedule-for-annual-de-silting-508506.html",
  "TRIBUNE-2025": "Express Tribune, Rahim Yar Khan canal closure, 30 Dec 2025. https://tribune.com.pk/story/2584549/rahim-yar-khan-faces-20-day-canal-shutdown",
  "ARY-2026": "ARY News, Sukkur Barrage closure, 6 Jan 2026. https://arynews.tv/sukkur-barrage-closes-today-15-days-cleaning-work/",
  "NEWS-2025": "The News, Kotri Barrage closure notification, Dec 2025. https://www.thenews.pk/print/1386448-kotri-barrage-kb-feeder-upper-system-to-be-closed-for-work-maintenance",
  "BR-2025": "Business Recorder, Guddu Barrage 30-day closure, 30 Mar 2025. https://www.brecorder.com/news/amp/40355379",
  "DAWN-2012": "Dawn, canal closure plan (older schedule). https://www.dawn.com/news/680439",
};

const P = "Punjab", S = "Sindh", B = "Balochistan";

// from/to are inclusive dates. Canals grouped by the headworks or barrage that feeds them.
export const CANALS = [
  // ---- Punjab, Mangla command ----
  { id: "ljc", en: "Lower Jhelum Canal", ur: "لوئر جہلم کینال", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2025-12-26", to: "2026-01-12", src: "APP-2025" }] },
  { id: "rql", en: "Rasul-Qadirabad Link", ur: "رسول قادرآباد لنک", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2025-12-26", to: "2026-01-12", src: "APP-2025" }] },
  { id: "qbl", en: "Qadirabad-Balloki Link", ur: "قادرآباد بلوکی لنک", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2025-12-27", to: "2026-01-13", src: "APP-2025" }] },
  { id: "cbdc", en: "Central Bari Doab Canal", ur: "سینٹرل باری دوآب کینال", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2025-12-27", to: "2026-01-13", src: "APP-2025" }] },
  { id: "jhang", en: "Jhang Branch (LCC)", ur: "جھنگ برانچ", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2025-12-27", to: "2026-01-13", src: "APP-2025" }] },
  { id: "lbdc", en: "Lower Bari Doab Canal", ur: "لوئر باری دوآب کینال", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2025-12-29", to: "2026-01-15", src: "APP-2025" }] },
  { id: "bsl", en: "Balloki-Sulemanki Link", ur: "بلوکی سلیمانکی لنک", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2025-12-29", to: "2026-01-15", src: "APP-2025" }] },
  { id: "upc", en: "Upper Pakpattan Canal", ur: "اپر پاکپتن کینال", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2025-12-30", to: "2026-01-16", src: "APP-2025" }] },
  { id: "esc", en: "Eastern Sadiqia Canal", ur: "ایسٹرن صادقیہ کینال", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2025-12-30", to: "2026-01-16", src: "APP-2025" }] },
  { id: "ujc", en: "Upper Jhelum Canal", ur: "اپر جہلم کینال", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2026-01-12", to: "2026-01-29", src: "APP-2025" }] },
  { id: "lcc", en: "Lower Chenab Canal (not Jhang Branch)", ur: "لوئر چناب کینال", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2026-01-13", to: "2026-01-30", src: "APP-2025" }] },
  { id: "ubc", en: "Upper Bahawal Canal", ur: "اپر بہاول کینال", group: "Mangla", province: [P], closures: [{ season: "2025-26", from: "2026-01-13", to: "2026-01-30", src: "APP-2025" }] },
  { id: "ucc", en: "Upper Chenab Canal", ur: "اپر چناب کینال", group: "Mangla", province: [P], closures: [{ season: "2018-19", from: "2018-12-26", to: "2019-01-12", src: "URDUPOINT-2018" }] },
  // ---- Punjab, Tarbela command ----
  { id: "trimmu", en: "Trimmu Canals / Trimmu-Sidhnai Link", ur: "تریموں کینال", group: "Tarbela", province: [P], closures: [{ season: "2025-26", from: "2026-01-10", to: "2026-01-27", src: "APP-2025" }] },
  { id: "sidhnai", en: "Sidhnai Canal / SMB Link", ur: "سدھنائی کینال", group: "Tarbela", province: [P], closures: [{ season: "2025-26", from: "2026-01-11", to: "2026-01-28", src: "APP-2025" }] },
  { id: "lpc", en: "Lower Pakpattan Canal", ur: "لوئر پاکپتن کینال", group: "Tarbela", province: [P], closures: [{ season: "2025-26", from: "2026-01-12", to: "2026-01-29", src: "APP-2025" }] },
  { id: "thal", en: "Thal Canal", ur: "تھل کینال", group: "Tarbela", province: [P], closures: [{ season: "2025-26", from: "2026-01-13", to: "2026-01-30", src: "APP-2025" }] },
  { id: "lbc", en: "Lower Bahawal Canal", ur: "لوئر بہاول کینال", group: "Tarbela", province: [P], closures: [{ season: "2025-26", from: "2026-01-13", to: "2026-01-30", src: "APP-2025" }] },
  { id: "panjnad", en: "Panjnad / Abbasia Canals (Rahim Yar Khan)", ur: "پنجند / عباسیہ کینال", group: "Panjnad", province: [P], closures: [{ season: "2025-26", from: "2026-01-05", to: "2026-01-25", src: "TRIBUNE-2025" }] },
  { id: "taunsa", en: "Taunsa Barrage Canals (Muzaffargarh, D.G. Khan)", ur: "تونسہ بیراج کینال", group: "Taunsa", province: [P], closures: [{ season: "2011-12", from: "2011-12-31", to: "2012-01-17", src: "DAWN-2012" }] },
  // ---- Sindh / Balochistan ----
  { id: "guddu", en: "Guddu Barrage Canals (Ghotki, Begari Sindh, Desert Pat Feeder, Rainee)", ur: "گڈو بیراج کینال (گھوٹکی، بیگاری، ڈیزرٹ پٹ فیڈر، رینی)", group: "Guddu", province: [S, B], closures: [{ season: "2025", from: "2025-04-01", to: "2025-04-30", src: "BR-2025" }] },
  { id: "sukkur", en: "Sukkur Barrage Canals (Nara, Rohri, Khairpur, Dadu, Rice, North Western)", ur: "سکھر بیراج کینال (نارا، روہڑی، خیرپور، دادو، رائس)", group: "Sukkur", province: [S, B], closures: [{ season: "2025-26", from: "2026-01-06", to: "2026-01-20", src: "ARY-2026" }] },
  { id: "kotri", en: "Kotri Barrage Canals (Phuleli, Akram, Pinyari)", ur: "کوٹری بیراج کینال (پھلیلی، اکرم، پنیاری)", group: "Kotri", province: [S], closures: [{ season: "2025-26", from: "2025-12-25", to: "2026-01-10", src: "NEWS-2025" }] },
  { id: "kb", en: "Kalri Baghar Feeder", ur: "کلری بگھار فیڈر", group: "Kotri", province: [S], closures: [{ season: "2025-26", from: "2025-12-20", to: "2026-01-15", src: "NEWS-2025" }] },
];

export const CANAL_BY_ID = Object.fromEntries(CANALS.map((c) => [c.id, c]));

const iso = (d) => d.toISOString().slice(0, 10);
const shiftYears = (s, n) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return iso(d);
};

// Closures that matter between `from` and `to` (ISO dates). Official dates are used as they are;
// the latest known closure is repeated each later year as "expected" until real dates are added.
export function closuresFor(canalId, from, to, custom = []) {
  const out = [];
  for (const c of custom || []) {
    if (c?.from && c?.to && c.to >= from && c.from <= to) out.push({ ...c, kind: "yours" });
  }
  if (out.length) return out; // the farmer's own dates win
  const canal = CANAL_BY_ID[canalId];
  if (!canal) return out;
  const latest = canal.closures.reduce((a, b) => (a && a.from > b.from ? a : b), null);
  for (const c of canal.closures) {
    if (c.to >= from && c.from <= to) out.push({ ...c, kind: "official" });
  }
  if (latest) {
    for (let n = 1; n <= 20; n++) {
      const f = shiftYears(latest.from, n), t = shiftYears(latest.to, n);
      if (f > to) break;
      if (t >= from) out.push({ season: `expected ${f.slice(0, 4)}`, from: f, to: t, src: latest.src, kind: "expected", basedOn: latest.season });
    }
  }
  return out;
}

export function isClosed(closures, dateStr) {
  return closures.find((c) => dateStr >= c.from && dateStr <= c.to) || null;
}
