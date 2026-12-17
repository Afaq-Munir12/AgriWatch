// NDMA / PDMA overview: what AgriWatch manages and how the country stands this month.
// No map here — the interactive map lives on the Drought Map page.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  MapPinned, Building2, Landmark, Home, Layers, CloudRain, Sun, Leaf, Database, Clock,
  MessageSquareWarning, Target, ArrowRight, Map as MapIcon, BellRing, FileText, TrendingUp, RefreshCw,
} from "lucide-react";
import Card from "../components/Card";
import { v3, modeledLocations, forecastApi } from "./api";
import { RISK_COLORS } from "./DroughtChoropleth";
import { useComplaints } from "../store/ComplaintsContext";

const NOW_COLORS = ["#2f8f2f", "#e3c22b", "#e0662a", "#c73b22"];
const monthName = (m) => {
  if (!m) return "–";
  const d = new Date(`${String(m).slice(0, 7)}-01T00:00:00`);
  return Number.isNaN(d.getTime()) ? String(m) : d.toLocaleString("en", { month: "long", year: "numeric" });
};
const dayName = (d) => {
  if (!d) return "–";
  const x = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  return Number.isNaN(x.getTime()) ? String(d) : x.toLocaleString("en", { day: "numeric", month: "short", year: "numeric" });
};
const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString("en-US") : "–");

