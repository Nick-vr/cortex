import { useQuery } from "@tanstack/react-query";
import { isConfigured } from "@/core/pocketbase/client";
import { queryKeys } from "@/modules/frame/lib/queryClient";
import {
  fetchEpisodeWatches,
  fetchMedia,
  fetchMovieWatches,
  fetchSettings,
} from "@/modules/frame/services/pocketbase/tracking";
import type {
  EpisodeWatchRecord,
  MediaRecord,
  MediaType,
  MovieWatchRecord,
} from "@/modules/frame/types";

/**
 * The personal data is small enough to keep entirely in memory, which is what
 * makes progress recalculation instant everywhere in the app.
 */

export function useMediaLibrary() {
  return useQuery({
    queryKey: queryKeys.media,
    queryFn: fetchMedia,
    enabled: isConfigured(),
    staleTime: 30_000,
  });
}

export function useEpisodeWatches() {
  return useQuery({
    queryKey: queryKeys.episodeWatches,
    queryFn: fetchEpisodeWatches,
    enabled: isConfigured(),
    staleTime: 30_000,
  });
}

export function useMovieWatches() {
  return useQuery({
    queryKey: queryKeys.movieWatches,
    queryFn: fetchMovieWatches,
    enabled: isConfigured(),
    staleTime: 30_000,
  });
}

export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: fetchSettings,
    enabled: isConfigured(),
    staleTime: 5 * 60_000,
  });
}

/** The media row for one title, or undefined when it is not tracked yet. */
export function useMediaEntry(tmdbId: number, mediaType: MediaType) {
  const { data } = useMediaLibrary();
  return data?.find((m) => m.tmdbId === tmdbId && m.mediaType === mediaType);
}

export function selectShows(media: MediaRecord[] | undefined): MediaRecord[] {
  return (media ?? []).filter((m) => m.mediaType === "tv");
}

export function watchesForShow(
  watches: EpisodeWatchRecord[] | undefined,
  showId: number,
): EpisodeWatchRecord[] {
  return (watches ?? []).filter((w) => w.tmdbShowId === showId);
}

export function watchesForMovie(
  watches: MovieWatchRecord[] | undefined,
  movieId: number,
): MovieWatchRecord[] {
  return (watches ?? []).filter((w) => w.tmdbMovieId === movieId);
}
