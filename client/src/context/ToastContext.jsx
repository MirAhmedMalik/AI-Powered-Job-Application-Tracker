import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { Toast } from "radix-ui";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const ICONS = {
  success: <CheckCircle2 className="size-4 mt-0.5 text-success shrink-0" aria-hidden />,
  error: <AlertCircle className="size-4 mt-0.5 text-danger shrink-0" aria-hidden />,
  info: <Info className="size-4 mt-0.5 text-accent shrink-0" aria-hidden />,
};

// Radix toasts: pause on hover, swipe to dismiss, F8 jumps to the list
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const push = useCallback((type, message) => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-3), { id, type, message, open: true }]); // max 4 on screen
  }, []);

  const dismiss = useCallback((id) => {
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, open: false } : x)));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 200); // after the close animation
  }, []);

  const toast = useMemo(
    () => ({
      success: (m) => push("success", m),
      error: (m) => push("error", m),
      info: (m) => push("info", m),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={toast}>
      <Toast.Provider swipeDirection="right" label="Notification">
        {children}
        {toasts.map((t) => (
          <Toast.Root
            key={t.id}
            open={t.open}
            onOpenChange={(open) => !open && dismiss(t.id)}
            type={t.type === "error" ? "foreground" : "background"}
            duration={t.type === "error" ? 6000 : 3500}
            className="pointer-events-auto flex items-start gap-3 rounded-lg border border-border bg-surface p-3 shadow-md data-[state=open]:animate-slide-up data-[state=closed]:animate-fade-out data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x) data-[swipe=cancel]:translate-x-0 data-[swipe=end]:animate-fade-out"
          >
            {ICONS[t.type]}
            <Toast.Description className="text-sm flex-1">{t.message}</Toast.Description>
            <Toast.Close className="btn btn-ghost btn-icon size-6 -my-0.5" aria-label="Dismiss">
              <X className="size-3.5" />
            </Toast.Close>
          </Toast.Root>
        ))}
        <Toast.Viewport className="fixed z-[60] bottom-20 lg:bottom-6 inset-x-4 sm:left-auto sm:w-90 flex flex-col gap-2 outline-none pointer-events-none" />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
