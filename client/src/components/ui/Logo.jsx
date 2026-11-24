import { Link } from "react-router-dom";

// three board columns of different heights (same drawing as public/favicon.svg)
export function LogoMark({ className = "size-7" }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#4650b8" />
      <g fill="#fff">
        <rect x="7" y="8" width="5" height="16" rx="1.5" />
        <rect x="13.5" y="8" width="5" height="11" rx="1.5" opacity=".85" />
        <rect x="20" y="8" width="5" height="6" rx="1.5" opacity=".7" />
      </g>
    </svg>
  );
}

export function Logo({ to = "/" }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-fg rounded-md">
      <LogoMark />
      <span className="text-[15px]">JobTracker</span>
    </Link>
  );
}
