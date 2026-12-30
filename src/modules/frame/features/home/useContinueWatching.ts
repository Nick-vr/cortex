import { useMemo } from "react";
import {
  computeProgress,
  type EpisodeProgress,
  watchedKeysFor,
} from "@/modules/frame/features/episodes/progress";
import { useEpisodeWatches, useMediaLibrary } from "@/modules/frame/hooks/useLibrary";
import { useManyShowEpisodes } from "@/modules/frame/hooks/useTmdb";
import { toDate } from "@/modules/frame/lib/utils";
import type { MediaRecord, ShowEpisodes } from "@/modules/frame/types";

export interface ContinueItem {
  media: MediaRecord;
  episodes: ShowEpisodes | undefined;
  progress: EpisodeProgress;
  lastWatchedAt: number;
}

/**
 * Shows I am actively watching, ordered by how recently I watched them, with
 * the next episode already resolved.
 */
export function useTrackedShows(statuses: MediaRecord["status"][] = ["watching"]) {
  const { data: media, isLoading: mediaLoading } = useMediaLibrary();
  const { data: watches, isLoading: watchesLoading } = useEpisodeWatches();

  const shows = useMemo(
    () => (media ?? []).filter((m) => m.mediaType === "tv" && statuses.includes(m.status)),

    [media, statuses],
  );

  const episodeQueries = useManyShowEpisodes(shows.map((s) => s.tmdbId));

  const items = useMemo<ContinueItem[]>(() => {
    const lastWatchedByShow = new Map<number, number>();
    for (const watch of watches ?? []) {
      const time = toDate(watch.watchedAt)?.getTime() ?? 0;
      const current = lastWatchedByShow.get(watch.tmdbShowId) ?? 0;
      if (time > current) lastWatchedByShow.set(watch.tmdbShowId, time);
    }

    return shows
      .map((mediaRecord, index) => {
        const episodes = episodeQueries[index]?.data;
        const progress = computeProgress(
          episodes,
          watchedKeysFor(mediaRecord.tmdbId, watches ?? []),
        );
        return {
          media: mediaRecord,
          episodes,
          progress,
          lastWatchedAt:
            lastWatchedByShow.get(mediaRecord.tmdbId) ??
            toDate(mediaRecord.updated)?.getTime() ??
            0,
        };
      })
      .sort((a, b) => b.lastWatchedAt - a.lastWatchedAt);
  }, [shows, watches, episodeQueries]);

  return {
    items,
    isLoading: mediaLoading || watchesLoading,
    isFetchingEpisodes: episodeQueries.some((q) => q.isLoading),
  };
}

/** Home hero + rail: only actively watched shows that have an episode to play next. */
export function useContinueWatching() {
  const { items, isLoading, isFetchingEpisodes } = useTrackedShows(["watching"]);

  const playable = useMemo(() => items.filter((item) => item.progress.next !== null), [items]);

  return {
    items: playable,
    // Keep skeleton visible until episode data resolves for tracked shows,
    // preventing a false "Nothing in progress" flash.
    isLoading: isLoading || (playable.length === 0 && isFetchingEpisodes),
    isFetchingEpisodes,
  };
}
