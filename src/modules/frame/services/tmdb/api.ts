import { apiFetch } from "@/core/pocketbase/client";
import type {
  Genre,
  MediaSummary,
  MediaType,
  MovieDetail,
  Paged,
  Provider,
  SeasonDetail,
  ShowDetail,
  ShowEpisodes,
} from "@/modules/frame/types";

/** Every TMDB call goes through the PocketBase proxy; the key stays server-side. */

function qs(params: Record<string, string | number | undefined | null>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export interface DiscoverParams {
  type: MediaType;
  page?: number;
  genre?: number | string;
  year?: number | string;
  minRating?: number | string;
  provider?: number | string;
  sort?: string;
}

export const tmdb = {
  search(q: string, type: "multi" | MediaType = "multi", page = 1) {
    return apiFetch<Paged<MediaSummary>>(`/api/tmdb/search${qs({ q, type, page })}`);
  },

  trending(scope: "all" | MediaType = "all", window: "day" | "week" = "week") {
    return apiFetch<Paged<MediaSummary>>(`/api/tmdb/trending${qs({ type: scope, window })}`);
  },

  list(kind: string, type: MediaType, page = 1) {
    return apiFetch<Paged<MediaSummary>>(`/api/tmdb/list/${kind}${qs({ type, page })}`);
  },

  discover(params: DiscoverParams) {
    return apiFetch<Paged<MediaSummary>>(`/api/tmdb/discover${qs({ ...params })}`);
  },

  movie(id: number) {
    return apiFetch<MovieDetail>(`/api/tmdb/movie/${id}`);
  },

  show(id: number) {
    return apiFetch<ShowDetail>(`/api/tmdb/tv/${id}`);
  },

  season(showId: number, season: number) {
    return apiFetch<SeasonDetail>(`/api/tmdb/tv/${showId}/season/${season}`);
  },

  /** Flat, air-ordered episode list -- the basis for all progress maths. */
  episodes(showId: number) {
    return apiFetch<ShowEpisodes>(`/api/tmdb/tv/${showId}/episodes`, {
      timeoutMs: 45_000,
    });
  },

  genres(type: MediaType) {
    return apiFetch<{ items: Genre[] }>(`/api/tmdb/genres${qs({ type })}`);
  },

  providers(type: MediaType, country?: string) {
    return apiFetch<{ country: string; items: Provider[] }>(
      `/api/tmdb/providers${qs({ type, country })}`,
    );
  },
};
