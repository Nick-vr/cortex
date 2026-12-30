import { isTransportError, reportNetworkFailure } from "@/core/offline/reachability";
import {
  addMovieWatch,
  type MediaPatch,
  markEpisodesWatched,
  markEpisodeWatched,
  removeMedia,
  removeMediaByKey,
  removeMovieWatch,
  saveSettings,
  unmarkEpisodeByKey,
  unmarkEpisodesByKeys,
  unmarkEpisodesWatched,
  updateEpisodeWatch,
  updateEpisodeWatchByKey,
  updateMovieWatch,
  upsertMedia,
} from "@/modules/frame/services/pocketbase/tracking";
import type {
  EpisodeWatchRecord,
  MediaRecord,
  MediaType,
  MovieWatchRecord,
  SettingsRecord,
} from "@/modules/frame/types";
import { queryClient, queryKeys } from "./queryClient";
import { toDate } from "./utils";

/**
 * Mutation defaults double as the offline queue.
 *
 * Registering mutationFn per key means a mutation that was paused while the Pi
 * was unreachable can be replayed after an app restart -- TanStack Query
 * restores the paused mutation from IndexedDB and looks the function up by key.
 * The optimistic cache patch is part of the same persisted snapshot, so the UI
 * shows the pending state immediately and keeps showing it across restarts.
 */

export const mutationKeys = {
  markEpisode: ["frame", "episodeWatch", "mark"] as const,
  unmarkEpisode: ["frame", "episodeWatch", "unmark"] as const,
  markEpisodes: ["frame", "episodeWatch", "markMany"] as const,
  unmarkEpisodes: ["frame", "episodeWatch", "unmarkMany"] as const,
  unmarkEpisodesByKey: ["frame", "episodeWatch", "unmarkManyByKey"] as const,
  updateEpisodeWatch: ["frame", "episodeWatch", "update"] as const,
  upsertMedia: ["frame", "media", "upsert"] as const,
  removeMedia: ["frame", "media", "remove"] as const,
  addMovieWatch: ["frame", "movieWatch", "add"] as const,
  updateMovieWatch: ["frame", "movieWatch", "update"] as const,
  removeMovieWatch: ["frame", "movieWatch", "remove"] as const,
  saveSettings: ["frame", "settings", "save"] as const,
};

export interface MarkEpisodeVars {
  showId: number;
  seasonNumber: number;
  episodeNumber: number;
  watchedAt?: string;
}

export interface UnmarkEpisodeVars {
  showId: number;
  seasonNumber: number;
  episodeNumber: number;
}

export interface MarkEpisodesVars {
  showId: number;
  episodes: { seasonNumber: number; episodeNumber: number }[];
  watchedAt?: string;
}

export interface UnmarkEpisodesByKeyVars {
  showId: number;
  episodes: { seasonNumber: number; episodeNumber: number }[];
}

export interface UpdateEpisodeWatchVars {
  id: string;
  watchedAt: string;
  showId?: number;
  seasonNumber?: number;
  episodeNumber?: number;
}

export interface RemoveMediaVars {
  id?: string;
  tmdbId: number;
  mediaType: MediaType;
}

