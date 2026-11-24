import { Suspense } from "react";
import { Link, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import TryDemoButton from "../demo/TryDemoButton";
import { Button, Logo, PageLoader } from "../ui";
import AppLayout from "./AppLayout";
import ThemeToggle from "./ThemeToggle";

// Pages that are open to everyone: the app frame when logged in, a simple header otherwise.
// (Job ads must stay readable without an account: a rule of the job sources.)
export default function AdaptiveLayout() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader full />;
  if (user) return <AppLayout />;
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-border bg-bg/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
          <Logo />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Button asChild variant="ghost"><Link to="/login">Log in</Link></Button>
            <TryDemoButton variant="secondary" className="hidden sm:inline-flex" />
          </div>
        </div>
      </header>
      <main id="main" className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-16">
        <Suspense fallback={<PageLoader label="Loading page" />}><Outlet /></Suspense>
      </main>
    </div>
  );
}
