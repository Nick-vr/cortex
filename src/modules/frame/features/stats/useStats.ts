import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { isConfigured } from "@/core/pocketbase/client";
import {
  useEpisodeWatches,
  useMediaLibrary,
  useMovieWatches,
} from "@/modules/frame/hooks/useLibrary";
import { useManyMovieDetails, useManyShowEpisodes } from "@/modules/frame/hooks/useTmdb";
import { queryKeys } from "@/modules/frame/lib/queryClient";
import { toDate } from "@/modules/frame/lib/utils";
import { tmdb } from "@/modules/frame/services/tmdb/api";
import type { MediaType } from "@/modules/frame/types";

export type StatsPeriod = "month" | "year" | "all";

export interface Stats {
  movies: number;
  episodes: number;
  minutes: number;
  hours: number;
  completedShows: number;
  favouriteGenres: { name: string; count: number }[];
  recentCompletions: {
    tmdbId: number;
    mediaType: MediaType;
    title: string;
    posterPath: string | null;
  }[];
}

const MOVIE_FALLBACK_MINUTES = 110;

function periodStart(period: StatsPeriod, now = new Date()): number {
  if (period === "month") return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  if (period === "year") return new Date(now.getFullYear(), 0, 1).getTime();
  return 0;
}

/** Watch statistics for a period, using actual cached/fetched runtimes and genres. */
export function useStats(period: StatsPeriod): { stats: Stats; isLoading: boolean } {
  const { data: media, isLoading: mediaLoading } = useMediaLibrary();
  const { data: episodeWatches, isLoading: epLoading } = useEpisodeWatches();
  const { data: movieWatches, isLoading: mvLoading } = useMovieWatches();

  const showIds = useMemo(
    () => Array.from(new Set((episodeWatches ?? []).map((w) => w.tmdbShowId))),
    [episodeWatches],
  );
  const movieIds = useMemo(
    () => Array.from(new Set((movieWatches ?? []).map((w) => w.tmdbMovieId))),
    [movieWatches],
  );

  const episodeQueries = useManyShowEpisodes(showIds);
  const movieDetailQueries = useManyMovieDetails(movieIds);
  // Fetch show details for recently watched shows so genre breakdown stays accurate & reactive.
  const showDetailIds = useMemo(() => showIds.slice(0, 20), [showIds]);
  const showDetailQueries = useQueries({
    queries: showDetailIds.map((id) => ({
      queryKey: queryKeys.showDetail(id),
      queryFn: () => tmdb.show(id),
      enabled: isConfigured() && id > 0,
      staleTime: 24 * 60 * 60 * 1000,
    })),
  });

  const stats = useMemo<Stats>(() => {
    const from = periodStart(period);
    const episodesByShow = new Map(showIds.map((id, index) => [id, episodeQueries[index]?.data]));
    const moviesById = new Map(movieIds.map((id, index) => [id, movieDetailQueries[index]?.data]));
    const showsById = new Map(
      showDetailIds.map((id, index) => [id, showDetailQueries[index]?.data]),
    );

    let episodes = 0;
    let minutes = 0;
    const watchedShowIdsInPeriod = new Set<number>();
    const lastShowWatch = new Map<number, number>();

    for (const watch of episodeWatches ?? []) {
      const watchedAt = toDate(watch.watchedAt);
      if (!watchedAt) continue;
      const time = watchedAt.getTime();
      if (time > (lastShowWatch.get(watch.tmdbShowId) ?? 0)) {
        lastShowWatch.set(watch.tmdbShowId, time);
      }
      if (time < from) continue;

      episodes++;
      watchedShowIdsInPeriod.add(watch.tmdbShowId);
      const data = episodesByShow.get(watch.tmdbShowId);
      const episode = data?.episodes.find(
        (e) => e.seasonNumber === watch.seasonNumber && e.episodeNumber === watch.episodeNumber,
      );
      minutes += episode?.runtime || data?.episodeRunTime || 0;
    }

    let movies = 0;
    const watchedMovieIdsInPeriod = new Set<number>();
    for (const watch of movieWatches ?? []) {
      const watchedAt = toDate(watch.watchedAt);
      if (!watchedAt || watchedAt.getTime() < from) continue;
      movies++;
      watchedMovieIdsInPeriod.add(watch.tmdbMovieId);
      const detail = moviesById.get(watch.tmdbMovieId);
      minutes += detail?.runtime || MOVIE_FALLBACK_MINUTES;
    }

    const completed = (media ?? []).filter((m) => m.status === "completed");
    const completedShows = completed.filter((m) => {
      if (m.mediaType !== "tv") return false;
      if (period === "all") return true;
      const latest = lastShowWatch.get(m.tmdbId) ?? toDate(m.updated)?.getTime() ?? 0;
      return latest >= from;
    }).length;

    const genreCounts = new Map<string, number>();
    const addGenres = (genres: { name: string }[] | undefined) => {
      for (const genre of genres ?? []) {
        genreCounts.set(genre.name, (genreCounts.get(genre.name) ?? 0) + 1);
      }
    };

    const genreShowIds = period === "all" ? showDetailIds : Array.from(watchedShowIdsInPeriod);
    for (const id of genreShowIds) addGenres(showsById.get(id)?.genres);

    const genreMovieIds = period === "all" ? movieIds : Array.from(watchedMovieIdsInPeriod);
    for (const id of genreMovieIds) addGenres(moviesById.get(id)?.genres);

    const favouriteGenres = Array.from(genreCounts, ([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      movies,
      episodes,
      minutes,
      hours: Math.round(minutes / 60),
      completedShows,
      favouriteGenres,
      recentCompletions: completed.slice(0, 10).map((m) => ({
        tmdbId: m.tmdbId,
        mediaType: m.mediaType,
        title: m.title,
        posterPath: m.posterPath || null,
      })),
    };
  }, [
    period,
    episodeWatches,
    movieWatches,
    media,
    showIds,
    movieIds,
    showDetailIds,
    episodeQueries,
    movieDetailQueries,
    showDetailQueries,
  ]);

  return {
    stats,
    isLoading: mediaLoading || epLoading || mvLoading,
  };
}
