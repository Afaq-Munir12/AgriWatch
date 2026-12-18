import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUp, Bot, CheckCircle2, ChevronDown, Droplets, LoaderCircle, Pencil, Plus, TriangleAlert } from "lucide-react";
import Topbar from "../../components/Topbar";
import Card from "../../components/Card";
import { useLanguage } from "../../i18n/LanguageContext";
import { useMyProfile } from "../../hooks/useMyProfile";
import { findCrop } from "../crops/cropTable";
import { modeledLocations } from "../api";
import {
  CROPS, SOILS, WATER_SOURCES, askAgent, getPlan, listFarms, logIrrigation, saveFarm, toFarmInput, usesCanal, usesTubewell,
} from "./irrigationApi";
import { ACTIONS, TOOLS } from "./labels";
import "./irrigation-agent.css";

const T = {
  title: { en: "Irrigation", ur: "آبپاشی" },
  sub: { en: "AI irrigation advisor: today's decision and a 7-day plan from weather and crop-water physics", ur: "اے آئی آبپاشی مشیر: موسم اور فصل کے پانی کے حساب سے آج کا فیصلہ اور 7 دن کا منصوبہ" },
  farm: { en: "Farm details", ur: "کھیت کی معلومات" },
  name: { en: "Farm name (optional)", ur: "کھیت کا نام (اختیاری)" },
  crop: { en: "Crop", ur: "فصل" },
  sowing: { en: "Sowing date", ur: "بوائی کی تاریخ" },
  soil: { en: "Soil type", ur: "زمین کی قسم" },
  district: { en: "District", ur: "ضلع" },
  chooseDistrict: { en: "Choose district", ur: "ضلع منتخب کریں" },
  location: { en: "Weather is read at the district centre", ur: "موسم ضلع کے مرکز سے لیا جاتا ہے" },
  water: { en: "Water source", ur: "پانی کا ذریعہ" },
  turn: { en: "Canal turn day (warabandi)", ur: "نہری باری کا دن (وارہ بندی)" },
  area: { en: "Area (acres)", ur: "رقبہ (ایکڑ)" },
  discharge: { en: "Tubewell discharge (litres/second, optional)", ur: "ٹیوب ویل کا پانی (لیٹر فی سیکنڈ، اختیاری)" },
  save: { en: "Save farm", ur: "کھیت محفوظ کریں" },
  cancel: { en: "Cancel", ur: "منسوخ" },
  edit: { en: "Edit farm", ur: "کھیت میں تبدیلی" },
  addFarm: { en: "Add farm", ur: "نیا کھیت" },
  missing: { en: "Please fill in", ur: "براہ کرم پُر کریں" },
  today: { en: "Today", ur: "آج" },
  next7: { en: "Next 7 days", ur: "اگلے 7 دن" },
  firm: { en: "firm", ur: "پکا" },
  outlook: { en: "outlook", ur: "اندازہ" },
  inches: { en: "inches", ur: "انچ" },
  hours: { en: "hours of tubewell", ur: "گھنٹے ٹیوب ویل" },
  neededIn: { en: "Water needed in about", ur: "پانی کی ضرورت تقریباً" },
  days: { en: "days", ur: "دن میں" },
  canalToday: { en: "Canal turn today", ur: "آج نہری باری" },
  lowConf: { en: "Low confidence: press \"I irrigated today\" after your next watering so the plan knows your soil.", ur: "اندازہ کمزور ہے: اگلی بار پانی لگانے کے بعد \"میں نے آج پانی لگایا\" دبائیں تاکہ منصوبہ آپ کی زمین جان سکے۔" },
  irrigated: { en: "I irrigated today", ur: "میں نے آج پانی لگایا" },
  logged: { en: "Irrigation saved. The plan is updated.", ur: "آبپاشی محفوظ ہو گئی۔ منصوبہ تازہ ہو گیا۔" },
  ask: { en: "Ask the agent", ur: "ایجنٹ سے پوچھیں" },
  askHint: { en: "e.g. No electricity today. What should I do?", ur: "مثلاً آج بجلی نہیں، کیا کروں؟" },
  thinking: { en: "The agent is checking weather, soil and your canal turn…", ur: "ایجنٹ موسم، زمین اور نہری باری دیکھ رہا ہے…" },
  how: { en: "How the agent decided", ur: "ایجنٹ نے فیصلہ کیسے کیا" },
  fallback: { en: "The AI agent was unavailable; this is the planner's answer.", ur: "اے آئی ایجنٹ دستیاب نہیں تھا؛ یہ حساب کتاب والا جواب ہے۔" },
  limit: { en: "Daily question limit reached. The 7-day plan still works.", ur: "آج کے سوالات کی حد پوری ہو گئی۔ 7 دن کا منصوبہ اب بھی دستیاب ہے۔" },
  retry: { en: "Try again", ur: "دوبارہ کوشش کریں" },
  research: { en: "FAO-56 crop-water balance with Open-Meteo weather. Advice, not an order: check your field.", ur: "FAO-56 فصل کے پانی کا حساب اور Open-Meteo موسم۔ یہ مشورہ ہے، حکم نہیں: کھیت ضرور دیکھیں۔" },
};
const OPTIONS = {
  wheat: { en: "Wheat", ur: "گندم" }, cotton: { en: "Cotton", ur: "کپاس" }, rice: { en: "Rice", ur: "چاول" }, sugarcane: { en: "Sugarcane", ur: "گنا" },
  sandy: { en: "Sandy", ur: "ریتلی" }, sandy_loam: { en: "Sandy loam", ur: "ریتلی میرا" }, loam: { en: "Loam", ur: "میرا" },
  silt_loam: { en: "Silt loam", ur: "بھل والی میرا" }, clay: { en: "Clay", ur: "چکنی" },
  canal: { en: "Canal", ur: "نہر" }, tubewell: { en: "Tubewell", ur: "ٹیوب ویل" }, canal_and_tubewell: { en: "Canal + tubewell", ur: "نہر + ٹیوب ویل" }, rainfed: { en: "Rain only (barani)", ur: "صرف بارش (بارانی)" },
};
// 0 = Monday … 6 = Sunday (API convention)
const WEEKDAYS = {
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  ur: ["پیر", "منگل", "بدھ", "جمعرات", "جمعہ", "ہفتہ", "اتوار"],
};

