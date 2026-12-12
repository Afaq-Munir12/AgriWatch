// Turns a 14-day irrigation plan into one plain answer for today, plus situation alerts.
// Uses: the plan (soil water + canal + tubewell), the weather forecast (rain, heat, frost),
// AgriWatch's models (drought forecast, drought now, crop stress) and the canal closure calendar.

const WATER = new Set(["canal", "tubewell"]);
const FROST_CROPS = new Set(["wheat", "potato", "gram", "mustard", "berseem", "onion", "citrus"]);
export const HEAVY_RAIN_MM = 25;
export const FROST_C = 2;
export const HEAT_C = 40;

export function adviseToday(plan, { ml = {}, planNoRain = null, costPerHour = 0 } = {}) {
  if (!plan) return null;
  const days = plan.days;
  const d0 = days[0];
  const act = (d) => d.actions.find((a) => WATER.has(a.type));
  const nextIdx = days.findIndex((d) => act(d));
  const next = nextIdx >= 0 ? { day: days[nextIdx], action: act(days[nextIdx]) } : null;

  // first rainy day in the next 3 days (forecast, not outlook)
  const rainDay = days.slice(0, 3).find((d) => d.rain >= 5);
  const rain3 = days.slice(0, 3).reduce((a, d) => a + (d.rain || 0), 0);
  const soilDays = (() => { // days until the soil reaches the watering line with no water at all
    let dr = d0.dr;
    for (let k = 1; k < days.length; k++) {
      dr += days[k].etc - days[k].rainEff;
      if (dr > days[k].threshold) return k;
    }
    return days.length;
  })();

  let verdict;
  if (!d0.active) {
    verdict = { kind: "idle" };
  } else if (d0.actions.some((a) => a.type === "no-water")) {
    verdict = { kind: "short" };
  } else if (act(d0)) {
    verdict = { kind: act(d0).type === "canal" ? "water-canal" : "water-tw", action: act(d0) };
  } else if (rainDay && (!next || nextIdx >= 2)) {
    verdict = { kind: "rain-coming", rainDay, rain3 };
  } else {
    verdict = { kind: "enough", soilDays: Math.min(soilDays, nextIdx >= 0 ? nextIdx : soilDays) };
  }
  // a skipped canal turn today is worth saying out loud
  const skipToday = d0.actions.find((a) => a.type === "canal-skip");

  // ---------- alerts for the next 7 days ----------
  const week = days.slice(0, 7);
  const alerts = [];
  const heavy = week.find((d) => d.rain >= HEAVY_RAIN_MM);
  if (heavy) alerts.push({ kind: "heavyRain", day: heavy });
  if (FROST_CROPS.has(plan.crop.id)) {
    const frost = week.find((d) => d.active && d.tmin != null && d.tmin <= FROST_C);
    if (frost) alerts.push({ kind: "frost", day: frost });
  }
  const heat = week.find((d) => d.active && d.tmax != null && d.tmax >= HEAT_C);
  if (heat) alerts.push({ kind: "heat", day: heat });
  const closure = plan.notes.find((n) => n.kind === "closure" && n.startsIn <= 21);
  if (closure) alerts.push({ kind: "closure", note: closure });
  if (ml.droughtWarning) alerts.push({ kind: "drought", p: ml.pDrought });
  const crit = d0.critical?.length ? d0.critical : null;

  // ---------- water saved because the plan waits for forecast rain ----------
  let saved = null;
  if (planNoRain) {
    const tube = Math.max(0, planNoRain.totals.tubeHours - plan.totals.tubeHours);
    const canal = Math.max(0, planNoRain.totals.canalHoursUsed - plan.totals.canalHoursUsed);
    const m3 = Math.max(0, planNoRain.totals.tubeM3 - plan.totals.tubeM3);
    if (tube >= 0.25 || canal >= 0.25) saved = { tube, canal, m3, cost: tube * (Number(costPerHour) || 0) };
  }

  // the soil "tank": today and in 7 days
  const tank = { now: d0.fillStart ?? d0.fill, week: days[Math.min(6, days.length - 1)].fill, line: d0.taw ? 1 - d0.threshold / d0.taw : 0.5 };

  return { verdict, next, skipToday, alerts, saved, tank, crit, saveMode: Boolean(ml.droughtWarning) };
}

// WMO weather code -> simple icon key
export function weatherIcon(code, rain) {
  if (code == null) return rain >= 1 ? "rain" : "sun";
  if (code >= 95) return "storm";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code >= 71 && code <= 77) return "snow";
  if (code === 45 || code === 48) return "fog";
  if (code >= 2) return "cloud";
  if (code === 1) return "partly";
  return "sun";
}
