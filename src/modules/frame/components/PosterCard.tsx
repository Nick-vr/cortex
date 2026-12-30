import { Link } from "@tanstack/react-router";
import { cn } from "@/modules/frame/lib/utils";
import { posterUrl } from "@/modules/frame/services/tmdb/images";
import type { MediaSummary, MediaType } from "@/modules/frame/types";
import { SmartImage } from "./SmartImage";

const TYPE_LABEL: Record<MediaType, string> = { movie: "Movie", tv: "TV Series" };

/**
 * Tall cinematic poster tile used by every carousel and grid.
 * Supporting text stays to two compact lines so rows scan quickly.
 */
export function PosterCard({
  item,
  width = "w-[124px]",
  showType = true,
  subtitle,
}: {
  item: MediaSummary;
  width?: string;
  showType?: boolean;
  subtitle?: string;
}) {
  return (
    <Link
      to={item.mediaType === "movie" ? "/frame/movie/$movieId" : "/frame/show/$showId"}
      params={
        item.mediaType === "movie" ? { movieId: String(item.id) } : { showId: String(item.id) }
      }
      className={cn("press block shrink-0 snap-start", width)}
    >
      <SmartImage
        src={posterUrl(item.posterPath, "w342")}
        alt={item.title}
        className="aspect-[2/3] w-full shadow-[var(--shadow-card)] ring-1 ring-white/[0.06]"
      />
      <p className="mt-2 line-clamp-1 text-[13px] font-medium leading-tight text-ink">
        {item.title}
      </p>
      {(showType || subtitle) && (
        <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-mute">
          {subtitle ?? `${TYPE_LABEL[item.mediaType]}${item.year ? ` • ${item.year}` : ""}`}
        </p>
      )}
    </Link>
  );
}
