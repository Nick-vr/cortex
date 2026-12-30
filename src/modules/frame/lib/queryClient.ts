import { queryClient } from "@/core/query/client";

export { queryClient };
export const queryKeys = {
  media: ["frame", "media"] as const,
  episodeWatches: ["frame", "episodeWatches"] as const,
  movieWatches: ["frame", "movieWatches"] as const,
  settings: ["frame", "settings"] as const,
  search: (q: string, type: string) => ["frame", "tmdb-search", type, q] as const,
  trending: (scope: string, window: string) => ["frame", "tmdb-trending", scope, window] as const,
  list: (kind: string, type: string) => ["frame", "tmdb-list", type, kind] as const,
  discover: (params: unknown) => ["frame", "tmdb-discover", params] as const,
  movieDetail: (id: number) => ["frame", "movie-detail", id] as const,
  showDetail: (id: number) => ["frame", "show-detail", id] as const,
  seasonDetail: (id: number, season: number) => ["frame", "season-detail", id, season] as const,
  showEpisodes: (id: number) => ["frame", "show-episodes", id] as const,
  genres: (type: string) => ["frame", "tmdb-genres", type] as const,
  providers: (type: string, country = "default") =>
    ["frame", "tmdb-providers", type, country] as const,
};

export function clearPersistedCache() {
  queryClient.removeQueries({
    predicate: (q) =>
      q.queryKey[0] === "frame" &&
      !["media", "movieWatches", "episodeWatches", "settings"].includes(String(q.queryKey[1])),
  });
}
