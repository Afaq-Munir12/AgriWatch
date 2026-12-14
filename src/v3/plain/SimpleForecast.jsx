import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, CloudRain, CloudSun, Droplets, Eye, Flag, Info,
  Leaf, Megaphone, PawPrint, Sprout, Square, Sun, Users, Volume2, Waves, Wrench, Package, History,
} from "lucide-react";
import { useCurrentProfile } from "../../supabase/useCurrentProfile";
import { TONE, actions, dayName, monthName, overall, say } from "./plainForecast";
import "../../styles/simple-forecast.css";

const ACTION_ICON = {
  check: CheckCircle2, drop: Droplets, cow: PawPrint, jar: Package, megaphone: Megaphone, people: Users,
  calendar: CalendarClock, plan: CalendarClock, soil: Leaf, sprout: Sprout, eye: Eye, canal: Waves, report: Flag,
};
const STATUS_ICON = [Sun, CloudSun, AlertTriangle, AlertTriangle];

function Tile({ icon: Icon, question, item, lang, when }) {
  if (!item) return null;
  const tone = TONE[item.tone] || TONE.none;
  return (
    <div className="sf-tile" style={{ "--tone": tone.color }}>
      <div className="sf-tile-head">
        <span className="sf-tile-icon"><Icon size={18} /></span>
        <p className="sf-tile-q">{question}</p>
      </div>
      <p className="sf-tile-a">{say(item.title, lang)}</p>
      {item.detail && <p className="sf-tile-d">{say(item.detail, lang)}</p>}
      {when && <p className="sf-tile-when">{when}</p>}
    </div>
  );
}

