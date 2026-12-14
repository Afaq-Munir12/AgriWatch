import { useMemo, useState } from "react";
import { chanceWords, say } from "./plain/plainForecast";
import {
  AlertTriangle, CalendarPlus, CheckCircle2, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun,
  Droplets, Factory, Info, Leaf, PiggyBank, Satellite, Snowflake, Sprout, Sun, ThermometerSun, Waves,
} from "lucide-react";
import { STAGE_NAMES } from "./crops/waterCalc";
import { CANAL_BY_ID, CANAL_SOURCES } from "./crops/canalCalendar";
import { SCHED_SOURCES, SOILS } from "./crops/scheduler";
import { adviseToday, weatherIcon } from "./crops/advice";
import "./irrigation.css";

const T = {
  today: { en: "Today", ur: "آج" }, tomorrow: { en: "Tomorrow", ur: "کل" },
  // verdicts
  v_enough: { en: "No need to water today", ur: "آج پانی دینے کی ضرورت نہیں" },
  v_enough_why: { en: "Your soil still holds enough water for the crop.", ur: "زمین میں فصل کے لیے ابھی کافی پانی موجود ہے۔" },
  v_rain: { en: "Don't water — rain is coming", ur: "پانی نہ دیں — بارش آ رہی ہے" },
  v_canal: { en: "Water today from the canal", ur: "آج نہر سے پانی دیں" },
  v_tw: { en: "Run your tubewell today", ur: "آج ٹیوب ویل چلائیں" },
  v_short: { en: "Your crop is short of water", ur: "فصل کو پانی کی کمی ہے" },
  v_short_why: { en: "No canal turn or tubewell can reach the field in time.", ur: "وقت پر نہ نہری باری ہے نہ ٹیوب ویل۔" },
  v_idle: { en: "No crop in the field on these dates", ur: "ان دنوں کھیت میں فصل نہیں" },
  saveMoney: { en: "You save water, diesel or electricity.", ur: "آپ کا پانی، ڈیزل یا بجلی بچتی ہے۔" },
  nextWater: { en: "Next watering", ur: "اگلا پانی" },
  noneSoon: { en: "None needed in the next 14 days", ur: "اگلے 14 دن ضرورت نہیں" },
  skipTurn: { en: "You can skip, share or swap today's canal turn.", ur: "آج کی نہری باری چھوڑ، بانٹ یا بدل سکتے ہیں۔" },
  ics: { en: "Add reminders to phone", ur: "فون میں یاد دہانی" },
  // tank
  tank: { en: "Water in the soil", ur: "زمین میں پانی" },
  tankLine: { en: "water at this line", ur: "اس لکیر پر پانی دیں" },
  in7: { en: "in 7 days, following this plan", ur: "7 دن بعد، اس منصوبے کے ساتھ" },
  full: { en: "Full", ur: "بھرا" }, empty: { en: "Dry", ur: "خشک" },
  // weather
  weather: { en: "Weather this week", ur: "اس ہفتے کا موسم" },
  // plan
  plan: { en: "Your 14-day plan", ur: "آپ کا 14 دن کا منصوبہ" },
  tapDay: { en: "Tap a day to see details", ur: "تفصیل کے لیے دن پر ٹیپ کریں" },
  outlook: { en: "outlook", ur: "اندازہ" },
  ok: { en: "Enough water", ur: "پانی کافی" }, watch: { en: "Drying", ur: "خشک ہو رہی" }, stress: { en: "Too dry", ur: "بہت خشک" },
  keyStage: { en: "Key stage: don't let it dry", ur: "اہم مرحلہ: خشک نہ ہونے دیں" },
  // saved
  savedTitle: { en: "Water saved by the rain forecast", ur: "بارش کی پیشگوئی سے پانی کی بچت" },
  // alerts
  a_heavy: { en: "Heavy rain", ur: "تیز بارش" },
  a_heavy_do: { en: "Don't irrigate the day before. Keep the field outlet open so water doesn't stand.", ur: "ایک دن پہلے پانی نہ دیں۔ کھیت کا نکاس کھلا رکھیں تاکہ پانی کھڑا نہ ہو۔" },
  a_frost: { en: "Frost risk", ur: "کورے کا خطرہ" },
  a_frost_do: { en: "A light irrigation the day before helps protect the crop from frost.", ur: "ایک دن پہلے ہلکا پانی فصل کو کورے سے بچانے میں مدد دیتا ہے۔" },
  a_heat: { en: "Very hot days", ur: "بہت گرم دن" },
  a_heat_do: { en: "Water early morning or evening and don't miss your turn.", ur: "صبح سویرے یا شام کو پانی دیں اور باری نہ چھوڑیں۔" },
  a_closure: { en: "Canal closing", ur: "نہر بند ہو رہی ہے" },
  a_drought: { en: "Dry month ahead — save water", ur: "خشک مہینہ آ رہا ہے — پانی بچائیں" },
  a_drought_do: { en: "AgriWatch's forecast says drought is likely next month. The plan doesn't count on far-off rain. Use the tips below.", ur: "AgriWatch کی پیشگوئی کے مطابق اگلے مہینے خشک سالی کا امکان ہے۔ منصوبہ دور کی بارش پر بھروسہ نہیں کرتا۔ نیچے دی گئی تجاویز پر عمل کریں۔" },
  // tips
  tips: { en: "Ways to save water", ur: "پانی بچانے کے طریقے" },
  tip1: { en: "Water early morning or at night: less is lost to sun and wind.", ur: "صبح سویرے یا رات کو پانی دیں: دھوپ اور ہوا سے کم ضائع ہوتا ہے۔" },
  tip2: { en: "Fix leaks and breaks in your khaal before your turn.", ur: "باری سے پہلے کھال کے رساؤ اور شگاف ٹھیک کریں۔" },
  tip3: { en: "Level the field (laser levelling) so water spreads evenly.", ur: "کھیت ہموار کریں (لیزر لیولنگ) تاکہ پانی برابر پھیلے۔" },
  tip4: { en: "Don't flood deeper than about 3 inches; more just goes below the roots.", ur: "تقریباً 3 انچ سے زیادہ پانی نہ کھڑا کریں؛ زیادہ پانی جڑوں سے نیچے چلا جاتا ہے۔" },
  tip5: { en: "Sow on beds or ridges where you can (cotton, maize, wheat): it uses less water.", ur: "جہاں ممکن ہو کھیلیوں یا وٹوں پر بوائی کریں (کپاس، مکئی، گندم): کم پانی لگتا ہے۔" },
  tip6: { en: "If water is short, give it first to the key growth stages shown in the plan.", ur: "پانی کم ہو تو پہلے منصوبے میں دکھائے گئے اہم مراحل کو دیں۔" },
  // models
  models: { en: "What AgriWatch checked for you", ur: "AgriWatch نے آپ کے لیے کیا دیکھا" },
  totals: { en: "In these 14 days", ur: "ان 14 دنوں میں" },
  canalH: { en: "canal hours", ur: "نہری گھنٹے" }, twH: { en: "tubewell hours", ur: "ٹیوب ویل گھنٹے" },
  costT: { en: "tubewell cost", ur: "ٹیوب ویل خرچ" }, dryDays: { en: "days too dry", ur: "دن بہت خشک" },
  how: { en: "How this plan is made", ur: "یہ منصوبہ کیسے بنتا ہے" },
  expected: { en: "expected (last season's official dates, not announced yet)", ur: "متوقع (پچھلے سال کی سرکاری تاریخیں)" },
  official: { en: "official", ur: "سرکاری" }, yours: { en: "your dates", ur: "آپ کی تاریخیں" },
};
const LEVEL_UR = { mild: "ہلکی", moderate: "درمیانی", severe: "شدید", extreme: "انتہائی", normal: "معمول", wet: "گیلا", low: "کم", medium: "درمیانہ", high: "زیادہ" };
const lvl = (v, ur) => (ur ? LEVEL_UR[v] || v : v);
const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }) : "–");
const hm = (h, ur) => {
  const H = Math.floor(h + 1e-9), M = Math.round((h - H) * 60 / 5) * 5;
  const mm = M === 60 ? 0 : M, HH = M === 60 ? H + 1 : H;
  return ur ? `${HH} گھنٹے${mm ? ` ${mm} منٹ` : ""}` : `${HH} h${mm ? ` ${mm} min` : ""}`;
};
const dayShort = (s, ur) => new Date(`${s}T12:00:00`).toLocaleDateString(ur ? "ur-PK" : "en-GB", { weekday: "short" });
const dayNum = (s, ur) => new Date(`${s}T12:00:00`).toLocaleDateString(ur ? "ur-PK" : "en-GB", { day: "numeric", month: "short" });
const dayLabel = (s, ur) => new Date(`${s}T12:00:00`).toLocaleDateString(ur ? "ur-PK" : "en-GB", { weekday: "long", day: "numeric", month: "short" });

