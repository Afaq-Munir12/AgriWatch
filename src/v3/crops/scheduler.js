// AgriWatch irrigation scheduler: a 14-day plan for one field that uses
//   1. the crop's water use (FAO-56 Kc x ET0, see waterCalc.js),
//   2. a daily soil-water balance (FAO-56 chapter 8, root-zone depletion, equation 85),
//   3. the farmer's canal turn (warabandi) and the government canal closure calendar,
//   4. a tubewell to top up only when the canal can't reach the field in time,
//   5. AgriWatch's models: the V3 rainfall-drought forecast, the observed drought monitor and
//      the V4A-RT crop-stress forecast change how much the plan relies on rain and how dry the
//      soil may get before watering.
//
// Root-zone numbers (FAO-56 Table 22, "maximum effective root depth" and "soil water depletion
// fraction p"): we use the shallow end of the root-depth range, as FAO advises for irrigated
// fields. Soil water held per metre is FAO-56 Table 19 (middle of θFC − θWP).
//
// Stated simplifications: one soil layer; rain counts at 75% on days with 5 mm or more (same rule
// as the water calculator); no capillary rise from groundwater; canal flow at the farmer's nakka is
// what the farmer tells us, times how much of the turn usually arrives.

import { CROP_BY_ID } from "./cropTable.js";
import {
  M3_PER_ACRE_MM, M3_PER_CUSEC_HOUR, addDays, criticalNow, daysBetween, effectiveRain, kcAt, stageAt, totalDays,
} from "./waterCalc.js";
import { closuresFor, isClosed } from "./canalCalendar.js";

export const SCHED_SOURCES = {
  "FAO56-T22": "Allen et al. (1998). FAO-56, Table 22: maximum effective root depth and depletion fraction p. https://www.fao.org/4/x0490e/x0490e0e.htm",
  "FAO56-T19": "Allen et al. (1998). FAO-56, Table 19: soil water characteristics. https://www.fao.org/4/x0490e/x0490e0c.htm",
  "FAO56-EQ85": "Allen et al. (1998). FAO-56, chapter 8, root-zone water balance (equations 82-85). https://www.fao.org/4/x0490e/x0490e0e.htm",
  WARABANDI: "Bandaragoda & Rehman, Warabandi in Pakistan's canal irrigation systems (IIMI). Turns run in a fixed 7-day cycle; turn length is proportional to land.",
};

// [root depth m (shallow end of FAO range), p]. Rice is handled as a ponded field instead.
export const ROOT = {
  wheat: [1.0, 0.55], cotton: [1.0, 0.65], sugarcane: [1.2, 0.65], maize: [1.0, 0.55],
  sorghum: [1.0, 0.55], millet: [1.0, 0.55], gram: [0.6, 0.5], mustard: [1.0, 0.6],
  potato: [0.4, 0.35], onion: [0.3, 0.3], berseem: [0.6, 0.5], citrus: [1.2, 0.5], dates: [1.5, 0.5],
};
const ROOT_START = 0.2; // m at sowing (FAO-56 uses 0.15-0.20)

// θFC − θWP, mm of water per metre of soil (FAO-56 Table 19, middle of range)
export const SOILS = {
  sandy: { en: "Sandy (ریتلی)", ur: "ریتلی", taw: 80 },
  loam: { en: "Medium / loam (میرا)", ur: "میرا", taw: 160 },
  clay: { en: "Heavy / clay (چکنی)", ur: "چکنی / بھاری", taw: 160 },
};

// Rice: kept as a shallow pond. ESTIMATE values, flagged on the page.
const RICE = { pond: 50, allowDry: 30, seepage: 4 };

const ymd = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

function rootDepth(crop, das) {
  const [zmax] = ROOT[crop.id] || [1.0];
  if (crop.perennial) return zmax;
  const [L1, L2] = crop.stages;
  if (das <= 0) return ROOT_START;
  if (das >= L1 + L2) return zmax;
  return ROOT_START + (zmax - ROOT_START) * (das / (L1 + L2));
}

// FAO-56 eq. 84 adjustment: p goes up when the crop uses little water, down when it uses a lot.
function pAdjusted(p0, etc) {
  return Math.min(0.8, Math.max(0.1, p0 + 0.04 * (5 - etc)));
}

