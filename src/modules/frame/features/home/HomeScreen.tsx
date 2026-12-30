import { Link } from "@tanstack/react-router";
import { ArrowLeft, Popcorn, Search, User } from "lucide-react";
import { ContinueWatchingHero } from "@/modules/frame/components/ContinueWatchingHero";
import { HorizontalMediaRow } from "@/modules/frame/components/HorizontalMediaRow";
import { LibraryItem } from "@/modules/frame/components/LibraryItem";
import { RootScreen } from "@/modules/frame/components/ScreenShell";
import { SectionHeader } from "@/modules/frame/components/SectionHeader";
import { SkeletonHero } from "@/modules/frame/components/Skeletons";
import { EmptyState } from "@/modules/frame/components/States";
import { UpcomingEpisode } from "@/modules/frame/components/UpcomingEpisode";
import { useUpcoming } from "@/modules/frame/features/calendar/useUpcoming";
import { useTrending } from "@/modules/frame/hooks/useTmdb";
import { useContinueWatching } from "./useContinueWatching";
import { useRecommendations } from "./useRecommendations";

/**
 * Home answers, in order: what am I watching, what is next, what is coming, and
 * what could I watch after that.
 */
export function HomeScreen() {
  const { items: continueItems, isLoading: continueLoading } = useContinueWatching();
  const { data: trending, isLoading: trendingLoading } = useTrending("all", "week");
  const { items: upcoming } = useUpcoming(21);
  const { rows: recommendationRows } = useRecommendations();

  const [hero, ...rest] = continueItems;

  return (
    <RootScreen>
      <header className="flex items-center justify-between px-4 pb-1 pt-3">
        <div className="flex items-center gap-2.5">
          <Link
            to="/"
            aria-label="Back to CORTEX"
            className="press flex h-10 w-10 items-center justify-center rounded-full bg-card ring-1 ring-line"
          >
            <ArrowLeft size={18} className="text-ink-dim" />
          </Link>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-ink">FRAME</h1>
        </div>
        <div className="flex items-center gap-1">
          <Link
            to="/frame/search"
            aria-label="Search"
            className="press flex h-11 w-11 items-center justify-center rounded-full bg-card ring-1 ring-line"
          >
            <Search size={18} className="text-ink-dim" />
          </Link>
          <Link
            to="/frame/profile"
            aria-label="Profile"
            className="press flex h-11 w-11 items-center justify-center rounded-full bg-card ring-1 ring-line"
          >
            <User size={18} className="text-ink-dim" />
          </Link>
        </div>
      </header>

      <section>
        <SectionHeader title="Continue Watching" to="/frame/library" />
        {continueLoading && !hero ? (
          <SkeletonHero />
        ) : hero ? (
          <div className="px-4">
            <ContinueWatchingHero
              showId={hero.media.tmdbId}
              title={hero.media.title}
              backdropPath={hero.media.backdropPath || hero.episodes?.backdropPath || null}
              progress={hero.progress}
            />
          </div>
        ) : (
          <EmptyState
            icon={<Popcorn size={22} />}
            title="Nothing in progress"
            description="Find a series and mark an episode watched — it will show up here with the next episode ready."
            action={
              <Link
                to="/frame/discover"
                className="press rounded-full bg-accent px-5 py-2.5 text-[13px] font-semibold text-white"
              >
                Discover shows
              </Link>
            }
          />
        )}

        {rest.length > 0 && (
          <div className="mt-1">
            {rest.slice(0, 3).map((item) => (
              <LibraryItem key={item.media.id} media={item.media} progress={item.progress} />
            ))}
          </div>
        )}
      </section>

      <HorizontalMediaRow
        title="Trending"
        items={trending?.items}
        isLoading={trendingLoading}
        to="/frame/discover"
      />

      {upcoming.length > 0 && (
        <section>
          <SectionHeader title="Upcoming" to="/frame/calendar" />
          <div className="scroll-x flex gap-3 px-4 pb-1">
            {upcoming.slice(0, 12).map((item) => (
              <UpcomingEpisode
                key={`${item.showId}-${item.seasonNumber}-${item.episodeNumber}`}
                item={item}
              />
            ))}
          </div>
        </section>
      )}

      {recommendationRows.map((row) => (
        <HorizontalMediaRow key={row.key} title={row.title} items={row.items} />
      ))}
    </RootScreen>
  );
}
