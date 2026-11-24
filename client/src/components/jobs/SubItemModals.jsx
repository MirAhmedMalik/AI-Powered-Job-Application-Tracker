import { useEffect, useState } from "react";
import Modal from "../ui/Modal";
import { Alert, Button, Input, Select, Textarea } from "../ui";
import { INTERVIEW_MODES } from "../../lib/constants";
import { toDateTimeInput, errorMessage } from "../../lib/format";

// shared submit logic for the two small modals
function useSubForm(item, toForm) {
  const [form, setForm] = useState(toForm(item || {}));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (item) { setForm(toForm(item)); setError(""); }
  }, [item]); // eslint-disable-line react-hooks/exhaustive-deps
  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  return { form, onChange, error, setError, busy, setBusy };
}

const ErrorBox = ({ error }) => <Alert>{error}</Alert>;

// ---------------------------------------------------------------- contact
const contactForm = (c) => ({ name: c.name || "", role: c.role || "", email: c.email || "", phone: c.phone || "" });

export function ContactModal({ contact, onClose, onSave }) {
  const { form, onChange, error, setError, busy, setBusy } = useSubForm(contact, contactForm);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setError("Name is required");
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) return setError("Email is not valid");
    setBusy(true);
    try {
      await onSave({ ...contact, ...form });
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Could not save contact"));
    }
    setBusy(false);
  };

  return (
    <Modal open={!!contact} onClose={onClose} title={contact?._id ? "Edit contact" : "Add contact"} size="sm">
      <form onSubmit={submit} noValidate className="space-y-4">
        <ErrorBox error={error} />
        <Input label="Name" name="name" value={form.name} onChange={onChange} required autoFocus />
        <Input label="Role" name="role" value={form.role} onChange={onChange} placeholder="e.g. HR Manager" />
        <Input label="Email" name="email" type="email" value={form.email} onChange={onChange} />
        <Input label="Phone" name="phone" type="tel" value={form.phone} onChange={onChange} />
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}

// -------------------------------------------------------------- interview
const interviewForm = (iv) => ({
  title: iv.title || "",
  date: toDateTimeInput(iv.date),
  mode: iv.mode || "Online",
  location: iv.location || "",
  notes: iv.notes || "",
});

export function InterviewModal({ interview, onClose, onSave }) {
  const { form, onChange, error, setError, busy, setBusy } = useSubForm(interview, interviewForm);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.date) return setError("Pick the interview date and time");
    setBusy(true);
    try {
      // datetime-local is local time -> send as ISO (UTC)
      await onSave({ ...interview, ...form, date: new Date(form.date).toISOString() });
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Could not save interview"));
    }
    setBusy(false);
  };

  return (
    <Modal
      open={!!interview}
      onClose={onClose}
      title={interview?._id ? "Edit interview" : "Add interview"}
      description="You'll get an email reminder within 24 hours before it."
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <ErrorBox error={error} />
        <Input label="Round" name="title" value={form.title} onChange={onChange} placeholder="e.g. Technical interview" autoFocus />
        <div className="grid sm:grid-cols-2 gap-4">
          <Input label="Date & time" name="date" type="datetime-local" value={form.date} onChange={onChange} required />
          <Select label="Mode" name="mode" value={form.mode} onChange={onChange}>
            {INTERVIEW_MODES.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </div>
        <Input label="Location or meeting link" name="location" value={form.location} onChange={onChange} placeholder="Google Meet link or office address" />
        <Textarea label="Notes" name="notes" rows={3} value={form.notes} onChange={onChange} placeholder="Who's interviewing, topics to revise" />
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}
