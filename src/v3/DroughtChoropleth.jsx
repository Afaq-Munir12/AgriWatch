// ============================================================
// AgriWatch — interactive district drought map (UI only)
// ------------------------------------------------------------
// Renders Pakistan's districts as filled polygons, coloured by the
// forecast rows that the existing V3 FastAPI endpoints already return.
// Click a district → the map flies into it, the whole district is
// highlighted in its drought colour, its modeled sub-areas appear, and a
// detail panel slides in. No backend contract is changed: rows are only
// matched to outlines on the client (name match, then point-in-polygon).
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, Circle, CircleMarker, Marker, Tooltip as LTooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTheme } from "../theme/ThemeContext";
import { ArrowLeft, Crosshair, Layers, MapPin, ChevronRight, X, Map as MapIcon } from "lucide-react";
import { basemapLayer, BASEMAPS } from "../config/mapTiles";
import "./mapzoom.css";
import { placeOutline, tehsilOutlines } from "./placeOutlines";
import PlaceSearch from "../components/PlaceSearch";
import { NOW as NOW_INFO, HEALTH as HEALTH_INFO, RAIN as RAIN_COLORS, RISK as CROP_RISK } from "./ForecastExtras";
import { mapReadings } from "./plain/plainForecast";
import { urduName } from "./plain/urduNames";

// zoom levels where more detail appears
const SUB_ZOOM = 8.5;   // NDMA: tehsils & towns of every district in view appear
const CITY_ZOOM = 10;   // towns show their name and drought chance on the map
const LEVEL_NAME = { tehsil: "Tehsil", settlement: "Town" };

/* ---------- colour scales ---------- */
export const RISK_COLORS = ["#2f8f2f", "#db9c17", "#c73b22"];
export const RISK_LABELS = ["No warning", "Drought risk", "Severe / extreme risk"];
const SPI_COLORS = ["#2c7fb8", "#a6d96a", "#fdae61", "#f46d43", "#a50026"];
const SPI_LABELS = ["Normal / Wet", "Mild", "Moderate", "Severe", "Extreme"];
const PROB_STOPS = [
  [0, "#1a9850"], [0.2, "#91cf60"], [0.35, "#d9ef8b"], [0.5, "#fee08b"],
  [0.65, "#fc8d59"], [0.8, "#d73027"], [1, "#7f0000"],
];
const NO_DATA = "#b9c2ae";
const PAKISTAN_BOUNDS = [[23.6, 60.8], [37.1, 77.9]];

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function probColor(p) {
  if (!Number.isFinite(p)) return NO_DATA;
  const v = Math.max(0, Math.min(1, p));
  for (let i = 1; i < PROB_STOPS.length; i++) {
    const [p1, c1] = PROB_STOPS[i];
    const [p0, c0] = PROB_STOPS[i - 1];
    if (v <= p1) {
      const t = (v - p0) / (p1 - p0 || 1);
      const a = hex(c0), b = hex(c1);
      return `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * t)).join(",")})`;
    }
  }
  return PROB_STOPS.at(-1)[1];
}
export function spiClass(r) {
  if (!r) return null;
  if (Number.isInteger(r.predicted_class_from_spi)) return r.predicted_class_from_spi;
  const l = String(r.spi_severity_label || "").toLowerCase();
  if (l.includes("extreme")) return 4;
  if (l.includes("severe")) return 3;
  if (l.includes("moderate")) return 2;
  if (l.includes("mild")) return 1;
  if (l) return 0;
  const s = Number(r.predicted_spi);
  if (!Number.isFinite(s)) return null;
  return s <= -2 ? 4 : s <= -1.5 ? 3 : s <= -1 ? 2 : s <= -0.5 ? 1 : 0;
}
const pct = (v, d = 1) => (Number.isFinite(Number(v)) ? `${(Number(v) * 100).toFixed(d)}%` : "—");
// observed layers (drought monitor) carry an SPI value instead of a probability
const rowVal = (r, d = 1) => (r?.observed ? `SPI ${Number.isFinite(Number(r.predicted_spi)) ? Number(r.predicted_spi).toFixed(2) : "—"}` : pct(r?.p_drought, d));

/* ---------- geometry helpers ---------- */
let geoCache = null;
function loadGeo() {
  if (!geoCache) geoCache = import("../assets/pakistan-districts.geo.json").then((m) => m.default || m);
  return geoCache;
}
const ringsOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
function inRing(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function inGeom(x, y, g) {
  return ringsOf(g).some((poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h)));
}
function bboxOf(g) {
  const b = [180, 90, -180, -90];
  ringsOf(g).forEach((p) => p[0].forEach(([x, y]) => {
    if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
  }));
  return b;
}
/** Attach every forecast row to its district outline. The outlines carry our own loc_id
 *  (DIST_PK…), so a district matches by id and a tehsil or town by its dist_id; only a row
 *  with neither falls back to the point it sits in. */
function assignRows(geo, rows) {
  const feats = geo.features.map((f) => ({ f, id: f.properties.id, bb: (f._bb ||= bboxOf(f.geometry)) }));
  const byId = new Map(feats.map((x) => [x.id, x]));
  const groups = new Map();
  for (const r of rows) {
    let hit = byId.get(r.loc_id) || byId.get(r.dist_id) || null;
    const lat = Number(r.lat), lon = Number(r.lon);
    if (!hit && Number.isFinite(lat) && Number.isFinite(lon)) {
      hit = feats.find((x) => lon >= x.bb[0] && lon <= x.bb[2] && lat >= x.bb[1] && lat <= x.bb[3] && inGeom(lon, lat, x.f.geometry)) || null;
    }
    if (!hit) continue;
    if (!groups.has(hit.id)) groups.set(hit.id, []);
    groups.get(hit.id).push(r);
  }
  const stats = new Map();
  for (const [id, list] of groups) stats.set(id, summarize(list, id));
  return stats;
}

function summarize(list, id = null) {
  {
    // The district's own row speaks for its outline; otherwise (a group of sub-areas) show the most serious.
    const districts = list.filter((r) => r.level === "district");
    const primary = (id && list.find((r) => r.loc_id === id)) || (districts.length === 1 ? districts[0] : null);
    const probs = list.map((r) => Number(r.p_drought)).filter(Number.isFinite);
    const groupsArr = list.map((r) => Number(r.warning_group) || 0);
    const spis = list.map(spiClass).filter((v) => v != null);
    return {
      rows: list,
      primary,
      n: list.length,
      group: primary ? Number(primary.warning_group) || 0 : Math.max(...groupsArr),
      p: primary && Number.isFinite(Number(primary.p_drought)) ? Number(primary.p_drought) : !probs.length ? NaN : districts.length > 1 ? Math.max(...probs) : probs.reduce((a, b) => a + b, 0) / probs.length,
      pMax: probs.length ? Math.max(...probs) : NaN,
      spi: primary ? spiClass(primary) : spis.length ? Math.max(...spis) : null,
      spiMin: Math.min(...list.map((r) => Number(r.predicted_spi)).filter(Number.isFinite)),
      observed: list.some((r) => r.observed),
      warnings: list.filter((r) => Number(r.warning_group) >= 1).length,
      severe: list.filter((r) => Number(r.warning_group) >= 2).length,
      province: primary?.province || list[0]?.province || "",
    };
  }
}

