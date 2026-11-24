import { ExternalLink, MoreHorizontal, Pencil, Star, Trash2 } from "lucide-react";
import { Button, Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from "../ui";
import { STATUSES } from "../../lib/constants";
import { cn } from "../../lib/format";

// "..." menu for a job: the keyboard and touch way to do everything a drag can do
export default function JobMenu({ job, onStatus, onStar, onEdit, onDelete, className = "" }) {
  return (
    <Menu>
      <MenuTrigger>
        <Button variant="ghost" size="icon" className={cn("size-8 data-[state=open]:bg-surface-2", className)} aria-label={`Actions for ${job.role} at ${job.company}`}>
          <MoreHorizontal className="size-4" />
        </Button>
      </MenuTrigger>
      <MenuContent align="end">
        <MenuLabel>Move to</MenuLabel>
        <MenuRadioGroup value={job.status} onValueChange={(s) => s !== job.status && onStatus(job, s)}>
          {STATUSES.map((s) => <MenuRadioItem key={s} value={s}>{s}</MenuRadioItem>)}
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem icon={Star} onSelect={() => onStar(job)}>{job.starred ? "Remove star" : "Star"}</MenuItem>
        {/^https?:\/\//.test(job.link) && (
          <MenuItem icon={ExternalLink} onSelect={() => window.open(job.link, "_blank", "noopener,noreferrer")}>Open posting</MenuItem>
        )}
        <MenuItem icon={Pencil} onSelect={() => onEdit(job)}>Edit</MenuItem>
        <MenuSeparator />
        <MenuItem icon={Trash2} danger onSelect={() => onDelete(job)}>Delete</MenuItem>
      </MenuContent>
    </Menu>
  );
}
