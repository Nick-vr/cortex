import { errorStatus, isTransportError } from "@/core/offline/reachability";
import { apiFetch, getPb, notifyTransportFailure } from "@/core/pocketbase/client";
import type {
  EpisodeWatchRecord,
  ExportPayload,
  MediaRecord,
  MediaStatus,
  MediaType,
  MovieWatchRecord,
  SettingsRecord,
} from "@/modules/frame/types";

/** All personal tracking data lives in these four collections. */

const FULL_PAGE = 500;

async function withTransportCheck<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (isTransportError(error)) notifyTransportFailure();
    throw error;
  }
}

export async function fetchMedia(): Promise<MediaRecord[]> {
  return withTransportCheck(
    getPb().collection("media").getFullList<MediaRecord>({ sort: "-updated", batch: FULL_PAGE }),
  );
}

export async function fetchEpisodeWatches(): Promise<EpisodeWatchRecord[]> {
  return withTransportCheck(
    getPb()
      .collection("episode_watches")
      .getFullList<EpisodeWatchRecord>({ sort: "-watchedAt", batch: FULL_PAGE }),
  );
}

export async function fetchMovieWatches(): Promise<MovieWatchRecord[]> {
  return withTransportCheck(
    getPb()
      .collection("movie_watches")
      .getFullList<MovieWatchRecord>({ sort: "-watchedAt", batch: FULL_PAGE }),
  );
}

export interface MediaPatch {
  status?: MediaStatus;
  favourite?: boolean;
  rating?: number | null;
  title?: string;
  posterPath?: string | null;
  backdropPath?: string | null;
}

async function findMedia(tmdbId: number, mediaType: MediaType): Promise<MediaRecord | null> {
  try {
    return await getPb()
      .collection("media")
      .getFirstListItem<MediaRecord>(`tmdbId = ${tmdbId} && mediaType = "${mediaType}"`);
  } catch (error) {
    if (errorStatus(error) === 404) return null;
    throw error;
  }
}

/**
 * Creates or updates the single row describing my relationship with a title.
 * The unique (tmdbId, mediaType) index keeps this idempotent.
 */
export async function upsertMedia(
  tmdbId: number,
  mediaType: MediaType,
  patch: MediaPatch,
): Promise<MediaRecord> {
  const existing = await findMedia(tmdbId, mediaType);
  const body = {
    tmdbId,
    mediaType,
    ...patch,
    posterPath: patch.posterPath ?? existing?.posterPath ?? "",
    backdropPath: patch.backdropPath ?? existing?.backdropPath ?? "",
    title: patch.title ?? existing?.title ?? "",
  };

  if (existing) {
    return getPb().collection("media").update<MediaRecord>(existing.id, body);
  }
  return getPb()
    .collection("media")
    .create<MediaRecord>({ status: "watchlist", favourite: false, ...body });
}

export async function removeMedia(id: string): Promise<void> {
  try {
    await getPb().collection("media").delete(id);
  } catch (error) {
    if (errorStatus(error) === 404) return;
    throw error;
  }
}

/** Deletes a media row by natural key so offline-created rows remove cleanly. */
export async function removeMediaByKey(tmdbId: number, mediaType: MediaType): Promise<void> {
  const existing = await findMedia(tmdbId, mediaType);
  if (!existing) return;
  await removeMedia(existing.id);
}

export const episodeKey = (show: number, season: number, episode: number) =>
  `${show}:${season}:${episode}`;

export async function markEpisodeWatched(
  tmdbShowId: number,
  seasonNumber: number,
  episodeNumber: number,
  watchedAt: string = new Date().toISOString(),
): Promise<EpisodeWatchRecord> {
  try {
    return await getPb().collection("episode_watches").create<EpisodeWatchRecord>({
      tmdbShowId,
      seasonNumber,
      episodeNumber,
      watchedAt,
    });
  } catch (error) {
    // Idempotent replay: if a queued mutation was already committed on the server
    // before the response dropped, PocketBase returns 400 for the unique index.
    if (errorStatus(error) === 400) {
      try {
        return await getPb()
          .collection("episode_watches")
          .getFirstListItem<EpisodeWatchRecord>(
            `tmdbShowId = ${tmdbShowId} && seasonNumber = ${seasonNumber} && episodeNumber = ${episodeNumber}`,
          );
      } catch {
        // Real validation error — surface the original failure.
      }
    }
    throw error;
  }
}

export async function unmarkEpisodeWatched(recordId: string): Promise<void> {
  try {
    await getPb().collection("episode_watches").delete(recordId);
  } catch (error) {
    if (errorStatus(error) === 404) return;
    throw error;
  }
}

/**
 * Deletes by natural key. Needed because an episode marked while offline only
 * has a placeholder id locally -- by the time the un-mark syncs, the real
 * record may have been created by the queued mark.
 */
export async function unmarkEpisodeByKey(
  tmdbShowId: number,
  seasonNumber: number,
  episodeNumber: number,
): Promise<void> {
  let record: EpisodeWatchRecord;
  try {
    record = await getPb()
      .collection("episode_watches")
      .getFirstListItem<EpisodeWatchRecord>(
        `tmdbShowId = ${tmdbShowId} && seasonNumber = ${seasonNumber} && episodeNumber = ${episodeNumber}`,
      );
  } catch (error) {
    if (errorStatus(error) === 404) return; // already gone -- idempotent
    throw error; // propagate transport/5xx errors so offline queueing works
  }
  await unmarkEpisodeWatched(record.id);
}

