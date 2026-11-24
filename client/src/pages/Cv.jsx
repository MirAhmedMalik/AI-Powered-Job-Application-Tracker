import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Download, FileText, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { Alert, Button, Card, Input, PageHeader, SectionTitle, Skeleton, Spinner, Textarea } from "../components/ui";
import { AgentOff, useCapabilities } from "../components/agent/PostingParts";
import { useAuth } from "../context/AuthContext";
import { useConfirm } from "../context/ConfirmContext";
import { useToast } from "../context/ToastContext";
import useFetch from "../hooks/useFetch";
import { cvApi } from "../services/agent";
import { errorMessage, cn } from "../lib/format";

const MAX = 5 * 1024 * 1024;
const kb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const months = (n) => (!n ? "Not found" : n >= 24 ? `${Math.floor(n / 12)} years` : `${n} months`);

function DropZone({ onFile, busy, disabled }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled && e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]); }}
      className={cn("rounded-2xl border-2 border-dashed p-10 text-center transition-colors", over ? "border-ring bg-accent-soft" : "border-border-strong bg-surface")}
    >
      <Upload className="size-6 mx-auto text-muted" aria-hidden />
      <p className="font-medium mt-3">Drop your CV here</p>
      <p className="text-sm text-muted mt-1">PDF or DOCX, up to 5 MB. A text PDF works best, a scan can't be read.</p>
      <Button className="mt-4" onClick={() => input.current.click()} loading={busy} disabled={disabled}>Choose file</Button>
      <input ref={input} type="file" accept=".pdf,.docx" className="sr-only" tabIndex={-1} aria-label="CV file" onChange={(e) => { if (e.target.files[0]) onFile(e.target.files[0]); e.target.value = ""; }} />
    </div>
  );
}

// ---------------------------------------------------------------- view
function List({ title, items, render }) {
  return (
    <Card className="p-5">
      <SectionTitle>{title}</SectionTitle>
      {items?.length ? <ul className="space-y-4">{items.map((x, i) => <li key={i}>{render(x)}</li>)}</ul> : <p className="text-sm text-muted">Nothing found.</p>}
    </Card>
  );
}

