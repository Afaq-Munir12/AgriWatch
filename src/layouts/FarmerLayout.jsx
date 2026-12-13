import { useEffect } from "react";
import { PortalOutlet } from "../components/PortalMotion";
import { warmForecastData } from "../v3/api";
import Sidebar from "../components/Sidebar";
import MobileTabBar from "../components/MobileTabBar";
import { MobileNavProvider } from "../components/MobileNavContext";
import {
  LayoutDashboard, Sprout, Droplets, CalendarClock, TrendingDown, Bell, FileWarning, CalendarDays, Settings, Bug, Target,
} from "lucide-react";

const navItems = [
  { to: "", labelKey: "navHome", icon: LayoutDashboard },
  { to: "/crops", labelKey: "navCropRecommendations", icon: Sprout },
  { to: "/schedule", labelKey: "navIrrigationPlan", icon: CalendarClock },
  { to: "/irrigation", labelKey: "navIrrigationScheduler", icon: Droplets },
  { to: "/yield-risk", labelKey: "navYieldRisk", icon: TrendingDown },
  { to: "/alerts", labelKey: "navAlerts", icon: Bell },
  { to: "/accuracy", labelKey: "navAccuracy", icon: Target },
  { to: "/complaints", labelKey: "navComplaints", icon: FileWarning },
  { to: "/report-issue", labelKey: "navReportIssue", icon: Bug },
  { to: "/calendar", labelKey: "navCropCalendar", icon: CalendarDays },
  { to: "/settings", labelKey: "navSettings", icon: Settings },
];

// Bottom tab bar on phones: the most-used pages (the rest are under "More").
const TABS = [
  { to: "", icon: LayoutDashboard, en: "Home", ur: "ہوم" },
  { to: "/schedule", icon: CalendarClock, en: "Irrigation", ur: "آبپاشی" },
  { to: "/crops", icon: Sprout, en: "Crops", ur: "فصلیں" },
  { to: "/alerts", icon: Bell, en: "Alerts", ur: "الرٹس" },
];

export default function FarmerLayout() {
  // start the shared forecast download while the portal shell paints
  useEffect(() => { warmForecastData(["rainfall_drought"]); }, []);
  return (
    <MobileNavProvider>
    <div data-portal="farmer" className="dashboard-shell flex min-h-screen bg-paper">
      <MobileTabBar tabs={TABS} basePath="/farmer" />
      <Sidebar navItems={navItems} roleLabelKey="roleFarmer" basePath="/farmer" />
      <div className="flex-1 min-w-0 dashboard-content">
        <PortalOutlet portal="farmer" />
      </div>
    </div>
    </MobileNavProvider>
  );
}
