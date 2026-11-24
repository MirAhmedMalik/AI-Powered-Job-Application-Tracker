import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Download, KanbanSquare, List, Briefcase, SearchX } from "lucide-react";
import { Alert, Button, EmptyState, PageHeader, Segmented, Skeleton } from "../components/ui";
import KanbanBoard from "../components/jobs/KanbanBoard";
import JobTable, { Pagination } from "../components/jobs/JobTable";
import JobFilters from "../components/jobs/JobFilters";
import JobFormModal from "../components/jobs/JobFormModal";
import useFetch from "../hooks/useFetch";
import useDebounce from "../hooks/useDebounce";
import useJobActions from "../hooks/useJobActions";
import { jobsApi } from "../services/jobs";
import { useToast } from "../context/ToastContext";
import { errorMessage, cn } from "../lib/format";

const DEFAULTS = { search: "", status: "", jobType: "", priority: "", source: "", starred: "", sort: "newest" };
const PAGE_SIZE = 15;
const COLUMN_STEP = 25; // cards per board column before "Show more"
const COLUMN_MAX = 200; // server limit

function BoardSkeleton() {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4" role="status" aria-label="Loading jobs">
      {[3, 2, 1, 2].map((n, i) => (
        <div key={i} className="rounded-2xl bg-surface-2/60 p-2 space-y-2">
          <Skeleton className="h-5 w-24 m-2 bg-border" />
          {Array.from({ length: n }).map((_, k) => <div key={k} className="h-24 rounded-lg border border-border bg-surface animate-pulse" />)}
        </div>
      ))}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="card divide-y divide-border" role="status" aria-label="Loading jobs">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-4">
          <Skeleton className="size-8" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-6 w-20" />
        </div>
      ))}
    </div>
  );
}

export default function Jobs() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [columnLimit, setColumnLimit] = useState(COLUMN_STEP);

  const filters = useMemo(
    () => Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, params.get(k) ?? DEFAULTS[k]])),
    [params]
  );
  const view = params.get("view") || localStorage.getItem("jobsView") || "board";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const search = useDebounce(filters.search, 300);

  // update URL (filters are shareable + survive refresh)
  const setParam = useCallback(
    (updates) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(updates)) {
            if (v === "" || v == null || v === DEFAULTS[k]) next.delete(k);
            else next.set(k, v);
          }
          next.delete("new");
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );

  const onFilter = (key, value) => setParam({ [key]: value, page: "" });
  const clearFilters = () => setParam({ ...DEFAULTS, page: "" });
  const setView = (v) => {
    localStorage.setItem("jobsView", v);
    setParam({ view: v, page: "" });
  };

  // "Add job" from the command menu or another page: /jobs?new=1
  useEffect(() => {
    if (!params.get("new")) return;
    setEditing({});
    setParam({});
  }, [params, setParam]);

  const query = { ...filters, search };
  const { data, setData, loading, error, reload } = useFetch(
    () => (view === "list" ? jobsApi.list({ ...query, page, limit: PAGE_SIZE }) : jobsApi.board({ ...query, sort: "", limit: columnLimit })),
    [view, page, columnLimit, search, filters.status, filters.jobType, filters.priority, filters.source, filters.starred, filters.sort]
  );

  const jobs = useMemo(() => data?.items || [], [data]);
  const refresh = useCallback(() => reload({ silent: true }), [reload]);
  const actions = useJobActions(refresh);

  // optimistic update on screen, then save
  const patchLocal = (id, patch) =>
    setData((d) => {
      if (!d) return d;
      const before = d.items.find((j) => j._id === id);
      const next = { ...d, items: d.items.map((j) => (j._id === id ? { ...j, ...patch } : j)) };
      if (d.totals && before && patch.status && patch.status !== before.status)
        next.totals = { ...d.totals, [before.status]: d.totals[before.status] - 1, [patch.status]: d.totals[patch.status] + 1 };
      return next;
    });

  // cards are short versions of a job: load the full one before editing, or its notes would be lost
  const onEdit = async (job) => {
    try {
      setEditing(await jobsApi.get(job._id));
    } catch (err) {
      toast.error(errorMessage(err, "Could not open this job"));
    }
  };

  const onStatus = (job, status) => {
    patchLocal(job._id, { status });
    actions.changeStatus(job, status);
  };
  const onStar = (job) => {
    patchLocal(job._id, { starred: !job.starred });
    actions.toggleStar(job);
  };

  // if the page number is past the end (e.g. after delete), go back
  useEffect(() => {
    if (data?.pages && page > data.pages) setParam({ page: data.pages > 1 ? String(data.pages) : "" });
  }, [data, page, setParam]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { sort, ...rest } = query; // eslint-disable-line no-unused-vars
      await jobsApi.exportCsv(rest);
      toast.success("CSV downloaded");
    } catch (err) {
      toast.error(errorMessage(err, "Export failed"));
    }
    setExporting(false);
  };

  // after switching view, old data has the other shape until the new one loads
  const stale = data != null && (view === "list") === Boolean(data.totals);
  const hasFilters = Object.entries(filters).some(([k, v]) => k !== "sort" && v);
  const total = data?.total ?? 0;

  const cardActions = { onStatus, onStar, onEdit, onDelete: actions.remove };

  return (
    <>
      <PageHeader
        title="Jobs"
        subtitle={loading && !data ? "Loading" : `${total} ${hasFilters ? "matching " : ""}application${total === 1 ? "" : "s"}`}
        actions={
          <>
            <Button variant="secondary" onClick={exportCsv} loading={exporting} disabled={total === 0}>
              {!exporting && <Download className="size-4" aria-hidden />} Export
            </Button>
            <Button onClick={() => setEditing({})}><Plus className="size-4" aria-hidden /> Add job</Button>
          </>
        }
      />

      <JobFilters filters={filters} onChange={onFilter} onClear={clearFilters} showSort={view === "list"}>
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: "Board", icon: KanbanSquare },
            { value: "list", label: "List", icon: List },
          ]}
        />
      </JobFilters>

      <Alert className="mb-4" action={<Button variant="secondary" size="sm" onClick={() => reload()}>Retry</Button>}>{error}</Alert>

      {(loading && !data) || stale ? (
        view === "list" ? <ListSkeleton /> : <BoardSkeleton />
      ) : jobs.length === 0 && !error ? (
        hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="No matching jobs"
            text="Try a different search or clear the filters."
            action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
          />
        ) : (
          <EmptyState
            icon={Briefcase}
            title="No jobs yet"
            text="Add the last job you applied to. Company and role are enough to start."
            action={<Button onClick={() => setEditing({})}><Plus className="size-4" aria-hidden /> Add job</Button>}
          />
        )
      ) : (
        // keep the old rows on screen, slightly faded, while new ones load
        <div className={cn("transition-opacity", loading && "opacity-60")}>
          {view === "list" ? (
            <>
              <JobTable jobs={jobs} sort={filters.sort} onSort={(s) => onFilter("sort", s)} {...cardActions} />
              <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onPage={(p) => setParam({ page: String(p) })} />
            </>
          ) : (
            <KanbanBoard
              jobs={jobs}
              totals={data.totals}
              onMore={columnLimit < COLUMN_MAX ? () => setColumnLimit((n) => Math.min(COLUMN_MAX, n + COLUMN_STEP)) : null}
              {...cardActions}
            />
          )}
        </div>
      )}

      <JobFormModal job={editing} onClose={() => setEditing(null)} onSave={actions.save} />
    </>
  );
}
