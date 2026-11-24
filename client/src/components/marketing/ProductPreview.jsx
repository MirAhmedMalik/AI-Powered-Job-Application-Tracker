import { BarChart3, Briefcase, CalendarClock, CalendarDays, LayoutDashboard, MapPin, Search, Sparkles, Video } from "lucide-react";
import { CompanyAvatar, StatusBadge, LogoMark } from "../ui";
import { STATUS_HEX } from "../../lib/constants";
import { cn } from "../../lib/format";

// Static pictures of the product for the public pages, drawn with the real components.
// All names here are invented. Everything is aria-hidden: it repeats what the text says.

const COLUMNS = [
  {
    status: "Applied",
    jobs: [
      { company: "Northwind Labs", role: "Frontend intern", place: "Lahore, hybrid", note: "Follow up tomorrow", icon: CalendarClock },
      { company: "Pixel Forge", role: "MERN stack intern", place: "Remote" },
      { company: "Harbor Analytics", role: "Data engineer intern", place: "Karachi, onsite" },
    ],
  },
  {
    status: "Interview",
    jobs: [
      { company: "CloudNest", role: "Software engineer intern", place: "Remote", note: "Thu, 3:00 PM", icon: Video },
      { company: "Lumen Health", role: "React developer", place: "Islamabad, hybrid" },
    ],
  },
  { status: "Offer", jobs: [{ company: "Bytecraft", role: "Full stack developer", place: "Remote" }] },
  { status: "Rejected", jobs: [{ company: "Meridian Systems", role: "Backend engineer", place: "Lahore, onsite" }] },
];

const NAV = [
  [LayoutDashboard, "Dashboard"],
  [Briefcase, "Jobs"],
  [CalendarDays, "Calendar"],
  [BarChart3, "Analytics"],
  [Sparkles, "AI tools"],
];

function BoardCard({ job }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-3 shadow-xs">
      <div className="flex items-center gap-2.5">
        <CompanyAvatar name={job.company} size="size-7 hidden sm:grid" />
        <div className="min-w-0">
          <p className="text-[13px] font-medium truncate">{job.role}</p>
          <p className="text-xs text-muted truncate">{job.company}</p>
        </div>
      </div>
      <p className="mt-2.5 text-xs text-muted flex items-center gap-1.5"><MapPin className="size-3" /> {job.place}</p>
      {job.note && (
        <p className="mt-1 text-xs font-medium flex items-center gap-1.5"><job.icon className="size-3 text-muted" /> {job.note}</p>
      )}
    </div>
  );
}