function colorFor(s, mode, colors = RISK_COLORS) {
  if (!s) return NO_DATA;
  if (mode === "probability") return probColor(s.p);
  if (mode === "spi") return s.spi == null ? NO_DATA : SPI_COLORS[s.spi];
  return colors[s.group] || NO_DATA;
}
function rowColor(r, mode, colors = RISK_COLORS) {
  if (mode === "probability") return probColor(Number(r.p_drought));
  if (mode === "spi") { const c = spiClass(r); return c == null ? NO_DATA : SPI_COLORS[c]; }
  return colors[Number(r.warning_group) || 0];
}

/* ---------- small map helpers ---------- */
function MapRefBridge({ onReady, onResize }) {
  const map = useMap();
  useEffect(() => { onReady(map); }, [map, onReady]);
  useEffect(() => {
    // page scrolling should never be hijacked: wheel-zoom only after the map is clicked
    const on = () => map.scrollWheelZoom.enable();
    const off = () => map.scrollWheelZoom.disable();
    map.on("click focus", on);
    map.on("mouseout blur", off);
    return () => { map.off("click focus", on); map.off("mouseout blur", off); };
  }, [map]);
  useEffect(() => {
    // Leaflet measures its box once; refit whenever the card actually changes size
    // (page entrance animations, sidebar toggles, window resizes).
    const el = map.getContainer();
    let w = el.clientWidth, h = el.clientHeight, t;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === w && el.clientHeight === h) return;
      w = el.clientWidth; h = el.clientHeight;
      clearTimeout(t);
      t = setTimeout(() => { map.invalidateSize({ pan: false }); onResize?.(); }, 120);
    });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [map, onResize]);
  return null;
}

// reports the map's zoom and visible area after every move (once the animation ends)
function ViewWatcher({ onView }) {
  const map = useMapEvents({ moveend: () => onView(map), zoomend: () => onView(map) });
  useEffect(() => { onView(map); }, [map, onView]);
  return null;
}

