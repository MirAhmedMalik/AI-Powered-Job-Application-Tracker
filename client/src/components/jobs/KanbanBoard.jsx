import { useState } from "react";
import { Link } from "react-router-dom";
import JobCard from "./JobCard";
import { Button } from "../ui";
import { STATUSES, STATUS_HEX } from "../../lib/constants";
import { cn } from "../../lib/format";

// One column per status. Drag a card to change its status, or use the card menu (touch, keyboard).
// totals = real number of jobs per column (the server sends only the first cards).
export default function KanbanBoard({ jobs, totals, onMore, onStatus, ...actions }) {
  const [overColumn, setOverColumn] = useState("");

  const onDrop = (e, status) => {
    e.preventDefault();
    setOverColumn("");
    const id = e.dataTransfer.getData("text/plain");
    const job = jobs.find((j) => j._id === id);
    if (job && job.status !== status) onStatus(job, status);
  };

  return (
    <div className="flex xl:grid xl:grid-cols-5 gap-4 overflow-x-auto snap-x snap-mandatory xl:snap-none scroll-px-4 -mx-4 px-4 sm:mx-0 sm:px-0 pb-2">
      {STATUSES.map((status) => {
        const columnJobs = jobs.filter((j) => j.status === status);
        const total = totals[status];
        const hidden = total - columnJobs.length;
        return (
          <section
            key={status}
            aria-label={`${status} column, ${total} jobs`}
            onDragOver={(e) => {
              e.preventDefault();
              if (overColumn !== status) setOverColumn(status);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setOverColumn("");
            }}
            onDrop={(e) => onDrop(e, status)}
            className={cn(
              "snap-start shrink-0 w-[84vw] sm:w-72 xl:w-auto min-w-0 min-h-64 rounded-2xl p-2 transition-colors",
              overColumn === status ? "bg-accent-soft ring-2 ring-inset ring-ring/40" : "bg-surface-2/60"
            )}
          >
            <header className="flex items-center gap-2 h-9 px-2">
              <span className="size-2 rounded-full" style={{ background: STATUS_HEX[status] }} aria-hidden />
              <h2 className="font-medium text-sm">{status}</h2>
              <span className="text-sm text-muted tabular-nums">{total}</span>
            </header>

            <div className="space-y-2">
              {columnJobs.map((job) => (
                <JobCard key={job._id} job={job} draggable onStatus={onStatus} {...actions} />
              ))}
              {hidden > 0 && onMore && (
                <Button variant="ghost" size="sm" className="w-full" onClick={onMore}>Show more ({hidden} left)</Button>
              )}
              {hidden > 0 && !onMore && (
                <Button asChild variant="ghost" size="sm" className="w-full">
                  <Link to={`/jobs?view=list&status=${status}`}>See all {total} in the list</Link>
                </Button>
              )}
              {columnJobs.length === 0 && <p className="text-[13px] text-muted text-center py-10">Drop a job here</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
