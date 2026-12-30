import { describe, expect, it } from "vitest";
import type { FlatEpisode } from "@/modules/frame/types";
import {
  computeProgress,
  isFinishedSeries,
  isSeriesComplete,
  nextAiring,
  unwatchedBefore,
  unwatchedInSeason,
  watchKey,
} from "./progress";

const NOW = new Date("2026-06-01T12:00:00Z");

function ep(
  seasonNumber: number,
  episodeNumber: number,
  airDate: string | null,
  runtime = 45,
): FlatEpisode {
  return {
    seasonNumber,
    episodeNumber,
    name: `S${seasonNumber}E${episodeNumber}`,
    overview: "",
    stillPath: null,
    airDate,
    runtime,
  };
}

const show = {
  episodeRunTime: 42,
  episodes: [
    ep(0, 1, "2024-12-01"), // special, must be ignored by progress
    ...Array.from({ length: 10 }, (_, i) => ep(1, i + 1, `2025-01-0${(i % 9) + 1}`)),
    ep(2, 1, "2025-05-01"),
    ep(2, 2, "2027-01-01"), // not aired yet
  ],
};

const keys = (...pairs: [number, number][]) => new Set(pairs.map(([s, e]) => watchKey(s, e)));

describe("computeProgress", () => {
  it("treats an untouched show as not started", () => {
    const p = computeProgress(show, new Set(), NOW);
    expect(p.started).toBe(false);
    expect(p.next).toMatchObject({ seasonNumber: 1, episodeNumber: 1 });
    expect(p.percent).toBe(0);
  });

  it("rolls over to the next season after the last episode of a season", () => {
    const watched = keys(...Array.from({ length: 10 }, (_, i): [number, number] => [1, i + 1]));
    const p = computeProgress(show, watched, NOW);
    expect(p.next).toMatchObject({ seasonNumber: 2, episodeNumber: 1 });
  });

  it("ignores specials for progress and for the next episode", () => {
    const p = computeProgress(show, keys([0, 1]), NOW);
    expect(p.watchedAired).toBe(0);
    expect(p.next).toMatchObject({ seasonNumber: 1, episodeNumber: 1 });
    expect(p.totalAired).toBe(11);
  });

  it("does not let unaired episodes block caught-up", () => {
    const watched = keys(
      ...Array.from({ length: 10 }, (_, i): [number, number] => [1, i + 1]),
      [2, 1],
    );
    const p = computeProgress(show, watched, NOW);
    expect(p.caughtUp).toBe(true);
    expect(p.next).toBeNull();
    expect(p.remaining).toBe(0);
    expect(p.percent).toBe(100);
  });

  it("reports percentage against aired episodes only", () => {
    const p = computeProgress(show, keys([1, 1], [1, 2], [1, 3]), NOW);
    expect(p.totalAired).toBe(11);
    expect(p.watchedAired).toBe(3);
    expect(p.percent).toBe(27);
    expect(p.remaining).toBe(8);
  });

  it("skips a gap in the middle rather than jumping to the end", () => {
    const p = computeProgress(show, keys([1, 1], [1, 3]), NOW);
    expect(p.next).toMatchObject({ seasonNumber: 1, episodeNumber: 2 });
  });

  it("sums runtime, falling back to the show runtime when missing", () => {
    const noRuntime = {
      episodeRunTime: 30,
      episodes: [ep(1, 1, "2025-01-01", 0), ep(1, 2, "2025-01-02", 50)],
    };
    const p = computeProgress(noRuntime, keys([1, 1], [1, 2]), NOW);
    expect(p.watchedMinutes).toBe(80);
  });

  it("handles a show with no episode data", () => {
    const p = computeProgress(undefined, new Set(), NOW);
    expect(p.totalAired).toBe(0);
    expect(p.caughtUp).toBe(false);
    expect(p.next).toBeNull();
  });
});

describe("series completion", () => {
  const endedShow = {
    status: "Ended",
    episodes: [
      ep(0, 1, "2025-01-01"),
      ep(1, 1, "2025-01-02"),
      ep(1, 2, "2025-01-03"),
      ep(1, 3, "2025-01-04"),
      ep(2, 1, null),
    ],
  };

  it("recognises TMDB's finished statuses", () => {
    expect(isFinishedSeries("Ended")).toBe(true);
    expect(isFinishedSeries("Canceled")).toBe(true);
    expect(isFinishedSeries("Returning Series")).toBe(false);
  });

  it("requires every aired regular episode of a finished show to be watched", () => {
    expect(isSeriesComplete(endedShow, keys([1, 1], [1, 2], [1, 3]))).toBe(true);
    expect(isSeriesComplete(endedShow, keys([1, 1], [1, 2]))).toBe(false);
  });

  it("does not complete an ongoing show when fully caught up", () => {
    expect(
      isSeriesComplete({ ...endedShow, status: "Returning Series" }, keys([1, 1], [1, 2], [1, 3])),
    ).toBe(false);
  });
});

describe("bulk helpers", () => {
  it("lists unwatched aired episodes of a season", () => {
    const list = unwatchedInSeason(show.episodes, 2, keys([2, 1]), NOW);
    expect(list).toHaveLength(0);
  });

  it("lists unwatched episodes before a target across seasons", () => {
    const list = unwatchedBefore(
      show.episodes,
      { seasonNumber: 2, episodeNumber: 1 },
      keys([1, 1]),
      NOW,
    );
    expect(list).toHaveLength(9);
    expect(list.every((e) => e.seasonNumber === 1)).toBe(true);
  });

  it("finds the next unaired regular episode and breaks same-day ties in order", () => {
    const batchDrop = [
      ep(0, 2, "2026-07-01"), // special must be skipped
      ep(2, 3, "2026-08-01"),
      ep(2, 1, "2026-08-01"),
      ep(2, 2, "2026-08-01"),
    ];
    expect(nextAiring(show.episodes, NOW)).toMatchObject({ seasonNumber: 2, episodeNumber: 2 });
    expect(nextAiring(batchDrop, NOW)).toMatchObject({ seasonNumber: 2, episodeNumber: 1 });
  });
});
