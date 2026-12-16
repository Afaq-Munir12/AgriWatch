import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import logo from "../assets/logo.jpeg";
import {
  Satellite, Sprout, Users2, ShieldCheck, ArrowRight, Eye, CloudRain, Leaf, Thermometer,
  Radar, Languages, MessageSquareWarning, Droplets, ChevronDown, CalendarClock, Sun, CloudRainWind, Moon,
} from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import LanguageToggle from "../components/LanguageToggle";
import { addRipple } from "../utils/ripple";
import { clearPortalAccess } from "../utils/authAccess";
import Home3D from "../components/home3d/Home3D";
import { RISK_COLORS } from "../components/home3d/riskScale";
import "./home.css";
import "./home3d.css";

// Research-backed national figures (Pakistan Economic Survey 2025-26, Germanwatch CRI 2025).
const researchStats = [
  { value: "23.44%", labelKey: "statGdp", sourceKey: "statGdpSource", sourceUrl: "https://finance.gov.pk/survey/chapter_26/Highlights_of_the_PES_2026.pdf" },
  { value: "33.06%", labelKey: "statWorkforce", sourceKey: "statWorkforceSource", sourceUrl: "https://finance.gov.pk/survey/chapter_26/12_Population.pdf" },
  { value: "#1", labelKey: "statVulnerable", sourceKey: "statVulnerableSource", sourceUrl: "https://www.germanwatch.org/sites/default/files/2025-02/Climate%20Risk%20Index%202025.pdf" },
];

// The data sources the pipeline actually uses.
const dataSources = ["NASA IMERG V07 rainfall", "MODIS vegetation (MYD13A3)", "MODIS land temperature (MYD11A2)", "ECMWF ERA5-Land", "NOAA CFSv2 forecast", "Google Earth Engine"];

const roleCardKeys = [
  { icon: Sprout, titleKey: "cardFarmerTitle", bodyKey: "cardFarmerBody", to: "/login" },
  { icon: Users2, titleKey: "cardPublicTitle", bodyKey: "cardPublicBody", to: "/login" },
  { icon: ShieldCheck, titleKey: "cardAdminTitle", bodyKey: "cardAdminBody", to: "/login" },
];

const NAV = [["space", "navHow"], ["forecast", "navForecast"], ["fields", "navFields"], ["start", "navStart"]];