/* ---------- main component ---------- */
export default function DroughtChoropleth({
  points = [],
  onPick,
  national = false,
  title,
  subtitle,
  loadSubareas, // optional async () => rows[] (NDMA only, existing endpoints)
  autoFocus = !national,
  height,
  riskLabels = RISK_LABELS, // e.g. crop-stress: Low / Medium / High
  legendTitle = "Forecast risk warning",
  focusRow = null, // a picked district / tehsil / town: the map zooms to it
  modes = ["risk", "probability", "spi"], // observed layers have no probability
  riskColors = RISK_COLORS, // one colour per level in riskLabels
  places = null, // rows for the search box (null = no search box)
  focusDetail, // the page's full forecast for the picked place (readings for the town card)
  showCrop = true,
  simple = false, // farmer / public: words instead of SPI and percentages
  lang = "en",
}) {
  const ur = simple && lang === "ur";
  const tx = (en, u) => (ur ? u : en);
  const nm = (name) => (ur ? urduName(name) : name);
  const levelName = (lv) => (lv === "tehsil" ? tx("Tehsil", "تحصیل") : lv === "settlement" ? tx("Town", "قصبہ") : tx("Area", "علاقہ"));
  const rv = (r, d) => (simple ? "" : rowVal(r, d));
  const colors = riskColors;
  const labels = riskLabels;
  const { theme } = useTheme();
  const [geo, setGeo] = useState(null);
  const [geoError, setGeoError] = useState("");
  const [mode, setMode] = useState("risk");
  useEffect(() => { if (!modes.includes(mode)) setMode("risk"); }, [modes, mode]);
  const [basemap, setBasemap] = useState(() => {
    try { return localStorage.getItem("agriwatch_basemap") || "streets"; } catch { return "streets"; }
  });
  useEffect(() => { try { localStorage.setItem("agriwatch_basemap", basemap); } catch { /* storage unavailable */ } }, [basemap]);
  const [selected, setSelected] = useState(null);
  const hovRef = useRef(null);
  const focusedRef = useRef(null);
  const [sub, setSub] = useState(null); // extra sub-area rows (tehsils/towns)
  const [view, setView] = useState({ zoom: 5, bounds: null });
  const [placeOpen, setPlaceOpen] = useState(false); // a tehsil / town is open: only it stays coloured
  const [outline, setOutline] = useState(null); // { id, f } real shape of the picked tehsil / town
  const [distTehsils, setDistTehsils] = useState(null); // tehsil borders inside the open district
  const onView = useCallback((m) => {
    const z = m.getZoom(), b = m.getBounds().pad(0.15);
    setView((v) => (Math.abs(v.zoom - z) < 0.01 && v.bounds && v.bounds.equals(b) ? v : { zoom: z, bounds: b }));
  }, []);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const layersById = useRef(new Map());
  const state = useRef({});

  useEffect(() => {
    let live = true;
    loadGeo().then((g) => live && setGeo(g)).catch(() => live && setGeoError("District outlines could not be loaded."));
    return () => { live = false; };
  }, []);

  const valid = useMemo(() => points.filter((r) => Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon))), [points]);
  const stats = useMemo(() => {
    if (!geo) return new Map();
    if (national) return assignRows(geo, valid);
    // Farmer / public: everything shown belongs to the user's own district, so
    // anchor on the main forecast row and keep all its sub-areas in that outline
    // (outlines are approximate, so a town near a border must not leak out).
    const extra = (sub || []).filter((r) => Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon)));
    const seen = new Set();
    const merged = [...extra.filter((r) => r.level === "district"), ...valid, ...extra].filter((r) => (seen.has(r.loc_id) ? false : seen.add(r.loc_id)));
    if (!merged.length) return new Map();
    const anchor = merged.filter((r) => r.level === "district").concat(valid).slice(0, 2);
    const fid = [...assignRows(geo, anchor).keys()][0];
    if (!fid) return assignRows(geo, merged);
    return new Map([[fid, summarize(merged)]]);
  }, [geo, valid, sub, national]);
  const subStats = useMemo(() => {
    if (!national || !geo || !sub) return null;
    const out = new Map();
    const distToFeature = new Map();
    stats.forEach((st, fid) => st.rows.forEach((r) => { const d = r.dist_id || (r.level === "district" ? r.loc_id : null); if (d) distToFeature.set(d, fid); }));
    const loose = [];
    for (const r of sub) {
      const fid = r.dist_id && distToFeature.get(r.dist_id);
      if (fid) { if (!out.has(fid)) out.set(fid, { rows: [] }); out.get(fid).rows.push(r); } else loose.push(r);
    }
    assignRows(geo, loose).forEach((st, fid) => { if (!out.has(fid)) out.set(fid, { rows: [] }); out.get(fid).rows.push(...st.rows); });
    return out;
  }, [geo, sub, national, stats]);
  const dataKey = useMemo(() => valid.map((r) => r.loc_id).join("|").length + ":" + valid.length + ":" + (valid[0]?.loc_id || ""), [valid]);

  // keep latest values for Leaflet event handlers
  state.current = { ...state.current, stats, mode, selected, onPick, basemap, colors, labels, tx, nm };

  const styleFor = useCallback((feature) => {
    const { stats: st, mode: md, selected: sel, basemap: bm, colors: cs, isolate } = state.current;
    const hov = hovRef.current;
    const k = bm === "light" ? 1 : bm === "satellite" ? 0.82 : 0.72; // let streets / imagery show through
    const id = feature.properties.id;
    const s = st.get(id);
    const isSel = sel === id, isHov = hov === id, dim = sel && !isSel;
    const dark = document.documentElement.classList.contains("dark");
    if (isolate) {
      // a town / tehsil is open: districts lose their colour so only that place stands out
      return { color: isSel ? (dark ? "rgba(255,255,255,.8)" : "rgba(11,61,30,.75)") : (dark ? "rgba(255,255,255,.3)" : "rgba(60,70,55,.4)"), weight: isSel ? 2 : 0.8, dashArray: null, fillColor: colorFor(s, md, cs), fillOpacity: 0 };
    }
    return {
      color: isSel ? (dark ? "#ffffff" : "#0b3d1e") : isHov ? (dark ? "#f3f5ef" : "#12160f") : s ? (dark ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.9)") : (dark ? "rgba(255,255,255,.18)" : "rgba(60,70,55,.35)"),
      weight: isSel ? 3.2 : isHov ? 2.2 : s ? 0.9 : 0.6,
      dashArray: s ? null : "3 3",
      fillColor: colorFor(s, md, cs),
      fillOpacity: (s ? (dim ? 0.22 : isSel ? 0.62 : isHov ? 0.8 : 0.66) : dim ? 0.04 : 0.12) * k,
    };
  }, []);

  // restyle on every relevant state change (no layer rebuild → smooth CSS transitions)
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.eachLayer((l) => {
      l.setStyle(styleFor(l.feature));
      const el = l.getElement?.();
      if (el) {
        el.classList.toggle("aw-district-selected", selected === l.feature.properties.id);
        el.classList.toggle("aw-district-nodata", !stats.get(l.feature.properties.id));
      }
    });
    if (selected) layersById.current.get(selected)?.bringToFront();
  }, [stats, mode, selected, theme, basemap, styleFor, geo]);

  const flyTo = useCallback((id) => {
    const map = mapRef.current, l = layersById.current.get(id);
    if (!map || !l) return;
    const wide = map.getSize().x > 760;
    map.flyToBounds(l.getBounds(), { paddingTopLeft: [40, 40], paddingBottomRight: [wide ? 340 : 40, 40], maxZoom: 9.5, duration: 1.15, easeLinearity: 0.2 });
  }, [national]);

  // fly so the whole area fits between the town card (left) and the district panel (right)
  const flyToArea = useCallback((bounds) => {
    const m = mapRef.current; if (!m || !bounds?.isValid()) return;
    const size = m.getSize(), wide = size.x > 760, phone = size.x <= 640;
    m.flyToBounds(bounds, {
      paddingTopLeft: [wide ? 350 : 30, phone ? 60 : 50],
      paddingBottomRight: [wide ? 340 : 30, phone ? size.y * 0.5 : 40],
      maxZoom: 13, duration: 1.2, easeLinearity: 0.25,
    });
  }, []);

  const resetView = useCallback(() => {
    setSelected(null);
    setPlaceOpen(false);
    focusedRef.current = null;
    const map = mapRef.current;
    if (!map) return;
    const ids = [...state.current.stats.keys()];
    if (national && ids.length && ids.length < 120) {
      const b = ids.map((id) => layersById.current.get(id)?.getBounds()).filter(Boolean).reduce((a, x) => a.extend(x));
      map.flyToBounds(b, { padding: [24, 24], duration: 1 });
    } else map.flyToBounds(PAKISTAN_BOUNDS, { duration: 1 });
  }, [national]);

  // step out of a town / tehsil: colours come back and the map returns to the district
  const backToDistrict = useCallback(() => {
    setPlaceOpen(false);
    const id = state.current.selected;
    if (id) flyTo(id);
  }, [flyTo]);
  const onMapReady = useCallback((m) => { mapRef.current = m; }, []);
  const refit = useCallback(() => {
    const id = state.current.selected;
    if (id) flyTo(id);
    else if (mapRef.current) {
      const ids = [...state.current.stats.keys()];
      const b = national && ids.length && ids.length < 120
        ? ids.map((x) => layersById.current.get(x)?.getBounds()).filter(Boolean).reduce((a, x) => a.extend(x))
        : PAKISTAN_BOUNDS;
      mapRef.current.fitBounds(b, { padding: [24, 24], animate: false });
    }
  }, [flyTo, national]);

  const selectDistrict = useCallback((id, { pick = true } = {}) => {
    setSelected(id);
    setPlaceOpen(false);
    flyTo(id);
    const s = state.current.stats.get(id);
    const target = s?.primary || (s?.rows?.length === 1 ? s.rows[0] : null);
    if (pick && target && national) state.current.onPick?.(target.loc_id);
  }, [flyTo, national]);

  const onEachFeature = useCallback((feature, layer) => {
    const id = feature.properties.id;
    layersById.current.set(id, layer);
    layer.on({
      add: () => {
        const el = layer.getElement?.();
        if (el) { el.classList.add("aw-district"); el.style.setProperty("--aw-d", `${(Math.abs(hashCode(id)) % 40) * 14}ms`); }
      },
      // hover restyles only the two affected districts (not all 144) — keeps the map smooth
      mouseover: () => {
        const prev = hovRef.current;
        hovRef.current = id;
        if (prev && prev !== id) { const pl = layersById.current.get(prev); pl?.setStyle(styleFor(pl.feature)); }
        layer.setStyle(styleFor(feature));
        if (!state.current.selected) layer.bringToFront();
      },
      mouseout: () => {
        if (hovRef.current === id) hovRef.current = null;
        layer.setStyle(styleFor(feature));
      },
      click: (e) => {
        const m = mapRef.current;
        m?.scrollWheelZoom.enable();
        // zoomed in: a click on a town's area (or near a dot) opens that town, not the whole district again
        const place = m && e?.latlng ? placeAt(m, e.latlng, state.current.dots || []) : null;
        if (place) { state.current.onPick?.(place.loc_id); return; }
        // inside an open district: a click within a tehsil's border opens that tehsil
        const teh = state.current.selected === id && e?.latlng ? (state.current.tehsils || []).find((f) => insideFeature(f, e.latlng)) : null;
        if (teh && teh.properties.id !== state.current.focusId) { state.current.onPick?.(teh.properties.id); return; }
        if (state.current.selected === id && m && m.getZoom() >= CITY_ZOOM - 1) return;
        selectDistrict(id);
      },
    });
    layer.bindTooltip(() => {
      const s = state.current.stats.get(id);
      const md = state.current.mode;
      const val = !s ? "No forecast in view"
        : md === "probability" ? `Drought chance ${pct(s.p)}`
        : md === "spi" ? `SPI condition: ${s.spi == null ? "—" : SPI_LABELS[s.spi]}`
        : state.current.labels?.[s.group] ?? labels[s.group];
      const tt = state.current.tx || ((en) => en);
      return `<div class="aw-tip-name">${escapeHtml((state.current.nm || ((x) => x))(feature.properties.name))}</div><div class="aw-tip-val"><i style="background:${colorFor(s, md, state.current.colors)}"></i>${val}</div><div class="aw-tip-hint">${!s ? escapeHtml(feature.properties.province || "") : state.current.selected === id && (mapRef.current?.getZoom() || 0) >= CITY_ZOOM - 1 ? tt("Click a town or its area to see its readings", "قصبے یا اس کے علاقے پر ٹیپ کریں") : tt("Click to zoom in", "قریب سے دیکھنے کے لیے ٹیپ کریں")}</div>`;
    }, { sticky: true, direction: "top", offset: [0, -8], className: "aw-map-tip", opacity: 1 });
  }, [selectDistrict, styleFor]);

  // focus: zoom to the picked area's district, then closer for a tehsil or town
  const focus = focusRow || (autoFocus ? valid[0] : null);
  const focusKey = focus ? `${focus.loc_id}:${focus._t || ""}` : "";
  const focusTimers = useRef([]);
  useEffect(() => {
    if (!geo || !focus || !stats.size || focusedRef.current === focusKey) return;
    let fid = null;
    for (const [id, st] of stats) {
      if (st.rows.some((r) => r.loc_id === focus.loc_id || (focus.dist_id && (r.loc_id === focus.dist_id || r.dist_id === focus.dist_id)))) { fid = id; break; }
    }
    if (!fid) fid = [...assignRows(geo, [focus]).keys()][0] || (!national ? [...stats.keys()][0] : null);
    if (!fid) return;
    focusedRef.current = focusKey;
    focusTimers.current.forEach(clearTimeout);
    focusTimers.current.cancel?.();
    const lat = Number(focus.lat), lon = Number(focus.lon);
    const sublevel = focus.level && focus.level !== "district" && Number.isFinite(lat) && Number.isFinite(lon);
    const already = state.current.selected === fid;
    setSelected(fid);
    // one smooth flight: straight to the town / tehsil, or to the district if it isn't open yet
    setPlaceOpen(Boolean(sublevel));
    if (!sublevel) { setOutline(null); focusTimers.current = [setTimeout(() => { if (!already) flyTo(fid); }, 60)]; return; }
    // a tehsil or town: get its real outline (cached after the first time), then zoom so it fills the view,
    // just like a district. Without an outline, the area the forecast covers is used.
    const fallback = L.latLng(lat, lon).toBounds(2 * areaRadius(focus));
    const districtName = geo.features.find((f) => f.properties.id === fid)?.properties.name || "";
    let flown = false, live = true;
    const go = (f) => {
      if (!live) return;
      if (f) setOutline({ id: focus.loc_id, f });
      const b = f ? L.geoJSON(f).getBounds() : fallback;
      if (!flown) { flown = true; flyToArea(b); return; }
      // the outline arrived after we started flying: adjust only if it is clearly a different size
      const m = mapRef.current;
      if (f && m && Math.abs(m.getBoundsZoom(b) - m.getBoundsZoom(fallback)) > 0.6) flyToArea(b);
    };
    setOutline((o) => (o?.id === focus.loc_id ? o : null));
    placeOutline(focus, districtName).then(go);
    focusTimers.current = [setTimeout(() => go(null), 650)];
    focusTimers.current.cancel = () => { live = false; };
  }, [geo, focusKey, stats, flyTo, flyToArea, national]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => focusTimers.current.forEach(clearTimeout), []);

  // national: when the filter changes, frame the districts that have data
  useEffect(() => {
    if (!geo || autoFocus || !mapRef.current) return;
    setSelected((s) => (s && stats.has(s) ? s : null));
    const ids = [...stats.keys()];
    if (!ids.length) return;
    const t = setTimeout(() => {
      if (state.current.selected || focusedRef.current) return;
      if (ids.length < 120) {
        const b = ids.map((id) => layersById.current.get(id)?.getBounds()).filter(Boolean).reduce((a, x) => a.extend(x));
        mapRef.current.flyToBounds(b, { padding: [24, 24], duration: 0.9 });
      } else mapRef.current.flyToBounds(PAKISTAN_BOUNDS, { duration: 0.9 });
    }, 200);
    return () => clearTimeout(t);
  }, [geo, dataKey, autoFocus]); // eslint-disable-line react-hooks/exhaustive-deps

  // province filter changed → forget cached sub-areas
  useEffect(() => { setSub(null); }, [loadSubareas]);

  // NDMA: lazily fetch tehsil + town forecasts once a district is opened
  useEffect(() => {
    if (!loadSubareas || sub) return;
    if (national) {
      if (!selected && view.zoom < SUB_ZOOM - 0.5) return;
      const sel = stats.get(selected);
      if (sel && sel.rows.some((r) => r.level && r.level !== "district")) return;
    } else if (!valid.length) return;
    let live = true;
    loadSubareas().then((rows) => live && setSub(Array.isArray(rows) ? rows : [])).catch(() => live && setSub([]));
    return () => { live = false; };
  }, [selected, loadSubareas, sub, stats, national, valid.length, view.zoom]);

  // thin tehsil borders inside the open district (loaded the first time a district opens)
  useEffect(() => {
    setDistTehsils(null);
    if (!selected) return undefined;
    const st = stats.get(selected);
    const distIds = new Set((st?.rows || []).map((r) => r.dist_id || (r.level === "district" ? r.loc_id : null)).filter(Boolean));
    if (!distIds.size) return undefined;
    const prefixes = [...distIds].map((d) => `TEH_PK${d.replace(/^DIST_PK/, "")}`);
    let live = true;
    tehsilOutlines().then((m) => {
      if (!live) return;
      setDistTehsils([...m.values()].filter((f) => prefixes.some((p) => f.properties.id.startsWith(p) && f.properties.id.length === p.length + 2)));
    }).catch(() => {});
    return () => { live = false; };
  }, [selected, stats]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || !state.current.selected) return;
      const m = mapRef.current;
      if (state.current.isolate || (m && m.getZoom() >= CITY_ZOOM - 0.5)) backToDistrict();
      else if (national) resetView();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [national, resetView, backToDistrict]);

  const sel = selected ? stats.get(selected) : null;
  const selFeature = selected && geo ? geo.features.find((f) => f.properties.id === selected) : null;
  const subRows = useMemo(() => {
    if (!selected) return [];
    const seen = new Set();
    return [...(stats.get(selected)?.rows || []), ...(subStats?.get(selected)?.rows || [])]
      .filter((r) => r.level && r.level !== "district")
      .filter((r) => (seen.has(r.loc_id) ? false : seen.add(r.loc_id)));
  }, [selected, stats, subStats]);
  const homeIds = useMemo(() => new Set(national ? [] : valid.map((r) => r.loc_id)), [valid, national]);
  const dotRows = useMemo(() => {
    const seen = new Set();
    const inView = national && sub && view.zoom >= SUB_ZOOM && view.bounds
      ? sub.filter((r) => r.level && r.level !== "district" && view.bounds.contains([Number(r.lat), Number(r.lon)]))
      : [];
    return [...subRows, ...inView]
      .filter((r) => Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon)) && !homeIds.has(r.loc_id))
      .filter((r) => (seen.has(r.loc_id) ? false : seen.add(r.loc_id)))
      .slice(0, 400);
  }, [subRows, sub, view, national, homeIds]);
  state.current.dots = dotRows;
  state.current.tehsils = distTehsils;
  state.current.focusId = focus?.loc_id;
  const cityZoom = view.zoom >= CITY_ZOOM;
  // the picked town / tehsil with its forecast values (the page may only pass its name and place)
  const focusPlace = useMemo(() => {
    if (!placeOpen || !focus || !focus.level || focus.level === "district") return null;
    // the user panned somewhere else: the card would describe a place that is off screen
    if (view.bounds && Number.isFinite(Number(focus.lat)) && !view.bounds.contains([Number(focus.lat), Number(focus.lon)])) return null;
    return dotRows.find((r) => r.loc_id === focus.loc_id) || (sub || []).find((r) => r.loc_id === focus.loc_id)
      || (Number.isFinite(Number(focus.p_drought)) || focus.observed ? focus : null)
      || (focusDetail?.forecast?.loc_id === focus.loc_id ? { ...focus, ...focusDetail.forecast } : null)
      || { ...focus, _noValues: true };
  }, [focus, dotRows, sub, view.bounds, focusDetail, placeOpen]);
  const isolate = Boolean(focusPlace);
  state.current.isolate = isolate;
  // a town / tehsil opened or closed: fade the district colours out or back in
  useEffect(() => {
    layerRef.current?.eachLayer((l) => l.setStyle(styleFor(l.feature)));
  }, [isolate, styleFor]);
  // measurements for the picked place, from the forecast the page already downloaded
  const focusReadings = useMemo(() => {
    const d = focusDetail;
    if (!focusPlace || !d || (d.location?.loc_id || d.forecast?.loc_id) !== focusPlace.loc_id) return null;
    if (simple) return mapReadings(d, lang, showCrop);
    const out = [];
    const f = d.forecast;
    if (f) out.push({ k: "Rain-drought forecast", v: `${pct(f.p_drought, 0)} chance · ${f.spi_severity_label || "—"}`, c: colors[f.warning_group] || colors[0] });
    const now = d.drought && d.drought.assessed !== false ? NOW_INFO[d.drought.category] : null;
    if (now) out.push({ k: "Drought now (observed)", v: `${now.label} · SPI-6 ${fix(d.drought.spi_6)}`, c: now.color });
    if (d.rain30) out.push({ k: "Rain, last 30 days", v: `${fix(d.rain30.rain_mm, 1)} mm · ${d.rain30.pct_of_normal == null ? "—" : `${fix(d.rain30.pct_of_normal, 0)}%`} of normal`, c: RAIN_COLORS[d.rain30.category] || "#2f8f2f" });
    if (showCrop && d.health) { const h = HEALTH_INFO[d.health.category]; out.push({ k: "Crop health (measured)", v: `${h?.label || d.health.category || "—"} · VHI ${fix(d.health.vhi, 0)}`, c: h?.color || "#2f8f2f" }); }
    if (showCrop && d.crop) { const r = CROP_RISK[d.crop.risk_level]; out.push({ k: "Crop-stress forecast", v: `${r?.label || "—"} · ${pct(d.crop.p_stress, 0)}`, c: r?.color || "#2f8f2f" }); }
    return out;
  }, [focusDetail, focusPlace, colors, showCrop, simple, lang]);

  const ranking = useMemo(() => {
    if (!national || !geo) return [];
    return [...stats.entries()]
      .map(([id, s]) => ({ id, s, name: geo.features.find((f) => f.properties.id === id)?.properties.name || id }))
      .sort((a, b) => b.s.group - a.s.group || (a.s.observed ? a.s.spiMin - b.s.spiMin : (b.s.p || 0) - (a.s.p || 0)))
      .slice(0, 6);
  }, [stats, geo, national]);

  const counts = useMemo(() => {
    // one outline per district, so count outlines; fall back to the rows if an outline holds several districts
    const c = labels.map(() => 0);
    stats.forEach((s) => { c[s.group] = (c[s.group] || 0) + 1; });
    return c;
  }, [stats]);

  const tile = basemapLayer(basemap, theme);
  const h = height || (national ? 600 : 420);

  return (
    <section className="aw-map-card">
      <header className="aw-map-head">
        <div className="min-w-0">
          <p className="aw-map-eyebrow"><span className="aw-live-dot" /> {national ? "National district view" : tx("Your district", "آپ کا ضلع")}</p>
          <h3 className="font-display text-lg sm:text-xl font-semibold text-ink">{title || (national ? "Pakistan drought risk map" : "Your area on the map")}</h3>
          <p className="text-xs text-ink/55 mt-1">{subtitle || "Each district is shaded by its forecast. Click any district to zoom in and see its sub-areas."}</p>
          {places && <PlaceSearch className="mt-3" items={places} loading={!places.length} onSelect={(r) => onPick?.(r.loc_id)} placeholder={national ? "Search any district, tehsil or city / town…" : tx("Search your tehsils and towns…", "اپنی تحصیل یا قصبہ تلاش کریں…")} />}
        </div>
        {modes.length > 1 && <div className="aw-seg" role="tablist" aria-label="Colour districts by">
          <Layers size={14} className="text-ink/40 mx-1 shrink-0" />
          {[["risk", modes.includes("probability") ? "Risk warning" : "Drought level"], ["probability", "Probability"], ["spi", "SPI condition"]].filter(([k]) => modes.includes(k)).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? "is-on" : ""} onClick={() => setMode(k)}>{l}</button>
          ))}
        </div>}
      </header>

      {national && stats.size > 0 && (
        <div className="aw-map-kpis">
          {labels.map((_, g) => g).map((g) => (
            <div key={g} className="aw-kpi" style={{ "--c": colors[g] }}>
              <i />
              <span>{labels[g]}</span>
              <strong>{counts[g] || 0}</strong>
              <em>districts</em>
            </div>
          ))}
        </div>
      )}

      <div className={`aw-map-stage${focusPlace ? " has-focus" : ""}${h < 520 ? " is-short" : ""}${view.zoom >= CITY_ZOOM - 1 ? " is-close" : ""}${isolate ? " is-isolate" : ""}`} style={{ height: h }}>
        {geoError && <p className="p-4 text-danger text-sm">{geoError}</p>}
        <MapContainer
          bounds={PAKISTAN_BOUNDS}
          zoomSnap={0.25}
          zoomDelta={0.5}
          wheelPxPerZoomLevel={110}
          wheelDebounceTime={30}
          minZoom={4.5}
          maxZoom={14}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
          className="aw-leaflet"
          attributionControl
        >
          <MapRefBridge onReady={onMapReady} onResize={refit} />
          <ViewWatcher onView={onView} />
          <TileLayer key={`${basemap}-${theme}`} {...tile} className={`aw-tiles aw-tiles-${basemap}`} updateWhenZooming={false} keepBuffer={3} />
          {geo && (
            <GeoJSON
              key={`geo-${geo.features.length}`}
              data={geo}
              ref={layerRef}
              style={styleFor}
              onEachFeature={onEachFeature}
            />
          )}

          {/* sub-areas of the selected district */}
          {/* tehsil borders inside the open district */}
          {distTehsils && distTehsils.length > 0 && (
            <GeoJSON key={`teh-${selected}-${distTehsils.length}`} data={{ type: "FeatureCollection", features: distTehsils }} interactive={false}
              style={() => ({ color: document.documentElement.classList.contains("dark") ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.95)", weight: 1.4, dashArray: "4 4", fill: false })} />
          )}
          {/* the picked tehsil / town: its real outline, or the 10 km area the forecast uses */}
          {focusPlace && outline?.id === focusPlace.loc_id ? (
            <GeoJSON key={`outline-${focusPlace.loc_id}-${mode}`} data={outline.f} interactive={false}
              style={() => ({ color: rowColor(focusPlace, mode, colors), weight: 3, fillColor: rowColor(focusPlace, mode, colors), fillOpacity: 0.22, className: "aw-place-outline" })} />
          ) : focusPlace && Number.isFinite(Number(focusPlace.lat)) && (
            <Circle key={`area-${focusPlace.loc_id}`} center={[Number(focusPlace.lat), Number(focusPlace.lon)]} radius={areaRadius(focusPlace)} interactive={false}
              pathOptions={{ color: rowColor(focusPlace, mode, colors), weight: 2.5, dashArray: "6 6", fillColor: rowColor(focusPlace, mode, colors), fillOpacity: 0.14 }} />
          )}
          {dotRows.map((r, i) => {
            const isFocus = r.loc_id === focus?.loc_id;
            const town = r.level === "settlement";
            const c = isolate && !isFocus ? "#a3aa9c" : rowColor(r, mode, colors);
            // labels: tehsil names while looking at a district; town name + chance once zoomed to city level
            const showLabel = isFocus || (cityZoom ? town || dotRows.length <= 60 : r.level === "tehsil" && selected && dotRows.length <= 40);
            const tier = cityZoom ? "c" : "d";
            return (
              <CircleMarker
                key={`sub-${r.loc_id}-${isFocus ? "f" : ""}-${tier}-${showLabel ? "l" : ""}`}
                center={[Number(r.lat), Number(r.lon)]}
                radius={isFocus ? 11 : town ? (cityZoom ? 7.5 : 5) : (cityZoom ? 9 : 7.5)}
                className={`aw-sub-dot ${isFocus ? "aw-sub-dot-focus" : ""} aw-sub-${r.level}`}
                pathOptions={{ color: isFocus ? "#0b3d1e" : "#fff", weight: isFocus ? 3 : isolate ? 1 : 1.5, fillColor: c, fillOpacity: isolate && !isFocus ? 0.55 : 0.95 }}
                eventHandlers={{ click: () => onPick?.(r.loc_id), add: (e) => e.target.getElement()?.style.setProperty("--aw-d", `${Math.min(i, 30) * 25}ms`) }}
              >
                <LTooltip direction="top" offset={[0, -7]} className={showLabel ? `aw-map-tip aw-sub-label aw-place-label${isFocus ? " is-focus-label" : ""}` : "aw-map-tip"} opacity={1} permanent={showLabel}>
                  {showLabel ? (
                    <span className="aw-place-chip"><i style={{ background: c }} />{r.name}{(cityZoom || isFocus) && rv(r, 0) ? <b>{rv(r, 0)}</b> : null}</span>
                  ) : (
                    <>
                      <div className="aw-tip-name">{r.name}</div>
                      <div className="aw-tip-val"><i style={{ background: c }} />{labels[Number(r.warning_group) || 0]}{simple ? "" : ` · ${rowVal(r)}`}</div>
                      <div className="aw-tip-hint">{levelName(r.level)}{onPick ? tx(" · click to zoom in", " · قریب سے دیکھنے کے لیے ٹیپ کریں") : ""}</div>
                    </>
                  )}
                </LTooltip>
              </CircleMarker>
            );
          })}

          {/* farmer / public: the selected area as a pulsing pin */}
          {!national && valid.map((r) => (
            <Marker key={`pt-${r.loc_id}-${mode}`} position={[Number(r.lat), Number(r.lon)]} icon={pinIcon(rowColor(r, mode, colors))} title={String(r.name || r.loc_id)} zIndexOffset={1000}>
              <LTooltip direction="top" offset={[0, -14]} className="aw-map-tip" opacity={1}>
                <div className="aw-tip-name">{r.name}</div>
                <div className="aw-tip-val"><i style={{ background: rowColor(r, mode, colors) }} />{labels[Number(r.warning_group) || 0]} · {rowVal(r)}</div>
                <div className="aw-tip-hint">Your selected area</div>
              </LTooltip>
            </Marker>
          ))}
        </MapContainer>

        {!geo && !geoError && <div className="aw-map-loading"><span className="btn-spinner !border-primary/30 !border-t-primary" /> {tx("Drawing district outlines…", "نقشہ بن رہا ہے…")}</div>}

        {/* controls */}
        <div className="aw-map-controls">
          <button onClick={resetView} title="Show all of Pakistan" aria-label="Show all of Pakistan"><Crosshair size={16} /></button>
          <div className="aw-basemap" role="radiogroup" aria-label="Map background">
            <MapIcon size={14} className="opacity-50 mx-1 shrink-0" />
            {BASEMAPS.map(([k, l]) => (
              <button key={k} role="radio" aria-checked={basemap === k} className={basemap === k ? "is-on" : ""} onClick={() => setBasemap(k)}>{l}</button>
            ))}
          </div>
        </div>

        {/* the picked town / tehsil: its condition, right on the map */}
        {focusPlace && (
          <div className="aw-focus-card" key={focusPlace.loc_id} style={{ "--c": rowColor(focusPlace, mode, colors) }}>
            <p className="aw-focus-kicker">{levelName(focusPlace.level)}{selFeature ? tx(` · ${selFeature.properties.name} district`, ` · ضلع ${nm(selFeature.properties.name)}`) : ""}</p>
            <h5>{focusPlace.name}</h5>
            {focusPlace._noValues ? null : (
              <>
                <span className="aw-status" style={{ "--c": colors[Number(focusPlace.warning_group) || 0] }}>{labels[Number(focusPlace.warning_group) || 0]}</span>
                {!simple && <div className="aw-focus-grid">
                  {modes.includes("probability") && <div><span>Drought chance</span><strong>{pct(focusPlace.p_drought)}</strong></div>}
                  <div><span>Forecast SPI</span><strong>{Number.isFinite(Number(focusPlace.predicted_spi)) ? Number(focusPlace.predicted_spi).toFixed(2) : "—"}</strong></div>
                </div>}
              </>
            )}
            {!simple && <p className="aw-focus-area">{areaText(focusPlace, outline?.id === focusPlace.loc_id ? outline.f : null)}</p>}
            {focusReadings ? (
              <div className="aw-focus-readings">
                <p className="aw-focus-sub">{simple ? tx("Right now", "ابھی کی صورتحال") : "Readings"}</p>
                {focusReadings.map((x) => (
                  <div key={x.k} className="aw-focus-reading"><i style={{ background: x.c }} /><span>{x.k}</span><strong>{x.v}</strong></div>
                ))}
              </div>
            ) : focusDetail !== undefined && <p className="aw-focus-note"><span className="btn-spinner !w-3 !h-3 !border-primary/30 !border-t-primary" /> {tx("Loading readings…", "معلومات لوڈ ہو رہی ہیں…")}</p>}
            <div className="flex flex-wrap gap-2">
              {selected && <button className="aw-focus-back" onClick={backToDistrict}><ArrowLeft size={13} className="aw-flip" /> {tx("Back to district", "ضلع پر واپس")}</button>}
              {document.getElementById("aw-forecast-detail") && <button className="aw-focus-back" onClick={() => document.getElementById("aw-forecast-detail")?.scrollIntoView({ behavior: "smooth", block: "start" })}>{tx("Full details", "مکمل تفصیل")} <ChevronRight size={13} className="aw-flip" /></button>}
            </div>
          </div>
        )}
        {selected && !focusPlace && view.zoom >= CITY_ZOOM - 0.25 && (
          <button className="aw-map-stepback" onClick={backToDistrict}><ArrowLeft size={14} className="aw-flip" /> {tx("Back to district", "ضلع پر واپس")}</button>
        )}

        {/* legend */}
        <div className="aw-legend" key={mode}>
          {mode === "probability" ? (
            <>
              <p>Chance of moderate-or-worse drought</p>
              <div className="aw-legend-ramp" style={{ background: `linear-gradient(90deg, ${PROB_STOPS.map(([p, c]) => `${c} ${p * 100}%`).join(",")})` }} />
              <div className="aw-legend-scale"><span>0%</span><span>50%</span><span>100%</span></div>
            </>
          ) : (
            <>
              <p>{mode === "spi" ? "Predicted SPI-3 condition" : legendTitle}</p>
              {(mode === "spi" ? SPI_LABELS : labels).map((l, i) => (
                <div key={l} className="aw-legend-row" style={{ animationDelay: `${i * 50}ms` }}>
                  <i style={{ background: (mode === "spi" ? SPI_COLORS : colors)[i] }} />{l}
                </div>
              ))}
            </>
          )}
          <div className="aw-legend-row aw-legend-nodata"><i />{simple ? tx("No forecast", "پیش گوئی نہیں") : modes.includes("probability") ? "No forecast in view" : "Not assessed / no data"}</div>
        </div>

        {/* national: most at-risk districts */}
        {national && !selected && ranking.length > 0 && (
          <div className="aw-rank">
            <p className="aw-rank-title">{ranking[0]?.s.observed ? "Driest districts (lowest SPI)" : "Highest risk districts"}</p>
            {ranking.map(({ id, s, name }, i) => (
              <button key={id} onClick={() => selectDistrict(id)} style={{ animationDelay: `${i * 60}ms` }}>
                <i style={{ background: colors[s.group] }} />
                <span className="truncate">{name}</span>
                <strong>{s.observed ? (Number.isFinite(s.spiMin) ? s.spiMin.toFixed(1) : "—") : pct(s.p, 0)}</strong>
                <ChevronRight size={13} />
              </button>
            ))}
          </div>
        )}

        {/* district detail panel */}
        {selFeature && (
          <aside className="aw-panel" key={selected}>
            <div className="aw-panel-top" style={{ "--c": colorFor(sel, mode, colors) }}>
              <div className="min-w-0">
                <p className="aw-panel-kicker"><MapPin size={12} /> {sel?.province || selFeature.properties.province || "Pakistan"}</p>
                <h4>{nm(selFeature.properties.name)}</h4>
              </div>
              {national && <button className="aw-panel-x" onClick={resetView} aria-label="Close district"><X size={16} /></button>}
            </div>
            {sel ? (
              <div className="aw-panel-body">
                <span className="aw-status" style={{ "--c": colors[sel.group] }}>{labels[sel.group]}</span>
                {modes.includes("probability") && <div className="aw-gauge">
                  <div className="flex justify-between text-xs text-ink/55"><span>Drought chance</span><strong className="text-ink font-mono">{pct(sel.p)}</strong></div>
                  <div className="aw-gauge-track"><span style={{ width: `${Math.max(2, Math.min(100, (sel.p || 0) * 100))}%`, background: probColor(sel.p) }} /></div>
                </div>}
                <div className="aw-panel-grid">
                  {!simple && <div><span>SPI condition</span><strong>{sel.spi == null ? "—" : SPI_LABELS[sel.spi]}</strong></div>}
                  {modes.includes("probability") && <div><span>Highest in district</span><strong>{pct(sel.pMax)}</strong></div>}
                  {sel.observed && <div><span>Lowest SPI</span><strong>{Number.isFinite(sel.spiMin) ? sel.spiMin.toFixed(2) : "—"}</strong></div>}
                  {subRows.length > 0 && <div><span>{tx("Tehsils & towns", "تحصیلیں اور قصبے")}</span><strong>{subRows.length}</strong></div>}
                  {subRows.length > 0 && <div><span>{simple ? tx("Dry month possible", "خشک مہینہ ممکن") : "With warnings"}</span><strong>{subRows.filter((r) => Number(r.warning_group) >= 1).length}</strong></div>}
                </div>
                {!national && loadSubareas && sub == null && <p className="aw-panel-loading"><span className="btn-spinner !w-3 !h-3 !border-primary/30 !border-t-primary" /> {tx("Loading tehsils & towns…", "تحصیلیں اور قصبے لوڈ ہو رہے ہیں…")}</p>}
                {national && loadSubareas && sub == null && <p className="aw-panel-loading"><span className="btn-spinner !w-3 !h-3 !border-primary/30 !border-t-primary" /> {tx("Loading tehsils & towns…", "تحصیلیں اور قصبے لوڈ ہو رہے ہیں…")}</p>}
                {subRows.length > 0 && (
                  <div className="aw-sublist">
                    <p className="aw-sublist-title">{tx("Tehsils & towns", "تحصیلیں اور قصبے")}</p>
                    {subRows.filter((r) => r.level === "tehsil").sort((a, b) => a.name.localeCompare(b.name)).concat(subRows.filter((r) => r.level !== "tehsil").sort((a, b) => (a.teh_id || "").localeCompare(b.teh_id || "") || a.name.localeCompare(b.name))).map((r) => (
                      <button key={r.loc_id} className={`aw-sublist-row ${r.level === "tehsil" ? "is-tehsil" : ""} ${r.loc_id === focus?.loc_id ? "is-on" : ""}`} onClick={() => onPick?.(r.loc_id)}>
                        <i style={{ background: rowColor(r, mode, colors) }} />
                        <span className="truncate">{r.name}</span>
                        <em>{levelName(r.level === "tehsil" ? "tehsil" : "settlement")}</em>
                        <strong>{simple ? labels[Number(r.warning_group) || 0] : rowVal(r, 0)}</strong>
                      </button>
                    ))}
                  </div>
                )}
                {national && (sel.primary || sel.rows.length === 1) && (
                  <button className="aw-panel-cta" onClick={() => { onPick?.((sel.primary || sel.rows[0]).loc_id); setTimeout(() => document.getElementById("aw-forecast-detail")?.scrollIntoView({ behavior: "smooth", block: "start" }), 250); }}>
                    Open full forecast <ChevronRight size={15} />
                  </button>
                )}
                {national && <button className="aw-panel-back" onClick={resetView}><ArrowLeft size={13} /> Back to Pakistan</button>}
              </div>
            ) : (
              <div className="aw-panel-body">
                <p className="text-sm text-ink/60">No modeled forecast falls inside this district for the current filter.</p>
                {national && <button className="aw-panel-back" onClick={resetView}><ArrowLeft size={13} /> Back to Pakistan</button>}
              </div>
            )}
          </aside>
        )}
      </div>
      {simple ? <p className="text-[11px] text-ink/45 mt-3">{tx("Borders: official district and tehsil boundaries (OCHA/HDX, 2022), shown simplified. This is AgriWatch's forecast, not an official warning — follow PMD and PDMA for official alerts.", "حدود: ضلع اور تحصیل کی سرکاری حدود (OCHA/HDX، 2022)، سادہ شکل میں۔ یہ AgriWatch کی پیش گوئی ہے، سرکاری وارننگ نہیں — سرکاری الرٹس کے لیے PMD اور PDMA پر عمل کریں۔")} Town outlines: © OpenStreetMap contributors.</p> : <p className="text-[11px] text-ink/45 mt-3">District and tehsil borders: Pakistan Subnational Administrative Boundaries (COD-AB), WFP SDI via OCHA/HDX, 2022-09-02, CC BY-IGO: the same areas the forecasts are computed over, simplified for the web. Town outlines: © OpenStreetMap contributors. {modes.includes("probability") ? "Colours come from the monthly forecast; this is a research forecast, not an official alert." : "Colours show measured rainfall (SPI-6 from NASA IMERG satellite data); for official drought declarations follow PMD / NDMA."}</p>}
    </section>
  );
}

