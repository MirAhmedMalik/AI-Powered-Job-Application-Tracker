import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Command } from "cmdk";
import { Dialog } from "radix-ui";
import { LogOut, Moon, Plus, Search, Sun } from "lucide-react";
import { jobsApi } from "../../services/jobs";
import useDebounce from "../../hooks/useDebounce";
import { useTheme } from "../../context/ThemeContext";
import { CompanyAvatar, StatusBadge, Spinner } from "../ui";
import { overlayClass } from "../ui/Modal";
import { ALL_PAGES } from "./nav";

const itemClass =
  "flex items-center gap-3 rounded-md px-2.5 min-h-10 text-sm cursor-pointer select-none data-[selected=true]:bg-surface-2";
const groupClass =
  "[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted";

// jobs that match the text, searched on the server (scoped to the logged-in user)
function useJobSearch(query, enabled) {
  const q = useDebounce(query.trim(), 250);
  const [state, setState] = useState({ q: "", items: [] });

  useEffect(() => {
    if (!enabled || q.length < 2) return;
    let active = true;
    jobsApi
      .list({ search: q, page: 1, limit: 6 })
      .then((res) => active && setState({ q, items: res.items }))
      .catch(() => active && setState({ q, items: [] }));
    return () => { active = false; };
  }, [q, enabled]);

  const typed = query.trim();
  if (typed.length < 2) return { items: [], searching: false };
  return { items: state.items, searching: state.q !== typed };
}

export default function CommandMenu({ open, onOpenChange, onLogout }) {
  const navigate = useNavigate();
  const { isDark, toggle } = useTheme();
  const [query, setQuery] = useState("");
  const { items, searching } = useJobSearch(query, open);

  const run = (fn) => {
    onOpenChange(false);
    setQuery("");
    fn();
  };
  const go = (to) => run(() => navigate(to));

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setQuery("");
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={overlayClass} />
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh] pointer-events-none">
          <Dialog.Content
            aria-describedby={undefined}
            className="pointer-events-auto w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-surface shadow-lg outline-none data-[state=open]:animate-scale-in data-[state=closed]:animate-scale-out"
          >
            <Dialog.Title className="sr-only">Search and commands</Dialog.Title>
            <Command loop>
              <div className="flex items-center gap-3 border-b border-border px-4">
                {searching ? <Spinner className="size-4 text-muted" /> : <Search className="size-4 text-muted shrink-0" aria-hidden />}
                <Command.Input
                  value={query}
                  onValueChange={setQuery}
                  placeholder="Search jobs, pages and actions"
                  className="h-12 flex-1 min-w-0 bg-transparent text-base sm:text-sm outline-none focus-visible:outline-none placeholder:text-muted"
                />
                <kbd className="kbd hidden sm:inline-grid">Esc</kbd>
              </div>

              <Command.List className="max-h-[min(60vh,24rem)] overflow-y-auto p-2">
                <Command.Empty className="py-10 text-center text-sm text-muted">
                  {searching ? "Searching…" : `Nothing matches “${query}”`}
                </Command.Empty>

                {items.length > 0 && (
                  <Command.Group heading="Jobs" className={groupClass}>
                    {items.map((job) => (
                      <Command.Item
                        key={job._id}
                        value={`${job.role} ${job.company} ${job.location} ${job._id}`}
                        onSelect={() => go(`/jobs/${job._id}`)}
                        className={itemClass}
                      >
                        <CompanyAvatar name={job.company} size="size-7" />
                        <span className="min-w-0 flex-1 truncate">
                          {job.role} <span className="text-muted">at {job.company}</span>
                        </span>
                        <StatusBadge status={job.status} />
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                <Command.Group heading="Actions" className={groupClass}>
                  <Command.Item value="Add job new application create" onSelect={() => go("/jobs?new=1")} className={itemClass}>
                    <Plus className="size-4 text-muted" aria-hidden /> Add job
                  </Command.Item>
                  <Command.Item value="Switch theme light dark mode" onSelect={() => run(toggle)} className={itemClass}>
                    {isDark ? <Sun className="size-4 text-muted" aria-hidden /> : <Moon className="size-4 text-muted" aria-hidden />}
                    Switch to {isDark ? "light" : "dark"} mode
                  </Command.Item>
                  <Command.Item value="Log out sign out" onSelect={() => run(onLogout)} className={itemClass}>
                    <LogOut className="size-4 text-muted" aria-hidden /> Log out
                  </Command.Item>
                </Command.Group>

                <Command.Group heading="Go to" className={groupClass}>
                  {ALL_PAGES.map(({ to, label, icon: Icon }) => (
                    <Command.Item key={to} value={`Go to ${label}`} onSelect={() => go(to)} className={itemClass}>
                      <Icon className="size-4 text-muted" aria-hidden /> {label}
                    </Command.Item>
                  ))}
                </Command.Group>
              </Command.List>
            </Command>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
