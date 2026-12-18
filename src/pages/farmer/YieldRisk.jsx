// Expected crop yield for the farmer's district (research model Yield V1, experimental).
// Shows expected yield vs the district's usual yield. No risk levels or warnings: the
// research team's yield-risk model is not reliable enough to warn farmers.
import { useEffect, useMemo, useState } from "react";
import { Info, MapPin, Search, Sparkles, Sprout, TrendingDown, TrendingUp, Minus } from "lucide-react";
import Topbar from "../../components/Topbar";
import Card from "../../components/Card";
import { useLanguage } from "../../i18n/LanguageContext";
import { useCurrentProfile } from "../../supabase/useCurrentProfile";
import {
  MAUNDS_PER_ACRE_PER_T_HA, METHOD_INFO, cropLabel, districtFor, getYieldEstimates, nearestWithYield, rowForCrop, yieldDistricts,
} from "../../services/yieldService";
import "./yield.css";

const fmt = (v, d = 1) => (Number.isFinite(Number(v)) ? Number(v).toFixed(d) : "—");
const maunds = (t) => (Number.isFinite(Number(t)) ? Math.round(Number(t) * MAUNDS_PER_ACRE_PER_T_HA) : null);
// cotton is reported as lint; farmers count phutti (seed cotton) in maunds, so no maund figure for it
const isLint = (row) => /cotton/i.test(row?.crop_name || "");
// "2023-24" for the agricultural year ending in June of `year`
const fy = (year) => (Number.isFinite(Number(year)) ? `${Number(year) - 1}-${String(year).slice(2)}` : "");

function Change({ pct, ur }) {
  const v = Number(pct);
  if (!Number.isFinite(v)) return <span className="yld-change yld-flat">—</span>;
  const Icon = v > 3 ? TrendingUp : v < -3 ? TrendingDown : Minus;
  const cls = v > 3 ? "yld-up" : v < -3 ? "yld-down" : "yld-flat";
  const word = v > 3 ? (ur ? "10 سالہ معمول سے زیادہ" : "above 10-year usual") : v < -3 ? (ur ? "10 سالہ معمول سے کم" : "below 10-year usual") : (ur ? "معمول کے مطابق" : "about usual");
  return <span className={`yld-change ${cls}`}><Icon size={14} aria-hidden="true" />{v > 0 ? "+" : ""}{Math.round(v)}% {word}</span>;
}

// usual range (25th–75th percentile of recent years) as a band, expected yield as a marker
function RangeBar({ row }) {
  const lo = Number(row.usual_low_t_ha), hi = Number(row.usual_high_t_ha), mid = Number(row.usual_t_ha), p = Number(row.predicted_t_ha);
  const vals = [lo, hi, mid, p].filter(Number.isFinite);
  if (vals.length < 2) return null;
  const min = Math.min(...vals) * 0.85, max = Math.max(...vals) * 1.1, x = (v) => `${((v - min) / (max - min)) * 100}%`;
  return (
    <div className="yld-range" aria-hidden="true">
      {Number.isFinite(lo) && Number.isFinite(hi) && <span className="yld-range-band" style={{ left: x(lo), width: `calc(${x(hi)} - ${x(lo)})` }} />}
      {Number.isFinite(mid) && <span className="yld-range-usual" style={{ left: x(mid) }} />}
      <span className="yld-range-pred" style={{ left: x(p) }} />
    </div>
  );
}

