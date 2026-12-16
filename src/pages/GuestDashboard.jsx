// Guest preview: a live drought outlook for four major cities on a map,
// the rest of the country locked behind a free account.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Tooltip as LTooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowRight, Lock, CloudRain, Sun, Droplets, MapPin, Sprout, BellRing, Calculator, Languages, Sparkles } from "lucide-react";
import logo from "../assets/logo.jpeg";
import districts from "../assets/pakistan-districts.geo.json";
import LanguageToggle from "../components/LanguageToggle";
import { useLanguage } from "../i18n/LanguageContext";
import { v3, modeledLocations } from "../v3/api";
import { basemapLayer } from "../config/mapTiles";
import "./guest.css";

// The four preview cities: the settlement-level location and the district outline to light up.
// districts: the outlines (by loc_id) that light up for each city — Karachi is six districts
const cityOf = (f) => CITIES.find((c) => c.districts.includes(f.properties.id));
const CITIES = [
  // on phones the label goes under the pin, so it isn't cut off at the screen's right edge
  { key: "rawalpindi", districts: ["DIST_PK630"], name: "Rawalpindi", ur: "راولپنڈی", province: "Punjab", fallbackId: "CITY_1166993", lat: 33.597, lon: 73.048, narrowSide: "bottom" },
  { key: "peshawar", districts: ["DIST_PK528"], name: "Peshawar", ur: "پشاور", province: "Khyber Pakhtunkhwa", fallbackId: "CITY_1168197", lat: 34.008, lon: 71.578, side: "left" },
  { key: "quetta", districts: ["DIST_PK226"], name: "Quetta", ur: "کوئٹہ", province: "Balochistan", fallbackId: "CITY_1167528", lat: 30.184, lon: 67.001 },
  { key: "karachi", districts: ["DIST_PK702", "DIST_PK704", "DIST_PK712", "DIST_PK714", "DIST_PK721", "DIST_PK729"], name: "Karachi", ur: "کراچی", province: "Sindh", fallbackId: "CITY_1174872", lat: 24.861, lon: 67.01 },
];
const labelOffset = (side) => (side === "left" ? [-10, 0] : side === "bottom" ? [0, 10] : [10, 0]);
const LEVELS = [
  { en: "No warning", ur: "کوئی خطرہ نہیں", color: "#3fae49" },
  { en: "Drought risk", ur: "خشک سالی کا خطرہ", color: "#e0a106" },
  { en: "Severe risk", ur: "شدید خطرہ", color: "#e0452a" },
];
const NOW = { normal: ["No drought", "خشک سالی نہیں"], wet: ["Wetter than usual", "معمول سے زیادہ بارش"], mild: ["Drought watch", "نظر رکھیں"], moderate: ["Moderate drought", "درمیانی خشک سالی"], severe: ["Severe drought", "شدید خشک سالی"], extreme: ["Extreme drought", "انتہائی خشک سالی"] };

const T = {
  kicker: { en: "Guest preview · live data", ur: "مہمان پیش نظارہ · براہِ راست ڈیٹا" },
  title: { en: "This month's drought outlook for four major cities", ur: "چار بڑے شہروں کے لیے اس مہینے کی خشک سالی کی پیشگوئی" },
  body: { en: "These are the same live forecasts AgriWatch makes every month for all 1,340 locations in Pakistan. Pick a city on the map or below.", ur: "یہ وہی براہِ راست پیشگوئیاں ہیں جو AgriWatch ہر ماہ پاکستان کے 1,340 مقامات کے لیے بناتا ہے۔ نقشے پر یا نیچے شہر چنیں۔" },
  chance: { en: "chance of a drought month", ur: "خشک مہینے کا امکان" },
  now: { en: "Right now", ur: "ابھی" },
  rain: { en: "Rain, last 30 days", ur: "پچھلے 30 دن کی بارش" },
  ofNormal: { en: "of normal", ur: "معمول کا" },
  loading: { en: "Loading live forecast…", ur: "پیشگوئی لوڈ ہو رہی ہے…" },
  failed: { en: "Forecast not available right now.", ur: "پیشگوئی اس وقت دستیاب نہیں۔" },
  locked: { en: "Create a free account to see this district", ur: "یہ ضلع دیکھنے کے لیے مفت اکاؤنٹ بنائیں" },
  moreTitle: { en: "See your own tehsil or village", ur: "اپنی تحصیل یا گاؤں دیکھیں" },
  moreBody: { en: "With a free account you get 1,336 more locations and tools made for your field.", ur: "مفت اکاؤنٹ کے ساتھ 1,336 مزید مقامات اور آپ کے کھیت کے لیے ٹولز۔" },
  m1: { en: "Your own area's forecast", ur: "اپنے علاقے کی پیشگوئی" },
  m2: { en: "Crop stress from satellites", ur: "سیٹلائٹ سے فصل کا دباؤ" },
  m3: { en: "Tubewell water calculator", ur: "ٹیوب ویل پانی کا حساب" },
  m4: { en: "Urdu alerts and complaints", ur: "اردو الرٹس اور شکایات" },
  create: { en: "Create free account", ur: "مفت اکاؤنٹ بنائیں" },
  signin: { en: "Sign in", ur: "سائن ان" },
  home: { en: "Home", ur: "ہوم" },
  forecastFor: { en: "Forecast for", ur: "پیشگوئی برائے" },
  research: { en: "Research forecast from satellite data, not an official NDMA alert.", ur: "سیٹلائٹ ڈیٹا سے تحقیقی پیشگوئی، سرکاری NDMA الرٹ نہیں۔" },
};

