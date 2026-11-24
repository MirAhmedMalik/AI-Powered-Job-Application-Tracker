import { Link, useNavigate } from "react-router-dom";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { Button, CompanyAvatar, StatusBadge, StarButton, Table, TBody, TD, TH, THead, TR } from "../ui";
import JobCard, { nextAction } from "./JobCard";
import JobMenu from "./JobMenu";
import { fmtDate, fmtSalary, cn } from "../../lib/format";

// header that sorts on the server. options: sort values in click order.
function SortTH({ label, sort, options, onSort, className }) {
  const i = options.findIndex((o) => o.value === sort);
  const active = options[i];
  const next = options[(i + 1) % options.length].value;
  const Icon = active?.dir === "ascending" ? ArrowUp : ArrowDown;
  return (
    <TH className={className} aria-sort={active ? active.dir : "none"}>
      <button onClick={() => onSort(next)} className="inline-flex items-center gap-1 rounded-sm hover:text-fg transition-colors">
        {label}
        <Icon className={cn("size-3.5", !active && "opacity-0")} aria-hidden />
      </button>
    </TH>
  );
}

const BY_COMPANY = [{ value: "company", dir: "ascending" }];
const BY_DATE = [{ value: "newest", dir: "descending" }, { value: "oldest", dir: "ascending" }];

// List view: table on desktop, cards on phones
export default function JobTable({ jobs, sort, onSort, onStar, ...actions }) {
  const navigate = useNavigate();

  return (
    <>
      <div className="md:hidden grid gap-2">
        {jobs.map((job) => <JobCard key={job._id} job={job} showStatus onStar={onStar} {...actions} />)}
      </div>

      <div className="hidden md:block">
        <Table label="Jobs">
          <THead>
            <tr>
              <TH className="w-10 pr-0" srOnly>Starred</TH>
              <SortTH label="Job" sort={sort} options={BY_COMPANY} onSort={onSort} />
              <TH>Status</TH>
              <TH className="hidden lg:table-cell">Next step</TH>
              <TH className="hidden xl:table-cell">Location</TH>
              <TH className="hidden 2xl:table-cell">Salary</TH>
              <SortTH label="Applied" sort={sort} options={BY_DATE} onSort={onSort} />
              <TH className="w-12" srOnly>Actions</TH>
            </tr>
          </THead>
          <TBody>
            {jobs.map((job) => {
              const next = nextAction(job);
              return (
                <TR
                  key={job._id}
                  onClick={(e) => {
                    // the row is a shortcut; the link inside is the accessible way in
                    if (!e.defaultPrevented && e.currentTarget.contains(e.target) && !e.target.closest("button,a")) navigate(`/jobs/${job._id}`);
                  }}
                >
                  <TD className="pr-0"><StarButton starred={job.starred} onClick={() => onStar(job)} /></TD>
                  <TD>
                    <div className="flex items-center gap-3 min-w-0">
                      <CompanyAvatar name={job.company} size="size-8" />
                      <div className="min-w-0">
                        <Link to={`/jobs/${job._id}`} className="font-medium hover:underline underline-offset-4 block truncate max-w-60">{job.role}</Link>
                        <p className="text-[13px] text-muted truncate max-w-60">{job.company}{job.source && `, via ${job.source}`}</p>
                      </div>
                    </div>
                  </TD>
                  <TD><StatusBadge status={job.status} /></TD>
                  <TD className={cn("hidden lg:table-cell text-[13px] whitespace-nowrap", next?.due ? "font-medium text-danger" : "text-muted")}>{next?.text}</TD>
                  <TD className="hidden xl:table-cell text-muted">{[job.location, job.jobType].filter(Boolean).join(", ")}</TD>
                  <TD className="hidden 2xl:table-cell text-muted whitespace-nowrap tabular-nums">{fmtSalary(job)}</TD>
                  <TD className="text-muted whitespace-nowrap tabular-nums">{fmtDate(job.appliedDate)}</TD>
                  <TD className="pl-0"><JobMenu job={job} onStar={onStar} {...actions} /></TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </div>
    </>
  );
}

export function Pagination({ page, pages, total, limit, onPage }) {
  if (total === 0) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <nav className="flex items-center justify-between gap-3 mt-4" aria-label="Pagination">
      <p className="text-sm text-muted tabular-nums">{from} to {to} of {total}</p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="size-4" aria-hidden /> Previous
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next <ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
