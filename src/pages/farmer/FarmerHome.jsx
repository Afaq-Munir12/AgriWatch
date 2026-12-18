import PortalForecast from "../../v3/PortalForecast";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Topbar from "../../components/Topbar";
import { useLanguage } from "../../i18n/LanguageContext";
import Card, { SeverityBadge } from "../../components/Card";
import { SkeletonStatCard } from "../../components/Skeleton";
import { getAlerts } from "../../services/alertsService";
import { useMyProfile } from "../../hooks/useMyProfile";
import { localizeCropName, localizeFarmSize } from "../../utils/localizeAgriculture";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarDays,
  CloudRain,
  Droplets,
  Gauge,
  Leaf,
  MapPinned,
  MessageSquareWarning,
  ScanLine,
  Sprout,
  Waves,
} from "lucide-react";

function getSeverity(riskLevel) {
  const level = String(riskLevel || "").toLowerCase();
  if (level === "severe") return "Extreme";
  if (level === "high") return "Severe";
  if (level === "moderate") return "Moderate";
  return "Normal";
}

function formatMonth(dateValue, lang) {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return dateValue;
  return date.toLocaleDateString(lang === "ur" ? "ur-PK" : "en-US", { month: "short" });
}

const severityTheme = {
  Normal: { labelKey: "fhConditionsStable", tone: "normal" },
  Moderate: { labelKey: "fhMonitorCrops", tone: "moderate" },
  Severe: { labelKey: "fhPreventiveAction", tone: "severe" },
  Extreme: { labelKey: "fhUrgentResponse", tone: "extreme" },
};

