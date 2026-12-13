// ============================================================
// AgriWatch forecast data adapter
// ------------------------------------------------------------
// The portal pages call v3(role, path). This adapter answers those calls from
// the public AgriWatch Forecast API (FastAPI on Vercel, fed by the automated
// pipeline), so the same screens work on localhost AND the deployed website.
//
//   VITE_FORECAST_API_URL   default https://agriwatch-pipeline.vercel.app
//   VITE_USE_LEGACY_V3=true use the old local backend (/v3/<role>/...) instead
//
// Supported paths (same response shapes as the old backend):
//   directory                       -> {items, district_id, default_tehsil}
//   forecast/<loc_id>               -> {forecast, crop, health, rain30, location}
//   national?level=&province=       -> {summary, provinces, items}
//   history/<loc_id>?months=        -> {forecasts, crop_stress, crop_health, rainfall_30d, verification}
// Farmers and the public only see their registered district (as before).
// ============================================================
import { supabase } from "../supabase/config";

export const FORECAST_API = (import.meta.env.VITE_FORECAST_API_URL || "https://agriwatch-pipeline.vercel.app").replace(/\/$/, "");
const LEGACY = String(import.meta.env.VITE_USE_LEGACY_V3 || "").toLowerCase() === "true";
const legacyBase = (import.meta.env.VITE_V3_API_BASE_URL || "").replace(/\/$/, "");

async function fetchJson(path) {
  const r = await fetch(`${FORECAST_API}${path}`, { headers: { Accept: "application/json" } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.detail || `Forecast service unavailable (${r.status})`);
  return j;
}

// ---------- fast, shared caching ----------
// Forecasts change once a day, so every answer is kept:
//  * in memory for 5 minutes, and requests for the same path share one download
//    (the NDMA map used to fetch the same layer three times at once);
//  * the location list and map layers also in localStorage, so a returning visitor
//    sees the map instantly while a fresh copy downloads quietly in the background.
const MEMORY_TTL = 5 * 60 * 1000;
const STORE_TTL = 30 * 60 * 1000;      // after this the stored copy is shown, then refreshed
const STORE_MAX_AGE = 3 * 24 * 3600e3; // never show a stored copy older than this
const STORE_PREFIX = "aw_fc_cache_v1:";
const memory = new Map(); // path -> { at, promise }

const persistable = (path) => path === "/locations" || /^\/map\/[a-z_0-9]+$/.test(path);
function readStore(path) {
  try {
    const x = JSON.parse(localStorage.getItem(STORE_PREFIX + path) || "null");
    return x && Date.now() - x.at < STORE_MAX_AGE ? x : null;
  } catch { return null; }
}
function writeStore(path, data) {
  try { localStorage.setItem(STORE_PREFIX + path, JSON.stringify({ at: Date.now(), data })); }
  catch { // storage full: drop older forecast copies and try once more
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(STORE_PREFIX)).forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(STORE_PREFIX + path, JSON.stringify({ at: Date.now(), data }));
    } catch { /* storage unavailable */ }
  }
}
function download(path) {
  const entry = { at: Date.now() };
  entry.promise = fetchJson(path).then((data) => {
    if (persistable(path)) writeStore(path, data);
    return data;
  }).catch((e) => {
    if (memory.get(path) === entry) memory.delete(path);
    throw e;
  });
  memory.set(path, entry);
  return entry.promise;
}
function cachedJson(path) {
  const hit = memory.get(path);
  if (hit && Date.now() - hit.at < MEMORY_TTL) return hit.promise;
  if (persistable(path)) {
    const stored = readStore(path);
    if (stored) {
      const stale = Date.now() - stored.at > STORE_TTL;
      if (stale) download(path).catch(() => {}); // refresh quietly; this visit uses the stored copy
      const entry = { at: stale ? 0 : stored.at, promise: Promise.resolve(stored.data) };
      if (!stale) memory.set(path, entry);
      return entry.promise;
    }
  }
  return download(path).catch((e) => {
    const stored = persistable(path) && readStore(path); // offline: last good copy beats an error
    if (stored) return stored.data;
    throw e;
  });
}
// A page leaving must not cancel a download other pages share: each caller only stops waiting.
function withSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const stop = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}
const getJson = (path, signal) => withSignal(cachedJson(path), signal);

