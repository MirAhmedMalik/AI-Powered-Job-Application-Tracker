import { useCallback } from "react";
import { jobsApi } from "../services/jobs";
import { useToast } from "../context/ToastContext";
import { useConfirm } from "../context/ConfirmContext";
import { errorMessage } from "../lib/format";

// Shared job actions with toasts + confirm. onChange runs after any successful change.
export default function useJobActions(onChange) {
  const toast = useToast();
  const confirm = useConfirm();

  const save = useCallback(
    async (data, id) => {
      const job = id ? await jobsApi.update(id, data) : await jobsApi.create(data);
      toast.success(id ? "Job updated" : "Job added");
      onChange?.(job);
      return job;
    },
    [toast, onChange]
  );

  const changeStatus = useCallback(
    async (job, status) => {
      try {
        const updated = await jobsApi.update(job._id, { status });
        toast.success(`Moved to ${status}`);
        onChange?.(updated);
        return updated;
      } catch (err) {
        toast.error(errorMessage(err, "Could not update status"));
        onChange?.();
      }
    },
    [toast, onChange]
  );

  const toggleStar = useCallback(
    async (job) => {
      try {
        const updated = await jobsApi.toggleStar(job._id);
        onChange?.(updated);
        return updated;
      } catch (err) {
        toast.error(errorMessage(err));
      }
    },
    [toast, onChange]
  );

  // clear the follow-up date after you followed up
  const finishFollowUp = useCallback(
    async (job) => {
      try {
        const updated = await jobsApi.update(job._id, { followUpDate: "" });
        toast.success("Follow-up done");
        onChange?.(updated);
      } catch (err) {
        toast.error(errorMessage(err, "Could not update the follow-up"));
      }
    },
    [toast, onChange]
  );

  const remove = useCallback(
    async (job) => {
      const ok = await confirm({
        title: "Delete this job?",
        message: `${job.role} at ${job.company} will be deleted with its contacts and interviews. This can't be undone.`,
        confirmText: "Delete",
      });
      if (!ok) return false;
      try {
        await jobsApi.remove(job._id);
        toast.success("Job deleted");
        onChange?.(null, job._id);
        return true;
      } catch (err) {
        toast.error(errorMessage(err, "Could not delete job"));
        return false;
      }
    },
    [confirm, toast, onChange]
  );

  return { save, changeStatus, toggleStar, finishFollowUp, remove };
}
