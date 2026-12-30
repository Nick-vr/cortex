import { cn } from "@/modules/frame/lib/utils";
import { Sheet, SheetButton } from "./Sheet";

/** Personal 1-10 rating, kept visually separate from the TMDB score. */
export function RatingSheet({
  open,
  current,
  onClose,
  onSelect,
  onClear,
}: {
  open: boolean;
  current: number | null;
  onClose: () => void;
  onSelect: (rating: number) => void;
  onClear?: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="My rating">
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((value) => (
          <button
            key={value}
            type="button"
            aria-label={`${value} out of 10`}
            aria-pressed={current === value}
            onClick={() => onSelect(value)}
            className={cn(
              "press flex h-12 items-center justify-center rounded-[14px] text-[15px] font-bold transition-colors duration-150",
              current === value ? "bg-accent text-white" : "bg-card text-ink-dim ring-1 ring-line",
            )}
          >
            {value}
          </button>
        ))}
      </div>
      {current && onClear && (
        <SheetButton label="Clear rating" variant="danger" onClick={onClear} />
      )}
    </Sheet>
  );
}
