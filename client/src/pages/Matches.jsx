import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FileUser, Gauge, RefreshCw, Search, Sparkles } from "lucide-react";
import { Alert, Button, Card, EmptyState, PageHeader, Skeleton } from "../components/ui";
import { Pagination } from "../components/jobs/JobTable";
import { AgentOff, PostingActions, PostingModal, ScoreMeter, SourceLink, postingMeta, useCapabilities } from "../components/agent/PostingParts";
import { useToast } from "../context/ToastContext";
import useDebounce from "../hooks/useDebounce";
import useFetch from "../hooks/useFetch";
import useTask from "../hooks/useTask";
import { cvApi, matchesApi } from "../services/agent";
import { errorMessage, cn } from "../lib/format";

function Skills({ label, items, muted }) {
  if (!items?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[13px] text-muted mr-1">{label}</span>
      {items.slice(0, 8).map((s) => <span key={s} className={cn("badge border", muted ? "border-dashed border-border-strong text-muted" : "border-border")}>{s}</span>)}
      {items.length > 8 && <span className="text-[13px] text-muted">and {items.length - 8} more</span>}
    </div>
  );
}

function Explanation({ e }) {
  const block = (title, items) => items?.length > 0 && (
    <div><p className="font-medium">{title}</p><ul className="list-disc pl-5 mt-1 space-y-0.5 text-muted">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>
  );
  return (
    <div className="mt-4 rounded-lg border border-border bg-surface-2/50 p-4 text-sm space-y-3">
      <p>{e.summary}</p>
      {block("Strong points", e.strengths)}
      {block("Gaps", e.gaps)}
      {block("Before you apply", e.tips)}
      <p className="text-[13px] text-muted">Written by Claude. It can be wrong.</p>
    </div>
  );
}

function MatchCard({ m, caps, onOpen }) {
  const toast = useToast();
  const [explanation, setExplanation] = useState(m.explanation);
  const [busy, setBusy] = useState(false);
  const p = m.posting;

  const explain = async () => {
    setBusy(true);
    try {
      setExplanation(await matchesApi.explain(p._id));
    } catch (err) {
      toast.error(errorMessage(err, "Claude could not explain this match"));
    }
    setBusy(false);
  };

  return (
    <Card as="li" className="p-4 sm:p-5">
      <div className="flex gap-4">
        <ScoreMeter score={m.score} />
        <div className="min-w-0 flex-1">
          <button className="text-left font-medium hover:underline underline-offset-4 rounded-sm" onClick={() => onOpen(p)}>{p.title}</button>
          <p className="text-sm text-muted">{p.company}{postingMeta(p) && ` · ${postingMeta(p)}`}</p>
          <p className="text-sm mt-2">{m.reason}</p>
          <div className="mt-2 space-y-1.5">
            <Skills label="You have" items={m.matched} />
            <Skills label="Missing" items={m.missing} muted />
          </div>
          {m.flags?.length > 0 && <p className="text-[13px] text-warning mt-2">{m.flags.join(" · ")}</p>}
          {explanation && <Explanation e={explanation} />}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <SourceLink posting={p} />
            <div className="flex flex-wrap gap-2">
              {caps.explain && !explanation && <Button variant="ghost" size="sm" onClick={explain} loading={busy}>{!busy && <Sparkles className="size-4" aria-hidden />} Explain</Button>}
              <PostingActions posting={p} caps={caps} />
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function Matches() {
  const toast = useToast();
  const caps = useCapabilities();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(null);
  const get = (k, d = "") => params.get(k) || d;
  const minScore = get("min", "40");
  const page = Math.max(1, Number(get("page")) || 1);
  const search = useDebounce(get("search"), 300);
  const set = (u) => setParams((prev) => {
    const n = new URLSearchParams(prev);
    for (const [k, v] of Object.entries({ page: "", ...u })) v ? n.set(k, v) : n.delete(k);
    return n;
  }, { replace: true });

  const { data: cv, loading: cvLoading } = useFetch(() => cvApi.get(), []);
  const { data, loading, error, reload } = useFetch(() => matchesApi.list({ minScore, search, jobType: get("jobType"), page }), [minScore, search, get("jobType"), page]);
  const { running, start } = useTask((t) => {
    if (t.status === "failed") toast.error(t.error || "Matching failed");
    else toast.success(`${t.result?.matched ?? 0} ads scored`);
    reload();
  });

  const run = async () => {
    try {
      start((await matchesApi.run()).task.id);
    } catch (err) {
      toast.error(errorMessage(err, "Matching could not start"));
    }
  };
  const ready = cv?.status === "ready";
  const runButton = <Button onClick={run} loading={running} disabled={!ready || !caps.agent}>{!running && <RefreshCw className="size-4" aria-hidden />} {running ? "Scoring ads" : data?.total ? "Score again" : "Score job ads"}</Button>;

  if (!cvLoading && !ready)
    return (
      <>
        <PageHeader title="Matches" subtitle="How well each job ad fits your CV." />
        <AgentOff caps={caps} />
        <EmptyState icon={FileUser} title={cv?.status === "processing" ? "Your CV is being read" : "Add your CV first"} text="Every ad gets a score from 0 to 100 with a short reason, based on your skills and experience." action={<Button asChild><Link to="/cv">Go to My CV</Link></Button>} />
      </>
    );

  return (
    <>
      <PageHeader title="Matches" subtitle="Scored from your CV with fixed rules: 50% skills, 30% level, 20% similar text." actions={runButton} />
      <AgentOff caps={caps} />

      <div className="flex flex-wrap gap-2 mb-4">
        <div className="relative flex-1 min-w-52">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" aria-hidden />
          <input type="search" className="input pl-9" placeholder="Search matches" aria-label="Search matches" value={get("search")} onChange={(e) => set({ search: e.target.value })} />
        </div>
        <select aria-label="Minimum score" className="input w-auto" value={minScore} onChange={(e) => set({ min: e.target.value })}>
          {[["1", "Any score"], ["40", "40% and up"], ["60", "60% and up"], ["75", "75% and up"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Job type" className="input w-auto" value={get("jobType")} onChange={(e) => set({ jobType: e.target.value })}>
          <option value="">Any type</option>
          {["Remote", "Hybrid", "Onsite"].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <Alert className="mb-4" action={<Button variant="secondary" size="sm" onClick={() => reload()}>Retry</Button>}>{error}</Alert>

      {(loading && !data) || cvLoading ? (
        <div className="space-y-2" role="status" aria-label="Loading matches">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 w-full" />)}</div>
      ) : data?.total === 0 ? (
        <EmptyState icon={Gauge} title={running ? "Scoring ads" : "No matches to show"} text={running ? "This takes a few seconds." : "Score the job ads, or choose a lower minimum score."} action={!running && runButton} />
      ) : (
        data && (
          <div className={cn("transition-opacity", (loading || running) && "opacity-60")}>
            <p className="text-sm text-muted mb-3">{data.total} matches</p>
            <ul className="space-y-2">{data.items.map((m) => <MatchCard key={m._id + m.updatedAt} m={m} caps={caps} onOpen={setOpen} />)}</ul>
            <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onPage={(n) => { set({ page: String(n) }); window.scrollTo(0, 0); }} />
          </div>
        )
      )}
      <PostingModal posting={open} caps={caps} onClose={() => setOpen(null)} />
    </>
  );
}