function useSpeech(lang) {
  const [voices, setVoices] = useState([]);
  const [speaking, setSpeaking] = useState(false);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  useEffect(() => {
    if (!supported) return undefined;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener?.("voiceschanged", load);
    return () => { window.speechSynthesis.removeEventListener?.("voiceschanged", load); window.speechSynthesis.cancel(); };
  }, [supported]);
  const voice = useMemo(() => {
    const want = lang === "ur" ? /^ur/i : /^en/i;
    return voices.find((v) => want.test(v.lang) && /PK|IN/i.test(v.lang)) || voices.find((v) => want.test(v.lang)) || null;
  }, [voices, lang]);
  // Urdu text read by an English voice is useless, so only offer it when a real voice exists.
  const available = supported && (lang !== "ur" || Boolean(voice));
  function speak(text) {
    if (!available) return;
    window.speechSynthesis.cancel();
    if (speaking) { setSpeaking(false); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang || (lang === "ur" ? "ur-PK" : "en-GB");
    if (voice) u.voice = voice;
    u.rate = 0.92;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  }
  return { available, speaking, speak };
}

/**
 * Plain-language summary of one place for farmers and the public:
 * a one-line verdict, four "question → answer" cards and what to do.
 */
export default function SimpleForecast({ row, extra, role = "farmer", lang = "en", placeName = "" }) {
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const profile = useCurrentProfile(role === "public" ? "public" : "farmer");
  const cropName = role === "farmer" ? profile?.crop || "" : "";

  const o = useMemo(() => overall({ forecast: row, drought: extra?.drought, rain30: extra?.rain30, health: extra?.health, crop: extra?.crop, role }), [row, extra, role]);
  const todo = useMemo(() => actions({ level: o.level, recent: o.recent, role, cropName }), [o.level, o.recent, role, cropName]);
  const steps = todo.filter((a) => a.icon !== "report").slice(0, o.level >= 2 ? 5 : 4);
  const tone = TONE[o.status.tone];
  const StatusIcon = STATUS_ICON[o.level];
  const { available, speaking, speak } = useSpeech(lang);

  const nextMonth = monthName(row?.target_date, lang);
  const spoken = [say(o.headline, lang), say(o.support, lang), L("What to do:", "کیا کریں:"), ...steps.map((a) => say(a.text, lang))].filter(Boolean).join(" ");

  return (
    <section className="sf-wrap" aria-label={L("Your area today", "آج آپ کا علاقہ")}>
      <div className={`sf-hero sf-level-${o.level}`} style={{ "--tone": tone.color }}>
        <div className="sf-hero-art" aria-hidden="true">
          <span className="sf-hero-icon"><StatusIcon size={44} strokeWidth={1.8} /></span>
          {o.level === 0 && <span className="sf-rays" />}
        </div>
        <div className="sf-hero-text">
          <div className="sf-hero-top">
            <span className="sf-pill">{say(o.status.label, lang)}</span>
            {placeName && <span className="sf-place">{placeName}</span>}
          </div>
          <h2 className="sf-headline">{say(o.headline, lang)}</h2>
          {say(o.support, lang) && <p className="sf-support">{say(o.support, lang)}</p>}
          <div className="sf-hero-foot">
            {nextMonth && <span>{L(`Forecast for ${nextMonth}`, `${nextMonth} کی پیش گوئی`)}</span>}
            {o.recent?.asOf && <span>{L(`Rain checked up to ${dayName(o.recent.asOf, lang)}`, `بارش ${dayName(o.recent.asOf, lang)} تک دیکھی گئی`)}</span>}
            {available && (
              <button type="button" className="sf-listen" onClick={() => speak(spoken)} aria-pressed={speaking}>
                {speaking ? <Square size={14} /> : <Volume2 size={15} />} {speaking ? L("Stop", "روکیں") : L("Listen", "سنیں")}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="sf-tiles">
        <Tile icon={CloudRain} lang={lang} item={o.next} question={nextMonth ? L(`Rain in ${nextMonth}?`, `${nextMonth} میں بارش؟`) : L("Rain next month?", "اگلے مہینے بارش؟")} />
        <Tile icon={Droplets} lang={lang} item={o.recent} question={L("Rain in the last 30 days", "پچھلے 30 دن کی بارش")} />
        <Tile icon={History} lang={lang} item={o.past} question={L("The last 6 months", "پچھلے 6 مہینے")} />
        {role !== "public" && <Tile icon={Sprout} lang={lang} item={o.crops} question={L("Crops in your area (satellite)", "آپ کے علاقے کی فصلیں (سیٹلائٹ)")} />}
      </div>

      <div className="sf-todo">
        <div className="sf-todo-head">
          <h3>{L("What should I do?", "مجھے کیا کرنا چاہیے؟")}</h3>
          <span className="sf-pill sf-pill-soft" style={{ "--tone": tone.color }}>{say(o.status.label, lang)}</span>
        </div>
        <ol className="sf-steps">
          {steps.map((a, i) => {
            const Icon = ACTION_ICON[a.icon] || CheckCircle2;
            return (
              <li key={i} style={{ "--i": i }}>
                <span className="sf-step-icon"><Icon size={17} /></span>
                <span className="sf-step-text">{say(a.text, lang)}</span>
                {a.link && <Link to={a.link} className="sf-step-link">{L("Open", "کھولیں")} <ChevronRight size={14} className="sf-flip" /></Link>}
              </li>
            );
          })}
        </ol>
        <div className="sf-todo-actions">
          {role === "farmer" && <Link to="/farmer/schedule" className="sf-btn sf-btn-main"><CalendarClock size={16} /> {L("My irrigation plan", "میرا آبپاشی پلان")}</Link>}
          <Link to={role === "farmer" ? "/farmer/alerts" : "/public/alerts"} className="sf-btn"><Megaphone size={16} /> {L("Official alerts", "سرکاری الرٹس")}</Link>
          <Link to={role === "farmer" ? "/farmer/complaints" : "/public/complaint"} className="sf-btn"><Wrench size={16} /> {L("Report a problem", "مسئلہ رپورٹ کریں")}</Link>
        </div>
      </div>

      <p className="sf-honest"><Info size={14} /> {L(
        "This is a forecast for your area, not a guarantee for your exact field. For official warnings, follow PMD and PDMA.",
        "یہ آپ کے علاقے کی پیش گوئی ہے، آپ کے کھیت کی ضمانت نہیں۔ سرکاری وارننگ کے لیے PMD اور PDMA پر عمل کریں۔",
      )}</p>
    </section>
  );
}
