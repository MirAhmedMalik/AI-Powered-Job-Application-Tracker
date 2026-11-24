import { useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, CalendarRange } from "lucide-react";
import { Alert, Button, Card, EmptyState, PageHeader, SectionTitle, Segmented, Skeleton, StatCard } from "../components/ui";
import { BarList, PipelineBar, SourceTable, TableView } from "../components/charts/Charts";
import WeeklyChart from "../components/charts/WeeklyChart";
import useFetch from "../hooks/useFetch";
import { jobsApi } from "../services/jobs";
import { cn } from "../lib/format";

const RANGES = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "all", label: "All time" },
];

export default function Analytics() {
  const [range, setRange] = useState("all");
  const { data: stats, loading, error, reload } = useFetch(() => jobsApi.stats(range === "all" ? {} : { days: range }), [range]);
  const first = loading && !stats; // first load shows skeletons, a range change keeps the old charts

  const header = (
    <PageHeader
      title="Analytics"
      subtitle="Which applications get replies, and where they come from."
      actions={<Segmented label="Date range" value={range} onChange={setRange} options={RANGES} />}
    />
  );

  if (stats?.total === 0 && !loading)
    return (
      <>
        {header}
        {range === "all" ? (
          <EmptyState
            icon={BarChart3}
            title="No data yet"
            text="Charts appear after you add a few applications."
            action={<Button asChild><Link to="/jobs?new=1">Add job</Link></Button>}
          />
        ) : (
          <EmptyState
            icon={CalendarRange}
            title={`No applications in the last ${range} days`}
            text="Choose a longer period to see earlier applications."
            action={<Button variant="secondary" onClick={() => setRange("all")}>Show all time</Button>}
          />
        )}
      </>
    );

  const card = (title, children, className = "") => (
    <Card className={cn("p-5 min-w-0", className)}>
      <SectionTitle>{title}</SectionTitle>
      {first || !stats ? <Skeleton className="h-56 w-full" /> : children()}
    </Card>
  );

  return (
    <>
      {header}
      <Alert className="mb-4" action={<Button variant="secondary" size="sm" onClick={() => reload()}>Retry</Button>}>{error}</Alert>

      <div className={cn("transition-opacity", loading && !first && "opacity-60")} aria-busy={loading}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <StatCard loading={first} label="Applications" value={stats?.total ?? 0} hint={`${stats?.active ?? 0} still open`} />
          <StatCard loading={first} label="Reply rate" value={`${stats?.responseRate ?? 0}%`} hint={`${stats?.responded ?? 0} companies replied`} />
          <StatCard loading={first} label="Interview rate" value={`${stats?.interviewRate ?? 0}%`} hint={`${stats?.interviewed ?? 0} reached an interview`} />
          <StatCard
            loading={first}
            label="Typical wait for a reply"
            value={stats?.medianDaysToReply == null ? "No data" : `${stats.medianDaysToReply} ${stats.medianDaysToReply === 1 ? "day" : "days"}`}
            hint="Median, first reply"
          />
        </div>

        <div className="grid lg:grid-cols-5 gap-4">
          {card(
            `Applications per week`,
            () => (
              <>
                <WeeklyChart data={stats.perWeek} />
                <TableView columns={["Week of", "Applications"]} rows={stats.perWeek.map((w) => [w.week, w.count])} />
              </>
            ),
            "lg:col-span-3"
          )}
          {card(
            "How far applications get",
            () => <BarList data={stats.funnel} total={stats.total} note="Counts every job that ever reached a stage, even if it was rejected later." />,
            "lg:col-span-2"
          )}
          {card(
            "Source quality",
            () => (
              <>
                <SourceTable data={stats.bySource} />
                {stats.bySource.some((s) => s.count < 3) && <p className="text-[13px] text-muted mt-4">Faded rows have fewer than 3 applications, so their rate means little.</p>}
              </>
            ),
            "lg:col-span-3"
          )}
          <div className="lg:col-span-2 min-w-0 space-y-4">
            {card("Where things stand now", () => <PipelineBar data={stats.byStatus} total={stats.total} />)}
            {card("Job type", () => <BarList data={stats.byJobType} total={stats.total} />)}
          </div>
        </div>
      </div>
    </>
  );
}
