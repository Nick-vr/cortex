import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import type { EpisodeProgress } from "@/modules/frame/features/episodes/progress";
import { episodeCode } from "@/modules/frame/lib/utils";
import { backdropUrl } from "@/modules/frame/services/tmdb/images";
import { ProgressBar } from "./ProgressBar";
import { SmartImage } from "./SmartImage";

/**
 * The single most important element on Home: what I am watching and the exact
 * episode to play next, on top of a full-bleed backdrop.
 */
export function ContinueWatchingHero({
  showId,
  title,
  backdropPath,
  progress,
}: {
  showId: number;
  title: string;
  backdropPath: string | null;
  progress: EpisodeProgress;
}) {
  const next = progress.next;

  return (
    <Link
      to="/frame/show/$showId"
      params={{ showId: String(showId) }}
      search={next ? { season: next.seasonNumber } : undefined}
      className="press relative block overflow-hidden rounded-[20px] shadow-[var(--shadow-card)] ring-1 ring-white/[0.07]"
    >
      <SmartImage
        src={backdropUrl(backdropPath, "w780")}
        alt={title}
        rounded="rounded-none"
        eager
        className="aspect-[16/10] w-full"
      />

      <div className="scrim-hero absolute inset-0" />

      <div className="absolute inset-x-0 bottom-0 p-4">
        <h3 className="text-[20px] font-bold leading-tight tracking-[-0.02em] text-ink drop-shadow">
          {title}
        </h3>

        {next && (
          <p className="mt-1 text-[13px] font-medium text-ink-dim">
            <span className="text-accent-hi">
              {episodeCode(next.seasonNumber, next.episodeNumber)}
            </span>
            {next.name ? ` • ${next.name}` : ""}
          </p>
        )}

        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1">
            <ProgressBar value={progress.ratio} />
            <p className="mt-1.5 text-[11px] font-medium text-ink-mute">
              {progress.watchedAired}/{progress.totalAired} episodes
              {progress.remaining > 0 ? ` • ${progress.remaining} left` : ""}
            </p>
          </div>

          <span className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-2.5 text-[12px] font-bold uppercase tracking-wide text-white shadow-[0_6px_20px_-6px_rgba(118,87,255,0.9)]">
            Next
            <Play size={13} className="fill-white" />
          </span>
        </div>
      </div>
    </Link>
  );
}