const pinCache = new Map();
function pinIcon(color) {
  if (!pinCache.has(color)) {
    pinCache.set(color, L.divIcon({ className: "aw-pin-wrap", iconSize: [22, 22], iconAnchor: [11, 11], html: `<span class="aw-pin" style="--c:${color}"><i></i></span>` }));
  }
  return pinCache.get(color);
}
function hashCode(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

const fix = (v, d = 2) => (Number.isFinite(Number(v)) ? Number(v).toFixed(d) : "—");
// radius of the area a place's forecast covers: towns use a 10 km circle (as the model does);
// tehsils are drawn as a circle of the same size as their real area (approximate outline)
function areaRadius(r) {
  if (r.level === "settlement" || r.geom_type === "buffer10km") return 10000;
  const a = Number(r.area_km2);
  return Number.isFinite(a) && a > 0 ? Math.sqrt(a / Math.PI) * 1000 : 12000;
}
function areaText(r, outline) {
  const a = Number(r.area_km2);
  const size = Number.isFinite(a) && a > 0 ? `${Math.round(a).toLocaleString()} km²` : "";
  if (r.level === "settlement" || r.geom_type === "buffer10km") {
    return outline
      ? "Coloured shape: the town (OpenStreetMap). Readings cover 10 km around the town, which includes its fields."
      : "Readings cover 10 km around the town (dashed circle); OpenStreetMap has no outline for this town yet.";
  }
  return outline ? `Tehsil border${size ? ` · ${size}` : ""}.` : `Tehsil area${size ? `: ${size}` : ""} (circle shows its size; exact border not available).`;
}
// the town / tehsil under a click: inside a town's 10 km area, or within 28 px of any dot
function placeAt(map, latlng, rows) {
  let best = null, bestD = Infinity;
  const p = map.latLngToContainerPoint(latlng);
  for (const r of rows) {
    const ll = [Number(r.lat), Number(r.lon)];
    const metres = map.distance(latlng, ll);
    const px = p.distanceTo(map.latLngToContainerPoint(ll));
    const inside = r.level === "settlement" && metres <= 10000 && map.getZoom() >= CITY_ZOOM - 1;
    if ((inside || px <= 28) && metres < bestD) { best = r; bestD = metres; }
  }
  return best;
}

// point-in-polygon for a GeoJSON Polygon / MultiPolygon feature (ray casting)
function insideFeature(f, { lat, lng }) {
  const g = f.geometry, polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  const inRing = (ring) => {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  return polys.some(([outer, ...holes]) => inRing(outer) && !holes.some(inRing));
}
