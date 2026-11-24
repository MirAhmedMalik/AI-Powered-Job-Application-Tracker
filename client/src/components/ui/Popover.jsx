import { Popover as P } from "radix-ui";
import { cn } from "../../lib/format";

export const Popover = P.Root;
export const PopoverTrigger = (props) => <P.Trigger asChild {...props} />;

export function PopoverContent({ className = "", ...props }) {
  return (
    <P.Portal>
      <P.Content
        sideOffset={6}
        collisionPadding={16}
        align="start"
        className={cn(
          "z-40 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-surface p-4 shadow-md outline-none data-[state=open]:animate-scale-in data-[state=closed]:animate-fade-out",
          className
        )}
        {...props}
      />
    </P.Portal>
  );
}
