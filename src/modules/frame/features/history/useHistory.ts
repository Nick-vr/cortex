import { useMemo } from "react";
import {
  useEpisodeWatches,
  useMediaLibrary,
  useMovieWatches,
} from "@/modules/frame/hooks/useLibrary";
import { useManyShowEpisodes } from "@/modules/frame/hooks/useTmdb";
import { relativeDayLabel, toDate } from "@/modules/frame/lib/utils";

export interface HistoryEntry {
  id: string;
  kind: "episode" | "movie";
  tmdbId: number;
  seasonNumber?: number;
  episodeNumber?: number;
  title: string;
  posterPath: string | null;
  subtitle: string;
  watchedAt: Date;
  runtime: number;
}

export interface HistoryGroup {
  label: string;
  entries: HistoryEntry[];
}

/** Chronological personal history, grouped by day, with pagination support. */
export function useHistory(limit = 100) {
  const { data: media } = useMediaLibrary();
  const { data: episodeWatches, isLoading: epLoading } = useEpisodeWatches();
  const { data: movieWatches, isLoading: mvLoading } = useMovieWatches();

  const showIds = useMemo(
    () => Array.from(new Set((episodeWatches ?? []).map((w) => w.tmdbShowId))),
    [episodeWatches],
  );
  const episodeQueries = useManyShowEpisodes(showIds);

  const { entries, total } = useMemo<{ entries: HistoryEntry[]; total: number }>(() => {
    const mediaByKey = new Map((media ?? []).map((m) => [`${m.mediaType}:${m.tmdbId}`, m]));
    const episodesByShow = new Map(showIds.map((id, index) => [id, episodeQueries[index]?.data]));

    const list: HistoryEntry[] = [];

    for (const watch of episodeWatches ?? []) {
      const watchedAt = toDate(watch.watchedAt);
      if (!watchedAt) continue;
      const show = mediaByKey.get(`tv:${watch.tmdbShowId}`);
      const episodeData = episodesByShow.get(watch.tmdbShowId);
      const episode = episodeData?.episodes.find(
        (e) => e.seasonNumber === watch.seasonNumber && e.episodeNumber === watch.episodeNumber,
      );

      list.push({
        id: watch.id,
        kind: "episode",
        tmdbId: watch.tmdbShowId,
        seasonNumber: watch.seasonNumber,
        episodeNumber: watch.episodeNumber,
        title: show?.title || episodeData?.title || `Show ${watch.tmdbShowId}`,
        posterPath: show?.posterPath || episodeData?.posterPath || null,
        subtitle: `S${watch.seasonNumber}E${watch.episodeNumber}${
          episode?.name ? ` • ${episode.name}` : ""
        }`,
        watchedAt,
        runtime: episode?.runtime || episodeData?.episodeRunTime || 0,
      });
    }

    for (const watch of movieWatches ?? []) {
      const watchedAt = toDate(watch.watchedAt);
      if (!watchedAt) continue;
      const movie = mediaByKey.get(`movie:${watch.tmdbMovieId}`);
      list.push({
        id: watch.id,
        kind: "movie",
        tmdbId: watch.tmdbMovieId,
        title: movie?.title || `Movie ${watch.tmdbMovieId}`,
        posterPath: movie?.posterPath || null,
        subtitle: "Movie",
        watchedAt,
        runtime: 0,
      });
    }

    list.sort((a, b) => b.watchedAt.getTime() - a.watchedAt.getTime());
    return { entries: list.slice(0, limit), total: list.length };
  }, [episodeWatches, movieWatches, media, episodeQueries, showIds, limit]);

  const groups = useMemo<HistoryGroup[]>(() => {
    const map = new Map<string, HistoryEntry[]>();
    for (const entry of entries) {
      const label = relativeDayLabel(entry.watchedAt);
      const bucket = map.get(label);
      if (bucket) bucket.push(entry);
      else map.set(label, [entry]);
    }
    return Array.from(map, ([label, groupEntries]) => ({ label, entries: groupEntries }));
  }, [entries]);

  return {
    entries,
    groups,
    total,
    hasMore: total > entries.length,
    isLoading: epLoading || mvLoading,
  };
}
