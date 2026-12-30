import { useMutation } from "@tanstack/react-query";
import {
  type MarkEpisodesVars,
  type MarkEpisodeVars,
  mutationKeys,
  type RemoveMediaVars,
  type UnmarkEpisodesByKeyVars,
  type UnmarkEpisodeVars,
  type UpdateEpisodeWatchVars,
} from "@/modules/frame/lib/mutations";
import type { MediaPatch } from "@/modules/frame/services/pocketbase/tracking";
import type {
  EpisodeWatchRecord,
  MediaRecord,
  MediaStatus,
  MediaType,
  MovieWatchRecord,
  SettingsRecord,
} from "@/modules/frame/types";

/**
 * Thin wrappers over the registered mutation defaults.
 *
 * These deliberately pass no callbacks: an `onMutate` given here would replace
 * the one registered with setMutationDefaults, taking the optimistic update and
 * the offline queue with it. All of that behaviour lives in lib/mutations.ts.
 */

export function useMarkEpisode() {
  return useMutation<EpisodeWatchRecord, Error, MarkEpisodeVars>({
    mutationKey: mutationKeys.markEpisode,
  });
}

export function useUnmarkEpisode() {
  return useMutation<void, Error, UnmarkEpisodeVars>({
    mutationKey: mutationKeys.unmarkEpisode,
  });
}

export function useMarkEpisodes() {
  return useMutation<EpisodeWatchRecord[], Error, MarkEpisodesVars>({
    mutationKey: mutationKeys.markEpisodes,
  });
}

export function useUnmarkEpisodes() {
  return useMutation<void, Error, { ids: string[] }>({
    mutationKey: mutationKeys.unmarkEpisodes,
  });
}

export function useUnmarkEpisodesByKey() {
  return useMutation<void, Error, UnmarkEpisodesByKeyVars>({
    mutationKey: mutationKeys.unmarkEpisodesByKey,
  });
}

export function useUpdateEpisodeWatch() {
  return useMutation<EpisodeWatchRecord, Error, UpdateEpisodeWatchVars>({
    mutationKey: mutationKeys.updateEpisodeWatch,
  });
}

export function useUpsertMedia() {
  return useMutation<
    MediaRecord,
    Error,
    { tmdbId: number; mediaType: MediaType; patch: MediaPatch }
  >({ mutationKey: mutationKeys.upsertMedia });
}

export function useRemoveMedia() {
  return useMutation<void, Error, RemoveMediaVars>({
    mutationKey: mutationKeys.removeMedia,
  });
}

export function useAddMovieWatch() {
  const mutation = useMutation<
    MovieWatchRecord,
    Error,
    { movieId: number; watchedAt: string; id: string }
  >({ mutationKey: mutationKeys.addMovieWatch });
  return {
    ...mutation,
    mutate: ({ movieId, watchedAt }: { movieId: number; watchedAt?: string }) =>
      mutation.mutate({
        movieId,
        watchedAt: watchedAt ?? new Date().toISOString(),
        id: crypto.randomUUID().replaceAll("-", "").slice(0, 15),
      }),
  };
}

export function useUpdateMovieWatch() {
  return useMutation<MovieWatchRecord, Error, { id: string; watchedAt: string }>({
    mutationKey: mutationKeys.updateMovieWatch,
  });
}

export function useRemoveMovieWatch() {
  return useMutation<void, Error, { id: string }>({
    mutationKey: mutationKeys.removeMovieWatch,
  });
}

export function useSaveSettings() {
  return useMutation<SettingsRecord, Error, { id: string; patch: Partial<SettingsRecord> }>({
    mutationKey: mutationKeys.saveSettings,
  });
}

/** Convenience helpers used by the action pills on detail screens. */
export interface TrackingTarget {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
}

export function buildMediaPatch(
  target: TrackingTarget,
  patch: Partial<Pick<MediaPatch, "status" | "favourite" | "rating">>,
): { tmdbId: number; mediaType: MediaType; patch: MediaPatch } {
  return {
    tmdbId: target.tmdbId,
    mediaType: target.mediaType,
    patch: {
      title: target.title,
      posterPath: target.posterPath ?? "",
      backdropPath: target.backdropPath ?? "",
      ...patch,
    },
  };
}

export const STATUS_LABELS: Record<MediaStatus, string> = {
  watching: "Watching",
  completed: "Completed",
  watchlist: "Watchlist",
  paused: "Paused",
  dropped: "Dropped",
};