const C = {
  navHow: { en: "How it works", ur: "یہ کیسے کام کرتا ہے" },
  navForecast: { en: "Forecast", ur: "پیشگوئی" },
  navFields: { en: "For farmers", ur: "کسانوں کے لیے" },
  navStart: { en: "Get started", ur: "شروع کریں" },
  scroll: { en: "Scroll to fly in", ur: "نیچے اسکرول کریں" },
  live: { en: "Live", ur: "براہِ راست" },
  warnDistricts: { en: "districts with a drought warning", ur: "اضلاع میں خشک سالی کی وارننگ" },
  connecting: { en: "Connecting to the forecast network…", ur: "پیشگوئی نیٹ ورک سے رابطہ…" },
  offline: { en: "Monthly forecasts · daily rainfall", ur: "ماہانہ پیشگوئی · روزانہ بارش" },
  spaceKicker: { en: "Step 1 · Watched from space", ur: "مرحلہ 1 · خلا سے نگرانی" },
  spaceTitle: { en: "Satellites measure rain and crop health every day.", ur: "سیٹلائٹ ہر روز بارش اور فصل کی صحت ناپتے ہیں۔" },
  spaceBody: { en: "An automated pipeline pulls fresh satellite data through Google Earth Engine every day and every month. No manual PDFs.", ur: "خودکار نظام گوگل ارتھ انجن سے روزانہ اور ماہانہ نیا سیٹلائٹ ڈیٹا لیتا ہے۔ کوئی دستی رپورٹ نہیں۔" },
  rainSrc: { en: "Rainfall, every 30 minutes, worldwide", ur: "بارش، ہر 30 منٹ، پوری دنیا" },
  vegSrc: { en: "Greenness and land heat → crop stress (VHI)", ur: "ہریالی اور زمین کی حرارت ← فصل کا دباؤ" },
  climSrc: { en: "Soil moisture and climate reanalysis", ur: "مٹی کی نمی اور موسمی ڈیٹا" },
  fcstSrc: { en: "Seasonal outlook used by the model", ur: "ماڈل میں استعمال ہونے والا موسمی اندازہ" },
  schedule: { en: "Runs by itself: daily 9:11 am and monthly, Pakistan time", ur: "خود چلتا ہے: روزانہ صبح 9:11 اور ماہانہ" },
  fcKicker: { en: "Step 2 · AI forecast", ur: "مرحلہ 2 · اے آئی پیشگوئی" },
  fcTitle: { en: "Every district, tehsil and town gets next month's drought chance.", ur: "ہر ضلع، تحصیل اور قصبے کے لیے اگلے مہینے خشک سالی کا امکان۔" },
  fcBody: { en: "Each column on the globe is a real district. Its height and colour are this month's forecast chance of rainfall drought (SPI-3).", ur: "گلوب پر ہر ستون ایک اصل ضلع ہے۔ اس کی اونچائی اور رنگ اس مہینے کا خشک سالی کا امکان ہے۔" },
  locations: { en: "locations", ur: "مقامات" },
  districts: { en: "districts", ur: "اضلاع" },
  tehsils: { en: "tehsils", ur: "تحصیلیں" },
  towns: { en: "towns", ur: "قصبے" },
  low: { en: "Low", ur: "کم" }, watch: { en: "Watch", ur: "نظر رکھیں" }, warn: { en: "Warning", ur: "وارننگ" }, high: { en: "High", ur: "زیادہ" },
  honest: { en: "Tested honestly on 2025–26 data it never saw: 72.6% accuracy, AUC 0.80. Every live month is scored against real rainfall.", ur: "2025–26 کے نئے ڈیٹا پر جانچ: 72.6٪ درستگی، AUC 0.80۔ ہر مہینہ اصل بارش سے جانچا جاتا ہے۔" },
  accLink: { en: "See the accuracy record", ur: "درستگی کا ریکارڈ دیکھیں" },
  farmKicker: { en: "Step 3 · To the farmer", ur: "مرحلہ 3 · کسان تک" },
  farmTitle: { en: "A clear message in Urdu, before the rain fails.", ur: "بارش رکنے سے پہلے اردو میں واضح پیغام۔" },
  farmBody: { en: "Farmers pick their own tehsil or town, see Safe / Be careful / Danger, and get how many hours to run the tubewell this week.", ur: "کسان اپنی تحصیل یا قصبہ چنتا ہے، محفوظ / احتیاط / خطرہ دیکھتا ہے، اور اس ہفتے ٹیوب ویل کے گھنٹے جانتا ہے۔" },
  f1: { en: "English and Urdu, right-to-left", ur: "انگریزی اور اردو" },
  f2: { en: "Damage complaints straight to PDMA", ur: "نقصان کی شکایت سیدھی پی ڈی ایم اے کو" },
  f3: { en: "Water calculator for 14 crops", ur: "14 فصلوں کے لیے پانی کا حساب" },
  diveKicker: { en: "From orbit to your field", ur: "خلا سے آپ کے کھیت تک" },
  diveTitle: { en: "Every number on the map is somebody's field.", ur: "نقشے کا ہر عدد کسی کا کھیت ہے۔" },
  dayKicker: { en: "Step 3 · In the field", ur: "مرحلہ 3 · کھیت میں" },
  stressNote: { en: "The glowing field is what crop stress looks like from space: the satellite still marks it for the farmer.", ur: "چمکتا کھیت وہ ہے جسے سیٹلائٹ نے دباؤ میں دیکھا، کسان کو اس کی خبر ملتی ہے۔" },
  wxTitle: { en: "Your field, in any weather", ur: "ہر موسم میں آپ کا کھیت" },
  wx_sun: { en: "Sunny", ur: "دھوپ" }, wx_rain: { en: "Rain", ur: "بارش" }, wx_night: { en: "Night", ur: "رات" },
  wxTip_sun: { en: "Hot and dry: water early morning or evening so less is lost to evaporation.", ur: "گرم اور خشک: صبح سویرے یا شام کو پانی دیں تاکہ کم پانی ضائع ہو۔" },
  wxTip_rain: { en: "Rain expected: skip this tubewell turn and save diesel or electricity.", ur: "بارش متوقع ہے: اس بار ٹیوب ویل نہ چلائیں اور ڈیزل یا بجلی بچائیں۔" },
  wxTip_night: { en: "Cool night: a good time to run the tubewell, less water evaporates.", ur: "ٹھنڈی رات: ٹیوب ویل چلانے کا اچھا وقت، کم پانی اڑتا ہے۔" },
  goldKicker: { en: "Before the rain fails", ur: "بارش رکنے سے پہلے" },
  endTitle: { en: "See this month's drought outlook for your area.", ur: "اپنے علاقے کی اس مہینے کی پیشگوئی دیکھیں۔" },
};

