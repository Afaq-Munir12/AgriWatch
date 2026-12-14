// Crop water need and tubewell-hours calculator.
//
// Method: FAO-56 single crop coefficient (Allen et al. 1998, chapter 6).
//   crop water use (ETc) = Kc x reference evapotranspiration (ET0)
//   Kc follows the FAO-56 curve: flat in the initial stage, rising linearly in development,
//   flat in mid-season, falling linearly in the late season.
// ET0 and rain come from Open-Meteo's daily forecast (et0_fao_evapotranspiration,
// precipitation_sum), past 7 days and next 7 days, at the field's location.
//
// Simplifications, stated so the page can be honest about them:
//   * Effective rain: rain on a day counts at 75% when the day has 5 mm or more, and not at all
//     below that (light showers mostly evaporate). This is a simple rule, not a soil water balance.
//   * Field efficiency: flood irrigation loses water to deep percolation and uneven spreading.
//     The default is 60% (the farmer can change it).
//   * No soil water store is tracked, so the result is "water the crop will use this week",
//     not "the exact day to irrigate".

import { CROP_BY_ID } from "./cropTable.js";

export const M3_PER_ACRE_MM = 4.0468564;        // 1 acre = 4046.86 m2, so 1 mm on 1 acre = 4.05 m3
export const M3_PER_CUSEC_HOUR = 101.9406;      // 1 cusec = 0.0283168 m3/s, times 3600 s
export const ACRES_PER_KANAL = 1 / 8;           // 8 kanal = 1 acre (Punjab standard)

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function daysBetween(a, b) {
  const ms = new Date(b).setHours(12, 0, 0, 0) - new Date(a).setHours(12, 0, 0, 0);
  return Math.round(ms / 86400000);
}

export function totalDays(crop) {
  return crop.perennial ? 365 : crop.stages.reduce((s, x) => s + x, 0);
}

const STAGE_KEYS = ["ini", "dev", "mid", "late"];
export const STAGE_NAMES = {
  ini: { en: "Early growth", ur: "ابتدائی بڑھوتری" },
  dev: { en: "Growing fast", ur: "تیز بڑھوتری" },
  mid: { en: "Flowering and grain / fruit", ur: "پھول اور دانہ / پھل" },
  late: { en: "Ripening", ur: "پکنا" },
  done: { en: "Ready to harvest", ur: "کٹائی کے لیے تیار" },
  dormant: { en: "Resting (leafless in winter)", ur: "آرام کا وقت (سردیوں میں پتے نہیں)" },
  orchard: { en: "Fruit tree, growing season", ur: "پھلدار درخت، بڑھوتری کا موسم" },
  notSown: { en: "Not sown yet", ur: "ابھی بوائی نہیں ہوئی" },
};

// Stage on a given day after sowing (das).
export function stageAt(crop, das) {
  if (crop.perennial) return { key: "mid", index: 2, dayInStage: 0, stageLength: 365, fraction: 0 };
  if (das < 0) return { key: "notSown", index: -1 };
  let start = 0;
  for (let i = 0; i < 4; i++) {
    const len = crop.stages[i];
    if (das < start + len) {
      return { key: STAGE_KEYS[i], index: i, dayInStage: das - start, stageLength: len, fraction: (das - start) / len };
    }
    start += len;
  }
  return { key: "done", index: 4 };
}

// Trees and other perennials: "resting" in their leafless months, otherwise "growing season".
export function perennialStage(crop, date) {
  const m = typeof date === "string" ? Number(date.slice(5, 7)) : new Date(date).getMonth() + 1;
  if (crop.dormant?.includes(m)) return { key: "dormant", index: 2 };
  return { key: crop.group === "fruit" ? "orchard" : "mid", index: 2 };
}

// FAO-56 Kc curve (Figure 25 / equation 66).
// date (optional): lets leafless deciduous trees use Kc ini in their bare months.
export function kcAt(crop, das, date) {
  const [ini, mid, end] = crop.kc;
  if (crop.perennial) {
    if (crop.dormant && date) {
      const m = (typeof date === "string" ? Number(date.slice(5, 7)) : new Date(date).getMonth() + 1);
      if (crop.dormant.includes(m)) return ini;
    }
    return mid;
  }
  const [L1, L2, L3, L4] = crop.stages;
  if (das < 0) return 0;
  if (das < L1) return ini;
  if (das < L1 + L2) return ini + ((das - L1) / L2) * (mid - ini);
  if (das < L1 + L2 + L3) return mid;
  if (das < L1 + L2 + L3 + L4) return mid + ((das - L1 - L2 - L3) / L4) * (end - mid);
  return 0;
}

