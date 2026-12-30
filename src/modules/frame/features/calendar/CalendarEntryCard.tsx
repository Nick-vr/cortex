import { Link } from "@tanstack/react-router";
import { Check, Clock3, Film, Tv } from "lucide-react";
import { SmartImage } from "@/modules/frame/components/SmartImage";
import { cn, episodeCode, formatRuntime, startOfDay } from "@/modules/frame/lib/utils";
import { backdropUrl, posterUrl, stillUrl } from "@/modules/frame/services/tmdb/images";
import type { CalendarEntry } from "./calendar";

function releaseStatus(entry: CalendarEntry) {
  if (entry.watched) return { label: "Watched", tone: "watched" as const };
  const entryTime = startOfDay(entry.date).getTime();
  const todayTime = startOfDay(new Date()).getTime();
  if (entryTime < todayTime) return { label: "Unwatched", tone: "unwatched" as const };
  if (entryTime === todayTime) return { label: "Today", tone: "today" as const };
  return { label: "Upcoming", tone: "upcoming" as const };
}

export function CalendarEntryCard({ entry }: { entry: CalendarEntry }) {
  const card = <CardContent entry={entry} />;

  if (entry.kind === "episode") {
    return (
      <Link
        to="/frame/show/$showId"
        params={{ showId: String(entry.showId) }}
        search={{ season: entry.seasonNumber }}
        className="press mx-4 mb-3 block overflow-hidden rounded-[20px] bg-card ring-1 ring-line shadow-card"
      >
        {card}
      </Link>
    );
  }

  return (
    <Link
      to="/frame/movie/$movieId"
      params={{ movieId: String(entry.movieId) }}
      className="press mx-4 mb-3 block overflow-hidden rounded-[20px] bg-card ring-1 ring-line shadow-card"
    >
      {card}
    </Link>
  );
}

function CardContent({ entry }: { entry: CalendarEntry }) {
  const status = releaseStatus(entry);
  const artwork =
    entry.kind === "episode"
      ? (stillUrl(entry.artworkPath, "w300") ?? posterUrl(entry.posterPath, "w342"))
      : (backdropUrl(entry.artworkPath, "w780") ?? posterUrl(entry.posterPath, "w342"));
  const subtitle =
    entry.kind === "episode"
      ? `${episodeCode(entry.seasonNumber, entry.episodeNumber)}${
          entry.episodeName ? ` · ${entry.episodeName}` : ""
        }`
      : "Feature film";

  return (
    <>
      <div className="relative aspect-[16/8]">
        <SmartImage
          src={artwork}
          alt={entry.title}
          rounded="rounded-none"
          className="absolute inset-0 h-full w-full"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/15" />

        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3">
          <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider text-white backdrop-blur-md">
            {entry.kind === "episode" ? <Tv size={11} /> : <Film size={11} />}
            {entry.kind === "episode" ? "Episode" : "Movie"}
          </span>
          <span
            className={cn(
              "flex items-center gap-1 rounded-full px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider backdrop-blur-md",
              status.tone === "watched" && "bg-good/20 text-good ring-1 ring-good/35",
              status.tone === "unwatched" && "bg-black/55 text-ink-dim ring-1 ring-white/10",
              status.tone === "today" && "bg-accent text-white",
              status.tone === "upcoming" &&
                "bg-accent-soft text-accent-hi ring-1 ring-[color:var(--color-accent-line)]",
            )}
          >
            {status.tone === "watched" && <Check size={11} strokeWidth={3} />}
            {status.label}
          </span>
        </div>

        <div className="absolute inset-x-0 bottom-0 p-3.5">
          <h3 className="line-clamp-2 text-[18px] font-bold leading-tight tracking-[-0.02em] text-white">
            {entry.title}
          </h3>
          <p className="mt-1 line-clamp-1 text-[12px] font-medium text-white/75">{subtitle}</p>
        </div>
      </div>

      <div className="p-3.5">
        {entry.runtime > 0 && (
          <span className="flex items-center gap-1 text-[11px] text-ink-mute">
            <Clock3 size={12} />
            {formatRuntime(entry.runtime)}
          </span>
        )}
        {entry.overview ? (
          <p className="mt-2 line-clamp-3 text-[12.5px] leading-relaxed text-ink-dim">
            {entry.overview}
          </p>
        ) : (
          <p className="mt-2 text-[12px] italic text-ink-mute">No synopsis available.</p>
        )}
      </div>
    </>
  );
}