// ---------- cached look-ups ----------
let locationsPromise = null;
function allLocations(signal) {
  if (!locationsPromise) {
    locationsPromise = cachedJson("/locations").then((rows) => rows.map(withHierarchy)).catch((e) => {
      locationsPromise = null;
      throw e;
    });
  }
  return withSignal(locationsPromise, signal);
}

/** Start downloading the shared forecast data early (e.g. right after sign-in), when the browser is idle. */
export function warmForecastData(layers = ["rainfall_drought"]) {
  const go = () => { allLocations().catch(() => {}); layers.forEach((l) => cachedJson(`/map/${l}`).catch(() => {})); };
  if (typeof window !== "undefined" && "requestIdleCallback" in window) window.requestIdleCallback(go, { timeout: 2500 });
  else setTimeout(go, 600);
}

// District / tehsil links (from the API; derived from the id when missing).
function withHierarchy(r) {
  const out = { ...r };
  if (!out.dist_id && r.level === "district") out.dist_id = r.loc_id;
  if (!out.dist_id && r.level === "tehsil") {
    const m = /^TEH_PK(\d{3})\d+$/.exec(r.loc_id || "");
    if (m) out.dist_id = `DIST_PK${m[1]}`;
  }
  if (!out.teh_id && r.level === "tehsil") out.teh_id = r.loc_id;
  if (!out.dist_id && out.teh_id) {
    const t = /^TEH_PK(\d{3})\d+$/.exec(out.teh_id);
    if (t) out.dist_id = `DIST_PK${t[1]}`;
  }
  return out;
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z]/g, "");

/**
 * Save a farmer's / public user's exact forecast area to their account (works on every device).
 * Kept on the login account (always allowed) and, where possible, on their sign-up record.
 */
export async function saveMyArea(role, { loc_id, tehsil = "", city = "" }) {
  const { data: u, error } = await supabase.auth.updateUser({ data: { forecast_loc_id: loc_id, tehsil: tehsil || null, city: city || null } });
  if (error) throw error;
  const uid = u?.user?.id;
  if (uid) {
    try {
      let r = await supabase.from("website_signup_requests").update({ tehsil: tehsil || null, city: city || null }).eq("user_id", uid).eq("role", role);
      if (r.error) await supabase.from("website_signup_requests").update({ tehsil: tehsil || null }).eq("user_id", uid).eq("role", role);
    } catch { /* the account copy above is what the forecast pages read */ }
  }
  return true;
}

/** All 1,340 modeled places (districts, tehsils, towns) — public, no sign-in needed. */
export const modeledLocations = (signal) => allLocations(signal);
/** One whole map layer (shared, cached download). */
export const mapLayer = (layer, signal) => getJson(`/map/${layer}`, signal);

async function registeredArea(role) {
  if (role === "pdma") return null;
  try {
    const { data } = await supabase.auth.getSession();
    const user = data?.session?.user;
    if (!user?.id) return null;
    const meta = user.user_metadata || {};
    let res = await supabase.from("website_signup_requests").select("district, tehsil, city").eq("user_id", user.id).eq("role", role).maybeSingle();
    if (res.error) res = await supabase.from("website_signup_requests").select("district, tehsil").eq("user_id", user.id).eq("role", role).maybeSingle();
    const p = res.data || null;
    if (!p) return meta.district ? { district: meta.district, tehsil: meta.tehsil || "", city: meta.city || "", loc_id: meta.forecast_loc_id || "" } : null;
    return { ...p, city: p.city || meta.city || "", loc_id: meta.forecast_loc_id || "" };
  } catch {
    return null;
  }
}