// Critical windows that overlap [das, das+horizon].
export function criticalNow(crop, das, horizon = 7) {
  const out = [];
  for (const c of crop.critical || []) {
    if (c.from != null) {
      if (das + horizon >= c.from && das <= c.to) out.push(c);
    } else if (c.stage) {
      const s1 = stageAt(crop, das).key;
      const s2 = stageAt(crop, das + horizon).key;
      if (s1 === c.stage || s2 === c.stage) out.push(c);
    }
  }
  return out;
}

export function effectiveRain(mm) {
  return mm >= 5 ? 0.75 * mm : 0;
}

// days: [{date: "YYYY-MM-DD", et0: mm, rain: mm}], usually the next 7 forecast days.
export function weekNeed({ crop, sowDate, days, acres, efficiency = 0.6 }) {
  let etc = 0, rainEff = 0, rainRaw = 0, et0 = 0;
  const perDay = days.map((d) => {
    const das = crop.perennial ? 0 : daysBetween(sowDate, d.date);
    const kc = kcAt(crop, das, d.date);
    const use = kc * (d.et0 || 0);
    const eff = effectiveRain(d.rain || 0);
    etc += use; rainEff += eff; rainRaw += d.rain || 0; et0 += d.et0 || 0;
    return { ...d, das, kc, use, eff };
  });
  const netMm = Math.max(0, etc - rainEff);
  const grossMm = netMm / efficiency;
  const m3 = grossMm * acres * M3_PER_ACRE_MM;
  return { perDay, et0, etc, rainRaw, rainEff, netMm, grossMm, m3, rainCoversAll: etc > 0 && rainEff >= etc };
}

export function tubewellHours(m3, cusec) {
  if (!(cusec > 0)) return null;
  return m3 / (cusec * M3_PER_CUSEC_HOUR);
}

// "Fill a drum" test: litres / seconds -> cusec.
export function cusecFromDrum(litres, seconds) {
  if (!(litres > 0 && seconds > 0)) return null;
  return (litres / 1000 / seconds) / 0.0283168;
}

// Full picture for one field.
export function fieldPlan({ cropId, sowDate, acres, cusec, efficiency = 0.6, days, today = new Date() }) {
  const crop = CROP_BY_ID[cropId];
  if (!crop) return null;
  const das = crop.perennial ? null : daysBetween(sowDate, today);
  const stage = crop.perennial ? perennialStage(crop, today) : stageAt(crop, das);
  const need = weekNeed({ crop, sowDate, days, acres, efficiency });
  return {
    crop, das, stage,
    kcToday: crop.perennial ? kcAt(crop, 0, today) : kcAt(crop, das),
    critical: crop.perennial ? [] : criticalNow(crop, das, 7),
    daysToHarvest: crop.perennial ? null : totalDays(crop) - das,
    need,
    hours: tubewellHours(need.m3, cusec),
  };
}

// Open-Meteo daily ET0 + rain. Free for non-commercial use, no key (CC BY 4.0, credit shown on page).
export async function fetchWeek(lat, lon, signal) {
  const url = "https://api.open-meteo.com/v1/forecast"
    + `?latitude=${lat}&longitude=${lon}`
    + "&daily=et0_fao_evapotranspiration,precipitation_sum"
    + "&past_days=7&forecast_days=7&timezone=Asia%2FKarachi";
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`Weather service ${r.status}`);
  const j = await r.json();
  const d = j.daily || {};
  const rows = (d.time || []).map((date, i) => ({
    date,
    et0: Number(d.et0_fao_evapotranspiration?.[i] ?? 0),
    rain: Number(d.precipitation_sum?.[i] ?? 0),
  }));
  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
  return {
    past: rows.filter((r) => r.date < todayStr),
    next: rows.filter((r) => r.date >= todayStr).slice(0, 7),
  };
}
