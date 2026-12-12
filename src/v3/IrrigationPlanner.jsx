import { useEffect, useMemo, useState } from "react";
import Topbar from "../components/Topbar";
import { useLanguage } from "../i18n/LanguageContext";
import { useSupabaseAuth } from "../supabase/useSupabaseAuth";
import { getMyFields } from "../services/farmerFieldService";
import { deletePlan, listPlans, savePlan } from "../services/irrigationPlanService";
import { modeledLocations, v3 } from "./api";
import WaterNearMap from "./WaterNearMap";
import IrrigationPlanView from "./IrrigationPlanView";
import { CROPS, CROP_BY_ID, findCrop } from "./crops/cropTable";
import { ACRES_PER_KANAL, cusecFromDrum, daysBetween } from "./crops/waterCalc";
import { CANALS } from "./crops/canalCalendar";
import { SOILS, buildSchedule, fetchWeather, toIcs } from "./crops/scheduler";
import { Factory, Plus, Save, Sprout, Trash2, Waves } from "lucide-react";

const T = {
  title: { en: "Irrigation schedule", ur: "آبپاشی کا شیڈول" },
  sub: { en: "Your canal turn, tubewell and AgriWatch forecasts in one 14-day plan", ur: "نہری باری، ٹیوب ویل اور AgriWatch پیشگوئی — 14 دن کا ایک منصوبہ" },
  fieldSec: { en: "1. Field", ur: "1۔ کھیت" },
  canalSec: { en: "2. Canal water (warabandi)", ur: "2۔ نہری پانی (وارہ بندی)" },
  twSec: { en: "3. Tubewell", ur: "3۔ ٹیوب ویل" },
  name: { en: "Field name", ur: "کھیت کا نام" },
  crop: { en: "Crop", ur: "فصل" },
  sown: { en: "Sowing date", ur: "بوائی کی تاریخ" },
  size: { en: "Size", ur: "رقبہ" },
  district: { en: "District", ur: "ضلع" },
  place: { en: "Village / town / tehsil", ur: "گاؤں / شہر / تحصیل" },
  soil: { en: "Soil", ur: "زمین" },
  last: { en: "When did you last water this field?", ur: "اس کھیت کو آخری بار کب پانی دیا؟" },
  dontKnow: { en: "Don't remember", ur: "یاد نہیں" },
  haveCanal: { en: "I get canal water", ur: "مجھے نہری پانی ملتا ہے" },
  canal: { en: "Canal", ur: "نہر" },
  notListed: { en: "Not listed / not sure", ur: "فہرست میں نہیں / معلوم نہیں" },
  turnDate: { en: "Date of your next (or last) turn", ur: "اگلی (یا پچھلی) باری کی تاریخ" },
  turnTime: { en: "Turn starts at", ur: "باری شروع ہونے کا وقت" },
  turnHours: { en: "Turn length (hours)", ur: "باری کا دورانیہ (گھنٹے)" },
  turnHint: { en: "Usually about 1 hour per acre each week", ur: "عموماً ہر ہفتے فی ایکڑ تقریباً 1 گھنٹہ" },
  cycle: { en: "Turn comes every", ur: "باری ہر" },
  days: { en: "days", ur: "دن" },
  canalFlow: { en: "Water at your nakka (cusec)", ur: "آپ کے ناکے پر پانی (کیوسک)" },
  arrives: { en: "How much of your turn usually reaches you?", ur: "آپ کی باری کا کتنا پانی عموماً پہنچتا ہے؟" },
  full: { en: "Full", ur: "پورا" }, most: { en: "Most", ur: "زیادہ تر" }, half: { en: "Half", ur: "آدھا" }, little: { en: "Very little (tail end)", ur: "بہت کم (ٹیل)" },
  ownClosure: { en: "Closure dates from your irrigation office (optional)", ur: "محکمہ آبپاشی سے بندش کی تاریخیں (اختیاری)" },
  rotation: { en: "Government rotation: canal runs some days, then is shut", ur: "سرکاری روٹیشن: نہر کچھ دن چلتی ہے پھر بند" },
  runs: { en: "runs", ur: "چلتی" }, shut: { en: "shut", ur: "بند" }, from: { en: "from", ur: "سے" },
  haveTw: { en: "I have a tubewell", ur: "میرے پاس ٹیوب ویل ہے" },
  cusec: { en: "cusec", ur: "کیوسک" },
  drum: { en: "Don't know? Time a 200-litre drum", ur: "معلوم نہیں؟ 200 لیٹر ڈرم بھرنے کا وقت" },
  sec: { en: "seconds", ur: "سیکنڈ" },
  maxH: { en: "Most hours you can run in a day (power / diesel)", ur: "دن میں زیادہ سے زیادہ گھنٹے (بجلی / ڈیزل)" },
  costH: { en: "Cost per hour (Rs, optional)", ur: "فی گھنٹہ خرچ (روپے، اختیاری)" },
  next: { en: "Next step", ur: "اگلا قدم" },
  nothing: { en: "No watering needed in the next 14 days.", ur: "اگلے 14 دن پانی کی ضرورت نہیں۔" },
  canalUse: { en: "Canal turn: use", ur: "نہری باری: استعمال کریں" },
  ofTurn: { en: "of your", ur: "اپنی" },
  turnWord: { en: "turn", ur: "باری میں سے" },
  fullTurn: { en: "Take your full turn", ur: "پوری باری لیں" },
  runTw: { en: "Run tubewell", ur: "ٹیوب ویل چلائیں" },
  skip: { en: "Soil still moist: you can skip or share this turn", ur: "زمین ابھی نم ہے: یہ باری چھوڑ یا بانٹ سکتے ہیں" },
  closedTurn: { en: "No canal turn (canal closed)", ur: "نہری باری نہیں (نہر بند)" },
  rotTurn: { en: "No canal turn (rotation off-days)", ur: "نہری باری نہیں (روٹیشن)" },
  waitCanal: { en: "Wait for tomorrow's canal turn", ur: "کل کی نہری باری کا انتظار کریں" },
  noWater: { en: "Crop is short of water", ur: "فصل کو پانی کی کمی" },
  preClosure: { en: "last turn before the canal closes", ur: "نہر بند ہونے سے پہلے آخری باری" },
  plan: { en: "14-day plan", ur: "14 دن کا منصوبہ" },
  soilWater: { en: "Water in root zone", ur: "جڑوں میں پانی" },
  ok: { en: "Enough water", ur: "پانی کافی" }, watch: { en: "Drying", ur: "خشک ہو رہی" }, stress: { en: "Too dry", ur: "بہت خشک" },
  totals: { en: "In these 14 days", ur: "ان 14 دنوں میں" },
  canalH: { en: "canal hours used", ur: "نہری گھنٹے استعمال" },
  twH: { en: "tubewell hours", ur: "ٹیوب ویل گھنٹے" },
  costT: { en: "tubewell cost", ur: "ٹیوب ویل خرچ" },
  dryDays: { en: "days too dry", ur: "دن بہت خشک" },
  models: { en: "What AgriWatch's models changed", ur: "AgriWatch ماڈلز نے کیا بدلا" },
  save: { en: "Save", ur: "محفوظ کریں" }, saved: { en: "Saved", ur: "محفوظ ہو گیا" },
  savedLocal: { en: "Saved on this phone only", ur: "صرف اس فون پر محفوظ" },
  ics: { en: "Add to phone calendar", ur: "فون کیلنڈر میں شامل کریں" },
  addField: { en: "New field", ur: "نیا کھیت" },
  fromFields: { en: "From my fields", ur: "میرے کھیتوں سے" },
  remove: { en: "Remove", ur: "ہٹائیں" },
  pickPlace: { en: "Choose the field's district first (section 1).", ur: "پہلے کھیت کا ضلع منتخب کریں (حصہ 1)۔" },
  loading: { en: "Getting the weather for 14 days…", ur: "14 دن کا موسم لایا جا رہا ہے…" },
  how: { en: "How this plan is made", ur: "یہ منصوبہ کیسے بنتا ہے" },
  expected: { en: "expected (last season's official dates, not announced yet)", ur: "متوقع (پچھلے سال کی سرکاری تاریخیں، ابھی اعلان نہیں ہوا)" },
  official: { en: "official", ur: "سرکاری" }, yours: { en: "your dates", ur: "آپ کی تاریخیں" },
};
const tr = (k, lang) => (T[k] ? T[k][lang] || T[k].en : k);
const todayStr = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }) : "–");
const RELIAB = [["full", 1], ["most", 0.8], ["half", 0.5], ["little", 0.3]];