const blankForm = (district = "", crop = "") => ({
  name: "", crop: CROPS.includes(crop) ? crop : "wheat", sowing_date: "", soil_texture: "loam",
  district, latitude: "", longitude: "", water_source: "canal", canal_turn_weekday: "",
  area_acres: "1", tubewell_discharge_lps: "",
});
const formFromFarm = (f) => ({
  ...blankForm(), ...f,
  canal_turn_weekday: f.canal_turn_weekday ?? "", tubewell_discharge_lps: f.tubewell_discharge_lps ?? "",
  area_acres: String(f.area_acres ?? 1), name: f.name || "",
});
const fmt = (n, d = 1) => (n == null || !Number.isFinite(Number(n)) ? "—" : Number(n).toFixed(d));

function FarmForm({ initial, districts, onSaved, onCancel, lang, t }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const o = (k) => OPTIONS[k]?.[lang] || OPTIONS[k]?.en || k;

  // Latitude/longitude come from the chosen district's centre (the field's own point can be added later).
  const setDistrict = (e) => {
    const d = districts.find((x) => x.name === e.target.value);
    setForm((f) => ({ ...f, district: e.target.value, latitude: d ? d.lat : "", longitude: d ? d.lon : "" }));
  };

  // A district filled in from the profile (or a saved farm) still needs its centre point.
  const place = districts.find((x) => x.name === form.district);
  const located = form.latitude === "" && place ? { ...form, latitude: place.lat, longitude: place.lon } : form;

  async function submit(e) {
    e.preventDefault();
    setError("");
    let body;
    try { body = toFarmInput({ ...located, language: lang === "ur" ? "ur" : "en" }); }
    catch (err) {
      const names = { district: t("district"), location: t("district"), crop: t("crop"), sowing_date: t("sowing"), area_acres: t("area"), canal_turn_weekday: t("turn") };
      setError(`${t("missing")}: ${[...new Set((err.missing || []).map((m) => names[m] || m))].join("، ")}`);
      return;
    }
    setSaving(true);
    try { onSaved(await saveFarm(body, initial.id)); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  const field = "aw-ia-field";
  return (
    <Card className="p-5">
      <form onSubmit={submit} className="aw-ia-form">
        <h2 className="aw-ia-h2">{t("farm")}</h2>
        <label className={field}>{t("name")}<input value={form.name} maxLength={80} onChange={set("name")} /></label>
        <label className={field}>{t("crop")}
          <select value={form.crop} onChange={set("crop")}>{CROPS.map((c) => <option key={c} value={c}>{o(c)}</option>)}</select>
        </label>
        <label className={field}>{t("sowing")}<input type="date" required value={form.sowing_date} onChange={set("sowing_date")} /></label>
        <label className={field}>{t("district")}
          <select value={form.district} onChange={setDistrict} required>
            <option value="">{t("chooseDistrict")}</option>
            {districts.map((d) => <option key={d.loc_id || d.name} value={d.name}>{d.name}</option>)}
          </select>
          <small>{t("location")}{located.latitude !== "" && ` (${fmt(located.latitude, 2)}, ${fmt(located.longitude, 2)})`}</small>
        </label>
        <label className={field}>{t("soil")}
          <select value={form.soil_texture} onChange={set("soil_texture")}>{SOILS.map((s) => <option key={s} value={s}>{o(s)}</option>)}</select>
        </label>
        <label className={field}>{t("water")}
          <select value={form.water_source} onChange={set("water_source")}>{WATER_SOURCES.map((s) => <option key={s} value={s}>{o(s)}</option>)}</select>
        </label>
        {usesCanal(form.water_source) && (
          <label className={field}>{t("turn")}
            <select value={form.canal_turn_weekday} onChange={set("canal_turn_weekday")} required>
              <option value="">—</option>
              {WEEKDAYS[lang === "ur" ? "ur" : "en"].map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
        )}
        <label className={field}>{t("area")}<input type="number" min="0.1" max="1000" step="0.1" required value={form.area_acres} onChange={set("area_acres")} /></label>
        {usesTubewell(form.water_source) && (
          <label className={field}>{t("discharge")}<input type="number" min="0.1" max="200" step="0.1" value={form.tubewell_discharge_lps} onChange={set("tubewell_discharge_lps")} /></label>
        )}
        {error && <p className="aw-ia-error" role="alert">{error}</p>}
        <div className="aw-ia-actions">
          <button type="submit" className="aw-ia-primary" disabled={saving}>{saving ? <LoaderCircle className="aw-ia-spin" size={16} /> : null}{t("save")}</button>
          {onCancel && <button type="button" className="aw-ia-secondary" onClick={onCancel}>{t("cancel")}</button>}
        </div>
      </form>
    </Card>
  );
}

function ActionPill({ action, lang }) {
  const a = ACTIONS[action] || { en: action, ur: action, tone: "rest" };
  return <span className={`aw-ia-pill tone-${a.tone}`}>{a[lang] || a.en}</span>;
}

function DayCard({ day, index, lang, t, big = false }) {
  const amounts = day.amounts;
  const firm = (day.confidence || (index < 3 ? "firm" : "outlook")) === "firm";
  const date = new Date(`${day.date}T00:00:00`);
  const label = big ? t("today") : date.toLocaleDateString(lang === "ur" ? "ur-PK" : "en-GB", { weekday: "short", day: "numeric", month: "short" });
  return (
    <div className={`aw-ia-day ${big ? "is-today" : ""}`}>
      <div className="aw-ia-day-top">
        <b>{label}</b>
        <span className={`aw-ia-conf ${firm ? "is-firm" : ""}`}>{firm ? t("firm") : t("outlook")}</span>
      </div>
      <ActionPill action={day.action} lang={lang} />
      {amounts && (
        <p className="aw-ia-amount">
          {fmt(amounts.gross_inches)} {t("inches")} ({fmt(amounts.gross_mm, 0)} mm)
          {amounts.tubewell_hours != null && <> · {fmt(amounts.tubewell_hours)} {t("hours")}</>}
        </p>
      )}
      {day.canal_turn_today && <p className="aw-ia-small">{t("canalToday")}</p>}
      {big && <p className="aw-ia-reason" dir="auto">{day.reason}</p>}
      {big && day.days_until_irrigation_needed != null && day.action === "skip" && (
        <p className="aw-ia-small">{t("neededIn")} {day.days_until_irrigation_needed} {t("days")}</p>
      )}
    </div>
  );
}

function TraceList({ trace, lang }) {
  return (
    <ol className="aw-ia-trace">
      {trace.filter((s) => s.type === "tool").map((s) => {
        const tool = TOOLS[s.tool];
        return (
          <li key={s.step} className={s.ok === false ? "is-bad" : ""}>
            {s.ok === false ? <TriangleAlert size={14} aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />}
            <div><b>{tool ? tool[lang] || tool.en : s.tool}</b>{s.summary && <span dir="auto"> · {s.summary}</span>}</div>
          </li>
        );
      })}
    </ol>
  );
}

export default function IrrigationAgent() {
  const { lang } = useLanguage();
  const ur = lang === "ur";
  const t = useCallback((k) => (T[k] ? T[k][lang] || T[k].en : k), [lang]);
  const { profile } = useMyProfile();

  const [districts, setDistricts] = useState([]);
  const [farms, setFarms] = useState(null);
  const [farmId, setFarmId] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | farm
  const [planState, setPlanState] = useState({ id: null, plan: null, error: "" });
  const [loadError, setLoadError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answers, setAnswers] = useState([]);
  const [askError, setAskError] = useState("");

  const farm = useMemo(() => farms?.find((f) => f.id === farmId) || null, [farms, farmId]);

  useEffect(() => {
    let live = true;
    modeledLocations().then((rows) => {
      if (live) setDistricts(rows.filter((r) => r.level === "district" && Number.isFinite(Number(r.lat))).sort((a, b) => a.name.localeCompare(b.name)));
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  const applyFarms = useCallback((rows) => {
    setFarms(rows);
    setFarmId((id) => (rows.some((f) => f.id === id) ? id : rows[0]?.id || null));
    if (!rows.length) setEditing("new");
  }, []);
  const loadFarms = useCallback(async () => {
    try { applyFarms(await listFarms()); } catch (e) { setLoadError(e.message); }
  }, [applyFarms]);
  useEffect(() => {
    let live = true;
    listFarms().then((rows) => { if (live) applyFarms(rows); }).catch((e) => { if (live) setLoadError(e.message); });
    return () => { live = false; };
  }, [applyFarms]);

  const loadPlan = useCallback(async (id) => {
    if (!id) return;
    try { const plan = await getPlan(id); setPlanState({ id, plan, error: "" }); }
    catch (e) { setPlanState({ id, plan: null, error: e.message }); }
  }, []);
  useEffect(() => {
    if (!farmId) return undefined;
    let live = true;
    getPlan(farmId)
      .then((plan) => { if (live) setPlanState({ id: farmId, plan, error: "" }); })
      .catch((e) => { if (live) setPlanState({ id: farmId, plan: null, error: e.message }); });
    return () => { live = false; };
  }, [farmId]);
  const plan = planState.id === farmId ? planState.plan : null;
  const planError = planState.id === farmId ? planState.error : "";

  function selectFarm(id) { setFarmId(id); setAnswers([]); setNote(""); setAskError(""); }

  async function irrigatedToday() {
    if (!farm || busy) return;
    setBusy(true); setNote("");
    try {
      const source = farm.water_source === "canal" ? "canal" : farm.water_source === "tubewell" ? "tubewell" : "unknown";
      await logIrrigation(farm.id, { source });
      setNote(t("logged"));
      await loadPlan(farm.id);
    } catch (e) { setNote(e.message); }
    finally { setBusy(false); }
  }

  async function ask(e) {
    e?.preventDefault();
    if (!farm || asking) return;
    setAsking(true); setAskError("");
    const message = question.trim();
    try {
      const result = await askAgent(farm.id, message, ur ? "ur" : "en");
      setAnswers((prev) => [...prev, { question: message, result }]);
      setQuestion("");
      if (result.plan?.length) setPlanState((p) => (p.id === farm.id ? { ...p, plan: { ...(p.plan || {}), plan: result.plan } } : p));
    } catch (err) {
      setAskError(err.code === "daily_limit" ? t("limit") : err.message);
    } finally { setAsking(false); }
  }

  const days = plan?.plan || [];
  const lowConfidence = plan?.soil?.confidence === "low" || plan?.soil?.ask_farmer_last_irrigation_date;
  const initialForm = editing === "new"
    ? blankForm(profile?.district && districts.some((d) => d.name === profile.district) ? profile.district : "", findCrop(profile?.crop || "")?.id)
    : editing ? formFromFarm(editing) : null;

  return (
    <>
      <Topbar title={t("title")} subtitle={t("sub")} />
      <main className="p-4 sm:p-8 aw-ia" dir={ur ? "rtl" : "ltr"}>
        {loadError && (
          <Card className="p-4 aw-ia-error-card" role="alert">
            <p>{loadError}</p>
            <button type="button" className="aw-ia-secondary" onClick={() => { setLoadError(""); loadFarms(); }}>{t("retry")}</button>
          </Card>
        )}
        {farms === null && !loadError && <div className="aw-ia-loading"><LoaderCircle className="aw-ia-spin" size={20} /></div>}

        {farms?.length > 0 && !editing && (
          <div className="aw-ia-farmbar">
            <select value={farmId || ""} onChange={(e) => selectFarm(e.target.value)} aria-label={t("farm")}>
              {farms.map((f) => <option key={f.id} value={f.id}>{f.name || `${OPTIONS[f.crop]?.[lang] || f.crop} · ${f.district}`}</option>)}
            </select>
            <button type="button" className="aw-ia-secondary" onClick={() => setEditing(farm)}><Pencil size={15} />{t("edit")}</button>
            {farms.length < 10 && <button type="button" className="aw-ia-secondary" onClick={() => setEditing("new")}><Plus size={15} />{t("addFarm")}</button>}
          </div>
        )}

        {editing && (
          <FarmForm
            key={editing === "new" ? "new" : editing.id}
            initial={initialForm} districts={districts} lang={lang} t={t}
            onCancel={farms?.length ? () => setEditing(null) : null}
            onSaved={async (saved) => { setEditing(null); await loadFarms(); selectFarm(saved.id); loadPlan(saved.id); }}
          />
        )}

        {farm && !editing && (
          <div className="aw-ia-grid">
            <section className="aw-ia-col">
              {planError && <Card className="p-4 aw-ia-error-card" role="alert"><p>{planError}</p><button type="button" className="aw-ia-secondary" onClick={() => loadPlan(farm.id)}>{t("retry")}</button></Card>}
              {!plan && !planError && <div className="aw-ia-loading"><LoaderCircle className="aw-ia-spin" size={20} /></div>}
              {days.length > 0 && (
                <>
                  <Card className="p-5"><DayCard day={days[0]} index={0} lang={lang} t={t} big /></Card>
                  {lowConfidence && <p className="aw-ia-note"><TriangleAlert size={15} aria-hidden="true" />{t("lowConf")}</p>}
                  <div className="aw-ia-actions">
                    <button type="button" className="aw-ia-primary" onClick={irrigatedToday} disabled={busy}>
                      {busy ? <LoaderCircle className="aw-ia-spin" size={16} /> : <Droplets size={16} />}{t("irrigated")}
                    </button>
                    {note && <span className="aw-ia-small" role="status">{note}</span>}
                  </div>
                  <h2 className="aw-ia-h2">{t("next7")}</h2>
                  <div className="aw-ia-week">
                    {days.slice(0, 7).map((d, i) => <DayCard key={d.date} day={d} index={i} lang={lang} t={t} />)}
                  </div>
                </>
              )}
              <p className="aw-ia-small">{t("research")}</p>
            </section>

            <section className="aw-ia-col">
              <Card className="p-5 aw-ia-chat">
                <h2 className="aw-ia-h2"><Bot size={18} aria-hidden="true" />{t("ask")}</h2>
                {answers.map(({ question: q, result }, i) => (
                  <article key={i} className="aw-ia-answer">
                    {q && <p className="aw-ia-q" dir="auto">{q}</p>}
                    {result.action_today && <ActionPill action={result.action_today} lang={lang} />}
                    <p dir="auto">{result.message}</p>
                    {result.decided_by === "fallback" && <p className="aw-ia-small">{t("fallback")}</p>}
                    {result.follow_up_questions?.length > 0 && (
                      <div className="aw-ia-follow">{result.follow_up_questions.map((f) => <button key={f} type="button" dir="auto" onClick={() => setQuestion(f)}>{f}</button>)}</div>
                    )}
                    {result.trace?.length > 0 && (
                      <details className="aw-ia-how">
                        <summary><ChevronDown size={14} aria-hidden="true" />{t("how")}</summary>
                        <TraceList trace={result.trace} lang={lang} />
                      </details>
                    )}
                  </article>
                ))}
                {askError && <p className="aw-ia-error" role="alert">{askError}</p>}
                <form className="aw-ia-compose" onSubmit={ask}>
                  <textarea rows={2} maxLength={2000} dir="auto" value={question} placeholder={t("askHint")} aria-label={t("ask")}
                    onChange={(e) => setQuestion(e.target.value)} disabled={asking}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(); } }} />
                  <button type="submit" className="aw-ia-primary" disabled={asking} aria-label={t("ask")}>
                    {asking ? <LoaderCircle className="aw-ia-spin" size={18} /> : <ArrowUp size={18} />}
                  </button>
                </form>
                {asking && <p className="aw-ia-small" role="status">{t("thinking")}</p>}
              </Card>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
