import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import AppLayout from "./components/layout/AppLayout";
import AdaptiveLayout from "./components/layout/AdaptiveLayout";
import { ProtectedRoute, PublicOnlyRoute } from "./components/layout/RouteGuards";
import { PageLoader } from "./components/ui/Feedback";

// each page is its own chunk (faster first load)
const Landing = lazy(() => import("./pages/Landing"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Jobs = lazy(() => import("./pages/Jobs"));
const JobDetails = lazy(() => import("./pages/JobDetails"));
const Analytics = lazy(() => import("./pages/Analytics"));
const CalendarPage = lazy(() => import("./pages/Calendar"));
const AiTools = lazy(() => import("./pages/AiTools"));
const FindJobs = lazy(() => import("./pages/FindJobs"));
const Matches = lazy(() => import("./pages/Matches"));
const Applications = lazy(() => import("./pages/Applications"));
const ApprovalPreview = lazy(() => import("./pages/ApprovalPreview"));
const CvPage = lazy(() => import("./pages/Cv"));
const Settings = lazy(() => import("./pages/Settings"));
const NotFound = lazy(() => import("./pages/NotFound"));

const TITLES = {
  "/": "JobTracker: every application in one place",
  "/login": "Log in · JobTracker",
  "/register": "Create account · JobTracker",
  "/dashboard": "Dashboard · JobTracker",
  "/jobs": "Jobs · JobTracker",
  "/calendar": "Calendar · JobTracker",
  "/analytics": "Analytics · JobTracker",
  "/ai": "AI tools · JobTracker",
  "/find": "Find jobs · JobTracker",
  "/matches": "Matches · JobTracker",
  "/applications": "Applications · JobTracker",
  "/cv": "My CV · JobTracker",
  "/settings": "Settings · JobTracker",
};

// update the tab title + scroll to top on page change
function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = TITLES[pathname] || (pathname.startsWith("/jobs/") ? "Job details · JobTracker" : pathname.startsWith("/applications/") ? "Check application · JobTracker" : "JobTracker");
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader full />}>
      <RouteEffects />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
        <Route path="/register" element={<PublicOnlyRoute><Register /></PublicOnlyRoute>} />

        {/* logged-in area with sidebar */}
        <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/:id" element={<JobDetails />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/ai" element={<AiTools />} />
          <Route path="/matches" element={<Matches />} />
          <Route path="/applications" element={<Applications />} />
          <Route path="/applications/:id" element={<ApprovalPreview />} />
          <Route path="/cv" element={<CvPage />} />
          <Route path="/settings" element={<Settings />} />
        </Route>

        {/* open to everyone */}
        <Route element={<AdaptiveLayout />}>
          <Route path="/find" element={<FindJobs />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
