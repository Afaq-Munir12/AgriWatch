import { useEffect } from "react";
import { PortalOutlet } from "../components/PortalMotion";
import { warmForecastData } from "../v3/api";
import Sidebar from "../components/Sidebar";
import MobileTabBar from "../components/MobileTabBar";
import { MobileNavProvider } from "../components/MobileNavContext";
import {
  LayoutDashboard, Map, Bell, BookOpen, CalendarDays, FileWarning, Settings, MessageSquarePlus, Bug, Target,
} from "lucide-react";

const navItems = [
  { to: "", labelKey: "navHome", icon: LayoutDashboard },
  { to: "/map", labelKey: "navRegionalMap", icon: Map },
  { to: "/alerts", labelKey: "navAlerts", icon: Bell },
  { to: "/accuracy", labelKey: "navAccuracy", icon: Target },
  { to: "/reports", labelKey: "navCommunityReports", icon: FileWarning },
  { to: "/complaint", labelKey: "navSubmitReport", icon: MessageSquarePlus },
  { to: "/report-issue", labelKey: "navReportIssue", icon: Bug },
  { to: "/awareness", labelKey: "navAwareness", icon: BookOpen },
  { to: "/calendar", labelKey: "navCropCalendar", icon: CalendarDays },
  { to: "/settings", labelKey: "navSettings", icon: Settings },
];

// Bottom tab bar on phones: the most-used pages (the rest are under "More").
const TABS = [
  { to: "", icon: LayoutDashboard, en: "Home", ur: "ہوم" },
  { to: "/map", icon: Map, en: "Map", ur: "نقشہ" },
  { to: "/alerts", icon: Bell, en: "Alerts", ur: "الرٹس" },
  { to: "/complaint", icon: MessageSquarePlus, en: "Report", ur: "رپورٹ" },
];

export default function PublicLayout() {
  // start the shared forecast download while the portal shell paints
  useEffect(() => { warmForecastData(["rainfall_drought"]); }, []);
  return (
    <MobileNavProvider>
    <div data-portal="public" className="dashboard-shell flex min-h-screen bg-paper">
      <MobileTabBar tabs={TABS} basePath="/public" />
      <Sidebar navItems={navItems} roleLabelKey="rolePublic" basePath="/public" />
      <div className="flex-1 min-w-0 dashboard-content">
        <PortalOutlet portal="public" />
      </div>
    </div>
    </MobileNavProvider>
  );
}
