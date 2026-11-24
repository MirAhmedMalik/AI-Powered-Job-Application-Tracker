import { ListFilter, Search, X } from "lucide-react";
import { Button, Popover, PopoverContent, PopoverTrigger, Select } from "../ui";
import { STATUSES, JOB_TYPES, PRIORITIES, SOURCES, SORT_OPTIONS } from "../../lib/constants";

const FIELDS = [
  { key: "status", label: "Status", options: STATUSES },
  { key: "jobType", label: "Job type", options: JOB_TYPES },
  { key: "priority", label: "Priority", options: PRIORITIES },
  { key: "source", label: "Source", options: SOURCES },
];

// search + one filter popover + removable chips. filters = plain object; onChange(key, value).
export default function JobFilters({ filters, onChange, onClear, showSort, children }) {
  const active = FIELDS.filter((f) => filters[f.key]).map((f) => ({ key: f.key, text: `${f.label}: ${filters[f.key]}` }));
  if (filters.starred) active.push({ key: "starred", text: "Starred" });

  return (
    <div className="space-y-3 mb-4">
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <div className="relative flex-1 min-w-48">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" aria-hidden />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange("search", e.target.value)}
            placeholder="Search company, role or location"
            aria-label="Search jobs"
            className="input pl-9"
          />
        </div>

        <Popover>
          <PopoverTrigger>
            <Button variant="secondary">
              <ListFilter className="size-4" aria-hidden /> Filter
              {active.length > 0 && <span className="text-muted tabular-nums">{active.length}</span>}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="space-y-3">
            {FIELDS.map((f) => (
              <Select key={f.key} label={f.label} value={filters[f.key]} onChange={(e) => onChange(f.key, e.target.value)}>
                <option value="">Any</option>
                {f.options.map((o) => <option key={o}>{o}</option>)}
              </Select>
            ))}
            <label className="flex items-center gap-2.5 text-sm font-medium py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={!!filters.starred}
                onChange={(e) => onChange("starred", e.target.checked ? "true" : "")}
                className="size-4 accent-(--accent)"
              />
              Starred only
            </label>
          </PopoverContent>
        </Popover>

        {showSort && (
          <select aria-label="Sort by" value={filters.sort} onChange={(e) => onChange("sort", e.target.value)} className="input w-auto">
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        )}
      </div>

      {active.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {active.map(({ key, text }) => (
            <button
              key={key}
              onClick={() => onChange(key, "")}
              className="badge h-7 border border-border bg-surface text-fg hover:bg-surface-2 transition-colors"
              aria-label={`Remove filter ${text}`}
            >
              {text} <X className="size-3 text-muted" aria-hidden />
            </button>
          ))}
          <Button variant="ghost" size="sm" className="h-7" onClick={onClear}>Clear all</Button>
        </div>
      )}
    </div>
  );
}