function ProfileView({ p }) {
  const row = (title, sub, text) => (
    <>
      <p className="text-sm font-medium">{title || "Untitled"}</p>
      {sub && <p className="text-[13px] text-muted">{sub}</p>}
      {text && <p className="text-sm text-muted mt-1">{text}</p>}
    </>
  );
  return (
    <div className="grid lg:grid-cols-3 gap-4 items-start">
      <div className="space-y-4 min-w-0">
        <Card className="p-5">
          <SectionTitle>About you</SectionTitle>
          <dl className="text-sm space-y-2">
            {[["Name", p.name], ["Email", p.email], ["Phone", p.phone], ["Dated experience", months(p.experienceMonths)]].map(([k, v]) => (
              <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="break-words">{v || "Not found"}</dd></div>
            ))}
            {p.links?.length > 0 && <div><dt className="text-[13px] text-muted">Links</dt>{p.links.map((l) => <dd key={l}><a className="link break-all" href={l} target="_blank" rel="noopener noreferrer">{l.replace(/^https?:\/\//, "")}</a></dd>)}</div>}
          </dl>
        </Card>
        <Card className="p-5">
          <SectionTitle>Skills <span className="text-muted font-normal">{p.skills?.length || 0}</span></SectionTitle>
          <div className="flex flex-wrap gap-1.5">{p.skills?.length ? p.skills.map((s) => <span key={s} className="badge border border-border">{s}</span>) : <p className="text-sm text-muted">Nothing found.</p>}</div>
        </Card>
      </div>
      <div className="lg:col-span-2 space-y-4 min-w-0">
        <List title="Experience" items={p.experience} render={(e) => row(e.title, [e.company, e.years].filter(Boolean).join(", "), e.description)} />
        <List title="Projects" items={p.projects} render={(e) => row(e.title, e.skills?.join(", "), e.description)} />
        <List title="Education" items={p.education} render={(e) => row(e.degree || e.school, [e.degree && e.school, e.years].filter(Boolean).join(", "))} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- edit
const BLANK = { experience: { title: "", company: "", years: "", description: "" }, projects: { title: "", description: "", skills: [] }, education: { degree: "", school: "", years: "" } };

function Rows({ title, name, items, fields, onChange }) {
  const set = (i, key, v) => onChange(items.map((x, k) => (k === i ? { ...x, [key]: v } : x)));
  return (
    <Card className="p-5">
      <SectionTitle action={<Button variant="secondary" size="sm" onClick={() => onChange([...items, { ...BLANK[name] }])}><Plus className="size-4" aria-hidden /> Add</Button>}>{title}</SectionTitle>
      <div className="space-y-4">
        {items.map((item, i) => (
          <div key={i} className="rounded-lg border border-border p-3 grid sm:grid-cols-2 gap-3 relative pr-12">
            {fields.map(([key, label, wide]) => wide
              ? <Textarea key={key} className="sm:col-span-2" label={label} rows={2} value={item[key]} onChange={(e) => set(i, key, e.target.value)} />
              : <Input key={key} label={label} value={item[key]} onChange={(e) => set(i, key, e.target.value)} />)}
            <Button variant="ghost" size="icon" className="absolute top-2 right-2 size-8 hover:text-danger" onClick={() => onChange(items.filter((_, k) => k !== i))} aria-label={`Remove ${title.toLowerCase()} ${i + 1}`}><Trash2 className="size-4" /></Button>
          </div>
        ))}
        {!items.length && <p className="text-sm text-muted">Nothing added.</p>}
      </div>
    </Card>
  );
}

function ProfileEditor({ profile, onSaved, onCancel }) {
  const toast = useToast();
  const [p, setP] = useState({ ...profile, links: (profile.links || []).join("\n") });
  const [skill, setSkill] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));

  const addSkill = () => {
    const list = skill.split(",").map((s) => s.trim()).filter(Boolean);
    if (list.length) set("skills", [...p.skills, ...list.filter((s) => !p.skills.some((x) => x.toLowerCase() === s.toLowerCase()))]);
    setSkill("");
  };
  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      const { warnings, ...data } = p; // eslint-disable-line no-unused-vars
      onSaved(await cvApi.saveProfile({ ...data, links: p.links.split(/\s+/).filter(Boolean), experienceMonths: Math.max(0, Math.round(Number(p.experienceMonths) || 0)) }));
      toast.success("Profile saved");
    } catch (err) {
      setErrors(err.response?.data?.errors || {});
      toast.error(errorMessage(err, "Could not save"));
      setBusy(false);
    }
  };
  const linkError = Object.entries(errors).find(([k]) => k.startsWith("links"))?.[1];

  return (
    <div className="space-y-4 max-w-3xl">
      <Card className="p-5 grid sm:grid-cols-2 gap-4">
        <Input label="Name" value={p.name} onChange={(e) => set("name", e.target.value)} error={errors.name} />
        <Input label="Email" type="email" value={p.email} onChange={(e) => set("email", e.target.value)} error={errors.email} />
        <Input label="Phone" value={p.phone} onChange={(e) => set("phone", e.target.value)} error={errors.phone} />
        <Input label="Experience in months" type="number" min="0" max="720" value={p.experienceMonths} onChange={(e) => set("experienceMonths", e.target.value)} hint="Used to judge the level of a job" error={errors.experienceMonths} />
        <Textarea className="sm:col-span-2" label="Links, one per line" rows={3} value={p.links} onChange={(e) => set("links", e.target.value)} error={linkError} placeholder="https://github.com/you" />
      </Card>
      <Card className="p-5">
        <SectionTitle>Skills</SectionTitle>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {p.skills.map((s) => (
            <button key={s} className="badge border border-border hover:bg-surface-2" onClick={() => set("skills", p.skills.filter((x) => x !== s))} aria-label={`Remove ${s}`}>{s} <X className="size-3 text-muted" aria-hidden /></button>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addSkill(); }}>
          <input className="input" aria-label="New skill" placeholder="Add skills, separated by commas" value={skill} onChange={(e) => setSkill(e.target.value)} />
          <Button type="submit" variant="secondary" disabled={!skill.trim()}>Add</Button>
        </form>
      </Card>
      <Rows title="Experience" name="experience" items={p.experience} onChange={(v) => set("experience", v)} fields={[["title", "Title"], ["company", "Company"], ["years", "Dates"], ["description", "What you did", true]]} />
      <Rows title="Projects" name="projects" items={p.projects} onChange={(v) => set("projects", v)} fields={[["title", "Title"], ["description", "Description", true]]} />
      <Rows title="Education" name="education" items={p.education} onChange={(v) => set("education", v)} fields={[["degree", "Degree"], ["school", "School"], ["years", "Dates"]]} />
      <div className="sticky bottom-20 lg:bottom-4 flex justify-end gap-2 rounded-lg border border-border bg-surface p-3 shadow-md">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button onClick={save} loading={busy}>Save profile</Button>
      </div>
    </div>
  );
}

export default function CvPage() {
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const caps = useCapabilities();
  const { data: cv, setData: setCv, loading, error, reload } = useFetch(() => cvApi.get(), []);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const replace = useRef(null);
  const demo = Boolean(user?.isDemo);

  // the file is read in the background
  useEffect(() => {
    if (cv?.status !== "processing") return;
    const t = setInterval(() => reload({ silent: true }), 2000);
    return () => clearInterval(t);
  }, [cv?.status, reload]);

  const act = async (fn, fallback) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.error(errorMessage(err, fallback));
    }
    setBusy(false);
  };
  const upload = (file) => {
    if (!/\.(pdf|docx)$/i.test(file.name)) return toast.error("Upload a PDF or DOCX file");
    if (file.size > MAX) return toast.error("This file is larger than 5 MB");
    setEditing(false);
    act(async () => setCv((await cvApi.upload(file)).cv), "Upload failed");
  };
  const remove = async () => {
    if (!(await confirm({ title: "Delete your CV?", message: "The file, its text, your matches and prepared application forms are deleted. This can't be undone.", confirmText: "Delete" }))) return;
    act(async () => { await cvApi.remove(); setCv(null); toast.success("CV deleted"); }, "Could not delete");
  };

  if (loading && !cv) return <><PageHeader title="My CV" /><Skeleton className="h-64 w-full" /></>;

  return (
    <>
      <PageHeader
        title="My CV"
        subtitle="Used for match scores and to fill in application forms. Only you can see it."
        actions={cv?.status === "ready" && !editing && (
          <>
            <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="size-3.5" aria-hidden /> Edit</Button>
            <Button asChild><Link to="/matches">See matches</Link></Button>
          </>
        )}
      />
      <AgentOff caps={caps} />
      {demo && <Alert tone="info" className="mb-4">This is a sample profile. Uploading is off in the demo, but you can edit it and score job ads.</Alert>}
      <Alert className="mb-4" action={<Button variant="secondary" size="sm" onClick={() => reload()}>Retry</Button>}>{error}</Alert>

      {!cv && !error && <DropZone onFile={upload} busy={busy} disabled={!caps.agent || demo} />}

      {cv && (
        <Card className="p-4 mb-4 flex flex-wrap items-center gap-3">
          <FileText className="size-5 text-muted" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium truncate">{cv.fileName}</p>
            <p className="text-[13px] text-muted">
              {cv.status === "processing" ? "Being read" : cv.status === "failed" ? "Could not be read" : [cv.hasFile && kb(cv.size), cv.pages > 0 && `${cv.pages} ${cv.pages === 1 ? "page" : "pages"}`, cv.profileEdited && "edited by you"].filter(Boolean).join(", ") || "Ready"}
            </p>
          </div>
          {!demo && (
            <div className="flex gap-1">
              {cv.hasFile && <Button variant="ghost" size="sm" onClick={() => act(() => cvApi.download(cv.fileName), "Download failed")}><Download className="size-4" aria-hidden /> Download</Button>}
              <Button variant="ghost" size="sm" onClick={() => replace.current.click()} disabled={busy || !caps.agent}><Upload className="size-4" aria-hidden /> Replace</Button>
              <Button variant="ghost" size="sm" className="hover:text-danger" onClick={remove} disabled={busy}><Trash2 className="size-4" aria-hidden /> Delete</Button>
              <input ref={replace} type="file" accept=".pdf,.docx" className="sr-only" tabIndex={-1} aria-label="New CV file" onChange={(e) => { if (e.target.files[0]) upload(e.target.files[0]); e.target.value = ""; }} />
            </div>
          )}
        </Card>
      )}

      {cv?.status === "processing" && <div className="card p-10 grid place-items-center text-muted" role="status"><Spinner className="size-5" /><p className="text-sm mt-3">Reading your CV. This takes a few seconds.</p></div>}
      {cv?.status === "failed" && <Alert action={<Button variant="secondary" size="sm" loading={busy} onClick={() => act(async () => setCv((await cvApi.retry()).cv), "Could not start")}>Try again</Button>}>{cv.error || "This file could not be read."}</Alert>}
      {cv?.status === "ready" && (
        <>
          {!editing && cv.profile?.warnings?.length > 0 && <Alert tone="info" className="mb-4">{cv.profile.warnings.join(" ")} Use Edit to correct it.</Alert>}
          {editing
            ? <ProfileEditor profile={cv.profile} onSaved={(next) => { setCv(next); setEditing(false); }} onCancel={() => setEditing(false)} />
            : <ProfileView p={cv.profile} />}
        </>
      )}
    </>
  );
}
