import { Link } from "@tanstack/react-router";
import { Search, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { HorizontalMediaRow } from "@/modules/frame/components/HorizontalMediaRow";
import { PosterCard } from "@/modules/frame/components/PosterCard";
import { RootScreen } from "@/modules/frame/components/ScreenShell";
import { SectionHeader } from "@/modules/frame/components/SectionHeader";
import { Sheet, SheetButton } from "@/modules/frame/components/Sheet";
import { SkeletonRow } from "@/modules/frame/components/Skeletons";
import { SmartImage } from "@/modules/frame/components/SmartImage";
import { ErrorState } from "@/modules/frame/components/States";
import { useSettings } from "@/modules/frame/hooks/useLibrary";
import {
  useGenres,
  useInfiniteDiscover,
  useMediaList,
  useProviders,
  useTrending,
} from "@/modules/frame/hooks/useTmdb";
import { cn } from "@/modules/frame/lib/utils";
import { logoUrl } from "@/modules/frame/services/tmdb/images";
import type { MediaType } from "@/modules/frame/types";

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 16 }, (_, i) => CURRENT_YEAR - i);
const RATINGS = [6, 7, 8, 9];
const SORTS = [
  { label: "Popular", value: "popularity.desc" },
  { label: "Top rated", value: "vote_average.desc" },
  { label: "Newest", value: "release_desc" },
] as const;

type SortOption = (typeof SORTS)[number]["value"];

