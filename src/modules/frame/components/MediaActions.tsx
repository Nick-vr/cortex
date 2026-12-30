import type { LucideIcon } from "lucide-react";
import { cn } from "@/modules/frame/lib/utils";

/** Compact pill actions (Watching / Watchlist / Favourite / Rate). */
export function ActionPill({
  icon: Icon,
  label,
  active,
  onClick,
  className,
  iconOnly = false,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  /** Renders just the glyph (used for Favourite, which needs no words). */
  iconOnly?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      className={cn(
        "press flex min-h-11 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-colors duration-150",
        iconOnly ? "w-[44px] shrink-0 px-0" : "px-4",
        active
          ? "bg-accent text-white shadow-[0_6px_18px_-8px_rgba(44,158,181,0.9)]"
          : "bg-card text-ink-dim ring-1 ring-line",
        className,
      )}
    >
      <Icon size={iconOnly ? 17 : 15} className={active && iconOnly ? "fill-white" : undefined} />
      {!iconOnly && <span className="whitespace-nowrap">{label}</span>}
    </button>
  );
}

export function MediaActions({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-2 px-4 pt-4">{children}</div>;
}
