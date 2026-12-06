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
import { MapContainer, TileLayer, GeoJSON, Circle, CircleMarker, Marker, Tooltip as LTooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTheme } from "../theme/ThemeContext";
import { ArrowLeft, Crosshair, Layers, MapPin, ChevronRight, X, Map as MapIcon } from "lucide-react";
import { basemapLayer, BASEMAPS } from "../config/mapTiles";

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
const norm = (s) => String(s || "").toLowerCase().replace(/\b(district|subdivision|agency|tehsil)\b/g, "").replace(/[^a-z]/g, "");

/** Attach every forecast row to the district outline it belongs to. */
function assignRows(geo, rows) {
  const feats = geo.features.map((f) => ({ f, id: f.properties.id, key: norm(f.properties.name), bb: (f._bb ||= bboxOf(f.geometry)) }));
  // Real districts win a name over old FR / agency strips ("Peshawar Subdivision" must not take Peshawar's forecast).
  const minor = (x) => /\b(subdivision|agency)\b/i.test(x.f.properties.name);
  const byName = new Map([...feats.filter(minor), ...feats.filter((x) => !minor(x))].map((x) => [x.key, x]));
  const groups = new Map();
  for (const r of rows) {
    const lat = Number(r.lat), lon = Number(r.lon);
    let hit = null;
    if (!r.level || r.level === "district") hit = byName.get(norm(r.name)) || null;
    if (!hit && Number.isFinite(lat) && Number.isFinite(lon)) {
      hit = feats.find((x) => lon >= x.bb[0] && lon <= x.bb[2] && lat >= x.bb[1] && lat <= x.bb[3] && inGeom(lon, lat, x.f.geometry)) || null;
    }
    if (!hit) continue;
    if (!groups.has(hit.id)) groups.set(hit.id, []);
    groups.get(hit.id).push(r);
  }
  const stats = new Map();
  for (const [id, list] of groups) stats.set(id, summarize(list));
  return stats;
}

