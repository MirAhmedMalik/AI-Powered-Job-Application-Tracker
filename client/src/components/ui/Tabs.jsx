import { Tabs as T } from "radix-ui";
import { cn } from "../../lib/format";

// <Tabs value onValueChange label tabs={[{ value, label, icon, count }]}><TabPanel value="a" /></Tabs>
export function Tabs({ tabs, label, className = "", children, ...props }) {
  return (
    <T.Root {...props} className={className}>
      <T.List aria-label={label} className="flex gap-6 border-b border-border overflow-x-auto [scrollbar-width:none]">
        {tabs.map(({ value, label: text, icon: Icon, count }) => (
          <T.Trigger
            key={value}
            value={value}
            className="inline-flex items-center gap-2 h-10 border-b-2 border-transparent text-sm font-medium text-muted whitespace-nowrap transition-colors hover:text-fg data-[state=active]:border-fg data-[state=active]:text-fg"
          >
            {Icon && <Icon className="size-4" aria-hidden />}
            {text}
            {count != null && <span className="text-xs text-muted tabular-nums">{count}</span>}
          </T.Trigger>
        ))}
      </T.List>
      {children}
    </T.Root>
  );
}

export function TabPanel({ className = "", ...props }) {
  return <T.Content className={cn("pt-6 animate-fade-in", className)} {...props} />;
}
