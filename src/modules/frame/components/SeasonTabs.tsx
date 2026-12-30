import { cn } from "@/modules/frame/lib/utils";

/** Horizontally scrollable season pills; long-running shows stay usable. */
export function SeasonTabs({
  seasons,
  selected,
  onSelect,
}: {
  seasons: { seasonNumber: number; name: string }[];
  selected: number;
  onSelect: (season: number) => void;
}) {
  return (
    <div role="tablist" aria-label="Seasons" className="scroll-x flex gap-2 px-4 py-3">
      {seasons.map((season) => {
        const active = season.seasonNumber === selected;
        return (
          <button
            key={season.seasonNumber}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(season.seasonNumber)}
            className={cn(
              "press min-h-11 shrink-0 rounded-full px-4 text-[13px] font-semibold transition-colors duration-150",
              active
                ? "bg-accent text-white shadow-[0_6px_18px_-8px_rgba(44,158,181,0.9)]"
                : "bg-card text-ink-dim ring-1 ring-line",
            )}
          >
            {season.seasonNumber === 0 ? "Specials" : `Season ${season.seasonNumber}`}
          </button>
        );
      })}
    </div>
  );
}
