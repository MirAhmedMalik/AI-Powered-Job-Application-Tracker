import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bookmark, BookmarkCheck, ClipboardCheck, ExternalLink } from "lucide-react";
import { Button, Modal, Skeleton, Alert } from "../ui";
import { applicationsApi, agentApi, postingsApi } from "../../services/agent";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import { errorMessage, fmtDate, cn } from "../../lib/format";

export const SOURCE_NAMES = { RemoteOK: "Remote OK" };
export const sourceName = (s) => SOURCE_NAMES[s] || s;
export const CAN_FILL = ["Greenhouse", "Lever"];

const OFF = { agent: false, apply: false, explain: false, autoSubmit: false };
// what the agent can do right now (everything off while unknown or logged out)
export function useCapabilities() {
  const { user } = useAuth();
  const { data } = useFetch(() => (user ? agentApi.capabilities() : Promise.resolve(OFF)), [user?.id]);
  return { ...OFF, ...data, known: Boolean(data) };
}

export function AgentOff({ caps }) {
  if (!caps.known || caps.agent) return null;
  return <Alert tone="info" className="mb-4">The job agent is not running, so new ads, matching and form filling are paused. Start it with <code>npm run dev</code>.</Alert>;
}

// "via Remotive": the link back to the source is part of the source's rules (a normal, followed link)
export function SourceLink({ posting, className = "" }) {
  return (
    <a href={posting.url} target="_blank" rel="noopener" className={cn("link text-[13px] inline-flex items-center gap-1", className)}>
      via {sourceName(posting.source)} <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

export const postingMeta = (p) => [p.location, p.jobType, p.salary, p.postedAt && `posted ${fmtDate(p.postedAt, { year: undefined })}`].filter(Boolean).join(" · ");

export function ScoreMeter({ score }) {
  const tone = score >= 65 ? "text-success" : score >= 40 ? "text-warning" : "text-muted";
  const bar = score >= 65 ? "bg-success" : score >= 40 ? "bg-warning" : "bg-border-strong";
  return (
    <div className="w-16 shrink-0">
      <p className={cn("text-xl font-semibold tracking-tight", tone)}>{score}%</p>
      <div className="h-1.5 rounded-full bg-surface-2 mt-1 overflow-hidden" role="img" aria-label={`Match ${score} percent`}>
        <div className={cn("h-full rounded-full", bar)} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

// Save + Prepare buttons, the same everywhere
export function PostingActions({ posting, caps, size = "sm" }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [saved, setSaved] = useState(false);

  const act = async (name, fn) => {
    if (!user) return navigate("/login", { state: { from: "/find" } });
    setBusy(name);
    try {
      await fn();
    } catch (err) {
      toast.error(errorMessage(err, "That did not work"));
    }
    setBusy("");
  };
  const save = () => act("save", async () => {
    await postingsApi.save(posting._id);
    setSaved(true);
    toast.success("Saved to your tracker");
  });
  const prepare = () => act("prepare", async () => {
    const { application } = await applicationsApi.create(posting._id);
    navigate(`/applications/${application.id}`);
  });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size={size} onClick={save} loading={busy === "save"} disabled={saved}>
        {busy !== "save" && (saved ? <BookmarkCheck className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />)} {saved ? "Saved" : "Save"}
      </Button>
      {CAN_FILL.includes(posting.source) && caps.apply ? (
        <Button size={size} onClick={prepare} loading={busy === "prepare"}>
          {busy !== "prepare" && <ClipboardCheck className="size-4" aria-hidden />} Prepare application
        </Button>
      ) : (
        <Button asChild variant="secondary" size={size}>
          <a href={posting.applyUrl} target="_blank" rel="noopener">Apply on {sourceName(posting.source)} <ExternalLink className="size-3.5" aria-hidden /></a>
        </Button>
      )}
    </div>
  );
}

// the full ad (plain text only)
export function PostingModal({ posting, caps, onClose }) {
  const [full, setFull] = useState(null);
  const [error, setError] = useState("");
  const id = posting?._id;
  useEffect(() => {
    if (!id) return;
    let active = true;
    setFull(null);
    setError("");
    postingsApi.get(id).then((p) => active && setFull(p)).catch((err) => active && setError(errorMessage(err)));
    return () => { active = false; };
  }, [id]);

  return (
    <Modal open={Boolean(posting)} onClose={onClose} size="lg" title={posting?.title || ""} description={posting ? `${posting.company}${posting.location ? `, ${posting.location}` : ""}` : ""}
      footer={posting && <PostingActions posting={posting} caps={caps} size="md" />}>
      {posting && <div className="mb-4"><SourceLink posting={posting} /></div>}
      <Alert>{error}</Alert>
      {!full && !error ? (
        <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-4 w-full" />)}</div>
      ) : (
        <p className="text-sm leading-relaxed whitespace-pre-line break-words">{full?.description || (error ? "" : "This ad has no description. Open it on the source.")}</p>
      )}
    </Modal>
  );
}
