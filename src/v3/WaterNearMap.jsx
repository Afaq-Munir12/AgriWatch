import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker, Marker, Tooltip as LTooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { basemapLayer } from "../config/mapTiles";
import { OSM_ATTRIBUTION, fetchWaterNear, km, metres, summarise } from "./crops/waterSources";
import { MapPin, Factory, Waves, Crosshair, Layers } from "lucide-react";

const T = {
  title: { en: "Water near your field", ur: "آپ کے کھیت کے قریب پانی" },
  sub: { en: "Canals and watercourses from OpenStreetMap. Tap a button, then tap the map.", ur: "نہریں اور کھال OpenStreetMap سے۔ بٹن دبائیں، پھر نقشے پر ٹیپ کریں۔" },
  markField: { en: "Mark my field", ur: "میرا کھیت لگائیں" },
  markTw: { en: "Mark my tubewell", ur: "میرا ٹیوب ویل لگائیں" },
  tapMap: { en: "Now tap the map", ur: "اب نقشے پر ٹیپ کریں" },
  useGps: { en: "Use my location", ur: "میری لوکیشن" },
  satellite: { en: "Satellite", ur: "سیٹلائٹ" }, streets: { en: "Map", ur: "نقشہ" },
  nearest: { en: "Nearest canals", ur: "قریب ترین نہریں" },
  unnamed: { en: "Unnamed canal / minor", ur: "بے نام نہر / مائنر" },
  watercourse: { en: "Nearest watercourse (khaal)", ur: "قریب ترین کھال" },
  yourTw: { en: "Your tubewell", ur: "آپ کا ٹیوب ویل" },
  mappedWells: { en: "Wells / pumps on the public map", ur: "عوامی نقشے پر کنویں / پمپ" },
  noWells: { en: "Private tubewells are almost never on public maps. Mark yours so the plan knows how far water must travel.", ur: "نجی ٹیوب ویل عموماً عوامی نقشوں پر نہیں ہوتے۔ اپنا ٹیوب ویل لگائیں۔" },
  useCanal: { en: "Use for closure dates", ur: "بندش کی تاریخوں کے لیے منتخب کریں" },
  inUse: { en: "Used in your plan", ur: "منصوبے میں شامل" },
  loading: { en: "Loading canals…", ur: "نہریں لوڈ ہو رہی ہیں…" },
  failed: { en: "Couldn't load canal map right now. Your plan still works.", ur: "ابھی نہروں کا نقشہ لوڈ نہیں ہو سکا۔ منصوبہ پھر بھی کام کرتا ہے۔" },
  none: { en: "No mapped canal within 12 km.", ur: "12 کلومیٹر میں کوئی نقشے والی نہر نہیں۔" },
  far: { en: "from your field", ur: "کھیت سے" },
  fieldNote: { en: "Weather and distances use this point.", ur: "موسم اور فاصلے اسی جگہ سے۔" },
  approx: { en: "Using the area centre. Mark your field for exact distances.", ur: "علاقے کا مرکز استعمال ہو رہا ہے۔ درست فاصلے کے لیے کھیت لگائیں۔" },
};
const tr = (k, lang) => (T[k] ? T[k][lang] || T[k].en : k);

const pin = (color, glyph) => L.divIcon({
  className: "",
  html: `<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);display:grid;place-items:center"><span style="transform:rotate(45deg);color:#fff;font:700 15px/1 system-ui">${glyph}</span></div>`,
  iconSize: [34, 34], iconAnchor: [17, 34],
});
const FIELD_ICON = pin("#1f6b2a", "F");
const TW_ICON = pin("#b06f00", "T");

