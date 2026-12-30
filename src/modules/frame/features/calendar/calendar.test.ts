import { describe, expect, it } from "vitest";
import type {
  EpisodeWatchRecord,
  MediaRecord,
  MovieDetail,
  MovieWatchRecord,
  ShowEpisodes,
} from "@/modules/frame/types";
import {
  adjacentReleaseDate,
  buildCalendarEntries,
  calendarBounds,
  monthGrid,
  monthKey,
  preferredDateForMonth,
} from "./calendar";

function media(
  tmdbId: number,
  mediaType: "tv" | "movie",
  status: MediaRecord["status"],
  title: string,
): MediaRecord {
  return {
    id: String(tmdbId),
    tmdbId,
    mediaType,
    status,
    favourite: false,
    rating: null,
    title,
    posterPath: "",
    backdropPath: "",
    created: "",
    updated: "",
  };
}

function show(showId: number): ShowEpisodes {
  return {
    showId,
    title: "Fallback show",
    posterPath: "/show.jpg",
    backdropPath: null,
    status: "Ended",
    episodeRunTime: 48,
    episodes: [
      {
        seasonNumber: 1,
        episodeNumber: 2,
        name: "Second",
        overview: "Episode two",
        stillPath: "/second.jpg",
        airDate: "2024-02-05",
        runtime: 51,
      },
      {
        seasonNumber: 0,
        episodeNumber: 1,
        name: "Special",
        overview: "A special",
        stillPath: null,
        airDate: "2024-02-05",
        runtime: null,
      },
      {
        seasonNumber: 1,
        episodeNumber: 3,
        name: "Unknown date",
        overview: "",
        stillPath: null,
        airDate: null,
        runtime: null,
      },
    ],
  };
}

function movie(movieId: number): MovieDetail {
  return {
    id: movieId,
    mediaType: "movie",
    title: "Fallback movie",
    originalTitle: "",
    tagline: "",
    overview: "Movie overview",
    posterPath: "/movie.jpg",
    backdropPath: "/movie-bg.jpg",
    releaseDate: "2024-02-05",
    year: 2024,
    runtime: 102,
    status: "Released",
    voteAverage: 8,
    voteCount: 1,
    genres: [],
    certification: null,
    cast: [],
    providers: { country: "BE", link: null, flatrate: [], rent: [], buy: [] },
    recommendations: [],
    similar: [],
  };
}

function episodeWatch(showId: number, season: number, episode: number): EpisodeWatchRecord {
  return {
    id: `${showId}:${season}:${episode}`,
    tmdbShowId: showId,
    seasonNumber: season,
    episodeNumber: episode,
    watchedAt: "2024-02-06T12:00:00Z",
    created: "",
    updated: "",
  };
}

function movieWatch(movieId: number): MovieWatchRecord {
  return {
    id: String(movieId),
    tmdbMovieId: movieId,
    watchedAt: "2024-02-06T12:00:00Z",
    created: "",
    updated: "",
  };
}

describe("buildCalendarEntries", () => {
  it("merges episodes, specials and movies with watched state and runtime fallback", () => {
    const entries = buildCalendarEntries({
      media: [
        media(10, "tv", "completed", "Alpha Show"),
        media(20, "movie", "completed", "Beta Movie"),
      ],
      shows: new Map([[10, show(10)]]),
      movies: new Map([[20, movie(20)]]),
      episodeWatches: [episodeWatch(10, 1, 2)],
      movieWatches: [movieWatch(20)],
    });

    expect(entries).toHaveLength(3);
    expect(entries.map((entry) => entry.id)).toEqual([
      "episode:10:0:1",
      "episode:10:1:2",
      "movie:20",
    ]);
    expect(entries[0]).toMatchObject({ kind: "episode", runtime: 48, watched: false });
    expect(entries[1]).toMatchObject({ kind: "episode", runtime: 51, watched: true });
    expect(entries[2]).toMatchObject({ kind: "movie", runtime: 102, watched: true });
  });

  it("excludes dropped titles and entries without release dates", () => {
    const undatedMovie = { ...movie(30), id: 30, releaseDate: null };
    const entries = buildCalendarEntries({
      media: [
        media(10, "tv", "dropped", "Dropped Show"),
        media(30, "movie", "watchlist", "Undated Movie"),
      ],
      shows: new Map([[10, show(10)]]),
      movies: new Map([[30, undatedMovie]]),
      episodeWatches: [],
      movieWatches: [],
    });

    expect(entries).toEqual([]);
  });
});

describe("calendar date helpers", () => {
  it("builds a Monday-first fixed grid across month and leap-year boundaries", () => {
    const february = monthGrid(new Date(2024, 1, 15));
    expect(february).toHaveLength(42);
    expect(february[0].getDay()).toBe(1);
    expect(february[0].getDate()).toBe(29);
    expect(february[0].getMonth()).toBe(0);
    expect(february.some((date) => date.getMonth() === 1 && date.getDate() === 29)).toBe(true);
    expect(february[41].getMonth()).toBe(2);
  });

  it("bounds navigation by releases while always including the current month", () => {
    const entries = buildCalendarEntries({
      media: [media(20, "movie", "completed", "Beta Movie")],
      shows: new Map(),
      movies: new Map([[20, movie(20)]]),
      episodeWatches: [],
      movieWatches: [],
    });
    const bounds = calendarBounds(entries, new Date(2026, 7, 25));
    expect(monthKey(bounds.minMonth)).toBe("2024-02");
    expect(monthKey(bounds.maxMonth)).toBe("2026-08");
  });

  it("selects today in the current month and the first release in another month", () => {
    const entries = buildCalendarEntries({
      media: [media(20, "movie", "completed", "Beta Movie")],
      shows: new Map(),
      movies: new Map([[20, movie(20)]]),
      episodeWatches: [],
      movieWatches: [],
    });
    const today = new Date(2026, 7, 25);
    expect(preferredDateForMonth(new Date(2026, 7, 1), entries, today).getDate()).toBe(25);
    expect(preferredDateForMonth(new Date(2024, 1, 1), entries, today).getDate()).toBe(5);
  });

  it("finds the nearest distinct release dates in either direction", () => {
    const entries = buildCalendarEntries({
      media: [media(10, "tv", "completed", "Alpha Show")],
      shows: new Map([[10, show(10)]]),
      movies: new Map(),
      episodeWatches: [],
      movieWatches: [],
    });
    expect(adjacentReleaseDate(entries, new Date(2024, 1, 6), "previous")?.getDate()).toBe(5);
    expect(adjacentReleaseDate(entries, new Date(2024, 1, 4), "next")?.getDate()).toBe(5);
    expect(adjacentReleaseDate(entries, new Date(2024, 1, 5), "next")).toBeNull();
  });
});
