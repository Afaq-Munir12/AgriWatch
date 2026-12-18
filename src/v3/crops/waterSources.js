// Canals, watercourses and wells near a field, from OpenStreetMap (ODbL), read live through the
// Overpass API in the farmer's browser and cached on the phone (canals rarely change).
//
// What OSM has for Pakistan: main canals, branches, distributaries and minors are mapped well as
// waterway=canal; many watercourses (khaal) as waterway=ditch. Private tubewells are almost never
// mapped (Pakistan has over a million), so the farmer marks their own tubewell on the map.

import { CANALS } from "./canalCalendar.js";

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
// Free public servers are often busy (429) or slow: cap each try, then go round once more.
const TRY_MS = 25000;
const ROUNDS = 2;
const CACHE_KEY = "aw_water_osm_v1";
const CACHE_DAYS = 30;
export const CANAL_RADIUS_M = 12000;
export const DITCH_RADIUS_M = 3000;
export const WELL_RADIUS_M = 5000;

export const OSM_ATTRIBUTION = "Canals and wells © OpenStreetMap contributors (ODbL)";

function query(lat, lon) {
  return `[out:json][timeout:25];(
  way["waterway"="canal"](around:${CANAL_RADIUS_M},${lat},${lon});
  way["waterway"="ditch"](around:${DITCH_RADIUS_M},${lat},${lon});
  node["man_made"="water_well"](around:${WELL_RADIUS_M},${lat},${lon});
  node["man_made"="pumping_station"](around:${WELL_RADIUS_M},${lat},${lon});
);out geom tags;`;
}

const cacheKey = (lat, lon) => `${lat.toFixed(2)},${lon.toFixed(2)}`;
function readCache(k) {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
    const hit = all[k];
    if (hit && Date.now() - hit.t < CACHE_DAYS * 864e5) return hit.d;
  } catch { /* storage off */ }
  return null;
}
function writeCache(k, d) {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
    const keys = Object.keys(all);
    if (keys.length > 12) delete all[keys[0]]; // keep the phone's storage small
    all[k] = { t: Date.now(), d };
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch { /* storage full or off: just don't cache */ }
}

// Keep only what the map needs, so the cache stays small.
function slim(json) {
  const ways = [], wells = [];
  for (const e of json.elements || []) {
    if (e.type === "way" && e.geometry?.length > 1) {
      ways.push({
        id: e.id,
        kind: e.tags?.waterway === "ditch" ? "ditch" : "canal",
        name: e.tags?.name || e.tags?.["name:en"] || "",
        nameUr: e.tags?.["name:ur"] || "",
        pts: e.geometry.map((g) => [+g.lat.toFixed(5), +g.lon.toFixed(5)]),
      });
    } else if (e.type === "node") {
      wells.push({ id: e.id, lat: e.lat, lon: e.lon, kind: e.tags?.man_made, name: e.tags?.name || "" });
    }
  }
  return { ways, wells };
}

export async function fetchWaterNear(lat, lon, signal) {
  const k = cacheKey(lat, lon);
  const cached = readCache(k);
  if (cached) return { ...cached, cached: true };
  let lastErr;
  for (let round = 0; round < ROUNDS; round++) {
    if (round) await new Promise((ok) => setTimeout(ok, 3000));
    for (const url of ENDPOINTS) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const ctl = new AbortController();
      const stop = () => ctl.abort();
      const timer = setTimeout(stop, TRY_MS);
      signal?.addEventListener("abort", stop, { once: true });
      try {
        const r = await fetch(url, { method: "POST", body: new URLSearchParams({ data: query(lat, lon) }), signal: ctl.signal });
        if (!r.ok) throw new Error(`Map data service ${r.status}`);
        const d = slim(await r.json()); // a busy server can answer 200 with an HTML page: json() throws, try the next
        writeCache(k, d);
        return d;
      } catch (e) {
        if (signal?.aborted) throw e;
        lastErr = e;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
      }
    }
  }
  throw lastErr || new Error("Map data service unavailable");
}

