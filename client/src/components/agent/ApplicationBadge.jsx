// status of a prepared application, in words people use
const LABELS = {
  saved: ["Saved", "text-muted"],
  preparing: ["Preparing", "text-muted"],
  awaiting_approval: ["Needs your approval", "text-warning"],
  approved: ["Approved", "text-accent"],
  opened: ["Ready to submit", "text-accent"],
  submitted: ["Submitted", "text-success"],
  rejected: ["Not applying", "text-muted"],
  failed: ["Failed", "text-danger"],
};

export default function ApplicationBadge({ status }) {
  const [text, tone] = LABELS[status] || [];
  return text ? <span className={`badge border border-border bg-surface ${tone}`}>{text}</span> : null;
}
