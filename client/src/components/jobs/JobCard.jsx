import { memo } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Star, Video } from "lucide-react";
import { CompanyAvatar, PriorityBadge, StatusBadge } from "../ui";
import JobMenu from "./JobMenu";
import { fmtSalary, fmtDate, fmtDateTime, todayKey, toDateInput, cn } from "../../lib/format";

// the one thing to do next for this job: upcoming interview, or follow-up
export function nextAction(job) {
  const now = new Date();
  const interview = (job.interviews || []).map((i) => new Date(i.date)).filter((d) => d >= now).sort((a, b) => a - b)[0];
  if (interview) return { type: "interview", text: `Interview ${fmtDateTime(interview)}` };
  if (job.followUpDate && (job.status === "Applied" || job.status === "Interview")) {
    const due = toDateInput(job.followUpDate) <= todayKey();
    return { type: "followup", due, text: `${due ? "Follow up, due" : "Follow up"} ${fmtDate(job.followUpDate, { year: undefined })}` };
  }
  return null;
}

// used on the board, and as the list item on phones (showStatus)
function JobCard({ job, draggable = false, showStatus = false, ...actions }) {
  const next = nextAction(job);
  const meta = [job.location, job.jobType, fmtSalary(job)].filter(Boolean);
  const Icon = next?.type === "interview" ? Video : CalendarClock;

  return (
    <article
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", job._id);
        e.dataTransfer.effectAllowed = "move";
        e.currentTarget.style.opacity = "0.5";
      }}
      onDragEnd={(e) => { e.currentTarget.style.opacity = ""; }}
      className={cn(
        "group relative rounded-lg border border-border bg-surface p-3 shadow-xs transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-sm",
        draggable && "cursor-grab active:cursor-grabbing"
      )}
    >
      <div className="flex items-start gap-2.5">
        <CompanyAvatar name={job.company} size="size-8" />
        <div className="min-w-0 flex-1">
          <Link to={`/jobs/${job._id}`} draggable={false} className="block text-sm font-medium leading-snug rounded-sm line-clamp-2 after:absolute after:inset-0">
            {job.role}
          </Link>
          <p className="text-[13px] text-muted truncate">{job.company}</p>
        </div>
        {job.starred && <Star className="size-3.5 mt-1 shrink-0 fill-amber-500 text-amber-500" aria-label="Starred" />}
        <JobMenu job={job} {...actions} className="relative z-10 size-7 -mt-1 -mr-1" />
      </div>

      {meta.length > 0 && <p className="mt-2 text-[13px] text-muted">{meta.join(", ")}</p>}

      {(next || showStatus || job.priority === "High" || job.matchScore != null) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {showStatus && <StatusBadge status={job.status} />}
          {job.priority === "High" && <PriorityBadge priority="High" />}
          {job.matchScore != null && <span className="badge border border-border">{job.matchScore}% match</span>}
          {next && (
            <p className={cn("text-[13px] inline-flex items-center gap-1.5", next.due ? "font-medium text-danger" : "text-fg")}>
              <Icon className="size-3.5 shrink-0" aria-hidden /> {next.text}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

export default memo(JobCard);
