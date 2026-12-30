import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { RootScreen } from "@/modules/frame/components/ScreenShell";
import { Sheet, SheetButton } from "@/modules/frame/components/Sheet";
import { Shimmer } from "@/modules/frame/components/Skeletons";
import { EmptyState, ErrorState } from "@/modules/frame/components/States";
import { dateKey, relativeDayLabel, startOfDay } from "@/modules/frame/lib/utils";
import { CalendarEntryCard } from "./CalendarEntryCard";
import {
  adjacentReleaseDate,
  entriesInMonth,
  monthKey,
  preferredDateForMonth,
  startOfMonth,
} from "./calendar";
import { MonthCalendar } from "./MonthCalendar";
import { useCalendarEntries } from "./useCalendarEntries";

/** A complete release timeline for tracked episodes and films. */
export function CalendarScreen() {
  const today = startOfDay(new Date());
  const [month, setMonth] = useState(() => startOfMonth(today));
  const [selected, setSelected] = useState(today);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpValue, setJumpValue] = useState(() => monthKey(today));
  const { entries, minMonth, maxMonth, isLoading, isError, refetch } = useCalendarEntries();

  const entriesByDate = useMemo(() => {
    const map = new Map<string, typeof entries>();
    for (const entry of entries) {
      const key = dateKey(entry.date);
      const bucket = map.get(key);
      if (bucket) bucket.push(entry);
      else map.set(key, [entry]);
    }
    return map;
  }, [entries]);

  const releaseCounts = useMemo(
    () => new Map(Array.from(entriesByDate, ([key, value]) => [key, value.length])),
    [entriesByDate],
  );
  const monthlyEntries = useMemo(() => entriesInMonth(entries, month), [entries, month]);
  const selectedEntries = entriesByDate.get(dateKey(selected)) ?? [];
  const previousRelease = adjacentReleaseDate(entries, selected, "previous");
  const nextRelease = adjacentReleaseDate(entries, selected, "next");

  function selectDate(date: Date) {
    setSelected(startOfDay(date));
    setMonth(startOfMonth(date));
  }

  function changeMonth(nextMonth: Date) {
    const clamped = nextMonth < minMonth ? minMonth : nextMonth > maxMonth ? maxMonth : nextMonth;
    setMonth(startOfMonth(clamped));
    setSelected(preferredDateForMonth(clamped, entries, today));
  }

  function goToday() {
    setMonth(startOfMonth(today));
    setSelected(today);
  }

  function openJump() {
    setJumpValue(monthKey(month));
    setJumpOpen(true);
  }

  function applyJump() {
    const [year, monthNumber] = jumpValue.split("-").map(Number);
    if (!year || !monthNumber) return;
    changeMonth(new Date(year, monthNumber - 1, 1));
    setJumpOpen(false);
  }

  if (isError && entries.length === 0) {
    return (
      <RootScreen>
        <CalendarHeader />
        <ErrorState
          title="Could not load your releases"
          description="Your cached calendar is unavailable and the Pi may be unreachable."
          onRetry={refetch}
        />
      </RootScreen>
    );
  }

  if (isLoading && entries.length === 0) {
    return (
      <RootScreen>
        <CalendarHeader />
        <div className="px-4 pt-3">
          <Shimmer className="h-[416px] w-full rounded-[24px]" />
        </div>
        <div className="px-4 pt-5">
          <Shimmer className="h-5 w-2/5" />
          <Shimmer className="mt-3 aspect-[16/8] w-full rounded-[20px]" />
        </div>
      </RootScreen>
    );
  }

  if (entries.length === 0) {
    return (
      <RootScreen>
        <CalendarHeader />
        <EmptyState
          icon={<CalendarDays size={22} />}
          title="Nothing scheduled"
          description="Add a show or movie to your library and its release dates will appear here."
        />
      </RootScreen>
    );
  }

  return (
    <RootScreen>
      <CalendarHeader />

      {isError && (
        <button
          type="button"
          onClick={refetch}
          className="press mx-4 mt-3 flex w-[calc(100%-2rem)] items-center justify-between rounded-[14px] bg-warn/10 px-3.5 py-2.5 text-left ring-1 ring-warn/25"
        >
          <span className="text-[11.5px] text-warn">Some releases could not be refreshed.</span>
          <span className="text-[11px] font-semibold text-warn">Retry</span>
        </button>
      )}

      <MonthCalendar
        month={month}
        selected={selected}
        releaseCounts={releaseCounts}
        minMonth={minMonth}
        maxMonth={maxMonth}
        releaseCount={monthlyEntries.length}
        titleCount={
          new Set(
            monthlyEntries.map((entry) =>
              entry.kind === "episode" ? `tv:${entry.showId}` : `movie:${entry.movieId}`,
            ),
          ).size
        }
        watchedCount={monthlyEntries.filter((entry) => entry.watched).length}
        onSelect={selectDate}
        onMonthChange={changeMonth}
        onJump={openJump}
        onToday={goToday}
      />

      <section className="pt-5">
        <div className="flex items-end justify-between gap-3 px-4 pb-3">
          <div>
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
              {relativeDayLabel(selected)}
            </h2>
            <p className="mt-0.5 text-[11.5px] text-ink-mute">
              {selected.toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
          {selectedEntries.length > 0 && (
            <span className="shrink-0 rounded-full bg-card px-2.5 py-1 text-[10px] font-semibold text-ink-dim ring-1 ring-line">
              {selectedEntries.length} release{selectedEntries.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        {selectedEntries.length > 0 ? (
          selectedEntries.map((entry) => <CalendarEntryCard key={entry.id} entry={entry} />)
        ) : (
          <div className="mx-4 rounded-[18px] bg-card/70 px-4 py-5 text-center ring-1 ring-line">
            <p className="text-[13px] font-medium text-ink-dim">No releases on this day.</p>
            {(previousRelease || nextRelease) && (
              <div className="mt-4 flex justify-center gap-2">
                {previousRelease && (
                  <ReleaseShortcut
                    direction="Previous"
                    date={previousRelease}
                    icon={<ChevronLeft size={14} />}
                    onClick={() => selectDate(previousRelease)}
                  />
                )}
                {nextRelease && (
                  <ReleaseShortcut
                    direction="Next"
                    date={nextRelease}
                    icon={<ChevronRight size={14} />}
                    onClick={() => selectDate(nextRelease)}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <Sheet open={jumpOpen} onClose={() => setJumpOpen(false)} title="Jump to month">
        <p className="pb-3 text-[13px] leading-relaxed text-ink-mute">
          Browse every known release from your library, past or upcoming.
        </p>
        <input
          type="month"
          min={monthKey(minMonth)}
          max={monthKey(maxMonth)}
          value={jumpValue}
          onChange={(event) => setJumpValue(event.target.value)}
          className="w-full rounded-[14px] bg-card px-4 py-3.5 text-[14px] text-ink outline-none ring-1 ring-line [color-scheme:dark]"
        />
        <SheetButton label="Show month" variant="primary" onClick={applyJump} />
        <SheetButton
          label="Back to today"
          onClick={() => {
            goToday();
            setJumpOpen(false);
          }}
        />
      </Sheet>
    </RootScreen>
  );
}

function CalendarHeader() {
  return (
    <header className="px-4 pb-1 pt-3">
      <h1 className="text-[22px] font-bold tracking-[-0.02em] text-ink">Release calendar</h1>
      <p className="mt-0.5 text-[13px] text-ink-mute">Episodes and movies from your library</p>
    </header>
  );
}

function ReleaseShortcut({
  direction,
  date,
  icon,
  onClick,
}: {
  direction: "Previous" | "Next";
  date: Date;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press flex min-h-11 items-center gap-1 rounded-full bg-card-hi px-3 text-[10.5px] font-semibold text-accent-hi ring-1 ring-line"
    >
      {direction === "Previous" && icon}
      <span>
        {direction} · {date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
      </span>
      {direction === "Next" && icon}
    </button>
  );
}
