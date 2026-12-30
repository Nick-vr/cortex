import { Link } from "@tanstack/react-router";
import type { EpisodeProgress } from "@/modules/frame/features/episodes/progress";
import { cn, episodeCode } from "@/modules/frame/lib/utils";
import { posterUrl } from "@/modules/frame/services/tmdb/images";
import type { MediaRecord } from "@/modules/frame/types";
import { ProgressBar } from "./ProgressBar";
import { SmartImage } from "./SmartImage";

/** A tracked show or movie with its progress, the backbone of the Library screen. */
export function LibraryItem({
  media,
  progress,
  subtitleOverride,
  showStatusBadge = false,
}: {
  media: MediaRecord;
  progress?: EpisodeProgress;
  subtitleOverride?: string;
  showStatusBadge?: boolean;
}) {
  const next = progress?.next;

  const subtitle =
    subtitleOverride ??
    (next
      ? `${episodeCode(next.seasonNumber, next.episodeNumber)} • ${
          progress?.remaining
        } episode${progress?.remaining === 1 ? "" : "s"} left`
      : progress?.caughtUp
        ? "Caught up"
        : "");

  const statusBadge =
    showStatusBadge && (media.status === "paused" || media.status === "dropped")
      ? media.status
      : null;

  return (
    <Link
      to={media.mediaType === "movie" ? "/frame/movie/$movieId" : "/frame/show/$showId"}
      params={
        media.mediaType === "movie"
          ? { movieId: String(media.tmdbId) }
          : { showId: String(media.tmdbId) }
      }
      className="press flex items-center gap-3 px-4 py-2.5"
    >
      <SmartImage
        src={posterUrl(media.posterPath || null, "w185")}
        alt={media.title}
        rounded="rounded-[12px]"
        className="h-[96px] w-[64px] shrink-0 ring-1 ring-white/[0.06]"
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="line-clamp-1 min-w-0 flex-1 text-[15px] font-semibold text-ink">
            {media.title}
          </p>
          {statusBadge && (
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                statusBadge === "paused" ? "bg-warn/15 text-warn" : "bg-bad/15 text-bad",
              )}
            >
              {statusBadge}
            </span>
          )}
        </div>
        {subtitle && <p className="mt-0.5 text-[12px] text-ink-mute">{subtitle}</p>}

        {progress && progress.totalAired > 0 && (
          <div className="mt-2.5 flex items-center gap-2.5">
            <ProgressBar value={progress.ratio} className="flex-1" />
            <span className="w-9 shrink-0 text-right text-[11px] font-semibold tabular-nums text-accent-hi">
              {progress.percent}%
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
