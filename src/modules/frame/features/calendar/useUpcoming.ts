import { useMemo } from "react";
import type { UpcomingItem } from "@/modules/frame/components/UpcomingEpisode";
import { useEpisodeWatches, useMediaLibrary } from "@/modules/frame/hooks/useLibrary";
import { useManyShowEpisodes } from "@/modules/frame/hooks/useTmdb";
import { addDays, startOfDay, toDate } from "@/modules/frame/lib/utils";

/**
 * Upcoming unwatched regular episodes of shows in my library. Dropped and
 * completed shows, specials, and episodes already watched today are excluded.
 */
export function useUpcoming(days = 14) {
  const { data: media, isLoading } = useMediaLibrary();
  const { data: watches } = useEpisodeWatches();

  const shows = useMemo(
    () =>
      (media ?? []).filter(
        (m) => m.mediaType === "tv" && m.status !== "dropped" && m.status !== "completed",
      ),
    [media],
  );

  const episodeQueries = useManyShowEpisodes(shows.map((s) => s.tmdbId));

  const items = useMemo<UpcomingItem[]>(() => {
    const from = startOfDay(new Date());
    const until = addDays(from, days);
    const watchedSet = new Set(
      (watches ?? []).map((w) => `${w.tmdbShowId}:${w.seasonNumber}:${w.episodeNumber}`),
    );
    const result: UpcomingItem[] = [];

    shows.forEach((show, index) => {
      const data = episodeQueries[index]?.data;
      if (!data) return;

      for (const episode of data.episodes) {
        if (episode.seasonNumber <= 0) continue; // skip specials
        if (watchedSet.has(`${show.tmdbId}:${episode.seasonNumber}:${episode.episodeNumber}`)) {
          continue;
        }
        const airDate = toDate(episode.airDate);
        if (!airDate) continue;
        if (airDate < from || airDate > until) continue;

        result.push({
          showId: show.tmdbId,
          showTitle: show.title || data.title,
          posterPath: show.posterPath || data.posterPath,
          stillPath: episode.stillPath,
          seasonNumber: episode.seasonNumber,
          episodeNumber: episode.episodeNumber,
          episodeName: episode.name,
          airDate,
        });
      }
    });

    return result.sort(
      (a, b) =>
        a.airDate.getTime() - b.airDate.getTime() ||
        a.seasonNumber - b.seasonNumber ||
        a.episodeNumber - b.episodeNumber,
    );
  }, [shows, watches, episodeQueries, days]);

  return {
    items,
    isLoading: isLoading || episodeQueries.some((q) => q.isLoading),
  };
}
