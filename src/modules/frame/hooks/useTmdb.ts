import { useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { isConfigured } from "@/core/pocketbase/client";
import { queryKeys } from "@/modules/frame/lib/queryClient";
import { type DiscoverParams, tmdb } from "@/modules/frame/services/tmdb/api";
import type { MediaType } from "@/modules/frame/types";

const HOUR = 60 * 60 * 1000;

export function useSearch(query: string, type: "multi" | MediaType = "multi") {
  const q = query.trim();
  return useQuery({
    queryKey: queryKeys.search(q.toLowerCase(), type),
    queryFn: () => tmdb.search(q, type),
    enabled: isConfigured() && q.length > 1,
    staleTime: HOUR,
  });
}

export function useInfiniteSearch(query: string, type: "multi" | MediaType = "multi") {
  const q = query.trim();
  return useInfiniteQuery({
    queryKey: ["frame", "tmdb-search-pages", type, q.toLowerCase()] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => tmdb.search(q, type, pageParam),
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    enabled: isConfigured() && q.length > 1,
    staleTime: HOUR,
  });
}

export function useTrending(scope: "all" | MediaType = "all", window: "day" | "week" = "week") {
  return useQuery({
    queryKey: queryKeys.trending(scope, window),
    queryFn: () => tmdb.trending(scope, window),
    enabled: isConfigured(),
    staleTime: 6 * HOUR,
  });
}

export function useMediaList(kind: string, type: MediaType) {
  return useQuery({
    queryKey: queryKeys.list(kind, type),
    queryFn: () => tmdb.list(kind, type),
    enabled: isConfigured(),
    staleTime: 6 * HOUR,
  });
}

export function useDiscover(params: DiscoverParams, enabled = true) {
  return useQuery({
    queryKey: queryKeys.discover(params),
    queryFn: () => tmdb.discover(params),
    enabled: enabled && isConfigured(),
    staleTime: 6 * HOUR,
  });
}

export function useInfiniteDiscover(params: Omit<DiscoverParams, "page">, enabled = true) {
  return useInfiniteQuery({
    queryKey: ["frame", "tmdb-discover-pages", params] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => tmdb.discover({ ...params, page: pageParam }),
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    enabled: enabled && isConfigured(),
    staleTime: 6 * HOUR,
  });
}

export function useShowDetail(id: number) {
  return useQuery({
    queryKey: queryKeys.showDetail(id),
    queryFn: () => tmdb.show(id),
    enabled: isConfigured() && id > 0,
    staleTime: 24 * HOUR,
  });
}

export function useMovieDetail(id: number) {
  return useQuery({
    queryKey: queryKeys.movieDetail(id),
    queryFn: () => tmdb.movie(id),
    enabled: isConfigured() && id > 0,
    staleTime: 24 * HOUR,
  });
}

/** Movie details for a whole set of tracked films (calendar, stats). */
export function useManyMovieDetails(movieIds: number[]) {
  return useQueries({
    queries: movieIds.map((id) => ({
      queryKey: queryKeys.movieDetail(id),
      queryFn: () => tmdb.movie(id),
      enabled: isConfigured() && id > 0,
      staleTime: 24 * HOUR,
    })),
  });
}

/** Flat episode list -- the input to every progress calculation. */
export function useShowEpisodes(showId: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.showEpisodes(showId),
    queryFn: () => tmdb.episodes(showId),
    enabled: enabled && isConfigured() && showId > 0,
    staleTime: 12 * HOUR,
  });
}

/** Episode lists for a whole set of shows (library, home, calendar). */
export function useManyShowEpisodes(showIds: number[]) {
  return useQueries({
    queries: showIds.map((id) => ({
      queryKey: queryKeys.showEpisodes(id),
      queryFn: () => tmdb.episodes(id),
      enabled: isConfigured() && id > 0,
      staleTime: 12 * HOUR,
    })),
  });
}

export function useGenres(type: MediaType) {
  return useQuery({
    queryKey: queryKeys.genres(type),
    queryFn: () => tmdb.genres(type),
    enabled: isConfigured(),
    staleTime: 30 * 24 * HOUR,
  });
}

export function useProviders(type: MediaType, country?: string) {
  return useQuery({
    queryKey: queryKeys.providers(type, country),
    queryFn: () => tmdb.providers(type, country),
    enabled: isConfigured(),
    staleTime: 30 * 24 * HOUR,
  });
}