/**
 * Bulk marking (whole season / everything before an episode).
 * Runs in parallel and tolerates duplicates, but rethrows transport/server
 * failures so the offline queue pauses and replays the batch when back online.
 */
export async function markEpisodesWatched(
  tmdbShowId: number,
  episodes: { seasonNumber: number; episodeNumber: number }[],
  watchedAt: string = new Date().toISOString(),
): Promise<EpisodeWatchRecord[]> {
  const results = await Promise.allSettled(
    episodes.map((ep) =>
      markEpisodeWatched(tmdbShowId, ep.seasonNumber, ep.episodeNumber, watchedAt),
    ),
  );
  const transportFailure = results.find(
    (r): r is PromiseRejectedResult => r.status === "rejected" && isTransportError(r.reason),
  );
  if (transportFailure) throw transportFailure.reason;

  const otherFailure = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (otherFailure) {
    throw otherFailure.reason;
  }

  return results
    .filter((r): r is PromiseFulfilledResult<EpisodeWatchRecord> => r.status === "fulfilled")
    .map((r) => r.value);
}

/** Bulk unmarking by natural key so offline-marked seasons unmark cleanly too. */
export async function unmarkEpisodesByKeys(
  tmdbShowId: number,
  episodes: { seasonNumber: number; episodeNumber: number }[],
): Promise<void> {
  const results = await Promise.allSettled(
    episodes.map((ep) => unmarkEpisodeByKey(tmdbShowId, ep.seasonNumber, ep.episodeNumber)),
  );
  const transportFailure = results.find(
    (r): r is PromiseRejectedResult => r.status === "rejected" && isTransportError(r.reason),
  );
  if (transportFailure) throw transportFailure.reason;

  const otherFailure = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (otherFailure) {
    throw otherFailure.reason;
  }
}

export async function unmarkEpisodesWatched(recordIds: string[]): Promise<void> {
  const results = await Promise.allSettled(recordIds.map((id) => unmarkEpisodeWatched(id)));
  const transportFailure = results.find(
    (r): r is PromiseRejectedResult => r.status === "rejected" && isTransportError(r.reason),
  );
  if (transportFailure) throw transportFailure.reason;
}

export async function addMovieWatch(
  tmdbMovieId: number,
  watchedAt: string,
  id: string,
): Promise<MovieWatchRecord> {
  const watches = getPb().collection("movie_watches");
  try {
    return await watches.create<MovieWatchRecord>({ id, tmdbMovieId, watchedAt });
  } catch (error) {
    if (errorStatus(error) !== 400) throw error;
    const prior = await watches.getOne<MovieWatchRecord>(id);
    if (prior.tmdbMovieId !== tmdbMovieId) throw error;
    return prior;
  }
}
export async function updateMovieWatch(id: string, watchedAt: string): Promise<MovieWatchRecord> {
  return getPb().collection("movie_watches").update<MovieWatchRecord>(id, { watchedAt });
}

export async function removeMovieWatch(id: string): Promise<void> {
  try {
    await getPb().collection("movie_watches").delete(id);
  } catch (error) {
    if (errorStatus(error) === 404) return;
    throw error;
  }
}

export async function updateEpisodeWatch(
  id: string,
  watchedAt: string,
): Promise<EpisodeWatchRecord> {
  return getPb().collection("episode_watches").update<EpisodeWatchRecord>(id, { watchedAt });
}

/** Updates an episode watch date by natural key (safe for offline-created rows). */
export async function updateEpisodeWatchByKey(
  tmdbShowId: number,
  seasonNumber: number,
  episodeNumber: number,
  watchedAt: string,
): Promise<EpisodeWatchRecord> {
  const record = await getPb()
    .collection("episode_watches")
    .getFirstListItem<EpisodeWatchRecord>(
      `tmdbShowId = ${tmdbShowId} && seasonNumber = ${seasonNumber} && episodeNumber = ${episodeNumber}`,
    );
  return updateEpisodeWatch(record.id, watchedAt);
}

export async function fetchSettings(): Promise<SettingsRecord> {
  const list = await withTransportCheck(
    getPb().collection("settings").getFullList<SettingsRecord>({ batch: 1 }),
  );
  if (list.length) return list[0];
  return withTransportCheck(
    getPb().collection("settings").create<SettingsRecord>({
      streamingCountry: "BE",
      preferredProviders: [],
      pocketbaseUrl: "",
    }),
  );
}

export async function saveSettings(
  id: string,
  patch: Partial<SettingsRecord>,
): Promise<SettingsRecord> {
  return getPb().collection("settings").update<SettingsRecord>(id, patch);
}

export function exportData(): Promise<ExportPayload> {
  return apiFetch<ExportPayload>("/api/watchdeck/export");
}

export function importData(payload: ExportPayload) {
  return apiFetch<{ ok: boolean; imported: Record<string, number> }>("/api/watchdeck/import", {
    method: "POST",
    body: JSON.stringify(payload),
    timeoutMs: 60_000,
  });
}

export function clearServerCache() {
  return apiFetch<{ ok: boolean; cleared: number }>("/api/watchdeck/cache/clear", {
    method: "POST",
  });
}
