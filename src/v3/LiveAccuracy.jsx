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

export default function LiveAccuracy({ models = ["V3", "V4A_RT"], simple = false, lang = "en" }) {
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

  if (error) return <Card><p className="text-danger">{simple && lang === "ur" ? "معلومات لوڈ نہیں ہو سکیں۔ دوبارہ کوشش کریں۔" : error}</p></Card>;
  if (rows && simple) return <SimpleAccuracy rows={rows} lang={lang} />;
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

// Farmers and the public: the same scores, in words ("out of 10 warnings, 6 came true").
function SimpleAccuracy({ rows, lang }) {
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const list = rows.filter((r) => r.model === "V3").sort((a, b) => String(a.target_month).localeCompare(String(b.target_month)));
  const tot = list.reduce((t, r) => ({ hits: t.hits + r.hits, misses: t.misses + r.misses, fa: t.fa + r.false_alarms }), { hits: 0, misses: 0, fa: 0 });
  const of10 = (a, b) => (a + b ? Math.round((10 * a) / (a + b)) : null);
  const right = of10(tot.hits, tot.fa);
  const caught = of10(tot.hits, tot.misses);
  const mName = (s) => new Date(`${String(s).slice(0, 10)}T00:00:00Z`).toLocaleDateString(ur ? "ur-PK" : "en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
  if (!list.length) {
    return (
      <Card className="aw-empty-state">
        <Clock size={22} />
        <div>
          <p className="font-medium">{L("Not checked yet.", "ابھی جانچ نہیں ہوئی۔")}</p>
          <p className="text-sm text-ink/60">{L("We check each month's forecast about two months later, when the real rain is measured.", "ہر مہینے کی پیش گوئی تقریباً دو مہینے بعد جانچی جاتی ہے، جب اصل بارش ناپی جا چکی ہو۔")}</p>
        </div>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-3">
        <Card>
          <p className="text-sm text-ink/60">{L("When we warned of a dry month…", "جب ہم نے خشک مہینے کی وارننگ دی…")}</p>
          <p className="font-display text-3xl font-bold text-primary mt-2">{right ?? "—"} <span className="text-lg text-ink/60">{L("out of 10", "10 میں سے")}</span></p>
          <p className="text-sm text-ink/70 mt-1">{L("times it really was dry.", "بار واقعی خشکی ہوئی۔")}</p>
        </Card>
        <Card>
          <p className="text-sm text-ink/60">{L("Of all the dry months that came…", "جتنے خشک مہینے آئے…")}</p>
          <p className="font-display text-3xl font-bold text-primary mt-2">{caught ?? "—"} <span className="text-lg text-ink/60">{L("out of 10", "10 میں سے")}</span></p>
          <p className="text-sm text-ink/70 mt-1">{L("we warned about in advance.", "کی ہم نے پہلے سے وارننگ دی۔")}</p>
        </Card>
      </div>
      <Card>
        <h3 className="font-display font-semibold">{L("Month by month (all areas)", "مہینہ وار (تمام علاقے)")}</h3>
        <div className="h-[240px] mt-3" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={list.map((r) => ({ ...r, label: mName(r.target_month) }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" />
              <XAxis dataKey="label" /><YAxis allowDecimals={false} /><Tooltip /><Legend />
              <Bar name={L("Warned, and it was dry", "وارننگ دی اور خشکی ہوئی")} dataKey="hits" stackId="a" fill="#2f8f2f" />
              <Bar name={L("Dry, but no warning", "خشکی ہوئی مگر وارننگ نہیں")} dataKey="misses" stackId="a" fill="#c73b22" />
              <Bar name={L("Warned, but not dry", "وارننگ دی مگر خشکی نہیں")} dataKey="false_alarms" stackId="a" fill="#db9c17" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="text-xs text-ink/55 mt-3 flex items-center gap-1.5"><CheckCircle2 size={13} className="text-primary" />{L("No forecast is perfect. We publish every result, good or bad, so you can decide how much to trust it.", "کوئی پیش گوئی سو فیصد درست نہیں ہوتی۔ ہم ہر نتیجہ، اچھا یا برا، دکھاتے ہیں تاکہ آپ خود فیصلہ کر سکیں۔")}</p>
      </Card>
    </div>
  );
}