export function DiscoverScreen() {
  const { data: settings } = useSettings();
  const [type, setType] = useState<MediaType>("tv");
  const [genre, setGenre] = useState<number | undefined>();
  const [year, setYear] = useState<number | undefined>();
  const [minRating, setMinRating] = useState<number | undefined>();
  const [provider, setProvider] = useState<number | undefined>();
  const [sort, setSort] = useState<SortOption>("popularity.desc");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filtered = Boolean(genre || year || minRating || provider || sort !== "popularity.desc");

  const apiSort =
    sort === "release_desc"
      ? type === "movie"
        ? "primary_release_date.desc"
        : "first_air_date.desc"
      : sort;

  const { data: trending, isLoading: trendingLoading } = useTrending(type, "week");
  const { data: popular, isLoading: popularLoading } = useMediaList("popular", type);
  const { data: topRated } = useMediaList("top_rated", type);
  const { data: extra } = useMediaList(type === "movie" ? "upcoming" : "on_the_air", type);
  const { data: genres } = useGenres(type);
  const { data: providers } = useProviders(type, settings?.streamingCountry);

  const orderedProviders = useMemo(() => {
    const items = providers?.items ?? [];
    const preferred = new Set(settings?.preferredProviders ?? []);
    if (preferred.size === 0) return items;
    return [...items].sort((a, b) => Number(preferred.has(b.id)) - Number(preferred.has(a.id)));
  }, [providers?.items, settings?.preferredProviders]);

  const {
    data: discoveredPages,
    isFetching: discovering,
    isError: discoverError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch: refetchDiscover,
  } = useInfiniteDiscover({ type, genre, year, minRating, provider, sort: apiSort }, filtered);

  const discoveredItems = useMemo(() => {
    const seen = new Set<number>();
    const list = [];
    for (const page of discoveredPages?.pages ?? []) {
      for (const item of page.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        list.push(item);
      }
    }
    return list;
  }, [discoveredPages]);

  return (
    <RootScreen>
      <header className="px-4 pb-1 pt-3">
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-ink">Discover</h1>

        <Link
          to="/frame/search"
          className="press mt-3 flex items-center gap-2.5 rounded-full bg-card px-4 py-3 ring-1 ring-line"
        >
          <Search size={17} className="text-ink-mute" />
          <span className="text-[14px] text-ink-mute">Search movies & TV shows</span>
        </Link>

        <div className="mt-3 flex items-center gap-2">
          <fieldset
            aria-label="Media type"
            className="flex rounded-full bg-card p-1 ring-1 ring-line"
          >
            {(["tv", "movie"] as MediaType[]).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={type === value}
                onClick={() => {
                  setType(value);
                  setGenre(undefined);
                  setProvider(undefined);
                }}
                className={cn(
                  "min-h-11 rounded-full px-4 text-[12px] font-semibold transition-colors duration-150",
                  type === value ? "bg-accent text-white" : "text-ink-mute",
                )}
              >
                {value === "tv" ? "TV" : "Movies"}
              </button>
            ))}
          </fieldset>

          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-expanded={filtersOpen}
            className={cn(
              "press flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold ring-1",
              filtered
                ? "bg-accent-soft text-accent-hi ring-[color:var(--color-accent-line)]"
                : "bg-card text-ink-mute ring-line",
            )}
          >
            <SlidersHorizontal size={14} />
            Filters
          </button>

          {filtered && (
            <button
              type="button"
              onClick={() => {
                setGenre(undefined);
                setYear(undefined);
                setMinRating(undefined);
                setProvider(undefined);
                setSort("popularity.desc");
              }}
              className="press min-h-11 px-2 text-[12px] font-semibold text-ink-mute"
            >
              Clear
            </button>
          )}
        </div>
      </header>

      {filtered && (
        <section>
          <SectionHeader title="Filtered results" />
          {discoverError && discoveredItems.length === 0 ? (
            <ErrorState
              title="Could not load results"
              description="The Pi may be unreachable right now."
              onRetry={() => refetchDiscover()}
            />
          ) : discovering && discoveredItems.length === 0 ? (
            <SkeletonRow />
          ) : discoveredItems.length ? (
            <>
              <div className="grid grid-cols-3 gap-3 px-4">
                {discoveredItems.map((item) => (
                  <PosterCard key={item.id} item={item} width="w-full" />
                ))}
              </div>
              {hasNextPage && (
                <div className="px-4 pt-4">
                  <button
                    type="button"
                    disabled={isFetchingNextPage}
                    onClick={() => void fetchNextPage()}
                    className="press w-full rounded-[14px] bg-card px-4 py-3 text-[13px] font-semibold text-accent-hi ring-1 ring-line disabled:opacity-50"
                  >
                    {isFetchingNextPage ? "Loading more…" : "Load more"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="px-4 text-[13px] text-ink-mute">Nothing matches those filters.</p>
          )}
        </section>
      )}

      <HorizontalMediaRow
        title={type === "tv" ? "Trending series" : "Trending movies"}
        items={trending?.items}
        isLoading={trendingLoading}
      />
      <HorizontalMediaRow
        title={type === "tv" ? "Popular series" : "Popular movies"}
        items={popular?.items}
        isLoading={popularLoading}
      />
      <HorizontalMediaRow
        title={type === "tv" ? "Currently airing" : "Upcoming movies"}
        items={extra?.items}
      />
      <HorizontalMediaRow title="Top rated" items={topRated?.items} />

      {genres?.items.length ? (
        <section>
          <SectionHeader title="Genres" />
          <div className="grid grid-cols-2 gap-2.5 px-4">
            {genres.items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setGenre(genre === item.id ? undefined : item.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={cn(
                  "press flex h-[54px] items-center rounded-[16px] px-4 text-left text-[13.5px] font-semibold ring-1 transition-colors duration-150",
                  genre === item.id
                    ? "bg-accent text-white ring-transparent"
                    : "bg-card text-ink-dim ring-line",
                )}
              >
                {item.name}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {orderedProviders.length ? (
        <section>
          <SectionHeader
            title={`Streaming in ${providers?.country ?? settings?.streamingCountry ?? "BE"}`}
          />
          <div className="scroll-x flex gap-2.5 px-4">
            {orderedProviders.slice(0, 20).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setProvider(provider === item.id ? undefined : item.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={cn(
                  "press flex shrink-0 flex-col items-center gap-1.5",
                  provider === item.id ? "opacity-100" : "opacity-80",
                )}
              >
                <SmartImage
                  src={logoUrl(item.logoPath, "w154")}
                  alt={item.name}
                  rounded="rounded-[14px]"
                  className={cn(
                    "h-[52px] w-[52px] ring-1",
                    provider === item.id ? "ring-2 ring-[color:var(--color-accent)]" : "ring-line",
                  )}
                />
                <span className="w-[62px] text-center text-[10px] leading-tight text-ink-mute line-clamp-2">
                  {item.name}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters">
        <FilterGroup label="Sort by">
          {SORTS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              active={sort === option.value}
              onClick={() => setSort(option.value)}
            />
          ))}
        </FilterGroup>

        <FilterGroup label="Genre">
          {(genres?.items ?? []).map((item) => (
            <Chip
              key={item.id}
              label={item.name}
              active={genre === item.id}
              onClick={() => setGenre(genre === item.id ? undefined : item.id)}
            />
          ))}
        </FilterGroup>

        <FilterGroup label="Year">
          {YEARS.map((value) => (
            <Chip
              key={value}
              label={String(value)}
              active={year === value}
              onClick={() => setYear(year === value ? undefined : value)}
            />
          ))}
        </FilterGroup>

        <FilterGroup label="Minimum rating">
          {RATINGS.map((value) => (
            <Chip
              key={value}
              label={`${value}+`}
              active={minRating === value}
              onClick={() => setMinRating(minRating === value ? undefined : value)}
            />
          ))}
        </FilterGroup>

        <FilterGroup label="Streaming">
          {orderedProviders.slice(0, 14).map((item) => (
            <Chip
              key={item.id}
              label={item.name}
              active={provider === item.id}
              onClick={() => setProvider(provider === item.id ? undefined : item.id)}
            />
          ))}
        </FilterGroup>

        <SheetButton label="Show results" variant="primary" onClick={() => setFiltersOpen(false)} />
      </Sheet>
    </RootScreen>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <p className="pb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-mute">
        {label}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "press min-h-11 rounded-full px-3.5 text-[12px] font-semibold transition-colors duration-150",
        active ? "bg-accent text-white" : "bg-card text-ink-dim ring-1 ring-line",
      )}
    >
      {label}
    </button>
  );
}
