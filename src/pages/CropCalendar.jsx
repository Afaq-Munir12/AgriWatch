import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  CalendarDays, ChevronDown, CloudRain, CloudSun, Droplets, Info, Leaf, MapPin, Search, Snowflake, Sprout, Star, Sun, Thermometer, Wheat,
} from "lucide-react";
import Topbar from "../components/Topbar";
import { useLanguage } from "../i18n/LanguageContext";
import { useCurrentProfile } from "../supabase/useCurrentProfile";
import { useSupabaseAuth } from "../supabase/useSupabaseAuth";
import { getMyFields } from "../services/farmerFieldService";
import { CROPS, CROP_GROUPS, CROP_BY_ID, findCrop } from "../v3/crops/cropTable";
import {
  ACTIVITY, CAL_SOURCES, MONTH_SHORT, REGIONS, cropCalendar, halfOf, regionOfProvince, winLabel,
} from "../v3/crops/calendarData";
import { cropStatus, STATUS_TEXT } from "../v3/crops/calendarStatus";
import { modeledLocations, v3 } from "../v3/api";
import { fetchDistrictWeather } from "../lib/weather";
import { nextMonthRain, say, TONE } from "../v3/plain/plainForecast";
import "../styles/crop-calendar.css";

const norm = (s) => String(s || "").toLowerCase().replace(/\s+district$/i, "").replace(/[^a-z]/g, "");
const STARTS = ["nursery", "sow", "plant", "transplant"];

/* ---------- 12-month strip: top row = sowing / planting, bottom row = harvest ---------- */
function YearStrip({ cal, today, lang }) {
  const cells = (wins) => Array.from({ length: 24 }, (_, i) => wins.some((w) => (w.from <= w.to ? i + 1 >= w.from && i + 1 <= w.to : i + 1 >= w.from || i + 1 <= w.to)));
  const nursery = cells(cal.nursery || []);
  const sow = cells([...(cal.sow || []), ...(cal.plant || []), ...(cal.transplant || [])]);
  const harvest = cells(cal.harvest || []);
  return (
    <div className="cc-strip" aria-hidden="true">
      <div className="cc-strip-row">{sow.map((on, i) => <i key={i} className={on ? "is-sow" : nursery[i] ? "is-nursery" : ""} />)}</div>
      <div className="cc-strip-row">{harvest.map((on, i) => <i key={i} className={on ? "is-harvest" : ""} />)}</div>
      <span className="cc-today" style={{ insetInlineStart: `${((today - 0.5) / 24) * 100}%` }} />
      <div className="cc-strip-months">{MONTH_SHORT[lang === "ur" ? "ur" : "en"].map((m) => <span key={m}>{lang === "ur" ? m : m.slice(0, 1)}</span>)}</div>
    </div>
  );
}

function StatusChip({ st, lang }) {
  const s = STATUS_TEXT[st.key] || STATUS_TEXT.off;
  return <span className={`cc-chip tone-${s.tone}`}>{lang === "ur" ? s.ur : s.en}</span>;
}