function Recenter({ center }) {
  const map = useMap();
  useEffect(() => { if (center) map.setView(center, Math.max(map.getZoom(), 13)); }, [center?.[0], center?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
function Clicks({ mode, onPick }) {
  useMapEvents({ click: (e) => { if (mode) onPick(mode, [+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]); } });
  return null;
}

export default function WaterNearMap({ lang, areaCenter, fieldPoint, tubewellPoint, onFieldPoint, onTubewellPoint, selectedCanalId, onUseCanal }) {
  const ur = lang === "ur";
  const [mode, setMode] = useState(null);
  const [base, setBase] = useState("satellite");
  const [data, setData] = useState(null);
  const [state, setState] = useState("idle");
  const field = fieldPoint || areaCenter;

  // load once per ~1 km of movement (cache key rounds to 0.01°)
  const qKey = field ? `${field[0].toFixed(2)},${field[1].toFixed(2)}` : "";
  useEffect(() => {
    if (!field) return;
    const ac = new AbortController();
    setState("loading");
    fetchWaterNear(field[0], field[1], ac.signal).then((d) => { setData(d); setState("ok"); })
      .catch((e) => { if (e.name !== "AbortError") setState("error"); });
    return () => ac.abort();
  }, [qKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const near = useMemo(() => summarise(data, field), [data, field?.[0], field?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const tile = basemapLayer(base === "satellite" ? "satellite" : "streets");

  function pick(m, p) {
    if (m === "field") onFieldPoint(p); else onTubewellPoint(p);
    setMode(null);
  }
  function gps() {
    navigator.geolocation?.getCurrentPosition((pos) => onFieldPoint([+pos.coords.latitude.toFixed(5), +pos.coords.longitude.toFixed(5)]), () => {}, { enableHighAccuracy: true, timeout: 10000 });
  }

  const btn = (on) => `inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-[15px] font-semibold border ${on ? "bg-[#0f3d1f] text-white border-[#0f3d1f]" : "bg-white text-[#17251a] border-[#cfd3c4]"}`;
  const nearestIds = new Set(near.canals.map((c) => c.way.id));

  if (!areaCenter) return null;
  return (
    <div className="bg-white text-[#17251a] rounded-2xl border border-[#dcdcd2] p-4 sm:p-5">
      <div className="text-[18px] font-extrabold flex items-center gap-2"><Waves size={20} className="text-[#2c6fb0]" aria-hidden="true" />{tr("title", lang)}</div>
      <p className="text-[14px] text-[#5d6b60] mt-1">{tr("sub", lang)}</p>

      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" className={btn(mode === "field")} onClick={() => setMode(mode === "field" ? null : "field")}><MapPin size={18} aria-hidden="true" />{tr("markField", lang)}</button>
        <button type="button" className={btn(mode === "tw")} onClick={() => setMode(mode === "tw" ? null : "tw")}><Factory size={18} aria-hidden="true" />{tr("markTw", lang)}</button>
        {"geolocation" in navigator && <button type="button" className={btn(false)} onClick={gps}><Crosshair size={18} aria-hidden="true" />{tr("useGps", lang)}</button>}
        <button type="button" className={btn(false)} onClick={() => setBase(base === "satellite" ? "streets" : "satellite")}><Layers size={18} aria-hidden="true" />{tr(base === "satellite" ? "streets" : "satellite", lang)}</button>
      </div>
      {mode && <div className="mt-2 text-[15px] font-bold text-[#b06f00]" role="status">{tr("tapMap", lang)}</div>}

      <div className={`mt-3 rounded-xl overflow-hidden border border-[#dcdcd2] ${mode ? "ring-4 ring-[#e0a106]" : ""}`} style={{ height: 380, cursor: mode ? "crosshair" : undefined }} dir="ltr">
        <MapContainer center={field} zoom={13} minZoom={6} maxZoom={18} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
          <TileLayer {...tile} />
          <Recenter center={field} />
          <Clicks mode={mode} onPick={pick} />
          {data?.ways.filter((w) => w.kind === "ditch").map((w) => (
            <Polyline key={w.id} positions={w.pts} pathOptions={{ color: "#7fd3ff", weight: 2, opacity: 0.9, dashArray: "4 4" }} />
          ))}
          {data?.ways.filter((w) => w.kind === "canal").map((w) => {
            const hi = nearestIds.has(w.id);
            return (
              <Polyline key={w.id} positions={w.pts} pathOptions={{ color: hi ? "#1e88ff" : "#4aa8ff", weight: hi ? 5 : 3, opacity: 0.95 }}>
                {w.name && <LTooltip sticky>{ur && w.nameUr ? w.nameUr : w.name}</LTooltip>}
              </Polyline>
            );
          })}
          {near.canals.slice(0, 3).map((c) => (
            <Polyline key={`l${c.way.id}`} positions={[field, c.at]} pathOptions={{ color: "#ffffff", weight: 2, dashArray: "6 6", opacity: 0.9 }} />
          ))}
          {data?.wells.map((w) => (
            <CircleMarker key={w.id} center={[w.lat, w.lon]} radius={6} pathOptions={{ color: "#fff", weight: 2, fillColor: "#b06f00", fillOpacity: 1 }}>
              <LTooltip>{w.name || (w.kind === "pumping_station" ? "Pumping station" : "Well")}</LTooltip>
            </CircleMarker>
          ))}
          <Marker position={field} icon={FIELD_ICON} draggable eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onFieldPoint([+p.lat.toFixed(5), +p.lng.toFixed(5)]); } }}>
            <LTooltip>{ur ? "آپ کا کھیت" : "Your field"}</LTooltip>
          </Marker>
          {tubewellPoint && (
            <Marker position={tubewellPoint} icon={TW_ICON} draggable eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onTubewellPoint([+p.lat.toFixed(5), +p.lng.toFixed(5)]); } }}>
              <LTooltip>{tr("yourTw", lang)}</LTooltip>
            </Marker>
          )}
        </MapContainer>
      </div>
      <div className="flex flex-wrap gap-3 text-[12px] text-[#5d6b60] mt-2" dir="ltr">
        <span className="inline-flex items-center gap-1"><span className="inline-block w-5 h-1 rounded bg-[#1e88ff]" />{ur ? "نہر / مائنر" : "Canal / minor"}</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block w-5 border-t-2 border-dashed border-[#7fd3ff]" />{ur ? "کھال" : "Watercourse"}</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-full bg-[#b06f00]" />{ur ? "کنواں / پمپ" : "Well / pump"}</span>
        <span>{OSM_ATTRIBUTION}</span>
      </div>
      <p className="text-[13px] text-[#5d6b60] mt-1">{fieldPoint ? tr("fieldNote", lang) : tr("approx", lang)}</p>

      {/* nearest list */}
      <div className="mt-3 space-y-2">
        {state === "loading" && <div className="text-[15px]">{tr("loading", lang)}</div>}
        {state === "error" && <div className="text-[15px] text-[#7a1f10]">{tr("failed", lang)}</div>}
        {state === "ok" && (
          <>
            <div className="text-[15px] font-bold">{tr("nearest", lang)}</div>
            {near.canals.length === 0 && <div className="text-[15px] text-[#5d6b60]">{tr("none", lang)}</div>}
            <ul className="space-y-2">
              {near.canals.map((c) => {
                const using = c.calendar && c.calendar.id === selectedCanalId;
                return (
                  <li key={c.way.id} className="flex flex-wrap items-center gap-2 justify-between rounded-xl bg-[#eef5fc] px-3 py-2">
                    <div>
                      <div className="font-semibold text-[15px]">{c.name ? (ur && c.nameUr ? c.nameUr : c.name) : tr("unnamed", lang)}</div>
                      <div className="text-[13px] text-[#3c4a3f]">{km(c.d)} {tr("far", lang)}{c.calendar ? ` · ${ur ? c.calendar.ur : c.calendar.group}` : ""}</div>
                    </div>
                    {c.calendar && (using
                      ? <span className="text-[13px] font-bold text-[#1f6b2a]">✓ {tr("inUse", lang)}</span>
                      : <button type="button" className={btn(false)} onClick={() => onUseCanal(c.calendar.id)}>{tr("useCanal", lang)}</button>)}
                  </li>
                );
              })}
            </ul>
            {near.ditch && <div className="text-[14px]">{tr("watercourse", lang)}: <b>{km(near.ditch.d)}</b></div>}
            {tubewellPoint && <div className="text-[14px]">{tr("yourTw", lang)}: <b>{km(metres(field, tubewellPoint))}</b> {tr("far", lang)}</div>}
            {near.wells.length > 0
              ? <div className="text-[14px]">{tr("mappedWells", lang)}: {near.wells.map((w) => km(w.d)).join(", ")}</div>
              : !tubewellPoint && <div className="text-[13px] text-[#5d6b60]">{tr("noWells", lang)}</div>}
          </>
        )}
      </div>
    </div>
  );
}
