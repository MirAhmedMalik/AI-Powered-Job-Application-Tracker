import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Gauge, MessagesSquare, Plus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Alert, Button, Card, CompanyAvatar, EmptyState, PageHeader, SectionTitle, Skeleton, StatCard, StatusBadge } from "../components/ui";
import { PipelineBar } from "../components/charts/Charts";
import JobFormModal from "../components/jobs/JobFormModal";
import UpcomingList from "../components/jobs/UpcomingList";
import useFetch from "../hooks/useFetch";
import useJobActions from "../hooks/useJobActions";
import { jobsApi } from "../services/jobs";
import { buildEvents } from "../lib/events";
import { fmtDate, todayKey } from "../lib/format";

// the chart library is big: load it after the page is on screen
const WeeklyChart = lazy(() => import("../components/charts/WeeklyChart"));

const dayFromNow = (n) => new Date(Date.now() + n * 86400000).toISOString();

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const AI_LINKS = [
  { to: "/ai?tool=match", icon: Gauge, label: "Check CV match" },
  { to: "/ai?tool=cover", icon: FileText, label: "Write a cover letter" },
  { to: "/ai?tool=questions", icon: MessagesSquare, label: "Practise interview questions" },
];

const RowSkeleton = () => (
  <div className="space-y-3" aria-hidden>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
);

// one sentence that says what needs doing
function summary(stats, upcoming) {
  if (!stats) return "Loading your applications";
  const today = todayKey();
  const due = upcoming.filter((e) => e.type === "followup" && e.key <= today).length;
  const interviews = upcoming.filter((e) => e.type === "interview").length;
  const parts = [];
  if (due) parts.push(`${due} follow-up${due > 1 ? "s" : ""} due`);
  if (interviews) parts.push(`${interviews} interview${interviews > 1 ? "s" : ""} in the next two weeks`);
  return parts.length ? `${parts.join(" and ")}.` : "Nothing is due right now.";
}

export default function Dashboard() {
  const { user } = useAuth();
  const [editing, setEditing] = useState(null);

  const { data, loading, error, reload } = useFetch(
    () => Promise.all([jobsApi.list({ page: 1, limit: 6, sort: "added" }), jobsApi.events(dayFromNow(-1), dayFromNow(15), true), jobsApi.stats()]),
    []
  );
  const recent = data?.[0].items || [];
  const eventJobs = data?.[1];
  const stats = data?.[2] || null;
  const actions = useJobActions(useCallback(() => reload({ silent: true }), [reload]));

  // overdue follow-ups + everything in the next 14 days
  const upcoming = useMemo(() => {
    const today = todayKey();
    const limit = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const now = new Date();
    return buildEvents(eventJobs || []).filter((e) => (e.type === "followup" ? e.key <= limit : e.key >= today && e.date >= now && e.key <= limit));
  }, [eventJobs]);

  const firstName = user?.name?.split(" ")[0];
  const first = loading && !data;
  const addButton = <Button onClick={() => setEditing({})}><Plus className="size-4" aria-hidden /> Add job</Button>;
  const header = <PageHeader title={`${greeting()}, ${firstName}`} subtitle={summary(stats, upcoming)} actions={addButton} />;
  const modal = <JobFormModal job={editing} onClose={() => setEditing(null)} onSave={actions.save} />;

  if (stats?.total === 0 && !stats.saved)
    return (
      <>
        <PageHeader title={`Welcome, ${firstName}`} subtitle="Your dashboard fills in as you add applications." />
        <EmptyState
          icon={Plus}
          title="Add your first application"
          text="Start with the last job you applied to. Set a follow-up date and you get an email that day."
          action={addButton}
        />
        {modal}
      </>
    );

  const thisWeek = stats?.perWeek?.at(-1)?.count ?? 0;
  const lastWeek = stats?.perWeek?.at(-2)?.count ?? 0;

  return (
    <>
      {header}
      <Alert className="mb-4" action={<Button variant="secondary" size="sm" onClick={() => reload()}>Retry</Button>}>{error}</Alert>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <StatCard loading={first} label="Applications" value={stats?.total ?? 0} hint={`${thisWeek} this week, ${lastWeek} last week`} />
        <StatCard loading={first} label="Reply rate" value={`${stats?.responseRate ?? 0}%`} hint={`${stats?.responded ?? 0} companies replied`} />
        <StatCard loading={first} label="Interview rate" value={`${stats?.interviewRate ?? 0}%`} hint={`${stats?.interviewed ?? 0} reached an interview`} />
        <StatCard loading={first} label="Offers" value={stats?.offers ?? 0} hint={`${stats?.active ?? 0} applications still open`} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* what to do next: first on phones, right column on desktop */}
        <div className="min-w-0 space-y-4 lg:order-2">
          <Card className="p-5">
            <SectionTitle action={<Link to="/calendar" className="link text-sm">Calendar</Link>}>Up next</SectionTitle>
            {first ? (
              <RowSkeleton />
            ) : (
              <UpcomingList
                events={upcoming.slice(0, 6)}
                empty="No follow-ups or interviews in the next two weeks."
                onDone={actions.finishFollowUp}
              />
            )}
          </Card>
          <Card className="p-5 hidden lg:block">
            <SectionTitle>Prepare</SectionTitle>
            <ul className="-mx-2">
              {AI_LINKS.map(({ to, icon: Icon, label }) => (
                <li key={to}>
                  <Link to={to} className="flex items-center gap-3 px-2 h-9 rounded-md text-sm hover:bg-surface-2 transition-colors">
                    <Icon className="size-4 text-muted" aria-hidden /> {label}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="lg:col-span-2 min-w-0 space-y-4">
          <Card className="p-5">
            <SectionTitle action={<Link to="/jobs?view=board" className="link text-sm">Open board</Link>}>Pipeline</SectionTitle>
            {first || !stats ? <Skeleton className="h-24 w-full" /> : <PipelineBar data={stats.byStatus} total={stats.total} />}
          </Card>

          <Card className="p-5">
            <SectionTitle action={<Link to="/analytics" className="link text-sm">Analytics</Link>}>Applications per week</SectionTitle>
            {first || !stats ? <Skeleton className="h-40 w-full" /> : (
              <Suspense fallback={<Skeleton className="h-40 w-full" />}>
                <WeeklyChart data={stats.perWeek} height="h-40" />
              </Suspense>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle action={<Link to="/jobs?view=list" className="link text-sm">All jobs</Link>}>Recently added</SectionTitle>
            {first ? (
              <RowSkeleton />
            ) : (
              <ul className="-mx-2">
                {recent.map((job) => (
                  <li key={job._id}>
                    <Link to={`/jobs/${job._id}`} className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-surface-2/60 transition-colors">
                      <CompanyAvatar name={job.company} size="size-8" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{job.role}</p>
                        <p className="text-[13px] text-muted truncate">{job.company}, applied {fmtDate(job.appliedDate, { year: undefined })}</p>
                      </div>
                      <StatusBadge status={job.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      {modal}
    </>
  );
}
