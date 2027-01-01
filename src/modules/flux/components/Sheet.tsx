import * as Dialog from "@radix-ui/react-dialog";
import { useBlocker } from "@tanstack/react-router";
import { X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Confirm, type ConfirmRequest } from "./Confirm";

export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const [dirty, setDirty] = useState(false);
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);

  function dismiss() {
    if (!dirty) {
      close();
      return;
    }
    setConfirming({
      title: "Discard unsaved changes?",
      message: "You have edits in this form that haven’t been saved yet.",
      confirmLabel: "Discard",
      cancelLabel: "Keep editing",
      danger: true,
      onConfirm: close,
    });
  }

  useBlocker({
    shouldBlockFn: ({ action }) => {
      if (action === "BACK" || action === "GO") {
        dismiss();
        return true;
      }
      if (dirty) {
        dismiss();
        return true;
      }
      return false;
    },
    enableBeforeUnload: dirty,
  });

  return (
    <>
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) dismiss();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="flux-shade" />
          <Dialog.Content
            className="flux editor"
            aria-describedby={undefined}
            onChangeCapture={() => setDirty(true)}
          >
            <div className="sheet-handle" aria-hidden="true" />
            <div className="line">
              <Dialog.Title asChild>
                <h2>{title}</h2>
              </Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" className="icon-btn" aria-label="Close">
                  <X size={18} />
                </button>
              </Dialog.Close>
            </div>
            {children}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Confirm request={confirming} close={() => setConfirming(null)} />
    </>
  );
}