const W_ICON = { sun: Sun, partly: CloudSun, cloud: Cloud, rain: CloudRain, storm: CloudLightning, fog: CloudFog, snow: Snowflake };

export default function IrrigationPlanView({ plan, planNoRain, ml, lang, cur, place, onIcs }) {
  const ur = lang === "ur";
  const t = (k) => (T[k] ? T[k][lang] || T[k].en : k);
  const [sel, setSel] = useState(0);
  const adv = useMemo(() => adviseToday(plan, { ml: ml || {}, planNoRain, costPerHour: cur.tubewell.costPerHour }), [plan, planNoRain, ml, cur.tubewell.costPerHour]);
  if (!adv) return null;
  const { verdict, next } = adv;
  const when = (d) => (d.i === 0 ? t("today") : d.i === 1 ? t("tomorrow") : dayLabel(d.date, ur));

  const actionText = (a) => {
    if (a.type === "canal") return a.full
      ? (ur ? `پوری نہری باری لیں (${hm(a.turnHours, ur)})${a.beforeClosure ? " — بندش سے پہلے آخری باری" : ""}` : `Take your full canal turn (${hm(a.turnHours, ur)})${a.beforeClosure ? " — last turn before closure" : ""}`)
      : (ur ? `نہری باری میں سے ${hm(a.hours, ur)} استعمال کریں (کل ${hm(a.turnHours, ur)})` : `Use ${hm(a.hours, ur)} of your ${hm(a.turnHours, ur)} canal turn`);
    if (a.type === "tubewell") return ur ? `ٹیوب ویل ${hm(a.hours, ur)} چلائیں` : `Run tubewell ${hm(a.hours, ur)}`;
    if (a.type === "canal-skip") return a.reason === "rain"
      ? (ur ? "نہری باری کی ضرورت نہیں — بارش کافی ہوگی" : "Canal turn not needed — rain will do it")
      : (ur ? "نہری باری کی ضرورت نہیں — زمین نم ہے" : "Canal turn not needed — soil is moist");
    if (a.type === "canal-closed") return a.why === "rotation" ? (ur ? "نہری باری نہیں (روٹیشن)" : "No canal turn (rotation)") : (ur ? "نہری باری نہیں (نہر بند)" : "No canal turn (canal closed)");
    if (a.type === "wait-canal") return ur ? "کل کی نہری باری کا انتظار کریں" : "Wait for tomorrow's canal turn";
    if (a.type === "no-water") return ur ? "پانی کی کمی — کوئی ذریعہ نہیں" : "Short of water — no source";
    return "";
  };

  // ---------- verdict hero ----------
  const HERO = {
    enough: { tone: "green", Icon: CheckCircle2, title: t("v_enough"), why: `${t("v_enough_why")} ${t("saveMoney")}` },
    "rain-coming": {
      tone: "sky", Icon: CloudRain, title: t("v_rain"),
      why: verdict.rainDay ? (ur
        ? `${when(verdict.rainDay)} تقریباً ${fmt(verdict.rainDay.rain)} ملی میٹر بارش متوقع${verdict.rainDay.rainProb != null ? ` (${verdict.rainDay.rainProb}% امکان)` : ""}۔ ${t("saveMoney")}`
        : `About ${fmt(verdict.rainDay.rain)} mm of rain expected ${verdict.rainDay.i === 1 ? "tomorrow" : `on ${dayLabel(verdict.rainDay.date, ur)}`}${verdict.rainDay.rainProb != null ? ` (${verdict.rainDay.rainProb}% chance)` : ""}. ${t("saveMoney")}`) : "",
    },
    "water-canal": { tone: "blue", Icon: Waves, title: t("v_canal"), why: verdict.action ? `${actionText(verdict.action)} · ${verdict.action.start}` : "" },
    "water-tw": { tone: "amber", Icon: Factory, title: t("v_tw"), why: verdict.action ? actionText(verdict.action) : "" },
    short: { tone: "red", Icon: AlertTriangle, title: t("v_short"), why: t("v_short_why") },
    idle: { tone: "grey", Icon: Leaf, title: t("v_idle"), why: "" },
  }[verdict.kind];
  const nextLine = next && next.day.i > 0
    ? `${t("nextWater")}: ${when(next.day)}${next.action.type === "canal" ? ` · ${next.action.start}` : ""} — ${actionText(next.action)}`
    : !next ? `${t("nextWater")}: ${t("noneSoon")}` : "";

  const selDay = plan.days[sel];
  const stageKey = plan.days[0].stage;
  const week = plan.days.slice(0, 7);

  return (
    <div className="space-y-4 iw-root">
      {/* ---------------- 1. today's answer ---------------- */}
      <section className={`iw-hero iw-${HERO.tone}`} aria-live="polite">
        <div className="iw-hero-top">
          <span className="iw-hero-icon"><HERO.Icon size={40} aria-hidden="true" /></span>
          <div>
            <div className="iw-hero-kicker">{t("today")} · {STAGE_NAMES[stageKey]?.[ur ? "ur" : "en"] || ""}</div>
            <h2 className="iw-hero-title">{HERO.title}</h2>
          </div>
        </div>
        {HERO.why && <p className="iw-hero-why">{HERO.why}</p>}
        {adv.skipToday && verdict.kind !== "water-canal" && <p className="iw-hero-why">{t("skipTurn")}</p>}
        {adv.crit && verdict.kind !== "idle" && <p className="iw-hero-why"><b>⚑ {t("keyStage")}</b> ({adv.crit.map((c) => (ur ? c.ur : c.en)).join(", ")})</p>}
        {nextLine && <div className="iw-next">{nextLine}</div>}
        <button type="button" onClick={onIcs} className="iw-btn"><CalendarPlus size={18} aria-hidden="true" />{t("ics")}</button>
      </section>

      {/* ---------------- 2. alerts ---------------- */}
      {adv.alerts.map((a) => {
        if (a.kind === "heavyRain") return <Alert key="h" Icon={CloudLightning} tone="sky" title={`${t("a_heavy")}: ${when(a.day)} · ${fmt(a.day.rain)} mm`} body={t("a_heavy_do")} />;
        if (a.kind === "frost") return <Alert key="f" Icon={Snowflake} tone="sky" title={`${t("a_frost")}: ${when(a.day)} · ${fmt(a.day.tmin)}°C`} body={t("a_frost_do")} />;
        if (a.kind === "heat") return <Alert key="t" Icon={ThermometerSun} tone="amber" title={`${t("a_heat")}: ${when(a.day)} · ${fmt(a.day.tmax)}°C`} body={t("a_heat_do")} />;
        if (a.kind === "drought") return <Alert key="d" Icon={Droplets} tone="amber" title={`${t("a_drought")}${a.p != null ? ` (${fmt(a.p * 100)}%)` : ""}`} body={t("a_drought_do")} />;
        if (a.kind === "closure") {
          const n = a.note;
          const est = n.netNeedMm == null ? "" : n.netNeedMm < 1
            ? (ur ? "اگر بندش سے پہلے کھیت بھرا ہو تو اضافی پانی کی ضرورت نہیں۔" : "If the field is full before it closes, it should last without extra water.")
            : n.closureTubeHours != null
              ? (ur ? `بندش کے دوران تقریباً ${hm(n.closureTubeHours, ur)} ٹیوب ویل${cur.tubewell.costPerHour ? ` (تقریباً Rs ${fmt(n.closureTubeHours * Number(cur.tubewell.costPerHour))})` : ""}۔` : `Plan about ${hm(n.closureTubeHours, ur)} of tubewell during the closure${cur.tubewell.costPerHour ? ` (about Rs ${fmt(n.closureTubeHours * Number(cur.tubewell.costPerHour))})` : ""}.`)
              : (ur ? `بندش کے دوران تقریباً ${fmt(n.netNeedMm)} ملی میٹر پانی کی کمی ہوگی۔` : `The crop will be about ${fmt(n.netNeedMm)} mm short during the closure without a tubewell.`);
          const src = CANAL_SOURCES[n.closure.src] || "";
          return (
            <Alert key="c" Icon={Waves} tone="amber"
              title={`${t("a_closure")}: ${dayNum(n.closure.from, ur)} – ${dayNum(n.closure.to, ur)} (${n.length} ${ur ? "دن" : "days"})${n.startsIn > 0 ? (ur ? ` · ${n.startsIn} دن بعد` : ` · in ${n.startsIn} days`) : ""}`}
              body={<>{ur ? "بندش سے پہلے آخری باری پوری لیں۔ " : "Take your full turn before it starts. "}{est} <span className="iw-muted">({t(n.closure.kind)}{n.closure.kind !== "yours" && src ? <> · <a href={src.split(" ").pop()} target="_blank" rel="noreferrer">{n.closure.src}</a></> : null})</span></>} />
          );
        }
        return null;
      })}

      {/* ---------------- 3. saved + tank ---------------- */}
      <div className="grid sm:grid-cols-2 gap-4">
        <section className="iw-card">
          <div className="iw-card-title"><Droplets size={18} aria-hidden="true" />{t("tank")}</div>
          <div className="iw-tank-row">
            <Tank fill={adv.tank.now} line={adv.tank.line} label={t("today")} />
            <Tank fill={adv.tank.week} line={adv.tank.line} label={t("in7")} small />
          </div>
          <div className="iw-muted text-[13px] mt-2">— — {t("tankLine")}</div>
        </section>
        <section className={`iw-card ${adv.saved ? "iw-saved" : ""}`}>
          <div className="iw-card-title"><PiggyBank size={18} aria-hidden="true" />{t("savedTitle")}</div>
          {adv.saved ? (
            <>
              <div className="iw-big">{adv.saved.tube >= 0.25 ? hm(adv.saved.tube, ur) : hm(adv.saved.canal, ur)}</div>
              <div className="text-[14px]">
                {adv.saved.tube >= 0.25
                  ? (ur ? `کم ٹیوب ویل${adv.saved.cost ? ` · Rs ${fmt(adv.saved.cost)} کی بچت` : ""} · ${fmt(adv.saved.m3)} m³ زیر زمین پانی بچا` : `less tubewell${adv.saved.cost ? ` · Rs ${fmt(adv.saved.cost)} saved` : ""} · ${fmt(adv.saved.m3)} m³ of groundwater kept`)
                  : (ur ? "کم نہری پانی — یہ وقت کسی ہمسائے کو دے سکتے ہیں" : "less canal water — time you can share with a neighbour")}
                {adv.saved.tube >= 0.25 && adv.saved.canal >= 0.25 ? (ur ? ` · اور ${hm(adv.saved.canal, ur)} نہری` : ` · plus ${hm(adv.saved.canal, ur)} canal`) : ""}
              </div>
            </>
          ) : (
            <p className="text-[14px] iw-muted">{ur ? "ان 14 دنوں میں بارش سے پانی کی بچت متوقع نہیں۔ بارش کی پیشگوئی آتے ہی منصوبہ خود بدل جائے گا۔" : "No rain is expected to save water in these 14 days. The plan changes by itself when rain is forecast."}</p>
          )}
        </section>
      </div>

      {/* ---------------- 4. weather strip ---------------- */}
      <section className="iw-card">
        <div className="iw-card-title"><CloudSun size={18} aria-hidden="true" />{t("weather")} · {place?.name}</div>
        <div className="iw-weather">
          {week.map((d) => {
            const Icon = W_ICON[weatherIcon(d.code, d.rain)] || Sun;
            const wet = d.rain >= 1;
            return (
              <div key={d.date} className={`iw-wday ${wet ? "is-wet" : ""}`}>
                <div className="iw-wname">{d.i === 0 ? t("today") : dayShort(d.date, ur)}</div>
                <Icon size={28} className="iw-wicon" aria-hidden="true" />
                <div className="iw-wtemp">{d.tmax != null ? `${Math.round(d.tmax)}°` : "–"}<span>{d.tmin != null ? ` ${Math.round(d.tmin)}°` : ""}</span></div>
                <div className="iw-wrain">{wet ? `${fmt(d.rain)} mm` : <span className="iw-muted">0</span>}</div>
                {d.rainProb != null && <div className="iw-wprob">{d.rainProb}%</div>}
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------------- 5. 14-day plan ---------------- */}
      <section className="iw-card">
        <div className="iw-card-title"><Sprout size={18} aria-hidden="true" />{t("plan")}</div>
        <div className="flex flex-wrap gap-3 text-[12px] iw-muted mb-2">
          {["ok", "watch", "stress"].map((k) => <span key={k} className="inline-flex items-center gap-1"><span className={`iw-dot s-${k}`} />{t(k)}</span>)}
          <span>· {t("tapDay")}</span>
        </div>
        <div className="iw-days">
          {plan.days.map((d) => {
            const a = d.actions.find((x) => x.type === "canal" || x.type === "tubewell") || d.actions.find((x) => x.type === "no-water");
            const skip = d.actions.find((x) => x.type === "canal-skip");
            const closed = d.actions.find((x) => x.type === "canal-closed");
            const Icon = a?.type === "canal" ? Waves : a?.type === "tubewell" ? Factory : a?.type === "no-water" ? AlertTriangle : d.rain >= 5 ? CloudRain : skip ? CheckCircle2 : null;
            const short = a?.type === "canal" ? (ur ? `نہر ${fmt(a.hours, 1)}گ` : `Canal ${fmt(a.hours, 1)}h`)
              : a?.type === "tubewell" ? (ur ? `ٹیوب ویل ${fmt(a.hours, 1)}گ` : `Tubewell ${fmt(a.hours, 1)}h`)
              : a?.type === "no-water" ? (ur ? "کمی" : "Short")
              : d.rain >= 5 ? `${fmt(d.rain)} mm`
              : skip ? (ur ? "باری چھوڑیں" : "Skip turn")
              : closed ? (ur ? "نہر بند" : "Canal shut") : "";
            return (
              <button key={d.date} type="button" onClick={() => setSel(d.i)} aria-pressed={sel === d.i}
                className={`iw-day s-${d.status} ${a ? `a-${a.type}` : ""} ${sel === d.i ? "is-sel" : ""} ${!d.forecastDay ? "is-outlook" : ""}`}>
                <span className="iw-dname">{d.i === 0 ? t("today") : dayShort(d.date, ur)}</span>
                <span className="iw-dnum">{new Date(`${d.date}T12:00:00`).getDate()}</span>
                <span className="iw-dicon">{Icon ? <Icon size={20} aria-hidden="true" /> : <span className="iw-bar" style={{ "--fill": d.fill }} />}</span>
                <span className="iw-dtext">{short || " "}</span>
                {d.critical.length > 0 && d.active && <span className="iw-flag" title={t("keyStage")}>⚑</span>}
              </button>
            );
          })}
        </div>
        {selDay && (
          <div className="iw-detail">
            <div className="font-bold text-[16px]">{dayLabel(selDay.date, ur)}{!selDay.forecastDay ? ` · ${t("outlook")}` : ""}</div>
            <div className="text-[14px] mt-1">
              {t("tank")}: <b>{fmt(selDay.fill * 100)}%</b> ({t(selDay.status === "idle" ? "ok" : selDay.status)}) ·
              {" "}{ur ? "فصل کا استعمال" : "crop uses"} {fmt(selDay.etc, 1)} mm · {ur ? "بارش" : "rain"} {fmt(selDay.rain, 1)} mm
              {selDay.tmax != null ? ` · ${Math.round(selDay.tmax)}° / ${Math.round(selDay.tmin)}°C` : ""}
            </div>
            <ul className="mt-2 space-y-1">
              {selDay.actions.length === 0 && <li className="text-[15px]">{ur ? "کچھ کرنے کی ضرورت نہیں۔" : "Nothing to do."}</li>}
              {selDay.actions.map((a, j) => <li key={j} className={`iw-act a-${a.type}`}>{a.type === "canal" ? `${a.start} · ` : ""}{actionText(a)}</li>)}
            </ul>
            {selDay.critical.length > 0 && selDay.active && <div className="text-[14px] mt-2"><b>⚑ {t("keyStage")}:</b> {selDay.critical.map((c) => (ur ? c.ur : c.en)).join(", ")}</div>}
          </div>
        )}
        <div className="iw-totals">
          <div><b>{fmt(plan.totals.canalHoursUsed, 1)}</b><span>{t("canalH")}</span></div>
          <div><b>{fmt(plan.totals.tubeHours, 1)}</b><span>{t("twH")}</span></div>
          <div><b>{plan.totals.cost ? `Rs ${fmt(plan.totals.cost)}` : "–"}</b><span>{t("costT")}</span></div>
          <div className={plan.totals.stressDays ? "is-bad" : ""}><b>{plan.totals.stressDays}</b><span>{t("dryDays")}</span></div>
        </div>
      </section>

      {/* ---------------- 6. models ---------------- */}
      <section className="iw-card">
        <div className="iw-card-title"><Satellite size={18} aria-hidden="true" />{t("models")}</div>
        <div className="iw-signals">
          <Signal Icon={CloudDrizzle} tone={ml?.droughtWarning ? "amber" : "green"}
            title={ur ? "اگلے مہینے کی بارش" : "Next month's rain"}
            value={ml == null ? "…" : ml.droughtWarning ? (ur ? "خشک سالی کا امکان" : "Drought likely") : (ur ? "معمول کے قریب" : "No drought warning")}
            note={ml?.pDrought != null ? say(chanceWords(ml.pDrought), ur ? "ur" : "en") : ""}
            effect={ml?.droughtWarning ? (ur ? "7 دن بعد بارش نہیں گنی" : "Rain after day 7 not counted") : (ur ? "7 دن بعد بارش آدھی گنی" : "Rain after day 7 counted at half")} />
          <Signal Icon={Droplets} tone={["moderate", "severe", "extreme"].includes(ml?.observed) ? "amber" : "green"}
            title={ur ? "ابھی خشک سالی (سیٹلائٹ بارش)" : "Drought now (satellite rain)"}
            value={ml == null ? "…" : ml.observed ? lvl(ml.observed, ur) : (ur ? "دستیاب نہیں" : "Not available")}
            effect={["moderate", "severe", "extreme"].includes(ml?.observed) ? (ur ? "پانی تھوڑا پہلے" : "Water a little earlier") : (ur ? "کوئی تبدیلی نہیں" : "No change")} />
          <Signal Icon={Sprout} tone={ml?.stressRisk === "high" ? "red" : ml?.stressRisk === "medium" ? "amber" : "green"}
            title={ur ? "فصل پر دباؤ کا خطرہ" : "Risk of crop stress"}
            value={ml == null ? "…" : ml.stressRisk ? lvl(ml.stressRisk, ur) : (ur ? "دستیاب نہیں" : "Not available")}
            note={ml?.pStress != null ? say(chanceWords(ml.pStress), ur ? "ur" : "en") : ""}
            effect={ml?.stressRisk === "high" ? (ur ? "پانی پہلے — اپنا کھیت بھی دیکھیں" : "Water earlier — check your field too") : (ur ? "کوئی تبدیلی نہیں" : "No change")} />
        </div>
      </section>

      {/* ---------------- 7. save-water tips ---------------- */}
      <details className="iw-card" open={adv.saveMode || undefined}>
        <summary className="iw-card-title cursor-pointer"><Leaf size={18} aria-hidden="true" />{t("tips")}</summary>
        <ul className="iw-tips">
          {["tip1", "tip2", "tip3", "tip4", "tip5", "tip6"].map((k) => <li key={k}>{t(k)}</li>)}
        </ul>
      </details>

      {/* ---------------- 8. how ---------------- */}
      <details className="iw-card">
        <summary className="iw-card-title cursor-pointer"><Info size={18} aria-hidden="true" />{t("how")}</summary>
        <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-[#3c4a3f]" dir="ltr">
          <li>Each day the crop uses Kc × ET0 (FAO-56). Rain counts at 75% on days with 5 mm or more. Weather: Open-Meteo 14-day forecast{cur.fieldPoint ? " at your marked field" : ` at ${place?.name}`}; days 8–14 are an outlook.</li>
          <li>The plan tracks the water left in the root zone (FAO-56 chapter 8). The soil holds {(SOILS[cur.soil] || SOILS.loam).taw} mm per metre ({cur.soil}); roots deepen as the crop grows. The crop is watered before it uses more than the safe share of that water, sooner in key stages.</li>
          <li>Rain first, canal second, tubewell last. A canal turn is taken only if the soil would get too dry before the next turn the canal can deliver; room is left for rain expected in the next two days. "Water saved" compares this plan with the same plan if no rain were forecast.</li>
          <li>{cur.lastWatered ? `Start: field full on ${cur.lastWatered}, replayed with real weather to today.` : "Start: last watering unknown, so half the safe allowance is assumed used (more if the area is in drought)."}</li>
          <li>Frost (≤{2}°C), heat (≥{40}°C) and heavy-rain (≥{25} mm) alerts come from the same forecast. Canal closures: official Punjab and Sindh schedules; next season repeats last season, marked "expected", until announced.</li>
          <li>Limits: one soil layer, no groundwater rise, canal flow is your estimate. AgriWatch's drought and crop-stress forecasts are for the area, not your exact field.</li>
        </ul>
        <ol className="mt-3 space-y-1 text-[12px] iw-muted" dir="ltr">
          {Object.entries(SCHED_SOURCES).map(([k, v]) => <li key={k}><b>{k}</b>: {v}</li>)}
          {Object.entries(CANAL_SOURCES).map(([k, v]) => <li key={k}><b>{k}</b>: {v}</li>)}
          <li>Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a> (CC BY 4.0).</li>
        </ol>
        {cur.canal.enabled && cur.canal.canalId && (
          <p className="mt-2 text-[12px] iw-muted" dir="ltr">{CANAL_BY_ID[cur.canal.canalId]?.en}: closures used — {plan.closures.map((c) => `${c.from} → ${c.to} (${c.kind})`).join("; ") || "none in the next 60 days"}.</p>
        )}
      </details>
    </div>
  );
}

function Alert({ Icon, tone, title, body }) {
  return (
    <section className={`iw-alert iw-${tone}`}>
      <Icon size={26} className="shrink-0" aria-hidden="true" />
      <div><div className="iw-alert-title">{title}</div><div className="iw-alert-body">{body}</div></div>
    </section>
  );
}

function Signal({ Icon, tone, title, value, note, effect }) {
  return (
    <div className={`iw-signal iw-${tone}`}>
      <Icon size={22} aria-hidden="true" />
      <div className="iw-signal-title">{title}</div>
      <div className="iw-signal-value">{value}{note ? <span> · {note}</span> : null}</div>
      <div className="iw-signal-effect">→ {effect}</div>
    </div>
  );
}

function Tank({ fill, line, label, small }) {
  const pct = Math.max(0, Math.min(1, fill));
  const status = pct >= line + 0.1 ? "ok" : pct >= line ? "watch" : "stress";
  return (
    <div className={`iw-tank ${small ? "is-small" : ""}`}>
      <div className="iw-tank-body" role="img" aria-label={`${label}: ${Math.round(pct * 100)}%`}>
        <div className={`iw-tank-water s-${status}`} style={{ height: `${pct * 100}%` }}><span className="iw-wave" /></div>
        <div className="iw-tank-line" style={{ bottom: `${line * 100}%` }} />
        <div className="iw-tank-pct">{Math.round(pct * 100)}%</div>
      </div>
      <div className="iw-tank-label">{label}</div>
    </div>
  );
}
