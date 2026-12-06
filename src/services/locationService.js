// ============================================================
// Pakistan location hierarchy for sign-up (District → Tehsil → City)
// ------------------------------------------------------------
// 1. Districts come from the AgriWatch FastAPI (`/districts`) so the saved
//    name is exactly the one the forecast model uses (Signup.jsx loads it).
// 2. Tehsils / cities come from the FastAPI too when a public locations
//    endpoint is configured:  VITE_LOCATIONS_API=/v3/public/locations
//    Expected JSON: { items: [{ name, level: "district"|"tehsil"|"settlement",
//                     district?: "Rawalpindi", dist_id?, loc_id?, province? }] }
//    (the same rows as the V3 `directory`, just without sign-in).
// 3. Otherwise (or if that call fails) the built-in official list is used
//    (src/data/pk-districts-tehsils.json, from `pakistan-address`, MIT, 177 districts / 683 tehsils, BoR + PBS census
//    2023 + OCHA COD-AB) and a 136-city list from `pak-geodata` (MIT).
// Users can always type a tehsil / village that is not listed.
// ============================================================
import cityRows from "../data/pk-cities.json";

const PROVINCE_NAMES = {
  ajk: "Azad Kashmir", bl: "Balochistan", gb: "Gilgit-Baltistan", ict: "Islamabad",
  kp: "Khyber Pakhtunkhwa", kpk: "Khyber Pakhtunkhwa", pb: "Punjab", punjab: "Punjab",
  sd: "Sindh", sindh: "Sindh", balochistan: "Balochistan", islamabad: "Islamabad",
};

export const normKey = (v) =>
  String(v || "").toLowerCase()
    .replace(/\b(district|tehsil|taluka|sub-?division|agency)\b/g, "")
    .replace(/[^a-z]/g, "");

let indexPromise = null;

/** Built-in index: normalized district key → { name, province, tehsils[], cities[] } */
function loadBuiltInIndex() {
  if (!indexPromise) {
    // Bundled copy of the official list — no extra npm package needed.
    indexPromise = import("../data/pk-districts-tehsils.json").then((mod) => {
      const rows = (mod.default || mod).data;
      const byKey = new Map();
      for (const [provId, name, altNames, tehsils] of rows) {
        const entry = { name, alts: altNames, province: PROVINCE_NAMES[provId] || provId, tehsils, cities: [] };
        for (const k of [name, ...altNames]) byKey.set(normKey(k), entry);
      }
      for (const [city, district, prov] of cityRows) {
        const e = byKey.get(normKey(district)) || byKey.get(normKey(city));
        if (e && !e.cities.includes(city)) e.cities.push(city);
        else if (!e) byKey.set(normKey(district || city), { name: district || city, province: PROVINCE_NAMES[prov] || "", tehsils: [], cities: [city] });
      }
      return byKey;
    });
  }
  return indexPromise;
}

let apiPromise = null;
/** Rows of modeled places: the AgriWatch Forecast API by default, or VITE_LOCATIONS_API if set. */
function fetchRows() {
  const path = (import.meta.env.VITE_LOCATIONS_API || "").trim();
  if (!path) return import("../v3/api").then((m) => m.modeledLocations());
  const base = path.startsWith("http") ? "" : (import.meta.env.VITE_V3_API_BASE_URL || "").replace(/\/$/, "");
  return fetch(`${base}${path}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => (Array.isArray(j) ? j : j?.items));
}
/** Map(districtKey → { name, loc_id, province, tehsils[], tehsilIds{}, towns[{name,loc_id,tehsil}], cities[] }) or null */
function loadApiIndex() {
  if (!apiPromise) {
    apiPromise = fetchRows()
      .then((rows) => {
        if (!Array.isArray(rows) || !rows.length) return null;
        const dists = new Map(rows.filter((r) => r.level === "district").map((r) => [r.dist_id || r.loc_id, r]));
        const tehs = new Map(rows.filter((r) => r.level === "tehsil").map((r) => [r.teh_id || r.loc_id, r]));
        const map = new Map();
        const entry = (d) => {
          const k = normKey(d.name);
          if (!map.has(k)) map.set(k, { name: d.name, loc_id: d.loc_id, province: d.province || "", tehsils: [], tehsilIds: {}, towns: [], cities: [] });
          return map.get(k);
        };
        for (const d of dists.values()) entry(d);
        for (const r of rows) {
          const d = dists.get(r.dist_id) || (r.district ? { name: r.district, loc_id: "", province: r.province } : null);
          if (!d) continue;
          const e = entry(d);
          if (r.level === "tehsil" && !e.tehsils.includes(r.name)) { e.tehsils.push(r.name); e.tehsilIds[r.name] = r.loc_id; }
          if (r.level === "settlement" || r.level === "city") {
            e.towns.push({ name: r.name, loc_id: r.loc_id, tehsil: tehs.get(r.teh_id)?.name || "" });
            if (!e.cities.includes(r.name)) e.cities.push(r.name);
          }
        }
        map.forEach((e) => { e.tehsils.sort((a, b) => a.localeCompare(b)); e.towns.sort((a, b) => a.name.localeCompare(b.name)); e.cities.sort((a, b) => a.localeCompare(b)); });
        return map;
      })
      .catch(() => { apiPromise = null; return null; });
  }
  return apiPromise;
}

/** The 160 districts AgriWatch forecasts, as [{ id, name }] (null when the API is unreachable). */
export async function getModeledDistricts() {
  const api = await loadApiIndex();
  if (!api) return null;
  const seen = new Set();
  return [...api.values()].filter((e) => e.loc_id && !seen.has(e.name) && seen.add(e.name))
    .map((e) => ({ id: e.loc_id, name: e.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Everything the sign-up form needs for one district.
 * @returns {Promise<{ province, tehsils: string[], tehsilIds, towns: {name,loc_id,tehsil}[], cities: string[], districtId, source: "api"|"official"|"none" }>}
 */
export async function getDistrictLocations(districtName) {
  const k = normKey(districtName);
  const [api, builtIn] = await Promise.all([loadApiIndex(), loadBuiltInIndex().catch(() => new Map())]);
  const b = builtIn.get(k);
  const a = api?.get(k) || (api ? [...api.values()].find((e) => { const n = normKey(e.name); return n.startsWith(k) || k.startsWith(n); }) : null);
  if (a && (a.tehsils.length || a.towns.length)) {
    return { province: a.province || b?.province || "", tehsils: a.tehsils, tehsilIds: a.tehsilIds, towns: a.towns, cities: a.cities.length ? a.cities : b?.cities || [], districtId: a.loc_id, source: "api" };
  }
  if (b) return { province: b.province, tehsils: b.tehsils, tehsilIds: {}, towns: [], cities: b.cities, districtId: a?.loc_id || "", source: "official" };
  return { province: "", tehsils: [], tehsilIds: {}, towns: [], cities: [], districtId: "", source: "none" };
}

/** Province + searchable alternate names for each district name (district search list). */
export async function getDistrictMetaLookup() {
  const idx = await loadBuiltInIndex().catch(() => new Map());
  return (name) => {
    const e = idx.get(normKey(name));
    return { province: e?.province || "", keys: e ? [e.name, ...(e.alts || [])].map(normKey) : [] };
  };
}

/** Fallback district list when the FastAPI `/districts` call is unavailable. */
export async function getBuiltInDistricts() {
  const idx = await loadBuiltInIndex();
  const seen = new Set();
  return [...idx.values()].filter((e) => e.tehsils.length && !seen.has(e.name) && seen.add(e.name))
    .map((e, i) => ({ id: `pa-${i}`, name: e.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
