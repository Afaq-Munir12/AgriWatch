import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, BookOpen, ChevronRight, Map as MapIcon, MessageSquareWarning, Users } from "lucide-react";
import Topbar from "../../components/Topbar";
import Card, { SeverityBadge } from "../../components/Card";
import { useLanguage } from "../../i18n/LanguageContext";
import { useCurrentProfile } from "../../supabase/useCurrentProfile";
import PortalForecast from "../../v3/PortalForecast";
import { getAlerts } from "../../services/alertsService";

const clean = (s) => String(s || "").toLowerCase().replace(/\s+district$/i, "").trim();

export default function PublicHome() {
  const { t, lang } = useLanguage();
  const ur = lang === "ur";
  const L = (en, u) => (ur ? u : en);
  const profile = useCurrentProfile("public");
  const [alert, setAlert] = useState(undefined);

  useEffect(() => {
    if (profile.loading) return undefined;
    let live = true;
    getAlerts({ audience: "public", limit: 30 })
      .then((rows) => {
        if (!live) return;
        const mine = rows.filter((a) => a.national || clean(a.district) === clean(profile.district));
        setAlert(mine.sort((a, b) => new Date(b.created_at || b.date || 0) - new Date(a.created_at || a.date || 0))[0] || null);
      })
      .catch(() => live && setAlert(null));
    return () => { live = false; };
  }, [profile.loading, profile.district]);

  const shortcuts = [
    { to: "/public/map", icon: MapIcon, title: L("Map of my area", "میرے علاقے کا نقشہ"), body: L("See every tehsil and town", "ہر تحصیل اور قصبہ دیکھیں") },
    { to: "/public/awareness", icon: BookOpen, title: L("Save water tips", "پانی بچانے کے طریقے"), body: L("Simple steps for home and animals", "گھر اور جانوروں کے لیے آسان اقدامات") },
    { to: "/public/reports", icon: Users, title: L("What people report", "لوگ کیا رپورٹ کر رہے ہیں"), body: L("Water problems near you", "آپ کے قریب پانی کے مسائل") },
    { to: "/public/complaint", icon: MessageSquareWarning, title: L("Report a problem", "مسئلہ رپورٹ کریں"), body: L("Tell officials about water shortage", "پانی کی کمی کے بارے میں حکام کو بتائیں") },
  ];

  return (
    <>
      <Topbar title={t("ptPublicHomeTitle")} subtitle={profile.district} />
      <main className="p-4 sm:p-8 space-y-6 public-page" dir={ur ? "rtl" : "ltr"}>
        <PortalForecast role="public" />

        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="farmer-alert-icon"><Bell size={16} /></span>
              <div>
                <p className="font-display font-semibold">{L("Official alert for your district", "آپ کے ضلع کے لیے سرکاری الرٹ")}</p>
                <p className="text-[11px] text-ink/45 mt-0.5">{L("Sent by NDMA / PDMA officers", "NDMA / PDMA افسران کی طرف سے")}</p>
              </div>
            </div>
            <Link to="/public/alerts" className="text-xs font-semibold text-primary hover:underline">{t("commonViewAll")}</Link>
          </div>
          {alert === undefined ? (
            <div className="skeleton h-16 rounded-xl" />
          ) : alert ? (
            <div>
              <SeverityBadge level={alert.severity} />
              <p className="text-sm text-ink/80 mt-3 leading-relaxed">{alert.message}</p>
              <p className="text-xs text-ink/45 mt-2 font-mono">{alert.date}</p>
            </div>
          ) : (
            <p className="text-sm text-ink/60">{L("No official alert for your district right now.", "اس وقت آپ کے ضلع کے لیے کوئی سرکاری الرٹ نہیں۔")}</p>
          )}
        </Card>

        <section className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {shortcuts.map(({ to, icon: Icon, title, body }) => (
            <Link key={to} to={to} className="farmer-quick-card group">
              <div className="farmer-quick-icon"><Icon size={19} /></div>
              <p className="font-semibold text-sm mt-4">{title}</p>
              <p className="text-xs text-ink/50 leading-relaxed mt-1.5">{body}</p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary mt-3">{L("Open", "کھولیں")} <ChevronRight size={13} className="sf-flip" /></span>
            </Link>
          ))}
        </section>
      </main>
    </>
  );
}
