import { useCallback, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft, Briefcase, CalendarClock, Check, ExternalLink, FileText, Gauge, Mail, MessagesSquare, Pencil, Phone, Plus, Trash2, Video,
} from "lucide-react";
import {
  Button, Card, CompanyAvatar, EmptyState, SectionTitle, Skeleton, StarButton, TabPanel, Tabs, UserAvatar,
} from "../components/ui";
import JobFormModal from "../components/jobs/JobFormModal";
import JobMenu from "../components/jobs/JobMenu";
import ApplicationBadge from "../components/agent/ApplicationBadge";
import { nextAction } from "../components/jobs/JobCard";
import { ContactModal, InterviewModal } from "../components/jobs/SubItemModals";
import useFetch from "../hooks/useFetch";
import useJobActions from "../hooks/useJobActions";
import { jobsApi } from "../services/jobs";
import { useToast } from "../context/ToastContext";
import { useConfirm } from "../context/ConfirmContext";
import { JOB_TYPES, PRIORITIES, SOURCES, STATUSES, STATUS_HEX } from "../lib/constants";
import { fmtDate, fmtDateTime, fmtSalary, toDateInput, errorMessage, cn } from "../lib/format";

const isUrl = (s) => /^https?:\/\//.test(s || "");

function DetailsSkeleton() {
  return (
    <div role="status" aria-label="Loading job">
      <Skeleton className="h-5 w-24 mb-6" />
      <div className="flex gap-4 items-center mb-8">
        <Skeleton className="size-12" />
        <div className="space-y-2 flex-1"><Skeleton className="h-7 w-64 max-w-full" /><Skeleton className="h-4 w-40" /></div>
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 card h-72 animate-pulse" />
        <div className="card h-72 animate-pulse" />
      </div>
    </div>
  );
}

// label on the left, editable value on the right
function Property({ label, children }) {
  return (
    <div className="grid grid-cols-[96px_1fr] items-center gap-2 min-h-9">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-sm min-w-0">{children}</dd>
    </div>
  );
}

const inlineInput = "input border-transparent bg-transparent hover:bg-surface-2 px-2 -mx-2 w-[calc(100%+16px)]";

function PropertySelect({ label, value, options, empty, onChange }) {
  return (
    <Property label={label}>
      <select aria-label={label} value={value || ""} onChange={(e) => onChange(e.target.value)} className={inlineInput}>
        {empty && <option value="">{empty}</option>}
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </Property>
  );
}

