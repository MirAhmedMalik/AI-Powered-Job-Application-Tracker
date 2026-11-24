import { DropdownMenu as D } from "radix-ui";
import { Check } from "lucide-react";
import { cn } from "../../lib/format";

export const Menu = D.Root;
export const MenuTrigger = (props) => <D.Trigger asChild {...props} />;

export function MenuContent({ className = "", children, ...props }) {
  return (
    <D.Portal>
      <D.Content
        sideOffset={6}
        collisionPadding={8}
        className={cn(
          "z-50 min-w-52 rounded-lg border border-border bg-surface p-1 shadow-md data-[state=open]:animate-scale-in data-[state=closed]:animate-fade-out",
          className
        )}
        {...props}
      >
        {children}
      </D.Content>
    </D.Portal>
  );
}

export function MenuItem({ icon: Icon, danger = false, className = "", children, ...props }) {
  return (
    <D.Item className={cn("menu-item", danger && "text-danger", className)} {...props}>
      {Icon && <Icon className={cn("size-4", !danger && "text-muted")} aria-hidden />}
      {children}
    </D.Item>
  );
}

export const MenuSeparator = () => <D.Separator className="h-px bg-border -mx-1 my-1" />;
export const MenuLabel = ({ children }) => <D.Label className="px-2 py-1.5 text-xs font-medium text-muted">{children}</D.Label>;
export const MenuRadioGroup = D.RadioGroup;

export function MenuRadioItem({ icon: Icon, children, ...props }) {
  return (
    <D.RadioItem className="menu-item" {...props}>
      {Icon && <Icon className="size-4 text-muted" aria-hidden />}
      <span className="flex-1">{children}</span>
      <D.ItemIndicator>
        <Check className="size-4 text-accent" aria-hidden />
      </D.ItemIndicator>
    </D.RadioItem>
  );
}
