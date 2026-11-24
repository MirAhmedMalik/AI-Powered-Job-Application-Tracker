import { useRef } from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "../../lib/format";

const SIZES = { sm: "sm:max-w-md", md: "sm:max-w-lg", lg: "sm:max-w-2xl" };

export const overlayClass =
  "fixed inset-0 z-50 bg-overlay data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out";

// the positioner centers the panel, so the panel itself is free to animate with transform
export const positionerClass = "fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 pointer-events-none";

export const panelClass =
  "pointer-events-auto relative w-full max-h-[92dvh] flex flex-col bg-surface border border-border shadow-lg " +
  "rounded-t-3xl sm:rounded-2xl outline-none data-[state=open]:animate-slide-up data-[state=closed]:animate-slide-down " +
  "sm:data-[state=open]:animate-scale-in sm:data-[state=closed]:animate-scale-out";

// Remembers what had focus when the dialog opened, and keeps the last content on
// screen while the close animation plays (callers usually clear their state first).
export function useDialogMemory(open, content) {
  const wasOpen = useRef(false);
  const opener = useRef(null);
  const last = useRef(content);
  if (open && !wasOpen.current) opener.current = document.activeElement;
  wasOpen.current = open;
  if (open) last.current = content;
  return {
    content: last.current,
    restoreFocus: (e) => {
      e.preventDefault();
      opener.current?.focus?.();
    },
  };
}

// Radix dialog: focus trap, Esc, outside click, scroll lock.
// Bottom sheet on phones, centered card on larger screens.
export default function Modal({ open, onClose, title, description, children, footer, size = "md" }) {
  const { content: c, restoreFocus } = useDialogMemory(open, { title, description, children, footer });

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlayClass} />
        <div className={positionerClass}>
          <Dialog.Content
            className={cn(panelClass, SIZES[size])}
            onCloseAutoFocus={restoreFocus}
            {...(!c.description && { "aria-describedby": undefined })}
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4">
              <div className="min-w-0">
                <Dialog.Title className="font-semibold">{c.title}</Dialog.Title>
                {c.description && <Dialog.Description className="text-sm text-muted mt-0.5">{c.description}</Dialog.Description>}
              </div>
              <Dialog.Close className="btn btn-ghost btn-icon size-8 -mr-2 -mt-1" aria-label="Close dialog">
                <X className="size-4" />
              </Dialog.Close>
            </div>
            <div className="px-6 pb-6 overflow-y-auto">{c.children}</div>
            {c.footer && <div className="px-6 py-4 border-t border-border flex justify-end gap-2">{c.footer}</div>}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