function blankPlan(locId = "") {
  return {
    id: null, fieldId: null, name: "", cropId: "wheat", sowDate: `${new Date().getFullYear() - (new Date().getMonth() < 9 ? 1 : 0)}-11-15`,
    acres: 5, unit: "acre", locId, fieldPoint: null, soil: "loam", efficiency: 0.6, lastWatered: "",
    canal: { enabled: true, canalId: "", turnDate: todayStr(), turnTime: "06:00", turnHours: 5, cycleDays: 7, cusec: 2, reliability: 0.8, customClosures: [], rotation: { enabled: false, onDays: 8, offDays: 8, startDate: todayStr() } },
    tubewell: { enabled: true, cusec: 1, maxHoursPerDay: 10, costPerHour: "" },
  };
}

export default function IrrigationPlanner() {
  const { lang } = useLanguage();
  const ur = lang === "ur";
  const { user } = useSupabaseAuth();
  const [plans, setPlans] = useState([]);
  const [cur, setCur] = useState(() => blankPlan());
  const [myFields, setMyFields] = useState([]);
  const [places, setPlaces] = useState([]);
  const [weather, setWeather] = useState(null);
  const [ml, setMl] = useState(null);
  const [err, setErr] = useState("");
  const [status, setStatus] = useState("");
  const [drumS, setDrumS] = useState("");

  const set = (patch) => setCur((p) => ({ ...p, ...patch }));
  const setCanal = (patch) => setCur((p) => ({ ...p, canal: { ...p.canal, ...patch } }));
  const setTw = (patch) => setCur((p) => ({ ...p, tubewell: { ...p.tubewell, ...patch } }));

  // places (all 1,340, so fields in other districts work) + the farmer's default area
  useEffect(() => {
    const ac = new AbortController();
    Promise.all([modeledLocations(ac.signal), v3("farmer", "directory", ac.signal).catch(() => ({}))]).then(([rows, dir]) => {
      setPlaces(rows.filter((r) => r.lat != null && r.lon != null));
      const def = dir.default_loc_id || dir.district_id || "";
      setCur((p) => (p.locId ? p : { ...p, locId: def }));
    }).catch((e) => { if (e.name !== "AbortError") setErr(e.message); });
    return () => ac.abort();
  }, []);

  // saved plans + My fields
  useEffect(() => {
    if (user === undefined) return;
    listPlans(user?.id).then(({ plans: ps }) => {
      setPlans(ps);
      if (ps.length) setCur((p) => ({ ...blankPlan(p.locId), ...ps[0] }));
    });
    if (user?.id) getMyFields(user.id).then(setMyFields).catch(() => setMyFields([]));
  }, [user]);

  const place = places.find((p) => p.loc_id === cur.locId);
  const districts = useMemo(() => places.filter((p) => p.level === "district").sort((a, b) => a.name.localeCompare(b.name)), [places]);
  const distId = place ? (place.level === "district" ? place.loc_id : place.dist_id) : "";
  const inDistrict = useMemo(() => places.filter((p) => p.dist_id === distId && p.level !== "district").sort((a, b) => a.name.localeCompare(b.name)), [places, distId]);

  // weather: enough past days to replay since the last watering
  const pastDays = cur.lastWatered ? Math.max(1, daysBetween(cur.lastWatered, todayStr()) + 1) : 1;
  // the marked field if there is one, otherwise the place centre; refetch only when the point moves
  const wlat = cur.fieldPoint?.[0] ?? place?.lat;
  const wlon = cur.fieldPoint?.[1] ?? place?.lon;
  useEffect(() => {
    if (wlat == null || wlon == null) return undefined;
    const ac = new AbortController();
    setWeather(null); setErr("");
    fetchWeather(wlat, wlon, pastDays, ac.signal).then(setWeather).catch((e) => { if (e.name !== "AbortError") setErr(e.message); });
    return () => ac.abort();
  }, [wlat, wlon, pastDays]);

  // AgriWatch models for this place
  useEffect(() => {
    if (!cur.locId) return;
    const ac = new AbortController();
    setMl(null);
    v3("farmer", `forecast/${encodeURIComponent(cur.locId)}`, ac.signal).then((x) => setMl({
      droughtWarning: (x.forecast?.warning_group ?? 0) >= 1,
      pDrought: x.forecast?.p_drought,
      droughtMonth: x.forecast?.target_date,
      observed: x.drought?.category || null,
      observedMonth: x.drought?.month,
      stressRisk: x.crop?.risk_level || null,
      pStress: x.crop?.p_stress,
      stressMonth: x.crop?.target_month,
    })).catch(() => setMl({}));
    return () => ac.abort();
  }, [cur.locId]);

  const acres = cur.unit === "kanal" ? Number(cur.acres) * ACRES_PER_KANAL : Number(cur.acres);
  const plan = useMemo(() => {
    if (!weather || !(acres > 0)) return null;
    return buildSchedule({
      field: { cropId: cur.cropId, sowDate: cur.sowDate, acres, soil: cur.soil, efficiency: cur.efficiency, lastWatered: cur.lastWatered },
      canal: cur.canal, tubewell: cur.tubewell, weather, ml: ml || {},
    });
  }, [weather, ml, cur, acres]);
  // the same plan if no rain were forecast: the difference is water saved thanks to the forecast
  const planNoRain = useMemo(() => {
    if (!weather || !(acres > 0)) return null;
    const today = todayStr();
    return buildSchedule({
      field: { cropId: cur.cropId, sowDate: cur.sowDate, acres, soil: cur.soil, efficiency: cur.efficiency, lastWatered: cur.lastWatered },
      canal: cur.canal, tubewell: cur.tubewell, weather: weather.map((w) => (w.date >= today ? { ...w, rain: 0 } : w)), ml: ml || {},
    });
  }, [weather, ml, cur, acres]);

  const crop = CROP_BY_ID[cur.cropId];
  const province = place?.province || "";
  const canalOptions = useMemo(() => [...CANALS].sort((a, b) => (b.province.includes(province) ? 1 : 0) - (a.province.includes(province) ? 1 : 0)), [province]);
  const drumCusec = cusecFromDrum(200, Number(drumS));

  async function onSave() {
    const name = cur.name || `${ur ? crop.ur : crop.en} · ${place?.name || ""}`;
    const { plan: savedPlan, where } = await savePlan(user?.id, { ...cur, name, acres });
    setCur((p) => ({ ...p, ...savedPlan, unit: "acre", acres: savedPlan.acres }));
    setPlans((ps) => [...ps.filter((p) => p.id !== savedPlan.id), savedPlan]);
    setStatus(where === "cloud" ? tr("saved", lang) : tr("savedLocal", lang));
    setTimeout(() => setStatus(""), 3000);
  }
  async function onDelete() {
    if (!cur.id) return;
    await deletePlan(user?.id, cur.id);
    const rest = plans.filter((p) => p.id !== cur.id);
    setPlans(rest);
    setCur(rest[0] ? { ...blankPlan(cur.locId), ...rest[0] } : blankPlan(cur.locId));
  }
  function fromField(f) {
    const c = findCrop(f.crop);
    set({ ...blankPlan(cur.locId), fieldId: f.id, name: f.field_name, cropId: c?.id || "wheat", acres: Number(f.area_acres) || 1, unit: "acre" });
  }
  function downloadIcs() {
    if (!plan) return;
    const blob = new Blob([toIcs(plan, cur.name || "AgriWatch")], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "agriwatch-irrigation.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const card = "bg-white text-[#17251a] rounded-2xl border border-[#dcdcd2] p-4 sm:p-5";
  const label = "block text-[15px] font-bold text-[#17251a] mb-2";
  const input = "w-full min-h-[48px] rounded-xl border border-[#cfd3c4] bg-white text-[#17251a] [color-scheme:light] px-3 text-[16px]";
  const chip = (on) => `min-h-[44px] px-3 rounded-xl text-[15px] font-semibold border ${on ? "bg-[#0f3d1f] text-white border-[#0f3d1f]" : "bg-white text-[#17251a] border-[#cfd3c4]"}`;
  const toggle = (on, onChange, text) => (
    <label className="flex items-center gap-3 min-h-[44px] cursor-pointer text-[16px] font-semibold">
      <input type="checkbox" className="w-6 h-6 accent-[#0f3d1f]" checked={on} onChange={(e) => onChange(e.target.checked)} />{text}
    </label>
  );


  return (
    <>
      <Topbar title={tr("title", lang)} subtitle={tr("sub", lang)} />
      <main className="farmer-page p-4 sm:p-8" dir={ur ? "rtl" : "ltr"}>
        {/* field tabs */}
        <div className="flex flex-wrap gap-2 mb-4 max-w-6xl">
          {plans.map((p) => (
            <button key={p.id} type="button" className={chip(p.id === cur.id)} onClick={() => setCur({ ...blankPlan(p.locId), ...p })}>{p.name}</button>
          ))}
          <button type="button" className={`${chip(!cur.id)} inline-flex items-center gap-1`} onClick={() => setCur(blankPlan(cur.locId))}><Plus size={18} aria-hidden="true" />{tr("addField", lang)}</button>
          {myFields.length > 0 && !cur.id && (
            <select className={`${input} max-w-[240px]`} value="" onChange={(e) => { const f = myFields.find((x) => String(x.id) === e.target.value); if (f) fromField(f); }} aria-label={tr("fromFields", lang)}>
              <option value="">{tr("fromFields", lang)}…</option>
              {myFields.map((f) => <option key={f.id} value={f.id}>{f.field_name} · {f.crop} · {f.area_acres} {ur ? "ایکڑ" : "ac"}</option>)}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] max-w-6xl">
          {/* ================= setup ================= */}
          <section className="space-y-4">
            <details open={!cur.id || undefined} className={card}>
              <summary className="cursor-pointer text-[18px] font-extrabold flex items-center gap-2"><Sprout size={20} className="text-[#1f6b2a]" aria-hidden="true" />{tr("fieldSec", lang)}</summary>
              <div className="space-y-4 mt-4">
                <div><label className={label} htmlFor="ip-name">{tr("name", lang)}</label>
                  <input id="ip-name" className={input} value={cur.name} placeholder={ur ? "مثلاً: نہر والا کھیت" : "e.g. Canal-side field"} onChange={(e) => set({ name: e.target.value })} /></div>
                <div><span className={label}>{tr("crop", lang)}</span>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {CROPS.map((c) => <button key={c.id} type="button" className={chip(c.id === cur.cropId)} onClick={() => set({ cropId: c.id })}>{ur ? c.ur : c.en}</button>)}
                  </div></div>
                {!crop.perennial && <div><label className={label} htmlFor="ip-sow">{tr("sown", lang)}</label>
                  <input id="ip-sow" type="date" className={input} value={cur.sowDate} onChange={(e) => set({ sowDate: e.target.value })} /></div>}
                <div><span className={label}>{tr("size", lang)}</span>
                  <div className="flex gap-2">
                    <input type="number" min="0" step="0.5" inputMode="decimal" className={input} value={cur.acres} onChange={(e) => set({ acres: e.target.value })} aria-label={tr("size", lang)} />
                    <button type="button" className={chip(cur.unit !== "kanal")} onClick={() => set({ unit: "acre" })}>{ur ? "ایکڑ" : "acres"}</button>
                    <button type="button" className={chip(cur.unit === "kanal")} onClick={() => set({ unit: "kanal" })}>{ur ? "کنال" : "kanal"}</button>
                  </div></div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div><label className={label} htmlFor="ip-dist">{tr("district", lang)}</label>
                    <select id="ip-dist" className={input} value={distId} onChange={(e) => set({ locId: e.target.value, fieldPoint: null })}>
                      {!distId && <option value="">…</option>}
                      {districts.map((d) => <option key={d.loc_id} value={d.loc_id}>{d.name}</option>)}
                    </select></div>
                  <div><label className={label} htmlFor="ip-place">{tr("place", lang)}</label>
                    <select id="ip-place" className={input} value={cur.locId} onChange={(e) => set({ locId: e.target.value })}>
                      <option value={distId}>{ur ? "پورا ضلع" : "Whole district"}</option>
                      {inDistrict.map((p) => <option key={p.loc_id} value={p.loc_id}>{p.name}</option>)}
                    </select></div>
                </div>
                <div><span className={label}>{tr("soil", lang)}</span>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(SOILS).map(([k, s]) => <button key={k} type="button" className={chip(cur.soil === k)} onClick={() => set({ soil: k })}>{ur ? s.ur : s.en}</button>)}
                  </div></div>
                <div><label className={label} htmlFor="ip-last">{tr("last", lang)}</label>
                  <div className="flex gap-2">
                    <input id="ip-last" type="date" className={input} value={cur.lastWatered} max={todayStr()} onChange={(e) => set({ lastWatered: e.target.value })} />
                    <button type="button" className={chip(!cur.lastWatered)} onClick={() => set({ lastWatered: "" })}>{tr("dontKnow", lang)}</button>
                  </div></div>
              </div>
            </details>

            <WaterNearMap
              lang={lang}
              areaCenter={place ? [place.lat, place.lon] : null}
              fieldPoint={cur.fieldPoint}
              tubewellPoint={cur.tubewell.lat != null ? [cur.tubewell.lat, cur.tubewell.lon] : null}
              onFieldPoint={(p) => set({ fieldPoint: p })}
              onTubewellPoint={(p) => setTw({ lat: p[0], lon: p[1], enabled: true })}
              selectedCanalId={cur.canal.enabled ? cur.canal.canalId : ""}
              onUseCanal={(id) => setCanal({ enabled: true, canalId: id })}
            />

            <details open={!cur.id || undefined} className={card}>
              <summary className="cursor-pointer text-[18px] font-extrabold flex items-center gap-2"><Waves size={20} className="text-[#2c6fb0]" aria-hidden="true" />{tr("canalSec", lang)}</summary>
              <div className="space-y-4 mt-4">
                {toggle(cur.canal.enabled, (v) => setCanal({ enabled: v }), tr("haveCanal", lang))}
                {cur.canal.enabled && (
                  <>
                    <div><label className={label} htmlFor="ip-canal">{tr("canal", lang)}</label>
                      <select id="ip-canal" className={input} value={cur.canal.canalId} onChange={(e) => setCanal({ canalId: e.target.value })}>
                        <option value="">{tr("notListed", lang)}</option>
                        {canalOptions.map((c) => <option key={c.id} value={c.id}>{ur ? c.ur : c.en} · {c.group}</option>)}
                      </select></div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div><label className={label} htmlFor="ip-td">{tr("turnDate", lang)}</label>
                        <input id="ip-td" type="date" className={input} value={cur.canal.turnDate} onChange={(e) => setCanal({ turnDate: e.target.value })} /></div>
                      <div><label className={label} htmlFor="ip-tt">{tr("turnTime", lang)}</label>
                        <input id="ip-tt" type="time" className={input} value={cur.canal.turnTime} onChange={(e) => setCanal({ turnTime: e.target.value })} /></div>
                      <div><label className={label} htmlFor="ip-th">{tr("turnHours", lang)}</label>
                        <input id="ip-th" type="number" min="0" step="0.25" inputMode="decimal" className={input} value={cur.canal.turnHours} onChange={(e) => setCanal({ turnHours: e.target.value })} />
                        <div className="text-[13px] text-[#5d6b60] mt-1">{tr("turnHint", lang)}</div></div>
                      <div><span className={label}>{tr("cycle", lang)}</span>
                        <div className="flex gap-2">{[7, 8].map((n) => <button key={n} type="button" className={chip(Number(cur.canal.cycleDays) === n)} onClick={() => setCanal({ cycleDays: n })}>{n} {tr("days", lang)}</button>)}</div></div>
                    </div>
                    <div><label className={label} htmlFor="ip-cc">{tr("canalFlow", lang)}</label>
                      <input id="ip-cc" type="number" min="0" step="0.25" inputMode="decimal" className={input} value={cur.canal.cusec} onChange={(e) => setCanal({ cusec: e.target.value })} /></div>
                    <div><span className={label}>{tr("arrives", lang)}</span>
                      <div className="flex flex-wrap gap-2">{RELIAB.map(([k, v]) => <button key={k} type="button" className={chip(Number(cur.canal.reliability) === v)} onClick={() => setCanal({ reliability: v })}>{tr(k, lang)}</button>)}</div></div>
                    <details className="text-[15px]">
                      <summary className="cursor-pointer font-semibold text-[#1f6b2a]">{tr("ownClosure", lang)}</summary>
                      <div className="mt-2 space-y-2">
                        {(cur.canal.customClosures || []).map((c, i) => (
                          <div key={i} className="flex gap-2 items-center">
                            <input type="date" className={input} value={c.from} onChange={(e) => setCanal({ customClosures: cur.canal.customClosures.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)) })} aria-label="from" />
                            <input type="date" className={input} value={c.to} onChange={(e) => setCanal({ customClosures: cur.canal.customClosures.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)) })} aria-label="to" />
                            <button type="button" className={chip(false)} onClick={() => setCanal({ customClosures: cur.canal.customClosures.filter((_, j) => j !== i) })} aria-label={tr("remove", lang)}><Trash2 size={18} /></button>
                          </div>
                        ))}
                        <button type="button" className={chip(false)} onClick={() => setCanal({ customClosures: [...(cur.canal.customClosures || []), { from: todayStr(), to: todayStr() }] })}><Plus size={16} className="inline" aria-hidden="true" /> {ur ? "تاریخیں شامل کریں" : "Add dates"}</button>
                      </div>
                    </details>
                    <details className="text-[15px]">
                      <summary className="cursor-pointer font-semibold text-[#1f6b2a]">{tr("rotation", lang)}</summary>
                      <div className="mt-2 space-y-2">
                        {toggle(Boolean(cur.canal.rotation?.enabled), (v) => setCanal({ rotation: { ...cur.canal.rotation, enabled: v } }), tr("rotation", lang))}
                        {cur.canal.rotation?.enabled && (
                          <div className="flex flex-wrap items-center gap-2">
                            <input type="number" min="1" className={`${input} max-w-[80px]`} value={cur.canal.rotation.onDays} onChange={(e) => setCanal({ rotation: { ...cur.canal.rotation, onDays: Number(e.target.value) } })} aria-label={tr("runs", lang)} />
                            <span>{tr("days", lang)} {tr("runs", lang)},</span>
                            <input type="number" min="0" className={`${input} max-w-[80px]`} value={cur.canal.rotation.offDays} onChange={(e) => setCanal({ rotation: { ...cur.canal.rotation, offDays: Number(e.target.value) } })} aria-label={tr("shut", lang)} />
                            <span>{tr("days", lang)} {tr("shut", lang)}, {tr("from", lang)}</span>
                            <input type="date" className={`${input} max-w-[180px]`} value={cur.canal.rotation.startDate} onChange={(e) => setCanal({ rotation: { ...cur.canal.rotation, startDate: e.target.value } })} />
                          </div>
                        )}
                      </div>
                    </details>
                  </>
                )}
              </div>
            </details>

            <details open={!cur.id || undefined} className={card}>
              <summary className="cursor-pointer text-[18px] font-extrabold flex items-center gap-2"><Factory size={20} className="text-[#b07a00]" aria-hidden="true" />{tr("twSec", lang)}</summary>
              <div className="space-y-4 mt-4">
                {toggle(cur.tubewell.enabled, (v) => setTw({ enabled: v }), tr("haveTw", lang))}
                {cur.tubewell.enabled && (
                  <>
                    <div className="flex gap-2 items-center">
                      <input type="number" min="0" step="0.1" inputMode="decimal" className={input} value={cur.tubewell.cusec} onChange={(e) => setTw({ cusec: e.target.value })} aria-label={tr("cusec", lang)} />
                      <span className="shrink-0">{tr("cusec", lang)}</span>
                    </div>
                    <details className="text-[14px]">
                      <summary className="cursor-pointer text-[#1f6b2a] font-semibold">{tr("drum", lang)}</summary>
                      <div className="flex gap-2 mt-2 items-center">
                        <input type="number" className={`${input} max-w-[110px]`} value={drumS} placeholder="7" onChange={(e) => setDrumS(e.target.value)} aria-label={tr("sec", lang)} /><span>{tr("sec", lang)}</span>
                        {drumCusec && <button type="button" className={chip(false)} onClick={() => setTw({ cusec: drumCusec.toFixed(2) })}>= {fmt(drumCusec, 2)} {tr("cusec", lang)} ✓</button>}
                      </div>
                    </details>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div><label className={label} htmlFor="ip-mh">{tr("maxH", lang)}</label>
                        <input id="ip-mh" type="number" min="1" max="24" className={input} value={cur.tubewell.maxHoursPerDay} onChange={(e) => setTw({ maxHoursPerDay: e.target.value })} /></div>
                      <div><label className={label} htmlFor="ip-ch">{tr("costH", lang)}</label>
                        <input id="ip-ch" type="number" min="0" className={input} value={cur.tubewell.costPerHour} onChange={(e) => setTw({ costPerHour: e.target.value })} /></div>
                    </div>
                  </>
                )}
              </div>
            </details>

            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${chip(true)} inline-flex items-center gap-2 px-5`} onClick={onSave}><Save size={18} aria-hidden="true" />{tr("save", lang)}</button>
              {cur.id && <button type="button" className={`${chip(false)} inline-flex items-center gap-2`} onClick={onDelete}><Trash2 size={18} aria-hidden="true" />{tr("remove", lang)}</button>}
              {status && <span className="self-center text-[15px] font-semibold text-[#1f6b2a]" role="status">{status}</span>}
            </div>
          </section>

          {/* ================= plan ================= */}
          <section className="space-y-4 order-first lg:order-none">
            {err && <div className={`${card} text-[#7a1f10]`}>{err}</div>}
            {!plan && !err && <div className={card}>{cur.locId ? tr("loading", lang) : tr("pickPlace", lang)}</div>}
            {plan && <IrrigationPlanView plan={plan} planNoRain={planNoRain} ml={ml} lang={lang} cur={cur} place={place} onIcs={downloadIcs} />}
          </section>
        </div>
      </main>
    </>
  );
}
