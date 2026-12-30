import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Clock, Search as SearchIcon, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { backendId, pb } from "@/core/pocketbase/client";
import { SecondaryHeader } from "@/modules/frame/components/AppHeader";
import { RatingBadge } from "@/modules/frame/components/RatingBadge";
import { SecondaryScreen } from "@/modules/frame/components/ScreenShell";
import { SkeletonListItem } from "@/modules/frame/components/Skeletons";
import { SmartImage } from "@/modules/frame/components/SmartImage";
import { EmptyState, ErrorState } from "@/modules/frame/components/States";
import { useMediaLibrary } from "@/modules/frame/hooks/useLibrary";
import { useInfiniteSearch } from "@/modules/frame/hooks/useTmdb";
import { STATUS_LABELS } from "@/modules/frame/hooks/useTracking";
import { posterUrl } from "@/modules/frame/services/tmdb/images";
import type { MediaType } from "@/modules/frame/types";

const recentsKey = () => `cortex:${backendId}:${pb.authStore.record?.id}:frame:recentSearches`;
const DEBOUNCE_MS = 320;

function readRecents(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(recentsKey()) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeRecents(items: string[]): string[] {
  try {
    localStorage.setItem(recentsKey(), JSON.stringify(items));
  } catch {
    /* ignore */
  }
  return items;
}

function pushRecent(term: string): string[] {
  const clean = term.trim();
  if (clean.length <= 1) return readRecents();
  return writeRecents([clean, ...readRecents().filter((t) => t !== clean)].slice(0, 8));
}

const FILTERS: { label: string; value: "multi" | MediaType }[] = [
  { label: "All", value: "multi" },
  { label: "TV", value: "tv" },
  { label: "Movies", value: "movie" },
];

export function SearchScreen() {
  const navigate = useNavigate();
  const initial = (useSearch({ from: "/frame/search" }) as { q?: string }).q ?? "";

  const [term, setTerm] = useState(initial);
  const [debounced, setDebounced] = useState(initial.trim());
  const [type, setType] = useState<"multi" | MediaType>("multi");
  const [recents, setRecents] = useState<string[]>(readRecents);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: media } = useMediaLibrary();
  const statusByKey = useMemo(
    () => new Map((media ?? []).map((m) => [`${m.mediaType}:${m.tmdbId}`, m.status])),
    [media],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = term.trim();
      setDebounced(next);
      void navigate({
        to: "/frame/search",
        search: next ? { q: next } : {},
        replace: true,
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term, navigate]);

  useEffect(() => {
    if (!initial) inputRef.current?.focus();
  }, [initial]);

  const { data, isFetching, isError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } =
    useInfiniteSearch(debounced, type);

  const results = useMemo(() => {
    const seen = new Set<string>();
    const items = [];
    for (const page of data?.pages ?? []) {
      for (const item of page.items) {
        const key = `${item.mediaType}:${item.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push(item);
      }
    }
    return items;
  }, [data]);

  function rememberSearch(value: string) {
    if (value.trim().length > 1) {
      setRecents(pushRecent(value));
    }
  }

  function removeRecent(value: string) {
    setRecents(writeRecents(recents.filter((item) => item !== value)));
  }

  function clearRecents() {
    setRecents(writeRecents([]));
  }

  return (
    <SecondaryScreen>
      <SecondaryHeader
        fallback="/frame/discover"
        footer={
          <fieldset aria-label="Search type" className="flex gap-2 px-screen pb-3">
            {FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                aria-pressed={type === filter.value}
                onClick={() => setType(filter.value)}
                className={`press min-h-11 rounded-full px-4 text-[12px] font-semibold transition-colors duration-150 ${
                  type === filter.value
                    ? "bg-accent text-white"
                    : "bg-card text-ink-mute ring-1 ring-line"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </fieldset>
        }
      >
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-card px-4 py-2.5 ring-1 ring-line focus-within:ring-[color:var(--color-accent-line)]">
          <SearchIcon size={16} className="text-ink-mute" />
          <input
            ref={inputRef}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") rememberSearch(term);
            }}
            placeholder="Search movies & TV shows"
            autoCorrect="off"
            autoCapitalize="none"
            enterKeyHint="search"
            aria-label="Search movies and TV shows"
            className="w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-mute"
          />
          {term && (
            <button
              type="button"
              onClick={() => setTerm("")}
              aria-label="Clear search"
              className="press -mr-3 flex h-11 w-11 items-center justify-center rounded-full"
            >
              <X size={16} className="text-ink-mute" />
            </button>
          )}
        </label>
      </SecondaryHeader>

      {debounced.length <= 1 ? (
        recents.length ? (
          <div className="px-4 pt-2">
            <div className="flex items-center justify-between pb-2">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-ink-mute">
                Recent
              </p>
              <button
                type="button"
                onClick={clearRecents}
                className="press text-[12px] font-semibold text-ink-mute"
              >
                Clear all
              </button>
            </div>
            {recents.map((recent) => (
              <div key={recent} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTerm(recent)}
                  className="press flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
                >
                  <Clock size={15} className="shrink-0 text-ink-mute" />
                  <span className="truncate text-[14px] text-ink-dim">{recent}</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeRecent(recent)}
                  aria-label={`Remove ${recent} from recent searches`}
                  className="press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-mute"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<SearchIcon size={22} />}
            title="Search TMDB"
            description="Find any series or film, then track it from its detail page."
          />
        )
      ) : isError && !results.length ? (
        <ErrorState
          title="Search unavailable"
          description="Could not reach PocketBase to search TMDB."
          onRetry={() => refetch()}
        />
      ) : isFetching && !results.length ? (
        <div className="pt-2">
          <SkeletonListItem />
          <SkeletonListItem />
          <SkeletonListItem />
        </div>
      ) : results.length === 0 ? (
        <EmptyState title="No results" description={`Nothing matched “${debounced}”.`} />
      ) : (
        <div className="pt-1">
          {results.map((item) => {
            const trackedStatus = statusByKey.get(`${item.mediaType}:${item.id}`);
            return (
              <Link
                key={`${item.mediaType}-${item.id}`}
                to={item.mediaType === "movie" ? "/frame/movie/$movieId" : "/frame/show/$showId"}
                params={
                  item.mediaType === "movie"
                    ? { movieId: String(item.id) }
                    : { showId: String(item.id) }
                }
                onClick={() => rememberSearch(debounced)}
                className="press flex items-center gap-3 px-4 py-2.5"
              >
                <SmartImage
                  src={posterUrl(item.posterPath, "w185")}
                  alt={item.title}
                  rounded="rounded-[12px]"
                  className="h-[90px] w-[60px] shrink-0 ring-1 ring-white/[0.06]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="line-clamp-1 min-w-0 flex-1 text-[15px] font-semibold text-ink">
                      {item.title}
                    </p>
                    {trackedStatus && (
                      <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-hi">
                        {STATUS_LABELS[trackedStatus]}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-ink-mute">
                    {[item.year, item.mediaType === "tv" ? "TV Series" : "Movie"]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                  <div className="mt-1.5">
                    <RatingBadge score={item.voteAverage} />
                  </div>
                </div>
              </Link>
            );
          })}

          {hasNextPage && (
            <div className="px-4 pt-3">
              <button
                type="button"
                disabled={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
                className="press w-full rounded-[14px] bg-card px-4 py-3 text-[13px] font-semibold text-accent-hi ring-1 ring-line disabled:opacity-50"
              >
                {isFetchingNextPage ? "Loading more…" : "Load more results"}
              </button>
            </div>
          )}
        </div>
      )}
    </SecondaryScreen>
  );
}
