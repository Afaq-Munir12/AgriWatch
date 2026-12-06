// ============================================================
// AgriWatch — Live accuracy: every published forecast compared with what
// actually happened (filled by the pipeline about two months after each
// month, when observed SPI-3 and satellite crop health arrive).
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { Target, Clock, CheckCircle2 } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import Card, { StatCard } from "../components/Card";
import { forecastApi } from "./api";

const MODELS = {
  V3: { name: "Rainfall-drought forecast (V3)", who: "Public and farmers", event: "3-month SPI at or below −1", tested: "Held-out test 2025–26: recall 70.7%, F1 63.6%, ROC-AUC 0.80" },
  V4A_RT: { name: "Crop-stress forecast (V4A-RT)", who: "Farmers", event: "Vegetation Health Index below 40 (not a flood month)", tested: "Held-out test 2018–24: F1 48.9% vs 44.3% persistence, ROC-AUC 0.730 vs 0.677" },
};
const monthName = (s) => new Date(`${String(s).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

export default function LiveAccuracy({ models = ["V3", "V4A_RT"] }) {
  const [rows, setRows] = useState(null);
  const [runs, setRuns] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    Promise.all([forecastApi.accuracy("", c.signal), forecastApi.status(c.signal)])
      .then(([a, s]) => { if (!c.signal.aborted) { setRows(a); setRuns(s); } })
      .catch((e) => !c.signal.aborted && setError(e.message));
    return () => c.abort();
  }, []);

  const published = useMemo(() => {
    const m = {};
    runs.filter((r) => r.status === "PUBLISHED" && r.target_month).forEach((r) => { (m[r.model] ||= new Set()).add(String(r.target_month).slice(0, 10)); });
    return m;
  }, [runs]);

  if (error) return <Card><p className="text-danger">{error}</p></Card>;
  if (!rows) return <div className="grid lg:grid-cols-2 gap-4">{[0, 1].map((i) => <div key={i} className="skeleton h-72" />)}</div>;

  return (
    <div className="space-y-5">
      {models.map((model) => {
        const meta = MODELS[model];
        const list = rows.filter((r) => r.model === model).sort((a, b) => String(a.target_month).localeCompare(String(b.target_month)));
        const tot = list.reduce((t, r) => ({ hits: t.hits + r.hits, misses: t.misses + r.misses, fa: t.fa + r.false_alarms, n: t.n + r.locations }), { hits: 0, misses: 0, fa: 0, n: 0 });
        const recall = tot.hits + tot.misses ? (100 * tot.hits) / (tot.hits + tot.misses) : null;
        const precision = tot.hits + tot.fa ? (100 * tot.hits) / (tot.hits + tot.fa) : null;
        const f1 = recall != null && precision != null && recall + precision ? (2 * recall * precision) / (recall + precision) : null;
        const pending = [...(published[model] || [])].filter((m) => !list.some((r) => String(r.target_month).slice(0, 10) === m)).sort();
        return (
          <Card key={model} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold flex items-center gap-2"><Target size={18} className="text-primary" />{meta.name}</h3>
                <p className="text-sm text-ink/60">For {meta.who.toLowerCase()} · drought event = {meta.event}</p>
              </div>
              <span className="aw-kind aw-kind-measured">Live, scored against observations</span>
            </div>
            {list.length ? (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <StatCard label="Months scored" value={list.length} />
                  <StatCard label="Recall (droughts caught)" value={recall == null ? "—" : recall.toFixed(1)} unit="%" />
                  <StatCard label="Precision (warnings right)" value={precision == null ? "—" : precision.toFixed(1)} unit="%" />
                  <StatCard label="F1 score" value={f1 == null ? "—" : f1.toFixed(1)} unit="%" />
                </div>
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={list.map((r) => ({ ...r, label: monthName(r.target_month) }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" />
                      <XAxis dataKey="label" /><YAxis allowDecimals={false} /><Tooltip /><Legend />
                      <Bar name="Hits" dataKey="hits" stackId="a" fill="#2f8f2f" />
                      <Bar name="Missed droughts" dataKey="misses" stackId="a" fill="#c73b22" />
                      <Bar name="False alarms" dataKey="false_alarms" stackId="a" fill="#db9c17" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            ) : (
              <div className="aw-empty-state">
                <Clock size={22} />
                <div>
                  <p className="font-medium">No month has been scored yet.</p>
                  <p className="text-sm text-ink/60">A forecast is scored about two months after its month ends, once the observed rainfall and satellite crop health are published.{pending.length ? ` Waiting: ${pending.map(monthName).join(", ")}.` : ""}</p>
                </div>
              </div>
            )}
            <p className="text-xs text-ink/55 flex items-center gap-1.5"><CheckCircle2 size={13} className="text-primary" />Before deployment: {meta.tested}.</p>
          </Card>
        );
      })}
    </div>
  );
}
