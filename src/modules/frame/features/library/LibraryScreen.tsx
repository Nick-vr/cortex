import { Link } from "@tanstack/react-router";
import { ArrowUpDown, Library as LibraryIcon, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { LibraryItem } from "@/modules/frame/components/LibraryItem";
import { RootScreen } from "@/modules/frame/components/ScreenShell";
import { Sheet } from "@/modules/frame/components/Sheet";
import { SkeletonListItem } from "@/modules/frame/components/Skeletons";
import { EmptyState } from "@/modules/frame/components/States";
import {
  computeProgress,
  isSeriesComplete,
  nextAiring,
  watchedKeysFor,
} from "@/modules/frame/features/episodes/progress";
import {
  useEpisodeWatches,
  useMediaLibrary,
  useMovieWatches,
} from "@/modules/frame/hooks/useLibrary";
import { useManyShowEpisodes } from "@/modules/frame/hooks/useTmdb";
import { cn, formatDate, toDate } from "@/modules/frame/lib/utils";
import type { MediaRecord, MediaStatus, MediaType } from "@/modules/frame/types";

type Tab = "watching" | "completed" | "watchlist" | "archive";
type TypeFilter = "all" | MediaType;
type Sort = "recent" | "added" | "title" | "progress" | "airing";

const TABS: { label: string; value: Tab; statuses: MediaStatus[] }[] = [
  { label: "Watching", value: "watching", statuses: ["watching"] },
  { label: "Completed", value: "completed", statuses: ["completed"] },
  { label: "Watchlist", value: "watchlist", statuses: ["watchlist"] },
  { label: "Archive", value: "archive", statuses: ["paused", "dropped"] },
];

const SORTS: { label: string; value: Sort }[] = [
  { label: "Recently watched", value: "recent" },
  { label: "Recently added", value: "added" },
  { label: "Title", value: "title" },
  { label: "Progress", value: "progress" },
  { label: "Next airing", value: "airing" },
];

export function LibraryScreen() {
  const [tab, setTab] = useState<Tab>("watching");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [filterText, setFilterText] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [sortOpen, setSortOpen] = useState(false);

  const { data: media, isLoading } = useMediaLibrary();
  const { data: episodeWatches } = useEpisodeWatches();
  const { data: movieWatches } = useMovieWatches();

  // Only fetch episodes for shows that are active, completed, or already have
  // watched episodes -- avoids N+1 TMDB fan-out for untouched watchlist/dropped shows.
  const showIds = useMemo(() => {
    const watchedShows = new Set((episodeWatches ?? []).map((w) => w.tmdbShowId));
    return (media ?? [])
      .filter(
        (m) =>
          m.mediaType === "tv" &&
          (m.status === "watching" ||
            m.status === "paused" ||
            m.status === "completed" ||
            watchedShows.has(m.tmdbId)),
      )
      .map((m) => m.tmdbId);
  }, [media, episodeWatches]);

  const episodeQueries = useManyShowEpisodes(showIds);

  const rows = useMemo(() => {
    const active = TABS.find((item) => item.value === tab) ?? TABS[0];
    const episodesByShow = new Map(showIds.map((id, index) => [id, episodeQueries[index]?.data]));

    const lastWatchedByKey = new Map<string, number>();
    for (const watch of episodeWatches ?? []) {
      const time = toDate(watch.watchedAt)?.getTime() ?? 0;
      const key = `tv:${watch.tmdbShowId}`;
      if (time > (lastWatchedByKey.get(key) ?? 0)) {
        lastWatchedByKey.set(key, time);
      }
    }
    for (const watch of movieWatches ?? []) {
      const time = toDate(watch.watchedAt)?.getTime() ?? 0;
      const key = `movie:${watch.tmdbMovieId}`;
      if (time > (lastWatchedByKey.get(key) ?? 0)) {
        lastWatchedByKey.set(key, time);
      }
    }

    const queryText = filterText.trim().toLowerCase();

    const decorated = (media ?? [])
      .map((entry) => {
        const episodes = entry.mediaType === "tv" ? episodesByShow.get(entry.tmdbId) : undefined;
        const watchedKeys =
          entry.mediaType === "tv"
            ? watchedKeysFor(entry.tmdbId, episodeWatches ?? [])
            : new Set<string>();
        const progress =
          entry.mediaType === "tv" ? computeProgress(episodes, watchedKeys) : undefined;
        const upcoming = nextAiring(episodes?.episodes);
        // Never auto-promote paused/dropped shows into Completed.
        const effectiveStatus =
          entry.mediaType === "tv" &&
          entry.status !== "paused" &&
          entry.status !== "dropped" &&
          isSeriesComplete(episodes, watchedKeys)
            ? "completed"
            : entry.status;

        return {
          entry: effectiveStatus === entry.status ? entry : { ...entry, status: effectiveStatus },
          progress,
          upcoming,
          lastWatched: lastWatchedByKey.get(`${entry.mediaType}:${entry.tmdbId}`) ?? 0,
        };
      })
      .filter(({ entry }) => active.statuses.includes(entry.status))
      .filter(({ entry }) => typeFilter === "all" || entry.mediaType === typeFilter)
      .filter(({ entry }) => !queryText || entry.title.toLowerCase().includes(queryText));

    const sorters: Record<Sort, (a: (typeof decorated)[0], b: (typeof decorated)[0]) => number> = {
      recent: (a, b) =>
        b.lastWatched - a.lastWatched ||
        (toDate(b.entry.updated)?.getTime() ?? 0) - (toDate(a.entry.updated)?.getTime() ?? 0),
      added: (a, b) =>
        (toDate(b.entry.created)?.getTime() ?? 0) - (toDate(a.entry.created)?.getTime() ?? 0),
      title: (a, b) => a.entry.title.localeCompare(b.entry.title),
      progress: (a, b) => (b.progress?.ratio ?? 0) - (a.progress?.ratio ?? 0),
      airing: (a, b) => {
        const av = a.upcoming?.airDate ?? "9999";
        const bv = b.upcoming?.airDate ?? "9999";
        return av.localeCompare(bv);
      },
    };

    return [...decorated].sort(sorters[sort]);
  }, [
    episodeQueries,
    media,
    showIds,
    sort,
    tab,
    typeFilter,
    filterText,
    episodeWatches,
    movieWatches,
  ]);

  return (
    <RootScreen>
      <header className="flex items-center justify-between px-4 pb-1 pt-3">
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-ink">My Library</h1>
        <Link
          to="/frame/search"
          aria-label="Search"
          className="press flex h-11 w-11 items-center justify-center rounded-full bg-card ring-1 ring-line"
        >
          <Search size={18} className="text-ink-dim" />
        </Link>
      </header>

      <div className="flex items-center gap-2 px-4 pt-3">
        <div
          role="tablist"
          aria-label="Library status"
          className="flex flex-1 rounded-full bg-card p-1 ring-1 ring-line"
        >
          {TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              onClick={() => setTab(item.value)}
              className={cn(
                "min-h-11 flex-1 rounded-full px-1.5 text-[11.5px] font-semibold transition-colors duration-150",
                tab === item.value ? "bg-accent text-white" : "text-ink-mute",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setSortOpen(true)}
          aria-label="Sort"
          aria-expanded={sortOpen}
          className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card ring-1 ring-line"
        >
          <ArrowUpDown size={16} className="text-ink-dim" />
        </button>
      </div>

      <div className="flex items-center gap-2 px-4 pt-2.5">
        <fieldset aria-label="Filter media type" className="flex gap-1.5">
          {(
            [
              { label: "All", value: "all" },
              { label: "TV", value: "tv" },
              { label: "Movies", value: "movie" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={typeFilter === option.value}
              onClick={() => setTypeFilter(option.value)}
              className={cn(
                "press min-h-9 rounded-full px-3 text-[11.5px] font-semibold transition-colors duration-150",
                typeFilter === option.value
                  ? "bg-accent-soft text-accent-hi ring-1 ring-[color:var(--color-accent-line)]"
                  : "bg-card text-ink-mute ring-1 ring-line",
              )}
            >
              {option.label}
            </button>
          ))}
        </fieldset>

        <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full bg-card px-3 py-1.5 ring-1 ring-line focus-within:ring-[color:var(--color-accent-line)]">
          <Search size={13} className="shrink-0 text-ink-mute" />
          <input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter…"
            aria-label="Filter library"
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-mute"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText("")}
              aria-label="Clear filter"
              className="press flex h-6 w-6 items-center justify-center rounded-full text-ink-mute"
            >
              <X size={13} />
            </button>
          )}
        </label>
      </div>

      <div className="pt-2">
        {isLoading ? (
          <>
            <SkeletonListItem />
            <SkeletonListItem />
            <SkeletonListItem />
          </>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<LibraryIcon size={22} />}
            title={
              filterText.trim()
                ? "No matches"
                : tab === "watching"
                  ? "Nothing in progress"
                  : tab === "completed"
                    ? "Nothing completed yet"
                    : tab === "archive"
                      ? "No paused or dropped titles"
                      : "Your watchlist is empty"
            }
            description={
              filterText.trim()
                ? `Nothing in this tab matches “${filterText.trim()}”.`
                : "Add titles from Discover or search, then track them here."
            }
            action={
              filterText.trim() ? (
                <button
                  type="button"
                  onClick={() => setFilterText("")}
                  className="press rounded-full bg-card px-5 py-2.5 text-[13px] font-semibold text-ink-dim ring-1 ring-line"
                >
                  Clear filter
                </button>
              ) : (
                <Link
                  to="/frame/discover"
                  className="press rounded-full bg-accent px-5 py-2.5 text-[13px] font-semibold text-white"
                >
                  Browse Discover
                </Link>
              )
            }
          />
        ) : (
          rows.map(({ entry, progress, upcoming }) => (
            <LibraryItem
              key={entry.id}
              media={entry}
              progress={progress}
              subtitleOverride={subtitleFor(entry, progress, upcoming?.airDate ?? null)}
              showStatusBadge={tab === "archive"}
            />
          ))
        )}
      </div>

      <Sheet open={sortOpen} onClose={() => setSortOpen(false)} title="Sort by">
        {SORTS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => {
              setSort(option.value);
              setSortOpen(false);
            }}
            className={cn(
              "press mb-2 w-full rounded-[14px] px-4 py-3.5 text-left text-[14px] font-semibold",
              sort === option.value
                ? "bg-accent text-white"
                : "bg-card text-ink-dim ring-1 ring-line",
            )}
          >
            {option.label}
          </button>
        ))}
      </Sheet>
    </RootScreen>
  );
}

function subtitleFor(
  entry: MediaRecord,
  progress: ReturnType<typeof computeProgress> | undefined,
  nextAirDate: string | null,
): string | undefined {
  if (entry.mediaType === "movie") {
    return entry.status === "completed" ? "Watched" : "Movie";
  }
  if (!progress) return undefined;
  if (entry.status === "completed") return "Completed";
  if (progress.next) return undefined; // LibraryItem renders the richer default
  if (progress.caughtUp && nextAirDate) return `Caught up • next ${formatDate(nextAirDate)}`;
  if (progress.caughtUp) return "Caught up";
  return undefined;
}
