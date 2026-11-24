import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Gauge, FileText, MessagesSquare, Sparkles, Copy, Check, KeyRound, Lightbulb } from "lucide-react";
import { PageHeader, Segmented, Spinner, Skeleton } from "../components/ui";
import { Input, Select, Textarea } from "../components/ui/Field";
import useFetch from "../hooks/useFetch";
import { jobsApi } from "../services/jobs";
import { aiApi } from "../services/ai";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { DEMO_CV } from "../lib/demo";
import { errorMessage, cn } from "../lib/format";

const TOOLS = [
  { value: "match", label: "Match score", icon: Gauge },
  { value: "cover", label: "Cover letter", icon: FileText },
  { value: "questions", label: "Interview Qs", icon: MessagesSquare },
];

const Chips = ({ items, tone }) =>
  items.length ? (
    <div className="flex flex-wrap gap-2">
      {items.map((s) => <span key={s} className={cn("badge", tone)}>{s}</span>)}
    </div>
  ) : (
    <p className="text-sm text-muted">None</p>
  );

function MatchResult({ r }) {
  const tone = r.score >= 70 ? "text-teal-600 dark:text-teal-400" : r.score >= 40 ? "text-amber-600 dark:text-amber-400" : "text-rose-600 dark:text-rose-400";
  const bar = r.score >= 70 ? "bg-teal-500" : r.score >= 40 ? "bg-amber-500" : "bg-rose-500";
  const verdict = r.score >= 70 ? "Strong match" : r.score >= 40 ? "Partial match" : "Weak match";
  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <p className="text-sm text-muted">Match score</p>
        <p className={cn("text-5xl font-extrabold tabular-nums", tone)}>{r.score}%</p>
        <p className="text-sm font-semibold mt-1">{verdict}</p>
        <div className="h-2.5 bg-surface-2 rounded-full mt-3 overflow-hidden" role="progressbar" aria-valuenow={r.score} aria-valuemin={0} aria-valuemax={100} aria-label="Match score">
          <div className={cn("h-full rounded-full transition-[width] duration-700", bar)} style={{ width: `${r.score}%` }} />
        </div>
      </div>
      {r.summary && <p className="text-sm">{r.summary}</p>}
      <div>
        <h3 className="text-sm font-bold mb-2">Skills you have</h3>
        <Chips items={r.matchedSkills} tone="bg-teal-500/15 text-teal-700 dark:text-teal-300" />
      </div>
      <div>
        <h3 className="text-sm font-bold mb-2">Missing skills</h3>
        <Chips items={r.missingSkills} tone="bg-rose-500/10 text-rose-700 dark:text-rose-300" />
      </div>
      {r.tips.length > 0 && (
        <div>
          <h3 className="text-sm font-bold mb-2">How to improve</h3>
          <ul className="space-y-2">
            {r.tips.map((t) => (
              <li key={t} className="text-sm flex gap-2"><Lightbulb className="size-4 text-amber-500 shrink-0 mt-0.5" aria-hidden /> {t}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn btn-secondary btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
        } catch {
          return;
        }
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {done ? "Copied" : "Copy"}
    </button>
  );
}

function QuestionsResult({ r }) {
  const Section = ({ title, items }) =>
    items.length > 0 && (
      <div>
        <h3 className="text-sm font-bold mb-2">{title}</h3>
        <ol className="space-y-2">
          {items.map((q, i) => (
            <li key={i}>
              <details className="rounded-xl border border-border p-3 group">
                <summary className="cursor-pointer text-sm font-semibold list-none flex gap-2">
                  <span className="text-primary tabular-nums">{i + 1}.</span> {q.question}
                </summary>
                {q.tip && <p className="text-sm text-muted mt-2 pl-5">{q.tip}</p>}
              </details>
            </li>
          ))}
        </ol>
      </div>
    );
  return (
    <div className="space-y-5 animate-fade-in">
      <p className="text-xs text-muted">Tap a question to see what a good answer covers.</p>
      <Section title="Technical" items={r.technical} />
      <Section title="Behavioral" items={r.behavioral} />
      {r.toAsk.length > 0 && (
        <div>
          <h3 className="text-sm font-bold mb-2">Questions you can ask them</h3>
          <ul className="list-disc pl-5 space-y-1 text-sm">{r.toAsk.map((q) => <li key={q}>{q}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

export default function AiTools() {
  const toast = useToast();
  const { user } = useAuth();
  const isDemo = Boolean(user?.isDemo);
  const [params, setParams] = useSearchParams();
  const tool = TOOLS.some((t) => t.value === params.get("tool")) ? params.get("tool") : "match";
  const jobId = params.get("job") || "";

  const { data: status } = useFetch(() => aiApi.status(), []);
  const { data: jobs, loading: jobsLoading } = useFetch(() => jobsApi.options(), []);

  const [form, setForm] = useState({ company: "", role: "", jobDescription: "", tone: "professional", level: "Internship" });
  const [cv, setCv] = useState(() => (isDemo ? DEMO_CV : localStorage.getItem("cvText") || ""));
  const [results, setResults] = useState({}); // per tool
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // pick a saved job -> fill company, role, description
  useEffect(() => {
    if (!jobId) return;
    let active = true;
    jobsApi
      .get(jobId)
      .then((job) => active && setForm((f) => ({ ...f, company: job.company, role: job.role, jobDescription: job.description || "" })))
      .catch(() => active && setError("Could not load this job. Choose another one or type the details."));
    return () => { active = false; };
  }, [jobId]);

  const setParam = (k, v) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      v ? n.set(k, v) : n.delete(k);
      return n;
    }, { replace: true });

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const run = async () => {
    setError("");
    if (tool === "match" && (!form.jobDescription.trim() || !cv.trim())) return setError("Paste the job description and your CV text.");
    if (tool === "cover" && (!form.company.trim() || !form.role.trim() || !cv.trim())) return setError("Company, role and your CV text are required.");
    if (tool === "questions" && !form.role.trim()) return setError("Enter the role.");

    if (!isDemo) localStorage.setItem("cvText", cv); // the demo never overwrites your own CV
    setBusy(true);
    try {
      let result;
      if (tool === "match") result = await aiApi.match({ jobDescription: form.jobDescription, cvText: cv });
      if (tool === "cover") result = await aiApi.coverLetter({ ...form, cvText: cv });
      if (tool === "questions") result = await aiApi.interviewQuestions(form);
      setResults((r) => ({ ...r, [tool]: result }));
      toast.success("Result ready");
    } catch (err) {
      setError(errorMessage(err, "AI request failed"));
    }
    setBusy(false);
  };

  const result = results[tool];
  const disabled = status && !status.enabled;
  const needsCv = tool !== "questions";

  return (
    <>
      <PageHeader title="AI Tools" subtitle={isDemo ? "The demo shows fixed sample answers. It does not call Claude." : "Powered by Claude. Your CV text is saved only in this browser."} />

      {disabled && (
        <div className="card p-4 mb-6 flex gap-3 border-amber-500/40 bg-amber-500/5" role="status">
          <KeyRound className="size-5 text-amber-600 shrink-0 mt-0.5" aria-hidden />
          <div className="text-sm">
            <p className="font-semibold">AI is not set up on the server</p>
            <p className="text-muted mt-0.5">
              Add <code className="px-1 rounded bg-surface-2">ANTHROPIC_API_KEY</code> to <code className="px-1 rounded bg-surface-2">server/.env</code> and restart the server. Everything else works without it.
            </p>
          </div>
        </div>
      )}

      <div className="mb-5 overflow-x-auto">
        <Segmented label="AI tool" value={tool} onChange={(v) => { setParam("tool", v); setError(""); }} options={TOOLS} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 sm:gap-6 items-start">
        <section className="card p-5 space-y-4" aria-label="Inputs">
          <Select label="Use a saved job (optional)" value={jobId} onChange={(e) => setParam("job", e.target.value)} disabled={jobsLoading}>
            <option value="">— Type details manually —</option>
            {(jobs || []).map((j) => <option key={j._id} value={j._id}>{j.role} · {j.company}</option>)}
          </Select>

          {tool !== "match" && (
            <div className="grid sm:grid-cols-2 gap-4">
              <Input label="Company" name="company" value={form.company} onChange={onChange} required={tool === "cover"} />
              <Input label="Role" name="role" value={form.role} onChange={onChange} required />
            </div>
          )}

          <Textarea
            label="Job description"
            name="jobDescription"
            rows={tool === "match" ? 8 : 5}
            value={form.jobDescription}
            onChange={onChange}
            required={tool === "match"}
            placeholder="Paste the job description here"
          />

          {needsCv && (
            <Textarea
              label="Your CV (plain text)"
              rows={8}
              value={cv}
              onChange={(e) => setCv(e.target.value)}
              required
              placeholder="Paste your CV text here"
              hint={isDemo ? "Sample CV. It is not sent to Claude in the demo." : "Saved in this browser so you only paste it once."}
            />
          )}

          {tool === "cover" && (
            <Select label="Tone" name="tone" value={form.tone} onChange={onChange}>
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
              <option value="confident">Confident</option>
            </Select>
          )}
          {tool === "questions" && (
            <Select label="Level" name="level" value={form.level} onChange={onChange}>
              <option>Internship</option>
              <option>Junior</option>
              <option>Mid</option>
            </Select>
          )}

          {error && <p role="alert" className="rounded-md border border-danger/25 bg-danger-soft text-danger text-sm px-3 py-2.5">{error}</p>}

          <button className="btn btn-primary w-full h-11" onClick={run} disabled={busy || disabled}>
            {busy ? <Spinner /> : <Sparkles className="size-4" aria-hidden />}
            {busy ? "Thinking..." : tool === "match" ? "Check match" : tool === "cover" ? "Write cover letter" : "Generate questions"}
          </button>
        </section>

        <section className="card p-5 lg:sticky lg:top-6 min-h-64" aria-live="polite" aria-label="Result">
          {!busy && result?.sample && <p className="badge bg-accent-soft text-accent mb-4">Sample answer</p>}
          {busy ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-32" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-4/6" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : !result ? (
            <div className="h-full min-h-56 grid place-items-center text-center">
              <div>
                <div className="size-12 mx-auto rounded-2xl bg-primary-soft text-primary grid place-items-center mb-3">
                  <Sparkles className="size-6" aria-hidden />
                </div>
                <p className="font-semibold">Your result will appear here</p>
                <p className="text-sm text-muted mt-1">Fill in the details and press the button.</p>
              </div>
            </div>
          ) : tool === "match" ? (
            <MatchResult r={result} />
          ) : tool === "cover" ? (
            <div className="space-y-3 animate-fade-in">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">Cover letter</h3>
                <CopyButton text={result.letter} />
              </div>
              <p className="text-xs text-muted">Read it and edit it before sending. AI can make mistakes.</p>
              <div className="text-sm whitespace-pre-line leading-relaxed rounded-xl bg-surface-2/60 p-4">{result.letter}</div>
            </div>
          ) : (
            <QuestionsResult r={result} />
          )}
        </section>
      </div>
    </>
  );
}
