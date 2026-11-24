import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Briefcase, Check, CheckCircle2, ExternalLink, EyeOff, FileText, ShieldCheck, Trash2, X } from "lucide-react";
import { Alert, Button, Card, EmptyState, Input, SectionTitle, Select, Skeleton, Spinner, Textarea } from "../components/ui";
import ApplicationBadge from "../components/agent/ApplicationBadge";
import { useConfirm } from "../context/ConfirmContext";
import { useToast } from "../context/ToastContext";
import useFetch from "../hooks/useFetch";
import { applicationsApi } from "../services/agent";
import { errorMessage } from "../lib/format";

const bare = (label) => label.replace(/[*✱]/g, "").trim();

function Choice({ f, value, onChange }) {
  const many = f.type === "checkbox";
  const chosen = many ? value || [] : value;
  return (
    <fieldset>
      <legend className="label">{bare(f.label)} {f.required && <span className="text-muted" aria-hidden>*</span>}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {f.options.map((o) => (
          <label key={o} className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type={many ? "checkbox" : "radio"}
              name={f.key}
              className="size-4 accent-(--accent)"
              checked={many ? chosen.includes(o) : chosen === o}
              onChange={(e) => onChange(many ? (e.target.checked ? [...chosen, o] : chosen.filter((x) => x !== o)) : o)}
            />
            {o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Field({ f, value, onChange }) {
  const label = bare(f.label) || f.key;
  if (f.type === "radio" || f.type === "checkbox") return <Choice f={f} value={value} onChange={onChange} />;
  if ((f.type === "select" || f.type === "combobox") && f.options.length)
    return (
      <Select label={label} required={f.required} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Leave empty</option>
        {f.options.map((o) => <option key={o}>{o}</option>)}
      </Select>
    );
  if (f.type === "textarea") return <Textarea label={label} required={f.required} rows={4} maxLength={4000} value={value} onChange={(e) => onChange(e.target.value)} />;
  return <Input label={label} required={f.required} maxLength={4000} value={value} onChange={(e) => onChange(e.target.value)} />;
}

// picture of the filled form (needs the login header, so it is loaded as a blob)
function Screenshot({ id }) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url = "";
    let active = true;
    applicationsApi.screenshot(id).then((blob) => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setSrc(url);
    }).catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  if (failed) return <p className="text-sm text-muted">No picture available.</p>;
  if (!src) return <Skeleton className="h-96 w-full" />;
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className="block rounded-lg border border-border overflow-hidden max-h-[70vh] overflow-y-auto bg-white" aria-label="Open the picture in full size">
      <img src={src} alt="The application form as it was filled in" className="w-full" />
    </a>
  );
}

function Working({ text }) {
  return <Card className="p-12 grid place-items-center text-center"><Spinner className="size-5 text-muted" /><p className="mt-3 text-sm text-muted max-w-sm" role="status">{text}</p></Card>;
}

export default function ApprovalPreview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { data: app, setData: setApp, loading, error, reload } = useFetch(() => applicationsApi.get(id), [id]);
  const [answers, setAnswers] = useState({}); // key -> changed value
  const [busy, setBusy] = useState("");

  const moving = app?.status === "preparing" || app?.status === "approved";
  useEffect(() => {
    if (!moving) return;
    const t = setInterval(() => reload({ silent: true }), 2000);
    return () => clearInterval(t);
  }, [moving, reload]);

  const groups = useMemo(() => {
    const by = (c) => (app?.fields || []).filter((f) => f.category === c);
    // a drop-down whose choices could not be read can only be answered on the page
    const unknown = (f) => ["select", "combobox"].includes(f.type) && !f.options.length;
    return { auto: by("auto"), ask: by("ask").filter((f) => !unknown(f)), file: by("file"), yours: [...by("ask").filter(unknown), ...by("sensitive"), ...by("consent")] };
  }, [app?.fields]);
  const valueOf = (f) => (f.key in answers ? answers[f.key] : f.value || (f.type === "checkbox" ? [] : ""));
  const missing = [...groups.auto, ...groups.ask].filter((f) => f.required && !valueOf(f).length);

  const act = async (name, fn, fallback) => {
    setBusy(name);
    try {
      await fn();
    } catch (err) {
      toast.error(errorMessage(err, fallback));
      reload({ silent: true });
    }
    setBusy("");
  };
  const approve = () => act("approve", async () => {
    const list = Object.entries(answers).map(([key, value]) => ({ key, value }));
    setApp((await applicationsApi.approve(id, app.formHash, list)).application);
  }, "Could not approve");
  const reject = async () => {
    if (!(await confirm({ title: "Don't apply?", message: "The prepared answers are deleted. The job stays in your tracker.", confirmText: "Don't apply", danger: false }))) return;
    act("reject", async () => setApp(await applicationsApi.reject(id)), "Could not reject");
  };
  const submitted = () => act("submitted", async () => {
    setApp(await applicationsApi.submitted(id));
    toast.success("Moved to Applied in your tracker");
  }, "Could not update");
  const remove = async () => {
    if (!(await confirm({ title: "Delete this application?", message: "The form answers are deleted. The job stays in your tracker.", confirmText: "Delete" }))) return;
    act("remove", async () => { await applicationsApi.remove(id); navigate("/applications", { replace: true }); }, "Could not delete");
  };

  if (loading && !app) return <Skeleton className="h-96 w-full" />;
  if (!app) return <EmptyState icon={Briefcase} title="Application not found" text={error} action={<Button asChild><Link to="/applications">All applications</Link></Button>} />;

  const set = (f) => (v) => setAnswers((a) => ({ ...a, [f.key]: v }));
  const r = app.result || {};

  return (
    <>
      <Link to="/applications" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg mb-4 rounded-sm"><ArrowLeft className="size-4" aria-hidden /> Applications</Link>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{app.title}</h1>
          <p className="text-muted mt-0.5">{app.company}, via {app.source}</p>
        </div>
        <div className="flex items-center gap-2">
          <ApplicationBadge status={app.status} />
          <Button asChild variant="secondary" size="sm"><Link to={`/jobs/${app.job}`}>Tracker entry</Link></Button>
          <Button variant="ghost" size="icon" className="size-8 hover:text-danger" onClick={remove} aria-label="Delete application"><Trash2 className="size-4" /></Button>
        </div>
      </div>

      {app.status === "preparing" && <Working text="The agent is reading the form and filling in a sealed copy. This takes about 10 seconds. Nothing is sent." />}
      {app.status === "approved" && <Working text="Opening the filled page in a window on this computer." />}

      {app.status === "awaiting_approval" && (
        <>
          <div className="flex items-start gap-3 rounded-lg border border-border bg-surface px-4 py-3 mb-4 text-sm">
            <ShieldCheck className="size-4 mt-0.5 text-success shrink-0" aria-hidden />
            <p><span className="font-medium">Nothing has been sent.</span> <span className="text-muted">Check the answers. After you approve, the filled page opens in a window and you press Submit yourself.</span></p>
          </div>
          <div className="grid lg:grid-cols-2 gap-4 items-start pb-4">
            <div className="space-y-4 min-w-0">
              {groups.auto.length > 0 && <Card className="p-5"><SectionTitle>Filled from your CV</SectionTitle><div className="grid sm:grid-cols-2 gap-4">{groups.auto.map((f) => <Field key={f.key} f={f} value={valueOf(f)} onChange={set(f)} />)}</div></Card>}
              {groups.ask.length > 0 && <Card className="p-5"><SectionTitle>Questions for you</SectionTitle><div className="space-y-4">{groups.ask.map((f) => <Field key={f.key} f={f} value={valueOf(f)} onChange={set(f)} />)}</div></Card>}
              {groups.file.length > 0 && (
                <Card className="p-5">
                  <SectionTitle>Files</SectionTitle>
                  <ul className="space-y-2 text-sm">{groups.file.map((f) => <li key={f.key} className="flex items-center gap-2"><FileText className="size-4 text-muted" aria-hidden /> {bare(f.label)} <span className="text-muted">{f.filledBy ? "your CV is attached after you approve" : "add it on the page if you want"}</span></li>)}</ul>
                </Card>
              )}
              {groups.yours.length > 0 && (
                <Card className="p-5">
                  <SectionTitle>Answer these on the page</SectionTitle>
                  <p className="text-sm text-muted mb-3">Left empty on purpose: personal, legal or special questions that only you can answer.</p>
                  <ul className="space-y-1.5 text-sm">{groups.yours.map((f, i) => <li key={f.key + i} className="flex items-start gap-2"><EyeOff className="size-4 mt-0.5 text-muted shrink-0" aria-hidden /> <span>{bare(f.label) || f.key} {f.required && <span className="text-muted">(required)</span>}</span></li>)}</ul>
                </Card>
              )}
            </div>
            <Card className="p-5 min-w-0 lg:sticky lg:top-6"><SectionTitle>Picture of the form</SectionTitle><Screenshot id={id} /></Card>
          </div>
          <div className="sticky bottom-20 lg:bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3 shadow-md">
            <p className="text-sm text-muted">{missing.length ? `${missing.length} required ${missing.length === 1 ? "answer is" : "answers are"} empty. You can fill them on the page.` : "All questions we may fill have an answer."}</p>
            <div className="flex gap-2 ml-auto">
              <Button variant="secondary" onClick={reject} loading={busy === "reject"}>{busy !== "reject" && <X className="size-4" aria-hidden />} Reject</Button>
              <Button onClick={approve} loading={busy === "approve"}>{busy !== "approve" && <Check className="size-4" aria-hidden />} Approve and open</Button>
            </div>
          </div>
        </>
      )}

      {app.status === "opened" && (
        <Card className="p-6 max-w-2xl">
          <h2 className="font-semibold">The filled page is open in a browser window</h2>
          <p className="text-sm text-muted mt-1">Check it, answer what is left, and press Submit there. The window is on the computer where the agent runs. It closes when the agent stops.</p>
          {r.note && <Alert tone="info" className="mt-4">{r.note}</Alert>}
          {[["Left for you", r.leftForYou], ["Could not be filled", r.notFilled]].map(([t, list]) => list?.length > 0 && (
            <div key={t} className="mt-4 text-sm"><p className="font-medium">{t}</p><ul className="list-disc pl-5 mt-1 text-muted space-y-0.5">{list.map((x, i) => <li key={i}>{bare(x)}</li>)}</ul></div>
          ))}
          {!r.cvAttached && <p className="text-sm text-warning mt-4">The CV was not attached. Add it on the page.</p>}
          <div className="flex flex-wrap gap-2 mt-6">
            <Button onClick={submitted} loading={busy === "submitted"}>{busy !== "submitted" && <Check className="size-4" aria-hidden />} I submitted it</Button>
            <Button asChild variant="secondary"><a href={app.applyUrl} target="_blank" rel="noopener">Open an empty form <ExternalLink className="size-3.5" aria-hidden /></a></Button>
          </div>
        </Card>
      )}

      {app.status === "submitted" && <EmptyState icon={CheckCircle2} title="Application submitted" text="It is under Applied in your tracker. Set a follow-up date so you don't forget it." action={<Button asChild><Link to={`/jobs/${app.job}`}>Open in tracker</Link></Button>} />}
      {app.status === "rejected" && <EmptyState icon={X} title="You decided not to apply" text="The prepared answers were deleted. The job is still saved in your tracker." action={<Button asChild variant="secondary"><Link to="/matches">Back to matches</Link></Button>} />}
      {app.status === "failed" && (
        <Card className="p-6 max-w-2xl">
          <Alert>{app.error || "Something went wrong."}</Alert>
          <p className="text-sm text-muted mt-4">Nothing was submitted. You can apply on the company page, or prepare the form again from the job list.</p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Button asChild><a href={app.applyUrl} target="_blank" rel="noopener">Open the form <ExternalLink className="size-3.5" aria-hidden /></a></Button>
            <Button asChild variant="secondary"><Link to="/matches">Back to matches</Link></Button>
          </div>
        </Card>
      )}
    </>
  );
}
