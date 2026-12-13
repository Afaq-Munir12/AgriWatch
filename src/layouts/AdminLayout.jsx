import { useEffect } from "react";
import { PortalOutlet } from "../components/PortalMotion";
import { warmForecastData } from "../v3/api";
import Sidebar from "../components/Sidebar";
import MobileTabBar from "../components/MobileTabBar";
import { MobileNavProvider } from "../components/MobileNavContext";
import {
  LayoutDashboard, Map, TrendingUp, Bell, FileWarning, FileText, GitCompare, Settings, Bug, Target,
} from "lucide-react";

// NDMA Officer portal — a signed-in officer's day-to-day tools: drought
// monitoring, alerts, and farmer complaints for their assigned area.
// User/officer directory and access-request approvals live in the separate
// Admin Portal (/admin-portal) only.
const navItems = [
  { to: "", labelKey: "navOverview", icon: LayoutDashboard },
  { to: "/map", labelKey: "navDroughtMap", icon: Map },
  { to: "/compare", labelKey: "navCompare", icon: GitCompare },
  { to: "/predictions", labelKey: "navPredictions", icon: TrendingUp },
  { to: "/accuracy", labelKey: "navAccuracy", icon: Target },
  { to: "/alerts", labelKey: "navAlerts", icon: Bell },
  { to: "/complaints", labelKey: "navComplaints", icon: FileWarning },
  { to: "/reports", labelKey: "navReports", icon: FileText },
  { to: "/report-issue", labelKey: "navReportIssue", icon: Bug },
  { to: "/settings", labelKey: "navSettings", icon: Settings },
];

// Bottom tab bar on phones: the most-used pages (the rest are under "More").
const TABS = [
  { to: "", icon: LayoutDashboard, en: "Overview", ur: "جائزہ" },
  { to: "/map", icon: Map, en: "Map", ur: "نقشہ" },
  { to: "/alerts", icon: Bell, en: "Alerts", ur: "الرٹس" },
  { to: "/complaints", icon: FileWarning, en: "Complaints", ur: "شکایات" },
];

export default function AdminLayout() {
  // start the shared forecast download while the portal shell paints
  useEffect(() => { warmForecastData(["rainfall_drought", "drought_now"]); }, []);
  return (
    <MobileNavProvider>
    <div data-portal="pdma" className="dashboard-shell flex min-h-screen bg-paper">
      <MobileTabBar tabs={TABS} basePath="/pdma" />
      <Sidebar navItems={navItems} roleLabelKey="roleAdmin" basePath="/pdma" />
      <div className="flex-1 min-w-0 dashboard-content">
        <PortalOutlet portal="pdma" />
      </div>
    </div>
    </MobileNavProvider>
  );
}