export default function YieldRisk({ embedded = false } = {}) {
  const { lang } = useLanguage();
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const profile = useCurrentProfile("farmer"); // { district, crop, loading, … }
  const profileLoading = profile.loading;

  const [districts, setDistricts] = useState([]);
  const [locId, setLocId] = useState("");
  const [data, setData] = useState({ issueDate: null, rows: [] });
  const [state, setState] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [showNational, setShowNational] = useState(false);

  // the farmer's own district first; they can look at another district they farm in
  useEffect(() => {
    if (profileLoading) return undefined;
    const ac = new AbortController();
    Promise.all([yieldDistricts(ac.signal), districtFor(profile?.district, ac.signal)])
      .then(([list, mine]) => { setDistricts(list); setLocId((cur) => cur || mine?.loc_id || ""); if (!mine) setState("ready"); })
      .catch((e) => { if (!ac.signal.aborted) { setError(e.message); setState("error"); } });
    return () => ac.abort();
  }, [profileLoading, profile?.district]);

  useEffect(() => {
    if (!locId) return undefined;
    let live = true;
    setState("loading");
    getYieldEstimates(locId)
      .then((d) => { if (live) { setData(d); setState("ready"); } })
      .catch((e) => { if (live) { setError(e.message); setState("error"); } });
    return () => { live = false; };
  }, [locId]);

  const district = districts.find((d) => d.loc_id === locId);
  const mine = useMemo(() => rowForCrop(data.rows, profile?.crop), [data.rows, profile?.crop]);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return data.rows
      .slice()
      .sort((a, b) => cropLabel(a.crop_name, lang).localeCompare(cropLabel(b.crop_name, lang)))
      .filter((r) => showNational || r.method !== "NATIONAL_HISTORY")
      .filter((r) => !t || r.crop_name.toLowerCase().includes(t) || cropLabel(r.crop_name, "en").toLowerCase().includes(t) || cropLabel(r.crop_name, "ur").includes(q.trim()));
  }, [data.rows, q, showNational, lang]);
  const nationalCount = data.rows.filter((r) => r.method === "NATIONAL_HISTORY").length;
  const season = data.rows[0]
    ? `${new Date(data.rows[0].target_period_end).getFullYear() - 1}–${String(new Date(data.rows[0].target_period_end).getFullYear()).slice(2)}`
    : "";

  return (
    <>
      {!embedded && <Topbar title={L("Expected yield", "متوقع پیداوار")} subtitle={district ? `${district.name}${season ? ` · ${L("season", "سیزن")} ${season}` : ""}` : L("Your district", "آپ کا ضلع")} />}
      <main className="farmer-page p-4 sm:p-8 space-y-6" dir={ur ? "rtl" : "ltr"}>
        <section className="farmer-page-hero">
          <div className="farmer-hero-content grid lg:grid-cols-[1.25fr_.75fr] gap-6 items-center">
            <div>
              <span className="farmer-hero-eyebrow"><Sparkles size={13} /> {L("Experimental research estimate", "تجرباتی تحقیقی اندازہ")}</span>
              <h2 className="farmer-hero-title">{L("How much your crop may give this year", "اس سال آپ کی فصل کتنی پیداوار دے سکتی ہے")}</h2>
              <p className="farmer-hero-copy">
                {L("Compared with your district's usual yield of recent years. District level only, so your own field can differ a lot.",
                  "آپ کے ضلع کی حالیہ برسوں کی معمول کی پیداوار کے مقابلے میں۔ یہ صرف ضلعی سطح کا اندازہ ہے، آپ کا اپنا کھیت کافی مختلف ہو سکتا ہے۔")}
              </p>
              <label className="yld-district">
                <MapPin size={15} aria-hidden="true" />
                <span className="sr-only">{L("District", "ضلع")}</span>
                <select value={locId} onChange={(e) => setLocId(e.target.value)} aria-label={L("District", "ضلع")}>
                  {!locId && <option value="">{L("Choose your district", "اپنا ضلع منتخب کریں")}</option>}
                  {districts.map((d) => <option key={d.loc_id} value={d.loc_id}>{d.name}{d.hasYield ? "" : L(" (no data)", " (ڈیٹا نہیں)")}</option>)}
                </select>
              </label>
            </div>
            <div className="yld-hero-card">
              {state === "loading" ? <div className="skeleton h-28 rounded-2xl" /> : mine ? (
                <>
                  <p className="yld-hero-crop"><Sprout size={15} aria-hidden="true" /> {cropLabel(mine.crop_name, lang)}</p>
                  <p className="yld-hero-value">{fmt(mine.predicted_t_ha)} <small>{L("t/ha", "ٹن/ہیکٹر")}</small></p>
                  {!isLint(mine) && <p className="yld-hero-maund">≈ {maunds(mine.predicted_t_ha)} {L("maunds per acre", "من فی ایکڑ")}</p>}
                  <Change pct={mine.change_vs_usual_pct} ur={ur} />
                  <RangeBar row={mine} />
                  <p className="yld-hero-usual">{L("10-year usual", "10 سالہ معمول")}: {fmt(mine.usual_t_ha)} {L("t/ha", "ٹن/ہیکٹر")}{!isLint(mine) && ` (${maunds(mine.usual_t_ha)} ${L("maunds/acre", "من/ایکڑ")})`}</p>
                  {Number.isFinite(Number(mine.last_known_t_ha)) && (
                    <p className="yld-hero-usual">{L("Last recorded year", "آخری ریکارڈ شدہ سال")} ({fy(mine.latest_outcome_year)}): {fmt(mine.last_known_t_ha)} {L("t/ha", "ٹن/ہیکٹر")}{!isLint(mine) && ` (${maunds(mine.last_known_t_ha)} ${L("maunds/acre", "من/ایکڑ")})`}</p>
                  )}
                </>
              ) : (
                <p className="yld-hero-empty">{profile?.crop
                  ? L(`No estimate for ${profile.crop} in this district. See the other crops below.`, `اس ضلع میں ${profile.crop} کا اندازہ دستیاب نہیں۔ نیچے دوسری فصلیں دیکھیں۔`)
                  : L("Add your crop in Settings to see it here. All crops are listed below.", "اپنی فصل یہاں دیکھنے کے لیے سیٹنگز میں فصل شامل کریں۔ تمام فصلیں نیچے موجود ہیں۔")}</p>
              )}
            </div>
          </div>
        </section>

        {state === "error" && <Card><p className="text-sm text-danger">{error}</p></Card>}
        {state === "ready" && !locId && <Card><p className="text-sm">{L("Choose your district above to see expected yields.", "متوقع پیداوار دیکھنے کے لیے اوپر اپنا ضلع منتخب کریں۔")}</p></Card>}
        {state === "ready" && locId && !data.rows.length && (
          <Card>
            <p className="text-sm leading-relaxed">
              {/^(Gilgit|Azad)/i.test(district?.province || "")
                ? L(`The Pakistan Bureau of Statistics crop tables have no district yields for ${district?.name}, so there is no estimate here.`,
                    `پاکستان بیورو آف شماریات کے جدولوں میں ${district?.name} کی ضلعی پیداوار موجود نہیں، اس لیے یہاں کوئی اندازہ نہیں۔`)
                : L(`${district?.name || "This district"} is not covered yet. Its borders changed over the years (new districts were split from it), and the research team has not finished matching its old crop records to today's borders, so the model has no history for it.`,
                    `${district?.name || "یہ ضلع"} ابھی شامل نہیں۔ برسوں میں اس کی حدود بدلیں (اس سے نئے اضلاع بنے)، اور تحقیقی ٹیم نے اس کا پرانا ریکارڈ آج کی حدود سے ملانے کا کام ابھی مکمل نہیں کیا، اس لیے ماڈل کے پاس اس کی تاریخ نہیں۔`)}
            </p>
            {nearestWithYield(districts, district).length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-ink/60">{L("Nearest districts with estimates:", "قریبی اضلاع جن کا اندازہ موجود ہے:")}</span>
                {nearestWithYield(districts, district).map((d) => (
                  <button key={d.loc_id} type="button" className="yld-near" onClick={() => setLocId(d.loc_id)}><MapPin size={13} aria-hidden="true" /> {d.name}</button>
                ))}
              </div>
            )}
          </Card>
        )}

        {data.rows.length > 0 && (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="font-display text-lg font-semibold">{L(`All crops in ${district?.name || "this district"}`, `${district?.name || "اس ضلع"} کی تمام فصلیں`)}</h3>
              <label className="yld-search">
                <Search size={15} aria-hidden="true" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Search crop", "فصل تلاش کریں")} aria-label={L("Search crop", "فصل تلاش کریں")} />
              </label>
            </div>
            <div className="yld-table" role="table" aria-label={L("Expected yield by crop", "فصل کے لحاظ سے متوقع پیداوار")}>
              <div className="yld-row yld-head" role="row">
                <span role="columnheader">{L("Crop", "فصل")}</span>
                <span role="columnheader">{L("Expected", "متوقع")}</span>
                <span role="columnheader">{L("10-year usual · last year", "10 سالہ معمول · آخری سال")}</span>
                <span role="columnheader">{L("Compared with usual", "معمول کے مقابلے")}</span>
              </div>
              {list.map((r) => (
                <div className="yld-row" role="row" key={r.crop_id}>
                  <span role="cell" className="yld-crop">
                    <b>{cropLabel(r.crop_name, lang)}</b>
                    <em className={`yld-method yld-method-${METHOD_INFO[r.method]?.tone}`}>{ur ? METHOD_INFO[r.method]?.ur : METHOD_INFO[r.method]?.en}</em>
                  </span>
                  <span role="cell"><b>{fmt(r.predicted_t_ha)}</b> {L("t/ha", "ٹن/ہیکٹر")}{!isLint(r) && <small>≈ {maunds(r.predicted_t_ha)} {L("maunds/acre", "من/ایکڑ")}</small>}</span>
                  <span role="cell">{fmt(r.usual_t_ha)} {L("t/ha", "ٹن/ہیکٹر")}<small>{L("range", "حد")} {fmt(r.usual_low_t_ha)}–{fmt(r.usual_high_t_ha)} · {fy(r.latest_outcome_year)}: {fmt(r.last_known_t_ha)}</small></span>
                  <span role="cell"><Change pct={r.change_vs_usual_pct} ur={ur} /></span>
                </div>
              ))}
              {!list.length && <p className="text-sm text-ink/55 py-4">{L("No crop matches.", "کوئی فصل نہیں ملی۔")}</p>}
            </div>
            {nationalCount > 0 && (
              <label className="yld-toggle">
                <input type="checkbox" checked={showNational} onChange={(e) => setShowNational(e.target.checked)} />
                {L(`Also show ${nationalCount} crops with no local history (Pakistan-wide figures)`, `مقامی ریکارڈ کے بغیر ${nationalCount} فصلیں بھی دکھائیں (ملکی اعداد)`)}
              </label>
            )}
          </Card>
        )}

        <Card className="yld-about">
          <h3 className="font-display font-semibold flex items-center gap-2"><Info size={16} aria-hidden="true" /> {L("How this estimate is made", "یہ اندازہ کیسے بنتا ہے")}</h3>
          <ul>
            <li>{L("An AI model (three tree models averaged) learns from each district's crop yields in Pakistan Bureau of Statistics data since 1981-82.",
              "ایک اے آئی ماڈل (تین ماڈلز کا اوسط) 1981-82 سے پاکستان بیورو آف شماریات کے ضلعی پیداواری ریکارڈ سے سیکھتا ہے۔")}</li>
            <li>{L(`It uses past years only, up to ${data.rows[0]?.latest_outcome_year ? `${data.rows[0].latest_outcome_year - 1}-${String(data.rows[0].latest_outcome_year).slice(2)}` : "the latest published year"}, and does not know this season's weather. Check the drought forecast and irrigation pages for that.`,
              "یہ صرف پچھلے برسوں کا ریکارڈ استعمال کرتا ہے اور اس سیزن کے موسم کو نہیں جانتا۔ اس کے لیے خشک سالی کی پیشگوئی اور آبپاشی کے صفحات دیکھیں۔")}</li>
            <li>{L("Tested on 2024 and 2025 results it had never seen: wheat and maize are the most reliable; rice and cotton are much less certain.",
              "2024 اور 2025 کے نتائج پر جانچ: گندم اور مکئی سب سے قابلِ اعتماد ہیں؛ چاول اور کپاس میں غیر یقینی زیادہ ہے۔")}</li>
            <li>{L("“10-year usual” is the middle of the district's last 10 recorded years. Yields have been rising, so most crops show above it; the last recorded year is often a fairer comparison.",
              "“10 سالہ معمول” ضلع کے پچھلے 10 ریکارڈ شدہ برسوں کا درمیانی اندازہ ہے۔ پیداوار بڑھ رہی ہے، اس لیے زیادہ تر فصلیں اس سے اوپر دکھتی ہیں؛ آخری ریکارڈ شدہ سال سے موازنہ اکثر زیادہ مناسب ہے۔")}</li>
            <li>{L("In the test years the estimates were on average about 4% too high, so treat them as an upper-middle guess.",
              "جانچ کے برسوں میں اندازے اوسطاً تقریباً 4 فیصد زیادہ تھے، اس لیے انہیں درمیانے سے کچھ اوپر کا اندازہ سمجھیں۔")}</li>
            <li><b>{L("This is not a warning and not an official figure.", "یہ نہ کوئی وارننگ ہے اور نہ ہی سرکاری اعداد۔")}</b></li>
          </ul>
          {data.issueDate && <p className="text-[11px] text-ink/45 mt-2">{L("Issued", "جاری")}: {data.issueDate} · {data.rows[0]?.model_version}</p>}
        </Card>
      </main>
    </>
  );
}