function summarize(list) {
  {
    const primary = list.find((r) => r.level === "district") || null;
    const probs = list.map((r) => Number(r.p_drought)).filter(Number.isFinite);
    const groupsArr = list.map((r) => Number(r.warning_group) || 0);
    const spis = list.map(spiClass).filter((v) => v != null);
    return {
      rows: list,
      primary,
      n: list.length,
      group: primary ? Number(primary.warning_group) || 0 : Math.max(...groupsArr),
      p: primary && Number.isFinite(Number(primary.p_drought)) ? Number(primary.p_drought) : probs.length ? probs.reduce((a, b) => a + b, 0) / probs.length : NaN,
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
}) {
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
  state.current = { stats, mode, selected, onPick, basemap, colors };

  const styleFor = useCallback((feature) => {
    const { stats: st, mode: md, selected: sel, basemap: bm, colors: cs } = state.current;
    const hov = hovRef.current;
    const k = bm === "light" ? 1 : bm === "satellite" ? 0.82 : 0.72; // let streets / imagery show through
    const id = feature.properties.id;
    const s = st.get(id);
    const isSel = sel === id, isHov = hov === id, dim = sel && !isSel;
    const dark = document.documentElement.classList.contains("dark");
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

  const resetView = useCallback(() => {
    setSelected(null);
    focusedRef.current = null;
    const map = mapRef.current;
    if (!map) return;
    const ids = [...state.current.stats.keys()];
    if (national && ids.length && ids.length < 120) {
      const b = ids.map((id) => layersById.current.get(id)?.getBounds()).filter(Boolean).reduce((a, x) => a.extend(x));
      map.flyToBounds(b, { padding: [24, 24], duration: 1 });
    } else map.flyToBounds(PAKISTAN_BOUNDS, { duration: 1 });
  }, [national]);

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
      click: () => { mapRef.current?.scrollWheelZoom.enable(); selectDistrict(id); },
    });
    layer.bindTooltip(() => {
      const s = state.current.stats.get(id);
      const md = state.current.mode;
      const val = !s ? "No forecast in view"
        : md === "probability" ? `Drought chance ${pct(s.p)}`
        : md === "spi" ? `SPI condition: ${s.spi == null ? "—" : SPI_LABELS[s.spi]}`
        : labels[s.group];
      return `<div class="aw-tip-name">${escapeHtml(feature.properties.name)}</div><div class="aw-tip-val"><i style="background:${colorFor(s, md, state.current.colors)}"></i>${val}</div><div class="aw-tip-hint">${s ? "Click to zoom in" : escapeHtml(feature.properties.province || "")}</div>`;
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
    const lat = Number(focus.lat), lon = Number(focus.lon);
    const sublevel = focus.level && focus.level !== "district" && Number.isFinite(lat) && Number.isFinite(lon);
    focusTimers.current = [
      setTimeout(() => { setSelected(fid); flyTo(fid); }, 300),
      sublevel && setTimeout(() => {
        const m = mapRef.current; if (!m) return;
        const wide = m.getSize().x > 760;
        const z = focus.level === "settlement" ? 10.5 : 9.5;
        // keep the point clear of the side panel on wide screens
        const pt = m.project([lat, lon], z).add([wide ? 150 : 0, 0]);
        m.flyTo(m.unproject(pt, z), z, { duration: 1.1, easeLinearity: 0.25 });
      }, 1650),
    ].filter(Boolean);
  }, [geo, focusKey, stats, flyTo, national]); // eslint-disable-line react-hooks/exhaustive-deps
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
      if (!selected) return;
      const sel = stats.get(selected);
      if (sel && sel.rows.some((r) => r.level && r.level !== "district")) return;
    } else if (!valid.length) return;
    let live = true;
    loadSubareas().then((rows) => live && setSub(Array.isArray(rows) ? rows : [])).catch(() => live && setSub([]));
    return () => { live = false; };
  }, [selected, loadSubareas, sub, stats, national, valid.length]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && state.current.selected && national) resetView(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [national, resetView]);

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

  const ranking = useMemo(() => {
    if (!national || !geo) return [];
    return [...stats.entries()]
      .map(([id, s]) => ({ id, s, name: geo.features.find((f) => f.properties.id === id)?.properties.name || id }))
      .sort((a, b) => b.s.group - a.s.group || (a.s.observed ? a.s.spiMin - b.s.spiMin : (b.s.p || 0) - (a.s.p || 0)))
      .slice(0, 6);
  }, [stats, geo, national]);

  const counts = useMemo(() => {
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
          <p className="aw-map-eyebrow"><span className="aw-live-dot" /> {national ? "National district view" : "Your district"}</p>
          <h3 className="font-display text-lg sm:text-xl font-semibold text-ink">{title || (national ? "Pakistan drought risk map" : "Your area on the map")}</h3>
          <p className="text-xs text-ink/55 mt-1">{subtitle || "Each district is shaded by its forecast. Click any district to zoom in and see its sub-areas."}</p>
        </div>
        <div className="aw-seg" role="tablist" aria-label="Colour districts by">
          <Layers size={14} className="text-ink/40 mx-1 shrink-0" />
          {[["risk", modes.includes("probability") ? "Risk warning" : "Drought level"], ["probability", "Probability"], ["spi", "SPI condition"]].filter(([k]) => modes.includes(k)).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? "is-on" : ""} onClick={() => setMode(k)}>{l}</button>
          ))}
        </div>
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

      <div className="aw-map-stage" style={{ height: h }}>
        {geoError && <p className="p-4 text-danger text-sm">{geoError}</p>}
        <MapContainer
          bounds={PAKISTAN_BOUNDS}
          zoomSnap={0.5}
          zoomDelta={0.5}
          minZoom={4.5}
          maxZoom={13}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
          className="aw-leaflet"
          attributionControl
        >
          <MapRefBridge onReady={onMapReady} onResize={refit} />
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
          {selected && subRows.filter((r) => r.level === "settlement" && r.loc_id === focus?.loc_id).map((r) => (
            <Circle key={`area-${r.loc_id}`} center={[Number(r.lat), Number(r.lon)]} radius={10000} interactive={false}
              pathOptions={{ color: rowColor(r, mode, colors), weight: 2, dashArray: "5 5", fillColor: rowColor(r, mode, colors), fillOpacity: 0.12 }} />
          ))}
          {selected && subRows.filter((r) => !homeIds.has(r.loc_id)).map((r, i) => {
            const isFocus = r.loc_id === focus?.loc_id;
            return (
              <CircleMarker
                key={`sub-${r.loc_id}-${isFocus ? "f" : ""}`}
                center={[Number(r.lat), Number(r.lon)]}
                radius={isFocus ? 10 : r.level === "settlement" ? 5 : 7.5}
                className={`aw-sub-dot ${isFocus ? "aw-sub-dot-focus" : ""} aw-sub-${r.level}`}
                pathOptions={{ color: isFocus ? "#0b3d1e" : "#fff", weight: isFocus ? 3 : 1.5, fillColor: rowColor(r, mode, colors), fillOpacity: 0.95 }}
                eventHandlers={{ click: () => onPick?.(r.loc_id), add: (e) => e.target.getElement()?.style.setProperty("--aw-d", `${Math.min(i, 30) * 35}ms`) }}
              >
                <LTooltip direction="top" offset={[0, -6]} className={r.level === "tehsil" || isFocus ? "aw-map-tip aw-sub-label" : "aw-map-tip"} opacity={1} permanent={r.level === "tehsil" || isFocus}>
                  {r.level === "tehsil" || isFocus ? <span>{r.name}</span> : (
                    <>
                      <div className="aw-tip-name">{r.name}</div>
                      <div className="aw-tip-val"><i style={{ background: rowColor(r, mode, colors) }} />{labels[Number(r.warning_group) || 0]} · {rowVal(r)}</div>
                      <div className="aw-tip-hint">{r.level === "settlement" ? "Town" : "Tehsil"}{onPick ? " · click for its forecast" : ""}</div>
                    </>
                  )}
                </LTooltip>
              </CircleMarker>
            );
          })}

          {/* farmer / public: the selected area as a pulsing pin */}
          {!national && valid.map((r) => (
            <Marker key={`pt-${r.loc_id}-${mode}`} position={[Number(r.lat), Number(r.lon)]} icon={pinIcon(rowColor(r, mode, colors))} zIndexOffset={1000}>
              <LTooltip direction="top" offset={[0, -14]} className="aw-map-tip" opacity={1}>
                <div className="aw-tip-name">{r.name}</div>
                <div className="aw-tip-val"><i style={{ background: rowColor(r, mode, colors) }} />{labels[Number(r.warning_group) || 0]} · {rowVal(r)}</div>
                <div className="aw-tip-hint">Your selected area</div>
              </LTooltip>
            </Marker>
          ))}
        </MapContainer>

        {!geo && !geoError && <div className="aw-map-loading"><span className="btn-spinner !border-primary/30 !border-t-primary" /> Drawing district outlines…</div>}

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
          <div className="aw-legend-row aw-legend-nodata"><i />{modes.includes("probability") ? "No forecast in view" : "Not assessed / no data"}</div>
        </div>

        {/* national: most at-risk districts */}
        {national && !selected && ranking.length > 0 && (
          <div className="aw-rank">
            <p className="aw-rank-title">{ranking[0]?.s.observed ? "Driest districts (lowest SPI-6)" : "Highest risk districts"}</p>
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
                <h4>{selFeature.properties.name}</h4>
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
                  <div><span>SPI condition</span><strong>{sel.spi == null ? "—" : SPI_LABELS[sel.spi]}</strong></div>
                  {modes.includes("probability") && <div><span>Highest in district</span><strong>{pct(sel.pMax)}</strong></div>}
                  {sel.observed && <div><span>Lowest SPI-6</span><strong>{Number.isFinite(sel.spiMin) ? sel.spiMin.toFixed(2) : "—"}</strong></div>}
                  {subRows.length > 0 && <div><span>Sub-areas shown</span><strong>{subRows.length}</strong></div>}
                  {subRows.length > 0 && <div><span>With warnings</span><strong>{subRows.filter((r) => Number(r.warning_group) >= 1).length}</strong></div>}
                </div>
                {!national && loadSubareas && sub == null && <p className="aw-panel-loading"><span className="btn-spinner !w-3 !h-3 !border-primary/30 !border-t-primary" /> Loading tehsils &amp; towns…</p>}
                {national && loadSubareas && sub == null && <p className="aw-panel-loading"><span className="btn-spinner !w-3 !h-3 !border-primary/30 !border-t-primary" /> Loading tehsils &amp; towns…</p>}
                {subRows.length > 0 && (
                  <div className="aw-sublist">
                    <p className="aw-sublist-title">Tehsils &amp; towns</p>
                    {subRows.filter((r) => r.level === "tehsil").sort((a, b) => a.name.localeCompare(b.name)).concat(subRows.filter((r) => r.level !== "tehsil").sort((a, b) => (a.teh_id || "").localeCompare(b.teh_id || "") || a.name.localeCompare(b.name))).map((r) => (
                      <button key={r.loc_id} className={`aw-sublist-row ${r.level === "tehsil" ? "is-tehsil" : ""} ${r.loc_id === focus?.loc_id ? "is-on" : ""}`} onClick={() => onPick?.(r.loc_id)}>
                        <i style={{ background: rowColor(r, mode, colors) }} />
                        <span className="truncate">{r.name}</span>
                        <em>{r.level === "tehsil" ? "Tehsil" : "Town"}</em>
                        <strong>{rowVal(r, 0)}</strong>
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
      <p className="text-[11px] text-ink/45 mt-3">District outlines are approximate and for visualisation only. {modes.includes("probability") ? "Colours come from the monthly forecast; this is a research forecast, not an official alert." : "Colours show measured rainfall (SPI-6 from NASA IMERG satellite data); for official drought declarations follow PMD / NDMA."}</p>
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