// status history (old jobs without history show one "Added" entry)
function Timeline({ job }) {
  const items = job.statusHistory?.length ? [...job.statusHistory].reverse() : [{ status: job.status, date: job.createdAt }];
  return (
    <ol>
      {items.map((h, i) => (
        <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
          {i < items.length - 1 && <span className="absolute left-[3.5px] top-4 bottom-0 w-px bg-border" aria-hidden />}
          <span className="size-2 rounded-full mt-1.5 shrink-0" style={{ background: STATUS_HEX[h.status] }} aria-hidden />
          <div>
            <p className="text-sm font-medium">{i === items.length - 1 ? `Added as ${h.status}` : `Moved to ${h.status}`}</p>
            <p className="text-[13px] text-muted">{fmtDateTime(h.date)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

// text block that turns into an editor
function EditableText({ title, value, placeholder, emptyText, rows = 6, onSave }) {
  const [draft, setDraft] = useState(null); // null = not editing
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const save = async () => {
    setBusy(true);
    try {
      await onSave(draft);
      setDraft(null);
    } catch (err) {
      toast.error(errorMessage(err, "Could not save"));
    }
    setBusy(false);
  };

  return (
    <Card className="p-5">
      <SectionTitle
        action={draft === null && (
          <Button variant="ghost" size="sm" onClick={() => setDraft(value || "")} aria-label={`Edit ${title.toLowerCase()}`}>
            <Pencil className="size-3.5" aria-hidden /> Edit
          </Button>
        )}
      >
        {title}
      </SectionTitle>
      {draft === null ? (
        value ? <p className="text-sm leading-relaxed whitespace-pre-line break-words max-w-prose">{value}</p> : <p className="text-sm text-muted">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          <textarea aria-label={title} className="input" rows={rows} value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} autoFocus />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDraft(null)}>Cancel</Button>
            <Button size="sm" onClick={save} loading={busy}>Save</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

const IconButtons = ({ label, onEdit, onRemove }) => (
  <div className="flex shrink-0 -mr-1.5 -mt-1">
    <Button variant="ghost" size="icon" className="size-8" onClick={onEdit} aria-label={`Edit ${label}`}><Pencil className="size-3.5" /></Button>
    <Button variant="ghost" size="icon" className="size-8 hover:text-danger" onClick={onRemove} aria-label={`Remove ${label}`}><Trash2 className="size-3.5" /></Button>
  </div>
);

function Interviews({ items, onAdd, onEdit, onRemove }) {
  const now = new Date();
  const sorted = [...items].sort((a, b) => new Date(a.date) - new Date(b.date));
  if (!sorted.length)
    return <EmptyState icon={Video} title="No interviews yet" text="Add the date and you get an email within 24 hours before it." action={<Button onClick={onAdd}><Plus className="size-4" aria-hidden /> Add interview</Button>} />;
  return (
    <Card className="divide-y divide-border">
      {sorted.map((iv) => {
        const past = new Date(iv.date) < now;
        return (
          <div key={iv._id} className="flex items-start gap-3 p-5">
            <Video className={cn("size-4 mt-0.5 shrink-0", past ? "text-muted" : "text-accent")} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{iv.title} {past && <span className="badge bg-surface-2 text-muted ml-1">Done</span>}</p>
              <p className="text-sm text-muted">{fmtDateTime(iv.date)}, {iv.mode.toLowerCase()}</p>
              {iv.location && (isUrl(iv.location)
                ? <a href={iv.location} target="_blank" rel="noopener noreferrer" className="link text-sm break-all">{iv.location}</a>
                : <p className="text-sm break-words">{iv.location}</p>)}
              {iv.notes && <p className="text-sm text-muted mt-2 whitespace-pre-line">{iv.notes}</p>}
            </div>
            <IconButtons label={iv.title} onEdit={() => onEdit(iv)} onRemove={() => onRemove(iv)} />
          </div>
        );
      })}
      <div className="p-3"><Button variant="ghost" size="sm" onClick={onAdd}><Plus className="size-4" aria-hidden /> Add interview</Button></div>
    </Card>
  );
}

function Contacts({ items, onAdd, onEdit, onRemove }) {
  if (!items.length)
    return <EmptyState icon={Mail} title="No contacts yet" text="Save the recruiter or manager you spoke to, so follow-ups are one click away." action={<Button onClick={onAdd}><Plus className="size-4" aria-hidden /> Add contact</Button>} />;
  return (
    <Card className="divide-y divide-border">
      {items.map((c) => (
        <div key={c._id} className="flex items-start gap-3 p-5">
          <UserAvatar name={c.name} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{c.name}</p>
            {c.role && <p className="text-sm text-muted">{c.role}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5">
              {c.email && <a href={`mailto:${c.email}`} className="link text-sm inline-flex items-center gap-1.5 break-all"><Mail className="size-3.5 shrink-0" aria-hidden /> {c.email}</a>}
              {c.phone && <a href={`tel:${c.phone}`} className="link text-sm inline-flex items-center gap-1.5"><Phone className="size-3.5 shrink-0" aria-hidden /> {c.phone}</a>}
            </div>
          </div>
          <IconButtons label={c.name} onEdit={() => onEdit(c)} onRemove={() => onRemove(c)} />
        </div>
      ))}
      <div className="p-3"><Button variant="ghost" size="sm" onClick={onAdd}><Plus className="size-4" aria-hidden /> Add contact</Button></div>
    </Card>
  );
}

const AI_TOOLS = [
  ["match", Gauge, "Check CV match"],
  ["cover", FileText, "Write cover letter"],
  ["questions", MessagesSquare, "Practise questions"],
];

export default function JobDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(null);
  const [contact, setContact] = useState(null);
  const [interview, setInterview] = useState(null);

  const { data: job, setData: setJob, loading, error, reload } = useFetch(() => jobsApi.get(id), [id]);

  const onChange = useCallback(
    (updated, deletedId) => {
      if (deletedId) navigate("/jobs", { replace: true });
      else if (updated) setJob(updated);
    },
    [navigate, setJob]
  );
  const actions = useJobActions(onChange);

  // save part of the job (contacts, interviews, notes)
  const patch = async (data, message) => {
    const updated = await jobsApi.update(job._id, data);
    setJob(updated);
    if (message) toast.success(message);
  };
  // same, for the inline property fields: show the new value now, undo on error
  const setProp = async (key, value) => {
    const before = job;
    setJob({ ...job, [key]: value });
    try {
      await patch({ [key]: value }, "Saved");
    } catch (err) {
      setJob(before);
      toast.error(errorMessage(err, "Could not save"));
    }
  };

  const saveContact = (c) => {
    const list = c._id ? job.contacts.map((x) => (x._id === c._id ? c : x)) : [...job.contacts, c];
    return patch({ contacts: list }, c._id ? "Contact updated" : "Contact added");
  };
  const saveInterview = (iv) => {
    const list = iv._id ? job.interviews.map((x) => (x._id === iv._id ? iv : x)) : [...job.interviews, iv];
    return patch({ interviews: list }, iv._id ? "Interview updated" : "Interview added");
  };
  const removeItem = async (key, item, label) => {
    if (!(await confirm({ title: `Remove ${label}?`, message: "This can't be undone.", confirmText: "Remove" }))) return;
    try {
      await patch({ [key]: job[key].filter((x) => x._id !== item._id) }, `${label[0].toUpperCase() + label.slice(1)} removed`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (loading && !job) return <DetailsSkeleton />;
  if (error || !job) {
    const missing = error === "Job not found" || error === "Invalid id";
    return (
      <EmptyState
        icon={Briefcase}
        title={missing ? "Job not found" : "Could not load this job"}
        text={missing ? "It may have been deleted." : error}
        action={
          <div className="flex gap-2">
            {!missing && <Button variant="secondary" onClick={() => reload()}>Retry</Button>}
            <Button asChild><Link to="/jobs">Back to jobs</Link></Button>
          </div>
        }
      />
    );
  }

  const next = nextAction(job);
  const contacts = job.contacts || [];
  const interviews = job.interviews || [];
  const salary = fmtSalary(job);
  const tab = ["interviews", "contacts", "activity"].includes(params.get("tab")) ? params.get("tab") : "overview";
  const setTab = (t) => setParams(t === "overview" ? {} : { tab: t }, { replace: true });

  return (
    <>
      <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg mb-4 rounded-sm">
        <ArrowLeft className="size-4" aria-hidden /> Jobs
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <CompanyAvatar name={job.company} size="size-12 text-base" />
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight leading-tight break-words">{job.role}</h1>
            <p className="text-muted mt-0.5">{[job.company, job.location].filter(Boolean).join(", ")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isUrl(job.link) && (
            <Button asChild variant="secondary">
              <a href={job.link} target="_blank" rel="noopener noreferrer">Open posting <ExternalLink className="size-3.5" aria-hidden /></a>
            </Button>
          )}
          <Button variant="secondary" onClick={() => setEditing(job)}><Pencil className="size-3.5" aria-hidden /> Edit</Button>
          <StarButton starred={job.starred} onClick={() => actions.toggleStar(job)} className="size-9" />
          <JobMenu job={job} onStatus={actions.changeStatus} onStar={actions.toggleStar} onEdit={setEditing} onDelete={actions.remove} className="size-9" />
        </div>
      </div>

      {next && (
        <div className={cn("flex items-center gap-3 rounded-lg border px-4 py-3 mb-6 text-sm", next.due ? "border-danger/25 bg-danger-soft" : "border-border bg-surface")}>
          {next.type === "interview" ? <Video className="size-4 text-accent shrink-0" aria-hidden /> : <CalendarClock className={cn("size-4 shrink-0", next.due ? "text-danger" : "text-muted")} aria-hidden />}
          <p className="flex-1 font-medium">{next.text}</p>
          {next.type === "followup" && (
            <Button variant="secondary" size="sm" onClick={() => actions.finishFollowUp(job)}><Check className="size-4" aria-hidden /> Mark done</Button>
          )}
          {next.type === "interview" && tab !== "interviews" && <Button variant="secondary" size="sm" onClick={() => setTab("interviews")}>Details</Button>}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4 lg:gap-6 items-start">
        <Tabs
          className="lg:col-span-2 min-w-0"
          label="Job sections"
          value={tab}
          onValueChange={setTab}
          tabs={[
            { value: "overview", label: "Overview" },
            { value: "interviews", label: "Interviews", count: interviews.length || null },
            { value: "contacts", label: "Contacts", count: contacts.length || null },
            { value: "activity", label: "Activity" },
          ]}
        >
          <TabPanel value="overview" className="space-y-4">
            <EditableText title="Notes" value={job.notes} emptyText="Nothing noted yet. What did you talk about, and what should you remember?" onSave={(notes) => patch({ notes }, "Notes saved")} />
            <EditableText title="Job description" value={job.description} rows={12} emptyText="Paste the description here. AI tools use it, and postings often disappear." onSave={(description) => patch({ description }, "Description saved")} />
          </TabPanel>
          <TabPanel value="interviews">
            <Interviews items={interviews} onAdd={() => setInterview({})} onEdit={setInterview} onRemove={(iv) => removeItem("interviews", iv, "interview")} />
          </TabPanel>
          <TabPanel value="contacts">
            <Contacts items={contacts} onAdd={() => setContact({})} onEdit={setContact} onRemove={(c) => removeItem("contacts", c, "contact")} />
          </TabPanel>
          <TabPanel value="activity">
            <Card className="p-5"><Timeline job={job} /></Card>
          </TabPanel>
        </Tabs>

        <div className="space-y-4 min-w-0">
          <Card className="p-5">
            <SectionTitle>Details</SectionTitle>
            <dl className="-my-1">
              <Property label="Status">
                <div className="relative">
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 size-2 rounded-full" style={{ background: STATUS_HEX[job.status] }} aria-hidden />
                  <select aria-label="Status" value={job.status} onChange={(e) => actions.changeStatus(job, e.target.value)} className={cn(inlineInput, "pl-6 font-medium")}>
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </Property>
              <PropertySelect label="Priority" value={job.priority} options={PRIORITIES} onChange={(v) => setProp("priority", v)} />
              <Property label="Follow-up">
                <input type="date" aria-label="Follow-up date" value={toDateInput(job.followUpDate)} onChange={(e) => setProp("followUpDate", e.target.value)} className={inlineInput} />
                {job.reminderSent && job.followUpDate && <p className="text-[13px] text-muted">Reminder email sent</p>}
              </Property>
              <Property label="Applied">{fmtDate(job.appliedDate)}</Property>
              <PropertySelect label="Job type" value={job.jobType} options={JOB_TYPES} empty="Not set" onChange={(v) => setProp("jobType", v)} />
              <PropertySelect label="Source" value={job.source} options={SOURCES} empty="Not set" onChange={(v) => setProp("source", v)} />
              {job.matchScore != null && <Property label="Match">{job.matchScore}%</Property>}
              {job.applicationStatus && job.applicationStatus !== "saved" && (
                <Property label="Application"><Link to="/applications" className="inline-block rounded-md"><ApplicationBadge status={job.applicationStatus} /></Link></Property>
              )}
              <Property label="Salary">{salary ? `${salary} a month` : <span className="text-muted">Not set</span>}</Property>
            </dl>
          </Card>

          <Card className="p-5">
            <SectionTitle>Prepare for this job</SectionTitle>
            <ul className="-mx-2">
              {AI_TOOLS.map(([tool, Icon, label]) => (
                <li key={tool}>
                  <Link to={`/ai?tool=${tool}&job=${job._id}`} className="flex items-center gap-3 px-2 h-9 rounded-md text-sm hover:bg-surface-2 transition-colors">
                    <Icon className="size-4 text-muted" aria-hidden /> {label}
                  </Link>
                </li>
              ))}
            </ul>
            {!job.description && <p className="text-[13px] text-muted mt-3">Add the job description first for better results.</p>}
          </Card>
        </div>
      </div>

      <JobFormModal job={editing} onClose={() => setEditing(null)} onSave={actions.save} />
      <ContactModal contact={contact} onClose={() => setContact(null)} onSave={saveContact} />
      <InterviewModal interview={interview} onClose={() => setInterview(null)} onSave={saveInterview} />
    </>
  );
}
