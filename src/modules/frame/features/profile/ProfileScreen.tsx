import { Link } from "@tanstack/react-router";
import { ChevronRight, Clapperboard, Clock3, Heart, History, Settings, Tv } from "lucide-react";
import { useState } from "react";
import { PosterCard } from "@/modules/frame/components/PosterCard";
import { RootScreen } from "@/modules/frame/components/ScreenShell";
import { SectionHeader } from "@/modules/frame/components/SectionHeader";
import { Shimmer } from "@/modules/frame/components/Skeletons";
import { StatCard } from "@/modules/frame/components/StatCard";
import { EmptyState } from "@/modules/frame/components/States";
import { type StatsPeriod, useStats } from "@/modules/frame/features/stats/useStats";
import { useMediaLibrary } from "@/modules/frame/hooks/useLibrary";
import { cn } from "@/modules/frame/lib/utils";
import type { MediaSummary } from "@/modules/frame/types";

const PERIODS: { label: string; value: StatsPeriod }[] = [
  { label: "This month", value: "month" },
  { label: "This year", value: "year" },
  { label: "All time", value: "all" },
];

export function ProfileScreen() {
  const [period, setPeriod] = useState<StatsPeriod>("month");
  const { stats, isLoading } = useStats(period);
  const { data: media } = useMediaLibrary();

  const favourites: MediaSummary[] = (media ?? [])
    .filter((m) => m.favourite)
    .map((m) => ({
      id: m.tmdbId,
      mediaType: m.mediaType,
      title: m.title,
      originalTitle: m.title,
      overview: "",
      posterPath: m.posterPath || null,
      backdropPath: m.backdropPath || null,
      date: null,
      year: null,
      voteAverage: 0,
      voteCount: 0,
      popularity: 0,
      genreIds: [],
    }));

  const recentCompletions: MediaSummary[] = stats.recentCompletions.map((m) => ({
    id: m.tmdbId,
    mediaType: m.mediaType,
    title: m.title,
    originalTitle: m.title,
    overview: "",
    posterPath: m.posterPath,
    backdropPath: null,
    date: null,
    year: null,
    voteAverage: 0,
    voteCount: 0,
    popularity: 0,
    genreIds: [],
  }));

  return (
    <RootScreen>
      <header className="px-4 pb-1 pt-3">
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-ink">Me</h1>
      </header>

      <fieldset aria-label="Statistics period" className="flex gap-2 px-4 pt-3">
        {PERIODS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={period === option.value}
            onClick={() => setPeriod(option.value)}
            className={cn(
              "press min-h-11 rounded-full px-3.5 text-[12px] font-semibold transition-colors duration-150",
              period === option.value
                ? "bg-accent text-white"
                : "bg-card text-ink-mute ring-1 ring-line",
            )}
          >
            {option.label}
          </button>
        ))}
      </fieldset>

      {isLoading ? (
        <div className="grid grid-cols-3 gap-2.5 px-4 pt-4">
          <Shimmer className="h-[112px] rounded-[18px]" />
          <Shimmer className="h-[112px] rounded-[18px]" />
          <Shimmer className="h-[112px] rounded-[18px]" />
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 px-4 pt-4">
          <StatCard icon={<Clapperboard size={16} />} value={stats.movies} label="Movies watched" />
          <StatCard icon={<Tv size={16} />} value={stats.episodes} label="Episodes watched" />
          <StatCard icon={<Clock3 size={16} />} value={stats.hours} label="Hours watched" />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 px-4 pt-2.5">
        <div className="rounded-[18px] bg-card p-3.5 ring-1 ring-line">
          <p className="text-[11px] uppercase tracking-wider text-ink-mute">Completed shows</p>
          <p className="mt-1.5 text-[20px] font-bold text-ink">
            {isLoading ? "–" : stats.completedShows}
          </p>
        </div>
        <div className="rounded-[18px] bg-card p-3.5 ring-1 ring-line">
          <p className="text-[11px] uppercase tracking-wider text-ink-mute">Top genres</p>
          <p className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug text-ink">
            {stats.favouriteGenres.length
              ? stats.favouriteGenres
                  .slice(0, 3)
                  .map((g) => g.name)
                  .join(" • ")
              : "–"}
          </p>
        </div>
      </div>

      {favourites.length > 0 ? (
        <section>
          <SectionHeader title="Favourites" />
          <div className="scroll-x flex gap-3 px-4">
            {favourites.map((item) => (
              <PosterCard key={`${item.mediaType}-${item.id}`} item={item} />
            ))}
          </div>
        </section>
      ) : (
        <EmptyState
          icon={<Heart size={20} />}
          title="No favourites yet"
          description="Tap the heart on any film or series to pin it here."
        />
      )}

      {recentCompletions.length > 0 && (
        <section>
          <SectionHeader title="Recently completed" to="/frame/library" />
          <div className="scroll-x flex gap-3 px-4">
            {recentCompletions.map((item) => (
              <PosterCard key={`${item.mediaType}-${item.id}`} item={item} />
            ))}
          </div>
        </section>
      )}

      <nav className="mt-6 px-4">
        <ProfileLink to="/frame/history" icon={<History size={17} />} label="Watch history" />
        <ProfileLink to="/frame/settings" icon={<Settings size={17} />} label="Settings & data" />
      </nav>
    </RootScreen>
  );
}

function ProfileLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      to={to}
      className="press mb-2.5 flex items-center gap-3 rounded-[16px] bg-card px-4 py-3.5 ring-1 ring-line"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-accent-soft text-accent-hi">
        {icon}
      </span>
      <span className="flex-1 text-[14px] font-semibold text-ink">{label}</span>
      <ChevronRight size={18} className="text-ink-mute" />
    </Link>
  );
}
