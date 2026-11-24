import { Link } from "react-router-dom";
import { CalendarClock, Check, Video } from "lucide-react";
import { Button } from "../ui";
import { fmtTime, relativeDay, todayKey, cn } from "../../lib/format";

// list of follow-up / interview events (from lib/events.js).
// onDone(job) shows a "mark done" button on follow-ups that are due.
export default function UpcomingList({ events, empty = "Nothing scheduled.", onDone }) {
  if (!events.length) return <p className="text-sm text-muted py-6 text-center">{empty}</p>;
  const today = todayKey();

  return (
    <ul className="-mx-2">
      {events.map((ev) => {
        const isInterview = ev.type === "interview";
        const overdue = !isInterview && ev.key < today;
        const due = !isInterview && ev.key <= today;
        const Icon = isInterview ? Video : CalendarClock;
        const day = relativeDay(ev.key);
        return (
          <li key={ev.id} className="flex items-center gap-1 rounded-md hover:bg-surface-2/60 transition-colors">
            <Link to={`/jobs/${ev.job._id}`} className="flex items-start gap-3 min-w-0 flex-1 px-2 py-2.5 rounded-md">
              <Icon className={cn("size-4 mt-0.5 shrink-0", overdue ? "text-danger" : "text-muted")} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium truncate">
                  {isInterview ? `${ev.interview.title || "Interview"} at ${ev.job.company}` : `Follow up with ${ev.job.company}`}
                </span>
                <span className="block text-[13px] text-muted truncate">
                  <span className={cn(overdue && "text-danger font-medium")}>{overdue ? `Overdue, ${day}` : isInterview ? `${day}, ${fmtTime(ev.date)}` : day}</span>
                  {" · "}{ev.job.role}
                </span>
              </span>
            </Link>
            {onDone && due && (
              <Button variant="ghost" size="icon" className="size-8 mr-1" onClick={() => onDone(ev.job)} aria-label={`Mark follow-up with ${ev.job.company} as done`} title="Mark as done">
                <Check className="size-4" />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
