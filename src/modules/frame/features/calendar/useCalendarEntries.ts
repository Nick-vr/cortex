import { useCallback, useMemo } from "react";
import {
  useEpisodeWatches,
  useMediaLibrary,
  useMovieWatches,
} from "@/modules/frame/hooks/useLibrary";
import { useManyMovieDetails, useManyShowEpisodes } from "@/modules/frame/hooks/useTmdb";
import { buildCalendarEntries, calendarBounds } from "./calendar";

export function useCalendarEntries() {
  const mediaQuery = useMediaLibrary();
  const episodeWatchesQuery = useEpisodeWatches();
  const movieWatchesQuery = useMovieWatches();

  const included = useMemo(
    () => (mediaQuery.data ?? []).filter((item) => item.status !== "dropped"),
    [mediaQuery.data],
  );
  const showIds = useMemo(
    () => included.filter((item) => item.mediaType === "tv").map((item) => item.tmdbId),
    [included],
  );
  const movieIds = useMemo(
    () => included.filter((item) => item.mediaType === "movie").map((item) => item.tmdbId),
    [included],
  );
  const showQueries = useManyShowEpisodes(showIds);
  const movieQueries = useManyMovieDetails(movieIds);

  const entries = useMemo(
    () =>
      buildCalendarEntries({
        media: mediaQuery.data ?? [],
        shows: new Map(showIds.map((id, index) => [id, showQueries[index]?.data])),
        movies: new Map(movieIds.map((id, index) => [id, movieQueries[index]?.data])),
        episodeWatches: episodeWatchesQuery.data ?? [],
        movieWatches: movieWatchesQuery.data ?? [],
      }),

    [
      mediaQuery.data,
      episodeWatchesQuery.data,
      movieWatchesQuery.data,
      showIds,
      movieIds,
      showQueries,
      movieQueries,
    ],
  );

  const refetch = useCallback(() => {
    void Promise.all([
      mediaQuery.refetch(),
      episodeWatchesQuery.refetch(),
      movieWatchesQuery.refetch(),
      ...showQueries.map((query) => query.refetch()),
      ...movieQueries.map((query) => query.refetch()),
    ]);
  }, [mediaQuery, episodeWatchesQuery, movieWatchesQuery, showQueries, movieQueries]);

  return {
    entries,
    ...calendarBounds(entries),
    isLoading:
      mediaQuery.isLoading ||
      episodeWatchesQuery.isLoading ||
      movieWatchesQuery.isLoading ||
      showQueries.some((query) => query.isLoading) ||
      movieQueries.some((query) => query.isLoading),
    isError:
      mediaQuery.isError ||
      episodeWatchesQuery.isError ||
      movieWatchesQuery.isError ||
      showQueries.some((query) => query.isError) ||
      movieQueries.some((query) => query.isError),
    refetch,
  };
}
