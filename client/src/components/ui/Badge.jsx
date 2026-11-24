import { Star } from "lucide-react";
import { STATUS_HEX, PRIORITY_STYLES } from "../../lib/constants";
import { avatarColor, initials, cn } from "../../lib/format";

export function Badge({ children, className = "bg-surface-2 text-muted" }) {
  return <span className={cn("badge", className)}>{children}</span>;
}

// neutral pill with a colored dot: the word carries the meaning, the color helps
export function StatusBadge({ status }) {
  return (
    <span className="badge border border-border bg-surface text-fg">
      <span className="size-2 rounded-full" style={{ background: STATUS_HEX[status] }} aria-hidden />
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  if (!priority) return null;
  return <span className={cn("badge", PRIORITY_STYLES[priority])}>{priority}</span>;
}

export function CompanyAvatar({ name, size = "size-10" }) {
  return (
    <div className={cn(size, "rounded-lg grid place-items-center font-semibold text-xs shrink-0", avatarColor(name))} aria-hidden>
      {initials(name)}
    </div>
  );
}

export function UserAvatar({ name, className = "size-8 text-xs" }) {
  return (
    <span className={cn("rounded-full bg-accent-soft text-accent grid place-items-center font-semibold shrink-0", className)} aria-hidden>
      {initials(name)}
    </span>
  );
}

export function StarButton({ starred, onClick, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!!starred}
      aria-label={starred ? "Remove from favorites" : "Add to favorites"}
      className={cn("btn btn-ghost btn-icon size-8", starred && "text-amber-500 hover:text-amber-500", className)}
    >
      <Star className={cn("size-4", starred && "fill-current")} />
    </button>
  );
}
