import { PortalOutlet } from "../components/PortalMotion";
import Sidebar from "../components/Sidebar";
import { MobileNavProvider } from "../components/MobileNavContext";
import {
  LayoutDashboard, Sprout, Droplets, CalendarClock, MessageCircle, TrendingDown, Bell, FileWarning, CalendarDays, Settings, Bug, Target,
} from "lucide-react";

const navItems = [
  { to: "", labelKey: "navHome", icon: LayoutDashboard },
  { to: "/assistant", labelKey: "navAssistant", icon: MessageCircle },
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

export default function FarmerLayout() {
  return (
    <MobileNavProvider>
    <div data-portal="farmer" className="dashboard-shell flex min-h-screen bg-paper">
      <Sidebar navItems={navItems} roleLabelKey="roleFarmer" basePath="/farmer" />
      <div className="flex-1 min-w-0 dashboard-content">
        <PortalOutlet portal="farmer" />
      </div>
    </div>
    </MobileNavProvider>
  );
}
