// Farmer portal: "Yield & crop calendar" - expected yield and the crop calendar on one page.
// Tab in the URL (?tab=calendar) so links, the home quick action and old bookmarks
// (/farmer/calendar) open the right tab.
import { useSearchParams } from "react-router-dom";
import { CalendarDays, TrendingDown } from "lucide-react";
import Topbar from "../../components/Topbar";
import { useLanguage } from "../../i18n/LanguageContext";
import YieldRisk from "./YieldRisk";
import CropCalendar from "../CropCalendar";

const TABS = [
  { id: "yield", icon: TrendingDown, en: "Expected yield", ur: "متوقع پیداوار" },
  { id: "calendar", icon: CalendarDays, en: "Crop calendar", ur: "فصل کیلنڈر" },
];

export default function YieldCalendar() {
  const { lang } = useLanguage();
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "calendar" ? "calendar" : "yield";

  const choose = (id) => {
    const next = new URLSearchParams(params);
    if (id === "yield") next.delete("tab"); else next.set("tab", id);
    setParams(next, { replace: true });
  };

  return (
    <>
      <Topbar
        title={L("Yield & crop calendar", "پیداوار اور فصل کیلنڈر")}
        subtitle={L("What your crops may produce, and what to do this month", "آپ کی فصل کی متوقع پیداوار، اور اس مہینے کیا کرنا ہے")}
      />
      <div className="yc-tabs-wrap" dir={ur ? "rtl" : "ltr"}>
        <div className="yc-tabs" role="tablist" aria-label={L("Yield and crop calendar", "پیداوار اور فصل کیلنڈر")}>
          {TABS.map(({ id, icon: Icon, en, ur: u }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`yc-tab-${id}`}
              aria-selected={tab === id}
              aria-controls="yc-panel"
              className={tab === id ? "is-on" : ""}
              onClick={() => choose(id)}
            >
              <Icon size={16} aria-hidden="true" /> {L(en, u)}
            </button>
          ))}
        </div>
      </div>
      <div id="yc-panel" role="tabpanel" aria-labelledby={`yc-tab-${tab}`}>
        {tab === "calendar" ? <CropCalendar embedded /> : <YieldRisk embedded />}
      </div>
    </>
  );
}