function Reveal({ children, delay = 0, className = "", as: Tag = "div" }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) { el.classList.add("hm-in"); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add("hm-in"); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={`hm-reveal ${className}`} style={{ "--d": `${delay}ms` }}>{children}</Tag>;
}

function CountUp({ to, duration = 1600 }) {
  const ref = useRef(null);
  const [val, setVal] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) { setVal(to); return undefined; }
    let raf;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => { const p = Math.min((now - start) / duration, 1); setVal(Math.round((1 - Math.pow(1 - p, 3)) * to)); if (p < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, duration]);
  return <span ref={ref} dir="ltr">{val.toLocaleString("en-US")}</span>;
}

const monthLabel = (m) => {
  if (!m) return "";
  const d = new Date(`${String(m).slice(0, 7)}-01T00:00:00`);
  return Number.isNaN(d.getTime()) ? String(m) : d.toLocaleString("en", { month: "long", year: "numeric" });
};

export default function Home() {
  const { t, lang } = useLanguage();
  const ur = lang === "ur";
  const c = (k) => C[k][ur ? "ur" : "en"];
  const progressRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const [live, setLive] = useState(undefined); // undefined = loading, null = offline
  const onData = useCallback((d) => setLive(d), []);

  useEffect(() => { clearPortalAccess(); }, []);

  // highlight the nav link of the section on screen
  const [activeSec, setActiveSec] = useState("");
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return undefined;
    const els = NAV.map(([id]) => document.getElementById(id)).filter(Boolean);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActiveSec(e.target.id); });
    }, { rootMargin: "-45% 0px -50% 0px" });
    els.forEach((el) => io.observe(el));
    const top = () => { if (window.scrollY < window.innerHeight * 0.5) setActiveSec(""); };
    window.addEventListener("scroll", top, { passive: true });
    return () => { io.disconnect(); window.removeEventListener("scroll", top); };
  }, []);

  // weather over the fields: cycles by itself while the field section is on screen,
  // until the visitor picks one
  const [weather, setWeather] = useState("sun");
  const [wxPinned, setWxPinned] = useState(false);
  const fieldRef = useRef(null);
  useEffect(() => { window.dispatchEvent(new CustomEvent("aw-weather", { detail: weather })); }, [weather]);
  useEffect(() => {
    if (wxPinned) return undefined;
    const el = fieldRef.current;
    if (!el || !("IntersectionObserver" in window)) return undefined;
    let timer = 0;
    const order = ["sun", "rain", "night"];
    const io = new IntersectionObserver(([e]) => {
      clearInterval(timer);
      if (e.isIntersecting) timer = setInterval(() => setWeather((w) => order[(order.indexOf(w) + 1) % order.length]), 6500);
      else setWeather("sun");
    }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); clearInterval(timer); };
  }, [wxPinned]);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = document.documentElement;
        const max = h.scrollHeight - h.clientHeight;
        if (progressRef.current) progressRef.current.style.transform = `scaleX(${max > 0 ? h.scrollTop / max : 0})`;
        setScrolled(h.scrollTop > 8);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);

  // nav links: glide so the section's text panel sits in the middle of the screen
  // (a plain #link puts the section's top under the fixed bar and cuts the panel)
  const goTo = useCallback((e, id) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    e?.preventDefault();
    const panel = sec.querySelector(".h3d-panel, .h3d-day-panel, .h3d-end, .h3d-col") || sec;
    const nav = document.querySelector(".h3d-nav")?.getBoundingClientRect().height || 72;
    const r = panel.getBoundingClientRect();
    const free = window.innerHeight - nav;
    const offset = r.height < free - 24 ? nav + (free - r.height) / 2 : nav + 12;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, window.scrollY + r.top - offset), behavior: reduce ? "auto" : "smooth" });
    history.replaceState(null, "", id === "top" ? window.location.pathname : `#${id}`);
  }, []);
  // opening the page with #forecast etc. lands centred too
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id || !NAV.some(([n]) => n === id)) return undefined;
    const t = setTimeout(() => goTo(null, id), 350);
    return () => clearTimeout(t);
  }, [goTo]);

  const warnCount = live ? (live.warnings ?? live.groups[2] + live.groups[3]) : 0;
  const legend = [c("low"), c("watch"), c("warn"), c("high")];

  return (
    <div dir={ur ? "rtl" : undefined} className={`h3d-page ${ur ? "i18n-ur" : ""}`}>
      <Home3D onData={onData} rtl={ur} />
      <div className="h3d-vignette" aria-hidden="true" />
      <div ref={progressRef} className="hm-progress" />

      {/* Nav */}
      <nav className={`h3d-nav ${scrolled ? "is-scrolled" : ""}`} aria-label="Main">
        <a href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); history.replaceState(null, "", window.location.pathname); }} className="h3d-brand" aria-label="AgriWatch Pakistan, back to top">
          <span className="h3d-brand-logo"><img src={logo} alt="" /></span>
          <span className="h3d-brand-text"><b>AgriWatch</b><small>Pakistan</small></span>
        </a>
        <div className="h3d-links" role="list">
          {NAV.map(([id, label]) => (
            <a key={id} role="listitem" href={`#${id}`} onClick={(e) => goTo(e, id)} className={activeSec === id ? "is-active" : ""}>{c(label)}</a>
          ))}
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageToggle className="h3d-tool" />
          <Link to="/guest" className="hidden md:inline-flex h3d-nav-ghost">{t("viewAsGuest")}</Link>
          <Link to="/login" onMouseDown={addRipple} className="btn-animated h3d-btn-primary h3d-nav-cta">{t("login")} <ArrowRight size={14} className="rtl:rotate-180" /></Link>
        </div>
      </nav>

      {/* 0 · Hero: the satellite */}
      <header id="top" data-stage="0" className="h3d-section h3d-hero">
        <div className="h3d-col">
          <p className="h3d-kicker hm-hero-item" style={{ "--d": "60ms" }}><Satellite size={14} /> {t("fypLabel")}</p>
          <h1 className="hm-hero-item font-display h3d-h1" style={{ "--d": "180ms" }}>
            {t("heroHeadline1")} <span className="h3d-gradient">{t("heroHeadline2")}</span>
          </h1>
          <p className="hm-hero-item h3d-lead" style={{ "--d": "320ms" }}>{t("heroBody")}</p>
          <div className="hm-hero-item flex flex-wrap gap-3 mt-8" style={{ "--d": "460ms" }}>
            <Link to="/login" onMouseDown={addRipple} className="btn-animated h3d-btn-primary px-6 py-3.5 flex items-center gap-2">
              {t("openDashboard")} <ArrowRight size={15} className="rtl:rotate-180" />
            </Link>
            <Link to="/guest" onMouseDown={addRipple} className="btn-animated h3d-btn-ghost px-6 py-3.5 flex items-center gap-2">
              <Eye size={15} /> {t("previewNoAccount")}
            </Link>
          </div>
          <div className="hm-hero-item h3d-live" style={{ "--d": "600ms" }} role="status">
            <span className="h3d-live-dot" />
            {live === undefined && c("connecting")}
            {live === null && c("offline")}
            {live && <span><b>{c("live")}</b> · <span dir="ltr">{monthLabel(live.month)}</span> {ur ? "پیشگوئی" : "forecast"} · <b dir="ltr">{warnCount}</b> {c("warnDistricts")}</span>}
          </div>
        </div>
        <a href="#space" onClick={(e) => goTo(e, "space")} className="h3d-scroll" aria-label={c("scroll")}><span>{c("scroll")}</span><ChevronDown size={18} /></a>
      </header>

      {/* Data sources marquee */}
      <section className="h3d-marquee" aria-label="Data sources">
        <div className="hm-marquee" dir="ltr">
          <div className="hm-marquee-track text-xs font-mono">
            {[...dataSources, ...dataSources, ...dataSources].map((d, i) => (
              <span key={i} className="flex items-center gap-3 whitespace-nowrap"><span className="w-1.5 h-1.5 rounded-full bg-[#8fce5b]" /> {d}</span>
            ))}
          </div>
        </div>
      </section>

      {/* 1 · Satellites scanning */}
      <section id="space" data-stage="1" className="h3d-section h3d-right">
        <div className="h3d-col h3d-panel">
          <Reveal><p className="h3d-kicker"><Radar size={14} /> {c("spaceKicker")}</p></Reveal>
          <Reveal delay={80}><h2 className="font-display h3d-h2">{c("spaceTitle")}</h2></Reveal>
          <Reveal delay={140}><p className="h3d-lead">{c("spaceBody")}</p></Reveal>
          <div className="grid sm:grid-cols-2 gap-3 mt-7">
            {[
              [CloudRain, "NASA IMERG V07", c("rainSrc")],
              [Leaf, "MODIS · Terra/Aqua", c("vegSrc")],
              [Thermometer, "ECMWF ERA5-Land", c("climSrc")],
              [Satellite, "NOAA CFSv2", c("fcstSrc")],
            ].map(([Icon, title, body], i) => (
              <Reveal key={title} delay={200 + i * 90}>
                <div className="h3d-glass h3d-src">
                  <span className="h3d-src-icon"><Icon size={18} /></span>
                  <div><p className="font-semibold text-white text-sm" dir="ltr">{title}</p><p className="text-white/65 text-xs mt-1 leading-relaxed">{body}</p></div>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={560}><p className="h3d-note"><CalendarClock size={14} /> {c("schedule")}</p></Reveal>
        </div>
      </section>

      {/* 2 · Our map */}
      <section id="forecast" data-stage="2" className="h3d-section">
        <div className="h3d-col h3d-panel">
          <Reveal><p className="h3d-kicker"><Droplets size={14} /> {c("fcKicker")}</p></Reveal>
          <Reveal delay={80}><h2 className="font-display h3d-h2">{c("fcTitle")}</h2></Reveal>
          <Reveal delay={140}><p className="h3d-lead">{c("fcBody")}</p></Reveal>
          <Reveal delay={200}>
            <div className="h3d-counts">
              {[[1340, c("locations")], [160, c("districts")], [577, c("tehsils")], [603, c("towns")]].map(([n, l]) => (
                <div key={l} className="h3d-glass"><b className="font-display"><CountUp to={n} /></b><span>{l}</span></div>
              ))}
            </div>
          </Reveal>
          <Reveal delay={280}>
            <div className="h3d-glass h3d-legend">
              <p className="text-white/75 text-xs mb-2">{live?.month ? `${monthLabel(live.month)} · ` : ""}{ur ? "اضلاع بلحاظ خطرہ" : "Districts by forecast chance"}</p>
              <div className="h3d-legend-row">
                {legend.map((l, g) => (
                  <div key={l}><i style={{ background: RISK_COLORS[g] }} /><span>{l}</span><b dir="ltr">{live ? live.groups[g] : "–"}</b></div>
                ))}
              </div>
              <p className="text-white/45 text-[11px] mt-2" dir="ltr">&lt;20% · 20–35% · 35–50% · ≥50%</p>
            </div>
          </Reveal>
          <Reveal delay={340}>
            <p className="h3d-note"><span>{c("honest")} <Link to="/guest" className="underline underline-offset-4 text-[#b7f08c]">{c("accLink")}</Link></span></p>
          </Reveal>
        </div>
      </section>

      {/* 3 · Dive through the clouds: why it matters */}
      <section data-stage="3" className="h3d-section h3d-center h3d-dive">
        <div className="h3d-col">
          <Reveal><p className="h3d-kicker h3d-kicker-dark">{c("diveKicker")}</p></Reveal>
          <Reveal delay={80}><h2 className="font-display h3d-h2 h3d-dark-text text-center">{c("diveTitle")}</h2></Reveal>
          <div className="grid sm:grid-cols-3 gap-3 mt-8">
            {researchStats.map((st, i) => (
              <Reveal key={st.labelKey} delay={160 + i * 100}>
                <div className="h3d-day-glass h3d-dive-stat">
                  <p className="font-display text-3xl sm:text-4xl font-semibold" dir="ltr">{st.value}</p>
                  <p className="text-sm leading-relaxed mt-1">{t(st.labelKey)}</p>
                  <a href={st.sourceUrl} target="_blank" rel="noopener noreferrer" className="h3d-day-source">{t("researchSource")}: {t(st.sourceKey)} ↗</a>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 4 · Daylight over the fields */}
      <section id="fields" ref={fieldRef} data-stage="4" className="h3d-section h3d-day">
        <div className="h3d-col">
          <div className="h3d-day-glass h3d-day-panel">
            <Reveal><p className="h3d-kicker h3d-kicker-dark"><Sprout size={14} /> {c("dayKicker")}</p></Reveal>
            <Reveal delay={80}><h2 className="font-display h3d-h2 h3d-dark-text">{c("farmTitle")}</h2></Reveal>
            <Reveal delay={140}><p className="h3d-day-lead">{c("farmBody")}</p></Reveal>
            <Reveal delay={200}><p className="h3d-stress"><span className="h3d-stress-dot" /> {c("stressNote")}</p></Reveal>
            <Reveal delay={230}>
              <div className="h3d-wx">
                <p className="h3d-wx-title">{c("wxTitle")}</p>
                <div className="h3d-wx-btns" role="radiogroup" aria-label={c("wxTitle")}>
                  {[["sun", Sun], ["rain", CloudRainWind], ["night", Moon]].map(([w, Icon]) => (
                    <button key={w} type="button" role="radio" aria-checked={weather === w}
                      className={`h3d-wx-btn ${weather === w ? "is-on" : ""}`}
                      onClick={() => { setWxPinned(true); setWeather(w); }}>
                      <Icon size={15} /> {c(`wx_${w}`)}
                    </button>
                  ))}
                </div>
                <p key={weather} className="h3d-wx-tip">{c(`wxTip_${weather}`)}</p>
              </div>
            </Reveal>
            <div className="grid gap-2.5 mt-5">
              {roleCardKeys.map((r, i) => (
                <Reveal key={r.titleKey} delay={260 + i * 90}>
                  <Link to={r.to} className="h3d-day-role group">
                    <span className="h3d-day-icon"><r.icon size={18} /></span>
                    <div className="flex-1 min-w-0"><p className="font-semibold">{t(r.titleKey)}</p><p className="text-sm leading-relaxed opacity-75">{t(r.bodyKey)}</p></div>
                    <ArrowRight size={16} className="shrink-0 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                  </Link>
                </Reveal>
              ))}
            </div>
            <Reveal delay={560}>
              <div className="flex flex-wrap gap-2 mt-4">
                {[[Languages, c("f1")], [MessageSquareWarning, c("f2")], [Droplets, c("f3")]].map(([Icon, l]) => (
                  <span key={l} className="h3d-day-chip"><Icon size={13} /> {l}</span>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* 5 · Golden hour: closing */}
      <section id="start" data-stage="5" className="h3d-section h3d-center h3d-gold">
        <Reveal className="h3d-col">
          <div className="h3d-day-glass h3d-end">
            <p className="h3d-kicker h3d-kicker-dark mx-auto">{c("goldKicker")}</p>
            <p className="font-display h3d-h2 h3d-dark-text text-center">{c("endTitle")}</p>
            <div className="flex flex-wrap justify-center gap-3 mt-7">
              <Link to="/login" onMouseDown={addRipple} className="btn-animated h3d-btn-dark px-6 py-3.5 flex items-center gap-2">{t("openDashboard")} <ArrowRight size={15} className="rtl:rotate-180" /></Link>
              <Link to="/signup" onMouseDown={addRipple} className="btn-animated h3d-btn-light px-6 py-3.5 flex items-center gap-2">{ur ? "اکاؤنٹ بنائیں" : "Create an account"}</Link>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="h3d-footer">
        <span className="flex items-center gap-2.5"><img src={logo} alt="" className="w-6 h-6 rounded-full object-cover" /> {t("footerProject")}</span>
        <span className="font-mono tracking-widest">{t("tagline")}</span>
      </footer>
    </div>
  );
}