// the whole app window: sidebar + board
export function BoardPreview({ className = "" }) {
  return (
    <div className={cn("rounded-2xl border border-border-strong bg-bg shadow-lg overflow-hidden select-none", className)} aria-hidden>
      <div className="flex">
        <div className="hidden md:block w-48 shrink-0 border-r border-border p-3">
          <div className="flex items-center gap-2 px-2 h-8 text-[13px] font-semibold"><LogoMark className="size-5" /> JobTracker</div>
          <div className="mt-2 flex items-center gap-2 h-8 px-2.5 rounded-md border border-border bg-surface text-xs text-muted">
            <Search className="size-3.5" /> <span className="flex-1">Search</span> <span className="kbd h-4 text-[10px]">Ctrl K</span>
          </div>
          <div className="mt-3 space-y-0.5">
            {NAV.map(([Icon, label]) => (
              <div
                key={label}
                className={cn("flex items-center gap-2 h-8 px-2.5 rounded-md text-[13px] font-medium", label === "Jobs" ? "bg-surface-2" : "text-muted")}
              >
                <Icon className={cn("size-3.5", label === "Jobs" && "text-accent")} /> {label}
              </div>
            ))}
          </div>
        </div>

        <div className="flex-1 min-w-0 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="font-semibold tracking-tight">Jobs</p>
              <p className="text-xs text-muted">7 applications</p>
            </div>
            <span className="btn btn-primary btn-sm">Add job</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {COLUMNS.map((col, i) => (
              <div key={col.status} className={cn("space-y-2", i > 1 && "hidden lg:block")}>
                <p className="flex items-center gap-2 text-[13px] font-medium h-7">
                  <span className="size-2 rounded-full" style={{ background: STATUS_HEX[col.status] }} />
                  {col.status} <span className="text-muted tabular-nums">{col.jobs.length}</span>
                </p>
                {col.jobs.map((job) => <BoardCard key={job.company} job={job} />)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const WEEK = [
  { icon: CalendarClock, title: "Follow up with Northwind Labs", sub: "Frontend intern", when: "Tomorrow" },
  { icon: Video, title: "Technical round at CloudNest", sub: "Software engineer intern", when: "Thu, 3:00 PM" },
  { icon: CalendarClock, title: "Follow up with Pixel Forge", sub: "MERN stack intern", when: "In 5 days" },
];

// "this week" list used on the login and register pages
export function WeekPreview() {
  return (
    <div className="card p-5 select-none" aria-hidden>
      <p className="text-sm font-semibold mb-3">This week</p>
      <ul className="divide-y divide-border">
        {WEEK.map((e) => (
          <li key={e.title} className="flex items-center gap-3 py-3 last:pb-0">
            <span className="size-8 rounded-lg bg-surface-2 text-muted grid place-items-center"><e.icon className="size-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">{e.title}</p>
              <p className="text-xs text-muted truncate">{e.sub}</p>
            </div>
            <span className="text-xs text-muted whitespace-nowrap">{e.when}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// reminder email
export function ReminderPreview() {
  return (
    <div className="rounded-lg border border-border bg-surface shadow-xs select-none text-sm" aria-hidden>
      <div className="px-4 py-3 border-b border-border">
        <p className="font-medium">Follow up: Frontend intern at Northwind Labs</p>
        <p className="text-xs text-muted mt-0.5">JobTracker, 9:00 AM</p>
      </div>
      <dl className="px-4 py-3 grid grid-cols-[72px_1fr] gap-y-1.5 text-[13px]">
        <dt className="text-muted">Status</dt><dd><StatusBadge status="Applied" /></dd>
        <dt className="text-muted">Contact</dt><dd>Sara, HR</dd>
        <dt className="text-muted">Notes</dt><dd>Mention the dashboard project</dd>
      </dl>
    </div>
  );
}

const FUNNEL = [["Applied", 24], ["Responded", 11], ["Interview", 6], ["Offer", 1]];

export function FunnelPreview() {
  return (
    <div className="rounded-lg border border-border bg-surface shadow-xs p-4 space-y-3 select-none" aria-hidden>
      {FUNNEL.map(([label, n]) => (
        <div key={label}>
          <div className="flex justify-between text-[13px] mb-1"><span>{label}</span><span className="tabular-nums text-muted">{n}</span></div>
          <div className="h-2 rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${(n / 24) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

export function MatchPreview() {
  const chip = "badge border border-border";
  return (
    <div className="rounded-lg border border-border bg-surface shadow-xs p-4 select-none" aria-hidden>
      <div className="flex items-baseline justify-between">
        <p className="text-3xl font-semibold tracking-tight tabular-nums">78%</p>
        <p className="text-xs text-muted">Frontend intern</p>
      </div>
      <div className="h-2 rounded-full bg-surface-2 mt-2"><div className="h-full w-[78%] rounded-full bg-success" /></div>
      <p className="text-xs text-muted mt-4 mb-1.5">On your CV</p>
      <div className="flex flex-wrap gap-1.5">{["React", "Tailwind", "REST APIs"].map((s) => <span key={s} className={chip}>{s}</span>)}</div>
      <p className="text-xs text-muted mt-3 mb-1.5">Missing</p>
      <div className="flex flex-wrap gap-1.5">{["TypeScript", "Testing"].map((s) => <span key={s} className={cn(chip, "border-dashed text-muted")}>{s}</span>)}</div>
    </div>
  );
}
