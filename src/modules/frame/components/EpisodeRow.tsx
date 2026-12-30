import { Check, Play } from "lucide-react";
import { cn, formatDate, formatRuntime } from "@/modules/frame/lib/utils";
import { stillUrl } from "@/modules/frame/services/tmdb/images";
import type { FlatEpisode } from "@/modules/frame/types";
import { SmartImage } from "./SmartImage";

/**
 * One episode.
 *
 * `isNext` gives the row the purple treatment: tinted surface, thin accent
 * border, glow and the episode description -- so the answer to "what do I watch
 * next" is visible without reading anything.
 */
export function EpisodeRow({
  episode,
  watched,
  isNext,
  aired,
  onToggle,
  onSelect,
}: {
  episode: FlatEpisode;
  watched: boolean;
  isNext: boolean;
  aired: boolean;
  onToggle: () => void;
  onSelect?: () => void;
}) {
  return (
    <div
      className={cn(
        "mx-4 mb-2 flex items-start gap-2 rounded-[16px] p-2.5 transition-all duration-200 ease-[cubic-bezier(0.22,0.61,0.36,1)]",
        isNext
          ? "glow-accent bg-accent-soft ring-1 ring-[color:var(--color-accent-line)]"
          : "bg-card/60",
        !aired && !watched && "opacity-65",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-start gap-3 text-left"
      >
        <span
          className={cn(
            "w-5 shrink-0 pt-6 text-center text-[13px] font-bold tabular-nums",
            isNext ? "text-accent-hi" : "text-ink-mute",
          )}
        >
          {episode.episodeNumber}
        </span>

        <SmartImage
          src={stillUrl(episode.stillPath, "w300")}
          alt={episode.name}
          rounded="rounded-[10px]"
          className="h-[58px] w-[100px] shrink-0"
        />

        <div className="min-w-0 flex-1 py-0.5">
          <div className="flex items-start gap-2">
            {isNext && <Play size={13} className="mt-1 shrink-0 fill-accent-hi text-accent-hi" />}
            <p
              className={cn(
                "line-clamp-2 flex-1 text-[13.5px] font-semibold leading-tight",
                watched ? "text-ink-dim" : "text-ink",
              )}
            >
              {episode.name}
            </p>
          </div>

          <p className="mt-1 text-[11px] text-ink-mute">
            {aired
              ? [formatRuntime(episode.runtime), formatDate(episode.airDate)]
                  .filter(Boolean)
                  .join(" • ")
              : `Airs ${formatDate(episode.airDate) || "soon"}`}
          </p>

          {isNext && episode.overview && (
            <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-ink-dim">
              {episode.overview}
            </p>
          )}
        </div>
      </button>

      <button
        type="button"
        onClick={onToggle}
        disabled={!aired && !watched}
        aria-label={
          !aired && !watched ? "Not yet aired" : watched ? "Mark as unwatched" : "Mark as watched"
        }
        aria-pressed={watched}
        className="press flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-35"
      >
        <span
          className={cn(
            "flex h-[26px] w-[26px] items-center justify-center rounded-full border transition-all duration-200",
            watched
              ? "border-accent bg-accent text-white"
              : "border-white/25 bg-transparent text-transparent",
          )}
          style={watched ? { animation: "wd-pop 220ms cubic-bezier(0.22,0.61,0.36,1)" } : undefined}
        >
          <Check size={15} strokeWidth={3} />
        </span>
      </button>
    </div>
  );
}
