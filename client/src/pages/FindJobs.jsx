import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Link2, RefreshCw, Search, SearchX } from "lucide-react";
import { Alert, Button, Card, CompanyAvatar, EmptyState, Input, Modal, PageHeader, Skeleton, Spinner } from "../components/ui";
import { Pagination } from "../components/jobs/JobTable";
import JobFormModal from "../components/jobs/JobFormModal";
import { AgentOff, PostingActions, PostingModal, SourceLink, postingMeta, sourceName, useCapabilities } from "../components/agent/PostingParts";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import useDebounce from "../hooks/useDebounce";
import useFetch from "../hooks/useFetch";
import useJobActions from "../hooks/useJobActions";
import useTask from "../hooks/useTask";
import { postingsApi } from "../services/agent";
import { errorMessage, cn } from "../lib/format";

const SOURCES = ["Remotive", "RemoteOK", "Greenhouse", "Lever", "Adzuna"];
const AGE = [["", "Any time"], ["3", "Last 3 days"], ["7", "Last week"], ["30", "Last month"]];
const KEYS = ["search", "source", "jobType", "days"];

// paste a link: Greenhouse and Lever fill in by themselves, other sites are never opened
function AddByLink({ open, onClose, onReady }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await postingsApi.resolveLink(url.trim());
      const p = r.posting;
      onReady({
        status: "Saved", link: r.url, source: r.source, note: r.note,
        ...(p && { company: p.company, role: p.title, location: p.location, jobType: p.jobType, description: p.description }),
      });
      setUrl("");
    } catch (err) {
      setError(errorMessage(err, "This link could not be read"));
    }
    setBusy(false);
  };

  return (
    <Modal open={open} onClose={onClose} size="sm" title="Add a job by link" description="Paste the address of a job ad from any site.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Alert>{error}</Alert>
        <Input label="Job link" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." autoFocus
          hint="Greenhouse and Lever links fill in by themselves. Rozee.pk, Indeed and LinkedIn are never opened automatically: you copy the details." />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!url.trim()}>Continue</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function FindJobs() {
  const { user } = useAuth();
  const toast = useToast();
  const caps = useCapabilities();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const actions = useJobActions();

  const filters = useMemo(() => Object.fromEntries(KEYS.map((k) => [k, params.get(k) || ""])), [params]);
  const page = Math.max(1, Number(params.get("page")) || 1);
  const search = useDebounce(filters.search, 300);
  const set = (updates) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries({ page: "", ...updates })) v ? next.set(k, v) : next.delete(k);
      return next;
    }, { replace: true });

  const { data, loading, error, reload } = useFetch(() => postingsApi.list({ ...filters, search, page }), [search, filters.source, filters.jobType, filters.days, page]);
  const { data: sources, reload: reloadSources } = useFetch(() => postingsApi.sources(), []);
  const { running, task, start } = useTask((t) => {
    reload({ silent: true });
    reloadSources({ silent: true });
    if (t.status === "failed") toast.error(t.error || "Refreshing failed");
  });

  // opening the page may have started a refresh on the server
  useEffect(() => {
    if (user && data?.refreshing && !running) start(data.refreshing);
  }, [user, data?.refreshing]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = async () => {
    try {
      const r = await postingsApi.refresh();
      if (r.task) start(r.task.id);
      else toast.info("The ads are up to date. Each source is read at most every few hours.");
    } catch (err) {
      toast.error(errorMessage(err, "Refreshing failed"));
    }
  };

  const credits = [...new Map((sources?.feeds || []).map((f) => [f.source, f.credit])).values()];
  const updated = (sources?.feeds || []).map((f) => f.lastRunAt).filter(Boolean).sort().at(-1);
  const filtered = KEYS.some((k) => filters[k]);

  return (
    <>
      <PageHeader
        title="Find jobs"
        subtitle={running ? `Reading job boards${task?.progress?.total ? `, ${task.progress.done} of ${task.progress.total}` : ""}` : updated ? `Updated ${new Date(updated).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : "Job ads from public job boards"}
        actions={user && (
          <>
            <Button variant="secondary" onClick={refresh} disabled={running || !caps.agent}>{running ? <Spinner /> : <RefreshCw className="size-4" aria-hidden />} Refresh</Button>
            <Button onClick={() => setLinkOpen(true)} disabled={!caps.agent}><Link2 className="size-4" aria-hidden /> Add by link</Button>
          </>
        )}
      />
      {user && <AgentOff caps={caps} />}
      {!user && <Alert tone="info" className="mb-4">You can read every ad without an account. <Link to="/register" className="link">Create one</Link> to save jobs and see how well they fit your CV.</Alert>}

      <div className="flex flex-wrap gap-2 mb-4">
        <div className="relative flex-1 min-w-52">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" aria-hidden />
          <input type="search" className="input pl-9" placeholder="Search title, company, skill or location" aria-label="Search job ads" value={filters.search} onChange={(e) => set({ search: e.target.value })} />
        </div>
        <select aria-label="Source" className="input w-auto" value={filters.source} onChange={(e) => set({ source: e.target.value })}>
          <option value="">All sources</option>
          {SOURCES.map((s) => <option key={s} value={s}>{sourceName(s)}</option>)}
        </select>
        <select aria-label="Job type" className="input w-auto" value={filters.jobType} onChange={(e) => set({ jobType: e.target.value })}>
          <option value="">Any type</option>
          {["Remote", "Hybrid", "Onsite"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Posted" className="input w-auto" value={filters.days} onChange={(e) => set({ days: e.target.value })}>
          {AGE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <Alert className="mb-4" action={<Button variant="secondary" size="sm" onClick={() => reload()}>Retry</Button>}>{error}</Alert>

      {loading && !data ? (
        <div className="space-y-2" role="status" aria-label="Loading job ads">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="card h-28 animate-pulse" />)}</div>
      ) : data?.total === 0 ? (
        <EmptyState icon={SearchX} title={filtered ? "No ads match" : running ? "Reading job boards" : "No job ads yet"}
          text={filtered ? "Try fewer words or clear the filters." : running ? "This takes about a minute the first time." : "Ads appear after the first refresh."}
          action={filtered && <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
      ) : (
        data && (
          <div className={cn("transition-opacity", loading && "opacity-60")}>
            <p className="text-sm text-muted mb-3">{data.total} ads</p>
            <ul className="space-y-2">
              {data.items.map((p) => (
                <Card as="li" key={p._id} className="p-4 sm:p-5">
                  <div className="flex gap-3">
                    <CompanyAvatar name={p.company} size="size-9 hidden sm:grid" />
                    <div className="min-w-0 flex-1">
                      <button className="text-left font-medium hover:underline underline-offset-4 rounded-sm" onClick={() => setOpen(p)}>{p.title}</button>
                      <p className="text-sm text-muted">{p.company}{postingMeta(p) && ` · ${postingMeta(p)}`}</p>
                      {p.tags?.length > 0 && <p className="text-[13px] text-muted mt-1 truncate">{p.tags.slice(0, 6).join(", ")}</p>}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <SourceLink posting={p} />
                        <PostingActions posting={p} caps={caps} />
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </ul>
            <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onPage={(n) => { set({ page: String(n) }); window.scrollTo(0, 0); }} />
          </div>
        )
      )}

      {credits.length > 0 && (
        <p className="text-[13px] text-muted mt-8">
          Job ads by {credits.map((c, i) => <span key={c.name}>{i > 0 && ", "}<a className="link" href={c.home} target="_blank" rel="noopener">{c.name}</a></span>)}.
        </p>
      )}

      <PostingModal posting={open} caps={caps} onClose={() => setOpen(null)} />
      <AddByLink open={linkOpen} onClose={() => setLinkOpen(false)} onReady={(job) => { setLinkOpen(false); setDraft(job); if (job.note) toast.info(job.note); }} />
      <JobFormModal job={draft} onClose={() => setDraft(null)} onSave={actions.save} />
    </>
  );
}
