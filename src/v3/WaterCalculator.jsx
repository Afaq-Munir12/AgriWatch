import { useEffect, useMemo, useState } from "react";
import Topbar from "../components/Topbar";
import { useLanguage } from "../i18n/LanguageContext";
import { v3 } from "./api";
import { CROPS, CROP_BY_ID, CROP_SOURCES, estimatedParts } from "./crops/cropTable";
import {
  ACRES_PER_KANAL, STAGE_NAMES, cusecFromDrum, fetchWeek, fieldPlan, totalDays,
} from "./crops/waterCalc";
import { Droplets, CloudRain, Sprout, AlertTriangle, Clock, Info, BookOpen } from "lucide-react";

const T = {
  title: { en: "Water calculator", ur: "پانی کا حساب" },
  sub: { en: "How much water your crop needs this week, and how long to run your tubewell", ur: "اس ہفتے فصل کو کتنا پانی چاہیے اور ٹیوب ویل کتنی دیر چلانا ہے" },
  crop: { en: "1. Your crop", ur: "1۔ آپ کی فصل" },
  sown: { en: "2. Sowing date", ur: "2۔ بوائی کی تاریخ" },
  size: { en: "3. Field size", ur: "3۔ رقبہ" },
  place: { en: "4. Where is the field?", ur: "4۔ کھیت کہاں ہے؟" },
  tw: { en: "5. Tubewell size", ur: "5۔ ٹیوب ویل کا سائز" },
  cusec: { en: "cusec", ur: "کیوسک" },
  drum: { en: "Don't know? Time how long it takes to fill a drum", ur: "معلوم نہیں؟ ڈرم بھرنے کا وقت نوٹ کریں" },
  litres: { en: "drum litres", ur: "ڈرم لیٹر" },
  seconds: { en: "seconds to fill", ur: "بھرنے کے سیکنڈ" },
  eff: { en: "Field efficiency (water that reaches the roots)", ur: "کھیت میں جڑوں تک پہنچنے والا پانی" },
  stage: { en: "Stage now", ur: "موجودہ مرحلہ" },
  day: { en: "day", ur: "دن" },
  toHarvest: { en: "days to harvest (about)", ur: "کٹائی میں تقریباً دن" },
  week: { en: "Next 7 days", ur: "اگلے 7 دن" },
  cropUse: { en: "Crop will use", ur: "فصل استعمال کرے گی" },
  rainHelp: { en: "Rain will give", ur: "بارش سے ملے گا" },
  give: { en: "You need to give", ur: "آپ کو دینا ہے" },
  run: { en: "Run your tubewell about", ur: "ٹیوب ویل تقریباً چلائیں" },
  hours: { en: "hours this week", ur: "گھنٹے اس ہفتے" },
  noTw: { en: "Enter tubewell size to see hours", ur: "گھنٹے دیکھنے کے لیے ٹیوب ویل کا سائز لکھیں" },
  rainAll: { en: "Rain should cover the crop this week. You can probably skip watering.", ur: "اس ہفتے بارش کافی ہونی چاہیے۔ شاید پانی دینے کی ضرورت نہ ہو۔" },
  critical: { en: "Important watering time", ur: "پانی کا اہم وقت" },
  critMsg: { en: "Don't miss water now, shortage at this stage hurts yield most.", ur: "اس وقت پانی نہ چھوڑیں، اس مرحلے پر کمی پیداوار کو سب سے زیادہ نقصان دیتی ہے۔" },
  notSown: { en: "This date is in the future. Showing nothing until the crop is sown.", ur: "یہ تاریخ آگے کی ہے۔ بوائی کے بعد حساب دکھایا جائے گا۔" },
  done: { en: "By this date the crop should be ready to harvest. No watering needed.", ur: "اس وقت تک فصل کٹائی کے لیے تیار ہونی چاہیے۔ پانی کی ضرورت نہیں۔" },
  loading: { en: "Getting this week's weather…", ur: "اس ہفتے کا موسم لایا جا رہا ہے…" },
  how: { en: "How this is worked out", ur: "یہ حساب کیسے ہوتا ہے" },
  estimate: { en: "Needs expert check", ur: "ماہر سے تصدیق درکار" },
  table: { en: "Crop table (all crops)", ur: "فصلوں کا جدول" },
};