// Canal turn on a given date? A warabandi turn repeats every `cycleDays` from a known turn date.
export function turnOn(canal, dateStr) {
  if (!canal?.enabled || !canal.turnDate || !(canal.turnHours > 0)) return null;
  const cycle = Math.max(1, Number(canal.cycleDays) || 7);
  const diff = daysBetween(canal.turnDate, dateStr);
  if (((diff % cycle) + cycle) % cycle !== 0) return null;
  // government rotation: channel runs `onDays`, then is shut `offDays`
  const rot = canal.rotation;
  if (rot?.enabled && rot.startDate && rot.onDays > 0) {
    const len = Number(rot.onDays) + Number(rot.offDays || 0);
    const k = ((daysBetween(rot.startDate, dateStr) % len) + len) % len;
    if (k >= Number(rot.onDays)) return { blocked: "rotation" };
  }
  return { start: canal.turnTime || "06:00", hours: Number(canal.turnHours) };
}

const mmFromM3 = (m3, acres) => m3 / (acres * M3_PER_ACRE_MM);
const hoursFor = (grossMm, acres, cusec) => (grossMm * acres * M3_PER_ACRE_MM) / (cusec * M3_PER_CUSEC_HOUR);

/**
 * Build the plan.
 * field: { cropId, sowDate, acres, soil, efficiency, lastWatered }
 * canal: { enabled, canalId, turnDate, turnTime, turnHours, cycleDays, cusec, reliability, customClosures, rotation }
 * tubewell: { enabled, cusec, maxHoursPerDay, costPerHour }
 * weather: [{date, et0, rain}] covering past days (since lastWatered) + the next 14 days
 * ml: { droughtWarning, pDrought, droughtMonth, observed, stressRisk }
 */