function Tile({ icon: Icon, label, value, note, tone = "primary" }) {
  const tones = { primary: "bg-primary/10 text-primary", warn: "bg-[#db9c17]/12 text-[#9a6a00]", danger: "bg-danger/10 text-danger", ink: "bg-ink/5 text-ink/70" };
  return (
    <Card className="flex flex-col sm:flex-row items-start gap-2 sm:gap-3">
      <span className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${tones[tone]}`}><Icon size={19} aria-hidden="true" /></span>
      <div className="min-w-0">
        <p className="text-[12px] sm:text-xs uppercase tracking-wide leading-snug text-ink/55 font-semibold">{label}</p>
        <p className="font-display text-2xl font-semibold text-ink aw-stat-value">{fmt(value)}</p>
        {note && <p className="text-xs text-ink/55 mt-0.5">{note}</p>}
      </div>
    </Card>
  );
}

function LayerCard({ icon: Icon, title, month, rows, href, empty }) {
  const total = rows.reduce((s, r) => s + r.n, 0);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2"><Icon size={18} className="text-primary" aria-hidden="true" /><h3 className="font-semibold text-ink">{title}</h3></div>
        <span className="text-xs text-ink/50 whitespace-nowrap">{monthName(month)}</span>
      </div>
      {empty ? <p className="text-sm text-ink/55">{empty}</p> : (
        <>
          {/* one stacked bar: share of districts at each level; 2px gaps between segments */}
          <div className="flex h-3 rounded-full overflow-hidden gap-[2px] bg-ink/5" role="img" aria-label={rows.map((r) => `${r.label}: ${r.n}`).join(", ")}>
            {rows.filter((r) => r.n > 0).map((r) => (
              <span key={r.label} title={`${r.label}: ${r.n} districts`} style={{ width: `${(r.n / Math.max(1, total)) * 100}%`, background: r.color }} />
            ))}
          </div>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
            {rows.map((r) => (
              <li key={r.label} className="flex items-center gap-2 min-w-0">
                <i className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: r.color }} aria-hidden="true" />
                <span className="text-ink/70 truncate">{r.label}</span>
                <b className="ms-auto text-ink tabular-nums">{r.n}</b>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link to={href} className="mt-auto text-sm font-semibold text-primary inline-flex items-center gap-1 hover:gap-2 transition-all">Open on the map <ArrowRight size={14} className="rtl:rotate-180" /></Link>
    </Card>
  );
}

export default function NdmaOverview({ role = "pdma" }) {
  const base = `/${role}`;
  const [locs, setLocs] = useState(null);
  const [health, setHealth] = useState(null);
  const [layers, setLayers] = useState({});
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const { complaints = [] } = useComplaints();

  useEffect(() => {
    const ac = new AbortController();
    setError("");
    modeledLocations(ac.signal).then(setLocs).catch((e) => { if (e.name !== "AbortError") setError(e.message); });
    forecastApi.health(ac.signal).then(setHealth).catch(() => {});
    for (const layer of ["rainfall_drought", "drought_now", "crop_stress"]) {
      v3(role, `national?level=district&layer=${layer}`, ac.signal)
        .then((x) => setLayers((s) => ({ ...s, [layer]: x })))
        .catch(() => setLayers((s) => ({ ...s, [layer]: { items: [], month: null, failed: true } })));
    }
    return () => ac.abort();
  }, [role, refresh]);

  // ---------- coverage ----------
  const cov = useMemo(() => {
    if (!locs) return null;
    const by = (lv) => locs.filter((l) => l.level === lv);
    const provinces = [...new Set(locs.map((l) => l.province).filter(Boolean))].sort();
    const perProv = provinces.map((p) => ({
      province: p,
      district: locs.filter((l) => l.province === p && l.level === "district").length,
      tehsil: locs.filter((l) => l.province === p && l.level === "tehsil").length,
      settlement: locs.filter((l) => l.province === p && l.level === "settlement").length,
    }));
    return { total: locs.length, district: by("district").length, tehsil: by("tehsil").length, settlement: by("settlement").length, provinces, perProv };
  }, [locs]);

  // ---------- this month, per province ----------
  const rf = layers.rainfall_drought, dn = layers.drought_now, cs = layers.crop_stress;
  const provRows = useMemo(() => {
    if (!cov) return [];
    const count = (lay, p, test) => (lay?.items || []).filter((r) => r.province === p && test(r)).length;
    return cov.perProv.map((p) => ({
      ...p,
      warn: count(rf, p.province, (r) => r.warning_group >= 1),
      severe: count(rf, p.province, (r) => r.warning_group >= 2),
      drought: count(dn, p.province, (r) => r.warning_group >= 2),
      stress: count(cs, p.province, (r) => r.warning_group >= 2),
    }));
  }, [cov, rf, dn, cs]);
  const maxWarn = Math.max(1, ...provRows.map((r) => r.district));

  const top = useMemo(() => (rf?.items || []).filter((r) => r.p_drought != null).sort((a, b) => b.p_drought - a.p_drought).slice(0, 10), [rf]);

  const openComplaints = complaints.filter((c) => !/resolved|closed|rejected/i.test(c.status || "")).length;
  const resolved = complaints.filter((c) => /resolved|closed/i.test(c.status || "")).length;

  const levelRows = (lay, kind) => {
    const it = lay?.items || [];
    if (kind === "now") return [
      { label: "No drought", n: it.filter((r) => r.warning_group === 0).length, color: NOW_COLORS[0] },
      { label: "Watch", n: it.filter((r) => r.warning_group === 1).length, color: NOW_COLORS[1] },
      { label: "Moderate", n: it.filter((r) => r.warning_group === 2).length, color: NOW_COLORS[2] },
      { label: "Severe / extreme", n: it.filter((r) => r.warning_group >= 3).length, color: NOW_COLORS[3] },
    ];
    const names = kind === "crop" ? ["Low", "Medium", "High"] : ["No warning", "Drought risk", "Severe / extreme"];
    return [0, 1, 2].map((g) => ({ label: names[g], n: it.filter((r) => r.warning_group === g).length, color: RISK_COLORS[g] }));
  };

  return (
    <div className="space-y-6">
      {error && <Card className="text-danger text-sm flex items-center justify-between gap-3">Could not load the location list: {error}<button className="btn-secondary text-sm" onClick={() => setRefresh((x) => x + 1)}>Retry</button></Card>}

      {/* ---------- what AgriWatch manages ---------- */}
      <section>
        <div className="flex items-end justify-between mb-3 gap-3 flex-wrap">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">What AgriWatch monitors</h2>
            <p className="text-sm text-ink/55">Every location gets a monthly drought forecast, a crop-stress check and daily rainfall.</p>
          </div>
          <button className="text-sm text-ink/60 hover:text-primary inline-flex items-center gap-1.5" onClick={() => setRefresh((x) => x + 1)}><RefreshCw size={14} /> Refresh</button>
        </div>
        {!cov ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-24" />)}</div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 aw-stagger [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1">
            <Tile icon={MapPinned} label="Locations in total" value={cov.total} note="all levels together" />
            <Tile icon={Landmark} label="Districts" value={cov.district} note="Pakistan's districts" />
            <Tile icon={Building2} label="Tehsils" value={cov.tehsil} note="sub-district areas" />
            <Tile icon={Home} label="Cities, towns & settlements" value={cov.settlement} note="for farmers' own villages" />
            <Tile icon={Layers} label="Provinces & regions" value={cov.provinces.length} note={cov.provinces.join(" · ")} tone="ink" />
          </div>
        )}
      </section>

      {/* ---------- this month on each layer ---------- */}
      <section>
        <h2 className="font-display text-lg font-semibold text-ink mb-3">This month across Pakistan's districts</h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {!rf ? <div className="skeleton h-48" /> : <LayerCard icon={CloudRain} title="Rainfall drought forecast (V3)" month={rf.month} rows={levelRows(rf, "rf")} href={`${base}/map`} empty={rf.failed ? "Could not load this layer." : !rf.items.length ? "No forecast published yet." : ""} />}
          {!dn ? <div className="skeleton h-48" /> : <LayerCard icon={Sun} title="Drought now (observed, SPI-3 / SPI-6)" month={dn.month} rows={levelRows(dn, "now")} href={`${base}/map`} empty={dn.failed ? "Could not load this layer." : !dn.items.length ? "The drought monitor has not been published yet." : ""} />}
          {!cs ? <div className="skeleton h-48" /> : <LayerCard icon={Leaf} title="Crop stress forecast (V4A-RT)" month={cs.month} rows={levelRows(cs, "crop")} href={`${base}/map`} empty={cs.failed ? "Could not load this layer." : !cs.items.length ? "No crop forecast published yet." : ""} />}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-6">
        {/* ---------- province breakdown ---------- */}
        <Card>
          <div className="flex items-center justify-between mb-3 gap-2">
            <h2 className="font-semibold text-ink">By province</h2>
            <span className="text-xs text-ink/50">district counts</span>
          </div>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="District counts by province">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-ink/50 border-b border-line">
                  <th className="py-2 pr-3 font-medium">Province / region</th>
                  <th className="py-2 pr-3 font-medium text-right">Districts</th>
                  <th className="py-2 pr-3 font-medium text-right">Tehsils</th>
                  <th className="py-2 pr-3 font-medium text-right">Towns</th>
                  <th className="py-2 pr-3 font-medium min-w-[150px]">Forecast drought risk</th>
                  <th className="py-2 pr-3 font-medium text-right">In drought now</th>
                  <th className="py-2 font-medium text-right">High crop stress</th>
                </tr>
              </thead>
              <tbody>
                {provRows.map((p) => (
                  <tr key={p.province} className="border-b border-line/60 last:border-0">
                    <td className="py-2.5 pr-3 font-medium text-ink">{p.province}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{p.district}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-ink/70">{p.tehsil}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-ink/70">{p.settlement}</td>
                    <td className="py-2.5 pr-3">
                      {/* bar length = districts in the province; filled part = districts with a forecast warning */}
                      <div className="flex items-center gap-2" title={`${p.warn} of ${p.district} districts have a drought warning (${p.severe} severe/extreme)`}>
                        <div className="flex-1 h-2.5 rounded-full bg-ink/6 overflow-hidden" style={{ maxWidth: `${(p.district / maxWarn) * 100}%`, minWidth: 24 }}>
                          <div className="h-full rounded-full" style={{ width: `${(p.warn / Math.max(1, p.district)) * 100}%`, background: RISK_COLORS[p.severe ? 2 : 1] }} />
                        </div>
                        <span className="tabular-nums text-ink w-10 text-right">{p.warn}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{p.drought}</td>
                    <td className="py-2.5 text-right tabular-nums">{p.stress}</td>
                  </tr>
                ))}
                {!provRows.length && <tr><td colSpan={7} className="py-6 text-center text-ink/50">{cov ? "No data" : "Loading…"}</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        {/* ---------- highest-risk districts ---------- */}
        <Card>
          <div className="flex items-center justify-between mb-3 gap-2">
            <h2 className="font-semibold text-ink flex items-center gap-2"><TrendingUp size={17} className="text-danger" aria-hidden="true" /> Highest forecast risk</h2>
            <span className="text-xs text-ink/50">{monthName(rf?.month)}</span>
          </div>
          {!rf ? <div className="skeleton h-64" /> : !top.length ? <p className="text-sm text-ink/55">No forecast published yet.</p> : (
            <ol className="space-y-1">
              {top.map((r, i) => (
                <li key={r.loc_id}>
                  <Link to={`${base}/district/${r.loc_id}`} className="grid grid-cols-[1.4rem_minmax(0,1fr)_minmax(0,1.1fr)_2.8rem] items-center gap-2 py-1.5 px-2 -mx-2 rounded-lg hover:bg-ink/4 transition-colors" title={`${r.name}, ${r.province}: ${Math.round(r.p_drought * 100)}% chance of rainfall drought`}>
                    <span className="text-xs text-ink/45 tabular-nums">{i + 1}</span>
                    <span className="min-w-0"><span className="block text-sm font-medium text-ink truncate">{r.name}</span><span className="block text-xs text-ink/50 truncate">{r.province}</span></span>
                    <span className="h-2 rounded-full bg-ink/6 overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${Math.round(r.p_drought * 100)}%`, background: RISK_COLORS[r.warning_group] || RISK_COLORS[0] }} /></span>
                    <b className="text-sm text-ink tabular-nums text-right">{Math.round(r.p_drought * 100)}%</b>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ---------- data freshness ---------- */}
        <Card>
          <h2 className="font-semibold text-ink flex items-center gap-2 mb-3"><Database size={17} className="text-primary" aria-hidden="true" /> Data pipeline</h2>
          <dl className="space-y-2 text-sm">
            {[
              ["Rainfall drought forecast", monthName(health?.latest_rainfall_drought_month)],
              ["Crop stress forecast", monthName(health?.latest_crop_stress_month)],
              ["Drought monitor (observed)", monthName(health?.latest_drought_monitor_month)],
              ["Latest daily rainfall", dayName(health?.latest_rainfall_30d_day)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-ink/60">{k}</dt><dd className="font-medium text-ink text-right">{health ? v : "…"}</dd></div>
            ))}
          </dl>
          <p className="text-xs text-ink/50 mt-3 flex items-center gap-1.5"><Clock size={13} /> Runs by itself: daily 9:11 am and monthly, Pakistan time.</p>
        </Card>

        {/* ---------- complaints ---------- */}
        <Card>
          <h2 className="font-semibold text-ink flex items-center gap-2 mb-3"><MessageSquareWarning size={17} className="text-[#9a6a00]" aria-hidden="true" /> Farmer complaints</h2>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[["Total", complaints.length], ["Open", openComplaints], ["Resolved", resolved]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-ink/4 py-3"><p className="font-display text-xl font-semibold text-ink aw-stat-value">{fmt(v)}</p><p className="text-xs text-ink/55">{k}</p></div>
            ))}
          </div>
          <Link to={`${base}/complaints`} className="mt-3 text-sm font-semibold text-primary inline-flex items-center gap-1 hover:gap-2 transition-all">Review complaints <ArrowRight size={14} className="rtl:rotate-180" /></Link>
        </Card>

        {/* ---------- model accuracy ---------- */}
        <Card>
          <h2 className="font-semibold text-ink flex items-center gap-2 mb-3"><Target size={17} className="text-primary" aria-hidden="true" /> Model accuracy (held-out test)</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-ink/60">V3 rainfall drought · 2025–26</dt><dd className="font-medium text-ink">72.6% · AUC 0.80</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink/60">V3 recall (droughts caught)</dt><dd className="font-medium text-ink">70.7%</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink/60">V4A-RT crop stress · 2018–24</dt><dd className="font-medium text-ink">AUC 0.73</dd></div>
          </dl>
          <p className="text-xs text-ink/50 mt-3">Each live month is scored against real rainfall as it arrives.</p>
          <Link to={`${base}/accuracy`} className="mt-2 text-sm font-semibold text-primary inline-flex items-center gap-1 hover:gap-2 transition-all">Accuracy record <ArrowRight size={14} className="rtl:rotate-180" /></Link>
        </Card>
      </div>

      {/* ---------- quick links ---------- */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          [MapIcon, "Drought map", "Interactive district, tehsil and town map", `${base}/map`],
          [TrendingUp, "Predictions", "Forecast details for any location", `${base}/predictions`],
          [BellRing, "Alerts", "Create and manage drought alerts", `${base}/alerts`],
          [FileText, "Reports", "Situation reports", `${base}/reports`],
        ].map(([Icon, t, d, to]) => (
          <Link key={t} to={to} className="group">
            <Card className="h-full flex items-start gap-3 group-hover:border-primary/40 transition-colors">
              <span className="w-9 h-9 rounded-xl grid place-items-center bg-primary/10 text-primary shrink-0"><Icon size={17} aria-hidden="true" /></span>
              <span className="min-w-0"><span className="block font-semibold text-ink">{t}</span><span className="block text-xs text-ink/55">{d}</span></span>
            </Card>
          </Link>
        ))}
      </section>
    </div>
  );
}