// ---------- V3 rainfall-drought row in the shape the UI expects ----------
const LEVEL_GROUP = { normal: 0, drought: 1, severe: 2 };
const SPI_LABELS = ["Normal / Wet", "Mild", "Moderate", "Severe", "Extreme"];
const monthsBack = (iso, n) => {
  const d = new Date(`${String(iso || "").slice(0, 7)}-01T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null; // never crash a whole page on one missing month
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 10);
};
export function spiClassOf(spi) {
  const s = Number(spi);
  if (!Number.isFinite(s)) return null;
  return s <= -2 ? 4 : s <= -1.5 ? 3 : s <= -1 ? 2 : s <= -0.5 ? 1 : 0;
}
export function toRow(fc, loc = {}) {
  if (!fc) return null;
  const group = LEVEL_GROUP[fc.warning_level] ?? 0;
  const cls = spiClassOf(fc.predicted_spi);
  const t = String(fc.target_month || "").slice(0, 10);
  return {
    ...loc,
    loc_id: fc.loc_id,
    target_date: t,
    p_drought: fc.p_drought,
    p_severe_extreme: fc.p_severe,
    predicted_spi: fc.predicted_spi,
    spi_lower: fc.spi_lower,
    spi_upper: fc.spi_upper,
    warning_group: group,
    binary_warning: group >= 1,
    severe_warning: group >= 2,
    predicted_class_from_spi: cls,
    spi_severity_label: cls == null ? "—" : SPI_LABELS[cls],
    warning_spi_review_required: group >= 1 && Number(fc.predicted_spi) > -1,
    environment_observation_month: monthsBack(t, 2),
    nasa_observation_month: monthsBack(t, 1),
    forecast_generated_utc: String(fc.issued_at || t),
    forecast_status: fc.forecast_status,
  };
}
// Crop-stress (V4A-RT) row coloured with the same 3-level scale
export function cropToRow(c, loc = {}) {
  const group = { low: 0, medium: 1, high: 2 }[c.risk_level] ?? 0;
  return { ...loc, loc_id: c.loc_id, p_drought: c.p_stress, warning_group: group, predicted_class_from_spi: group * 2,
           risk_level: c.risk_level, p_serious: c.p_serious, method: c.method, target_date: String(c.target_month || "").slice(0, 10) };
}

// Observed drought (SPI-3 / SPI-6 from NASA IMERG; the level is the worse of the two). Not assessed → no row.
// Levels: 0 no drought · 1 drought watch (mildly dry, SPI −0.5…−1) · 2 moderate · 3 severe/extreme
const DROUGHT_GROUP = { mild: 1, moderate: 2, severe: 3, extreme: 3 };
export function droughtToRow(d, loc = {}) {
  if (!d || !d.assessed || d.category === "not assessed") return null;
  // the driest of the two windows, matching how the level is set
  const both = [d.spi_3, d.spi_6].filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
  const spi = both.length ? Math.min(...both) : null;
  const group = DROUGHT_GROUP[d.category] ?? 0;
  return { ...loc, loc_id: d.loc_id, warning_group: group, binary_warning: group >= 2, severe_warning: group >= 3, watch: group === 1,
           p_drought: null, predicted_spi: spi, predicted_class_from_spi: spiClassOf(spi), spi_3: d.spi_3, spi_6: d.spi_6,
           pct_6m: d.pct_6m, category: d.category, target_date: String(d.month || "").slice(0, 10), observed: true };
}

// ---------- endpoint emulation ----------
async function directory(role, signal) {
  const [rows, area] = await Promise.all([allLocations(signal), registeredArea(role)]);
  let items = rows;
  let district = null;
  if (area?.district) {
    const want = norm(area.district);
    district = rows.find((r) => r.level === "district" && norm(r.name) === want)
      || rows.find((r) => r.level === "district" && (norm(r.name).includes(want) || want.includes(norm(r.name))));
    if (district) items = rows.filter((r) => r.dist_id === district.loc_id);
  }
  return { items, district_id: district?.loc_id || null, default_tehsil: area?.tehsil || "", default_city: area?.city || "", default_loc_id: area?.loc_id || "",
           // registered before the area picker existed: no exact forecast area saved yet
           needs_area: Boolean(area && district && !area.loc_id) };
}

async function forecast(id, signal) {
  const x = await getJson(`/forecast/${encodeURIComponent(id)}`, signal);
  const loc = withHierarchy(x.location || {});
  const crop = x.crop_stress_forecast && !x.crop_stress_forecast.note ? x.crop_stress_forecast : null;
  return {
    forecast: toRow(x.rainfall_drought_forecast, loc),
    crop,
    crop_note: x.crop_stress_forecast?.note || null,
    health: x.crop_health_measured,
    rain30: x.rainfall_last_30_days,
    drought: x.drought_now || null,
    location: loc,
  };
}

// rows for a whole layer are built once per download and shared by every filter
const builtLayers = new WeakMap();
function layerRows(rows, map, layer) {
  let hit = builtLayers.get(map);
  if (hit && hit.rows === rows) return hit.items;
  const byId = new Map(rows.map((r) => [r.loc_id, r]));
  const make = layer === "crop_stress" ? cropToRow : layer === "drought_now" ? droughtToRow : toRow;
  // /map rows carry no month of their own: the whole layer is for map.month_or_date
  const items = (map.data || []).map((d) => make({ target_month: map.month_or_date, month: map.month_or_date, ...d }, byId.get(d.loc_id) || {})).filter(Boolean);
  builtLayers.set(map, { rows, items });
  return items;
}

async function national(query, signal, layer = "rainfall_drought") {
  const p = new URLSearchParams(query);
  const level = p.get("level") || "";
  const province = p.get("province") || "";
  const [rows, map] = await Promise.all([allLocations(signal), getJson(`/map/${layer}`, signal)]);
  const all = layerRows(rows, map, layer);
  const items = all.filter((r) => (!level || r.level === level) && (!province || r.province === province));
  const provinces = [...new Set(rows.map((r) => r.province).filter(Boolean))].sort();
  return {
    layer,
    month: map.month_or_date,
    summary: layer === "drought_now" ? {
      locations: items.length,
      drought_warnings: items.filter((r) => r.warning_group >= 2).length,
      severe_warnings: items.filter((r) => r.warning_group >= 3).length,
      watch: items.filter((r) => r.warning_group === 1).length,
      no_warning: items.filter((r) => r.warning_group === 0).length,
    } : {
      locations: items.length,
      drought_warnings: items.filter((r) => r.warning_group >= 1).length,
      severe_warnings: items.filter((r) => r.warning_group >= 2).length,
      no_warning: items.filter((r) => r.warning_group === 0).length,
    },
    provinces,
    items,
  };
}

async function history(id, query, signal) {
  const p = new URLSearchParams(query);
  const months = Math.min(120, Number(p.get("months")) || 24);
  return getJson(`/history/${encodeURIComponent(id)}?months=${months}&days=${Math.min(365, months * 31)}`, signal);
}

export async function v3(role, path, signal) {
  if (LEGACY) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) throw Error("Sign in through your original AgriWatch account.");
    const r = await fetch(`${legacyBase}/v3/${role}/${path}`, { headers: { Authorization: `Bearer ${data.session.access_token}` }, signal, cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(j.detail || `Forecast unavailable (${r.status})`);
    return j;
  }
  const [route, query = ""] = path.split("?");
  if (route === "directory") return directory(role, signal);
  if (route.startsWith("forecast/")) return forecast(decodeURIComponent(route.slice(9)), signal);
  if (route === "national") return national(query, signal, new URLSearchParams(query).get("layer") || "rainfall_drought");
  if (route.startsWith("history/")) return history(decodeURIComponent(route.slice(8)), query, signal);
  throw Error(`Unknown forecast request: ${path}`);
}

// Direct helpers for the new screens
export const forecastApi = {
  accuracy: (model, signal) => getJson(`/accuracy${model ? `?model=${model}` : ""}`, signal),
  status: (signal) => getJson("/pipeline/status?limit=30", signal),
  health: (signal) => getJson("/health", signal),
};
