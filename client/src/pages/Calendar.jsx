import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, CalendarClock, Video } from "lucide-react";
import { Alert, Button, PageHeader, SectionTitle, Skeleton } from "../components/ui";
import UpcomingList from "../components/jobs/UpcomingList";
import useFetch from "../hooks/useFetch";
import { jobsApi } from "../services/jobs";
import { buildEvents } from "../lib/events";
import { todayKey, cn } from "../lib/format";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

// "2026-11-24" + n days, as ISO
const shiftDay = (key, n) => new Date(new Date(key + "T00:00:00Z").getTime() + n * 86400000).toISOString();

// 6x7 grid of days for a month (Monday first)
function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(year, month, 1 - offset + i);
    return { key: keyOf(d.getFullYear(), d.getMonth(), d.getDate()), day: d.getDate(), inMonth: d.getMonth() === month };
  });
}

export default function CalendarPage() {
  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(todayKey());
  const days = monthGrid(cursor.y, cursor.m);
  // the visible weeks, with a day of room on both sides for time zones
  const { data: jobs, loading, error, reload } = useFetch(
    () => jobsApi.events(shiftDay(days[0].key, -1), shiftDay(days[41].key, 2)),
    [cursor.y, cursor.m]
  );
  const { data: soonJobs, loading: soonLoading } = useFetch(
    () => jobsApi.events(shiftDay(todayKey(), -1), shiftDay(todayKey(), 60)),
    []
  );

  const events = useMemo(() => buildEvents(jobs || []), [jobs]);
  const byDay = useMemo(() => {
    const map = {};
    for (const e of events) (map[e.key] ||= []).push(e);
    return map;
  }, [events]);

  const today = todayKey();
  const monthLabel = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const move = (delta) =>
    setCursor(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  const goToday = () => {
    setCursor({ y: now.getFullYear(), m: now.getMonth() });
    setSelected(today);
  };

  const upcoming = buildEvents(soonJobs || []).filter((e) => e.key >= today).slice(0, 8);
  const selectedEvents = byDay[selected] || [];
  const selectedLabel = new Date(selected + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <PageHeader title="Calendar" subtitle="Follow-ups and interviews in one place." />
      <Alert className="mb-4" action={<Button variant="secondary" size="sm" onClick={() => reload()}>Retry</Button>}>{error}</Alert>

      <div className="grid lg:grid-cols-3 gap-4 sm:gap-6">
        <section className="card p-4 sm:p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-bold text-lg" aria-live="polite">{monthLabel}</h2>
            <div className="flex items-center gap-1">
              <button className="btn btn-secondary btn-sm" onClick={goToday}>Today</button>
              <button className="btn btn-ghost btn-icon" onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft className="size-5" /></button>
              <button className="btn btn-ghost btn-icon" onClick={() => move(1)} aria-label="Next month"><ChevronRight className="size-5" /></button>
            </div>
          </div>

          <div className="flex gap-4 text-xs text-muted mb-3">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-blue-500" aria-hidden /> Follow-up</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-amber-500" aria-hidden /> Interview</span>
          </div>

          {loading && !jobs ? (
            <Skeleton className="h-96 w-full" />
          ) : (
            <div role="grid" aria-label={monthLabel}>
              <div role="row" className="grid grid-cols-7 mb-1">
                {WEEKDAYS.map((d) => (
                  <div key={d} role="columnheader" className="text-center text-xs font-semibold text-muted py-1">
                    <span className="sm:hidden">{d[0]}</span><span className="hidden sm:inline">{d}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {days.map((d) => {
                  const list = byDay[d.key] || [];
                  const isToday = d.key === today;
                  const isSel = d.key === selected;
                  return (
                    <button
                      key={d.key}
                      role="gridcell"
                      aria-selected={isSel}
                      aria-label={`${d.key}${list.length ? `, ${list.length} events` : ""}`}
                      onClick={() => setSelected(d.key)}
                      className={cn(
                        "min-h-14 sm:min-h-24 rounded-xl p-1 sm:p-1.5 text-left flex flex-col transition-colors border",
                        isSel ? "border-primary bg-primary-soft" : "border-transparent hover:bg-surface-2",
                        !d.inMonth && "opacity-40"
                      )}
                    >
                      <span
                        className={cn(
                          "text-xs font-semibold size-6 grid place-items-center rounded-full self-center sm:self-start",
                          isToday && "bg-primary text-primary-fg"
                        )}
                      >
                        {d.day}
                      </span>
                      {/* phones: dots; bigger screens: chips */}
                      <span className="flex sm:hidden gap-0.5 justify-center mt-1">
                        {list.slice(0, 3).map((e) => (
                          <span key={e.id} className={cn("size-1.5 rounded-full", e.type === "interview" ? "bg-amber-500" : "bg-blue-500")} />
                        ))}
                      </span>
                      <span className="hidden sm:flex flex-col gap-0.5 mt-1 min-w-0">
                        {list.slice(0, 2).map((e) => (
                          <span
                            key={e.id}
                            className={cn(
                              "text-[11px] leading-tight truncate rounded px-1 py-0.5 font-medium",
                              e.type === "interview" ? "bg-amber-500/15 text-amber-800 dark:text-amber-200" : "bg-blue-500/10 text-blue-800 dark:text-blue-200"
                            )}
                          >
                            {e.job.company}
                          </span>
                        ))}
                        {list.length > 2 && <span className="text-[11px] text-muted px-1">+{list.length - 2} more</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <div className="space-y-4 sm:space-y-6">
          <section className="card p-5">
            <SectionTitle>{selectedLabel}</SectionTitle>
            {selectedEvents.length === 0 ? (
              <p className="text-sm text-muted">Nothing on this day.</p>
            ) : (
              <ul className="space-y-2">
                {selectedEvents.map((e) => (
                  <li key={e.id}>
                    <Link to={`/jobs/${e.job._id}`} className="flex items-center gap-3 rounded-xl border border-border p-3 hover:border-primary/40 transition-colors">
                      {e.type === "interview" ? <Video className="size-4 text-amber-600 dark:text-amber-400" aria-hidden /> : <CalendarClock className="size-4 text-blue-600 dark:text-blue-400" aria-hidden />}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{e.title}</p>
                        <p className="text-xs text-muted truncate">
                          {e.job.role}
                          {e.type === "interview" && ` · ${e.date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card p-5">
            <SectionTitle>Coming up</SectionTitle>
            {soonLoading ? <Skeleton className="h-40 w-full" /> : <UpcomingList events={upcoming} empty="Nothing coming up. Add a follow-up date or interview to a job." />}
          </section>
        </div>
      </div>
    </>
  );
}
