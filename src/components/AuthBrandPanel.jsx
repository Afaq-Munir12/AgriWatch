// ============================================================
// AgriWatch — shared brand panel for Sign in / Sign up
// Shows LIVE status from the AgriWatch Forecast API (latest forecast month and
// newest daily rainfall date), so the first screen reflects the real system.
// ============================================================
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CloudRain, Sprout, ShieldCheck, Satellite } from "lucide-react";
import logo from "../assets/logo.jpeg";
import AuthMapArt from "./AuthMapArt";
import { forecastApi } from "../v3/api";

const fmtMonth = (s) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) : null);
const fmtDay = (s) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : null);

const POINTS = [
  { icon: CloudRain, title: "Rainfall-drought outlook", text: "Monthly forecasts for 1,340 districts, tehsils and towns." },
  { icon: Sprout, title: "Crop-stress risk for farmers", text: "Satellite crop health with an AI forecast for each farming zone." },
  { icon: ShieldCheck, title: "Checked against reality", text: "Every forecast is scored when the real rainfall and crop data arrive." },
];

export default function AuthBrandPanel({ mode = "login", highlight = "", steps }) {
  const [live, setLive] = useState(null);
  useEffect(() => {
    const c = new AbortController();
    forecastApi.health(c.signal).then((h) => setLive(h)).catch(() => setLive(false));
    return () => c.abort();
  }, []);

  const month = live && fmtMonth(live.latest_rainfall_drought_month);
  const rainDay = live && fmtDay(live.latest_rainfall_30d_day);
  const headline = mode === "signup" ? "Join Pakistan's drought early-warning network." : "Drought intelligence for every district of Pakistan.";
  const sub = mode === "signup"
    ? "Create your account to receive forecasts for your own district, tehsil or town — in English or Urdu."
    : "Sign in to see this month's forecast for your area, measured crop health and rainfall, and how past forecasts performed.";

  return (
    <aside className="awa-brand" dir="ltr" aria-label="About AgriWatch">
      <div className="awa-brand-map"><AuthMapArt highlight={highlight} /></div>
      <div className="awa-brand-glow" />

      <Link to="/" className="awa-logo">
        <img src={logo} alt="" />
        <span><strong>AgriWatch Pakistan</strong><small>GeoAI drought intelligence</small></span>
      </Link>

      <div className="awa-brand-copy">
        <span className={`awa-live ${live ? "is-live" : ""}`}>
          <i />
          {live && month ? `Live · forecasts for ${month}${rainDay ? ` · rainfall to ${rainDay}` : ""}` : live === false || live ? "Monthly forecasts · daily rainfall" : "Connecting to the forecast network…"}
        </span>
        <h2>{headline}</h2>
        <p>{sub}</p>
      </div>

      {steps?.length ? (
        <ol className="awa-steps">
          {steps.map((s, i) => <li key={s}><b>{i + 1}</b><span>{s}</span></li>)}
        </ol>
      ) : (
        <ul className="awa-points">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title}><span className="awa-point-icon"><Icon size={18} /></span><span><strong>{title}</strong><small>{text}</small></span></li>
          ))}
        </ul>
      )}

      <p className="awa-sources"><Satellite size={13} /> Data: NASA IMERG &amp; MODIS · ECMWF ERA5 · NOAA CFSv2 · Google Earth Engine</p>
    </aside>
  );
}
