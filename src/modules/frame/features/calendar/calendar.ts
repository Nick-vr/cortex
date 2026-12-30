import { addDays, dateKey, startOfDay, toDate } from "@/modules/frame/lib/utils";
import type {
  EpisodeWatchRecord,
  MediaRecord,
  MovieDetail,
  MovieWatchRecord,
  ShowEpisodes,
} from "@/modules/frame/types";

interface CalendarEntryBase {
  id: string;
  date: Date;
  title: string;
  overview: string;
  artworkPath: string | null;
  posterPath: string | null;
  runtime: number;
  watched: boolean;
}

export interface CalendarEpisodeEntry extends CalendarEntryBase {
  kind: "episode";
  showId: number;
  seasonNumber: number;
  episodeNumber: number;
  episodeName: string;
}

export interface CalendarMovieEntry extends CalendarEntryBase {
  kind: "movie";
  movieId: number;
}

export type CalendarEntry = CalendarEpisodeEntry | CalendarMovieEntry;

export interface CalendarSources {
  media: MediaRecord[];
  shows: Map<number, ShowEpisodes | undefined>;
  movies: Map<number, MovieDetail | undefined>;
  episodeWatches: EpisodeWatchRecord[];
  movieWatches: MovieWatchRecord[];
}

function episodeWatchKey(showId: number, season: number, episode: number) {
  return `${showId}:${season}:${episode}`;
}

/** Merge release metadata and personal watches into one air/release-date timeline. */
export function buildCalendarEntries(sources: CalendarSources): CalendarEntry[] {
  const tracked = sources.media.filter((item) => item.status !== "dropped");
  const watchedEpisodes = new Set(
    sources.episodeWatches.map((watch) =>
      episodeWatchKey(watch.tmdbShowId, watch.seasonNumber, watch.episodeNumber),
    ),
  );
  const watchedMovies = new Set(sources.movieWatches.map((watch) => watch.tmdbMovieId));
  const entries: CalendarEntry[] = [];

  for (const media of tracked) {
    if (media.mediaType === "tv") {
      const show = sources.shows.get(media.tmdbId);
      if (!show) continue;

      for (const episode of show.episodes) {
        const parsedDate = toDate(episode.airDate);
        if (!parsedDate) continue;

        entries.push({
          id: `episode:${media.tmdbId}:${episode.seasonNumber}:${episode.episodeNumber}`,
          kind: "episode",
          date: startOfDay(parsedDate),
          title: media.title || show.title,
          overview: episode.overview,
          artworkPath: episode.stillPath,
          posterPath: media.posterPath || show.posterPath,
          runtime: episode.runtime || show.episodeRunTime || 0,
          watched: watchedEpisodes.has(
            episodeWatchKey(media.tmdbId, episode.seasonNumber, episode.episodeNumber),
          ),
          showId: media.tmdbId,
          seasonNumber: episode.seasonNumber,
          episodeNumber: episode.episodeNumber,
          episodeName: episode.name,
        });
      }
      continue;
    }

    const movie = sources.movies.get(media.tmdbId);
    const parsedDate = toDate(movie?.releaseDate);
    if (!movie || !parsedDate) continue;

    entries.push({
      id: `movie:${media.tmdbId}`,
      kind: "movie",
      date: startOfDay(parsedDate),
      title: media.title || movie.title,
      overview: movie.overview,
      artworkPath: movie.backdropPath,
      posterPath: media.posterPath || movie.posterPath,
      runtime: movie.runtime || 0,
      watched: watchedMovies.has(media.tmdbId),
      movieId: media.tmdbId,
    });
  }

  return entries.sort((a, b) => {
    const dateDiff = a.date.getTime() - b.date.getTime();
    if (dateDiff) return dateDiff;
    const titleDiff = a.title.localeCompare(b.title, "en", { sensitivity: "base" });
    if (titleDiff) return titleDiff;
    if (a.kind === "episode" && b.kind === "episode") {
      return a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber;
    }
    return a.kind === "episode" ? -1 : 1;
  });
}

export function startOfMonth(date: Date): Date {
  const result = startOfDay(date);
  result.setDate(1);
  return result;
}

export function addMonths(date: Date, amount: number): Date {
  const result = startOfMonth(date);
  result.setMonth(result.getMonth() + amount);
  return result;
}

export function monthKey(date: Date): string {
  return dateKey(startOfMonth(date)).slice(0, 7);
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

/** Fixed six-week, Monday-first month grid including adjacent-month days. */
export function monthGrid(date: Date): Date[] {
  const first = startOfMonth(date);
  const mondayOffset = (first.getDay() + 6) % 7;
  const gridStart = addDays(first, -mondayOffset);
  return Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
}

export function calendarBounds(entries: CalendarEntry[], today = new Date()) {
  const current = startOfMonth(today);
  if (entries.length === 0) return { minMonth: current, maxMonth: current };
  const first = startOfMonth(entries[0].date);
  const last = startOfMonth(entries[entries.length - 1].date);
  return {
    minMonth: new Date(Math.min(first.getTime(), current.getTime())),
    maxMonth: new Date(Math.max(last.getTime(), current.getTime())),
  };
}

export function entriesInMonth(entries: CalendarEntry[], month: Date) {
  return entries.filter((entry) => isSameMonth(entry.date, month));
}

export function preferredDateForMonth(
  month: Date,
  entries: CalendarEntry[],
  today = new Date(),
): Date {
  if (isSameMonth(month, today)) return startOfDay(today);
  return entries.find((entry) => isSameMonth(entry.date, month))?.date ?? startOfMonth(month);
}

export function adjacentReleaseDate(
  entries: CalendarEntry[],
  selected: Date,
  direction: "previous" | "next",
): Date | null {
  const selectedTime = startOfDay(selected).getTime();
  if (direction === "next") {
    return entries.find((entry) => entry.date.getTime() > selectedTime)?.date ?? null;
  }

  for (let index = entries.length - 1; index >= 0; index--) {
    if (entries[index].date.getTime() < selectedTime) return entries[index].date;
  }
  return null;
}