export function buildSchedule({ field, canal, tubewell, weather, ml = {}, today = new Date(), horizon = 14 }) {
  const crop = CROP_BY_ID[field.cropId];
  if (!crop) return null;
  const acres = Number(field.acres) || 0;
  const eff = Number(field.efficiency) || 0.6;
  const rice = crop.id === "rice";
  const tawPerM = (SOILS[field.soil] || SOILS.loam).taw;
  const todayStr = ymd(today);
  const endStr = ymd(addDays(today, horizon - 1));
  const notes = [];

  // ---------- how the models change the plan ----------
  const droughtNext = Boolean(ml.droughtWarning);
  const observedDry = ["moderate", "severe", "extreme"].includes(ml.observed);
  const stressHigh = ml.stressRisk === "high";
  // rain beyond the 7-day forecast is unreliable; with a drought forecast we don't count on it at all
  const farRainFactor = droughtNext ? 0 : 0.5;
  // how dry the soil may get before watering (share of the usual allowance)
  let strict = 1;
  if (stressHigh) strict *= 0.9;
  if (droughtNext || observedDry) strict *= 0.95;

  // ---------- canal closures in the plan window ----------
  const closures = canal?.enabled
    ? closuresFor(canal.canalId, todayStr, ymd(addDays(today, 60)), canal.customClosures)
    : [];

  // ---------- starting soil water ----------
  const wByDate = Object.fromEntries((weather || []).map((w) => [w.date, w]));
  const bucket = (das) => {
    if (rice) return { taw: RICE.pond + RICE.allowDry, raw: RICE.pond };
    const z = rootDepth(crop, das);
    return { taw: tawPerM * z, z };
  };
  const dasOf = (dateStr) => (crop.perennial ? 100 : daysBetween(field.sowDate, dateStr));

  let dr; // root-zone depletion, mm (0 = full)
  let startNote;
  if (field.lastWatered && field.lastWatered <= todayStr) {
    dr = 0;
    for (let d = new Date(`${field.lastWatered}T12:00:00`); ymd(d) < todayStr; d = addDays(d, 1)) {
      const s = ymd(d), w = wByDate[s];
      if (!w) continue;
      const das = dasOf(s);
      const etc = kcAt(crop, das) * w.et0 + (rice ? RICE.seepage : 0);
      dr = Math.min(bucket(das).taw, Math.max(0, dr + etc - effectiveRain(w.rain)));
    }
    startNote = "lastWatered";
  } else {
    // unknown: assume half the allowance is used, or most of it when the area is in observed drought
    const b = bucket(dasOf(todayStr));
    const p0 = rice ? 1 : (ROOT[crop.id] || [1, 0.5])[1];
    dr = (observedDry ? 0.8 : 0.5) * p0 * b.taw;
    startNote = observedDry ? "assumedDry" : "assumed";
  }
  const drStart = dr;

  // ---------- day by day ----------
  const days = [];
  let tubeHours = 0, canalHoursUsed = 0, canalHoursOffered = 0, stressDays = 0, cost = 0;
  const twOk = tubewell?.enabled && Number(tubewell.cusec) > 0;
  const canalCusec = Number(canal?.cusec) || 0;
  const reliability = Math.min(1, Math.max(0.1, Number(canal?.reliability) || 1));

  for (let i = 0; i < horizon; i++) {
    const date = addDays(today, i);
    const s = ymd(date);
    const w = wByDate[s] || { et0: 0, rain: 0, missing: true };
    const das = dasOf(s);
    const st = crop.perennial ? { key: "mid" } : stageAt(crop, das);
    const active = crop.perennial || (das >= 0 && st.key !== "done");
    const kc = active ? kcAt(crop, das) : 0;
    const etc = active ? kc * w.et0 + (rice ? RICE.seepage : 0) : 0;
    const rainFactor = i < 7 ? 1 : farRainFactor;
    const rainEff = effectiveRain(w.rain) * rainFactor;
    const b = bucket(das);
    const p0 = rice ? null : (ROOT[crop.id] || [1, 0.5])[1];
    const crit = active && !crop.perennial ? criticalNow(crop, das, 0) : [];
    const raw = rice ? b.raw : pAdjusted(p0, etc) * b.taw;
    const threshold = raw * strict * (crit.length ? 0.75 : 1);
    const actions = [];

    const drBefore = dr;
    const closed = canal?.enabled ? isClosed(closures, s) : null;
    const turn = canal?.enabled ? turnOn(canal, s) : null;
    const daysToNextTurn = (from) => {
      for (let k = 1; k <= 60; k++) {
        const s2 = ymd(addDays(today, from + k));
        const t2 = turnOn(canal, s2);
        if (t2 && !t2.blocked && !isClosed(closures, s2)) return k;
      }
      return 60;
    };
    const nextUsableTurn = () => {
      for (let k = 1; k <= 3 && i + k < horizon + 3; k++) {
        const s2 = ymd(addDays(today, i + k));
        const t2 = turnOn(canal, s2);
        if (t2 && !t2.blocked && !isClosed(closures, s2)) return k;
      }
      return null;
    };

    if (active) {
      // 1. canal turn. Take it when the soil would get too dry before the next turn the canal can
      //    actually deliver (closures and rotation included); then fill the root zone back up.
      if (turn && !turn.blocked && !closed && canalCusec > 0) {
        canalHoursOffered += turn.hours;
        const gap = daysToNextTurn(i);
        let need = dr, peak = dr, dry = dr, peakDry = dr;
        for (let k = 0; k < gap; k++) {
          const s2 = ymd(addDays(today, i + k));
          const w2 = wByDate[s2] || { et0: w.et0, rain: 0 };
          const das2 = dasOf(s2);
          const use2 = kcAt(crop, das2) * w2.et0 + (rice ? RICE.seepage : 0);
          need = Math.max(0, need + use2 - effectiveRain(w2.rain) * (i + k < 7 ? 1 : farRainFactor));
          dry += use2;
          peak = Math.max(peak, need);
          peakDry = Math.max(peakDry, dry);
        }
        const beforeClosure = gap > (Number(canal.cycleDays) || 7);
        if (peak > threshold * 0.9 || beforeClosure) {
          // leave room for rain expected in the next two days, so it isn't wasted (or waterlogs)
          const rainRoom = beforeClosure ? 0 : Math.min(0.3 * raw, [1, 2].reduce((a, k2) => a + effectiveRain((wByDate[ymd(addDays(today, i + k2))] || {}).rain || 0) * (i + k2 < 7 ? 1 : farRainFactor), 0));
          const fillTo = dr + etc - rainEff - rainRoom;
          const needGross = Math.max(0, fillTo) / eff;
          const perHour = mmFromM3(canalCusec * reliability * M3_PER_CUSEC_HOUR, acres);
          const useHours = beforeClosure ? turn.hours : Math.min(turn.hours, needGross / perHour);
          const net = Math.min(useHours * perHour * eff, Math.max(0, fillTo));
          dr = Math.max(0, dr - net);
          canalHoursUsed += useHours;
          actions.push({ type: "canal", start: turn.start, hours: useHours, turnHours: turn.hours, netMm: net, full: useHours >= turn.hours - 0.05, beforeClosure, gap });
        } else {
          actions.push({ type: "canal-skip", start: turn.start, turnHours: turn.hours, gap, reason: peakDry > threshold * 0.9 || days.slice(-3).some((x) => x.rain >= 5) || rainEff > 0 ? "rain" : "moist" });
        }
      } else if (turn && (turn.blocked || closed)) {
        actions.push({ type: "canal-closed", why: closed ? (closed.kind === "yours" ? "yours" : "closure") : "rotation", closure: closed });
      }

      // 2. tubewell: only if the soil would pass the safe limit today
      let projected = dr + etc - rainEff;
      if (projected > threshold) {
        const k = canal?.enabled ? nextUsableTurn() : null;
        // wait for tomorrow's canal turn if one day of slight dryness is all it costs (never in a critical stage)
        const canWait = k === 1 && !crit.length && projected <= raw * 1.1;
        if (canWait) {
          actions.push({ type: "wait-canal" });
        } else if (twOk) {
          // leave room for rain expected in the next two days
          const rainSoon = [1, 2].reduce((a, k2) => a + effectiveRain((wByDate[ymd(addDays(today, i + k2))] || {}).rain || 0) * (i + k2 < 7 ? 1 : farRainFactor), 0);
          const target = Math.min(rainSoon, 0.3 * raw);
          const needGross = Math.max(0, projected - target) / eff;
          const maxH = Number(tubewell.maxHoursPerDay) || 24;
          const h = Math.min(maxH, hoursFor(needGross, acres, Number(tubewell.cusec)));
          if (h >= 0.25) {
            const net = (h * Number(tubewell.cusec) * M3_PER_CUSEC_HOUR / (acres * M3_PER_ACRE_MM)) * eff;
            dr = Math.max(0, dr - net);
            tubeHours += h;
            cost += h * (Number(tubewell.costPerHour) || 0);
            actions.push({ type: "tubewell", hours: h, netMm: net, capped: h >= maxH - 0.01 });
          }
        } else {
          actions.push({ type: "no-water" });
        }
      }
    }

    dr = Math.min(b.taw, Math.max(0, dr + etc - rainEff));
    const stress = active && dr > raw;
    if (stress) stressDays++;
    days.push({
      date: s, i, das, stage: st.key, active, kc, et0: w.et0, rain: w.rain, rainEff, etc,
      tmax: w.tmax, tmin: w.tmin, rainProb: w.prob, code: w.code,
      taw: b.taw, raw, threshold, dr, fill: b.taw ? 1 - dr / b.taw : 1, fillStart: b.taw ? Math.max(0, 1 - drBefore / b.taw) : 1,
      status: !active ? "idle" : stress ? "stress" : dr > threshold * 0.8 ? "watch" : "ok",
      critical: crit, actions, forecastDay: i < 7, missing: Boolean(w.missing),
    });
  }

  // ---------- messages ----------
  if (droughtNext) notes.push({ kind: "drought", p: ml.pDrought, month: ml.droughtMonth });
  if (observedDry) notes.push({ kind: "observed", category: ml.observed });
  if (stressHigh) notes.push({ kind: "stress" });
  const upcoming = closures.filter((c) => c.to >= todayStr).sort((a, b) => a.from.localeCompare(b.from))[0];
  if (upcoming) {
    // Rough tubewell need for the whole closure: start full (after the last turn), no rain,
    // ET0 = average of the forecast days, let the soil use its safe share, the tubewell gives the rest.
    const len = daysBetween(upcoming.from, upcoming.to) + 1;
    const fc = (weather || []).filter((w) => w.date >= todayStr);
    const et0Avg = fc.length ? fc.reduce((a, w) => a + w.et0, 0) / fc.length : 0;
    let use = 0, das0 = null;
    for (let k = 0; k < len; k++) {
      const s2 = ymd(addDays(new Date(`${upcoming.from}T12:00:00`), k));
      const das = dasOf(s2);
      if (das0 == null) das0 = das;
      const st2 = crop.perennial ? { key: "mid" } : stageAt(crop, das);
      if (!crop.perennial && (das < 0 || st2.key === "done")) continue;
      use += kcAt(crop, das) * et0Avg + (rice ? RICE.seepage : 0);
    }
    const b0 = bucket(das0 ?? 0);
    const allow = rice ? b0.raw : (ROOT[crop.id] || [1, 0.5])[1] * b0.taw * strict;
    const netNeed = Math.max(0, use - allow);
    const closureTubeHours = twOk ? hoursFor(netNeed / eff, acres, Number(tubewell.cusec)) : null;
    notes.push({ kind: "closure", closure: upcoming, startsIn: daysBetween(todayStr, upcoming.from), length: len, cropUseMm: use, netNeedMm: netNeed, closureTubeHours });
  }
  if (!twOk && stressDays) notes.push({ kind: "noTubewell", stressDays });
  if (!canal?.enabled && !twOk) notes.push({ kind: "noSource" });
  if (rice) notes.push({ kind: "rice" });

  const next = days.flatMap((d) => d.actions.filter((a) => a.type === "canal" || a.type === "tubewell").map((a) => ({ ...a, date: d.date, i: d.i })))[0] || null;

  return {
    crop, acres, eff, days, closures, notes, next, drStart, startNote,
    totals: { tubeHours, canalHoursUsed, canalHoursOffered, cost, stressDays, tubeM3: tubeHours * (Number(tubewell?.cusec) || 0) * M3_PER_CUSEC_HOUR },
    harvestIn: crop.perennial ? null : totalDays(crop) - dasOf(todayStr),
    endStr,
  };
}