const tr = (k, lang) => (T[k] ? T[k][lang] || T[k].en : k);
const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }) : "–");
const todayStr = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });

function defaultSowDate(crop) {
  if (crop.perennial) return todayStr();
  // middle of the typical window in the most recent season that has started
  const now = new Date();
  const [m1, m2] = crop.sow;
  const len = ((m2 - m1 + 12) % 12) + 1;
  const mid = ((m1 - 1 + Math.floor(len / 2)) % 12);
  let y = now.getFullYear();
  if (mid > now.getMonth()) y -= 1;
  return `${y}-${String(mid + 1).padStart(2, "0")}-15`;
}

function loadSaved() {
  try { return JSON.parse(localStorage.getItem("aw_water_calc") || "{}"); } catch { return {}; }
}

export default function WaterCalculator() {
  const { lang } = useLanguage();
  const ur = lang === "ur";
  const saved = useMemo(loadSaved, []);
  const [cropId, setCropId] = useState(saved.cropId || "wheat");
  const [sowDate, setSowDate] = useState(saved.sowDate || defaultSowDate(CROP_BY_ID[saved.cropId || "wheat"]));
  const [size, setSize] = useState(saved.size ?? 8);
  const [unit, setUnit] = useState(saved.unit || "acre");
  const [cusec, setCusec] = useState(saved.cusec ?? 1);
  const [drumL, setDrumL] = useState(200);
  const [drumS, setDrumS] = useState("");
  const [eff, setEff] = useState(saved.eff ?? 0.6);
  const [places, setPlaces] = useState([]);
  const [locId, setLocId] = useState(saved.locId || "");
  const [week, setWeek] = useState(null);
  const [err, setErr] = useState("");
  const [showTable, setShowTable] = useState(false);

  const crop = CROP_BY_ID[cropId];
  const acres = unit === "kanal" ? Number(size) * ACRES_PER_KANAL : Number(size);

  useEffect(() => {
    try { localStorage.setItem("aw_water_calc", JSON.stringify({ cropId, sowDate, size, unit, cusec, eff, locId })); } catch { /* storage off */ }
  }, [cropId, sowDate, size, unit, cusec, eff, locId]);

  // farmer's district areas; default to the saved forecast area
  useEffect(() => {
    const ac = new AbortController();
    v3("farmer", "directory", ac.signal).then((d) => {
      const items = (d.items || []).filter((r) => r.lat != null && r.lon != null);
      setPlaces(items);
      setLocId((cur) => (cur && items.some((r) => r.loc_id === cur)) ? cur : (d.default_loc_id || d.district_id || items[0]?.loc_id || ""));
    }).catch((e) => { if (e.name !== "AbortError") setErr(e.message); });
    return () => ac.abort();
  }, []);

  const place = places.find((p) => p.loc_id === locId);

  const plat = place?.lat, plon = place?.lon;
  useEffect(() => {
    if (plat == null || plon == null) return undefined;
    const ac = new AbortController();
    setWeek(null); setErr("");
    fetchWeek(plat, plon, ac.signal).then(setWeek).catch((e) => { if (e.name !== "AbortError") setErr(e.message); });
    return () => ac.abort();
  }, [plat, plon]);

  const drumCusec = cusecFromDrum(Number(drumL), Number(drumS));
  const plan = useMemo(() => (week && crop ? fieldPlan({ cropId, sowDate, acres, cusec: Number(cusec), efficiency: Number(eff), days: week.next }) : null),
    [week, cropId, sowDate, acres, cusec, eff, crop]);

  const stageKey = plan?.stage?.key;
  const inactive = stageKey === "notSown" || stageKey === "done";
  const est = estimatedParts(crop);

  const card = "bg-white rounded-2xl border border-[#dcdcd2] p-4 sm:p-5";
  const label = "block text-[15px] font-bold text-[#17251a] mb-2";
  const input = "w-full min-h-[48px] rounded-xl border border-[#cfd3c4] bg-white px-3 text-[16px]";
  const chip = (on) => `min-h-[44px] px-3 rounded-xl text-[15px] font-semibold border ${on ? "bg-[#0f3d1f] text-white border-[#0f3d1f]" : "bg-white text-[#17251a] border-[#cfd3c4]"}`;

  return (
    <>
      <Topbar title={tr("title", lang)} subtitle={tr("sub", lang)} />
      <main className="farmer-page p-4 sm:p-8" dir={ur ? "rtl" : "ltr"}>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] max-w-6xl">
          {/* ---------- inputs ---------- */}
          <section className={`${card} space-y-5`}>
            <div>
              <span className={label}>{tr("crop", lang)}</span>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {CROPS.map((c) => (
                  <button key={c.id} type="button" className={chip(c.id === cropId)}
                    onClick={() => { setCropId(c.id); setSowDate(defaultSowDate(c)); }}>
                    {ur ? c.ur : c.en}
                  </button>
                ))}
              </div>
            </div>

            {!crop.perennial && (
              <div>
                <label className={label} htmlFor="aw-sow">{tr("sown", lang)}</label>
                <input id="aw-sow" type="date" className={input} value={sowDate} max={todayStr()} onChange={(e) => setSowDate(e.target.value)} />
              </div>
            )}

            <div>
              <span className={label}>{tr("size", lang)}</span>
              <div className="flex gap-2">
                <input type="number" min="0" step="0.5" inputMode="decimal" className={input} value={size} onChange={(e) => setSize(e.target.value)} aria-label={tr("size", lang)} />
                <button type="button" className={chip(unit === "acre")} onClick={() => setUnit("acre")}>{ur ? "ایکڑ" : "acres"}</button>
                <button type="button" className={chip(unit === "kanal")} onClick={() => setUnit("kanal")}>{ur ? "کنال" : "kanal"}</button>
              </div>
            </div>

            <div>
              <label className={label} htmlFor="aw-place">{tr("place", lang)}</label>
              <select id="aw-place" className={input} value={locId} onChange={(e) => setLocId(e.target.value)}>
                {places.map((p) => <option key={p.loc_id} value={p.loc_id}>{p.name}{p.level === "district" ? (ur ? " (پورا ضلع)" : " (whole district)") : ""}</option>)}
              </select>
            </div>

            <div>
              <label className={label} htmlFor="aw-cusec">{tr("tw", lang)}</label>
              <div className="flex gap-2 items-center">
                <input id="aw-cusec" type="number" min="0" step="0.1" inputMode="decimal" className={input} value={cusec} onChange={(e) => setCusec(e.target.value)} />
                <span className="text-[15px] text-[#5d6b60] shrink-0">{tr("cusec", lang)}</span>
              </div>
              <details className="mt-2 text-[14px]">
                <summary className="cursor-pointer text-[#1f6b2a] font-semibold">{tr("drum", lang)}</summary>
                <div className="flex gap-2 mt-2 items-center flex-wrap">
                  <input type="number" className={`${input} max-w-[110px]`} value={drumL} onChange={(e) => setDrumL(e.target.value)} aria-label={tr("litres", lang)} />
                  <span>{tr("litres", lang)}</span>
                  <input type="number" className={`${input} max-w-[110px]`} value={drumS} onChange={(e) => setDrumS(e.target.value)} aria-label={tr("seconds", lang)} placeholder="7" />
                  <span>{tr("seconds", lang)}</span>
                  {drumCusec && (
                    <button type="button" className={chip(false)} onClick={() => setCusec(drumCusec.toFixed(2))}>
                      = {fmt(drumCusec, 2)} {tr("cusec", lang)} ✓
                    </button>
                  )}
                </div>
              </details>
            </div>

            <div>
              <label className={label} htmlFor="aw-eff">{tr("eff", lang)}: {Math.round(eff * 100)}%</label>
              <input id="aw-eff" type="range" min="0.4" max="0.9" step="0.05" value={eff} onChange={(e) => setEff(Number(e.target.value))} className="w-full" />
              <div className="flex justify-between text-[12px] text-[#5d6b60]"><span>{ur ? "کچا کھال، کھلا پانی" : "Unlined channel, flood"}</span><span>{ur ? "پکا کھال / ڈرپ" : "Lined channel / drip"}</span></div>
            </div>
          </section>

          {/* ---------- result ---------- */}
          <section className="space-y-4">
            {err && <div className={`${card} text-[#7a1f10]`}>{err}</div>}
            {!week && !err && <div className={card}>{tr("loading", lang)}</div>}

            {plan && (
              <>
                <div className={card}>
                  <div className="flex items-center gap-3">
                    <Sprout className="text-[#1f6b2a] aw2-sprout" size={32} aria-hidden="true" />
                    <div>
                      <div className="text-[13px] text-[#5d6b60]">{tr("stage", lang)}</div>
                      <div className="text-[22px] font-extrabold">{STAGE_NAMES[stageKey]?.[ur ? "ur" : "en"]}</div>
                      {!crop.perennial && plan.das >= 0 && stageKey !== "done" && (
                        <div className="text-[14px] text-[#5d6b60]">
                          {tr("day", lang)} {plan.das} / {totalDays(crop)} · {fmt(plan.daysToHarvest)} {tr("toHarvest", lang)}
                        </div>
                      )}
                    </div>
                  </div>
                  {plan.critical.length > 0 && !inactive && (
                    <div className="aw2-warn mt-4 rounded-xl bg-[#fff4d6] border-2 border-[#e0a106] p-3 flex gap-3">
                      <AlertTriangle className="text-[#b06f00] shrink-0" aria-hidden="true" />
                      <div>
                        <div className="font-bold text-[#4a3200]">{tr("critical", lang)}: {plan.critical.map((c) => (ur ? c.ur : c.en)).join(" · ")}</div>
                        <div className="text-[14px] text-[#4a3200]">{tr("critMsg", lang)}</div>
                      </div>
                    </div>
                  )}
                </div>

                {stageKey === "notSown" && <div className={card}>{tr("notSown", lang)}</div>}
                {stageKey === "done" && <div className={card}>{tr("done", lang)}</div>}

                {!inactive && (
                  <div className={card}>
                    <div className="text-[15px] font-bold mb-3">{tr("week", lang)} · {place?.name}</div>
                    <div className="aw2-tiles grid grid-cols-3 gap-2 text-center">
                      <div className="aw2-tile rounded-xl bg-[#f4f3ec] p-3"><Droplets className="mx-auto text-[#b07a00]" aria-hidden="true" /><div className="text-[12px] text-[#5d6b60]">{tr("cropUse", lang)}</div><div className="aw2-count text-[20px] font-extrabold">{fmt(plan.need.etc)} mm</div></div>
                      <div className="aw2-tile rounded-xl bg-[#eaf2fb] p-3"><CloudRain className="mx-auto text-[#2c6fb0]" aria-hidden="true" /><div className="text-[12px] text-[#5d6b60]">{tr("rainHelp", lang)}</div><div className="aw2-count text-[20px] font-extrabold">{fmt(plan.need.rainEff)} mm</div></div>
                      <div className="aw2-tile rounded-xl bg-[#e3efe3] p-3"><Droplets className="mx-auto text-[#1f6b2a]" aria-hidden="true" /><div className="text-[12px] text-[#5d6b60]">{tr("give", lang)}</div><div className="aw2-count text-[20px] font-extrabold">{fmt(plan.need.grossMm)} mm</div></div>
                    </div>

                    {plan.need.rainCoversAll ? (
                      <p className="mt-4 text-[17px] font-semibold text-[#1f6b2a]">{tr("rainAll", lang)}</p>
                    ) : (
                      <div className="aw2-hours mt-4 rounded-2xl bg-[#0f3d1f] text-white p-4 flex items-center gap-4">
                        <Clock size={40} aria-hidden="true" />
                        {plan.hours != null ? (
                          <div>
                            <div className="text-[14px] text-[#cfe6d2]">{tr("run", lang)}</div>
                            <div className="aw2-count text-[32px] font-extrabold leading-tight">{fmt(plan.hours, 1)} {tr("hours", lang)}</div>
                            <div className="text-[13px] text-[#cfe6d2]">{fmt(plan.need.m3)} m³ · {fmt(acres, 1)} {ur ? "ایکڑ" : "acres"} · {cusec} {tr("cusec", lang)}</div>
                          </div>
                        ) : <div>{tr("noTw", lang)}</div>}
                      </div>
                    )}
                    {crop.note && <p className="mt-3 text-[14px] text-[#5d6b60]">{ur ? crop.note.ur : crop.note.en}</p>}
                  </div>
                )}

                <details className={card}>
                  <summary className="cursor-pointer font-bold flex items-center gap-2"><Info size={18} aria-hidden="true" />{tr("how", lang)}</summary>
                  <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-[#3c4a3f]" dir="ltr">
                    <li>Crop water use = crop factor (Kc) × reference evapotranspiration (ET0), the FAO-56 method. Today's Kc for {crop.en}: <b>{fmt(plan.kcToday, 2)}</b>.</li>
                    <li>ET0 and rain for the next 7 days come from the Open-Meteo forecast at {place?.name} ({fmt(plan.need.et0, 1)} mm ET0, {fmt(plan.need.rainRaw, 1)} mm rain forecast).</li>
                    <li>Rain counts at 75% on days with 5 mm or more; lighter rain is ignored because it mostly evaporates.</li>
                    <li>Water given = need ÷ field efficiency ({Math.round(eff * 100)}%). 1 cusec running 1 hour ≈ 1 acre-inch (102 m³).</li>
                    <li>This does not track soil moisture, so it tells you how much water the crop will use this week, not the exact day to water. Follow your warabandi turn and the important stages above.</li>
                    {est.length > 0 && <li className="text-[#7a5200]"><b>{tr("estimate", lang)}:</b> {est.join(", ")} for {crop.en} are AgriWatch estimates, not from a published table.</li>}
                  </ul>
                  <p className="mt-3 text-[12px] text-[#5d6b60]" dir="ltr">Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a> (CC BY 4.0).</p>
                </details>
              </>
            )}
          </section>
        </div>

        {/* ---------- crop table ---------- */}
        <section className={`${card} mt-5 max-w-6xl`}>
          <button type="button" className="font-bold flex items-center gap-2" onClick={() => setShowTable((s) => !s)} aria-expanded={showTable}>
            <BookOpen size={18} aria-hidden="true" />{tr("table", lang)} {showTable ? "▲" : "▼"}
          </button>
          {showTable && (
            <div className="overflow-x-auto mt-3" dir="ltr">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="text-left border-b border-[#dcdcd2]">
                    <th className="py-2 pr-3">Crop</th><th className="pr-3">Sowing</th><th className="pr-3">Stages (days)</th>
                    <th className="pr-3">Kc ini / mid / end</th><th className="pr-3">Ky</th><th className="pr-3">Waterings</th><th className="pr-3">Important stages</th><th>Sources</th>
                  </tr>
                </thead>
                <tbody>
                  {CROPS.map((c) => {
                    const m = (n) => new Date(2000, n - 1, 1).toLocaleString("en", { month: "short" });
                    return (
                      <tr key={c.id} className="border-b border-[#eeeee6] align-top">
                        <td className="py-2 pr-3 font-semibold">{c.en}<div className="font-normal" dir="rtl">{c.ur}</div></td>
                        <td className="pr-3">{c.perennial ? "Orchard" : `${m(c.sow[0])}–${m(c.sow[1])}`}</td>
                        <td className="pr-3">{c.perennial ? "–" : `${c.stages.join(" / ")} = ${totalDays(c)}`}</td>
                        <td className="pr-3">{c.kc.join(" / ")}</td>
                        <td className="pr-3">{c.ky ?? "–"}</td>
                        <td className="pr-3">{c.irrigations || "–"}</td>
                        <td className="pr-3">{(c.critical || []).map((x) => x.en).join("; ") || "–"}</td>
                        <td>{[c.sowSrc, c.stagesSrc, c.kcSrc, c.kySrc, c.criticalSrc].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).map((s) => (
                          <span key={s} className={`inline-block mr-1 mb-1 px-1.5 rounded ${s === "ESTIMATE" ? "bg-[#fff4d6] text-[#7a5200]" : "bg-[#f4f3ec]"}`} title={CROP_SOURCES[s]}>{s}</span>
                        ))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <ol className="mt-3 space-y-1 text-[12px] text-[#5d6b60]">
                {Object.entries(CROP_SOURCES).map(([k, v]) => <li key={k}><b>{k}</b>: {v}</li>)}
              </ol>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