function CropRow({ crop, region, today, lang, mine, open, onToggle }) {
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const cal = cropCalendar(crop.id, region);
  const st = cropStatus(cal, today, crop.group === "fruit");
  const src = [...new Set([cal.src, cal.hsrc].filter(Boolean))];
  return (
    <div className={`cc-row ${open ? "is-open" : ""} ${mine ? "is-mine" : ""}`}>
      <button type="button" className="cc-row-main" onClick={onToggle} aria-expanded={open}>
        <span className="cc-row-name">
          {mine && <Star size={13} className="cc-star" />}
          <strong>{ur ? crop.ur : crop.en}</strong>
          <small>{ur ? crop.en : crop.ur}</small>
        </span>
        <StatusChip st={st} lang={lang} />
        <YearStrip cal={cal} today={today} lang={lang} />
        <ChevronDown size={16} className="cc-row-chev" />
      </button>
      {open && (
        <div className="cc-detail">
          <div className="cc-detail-grid">
            {[...STARTS, "harvest"].filter((k) => cal[k]?.length).map((k) => (
              <div key={k}>
                <p className={`cc-dt tone-${k === "harvest" ? "harvest" : k === "nursery" ? "nursery" : "sow"}`}>{say(ACTIVITY[k], lang)}</p>
                {cal[k].map((win, i) => (
                  <p key={i} className="cc-dd">{win.label ? say(win.label, lang) : winLabel(win, lang)}</p>
                ))}
              </div>
            ))}
            {crop.irrigations && !cal.perennial && (
              <div><p className="cc-dt tone-water">{L("Waterings", "پانی")}</p><p className="cc-dd">{crop.irrigations}</p></div>
            )}
          </div>
          {crop.critical?.length > 0 && (
            <p className="cc-key"><Droplets size={14} /> <span><b>{L("Never let it go dry at:", "ان مراحل میں پانی کی کمی نہ ہونے دیں:")}</b> {crop.critical.map((c) => (ur ? c.ur : c.en)).join(ur ? "، " : ", ")}</span></p>
          )}
          {st.key === "late" && cal.lateNote && <p className="cc-warn"><Info size={14} /> {say(cal.lateNote, lang)}</p>}
          {!cal.regional && region !== "punjab" && region !== "sindh" && (
            <p className="cc-note"><Info size={13} /> {L("Times shown are for the Indus plains. Hill areas are usually later — check with your local agriculture office.", "یہ اوقات میدانی علاقوں کے ہیں۔ پہاڑی علاقوں میں عام طور پر دیر سے ہوتا ہے — اپنے مقامی زرعی دفتر سے تصدیق کریں۔")}</p>
          )}
          <p className="cc-src">
            {L("Source:", "ماخذ:")}{" "}
            {src.map((s) => <span key={s} title={CAL_SOURCES[s]} className={s === "ESTIMATE" ? "is-est" : ""}>{s === "ESTIMATE" ? L("AgriWatch estimate", "AgriWatch اندازہ") : s === "CROPLEN" ? L("from crop length", "فصل کی مدت سے") : s}</span>)}
          </p>
        </div>
      )}
    </div>
  );
}

function weatherTips(days, lang) {
  const ur = lang === "ur";
  const day = (d) => new Date(`${d.date}T00:00:00`).toLocaleDateString(ur ? "ur-PK" : "en-GB", { weekday: "long" });
  const out = [];
  const frost = days.find((d) => d.tempMin != null && d.tempMin <= 2);
  const heat = days.find((d) => d.tempMax != null && d.tempMax >= 40);
  const rain = days.find((d) => d.rainfallMm >= 10);
  if (frost) out.push({ icon: Snowflake, tone: "info", text: ur ? `${day(frost)} کو پالا پڑ سکتا ہے (${Math.round(frost.tempMin)}°C)۔ پنیری اور نرم سبزیوں کو ڈھانپیں؛ ایک دن پہلے ہلکا پانی نقصان کم کرتا ہے۔` : `Frost possible on ${day(frost)} (${Math.round(frost.tempMin)}°C). Cover nurseries and tender vegetables; a light watering the day before reduces damage.` });
  if (heat) out.push({ icon: Thermometer, tone: "bad", text: ur ? `${day(heat)} کو شدید گرمی (${Math.round(heat.tempMax)}°C)۔ شام کو پانی دیں اور دوپہر کو اسپرے نہ کریں۔` : `Very hot on ${day(heat)} (${Math.round(heat.tempMax)}°C). Water in the evening and don't spray at midday.` });
  if (rain) out.push({ icon: CloudRain, tone: "info", text: ur ? `${day(rain)} کو بارش متوقع (تقریباً ${Math.round(rain.rainfallMm)} ملی میٹر)۔ اس سے پہلے پانی نہ لگائیں، اسپرے مؤخر کریں، اور کٹی ہوئی فصل ڈھانپ دیں۔` : `Rain expected on ${day(rain)} (about ${Math.round(rain.rainfallMm)} mm). Don't irrigate just before it, delay spraying, and cover any cut crop.` });
  if (!out.length) out.push({ icon: Sun, tone: "good", text: ur ? "اگلے 7 دن میں پالا، شدید گرمی یا زیادہ بارش متوقع نہیں — بوائی اور کٹائی کے لیے موسم ٹھیک ہے۔" : "No frost, extreme heat or heavy rain in the next 7 days — good weather for sowing and harvest work." });
  return out;
}

