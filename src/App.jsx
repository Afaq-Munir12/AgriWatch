import { Component, lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import CommandPalette from "./components/CommandPalette";
import OAuthResumeGuard from "./components/OAuthResumeGuard";
import MotionEffects from "./components/PortalMotion";

import Home from "./pages/Home";
const Login = lazyPage(() => import("./pages/Login"));
const Signup = lazyPage(() => import("./pages/Signup"));
const CompleteProfile = lazyPage(() => import("./pages/CompleteProfile"));
const AuthCallback = lazyPage(() => import("./pages/AuthCallback"));
const ForgotPassword = lazyPage(() => import("./pages/ForgotPassword"));
const ResetPassword = lazyPage(() => import("./pages/ResetPassword"));
const GuestDashboard = lazyPage(() => import("./pages/GuestDashboard"));
const DistrictDetail = lazyPage(() => import("./pages/DistrictDetail"));
const DistrictCompare = lazyPage(() => import("./pages/DistrictCompare"));
const CropCalendar = lazyPage(() => import("./pages/CropCalendar"));
const ForecastAccuracy = lazyPage(() => import("./pages/ForecastAccuracy"));

import AdminLayout from "./layouts/AdminLayout";
const Dashboard = lazyPage(() => import("./pages/admin/Dashboard"));
const DroughtMap = lazyPage(() => import("./pages/admin/DroughtMap"));
const Predictions = lazyPage(() => import("./pages/admin/Predictions"));
const Alerts = lazyPage(() => import("./pages/admin/Alerts"));
const Complaints = lazyPage(() => import("./pages/admin/Complaints"));
import RequireAdminAuth from "./components/RequireAdminAuth";
import RequirePortalAuth from "./components/RequirePortalAuth";
import AdminPortalLayout from "./layouts/AdminPortalLayout";
const AdminPortalLogin = lazyPage(() => import("./pages/adminportal/AdminPortalLogin"));
const AdminPortalOverview = lazyPage(() => import("./pages/adminportal/AdminPortalOverview"));
const AdminPortalRequests = lazyPage(() => import("./pages/adminportal/AdminPortalRequests"));
const AdminPortalUsers = lazyPage(() => import("./pages/adminportal/AdminPortalUsers"));
const AdminPortalReports = lazyPage(() => import("./pages/adminportal/AdminPortalReports"));
const AdminPortalComplaints = lazyPage(() => import("./pages/adminportal/AdminPortalComplaints"));
const AdminPortalIssues = lazyPage(() => import("./pages/adminportal/AdminPortalIssues"));
const ReportIssue = lazyPage(() => import("./pages/shared/ReportIssue"));
const Reports = lazyPage(() => import("./pages/admin/Reports"));
const AdminSettings = lazyPage(() => import("./pages/admin/Settings"));

import FarmerLayout from "./layouts/FarmerLayout";
const FarmerHome = lazyPage(() => import("./pages/farmer/FarmerHome"));
const CropRecommendations = lazyPage(() => import("./pages/farmer/CropRecommendations"));
const IrrigationPlanner = lazyPage(() => import("./v3/IrrigationPlanner"));
const YieldRisk = lazyPage(() => import("./pages/farmer/YieldRisk"));
const FarmerAlerts = lazyPage(() => import("./pages/farmer/FarmerAlerts"));
const FarmerComplaints = lazyPage(() => import("./pages/farmer/FarmerComplaints"));
const FarmerSettings = lazyPage(() => import("./pages/farmer/FarmerSettings"));

import PublicLayout from "./layouts/PublicLayout";
const PublicHome = lazyPage(() => import("./pages/public/PublicHome"));
const RegionalMap = lazyPage(() => import("./pages/public/RegionalMap"));
const PublicAlerts = lazyPage(() => import("./pages/public/PublicAlerts"));
const CommunityReports = lazyPage(() => import("./pages/public/CommunityReports"));
const Awareness = lazyPage(() => import("./pages/public/Awareness"));
const PublicSettings = lazyPage(() => import("./pages/public/PublicSettings"));
const PublicComplaint = lazyPage(() => import("./pages/public/PublicComplaint"));

// Every page except the home page downloads only when it is opened, so the first
// visit loads a small bundle instead of the whole portal.
function PageLoading() {
  return <div className="aw-page-loading" role="status" aria-label="Loading"><span className="btn-spinner !border-primary/30 !border-t-primary" /></div>;
}
// After a new deployment an open tab may ask for page files that no longer exist:
// reload once to pick up the new version instead of showing a blank page.
function loadWithRetry(load) {
  return load().then((m) => {
    try { sessionStorage.removeItem("aw_chunk_reload"); } catch { /* storage unavailable */ }
    return m;
  }).catch((e) => {
    let tried = true;
    try { tried = sessionStorage.getItem("aw_chunk_reload") === "1"; sessionStorage.setItem("aw_chunk_reload", "1"); } catch { /* storage unavailable */ }
    if (!tried) { window.location.reload(); return new Promise(() => {}); }
    throw e;
  });
}
class PageErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="aw-page-loading" role="alert">
        <div className="text-center space-y-3">
          <p className="font-semibold">This page could not be loaded.</p>
          <p className="text-sm text-ink/60">Check your internet connection and try again.</p>
          <button className="bg-primary text-white px-4 py-2 rounded-lg" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
function lazyPage(load) {
  const C = lazy(() => loadWithRetry(load));
  return function LazyPage(props) {
    return <PageErrorBoundary><Suspense fallback={<PageLoading />}><C {...props} /></Suspense></PageErrorBoundary>;
  };
}

export default function App() {
  return (
    <BrowserRouter>
      <OAuthResumeGuard />
      <CommandPalette />
      <MotionEffects />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/complete-profile" element={<CompleteProfile />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/auth/reset-password" element={<ResetPassword />} />
        <Route path="/guest" element={<GuestDashboard />} />

        {/* Admin portal — full-system oversight: access requests, user directory, reports. Separate Google-account login from the phone/OTP login above. */}
        <Route path="/admin-portal/login" element={<AdminPortalLogin />} />
        <Route element={<RequireAdminAuth />}>
          <Route element={<AdminPortalLayout />}>
            <Route path="/admin-portal" element={<AdminPortalOverview />} />
            <Route path="/admin-portal/requests" element={<AdminPortalRequests />} />
            <Route path="/admin-portal/complaints" element={<AdminPortalComplaints />} />
            <Route path="/admin-portal/issues" element={<AdminPortalIssues />} />
            <Route path="/admin-portal/users" element={<AdminPortalUsers />} />
            <Route path="/admin-portal/reports" element={<AdminPortalReports />} />
          </Route>
        </Route>

        {/* NDMA Officer portal — protected by an approved NDMA session + fresh portal access grant. */}
        <Route element={<RequirePortalAuth role="pdma" />}>
          <Route element={<AdminLayout />}>
            <Route path="/pdma" element={<Dashboard />} />
            <Route path="/pdma/district/:id" element={<DistrictDetail />} />
            <Route path="/pdma/compare" element={<DistrictCompare />} />
            <Route path="/pdma/map" element={<DroughtMap />} />
            <Route path="/pdma/predictions" element={<Predictions />} />
            <Route path="/pdma/alerts" element={<Alerts />} />
            <Route path="/pdma/accuracy" element={<ForecastAccuracy />} />
            <Route path="/pdma/complaints" element={<Complaints />} />
            <Route path="/pdma/report-issue" element={<ReportIssue role="pdma" />} />
            <Route path="/pdma/reports" element={<Reports />} />
            <Route path="/pdma/settings" element={<AdminSettings />} />
          </Route>
        </Route>

        <Route element={<RequirePortalAuth role="farmer" />}>
          <Route element={<FarmerLayout />}>
            <Route path="/farmer" element={<FarmerHome />} />
            <Route path="/farmer/district/:id" element={<DistrictDetail />} />
            <Route path="/farmer/crops" element={<CropRecommendations />} />
            {/* Water calculator and forecast accuracy were removed from the farmer portal:
                old links and bookmarks land on the irrigation schedule / home instead. */}
            <Route path="/farmer/irrigation" element={<Navigate to="/farmer/schedule" replace />} />
            <Route path="/farmer/water" element={<Navigate to="/farmer/schedule" replace />} />
            <Route path="/farmer/schedule" element={<IrrigationPlanner />} />
            <Route path="/farmer/yield-risk" element={<YieldRisk />} />
            <Route path="/farmer/alerts" element={<FarmerAlerts />} />
            <Route path="/farmer/accuracy" element={<Navigate to="/farmer" replace />} />
            <Route path="/farmer/complaints" element={<FarmerComplaints />} />
            <Route path="/farmer/report-issue" element={<ReportIssue role="farmer" />} />
            <Route path="/farmer/calendar" element={<CropCalendar />} />
            <Route path="/farmer/settings" element={<FarmerSettings />} />
          </Route>
        </Route>

        <Route element={<RequirePortalAuth role="public" />}>
          <Route element={<PublicLayout />}>
            <Route path="/public" element={<PublicHome />} />
            <Route path="/public/district/:id" element={<DistrictDetail />} />
            <Route path="/public/map" element={<RegionalMap />} />
            <Route path="/public/alerts" element={<PublicAlerts />} />
            <Route path="/public/accuracy" element={<ForecastAccuracy />} />
            <Route path="/public/reports" element={<CommunityReports />} />
            <Route path="/public/complaint" element={<PublicComplaint />} />
            <Route path="/public/report-issue" element={<ReportIssue role="public" />} />
            <Route path="/public/awareness" element={<Awareness />} />
            <Route path="/public/calendar" element={<CropCalendar />} />
            <Route path="/public/settings" element={<PublicSettings />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}