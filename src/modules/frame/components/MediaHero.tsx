import type { ReactNode } from "react";
import { backdropUrl, posterUrl } from "@/modules/frame/services/tmdb/images";
import { RatingBadge } from "./RatingBadge";
import { SmartImage } from "./SmartImage";

/**
 * Shared hero for movie and show detail: large backdrop, heavy scrim, poster
 * overlapping the bottom edge, then the title block.
 */
export function MediaHero({
  title,
  backdropPath,
  posterPath,
  meta,
  genres,
  score,
  children,
}: {
  title: string;
  backdropPath: string | null;
  posterPath: string | null;
  meta: string;
  genres: string;
  score: number;
  children?: ReactNode;
}) {
  return (
    <header className="relative">
      {backdropPath && (
        <div className="relative">
          <SmartImage
            src={backdropUrl(backdropPath, "w780")}
            alt={title}
            rounded="rounded-none"
            eager
            className="detail-hero-art aspect-[16/10] w-full"
            imgClassName="object-center"
          />
          <div className="scrim-bottom absolute inset-0" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/55 to-transparent" />
        </div>
      )}

      <div
        className={
          backdropPath
            ? "-mt-16 flex gap-4 px-screen"
            : "flex items-center gap-4 px-screen pt-[calc(4.5rem+var(--safe-top))]"
        }
      >
        {posterPath && (
          <SmartImage
            src={posterUrl(posterPath, "w342")}
            alt={title}
            eager
            className="h-[156px] w-[104px] shrink-0 shadow-[var(--shadow-card)] ring-1 ring-white/10"
          />
        )}

        <div className={backdropPath ? "min-w-0 flex-1 pt-16" : "min-w-0 flex-1"}>
          <h1 className="text-[22px] font-bold leading-[1.15] tracking-[-0.02em] text-ink">
            {title}
          </h1>
          <p className="mt-1 text-[13px] text-ink-dim">{meta}</p>
          {genres && <p className="mt-0.5 text-[12px] text-ink-mute">{genres}</p>}
          <div className="mt-2">
            <RatingBadge score={score} label="TMDB" />
          </div>
        </div>
      </div>

      {children}
    </header>
  );
}
