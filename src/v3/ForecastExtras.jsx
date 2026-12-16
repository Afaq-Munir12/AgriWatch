// ============================================================
// AgriWatch — new forecast panels (pipeline data)
//   ConditionsPanel  crop-stress forecast (V4A-RT), measured crop health,
//                    last-30-day rainfall vs normal
//   ForecastRecord   charts + past forecasts compared with what happened
// Every value states whether it is a FORECAST or a MEASUREMENT, and its month.
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { Sprout, Leaf, CloudRain, Info, Droplets } from "lucide-react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Legend, BarChart, Bar } from "recharts";
import Card from "../components/Card";
import { v3 } from "./api";

export const RISK = {
  low: { label: "Low", ur: "کم", color: "#2f8f2f" },
  medium: { label: "Medium", ur: "درمیانہ", color: "#db9c17" },
  high: { label: "High", ur: "زیادہ", color: "#c73b22" },
};
export const HEALTH = {
  healthy: { label: "Healthy", color: "#2f8f2f" },
  mild: { label: "Mild stress", color: "#a6b21d" },
  moderate: { label: "Moderate stress", color: "#db9c17" },
  severe: { label: "Severe stress", color: "#e0662a" },
  extreme: { label: "Extreme stress", color: "#a50026" },
};
export const RAIN = {
  "much below": "#c73b22", below: "#db9c17", "near normal": "#2f8f2f", above: "#3b8bc4", "much above": "#1f5fa0", "dry season": "#8a9184",
};
const METHOD = {
  persistence: "Recent crop condition (in this zone the AI model did not beat it in validation)",
  national: "AI model (national), chosen by 8-year validation for this zone",
  zone: "AI model trained for this agro-ecological zone",
  blend: "Average of AI model and recent crop condition (best in validation here)",
};
const pct = (v, d = 0) => (Number.isFinite(Number(v)) ? `${(Number(v) * 100).toFixed(d)}%` : "—");
const num = (v, d = 1) => (Number.isFinite(Number(v)) ? Number(v).toFixed(d) : "—");
const month = (s) => {
  if (!s) return "—";
  const d = new Date(`${String(s).slice(0, 10)}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
};
const day = (s) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "—");

export const NOW = {
  extreme: { label: "Extreme drought", ur: "انتہائی خشک سالی", color: "#8b1a10" },
  severe: { label: "Severe drought", ur: "شدید خشک سالی", color: "#c73b22" },
  moderate: { label: "Moderate drought", ur: "درمیانی خشک سالی", color: "#e0662a" },
  mild: { label: "Drought watch (mildly dry)", ur: "خشک سالی پر نظر (معمولی خشکی)", color: "#c9a516" },
  normal: { label: "No drought", ur: "خشک سالی نہیں", color: "#2f8f2f" },
  wet: { label: "Wetter than normal", ur: "معمول سے زیادہ بارش", color: "#1f5fa0" },
};
const monthsBefore = (s, n) => { const d = new Date(`${String(s).slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString(); };
const monthShort = (s) => new Date(`${String(s).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });

/** SPI on a −3…+3 scale with the drought bands marked. */
function SpiScale({ spi, label }) {
  const v = Number(spi);
  const ok = Number.isFinite(v);
  const x = ok ? ((Math.max(-3, Math.min(3, v)) + 3) / 6) * 100 : 50;
  return (
    <div className="aw-spi">
      <div className="aw-spi-head"><span>{label}</span><strong>{ok ? v.toFixed(2) : "not assessed"}</strong></div>
      <div className="aw-spi-track">{ok && <i style={{ left: `${x}%` }} />}</div>
      <div className="aw-spi-ticks"><span>−3</span><span>−2</span><span>−1</span><span>0</span><span>+1</span><span>+2</span><span>+3</span></div>
    </div>
  );
}

export function DroughtNowCard({ drought, lang }) {
  const ur = lang === "ur";
  const c = drought && drought.assessed ? NOW[drought.category] : null;
  return (
    <Card className="aw-cond aw-now">
      <div className="aw-cond-head"><Droplets size={18} /><h4>{ur ? "اس وقت خشک سالی" : "Drought now"}</h4><Tag tone="measured">Measured · not a forecast</Tag></div>
      {!drought ? (
        <p className="aw-cond-empty">The drought monitor appears after its first monthly update (NASA IMERG rainfall, SPI-3 and SPI-6).</p>
      ) : !c ? (
        <p className="aw-cond-empty">Not assessed for {month(drought.month)}: this place normally gets almost no rain in these months, so a drought index would not be meaningful. See the 30-day rainfall below.</p>
      ) : (
        <div className="aw-now-grid">
          <div>
            <p className="aw-cond-big" style={{ color: c.color }}>{ur ? c.ur : c.label}</p>
            <p className="text-sm text-ink/60 mt-1">
              {monthShort(monthsBefore(drought.month, 5))}–{month(drought.month)}: <strong className="text-ink">{num(drought.rain_6m_mm, 0)} mm</strong> of rain vs a normal {num(drought.normal_6m_mm, 0)} mm
              {drought.pct_6m != null && <> (<strong className="text-ink">{num(drought.pct_6m, 0)}%</strong> of normal)</>}.
            </p>
          </div>
          <div className="space-y-3">
            <SpiScale spi={drought.spi_6} label="SPI-6 (last 6 months)" />
            <SpiScale spi={drought.spi_3} label="SPI-3 (last 3 months)" />
          </div>
          <p className="aw-cond-note sm:col-span-2"><Info size={13} />Standardized Precipitation Index (WMO method) from NASA GPM IMERG satellite rainfall, compared with the same months in 2001–2020. −0.5 to −1 is a drought watch; −1 or lower is drought; −1.5 severe; −2 extreme. This shows what has already happened; the forecast above is for the month it names.</p>
        </div>
      )}
    </Card>
  );
}

function Tag({ children, tone = "forecast" }) {
  return <span className={`aw-kind aw-kind-${tone}`}>{children}</span>;
}

function Meter({ value, color }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return <div className="aw-meter" aria-hidden="true"><span style={{ "--w": `${v}%`, "--c": color }} /></div>;
}

export function ConditionsPanel({ extra, role, lang }) {
  if (!extra) return null;
  const ur = lang === "ur";
  const showCrop = role !== "public";
  const crop = extra.crop;
  const health = extra.health;
  const rain = extra.rain30;
  const risk = crop ? RISK[crop.risk_level] || RISK.low : null;
  const h = health ? HEALTH[health.category] || HEALTH.healthy : null;
  return (
    <div className="space-y-3">
    <DroughtNowCard drought={extra.drought} lang={lang} />
    <div className={`grid gap-3 ${showCrop ? "lg:grid-cols-3" : "lg:grid-cols-2"} aw-stagger`}>
      {showCrop && (
        <Card className="aw-cond">
          <div className="aw-cond-head"><Sprout size={18} /><h4>{ur ? "فصل پر دباؤ کی پیش گوئی" : "Crop-stress forecast"}</h4><Tag>Forecast</Tag></div>
          {crop ? (
            <>
              <p className="aw-cond-big" style={{ color: risk.color }}>{ur ? risk.ur : risk.label} <span>{ur ? "خطرہ" : "risk"}</span></p>
              <Meter value={crop.p_stress * 100} color={risk.color} />
              <dl className="aw-cond-list">
                <div><dt>Chance crops are stressed (VHI &lt; 40)</dt><dd>{pct(crop.p_stress)}</dd></div>
                <div><dt>Chance of serious stress (VHI &lt; 30)</dt><dd>{pct(crop.p_serious)}</dd></div>
                <div><dt>Forecast month</dt><dd>{month(crop.target_month)}</dd></div>
              </dl>
              <p className="aw-cond-note"><Info size={13} />{METHOD[crop.method] || "AI model"}. Uses satellite crop greenness from {month(crop.ndvi_month)} and land temperature from {month(crop.lst_month)}, the newest available when issued.</p>
            </>
          ) : (
            <p className="aw-cond-empty">{extra.crop_note || "No crop-stress forecast has been published for this place yet."}</p>
          )}
        </Card>
      )}
      <Card className="aw-cond">
        <div className="aw-cond-head"><Leaf size={18} /><h4>{ur ? "فصل کی موجودہ صحت" : "Measured crop health"}</h4><Tag tone="measured">Satellite measurement</Tag></div>
        {health ? (
          <>
            <p className="aw-cond-big" style={{ color: h.color }}>{num(health.vhi, 0)}<span>/100 · {h.label}</span></p>
            <Meter value={health.vhi} color={h.color} />
            <dl className="aw-cond-list">
              <div><dt>Measured month</dt><dd>{month(health.month)}</dd></div>
              <div><dt>Greenness (VCI)</dt><dd>{num(health.vci, 0)}</dd></div>
              <div><dt>Temperature condition (TCI)</dt><dd>{num(health.tci, 0)}</dd></div>
            </dl>
            <p className="aw-cond-note"><Info size={13} />Vegetation Health Index from NASA Aqua MODIS, compared with the same month in the previous 10 years. Below 40 means crop stress. Satellite data arrives about 5–9 weeks after the month ends.</p>
          </>
        ) : (
          <p className="aw-cond-empty">Crop health cannot be measured here (very little vegetation or snow cover), or no month is available yet.</p>
        )}
      </Card>
      <Card className="aw-cond">
        <div className="aw-cond-head"><CloudRain size={18} /><h4>{ur ? "پچھلے 30 دن کی بارش" : "Rainfall, last 30 days"}</h4><Tag tone="measured">Measured</Tag></div>
        {rain ? (
          <>
            <p className="aw-cond-big" style={{ color: RAIN[rain.category] || "#2f8f2f" }}>{num(rain.rain_mm, 1)}<span> mm · {rain.category}</span></p>
            <Meter value={Math.min(200, Number(rain.pct_of_normal) || 0) / 2} color={RAIN[rain.category] || "#2f8f2f"} />
            <dl className="aw-cond-list">
              <div><dt>Normal for these dates</dt><dd>{num(rain.normal_mm, 1)} mm</dd></div>
              <div><dt>Percent of normal</dt><dd>{rain.pct_of_normal == null ? "—" : `${num(rain.pct_of_normal, 0)}%`}</dd></div>
              <div><dt>Window</dt><dd>{day(rain.window_start)} – {day(rain.as_of_date)}</dd></div>
            </dl>
            <p className="aw-cond-note"><Info size={13} />NASA GPM IMERG satellite rainfall, updated daily; normal = 2001–2020 average. "Dry season" means less than 5 mm is normal for these dates.</p>
          </>
        ) : (
          <p className="aw-cond-empty">Daily rainfall is not available for this place yet.</p>
        )}
      </Card>
    </div>
    </div>
  );
}

function outcome(v) {
  if (v.warned && v.observed_event) return ["Hit", "#2f8f2f"];
  if (!v.warned && v.observed_event) return ["Missed", "#c73b22"];
  if (v.warned && !v.observed_event) return ["False alarm", "#db9c17"];
  return ["Correct (no warning)", "#2f8f2f"];
}

export function ForecastRecord({ role, id }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("rain");
  useEffect(() => {
    const c = new AbortController();
    setData(null);
    setError("");
    v3(role, `history/${encodeURIComponent(id)}?months=24`, c.signal).then((x) => !c.signal.aborted && setData(x)).catch((e) => !c.signal.aborted && setError(e.message));
    return () => c.abort();
  }, [role, id]);

  const rain = useMemo(() => (data?.rainfall_30d || []).slice().reverse().map((r) => ({ ...r, label: day(r.as_of_date) })), [data]);
  const health = useMemo(() => (data?.crop_health_measured || []).slice().reverse().map((r) => ({ ...r, label: String(r.month).slice(0, 7) })), [data]);
  const record = useMemo(() => {
    if (!data) return [];
    const months = new Map();
    const put = (m, k, v) => { const key = String(m).slice(0, 10); months.set(key, { ...(months.get(key) || { month: key }), [k]: v }); };
    (data.rainfall_drought_forecasts || []).forEach((r) => put(r.target_month, "rain", r));
    (data.crop_stress_forecasts || []).forEach((r) => put(r.target_month, "crop", r));
    (data.verification || []).forEach((r) => put(r.target_month, r.model === "V3" ? "vRain" : "vCrop", r));
    return [...months.values()].sort((a, b) => b.month.localeCompare(a.month));
  }, [data]);

  return (
    <Card>
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <h3 className="font-display text-lg font-semibold">History and forecast record</h3>
        <div className="aw-seg" role="tablist" aria-label="History view">
          {[["rain", "Rainfall (daily)"], ["health", "Crop health (monthly)"], ["record", "Forecasts vs actual"]].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "is-on" : ""} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
      </div>
      {error ? <p className="text-danger mt-3">{error}</p> : !data ? (
        <div className="mt-4 space-y-3"><div className="skeleton h-4 w-64" /><div className="skeleton h-[220px] w-full" /></div>
      ) : tab === "rain" ? (
        rain.length ? (
          <div className="h-[260px] mt-4"><ResponsiveContainer width="100%" height="100%"><LineChart data={rain}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" /><XAxis dataKey="label" minTickGap={30} /><YAxis unit=" mm" width={60} /><Tooltip /><Legend /><Line name="Last 30 days" type="monotone" dataKey="rain_mm" stroke="#2c7fb8" strokeWidth={2.2} dot={false} /><Line name="Normal (2001–2020)" type="monotone" dataKey="normal_mm" stroke="#8a9184" strokeDasharray="5 4" strokeWidth={1.6} dot={false} /></LineChart></ResponsiveContainer></div>
        ) : <p className="aw-cond-empty mt-4">The daily rainfall record starts from the first pipeline run; it grows every day.</p>
      ) : tab === "health" ? (
        health.length ? (
          <div className="h-[260px] mt-4"><ResponsiveContainer width="100%" height="100%"><BarChart data={health}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" /><XAxis dataKey="label" minTickGap={20} /><YAxis domain={[0, 100]} width={40} /><Tooltip /><ReferenceLine y={40} stroke="#c73b22" strokeDasharray="4 4" label={{ value: "stress below 40", fill: "#c73b22", fontSize: 11, position: "insideTopRight" }} /><Bar name="Vegetation Health Index" dataKey="vhi" fill="#3F8C2C" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        ) : <p className="aw-cond-empty mt-4">Crop health cannot be measured at this place.</p>
      ) : (
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-sm">
            <thead><tr className="text-left border-b border-line text-xs uppercase tracking-wide text-ink/50"><th className="py-2">Month</th><th>Rainfall-drought forecast</th><th>What happened</th>{role !== "public" && <><th>Crop-stress forecast</th><th>What happened</th></>}</tr></thead>
            <tbody>
              {record.map((r) => {
                const vr = r.vRain && outcome(r.vRain);
                const vc = r.vCrop && outcome(r.vCrop);
                return (
                  <tr key={r.month} className="border-b border-line">
                    <td className="py-2.5 font-medium">{month(r.month)}</td>
                    <td>{r.rain ? `${r.rain.warning_level} · ${pct(r.rain.p_drought)}` : "—"}</td>
                    <td>{vr ? <span className="aw-status" style={{ "--c": vr[1] }}>{vr[0]} · SPI {num(r.vRain.observed_value, 2)}</span> : <span className="text-ink/50">Pending observations</span>}</td>
                    {role !== "public" && <>
                      <td>{r.crop ? `${r.crop.risk_level} · ${pct(r.crop.p_stress)}` : "—"}</td>
                      <td>{vc ? <span className="aw-status" style={{ "--c": vc[1] }}>{vc[0]} · VHI {num(r.vCrop.observed_value, 0)}</span> : <span className="text-ink/50">Pending observations</span>}</td>
                    </>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!record.length && <p className="aw-cond-empty">No forecasts yet.</p>}
          <p className="text-xs text-ink/55 mt-3">A forecast is scored about two months after its month ends, when the observed rainfall (SPI-3) and satellite crop health arrive.</p>
        </div>
      )}
    </Card>
  );
}
