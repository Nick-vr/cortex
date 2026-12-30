import { X } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useId, useRef } from "react";
import { registerOverlayClose } from "@/modules/frame/lib/overlay";

/** Bottom sheet: confirmations, filters, rating and date editing. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  initialFocusRef,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const close = () => onCloseRef.current();
    const unregister = registerOverlayClose(close);
    const frame = requestAnimationFrame(() => {
      (initialFocusRef?.current ?? closeRef.current)?.focus();
    });

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      unregister();
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [initialFocusRef, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        style={{ animation: "wd-fade 150ms ease-out both" }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : "Options"}
        tabIndex={-1}
        className="relative flex max-h-[calc(100dvh-var(--safe-top)-0.75rem)] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[24px] border-t border-line bg-raised pb-safe shadow-[0_-16px_48px_-20px_rgba(0,0,0,0.9)]"
        style={{ animation: "wd-fade 220ms cubic-bezier(0.22,0.61,0.36,1) both" }}
      >
        <div className="relative flex shrink-0 justify-center pt-3">
          <span className="h-1 w-10 rounded-full bg-white/20" />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="press absolute right-[max(0.5rem,var(--safe-right))] top-2 flex h-11 w-11 items-center justify-center rounded-full text-ink-mute"
          >
            <X size={19} />
          </button>
        </div>
        {title && (
          <h3
            id={titleId}
            className="shrink-0 px-5 pb-1 pr-16 pt-4 text-[16px] font-semibold text-ink"
          >
            {title}
          </h3>
        )}
        <div className="overscroll-contain overflow-y-auto px-[max(1.25rem,var(--safe-left))] pb-6 pr-[max(1.25rem,var(--safe-right))] pt-2">
          {children}
        </div>
      </div>
    </div>
  );
}

export function SheetButton({
  label,
  onClick,
  variant = "default",
}: {
  label: string;
  onClick: () => void;
  variant?: "default" | "primary" | "danger";
}) {
  const styles = {
    default: "bg-card text-ink ring-1 ring-line",
    primary: "bg-accent text-white",
    danger: "bg-card text-bad ring-1 ring-line",
  }[variant];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`press mt-2 w-full rounded-[14px] px-4 py-3.5 text-[14px] font-semibold ${styles}`}
    >
      {label}
    </button>
  );
}
