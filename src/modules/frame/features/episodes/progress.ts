import type { EpisodeWatchRecord, FlatEpisode, ShowEpisodes } from "@/modules/frame/types";

/**
 * Watch-progress maths for a series.
 *
 * Rules that matter for how the app feels:
 *  - Season 0 (specials) is tracked but never counts towards progress or
 *    "next episode" -- specials are optional viewing.
 *  - Episodes that have not aired yet cannot block "caught up", otherwise every
 *    ongoing show would look permanently unfinished.
 *  - The flat, air-ordered episode list makes season rollover implicit:
 *    after S1E10 of a 10-episode season the next entry simply is S2E1.
 */

export interface EpisodeProgress {
  /** Episodes that have aired, specials excluded. */
  totalAired: number;
  watchedAired: number;
  remaining: number;
  /** 0-1 */
  ratio: number;
  percent: number;
  next: FlatEpisode | null;
  lastWatched: FlatEpisode | null;
  caughtUp: boolean;
  started: boolean;
  /** Total episodes including unaired, specials excluded. */
  totalEpisodes: number;
  /** Minutes of watched runtime, using the show runtime as a fallback. */
  watchedMinutes: number;
}

export const watchKey = (season: number, episode: number) => `${season}:${episode}`;

export function hasAired(episode: { airDate: string | null }, now = new Date()): boolean {
  if (!episode.airDate) return false; // unknown date == not yet available
  const aired = new Date(`${episode.airDate}T00:00:00`);
  return aired.getTime() <= now.getTime();
}

/** Watched keys for one show, e.g. "1:4". */
export function watchedKeysFor(showId: number, watches: EpisodeWatchRecord[]): Set<string> {
  const keys = new Set<string>();
  for (const w of watches) {
    if (w.tmdbShowId === showId) keys.add(watchKey(w.seasonNumber, w.episodeNumber));
  }
  return keys;
}

export function regularEpisodes(episodes: FlatEpisode[]): FlatEpisode[] {
  return episodes.filter((ep) => ep.seasonNumber > 0);
}

/** TMDB statuses that mean no more regular episodes are expected. */
export function isFinishedSeries(status: string | undefined): boolean {
  const normalized = status?.trim().toLowerCase();
  return normalized === "ended" || normalized === "canceled" || normalized === "cancelled";
}

/**
 * A series is complete only when it has finished and every aired regular
 * episode is checked. Unaired/undated leftovers on cancelled shows cannot be
 * checked in the UI and therefore must not block completion. This deliberately
 * does not treat an ongoing, fully caught-up show as completed.
 */
export function isSeriesComplete(
  show: Pick<ShowEpisodes, "status" | "episodes"> | undefined,
  watchedKeys: Set<string>,
  now = new Date(),
): boolean {
  if (!show || !isFinishedSeries(show.status)) return false;
  const episodes = regularEpisodes(show.episodes).filter((episode) => hasAired(episode, now));
  return (
    episodes.length > 0 &&
    episodes.every((ep) => watchedKeys.has(watchKey(ep.seasonNumber, ep.episodeNumber)))
  );
}

export function computeProgress(
  show: Pick<ShowEpisodes, "episodes" | "episodeRunTime"> | undefined,
  watchedKeys: Set<string>,
  now = new Date(),
): EpisodeProgress {
  const episodes = regularEpisodes(show?.episodes ?? []);
  const fallbackRuntime = show?.episodeRunTime ?? 0;

  let totalAired = 0;
  let watchedAired = 0;
  let watchedMinutes = 0;
  let next: FlatEpisode | null = null;
  let lastWatched: FlatEpisode | null = null;
  let watchedAny = false;

  for (const ep of episodes) {
    const watched = watchedKeys.has(watchKey(ep.seasonNumber, ep.episodeNumber));
    const aired = hasAired(ep, now);

    if (aired) totalAired++;
    if (watched) {
      watchedAny = true;
      lastWatched = ep;
      // TMDB reports 0 runtime for some episodes; fall back to the show average.
      watchedMinutes += ep.runtime || fallbackRuntime;
      if (aired) watchedAired++;
    }
    // First unwatched aired episode in airing order wins.
    if (!watched && aired && !next) next = ep;
  }

  const remaining = Math.max(totalAired - watchedAired, 0);
  const ratio = totalAired > 0 ? watchedAired / totalAired : 0;

  return {
    totalAired,
    watchedAired,
    remaining,
    ratio,
    percent: Math.round(ratio * 100),
    next,
    lastWatched,
    caughtUp: totalAired > 0 && remaining === 0,
    started: watchedAny,
    totalEpisodes: episodes.length,
    watchedMinutes,
  };
}

/** Episodes of a season that are aired and not yet watched. */
export function unwatchedInSeason(
  episodes: FlatEpisode[],
  seasonNumber: number,
  watchedKeys: Set<string>,
  now = new Date(),
): FlatEpisode[] {
  return episodes.filter(
    (ep) =>
      ep.seasonNumber === seasonNumber &&
      hasAired(ep, now) &&
      !watchedKeys.has(watchKey(ep.seasonNumber, ep.episodeNumber)),
  );
}

/**
 * Everything before the given episode in airing order that is still unwatched.
 * Used by "mark previous episodes watched"; specials are left alone.
 */
export function unwatchedBefore(
  episodes: FlatEpisode[],
  target: { seasonNumber: number; episodeNumber: number },
  watchedKeys: Set<string>,
  now = new Date(),
): FlatEpisode[] {
  return regularEpisodes(episodes).filter((ep) => {
    const before =
      ep.seasonNumber < target.seasonNumber ||
      (ep.seasonNumber === target.seasonNumber && ep.episodeNumber < target.episodeNumber);
    return (
      before && hasAired(ep, now) && !watchedKeys.has(watchKey(ep.seasonNumber, ep.episodeNumber))
    );
  });
}

/** Next regular episode still to air, for "returns on" labels and Library sorting. */
export function nextAiring(
  episodes: FlatEpisode[] | undefined,
  now = new Date(),
): FlatEpisode | null {
  if (!episodes) return null;
  const upcoming = regularEpisodes(episodes)
    .filter((ep) => ep.airDate && !hasAired(ep, now))
    .sort((a, b) => {
      if (a.airDate !== b.airDate) return (a.airDate ?? "") < (b.airDate ?? "") ? -1 : 1;
      if (a.seasonNumber !== b.seasonNumber) return a.seasonNumber - b.seasonNumber;
      return a.episodeNumber - b.episodeNumber;
    });
  return upcoming[0] ?? null;
}
