import { Link } from "@tanstack/react-router";
import { episodeCode, shortMonth } from "@/modules/frame/lib/utils";
import { posterUrl, stillUrl } from "@/modules/frame/services/tmdb/images";
import { SmartImage } from "./SmartImage";

export interface UpcomingItem {
  showId: number;
  showTitle: string;
  posterPath: string | null;
  stillPath: string | null;
  seasonNumber: number;
  episodeNumber: number;
  episodeName: string;
  airDate: Date;
}

/** Compact date-first card for the Upcoming rail on Home. */
export function UpcomingEpisode({ item }: { item: UpcomingItem }) {
  return (
    <Link
      to="/frame/show/$showId"
      params={{ showId: String(item.showId) }}
      search={{ season: item.seasonNumber }}
      className="press w-[132px] shrink-0 snap-start overflow-hidden rounded-[16px] bg-card ring-1 ring-line"
    >
      <div className="flex items-center justify-center gap-1 bg-accent-soft py-1.5">
        <span className="text-[10px] font-bold tracking-widest text-accent-hi">
          {shortMonth(item.airDate)}
        </span>
        <span className="text-[13px] font-bold leading-none text-ink">
          {item.airDate.getDate()}
        </span>
      </div>

      <SmartImage
        src={stillUrl(item.stillPath, "w300") ?? posterUrl(item.posterPath, "w185")}
        alt={item.showTitle}
        rounded="rounded-none"
        className="aspect-[16/9] w-full"
      />

      <div className="p-2">
        <p className="line-clamp-1 text-[12px] font-semibold text-ink">{item.showTitle}</p>
        <p className="mt-0.5 text-[11px] text-ink-mute">
          {episodeCode(item.seasonNumber, item.episodeNumber)}
        </p>
      </div>
    </Link>
  );
}
