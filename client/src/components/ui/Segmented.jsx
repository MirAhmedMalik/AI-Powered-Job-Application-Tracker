import { RadioGroup } from "radix-ui";
import { cn } from "../../lib/format";

// segmented control (Board / List etc.): arrow keys move between options
export function Segmented({ value, onChange, options, label, className = "" }) {
  return (
    <RadioGroup.Root
      value={value}
      onValueChange={onChange}
      aria-label={label}
      orientation="horizontal"
      className={cn("inline-flex p-0.5 rounded-lg bg-surface-2 border border-border", className)}
    >
      {options.map(({ value: v, label: l, icon: Icon }) => (
        <RadioGroup.Item
          key={v}
          value={v}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-sm font-medium whitespace-nowrap text-muted hover:text-fg transition-colors data-[state=checked]:bg-surface data-[state=checked]:text-fg data-[state=checked]:shadow-sm"
        >
          {Icon && <Icon className="size-4" aria-hidden />}
          {l}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
