// Decorative animated Pakistan district map for the Login / Sign-up panels.
// `highlight` (a district name) makes that district glow — used by sign-up.
import { useEffect, useMemo, useState } from "react";
import { normKey } from "../services/locationService";

let geoPromise = null;
const loadGeo = () => (geoPromise ||= import("../assets/pakistan-districts-lite.geo.json").then((m) => m.default || m));

const W = 420, H = 440;
const LON0 = 60.7, LON1 = 77.9, LAT0 = 23.5, LAT1 = 37.2;
const KX = Math.cos((30 * Math.PI) / 180);
const sx = W / ((LON1 - LON0) * KX), sy = H / (LAT1 - LAT0), S = Math.min(sx, sy);
const ox = (W - (LON1 - LON0) * KX * S) / 2, oy = (H - (LAT1 - LAT0) * S) / 2;
const px = ([lon, lat]) => `${(ox + (lon - LON0) * KX * S).toFixed(1)},${(oy + (LAT1 - lat) * S).toFixed(1)}`;
const ringsOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

export default function AuthMapArt({ highlight = "", className = "" }) {
  const [geo, setGeo] = useState(null);
  useEffect(() => { let live = true; loadGeo().then((g) => live && setGeo(g)).catch(() => {}); return () => { live = false; }; }, []);

  const shapes = useMemo(() => {
    if (!geo) return [];
    return geo.features.map((f, i) => {
      const d = ringsOf(f.geometry).map((poly) => poly.map((r) => `M${r.map(px).join("L")}Z`).join("")).join("");
      // deterministic "risk" pattern: drier south lights up amber/red
      const c = ringsOf(f.geometry)[0][0];
      const lat = c.reduce((a, p) => a + p[1], 0) / c.length;
      const h = (i * 37) % 11;
      const tone = lat < 27.2 && h < 6 ? (h < 2 ? "r" : "a") : lat < 30 && h < 2 ? "a" : "g";
      return { id: f.properties.id, key: normKey(f.properties.name), name: f.properties.name, d, tone, i };
    });
  }, [geo]);

  const hk = normKey(highlight);
  const hit = hk ? shapes.find((s) => s.key === hk || s.key.startsWith(hk) || hk.startsWith(s.key)) : null;

  return (
    <div className={`auth-map-art ${hit ? "has-hit" : ""} ${className}`} aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <linearGradient id="awBeam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b7f08c" stopOpacity="0" />
            <stop offset=".85" stopColor="#b7f08c" stopOpacity=".18" />
            <stop offset="1" stopColor="#d8ffbb" stopOpacity=".7" />
          </linearGradient>
          <clipPath id="awClip">{shapes.map((s) => <path key={s.id} d={s.d} />)}</clipPath>
        </defs>
        <g className="ama-districts">
          {shapes.map((s) => (
            <path key={s.id} d={s.d} className={`ama-d ama-${s.tone} ${hit?.id === s.id ? "ama-hit" : ""}`} style={{ "--i": s.i % 48 }} />
          ))}
        </g>
        <g clipPath="url(#awClip)"><rect className="ama-beam" x="0" y="-120" width={W} height="120" fill="url(#awBeam)" /></g>
        {hit && <path d={hit.d} className="ama-hit-ring" />}
      </svg>
      {hit && <span className="ama-label">📍 {hit.name}</span>}
    </div>
  );
}
