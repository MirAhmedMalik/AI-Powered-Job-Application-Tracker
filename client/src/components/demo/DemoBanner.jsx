import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { Button } from "../ui";

function timeLeft(until) {
  const min = Math.max(0, Math.ceil((new Date(until) - Date.now()) / 60000));
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
}

// thin bar on top of every page while the demo account is open
export default function DemoBanner() {
  const { user } = useAuth();
  const [, tick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="lg:pl-60">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-accent-soft px-4 sm:px-6 lg:px-8 py-2">
        <p className="text-[13px] min-w-0">
          <span className="font-medium">Demo account.</span>{" "}
          <span className="text-muted">
            <span className="hidden sm:inline">Sample data that only you can see. Change anything. </span>
            Resets in {timeLeft(user.demoExpiresAt)}.
          </span>
        </p>
        <Button asChild size="sm"><Link to="/register">Create account</Link></Button>
      </div>
    </div>
  );
}
