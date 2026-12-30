import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { isConfigured } from "@/core/pocketbase/client";
import { useMediaLibrary } from "@/modules/frame/hooks/useLibrary";
import { queryKeys } from "@/modules/frame/lib/queryClient";
import { tmdb } from "@/modules/frame/services/tmdb/api";
import type { MediaSummary } from "@/modules/frame/types";

export interface RecommendationRow {
  key: string;
  title: string;
  items: MediaSummary[];
}

const SEED_LIMIT = 4;

/**
 * Recommendations grounded in what I actually watch: TMDB's own
 * recommendations and similar titles for my most recent tracked titles.
 */
export function useRecommendations() {
  const { data: media } = useMediaLibrary();

  const seeds = useMemo(
    () =>
      (media ?? [])
        .filter((m) => m.status === "watching" || m.status === "completed")
        .slice(0, SEED_LIMIT),
    [media],
  );

  const detailQueries = useQueries({
    queries: seeds.map((seed) => ({
      queryKey:
        seed.mediaType === "tv"
          ? queryKeys.showDetail(seed.tmdbId)
          : queryKeys.movieDetail(seed.tmdbId),
      queryFn: () => (seed.mediaType === "tv" ? tmdb.show(seed.tmdbId) : tmdb.movie(seed.tmdbId)),
      enabled: isConfigured(),
      staleTime: 24 * 60 * 60 * 1000,
    })),
  });

  const rows = useMemo<RecommendationRow[]>(() => {
    const seen = new Set<string>();
    const trackedKeys = new Set((media ?? []).map((m) => `${m.mediaType}:${m.tmdbId}`));
    const result: RecommendationRow[] = [];

    seeds.forEach((seed, index) => {
      const detail = detailQueries[index]?.data;
      if (!detail) return;

      const pool = [...(detail.recommendations ?? []), ...(detail.similar ?? [])].filter((item) => {
        const key = `${item.mediaType}:${item.id}`;
        if (seen.has(key) || trackedKeys.has(key)) return false;
        seen.add(key);
        return true;
      });

      if (pool.length < 4) return;

      result.push({
        key: `${seed.mediaType}:${seed.tmdbId}`,
        title: `More like ${detail.title}`,
        items: pool.slice(0, 16),
      });
    });

    return result.slice(0, 3);
  }, [seeds, detailQueries, media]);

  return { rows };
}
