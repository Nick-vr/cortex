import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { cn, dateKey } from "@/modules/frame/lib/utils";
import { addMonths, isSameMonth, monthGrid, monthKey } from "./calendar";

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

export function MonthCalendar({
  month,
  selected,
  releaseCounts,
  minMonth,
  maxMonth,
  releaseCount,
  titleCount,
  watchedCount,
  onSelect,
  onMonthChange,
  onJump,
  onToday,
}: {
  month: Date;
  selected: Date;
  releaseCounts: Map<string, number>;
  minMonth: Date;
  maxMonth: Date;
  releaseCount: number;
  titleCount: number;
  watchedCount: number;
  onSelect: (date: Date) => void;
  onMonthChange: (month: Date) => void;
  onJump: () => void;
  onToday: () => void;
}) {
  const todayKey = dateKey(new Date());
  const selectedKey = dateKey(selected);
  const canGoPrevious = monthKey(month) > monthKey(minMonth);
  const canGoNext = monthKey(month) < monthKey(maxMonth);

  return (
    <section className="px-4 pt-3">
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-accent-soft via-card to-card p-3.5 ring-1 ring-[color:var(--color-accent-line)] shadow-card">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-accent/15 blur-3xl" />

        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={() => onMonthChange(addMonths(month, -1))}
            disabled={!canGoPrevious}
            aria-label="Previous month"
            className="press flex h-11 w-11 items-center justify-center rounded-full bg-black/15 text-ink-dim disabled:opacity-25"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={onJump}
            aria-label="Jump to month"
            className="press min-h-11 min-w-0 flex-1 rounded-[12px] px-2 text-left"
          >
            <span className="block text-[17px] font-bold tracking-[-0.02em] text-ink">
              {month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
            </span>
            <span className="mt-0.5 flex items-center gap-1 text-[10.5px] font-medium text-accent-hi">
              <CalendarRange size={12} />
              Jump to month
            </span>
          </button>
          <button
            type="button"
            onClick={onToday}
            className="press min-h-11 rounded-full bg-accent px-3 text-[11px] font-semibold text-white"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => onMonthChange(addMonths(month, 1))}
            disabled={!canGoNext}
            aria-label="Next month"
            className="press flex h-11 w-11 items-center justify-center rounded-full bg-black/15 text-ink-dim disabled:opacity-25"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="relative mt-3 grid grid-cols-3 divide-x divide-white/[0.08] rounded-[14px] bg-black/15 py-2.5">
          <Stat value={releaseCount} label="Releases" />
          <Stat value={titleCount} label="Titles" />
          <Stat value={watchedCount} label="Watched" />
        </div>

        <div className="relative mt-3 rounded-[18px] bg-base/45 p-2 ring-1 ring-white/[0.05]">
          <div className="grid grid-cols-7 pb-1">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="py-1 text-center text-[8.5px] font-bold tracking-wider text-ink-mute"
              >
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-0.5">
            {monthGrid(month).map((date) => {
              const key = dateKey(date);
              const active = key === selectedKey;
              const today = key === todayKey;
              const count = releaseCounts.get(key) ?? 0;
              const inMonth = isSameMonth(date, month);
              const withinBounds =
                monthKey(date) >= monthKey(minMonth) && monthKey(date) <= monthKey(maxMonth);

              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => onSelect(date)}
                  disabled={!withinBounds}
                  aria-pressed={active}
                  aria-label={`${date.toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}${count ? `, ${count} release${count === 1 ? "" : "s"}` : ""}`}
                  className={cn(
                    "press relative mx-auto flex h-10 w-full max-w-10 flex-col items-center justify-center rounded-[13px] text-[12px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-20",
                    active
                      ? "bg-accent text-white shadow-[0_6px_18px_-8px_rgba(118,87,255,0.9)]"
                      : today
                        ? "bg-accent-soft text-accent-hi ring-1 ring-[color:var(--color-accent-line)]"
                        : inMonth
                          ? "text-ink-dim"
                          : "text-ink-mute/45",
                  )}
                >
                  {date.getDate()}
                  {count > 0 && (
                    <span
                      className={cn(
                        "absolute bottom-1 h-1 rounded-full",
                        count > 1 ? "w-3" : "w-1",
                        active ? "bg-white" : "bg-accent-hi",
                      )}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <span className="text-center">
      <span className="block text-[16px] font-bold tabular-nums text-ink">{value}</span>
      <span className="block text-[9px] font-semibold uppercase tracking-wider text-ink-mute">
        {label}
      </span>
    </span>
  );
}