// Open-Meteo: past days (to replay since the last watering) + 14 forecast days.
export async function fetchWeather(lat, lon, pastDays, signal) {
  const past = Math.min(92, Math.max(1, pastDays));
  const url = "https://api.open-meteo.com/v1/forecast"
    + `?latitude=${lat}&longitude=${lon}`
    + "&daily=et0_fao_evapotranspiration,precipitation_sum,temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code"
    + `&past_days=${past}&forecast_days=14&timezone=Asia%2FKarachi`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`Weather service ${r.status}`);
  const j = await r.json();
  const d = j.daily || {};
  return (d.time || []).map((date, i) => ({
    date,
    et0: Number(d.et0_fao_evapotranspiration?.[i] ?? 0),
    rain: Number(d.precipitation_sum?.[i] ?? 0),
    tmax: d.temperature_2m_max?.[i] ?? null,
    tmin: d.temperature_2m_min?.[i] ?? null,
    prob: d.precipitation_probability_max?.[i] ?? null,
    code: d.weather_code?.[i] ?? null,
  }));
}

// Calendar file (.ics) so the turns and tubewell runs show up as phone reminders.
export function toIcs(plan, title = "AgriWatch") {
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = (dateStr, hhmm) => `${dateStr.replace(/-/g, "")}T${(hhmm || "06:00").replace(":", "")}00`;
  const addHours = (dateStr, hhmm, h) => {
    const [H, M] = (hhmm || "06:00").split(":").map(Number);
    const d = new Date(`${dateStr}T${pad(H)}:${pad(M)}:00`);
    d.setMinutes(d.getMinutes() + Math.round(h * 60));
    return `${ymd(d).replace(/-/g, "")}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  };
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AgriWatch//Irrigation//EN", "CALSCALE:GREGORIAN"];
  for (const d of plan.days) {
    for (const a of d.actions) {
      if (a.type !== "canal" && a.type !== "tubewell") continue;
      const start = a.type === "canal" ? a.start : "07:00";
      const what = a.type === "canal" ? `Canal turn: use ${a.hours.toFixed(1)} h` : `Run tubewell ${a.hours.toFixed(1)} h`;
      lines.push("BEGIN:VEVENT",
        `UID:${d.date}-${a.type}@agriwatch`,
        `DTSTART;TZID=Asia/Karachi:${stamp(d.date, start)}`,
        `DTEND;TZID=Asia/Karachi:${addHours(d.date, start, Math.max(0.5, a.hours))}`,
        `SUMMARY:${title}: ${what}`,
        "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", `DESCRIPTION:${what}`, "END:VALARM",
        "END:VEVENT");
    }
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