const tempId = () => `pending-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Wraps a write so an unreachable server is reported at once. Without it the
 * mutation would keep retrying against a dead host and never reach the paused
 * state that the offline queue relies on.
 */
function guard<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  return async (vars: TVars): Promise<TResult> => {
    try {
      return await fn(vars);
    } catch (error) {
      if (isTransportError(error)) reportNetworkFailure();
      throw error;
    }
  };
}

function haptic(ms = 8) {
  navigator.vibrate?.(ms);
}

const episodeCache = () =>
  queryClient.getQueryData<EpisodeWatchRecord[]>(queryKeys.episodeWatches) ?? [];

function setEpisodeCache(next: EpisodeWatchRecord[]) {
  queryClient.setQueryData(queryKeys.episodeWatches, next);
}

const movieWatchCache = () =>
  queryClient.getQueryData<MovieWatchRecord[]>(queryKeys.movieWatches) ?? [];

function sortByWatchedDesc<T extends { watchedAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const at = toDate(a.watchedAt)?.getTime() ?? 0;
    const bt = toDate(b.watchedAt)?.getTime() ?? 0;
    return bt - at;
  });
}

function optimisticEpisode(vars: MarkEpisodeVars): EpisodeWatchRecord {
  const now = vars.watchedAt ?? new Date().toISOString();
  return {
    id: tempId(),
    tmdbShowId: vars.showId,
    seasonNumber: vars.seasonNumber,
    episodeNumber: vars.episodeNumber,
    watchedAt: now,
    created: now,
    updated: now,
  };
}

const sameEpisode = (a: EpisodeWatchRecord, v: UnmarkEpisodeVars) =>
  a.tmdbShowId === v.showId &&
  a.seasonNumber === v.seasonNumber &&
  a.episodeNumber === v.episodeNumber;

export function registerMutationDefaults(): void {
  queryClient.setMutationDefaults(mutationKeys.markEpisode, {
    mutationFn: guard((vars: MarkEpisodeVars) =>
      markEpisodeWatched(
        vars.showId,
        vars.seasonNumber,
        vars.episodeNumber,
        vars.watchedAt ?? new Date().toISOString(),
      ),
    ),
    onMutate: async (vars: MarkEpisodeVars) => {
      vars.watchedAt ??= new Date().toISOString();
      haptic();
      await queryClient.cancelQueries({ queryKey: queryKeys.episodeWatches });
      const previous = episodeCache();
      if (!previous.some((w) => sameEpisode(w, vars))) {
        setEpisodeCache([optimisticEpisode(vars), ...previous]);
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: EpisodeWatchRecord[] })?.previous;
      if (previous) setEpisodeCache(previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.episodeWatches });
    },
  });

  queryClient.setMutationDefaults(mutationKeys.unmarkEpisode, {
    mutationFn: guard((vars: UnmarkEpisodeVars) =>
      unmarkEpisodeByKey(vars.showId, vars.seasonNumber, vars.episodeNumber),
    ),
    onMutate: async (vars: UnmarkEpisodeVars) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.episodeWatches });
      const previous = episodeCache();
      setEpisodeCache(previous.filter((w) => !sameEpisode(w, vars)));
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: EpisodeWatchRecord[] })?.previous;
      if (previous) setEpisodeCache(previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.episodeWatches });
    },
  });

  queryClient.setMutationDefaults(mutationKeys.markEpisodes, {
    mutationFn: guard((vars: MarkEpisodesVars) =>
      markEpisodesWatched(vars.showId, vars.episodes, vars.watchedAt ?? new Date().toISOString()),
    ),
    onMutate: async (vars: MarkEpisodesVars) => {
      vars.watchedAt ??= new Date().toISOString();
      haptic(14);
      await queryClient.cancelQueries({ queryKey: queryKeys.episodeWatches });
      const previous = episodeCache();
      const additions = vars.episodes
        .filter(
          (ep) =>
            !previous.some((w) =>
              sameEpisode(w, {
                showId: vars.showId,
                seasonNumber: ep.seasonNumber,
                episodeNumber: ep.episodeNumber,
              }),
            ),
        )
        .map((ep) =>
          optimisticEpisode({
            showId: vars.showId,
            seasonNumber: ep.seasonNumber,
            episodeNumber: ep.episodeNumber,
            watchedAt: vars.watchedAt,
          }),
        );
      setEpisodeCache([...additions, ...previous]);
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: EpisodeWatchRecord[] })?.previous;
      if (previous) setEpisodeCache(previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.episodeWatches });
    },
  });

  queryClient.setMutationDefaults(mutationKeys.unmarkEpisodesByKey, {
    mutationFn: guard((vars: UnmarkEpisodesByKeyVars) =>
      unmarkEpisodesByKeys(vars.showId, vars.episodes),
    ),
    onMutate: async (vars: UnmarkEpisodesByKeyVars) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.episodeWatches });
      const previous = episodeCache();
      const targetKeys = new Set(
        vars.episodes.map((e) => `${vars.showId}:${e.seasonNumber}:${e.episodeNumber}`),
      );
      setEpisodeCache(
        previous.filter(
          (w) => !targetKeys.has(`${w.tmdbShowId}:${w.seasonNumber}:${w.episodeNumber}`),
        ),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: EpisodeWatchRecord[] })?.previous;
      if (previous) setEpisodeCache(previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.episodeWatches });
    },
  });

  queryClient.setMutationDefaults(mutationKeys.unmarkEpisodes, {
    mutationFn: guard((vars: { ids: string[] }) => unmarkEpisodesWatched(vars.ids)),
    onMutate: async (vars: { ids: string[] }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.episodeWatches });
      const previous = episodeCache();
      setEpisodeCache(previous.filter((w) => !vars.ids.includes(w.id)));
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: EpisodeWatchRecord[] })?.previous;
      if (previous) setEpisodeCache(previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.episodeWatches });
    },
  });

  queryClient.setMutationDefaults(mutationKeys.updateEpisodeWatch, {
    mutationFn: guard((vars: UpdateEpisodeWatchVars) => {
      if (
        vars.id.startsWith("pending-") &&
        vars.showId !== undefined &&
        vars.seasonNumber !== undefined &&
        vars.episodeNumber !== undefined
      ) {
        return updateEpisodeWatchByKey(
          vars.showId,
          vars.seasonNumber,
          vars.episodeNumber,
          vars.watchedAt,
        );
      }
      return updateEpisodeWatch(vars.id, vars.watchedAt);
    }),
    onMutate: async (vars: UpdateEpisodeWatchVars) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.episodeWatches });
      const previous = episodeCache();
      setEpisodeCache(
        sortByWatchedDesc(
          previous.map((w) =>
            w.id === vars.id ||
            (vars.showId !== undefined &&
              vars.seasonNumber !== undefined &&
              vars.episodeNumber !== undefined &&
              sameEpisode(w, {
                showId: vars.showId,
                seasonNumber: vars.seasonNumber,
                episodeNumber: vars.episodeNumber,
              }))
              ? { ...w, watchedAt: vars.watchedAt }
              : w,
          ),
        ),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: EpisodeWatchRecord[] })?.previous;
      if (previous) setEpisodeCache(previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.episodeWatches });
    },
  });

  // --- media -------------------------------------------------------------
  queryClient.setMutationDefaults(mutationKeys.upsertMedia, {
    mutationFn: guard((vars: { tmdbId: number; mediaType: MediaType; patch: MediaPatch }) =>
      upsertMedia(vars.tmdbId, vars.mediaType, vars.patch),
    ),
    onMutate: async (vars: { tmdbId: number; mediaType: MediaType; patch: MediaPatch }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.media });
      const previous = queryClient.getQueryData<MediaRecord[]>(queryKeys.media) ?? [];
      const now = new Date().toISOString();
      const existing = previous.find(
        (m) => m.tmdbId === vars.tmdbId && m.mediaType === vars.mediaType,
      );

      const next: MediaRecord = existing
        ? {
            ...existing,
            ...vars.patch,
            posterPath: vars.patch.posterPath ?? existing.posterPath,
            backdropPath: vars.patch.backdropPath ?? existing.backdropPath,
            updated: now,
          }
        : {
            id: tempId(),
            tmdbId: vars.tmdbId,
            mediaType: vars.mediaType,
            status: vars.patch.status ?? "watchlist",
            favourite: vars.patch.favourite ?? false,
            rating: vars.patch.rating ?? null,
            title: vars.patch.title ?? "",
            posterPath: vars.patch.posterPath ?? "",
            backdropPath: vars.patch.backdropPath ?? "",
            created: now,
            updated: now,
          };

      queryClient.setQueryData<MediaRecord[]>(queryKeys.media, [
        next,
        ...previous.filter((m) => m.id !== next.id),
      ]);
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: MediaRecord[] })?.previous;
      if (previous) queryClient.setQueryData(queryKeys.media, previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.media });
    },
  });

  queryClient.setMutationDefaults(mutationKeys.removeMedia, {
    mutationFn: guard((vars: RemoveMediaVars) => {
      if (vars.id && !vars.id.startsWith("pending-")) {
        return removeMedia(vars.id);
      }
      return removeMediaByKey(vars.tmdbId, vars.mediaType);
    }),
    onMutate: async (vars: RemoveMediaVars) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.media });
      const previous = queryClient.getQueryData<MediaRecord[]>(queryKeys.media) ?? [];
      queryClient.setQueryData(
        queryKeys.media,
        previous.filter((m) => !(m.tmdbId === vars.tmdbId && m.mediaType === vars.mediaType)),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: MediaRecord[] })?.previous;
      if (previous) queryClient.setQueryData(queryKeys.media, previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.media });
    },
  });

  // --- movie watches -----------------------------------------------------
  queryClient.setMutationDefaults(mutationKeys.addMovieWatch, {
    mutationFn: guard((vars: { movieId: number; watchedAt: string; id: string }) =>
      addMovieWatch(vars.movieId, vars.watchedAt, vars.id),
    ),
    onMutate: async (vars: { movieId: number; watchedAt: string; id: string }) => {
      haptic();
      await queryClient.cancelQueries({ queryKey: queryKeys.movieWatches });
      const previous = movieWatchCache();
      const now = vars.watchedAt ?? new Date().toISOString();
      queryClient.setQueryData<MovieWatchRecord[]>(
        queryKeys.movieWatches,
        sortByWatchedDesc([
          {
            id: vars.id,
            tmdbMovieId: vars.movieId,
            watchedAt: now,
            created: now,
            updated: now,
          },
          ...previous,
        ]),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: MovieWatchRecord[] })?.previous;
      if (previous) queryClient.setQueryData(queryKeys.movieWatches, previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.movieWatches });
    },
  });

  queryClient.setMutationDefaults(mutationKeys.updateMovieWatch, {
    mutationFn: guard((vars: { id: string; watchedAt: string }) =>
      updateMovieWatch(vars.id, vars.watchedAt),
    ),
    onMutate: async (vars: { id: string; watchedAt: string }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.movieWatches });
      const previous = movieWatchCache();
      queryClient.setQueryData(
        queryKeys.movieWatches,
        sortByWatchedDesc(
          previous.map((w) => (w.id === vars.id ? { ...w, watchedAt: vars.watchedAt } : w)),
        ),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: MovieWatchRecord[] })?.previous;
      if (previous) queryClient.setQueryData(queryKeys.movieWatches, previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.movieWatches });
    },
  });

  queryClient.setMutationDefaults(mutationKeys.removeMovieWatch, {
    mutationFn: guard((vars: { id: string }) => removeMovieWatch(vars.id)),
    onMutate: async (vars: { id: string }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.movieWatches });
      const previous = movieWatchCache();
      queryClient.setQueryData(
        queryKeys.movieWatches,
        previous.filter((w) => w.id !== vars.id),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: MovieWatchRecord[] })?.previous;
      if (previous) queryClient.setQueryData(queryKeys.movieWatches, previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.movieWatches });
    },
  });

  queryClient.setMutationDefaults(mutationKeys.saveSettings, {
    mutationFn: guard((vars: { id: string; patch: Partial<SettingsRecord> }) =>
      saveSettings(vars.id, vars.patch),
    ),
    onMutate: async (vars: { id: string; patch: Partial<SettingsRecord> }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.settings });
      const previous = queryClient.getQueryData<SettingsRecord>(queryKeys.settings);
      if (previous) {
        queryClient.setQueryData(queryKeys.settings, { ...previous, ...vars.patch });
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = (context as { previous?: SettingsRecord })?.previous;
      if (previous) queryClient.setQueryData(queryKeys.settings, previous);
    },
    onSettled: (_data, _err, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings });
      // Streaming country drives provider availability across detail & discover screens.
      if (vars.patch.streamingCountry) {
        queryClient.invalidateQueries({ queryKey: ["frame", "tmdb-providers"] });
        queryClient.invalidateQueries({ queryKey: ["frame", "movie-detail"] });
        queryClient.invalidateQueries({ queryKey: ["frame", "show-detail"] });
        queryClient.invalidateQueries({ queryKey: ["frame", "tmdb-discover"] });
      }
    },
  });
}

/** Number of writes waiting for the Pi to come back. */
export function pendingMutationCount(): number {
  return queryClient
    .getMutationCache()
    .getAll()
    .filter((m) => m.state.isPaused || m.state.status === "pending").length;
}