export default function CropCalendar({ embedded = false } = {}) {
  const { lang } = useLanguage();
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const role = useLocation().pathname.split("/")[1] === "public" ? "public" : "farmer";
  const profile = useCurrentProfile(role);
  const { user } = useSupabaseAuth();

  const today = halfOf(new Date());
  const monthIdx = Math.ceil(today / 2) - 1;
  const [place, setPlace] = useState(null); // district row: province, lat, lon
  const [region, setRegion] = useState(null);
  const [weather, setWeather] = useState(undefined);
  const [outlook, setOutlook] = useState(null);
  const [fields, setFields] = useState([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const [show, setShow] = useState("all");
  const [openId, setOpenId] = useState(null);

  // the user's district → province, coordinates
  useEffect(() => {
    if (profile.loading) return undefined;
    let live = true;
    modeledLocations().then((rows) => {
      if (!live) return;
      const want = norm(profile.district);
      const d = want ? rows.find((r) => r.level === "district" && norm(r.name) === want) || rows.find((r) => r.level === "district" && (norm(r.name).includes(want) || want.includes(norm(r.name)))) : null;
      setPlace(d || null);
      setRegion((r) => r || regionOfProvince(d?.province));
    }).catch(() => live && setRegion((r) => r || "punjab"));
    return () => { live = false; };
  }, [profile.loading, profile.district]);

  // live 7-day weather and next month's rain for that district
  useEffect(() => {
    if (!place) { if (place === null && region) setWeather(null); return undefined; }
    let live = true;
    fetchDistrictWeather(place.lat, place.lon).then((d) => live && setWeather(d)).catch(() => live && setWeather(null));
    v3(role, `forecast/${encodeURIComponent(place.loc_id)}`).then((x) => live && setOutlook(nextMonthRain(x.forecast))).catch(() => {});
    return () => { live = false; };
  }, [place, role, region]);

  // the farmer's own crops come first
  useEffect(() => {
    if (role !== "farmer" || !user?.id) return undefined;
    let live = true;
    getMyFields(user.id).then((rows) => live && setFields(rows)).catch(() => {});
    return () => { live = false; };
  }, [role, user?.id]);
  const myIds = useMemo(() => {
    const ids = new Set();
    [profile.crop, ...fields.map((f) => f.crop)].forEach((c) => { const hit = findCrop(c); if (hit) ids.add(hit.id); });
    return ids;
  }, [profile.crop, fields]);

  const reg = region || "punjab";
  const rows = useMemo(() => CROPS.map((c) => {
    const cal = cropCalendar(c.id, reg);
    return { crop: c, cal, st: cropStatus(cal, today, c.group === "fruit") };
  }), [reg, today]);

  const now = useMemo(() => {
    const pick = (keys) => rows.filter((r) => keys.includes(r.st.key)).sort((a, b) => (myIds.has(b.crop.id) - myIds.has(a.crop.id)) || a.crop.en.localeCompare(b.crop.en));
    return { start: pick(["sow", "plant", "nursery", "transplant"]), late: pick(["late"]), harvest: pick(["harvest"]), soon: pick(["soon"]) };
  }, [rows, myIds]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => group === "all" || r.crop.group === group)
      .filter((r) => show === "all" || (show === "sow" ? ["sow", "plant", "nursery", "transplant", "soon"].includes(r.st.key) : show === "harvest" ? r.st.key === "harvest" : myIds.has(r.crop.id)))
      .filter((r) => !q || r.crop.en.toLowerCase().includes(q) || r.crop.ur.includes(q) || r.crop.id.includes(q))
      .sort((a, b) => (myIds.has(b.crop.id) - myIds.has(a.crop.id)) || a.crop.en.localeCompare(b.crop.en));
  }, [rows, group, show, query, myIds]);

  const periodLabel = ur
    ? `${today % 2 ? "1 تا 15" : "16 تا آخر"} ${MONTH_SHORT.ur[monthIdx]}`
    : `${today % 2 ? "1–15" : "16–end of"} ${new Date(2000, monthIdx, 1).toLocaleString("en", { month: "long" })}`;
  const regionName = say(REGIONS.find((r) => r.id === reg), lang);
  const nameOf = (c) => (ur ? c.ur : c.en);
  const chipList = (items, empty) => items.length ? (
    <div className="cc-now-list">{items.slice(0, 14).map((r) => (
      <button key={r.crop.id} type="button" className={myIds.has(r.crop.id) ? "is-mine" : ""} onClick={() => { setShow("all"); setGroup("all"); setQuery(""); setOpenId(r.crop.id); setTimeout(() => document.getElementById(`cc-${r.crop.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); }}>
        {myIds.has(r.crop.id) && <Star size={11} />}{nameOf(r.crop)}
      </button>
    ))}{items.length > 14 && <span className="cc-more">+{items.length - 14}</span>}</div>
  ) : <p className="cc-empty">{empty}</p>;

  return (
    <>
      {!embedded && <Topbar title={L("Crop calendar", "فصلوں کا کیلنڈر")} subtitle={L(`${CROPS.length} crops · ${regionName}`, `${CROPS.length} فصلیں · ${regionName}`)} />}
      <main className="p-4 sm:p-8 space-y-5 cc-page" dir={ur ? "rtl" : "ltr"}>
        {/* ---------- this period ---------- */}
        <section className="cc-hero">
          <div className="cc-hero-top">
            <div>
              <p className="cc-kicker"><CalendarDays size={14} /> {L("Right now", "ابھی")}</p>
              <h2>{periodLabel}</h2>
              <p className="cc-place"><MapPin size={13} /> {profile.district ? `${profile.district} · ` : ""}{regionName}</p>
            </div>
            <label className="cc-region">
              <span>{L("Region", "علاقہ")}</span>
              <select value={reg} onChange={(e) => setRegion(e.target.value)} className="form-select">
                {REGIONS.map((r) => <option key={r.id} value={r.id}>{say(r, lang)}</option>)}
              </select>
            </label>
          </div>
          <div className="cc-now">
            <div className="cc-now-col tone-sow">
              <p className="cc-now-h"><Sprout size={16} /> {L("Sow / plant now", "ابھی بوئیں / لگائیں")} <b>{now.start.length}</b></p>
              {chipList(now.start, L("Nothing is due for sowing in these two weeks.", "ان دو ہفتوں میں بوائی کا وقت نہیں۔"))}
              {now.late.length > 0 && <>
                <p className="cc-late-h">{L("Still possible, but late (lower yield):", "ابھی ممکن مگر دیر سے (کم پیداوار):")}</p>
                {chipList(now.late, "")}
              </>}
            </div>
            <div className="cc-now-col tone-harvest">
              <p className="cc-now-h"><Wheat size={16} /> {L("Harvest / pick now", "ابھی کٹائی / چنائی")} <b>{now.harvest.length}</b></p>
              {chipList(now.harvest, L("No main harvest in these two weeks.", "ان دو ہفتوں میں بڑی کٹائی نہیں۔"))}
            </div>
            <div className="cc-now-col tone-soon">
              <p className="cc-now-h"><CalendarDays size={16} /> {L("Coming in the next month", "اگلے مہینے میں")} <b>{now.soon.length}</b></p>
              {chipList(now.soon, L("Nothing new starts next month.", "اگلے مہینے کچھ نیا شروع نہیں ہوتا۔"))}
            </div>
          </div>
        </section>

        {/* ---------- live weather + this month's rain forecast ---------- */}
        <section className="cc-weather">
          <div className="cc-weather-head">
            <h3><CloudSun size={18} /> {L("Weather for field work — next 7 days", "کھیت کے کام کے لیے موسم — اگلے 7 دن")}</h3>
            {outlook && <span className="cc-outlook" style={{ "--tone": TONE[outlook.tone].color }}>{L("Rain this month:", "اس مہینے بارش:")} {say(outlook.short, lang)}</span>}
          </div>
          {weather === undefined ? (
            <div className="skeleton h-20 rounded-xl" />
          ) : weather ? (
            <>
              <div className="cc-days">
                {weather.map((d) => (
                  <div key={d.date} className="cc-day">
                    <span>{new Date(`${d.date}T00:00:00`).toLocaleDateString(ur ? "ur-PK" : "en-GB", { weekday: "short" })}</span>
                    {d.rainfallMm >= 1 ? <CloudRain size={18} /> : d.tempMin <= 2 ? <Snowflake size={18} /> : <Sun size={18} />}
                    <b>{Math.round(d.tempMax)}°</b>
                    <small>{Math.round(d.tempMin)}°</small>
                    {d.rainfallMm >= 1 && <em>{Math.round(d.rainfallMm)} mm</em>}
                  </div>
                ))}
              </div>
              <ul className="cc-tips">
                {weatherTips(weather, lang).map((t, i) => <li key={i} className={`tone-${t.tone}`}><t.icon size={16} /> {t.text}</li>)}
              </ul>
              <p className="cc-src">{L("Weather: Open-Meteo, updated every hour.", "موسم: Open-Meteo، ہر گھنٹے اپڈیٹ۔")}</p>
            </>
          ) : (
            <p className="cc-empty">{L("Weather could not be loaded for your district right now.", "اس وقت آپ کے ضلع کا موسم لوڈ نہیں ہو سکا۔")}</p>
          )}
        </section>

        {/* ---------- all crops ---------- */}
        <section className="cc-list">
          <div className="cc-list-head">
            <h3>{L("All crops", "تمام فصلیں")}</h3>
            <div className="cc-legend">
              <span><i className="is-nursery" />{L("Nursery", "پنیری")}</span>
              <span><i className="is-sow" />{L("Sow / plant", "بوائی")}</span>
              <span><i className="is-harvest" />{L("Harvest", "کٹائی")}</span>
              <span><i className="is-today" />{L("Today", "آج")}</span>
            </div>
          </div>
          <div className="cc-filters">
            <label className="cc-search"><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L("Search a crop… e.g. wheat, گندم", "فصل تلاش کریں… مثلاً گندم")} /></label>
            <div className="cc-tabs">
              {[["all", L("All", "سب")], ["sow", L("Sow now / soon", "بوائی ابھی / جلد")], ["harvest", L("Harvest now", "کٹائی ابھی")], ...(myIds.size ? [["mine", L("My crops", "میری فصلیں")]] : [])].map(([k, l]) => (
                <button key={k} type="button" className={show === k ? "is-on" : ""} onClick={() => setShow(k)}>{l}</button>
              ))}
            </div>
            <div className="cc-tabs cc-groups">
              <button type="button" className={group === "all" ? "is-on" : ""} onClick={() => setGroup("all")}><Leaf size={13} /> {L("All groups", "تمام اقسام")}</button>
              {CROP_GROUPS.map((g) => <button key={g.id} type="button" className={group === g.id ? "is-on" : ""} onClick={() => setGroup(g.id)}>{ur ? g.ur : g.en}</button>)}
            </div>
          </div>
          <div className="cc-rows">
            {list.map(({ crop }) => (
              <div key={crop.id} id={`cc-${crop.id}`}>
                <CropRow crop={CROP_BY_ID[crop.id]} region={reg} today={today} lang={lang} mine={myIds.has(crop.id)} open={openId === crop.id} onToggle={() => setOpenId((o) => (o === crop.id ? null : crop.id))} />
              </div>
            ))}
            {!list.length && <p className="cc-empty">{L("No crop matches.", "کوئی فصل نہیں ملی۔")}</p>}
          </div>
          <p className="cc-src">
            {L(
              "Sowing times: Punjab Agriculture Department (AARI) and Sindh Agriculture Department tables, KP Agriculture Extension. Crops marked \"AgriWatch estimate\" follow common practice — check with your local agriculture office. Seasons are shifting with climate change; always follow this year's official advice.",
              "بوائی کے اوقات: پنجاب محکمہ زراعت (AARI) اور سندھ محکمہ زراعت کے جدول، کے پی زرعی توسیع۔ جن فصلوں پر \"AgriWatch اندازہ\" لکھا ہے وہ عام رواج پر مبنی ہیں — اپنے مقامی زرعی دفتر سے تصدیق کریں۔ موسمیاتی تبدیلی سے اوقات بدل رہے ہیں؛ ہمیشہ اس سال کی سرکاری ہدایت پر عمل کریں۔",
            )}
          </p>
        </section>
      </main>
    </>
  );
}
