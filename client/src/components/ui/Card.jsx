import { cn } from "../../lib/format";
import { Skeleton } from "./Feedback";

export function Card({ as: As = "section", className = "", ...props }) {
  return <As className={cn("card", className)} {...props} />;
}

export function SectionTitle({ children, action }) {
  return (
    <div className="flex items-center justify-between gap-2 mb-4">
      <h2 className="font-semibold">{children}</h2>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-muted text-sm mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, loading }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 text-muted">
        <p className="text-sm">{label}</p>
        {Icon && <Icon className="size-4" aria-hidden />}
      </div>
      {loading ? (
        <Skeleton className="h-8 w-20 mt-2" />
      ) : (
        <p className="text-2xl sm:text-[28px] font-semibold tracking-tight mt-1 tabular-nums">{value}</p>
      )}
      {hint && !loading && <p className="text-[13px] text-muted mt-1">{hint}</p>}
    </div>
  );
}
