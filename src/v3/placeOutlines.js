// Real outlines for tehsils and towns, so the map can draw a place's actual shape.
//  * Tehsils: all 577, from the same official boundaries the forecasts are computed over
//    (OCHA/HDX COD-AB Pakistan, WFP SDI, 2022-09-02, CC BY-IGO; Earth Engine asset
//    agriwatch_locations_v2), keyed by loc_id. Loaded only when needed.
//  * Cities / towns: the town's outline from OpenStreetMap (Nominatim), fetched once and
//    kept on the device. Many small towns have no outline on OpenStreetMap; then the map
//    shows the 10 km circle the forecast actually uses.

let tehsilPromise = null;
/** Map loc_id → GeoJSON feature for every tehsil. */
export function tehsilOutlines() {
  if (!tehsilPromise) {
    tehsilPromise = import("../assets/pakistan-tehsils.geo.json")
      .then((m) => new Map(((m.default || m).features || []).map((f) => [f.properties.id, f])))
      .catch((e) => { tehsilPromise = null; throw e; });
  }
  return tehsilPromise;
}

const TOWN_KEY = "aw_town_outline_v1:";
const TOWN_TTL = 60 * 24 * 3600e3; // town borders barely change
const memory = new Map();
let queue = Promise.resolve(); // OpenStreetMap asks for at most one request per second

function toRad(d) { return (d * Math.PI) / 180; }
function km(a, b) {
  const dLat = toRad(b[0] - a[0]), dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function pickTown(results, lat, lon) {
  const ok = (results || []).filter((r) => {
    const t = r.geojson?.type;
    if (t !== "Polygon" && t !== "MultiPolygon") return false;
    const [s, n, w, e] = (r.boundingbox || []).map(Number);
    if (![s, n, w, e].every(Number.isFinite)) return false;
    const diag = km([s, w], [n, e]);
    // the town itself, not a same-named tehsil or district: small and near our point
    return diag > 0.3 && diag < 45 && km([Number(r.lat), Number(r.lon)], [lat, lon]) < 15;
  });
  ok.sort((a, b) => (a.class === "place" ? 0 : 1) - (b.class === "place" ? 0 : 1) || Number(b.importance || 0) - Number(a.importance || 0));
  return ok[0] ? { type: "Feature", properties: { source: "osm", name: ok[0].name || "" }, geometry: ok[0].geojson } : null;
}

/** Outline of a city / town as a GeoJSON feature, or null when OpenStreetMap has none. */
export function townOutline(row, districtName = "") {
  const id = row.loc_id;
  if (memory.has(id)) return memory.get(id);
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(TOWN_KEY + id) || "null"); } catch { /* storage unavailable */ }
  if (stored && Date.now() - stored.at < TOWN_TTL) {
    const p = Promise.resolve(stored.f || null);
    memory.set(id, p);
    return p;
  }
  const lat = Number(row.lat), lon = Number(row.lon);
  const q = [row.name, districtName, row.province, "Pakistan"].filter(Boolean).join(", ");
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&polygon_geojson=1&polygon_threshold=0.0004&countrycodes=pk&limit=5&q=${encodeURIComponent(q)}`;
  const job = queue.then(() => fetch(url, { headers: { Accept: "application/json" } }))
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((list) => {
      const f = pickTown(list, lat, lon);
      try { localStorage.setItem(TOWN_KEY + id, JSON.stringify({ at: Date.now(), f })); } catch { /* storage full */ }
      return f;
    })
    .catch(() => { memory.delete(id); return null; }); // offline: circle for now, try again next time
  queue = job.then(() => new Promise((r) => setTimeout(r, 1100)));
  memory.set(id, job);
  return job;
}

/** Outline for any picked place (tehsil or town); null if none is known. */
export function placeOutline(row, districtName) {
  if (!row) return Promise.resolve(null);
  if (row.level === "tehsil") return tehsilOutlines().then((m) => m.get(row.loc_id) || null).catch(() => null);
  if (row.level === "settlement") return townOutline(row, districtName);
  return Promise.resolve(null);
}
