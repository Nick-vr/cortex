import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export function Confirm({ request, close }: { request: ConfirmRequest | null; close: () => void }) {
  if (!request) return null;
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="flux-shade flux-confirm-shade" />
        <Dialog.Content className="flux editor confirm-dialog" aria-describedby="flux-confirm-desc">
          <div className="sheet-handle" aria-hidden="true" />
          <div className="line">
            <Dialog.Title asChild>
              <h2>{request.title}</h2>
            </Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className="icon-btn" aria-label="Close">
                <X size={18} />
              </button>
            </Dialog.Close>
          </div>
          <p id="flux-confirm-desc" className="confirm-message">
            {request.message}
          </p>
          <div className="confirm-actions">
            <button type="button" className="outline" onClick={close}>
              {request.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="button"
              className={request.danger ? "action danger-solid" : "action"}
              onClick={() => {
                const fn = request.onConfirm;
                close();
                fn();
              }}
            >
              {request.confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