const monthName = (m) => {
  if (!m) return "";
  const d = new Date(`${String(m).slice(0, 7)}-01T00:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en", { month: "long", year: "numeric" });
};

function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const calm = document.documentElement.classList.contains("aw-calm");
    if (calm) map.setView([target.lat, target.lon], 8); else map.flyTo([target.lat, target.lon], 8, { duration: 1.2 });
  }, [target, map]);
  return null;
}

export default function GuestDashboard() {
  const { lang } = useLanguage();
  const ur = lang === "ur";
  const t = (k) => T[k][ur ? "ur" : "en"];
  const [data, setData] = useState({});       // key -> {status, forecast, drought, rain30}
  const [sel, setSel] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const geoRef = useRef(null);
  const narrow = typeof window !== "undefined" && window.matchMedia?.("(max-width: 640px)").matches;

  useEffect(() => {
    const ac = new AbortController();
    modeledLocations(ac.signal).catch(() => []).then((locs) => {
      CITIES.forEach((c) => {
        const hit = (locs || []).find((l) => l.level === "settlement" && l.name?.toLowerCase() === c.name.toLowerCase());
        const id = hit?.loc_id || c.fallbackId;
        setData((s) => ({ ...s, [c.key]: { status: "loading" } }));
        v3("guest", `forecast/${encodeURIComponent(id)}`, ac.signal)
          .then((x) => setData((s) => ({ ...s, [c.key]: { status: "ok", forecast: x.forecast, drought: x.drought, rain30: x.rain30 } })))
          .catch((e) => { if (e.name !== "AbortError") setData((s) => ({ ...s, [c.key]: { status: "error" } })); });
      });
    });
    return () => ac.abort();
  }, []);

  const levelOf = (k) => {
    const g = data[k]?.forecast?.warning_group;
    return Number.isInteger(g) ? Math.max(0, Math.min(2, g)) : null;
  };
  const month = useMemo(() => Object.values(data).find((d) => d.forecast?.target_date)?.forecast?.target_date, [data]);

  const pick = (c) => { setSel(c.key); setFlyTarget({ ...c, _t: Date.now() }); };

  // outline style: the four preview districts glow in their risk colour, the rest stay dim and locked
  const styleFor = (f) => {
    const city = cityOf(f);
    if (!city) return { color: "rgba(183,240,140,.22)", weight: 0.6, fillColor: "#0c1f14", fillOpacity: 0.55 };
    const lv = levelOf(city.key);
    const col = lv == null ? "#8fce5b" : LEVELS[lv].color;
    return { color: col, weight: sel === city.key ? 3 : 2, fillColor: col, fillOpacity: sel === city.key ? 0.55 : 0.38 };
  };
  const onEach = (f, layer) => {
    const city = cityOf(f);
    if (city) {
      layer.on({ click: () => pick(city) });
      return;
    }
    layer.bindTooltip(`<span class="gst-lock-tip">🔒 ${f.properties.name} · ${t("locked")}</span>`, { sticky: true, direction: "top", className: "gst-tooltip" });
    layer.on({
      mouseover: (e) => e.target.setStyle({ fillOpacity: 0.72, color: "rgba(183,240,140,.45)" }),
      mouseout: (e) => geoRef.current?.resetStyle(e.target),
    });
  };
  useEffect(() => { geoRef.current?.setStyle(styleFor); }); // re-colour when data or selection changes

  const tile = basemapLayer("light", "dark");

  return (
    <div className={`gst-page ${ur ? "i18n-ur" : ""}`} dir={ur ? "rtl" : undefined}>
      <nav className="gst-nav">
        <Link to="/" className="gst-brand"><img src={logo} alt="" /><span><b>AgriWatch</b><small>Pakistan</small></span></Link>
        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageToggle className="gst-tool" />
          <Link to="/login" className="gst-ghost hidden sm:inline-flex">{t("signin")}</Link>
          <Link to="/signup" className="gst-cta"><span className="hidden sm:inline">{t("create")}</span><span className="sm:hidden">{ur ? "اکاؤنٹ بنائیں" : "Sign up"}</span> <ArrowRight size={14} className="rtl:rotate-180" /></Link>
        </div>
      </nav>

      <header className="gst-head">
        <p className="gst-kicker"><Sparkles size={13} /> {t("kicker")}</p>
        <h1 className="font-display">{t("title")}</h1>
        <p className="gst-lead">{t("body")}</p>
        {month && <p className="gst-month"><CloudRain size={14} /> {t("forecastFor")} <b dir="ltr">{monthName(month)}</b></p>}
      </header>

      <main className="gst-main">
        <section className="gst-map-wrap" aria-label="Map of Pakistan with four preview cities">
          <MapContainer center={narrow ? [29.9, 69.6] : [30.2, 69.4]} zoom={narrow ? 4.6 : 5} zoomSnap={0.2} minZoom={4} maxZoom={9} scrollWheelZoom={false} className="gst-map" zoomControl={true} attributionControl={true}>
            <TileLayer {...tile} />
            <GeoJSON ref={geoRef} data={districts} style={styleFor} onEachFeature={onEach} />
            {CITIES.map((c) => {
              const lv = levelOf(c.key);
              const d = data[c.key];
              const col = lv == null ? "#b7f08c" : LEVELS[lv].color;
              const pct = d?.forecast?.p_drought != null ? `${Math.round(d.forecast.p_drought * 100)}%` : "…";
              return (
                <CircleMarker key={c.key} center={[c.lat, c.lon]} radius={sel === c.key ? 11 : 8}
                  pathOptions={{ color: "#ffffff", weight: 2.5, fillColor: col, fillOpacity: 1, className: "gst-pin" }}
                  eventHandlers={{ click: () => pick(c) }}>
                  <LTooltip permanent direction={(narrow && c.narrowSide) || c.side || "right"} offset={labelOffset((narrow && c.narrowSide) || c.side)} className="gst-label">
                    <b>{ur ? c.ur : c.name}</b> <span>{pct}</span>
                  </LTooltip>
                </CircleMarker>
              );
            })}
            <FlyTo target={flyTarget} />
          </MapContainer>
          <div className="gst-legend" aria-hidden="true">
            {LEVELS.map((l) => <span key={l.en}><i style={{ background: l.color }} />{ur ? l.ur : l.en}</span>)}
            <span><i className="gst-legend-lock"><Lock size={10} /></i>{ur ? "مقفل" : "Locked"}</span>
          </div>
        </section>

        <aside className="gst-side">
          <div className="gst-cards">
            {CITIES.map((c, i) => {
              const d = data[c.key] || { status: "loading" };
              const lv = levelOf(c.key);
              const L = lv == null ? null : LEVELS[lv];
              const nowCat = d.drought?.assessed === false ? null : d.drought?.category;
              const rain = d.rain30;
              return (
                <button key={c.key} type="button" onClick={() => pick(c)} className={`gst-card ${sel === c.key ? "is-on" : ""}`} style={{ "--i": i, "--c": L?.color || "#8fce5b" }}>
                  <div className="gst-card-top">
                    <span className="gst-card-name"><MapPin size={14} /> {ur ? c.ur : c.name}<small>{c.province}</small></span>
                    {L && <span className="gst-badge">{ur ? L.ur : L.en}</span>}
                  </div>
                  {d.status === "loading" && <p className="gst-muted">{t("loading")}</p>}
                  {d.status === "error" && <p className="gst-muted">{t("failed")}</p>}
                  {d.status === "ok" && (
                    <>
                      <div className="gst-chance">
                        <b dir="ltr">{d.forecast?.p_drought != null ? `${Math.round(d.forecast.p_drought * 100)}%` : "–"}</b>
                        <span>{t("chance")}</span>
                      </div>
                      <div className="gst-meter"><i style={{ width: `${Math.round((d.forecast?.p_drought || 0) * 100)}%` }} /></div>
                      <dl className="gst-facts">
                        <div><dt><Sun size={13} /> {t("now")}</dt><dd>{nowCat && NOW[nowCat] ? NOW[nowCat][ur ? 1 : 0] : "–"}</dd></div>
                        <div><dt><Droplets size={13} /> {t("rain")}</dt><dd dir="ltr">{rain?.rain_mm != null ? `${Math.round(rain.rain_mm)} mm` : "–"}{rain?.pct_of_normal != null && <small> · {Math.round(rain.pct_of_normal)}% {t("ofNormal")}</small>}</dd></div>
                      </dl>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <div className="gst-more">
            <div className="gst-more-lock"><Lock size={18} /></div>
            <h2 className="font-display">{t("moreTitle")}</h2>
            <p>{t("moreBody")}</p>
            <ul>
              <li><MapPin size={14} /> {t("m1")}</li>
              <li><Sprout size={14} /> {t("m2")}</li>
              <li><Calculator size={14} /> {t("m3")}</li>
              <li><Languages size={14} /> {t("m4")}</li>
            </ul>
            <div className="gst-more-btns">
              <Link to="/signup" className="gst-cta gst-cta-lg">{t("create")} <ArrowRight size={15} className="rtl:rotate-180" /></Link>
              <Link to="/login" className="gst-ghost">{t("signin")}</Link>
            </div>
          </div>
          <p className="gst-note"><BellRing size={12} /> {t("research")}</p>
        </aside>
      </main>
    </div>
  );
}
