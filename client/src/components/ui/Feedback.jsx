import { AlertCircle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { cn } from "../../lib/format";

export function Spinner({ className = "size-4" }) {
  return <Loader2 className={cn("animate-spin", className)} aria-hidden />;
}

// centered spinner for a whole page or panel
export function PageLoader({ full = false, label = "Loading" }) {
  return (
    <div className={cn("grid place-items-center text-muted", full ? "min-h-dvh" : "py-24")} role="status" aria-label={label}>
      <Spinner className="size-5" />
    </div>
  );
}

export function Skeleton({ className = "" }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

const TONES = {
  danger: { cls: "border-danger/25 bg-danger-soft text-danger", icon: AlertCircle },
  success: { cls: "border-success/25 bg-success/8 text-success", icon: CheckCircle2 },
  info: { cls: "border-border bg-surface-2 text-fg", icon: Info },
};

// inline message inside a form or page
export function Alert({ tone = "danger", children, action, className = "" }) {
  if (!children) return null;
  const { cls, icon: Icon } = TONES[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-sm", cls, className)}
    >
      <Icon className="size-4 shrink-0 mt-0.5" aria-hidden />
      <div className="flex-1 min-w-0">{children}</div>
      {action}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="card flex flex-col items-center text-center px-6 py-16 animate-fade-in">
      {Icon && (
        <div className="size-10 rounded-lg border border-border bg-surface-2 text-muted grid place-items-center mb-4">
          <Icon className="size-5" aria-hidden />
        </div>
      )}
      <h3 className="font-semibold">{title}</h3>
      {text && <p className="text-sm text-muted mt-1 max-w-sm">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
