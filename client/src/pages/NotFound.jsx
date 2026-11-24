import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Button, Logo } from "../components/ui";

export default function NotFound() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <div className="min-h-dvh flex flex-col px-4 sm:px-8 py-4">
      <header className="h-10 flex items-center"><Logo /></header>
      <main className="flex-1 grid place-items-center">
        <div className="w-full max-w-md animate-fade-in">
          <p className="text-sm text-muted tabular-nums">404</p>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">Page not found</h1>
          <p className="text-muted mt-2">
            Nothing lives at <span className="text-fg font-medium break-all">{pathname}</span>. The link may be old, or the address has a typo.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild><Link to={user ? "/dashboard" : "/"}>{user ? "Go to dashboard" : "Go to home page"}</Link></Button>
            <Button variant="secondary" onClick={() => navigate(-1)}>Go back</Button>
          </div>
        </div>
      </main>
    </div>
  );
}
