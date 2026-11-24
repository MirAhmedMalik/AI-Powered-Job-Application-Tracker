import { useEffect, useState } from "react";
import Modal from "../ui/Modal";
import { Alert, Button, Input, Select, Textarea } from "../ui";
import { STATUSES, JOB_TYPES, PRIORITIES, SOURCES, CURRENCIES } from "../../lib/constants";
import { toDateInput, errorMessage } from "../../lib/format";

const toForm = (job = {}) => ({
  company: job.company || "",
  role: job.role || "",
  link: job.link || "",
  location: job.location || "",
  jobType: job.jobType || "",
  status: job.status || "Applied",
  priority: job.priority || "Medium",
  source: job.source || "",
  appliedDate: toDateInput(job.appliedDate || new Date()),
  followUpDate: toDateInput(job.followUpDate),
  salaryMin: job.salaryMin ?? "",
  salaryMax: job.salaryMax ?? "",
  salaryCurrency: job.salaryCurrency || "PKR",
  description: job.description || "",
  notes: job.notes || "",
});

// Add / edit popup. job = null (closed), {} (new) or a job (edit).
export default function JobFormModal({ job, onClose, onSave }) {
  const isEdit = !!job?._id;
  const [form, setForm] = useState(toForm(job || {}));
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (job) {
      setForm(toForm(job));
      setErrors({});
      setError("");
    }
  }, [job]);

  const onChange = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setErrors((x) => ({ ...x, [e.target.name]: "" }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const local = {};
    if (!form.company.trim()) local.company = "Company is required";
    if (!form.role.trim()) local.role = "Role is required";
    if (form.link && !/^https?:\/\//i.test(form.link)) local.link = "Link must start with http:// or https://";
    if (form.salaryMin !== "" && form.salaryMax !== "" && Number(form.salaryMin) > Number(form.salaryMax))
      local.salaryMax = "Max must be more than min";
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    setError("");
    try {
      await onSave(form, job?._id);
      onClose();
    } catch (err) {
      setErrors(err.response?.data?.errors || {});
      setError(errorMessage(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!job}
      onClose={onClose}
      size="lg"
      title={isEdit ? "Edit job" : "Add a job"}
      description={isEdit ? `${job.role} at ${job.company}` : "Only company and role are required."}
    >
      <form id="job-form" onSubmit={onSubmit} noValidate className="space-y-5">
        <Alert>{error}</Alert>

        <div className="grid sm:grid-cols-2 gap-4">
          <Input label="Company" name="company" value={form.company} onChange={onChange} error={errors.company} required autoFocus />
          <Input label="Role" name="role" value={form.role} onChange={onChange} error={errors.role} required placeholder="e.g. Frontend Intern" />
          <Input label="Location" name="location" value={form.location} onChange={onChange} placeholder="e.g. Lahore" />
          <Select label="Job type" name="jobType" value={form.jobType} onChange={onChange}>
            <option value="">Not set</option>
            {JOB_TYPES.map((t) => <option key={t}>{t}</option>)}
          </Select>
          <Select label="Status" name="status" value={form.status} onChange={onChange}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </Select>
          <Select label="Priority" name="priority" value={form.priority} onChange={onChange}>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </Select>
          <Select label="Source" name="source" value={form.source} onChange={onChange}>
            <option value="">Not set</option>
            {SOURCES.map((s) => <option key={s}>{s}</option>)}
          </Select>
          <Input label="Job link" name="link" type="url" value={form.link} onChange={onChange} error={errors.link} placeholder="https://..." />
          <Input label="Applied date" name="appliedDate" type="date" value={form.appliedDate} onChange={onChange} error={errors.appliedDate} />
          <Input
            label="Follow-up reminder"
            name="followUpDate"
            type="date"
            value={form.followUpDate}
            onChange={onChange}
            hint="We'll email you on this day"
          />
        </div>

        <fieldset>
          <legend className="label">Salary range (monthly)</legend>
          <div className="grid grid-cols-[1fr_1fr_96px] gap-2">
            <Input aria-label="Minimum salary" name="salaryMin" type="number" min="0" inputMode="numeric" value={form.salaryMin} onChange={onChange} placeholder="Min" error={errors.salaryMin} />
            <Input aria-label="Maximum salary" name="salaryMax" type="number" min="0" inputMode="numeric" value={form.salaryMax} onChange={onChange} placeholder="Max" error={errors.salaryMax} />
            <Select aria-label="Currency" name="salaryCurrency" value={form.salaryCurrency} onChange={onChange}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </div>
        </fieldset>

        <Textarea
          label="Job description"
          name="description"
          rows={4}
          value={form.description}
          onChange={onChange}
          hint="Paste it here to use it later in AI Tools"
        />
        <Textarea label="Notes" name="notes" rows={3} value={form.notes} onChange={onChange} placeholder="Anything to remember" />

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{isEdit ? "Save changes" : "Add job"}</Button>
        </div>
      </form>
    </Modal>
  );
}
