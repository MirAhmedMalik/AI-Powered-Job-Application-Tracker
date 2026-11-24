import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { Button, PageLoader } from "../ui";

function Offline({ onRetry }) {
  return (
    <main className="min-h-dvh grid place-items-center px-6">
      <div className="max-w-sm" role="alert">
        <h1 className="text-2xl font-semibold tracking-tight">Can't reach the server</h1>
        <p className="text-muted mt-2">You are still logged in. Check your connection, or wait a minute if the server is waking up.</p>
        <Button className="mt-6" onClick={onRetry}>Try again</Button>
      </div>
    </main>
  );
}

// only logged-in users can see the page
export function ProtectedRoute({ children }) {
  const { user, loading, offline, retry, exitTo } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader full />;
  if (!user && offline) return <Offline onRetry={retry} />;
  // chose to log out: do not remember the page for the next person who logs in
  if (!user && exitTo) return <Navigate to={exitTo} replace />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

// login / register: already logged in -> go to the page you wanted, or the dashboard
export function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader full />;
  // demo visitors may open these pages to create a real account
  if (user && !user.isDemo) return <Navigate to={location.state?.from || "/dashboard"} replace />;
  return children;
}