// ---------- distances ----------
const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
export function metres(a, b) {
  const x = rad(b[1] - a[1]) * Math.cos(rad((a[0] + b[0]) / 2));
  const y = rad(b[0] - a[0]);
  return Math.sqrt(x * x + y * y) * R;
}
// nearest point on a polyline (flat projection is fine at a few km)
export function nearestOnLine(p, pts) {
  const kx = Math.cos(rad(p[0])) * R * Math.PI / 180, ky = R * Math.PI / 180;
  let best = { d: Infinity, at: pts[0] };
  for (let i = 1; i < pts.length; i++) {
    const ax = (pts[i - 1][1] - p[1]) * kx, ay = (pts[i - 1][0] - p[0]) * ky;
    const bx = (pts[i][1] - p[1]) * kx, by = (pts[i][0] - p[0]) * ky;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    let t = L ? -(ax * dx + ay * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx, cy = ay + t * dy, d = Math.hypot(cx, cy);
    if (d < best.d) best = { d, at: [p[0] + cy / ky, p[1] + cx / kx] };
  }
  return best;
}

// ---------- link a mapped canal to the closure calendar ----------
const norm = (s) => String(s || "").toLowerCase().replace(/\b(canal|link|feeder|branch|nahar|nehar|wah)\b/g, " ").replace(/[^a-z]/g, "");
const ALIASES = {
  ljc: ["lowerjhelum"], ujc: ["upperjhelum"], ucc: ["upperchenab"], lcc: ["lowerchenab"], rql: ["rasulqadirabad"],
  qbl: ["qadirabadballoki", "qadirabadbalokilink", "qadirabadbaloki"], cbdc: ["centralbaridoab"], lbdc: ["lowerbaridoab"],
  bsl: ["ballokisulemanki", "balokisulemanki"], upc: ["upperpakpattan"], lpc: ["lowerpakpattan"], esc: ["easternsadiqia", "sadiqia"],
  ubc: ["upperbahawal"], lbc: ["lowerbahawal"], thal: ["thal"], trimmu: ["trimmu", "haveli"], sidhnai: ["sidhnai", "sidhnaimailsi", "mailsi"],
  jhang: ["jhang"], panjnad: ["panjnad", "abbasia"], taunsa: ["muzaffargarh", "dgkhan", "deraghazikhan", "tpl", "taunsapanjnad"],
  guddu: ["ghotki", "begari", "begarisindh", "desertpat", "desert", "pat", "rainee", "raini"],
  sukkur: ["nara", "rohri", "khairpur", "khairpureast", "khairpurwest", "dadu", "rice", "northwestern", "kirthar"],
  kotri: ["phuleli", "oldphuleli", "newphuleli", "akram", "pinyari"], kb: ["kalribaghar", "kalri"],
};
export function matchCalendarCanal(osmName) {
  const n = norm(osmName);
  if (!n) return null;
  for (const c of CANALS) {
    const keys = [norm(c.en), ...(ALIASES[c.id] || [])].filter((k) => k.length >= 4);
    // short names ("nara", "rice", "thal") must match exactly; longer ones may start the name
    if (keys.some((k) => n === k || (k.length >= 7 && n.startsWith(k)))) return c;
  }
  return null;
}

// Nearest named channels to the field (one entry per name), nearest watercourse, nearest mapped wells.
export function summarise(data, field) {
  if (!data || !field) return { canals: [], ditch: null, wells: [] };
  const byName = new Map();
  let ditch = null;
  for (const w of data.ways) {
    const near = nearestOnLine(field, w.pts);
    if (w.kind === "ditch") {
      if (!ditch || near.d < ditch.d) ditch = { ...near, way: w };
      continue;
    }
    const key = w.name || `#unnamed`;
    const prev = byName.get(key);
    if (!prev || near.d < prev.d) byName.set(key, { ...near, way: w, name: w.name, nameUr: w.nameUr, calendar: matchCalendarCanal(w.name) });
  }
  const canals = [...byName.values()].sort((a, b) => a.d - b.d).slice(0, 6);
  const wells = (data.wells || []).map((x) => ({ ...x, d: metres(field, [x.lat, x.lon]) })).sort((a, b) => a.d - b.d).slice(0, 5);
  return { canals, ditch, wells };
}

export const km = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
