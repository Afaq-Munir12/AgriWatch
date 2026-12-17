// Pure helpers for the irrigation agent (no network, no Vite env): testable with node --test.

// What the agent supports (irrigation_backend/app/schemas.py).
export const CROPS = ["wheat", "cotton", "rice", "sugarcane"];
export const SOILS = ["sandy", "sandy_loam", "loam", "silt_loam", "clay"];
export const WATER_SOURCES = ["canal", "tubewell", "canal_and_tubewell", "rainfed"];
export const usesCanal = (source) => source === "canal" || source === "canal_and_tubewell";
export const usesTubewell = (source) => source === "tubewell" || source === "canal_and_tubewell";

/** Today's date in Pakistan (the API checks logs against Asia/Karachi). */
export function todayPk(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(now);
}

/** Farm form values -> API body (FarmInput). Throws a readable error for missing parts. */
export function toFarmInput(form) {
  const num = (v) => (v === "" || v == null ? null : Number(v));
  const body = {
    name: form.name?.trim() || null,
    district: form.district,
    latitude: num(form.latitude),
    longitude: num(form.longitude),
    crop: form.crop,
    sowing_date: form.sowing_date,
    soil_texture: form.soil_texture,
    water_source: form.water_source,
    canal_turn_weekday: usesCanal(form.water_source) ? num(form.canal_turn_weekday) : null,
    area_acres: num(form.area_acres),
    tubewell_discharge_lps: usesTubewell(form.water_source) ? num(form.tubewell_discharge_lps) : null,
    language: form.language || "ur",
  };
  const missing = [];
  if (!body.district) missing.push("district");
  if (!Number.isFinite(body.latitude) || !Number.isFinite(body.longitude)) missing.push("location");
  if (!CROPS.includes(body.crop)) missing.push("crop");
  if (!body.sowing_date) missing.push("sowing_date");
  if (!(body.area_acres > 0)) missing.push("area_acres");
  if (usesCanal(body.water_source) && body.canal_turn_weekday == null) missing.push("canal_turn_weekday");
  if (missing.length) throw Object.assign(new Error("missing"), { missing });
  return body;
}
