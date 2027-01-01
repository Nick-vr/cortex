import * as Dialog from "@radix-ui/react-dialog";
import { useBlocker } from "@tanstack/react-router";
import { X } from "lucide-react";
import { type ReactNode, useState } from "react";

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
  function dismiss() {
    if (!dirty || confirm("Discard the unsaved changes in this form?")) close();
  }
  useBlocker({
    shouldBlockFn: ({ action }) => {
      if (action === "BACK" || action === "GO") {
        dismiss();
        return true;
      }
      return dirty && !confirm("Leave and discard the unsaved changes in this form?");
    },
    enableBeforeUnload: dirty,
  });
  return (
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
  );
}