export default function FarmerHome() {
  const { t, lang } = useLanguage();
  const { user, profile, loading: profileLoading, error: profileError } = useMyProfile();

  const [prediction, setPrediction] = useState(null);
  const [history, setHistory] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loadingPrediction, setLoadingPrediction] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingAlerts, setLoadingAlerts] = useState(true);
  const [predictionError, setPredictionError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [alertsError, setAlertsError] = useState("");

  const farmerName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    "";
  const firstName = farmerName ? farmerName.split(" ")[0] : t("roleFarmerLabel");
  const farmerDistrict = profile?.district?.trim() || "";

  const farmerCrops = useMemo(() => {
    if (Array.isArray(profile?.crops)) {
      return profile.crops
        .map((crop) => typeof crop === "string" ? crop : crop?.crop_name || crop?.name || crop?.crop || "")
        .filter(Boolean);
    }
    return profile?.crop ? [profile.crop] : [];
  }, [profile]);

  const farmerCropText = farmerCrops.length ? farmerCrops.map((crop) => localizeCropName(crop, t, lang)).join(", ") : t("fhCropNotSet");
  const farmerFarmSize = profile?.farm_size ? localizeFarmSize(profile.farm_size, t, lang) : t("fhFarmSizeNotSet");

  useEffect(() => {
    if (profileLoading) return;
    if (!farmerDistrict) {
      setPrediction(null);
      setHistory([]);
      setAlerts([]);
      setLoadingPrediction(false);
      setLoadingHistory(false);
      setLoadingAlerts(false);
      setPredictionError(t("fhDistrictMissing"));
      return;
    }

    let cancelled = false;

    async function loadAlerts() {
      try {
        setLoadingAlerts(true);
        setAlertsError("");
        const response = await getAlerts({ audience: "farmers", limit: 50 });
        if (!cancelled) setAlerts(response);
      } catch (err) {
        if (!cancelled) {
          setAlerts([]);
          setAlertsError(err.message || t("fhUnableAlerts"));
        }
      } finally {
        if (!cancelled) setLoadingAlerts(false);
      }
    }

    // Forecast + history now come from <PortalForecast /> (V3 API).
    // The old loadPrediction()/loadHistory() helpers were removed in the V3
    // update but their calls were left behind, crashing this page.
    setLoadingPrediction(false);
    setLoadingHistory(false);
    loadAlerts();
    return () => { cancelled = true; };
  }, [farmerDistrict, profileLoading]);

  const latestAlert = useMemo(() => {
    if (!farmerDistrict) return null;
    const normalized = farmerDistrict.toLowerCase().replace(/\s+district$/i, "").trim();
    return alerts
      .filter((alert) => alert.national || String(alert.district || "").toLowerCase().replace(/\s+district$/i, "").trim() === normalized)
      .sort((a, b) => new Date(b.created_at || b.date || 0) - new Date(a.created_at || a.date || 0))[0] || null;
  }, [alerts, farmerDistrict]);

  if (profileLoading) {
    return (
      <>
        <Topbar title="" subtitle="" contentLoading />
        <main className="p-4 sm:p-6 lg:p-8 space-y-6 farmer-dashboard" dir={lang === "ur" ? "rtl" : "ltr"} aria-busy="true">
          <section className="bg-surface border border-line rounded-[28px] p-6 sm:p-8 min-h-[300px] shadow-sm">
            <div className="grid lg:grid-cols-[1.15fr_.85fr] gap-7 h-full">
              <div className="space-y-5">
                <div className="skeleton h-7 w-56 rounded-full" />
                <div className="space-y-3 pt-3">
                  <div className="skeleton h-3 w-40" />
                  <div className="skeleton h-11 w-52" />
                  <div className="skeleton h-4 w-72 max-w-full" />
                </div>
                <div className="flex gap-3 pt-2">
                  <div className="skeleton h-12 w-40 rounded-xl" />
                  <div className="skeleton h-12 w-32 rounded-xl" />
                </div>
              </div>
              <div className="border border-line rounded-2xl p-5 space-y-5">
                <div className="skeleton h-3 w-40" />
                <div className="skeleton h-9 w-24" />
                <div className="skeleton h-2 w-full rounded-full" />
                <div className="grid grid-cols-2 gap-3 pt-3">
                  <div className="skeleton h-16 rounded-xl" />
                  <div className="skeleton h-16 rounded-xl" />
                </div>
              </div>
            </div>
          </section>
          <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <SkeletonStatCard /><SkeletonStatCard /><SkeletonStatCard /><SkeletonStatCard />
          </section>
          <section className="grid xl:grid-cols-[1.65fr_.85fr] gap-4">
            <div className="bg-surface border border-line rounded-xl p-5 h-[330px]">
              <div className="skeleton h-5 w-48" />
              <div className="skeleton h-3 w-64 mt-3" />
              <div className="skeleton h-[230px] w-full mt-5 rounded-xl" />
            </div>
            <div className="bg-surface border border-line rounded-xl p-5 h-[330px]">
              <div className="skeleton h-5 w-36" />
              <div className="skeleton h-20 w-full mt-5 rounded-xl" />
              <div className="skeleton h-20 w-full mt-3 rounded-xl" />
            </div>
          </section>
        </main>
      </>
    );
  }

  if (profileError) {
    return (
      <>
        <Topbar title={t("roleFarmer")} subtitle="AgriWatch" />
        <main className="p-4 sm:p-8">
          <Card><div className="flex items-start gap-3"><AlertTriangle className="text-red-500" size={20} /><div><p className="font-semibold">{t("fhProfileLoadError")}</p><p className="text-sm text-ink/50 mt-1">{t("fhProfileLoadErrorSub")}</p></div></div></Card>
        </main>
      </>
    );
  }

  return (
    <>
      <Topbar
        title={`${t("welcomeGreeting")}, ${firstName}`}
        subtitle={farmerDistrict ? `${farmerDistrict} · ${farmerCropText} · ${farmerFarmSize}` : `${farmerCropText} · ${farmerFarmSize}`}
      />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 farmer-dashboard" dir={lang === "ur" ? "rtl" : "ltr"}>
        <PortalForecast role="farmer" />
        <section>
          <Card className="farmer-alert-card animate-fade-up animation-delay-200">
            <div className="flex items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2"><span className="farmer-alert-icon"><Bell size={16} /></span><div><p className="font-display font-semibold">{t("latestAlert")}</p><p className="text-[11px] text-ink/40 mt-0.5">{t("fhPdmaNotification")}</p></div></div>
              <Link to="/farmer/alerts" className="text-xs font-semibold text-primary hover:underline">{t("commonViewAll")}</Link>
            </div>

            {loadingAlerts ? <p className="text-sm text-ink/40">{t("fhLoadingAlerts")}</p> : alertsError ? <div><p className="text-sm text-ink/50">{t("fhUnableAlerts")}</p><p className="text-xs text-red-500 mt-2">{alertsError}</p></div> : latestAlert ? (
              <div className="farmer-alert-body">
                <SeverityBadge level={latestAlert.severity} />
                <p className="text-sm text-ink/75 mt-4 leading-relaxed">{latestAlert.message}</p>
                <div className="mt-5 pt-4 border-t border-line flex items-center justify-between text-xs text-ink/40"><span className="font-mono">{latestAlert.date}</span><span className="text-primary font-semibold">{latestAlert.status || t("statusActive")}</span></div>
              </div>
            ) : (
              <div className="farmer-empty-alert"><Bell size={24} /><p className="text-sm font-semibold mt-3">{t("noActiveAlerts")}</p><p className="text-xs text-ink/40 mt-1">{t("fhNoAlertsForDistrict", { district: farmerDistrict || t("commonYourDistrict") })}</p></div>
            )}
          </Card>
        </section>

        <section className="animate-fade-up animation-delay-300">
          <div className="flex items-end justify-between gap-4 mb-4"><div><p className="font-display text-lg font-semibold">{t("fhQuickActions")}</p><p className="text-xs text-ink/45 mt-1">{t("fhQuickActionsSub")}</p></div></div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <QuickAction to="/farmer/crops" icon={Sprout} title={t("fhCropRecommendations")} body={t("fhCropRecommendationsSub")} openLabel={t("commonOpen")} />
            <QuickAction to="/farmer/schedule" icon={Waves} title={t("fhIrrigationSchedule")} body={t("fhIrrigationScheduleSub")} openLabel={t("commonOpen")} />
            <QuickAction to="/farmer/yield-risk?tab=calendar" icon={CalendarDays} title={t("fhCropCalendar")} body={t("fhCropCalendarSub")} openLabel={t("commonOpen")} />
            <QuickAction to="/farmer/complaints" icon={MessageSquareWarning} title={t("fhReportDamage")} body={t("fhReportDamageSub")} openLabel={t("commonOpen")} />
          </div>
        </section>
      </main>
    </>
  );
}

function FarmerMetric({ icon: Icon, label, value, note, progress, liveLabel = "LIVE" }) {
  return (
    <div className="farmer-metric-card">
      <div className="flex items-start justify-between gap-3"><div className="farmer-metric-icon"><Icon size={18} /></div><span className="farmer-metric-live">{liveLabel}</span></div>
      <p className="text-xs text-ink/45 mt-5">{label}</p>
      <p className="font-display text-xl sm:text-2xl font-semibold mt-1">{value}</p>
      <div className="farmer-metric-track mt-4"><span style={{ width: `${progress}%` }} /></div>
      <p className="text-[11px] text-ink/35 mt-2">{note}</p>
    </div>
  );
}

function QuickAction({ to, icon: Icon, title, body, openLabel = "Open" }) {
  return (
    <Link to={to} className="farmer-quick-card group">
      <div className="farmer-quick-icon"><Icon size={19} /></div>
      <p className="font-semibold text-sm mt-4">{title}</p>
      <p className="text-xs text-ink/45 leading-relaxed mt-1.5">{body}</p>
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary mt-4">{openLabel} <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" /></span>
    </Link>
  );
}
