import { createContext, useCallback, useContext, useState } from "react";
import { AlertDialog } from "radix-ui";
import Button from "../components/ui/Button";
import { overlayClass, panelClass, positionerClass, useDialogMemory } from "../components/ui/Modal";

const ConfirmContext = createContext(null);

// usage: const confirm = useConfirm(); if (await confirm({ title, message })) { ... }
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null); // { title, message, confirmText, danger, resolve }

  const confirm = useCallback(
    (opts) => new Promise((resolve) => setState({ confirmText: "Confirm", danger: true, ...opts, resolve })),
    []
  );

  const close = (answer) => {
    state?.resolve(answer);
    setState(null);
  };

  const { content, restoreFocus } = useDialogMemory(!!state, state);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog.Root open={!!state} onOpenChange={(open) => !open && close(false)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className={overlayClass} />
          <div className={positionerClass}>
            <AlertDialog.Content className={`${panelClass} sm:max-w-md p-6`} onCloseAutoFocus={restoreFocus}>
              <AlertDialog.Title className="font-semibold">{content?.title || "Are you sure?"}</AlertDialog.Title>
              <AlertDialog.Description className="text-sm text-muted mt-2">{content?.message}</AlertDialog.Description>
              <div className="flex justify-end gap-2 mt-6">
                <AlertDialog.Cancel asChild>
                  <Button variant="secondary">Cancel</Button>
                </AlertDialog.Cancel>
                <Button variant={content?.danger ? "danger" : "primary"} onClick={() => close(true)}>
                  {content?.confirmText}
                </Button>
              </div>
            </AlertDialog.Content>
          </div>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);
