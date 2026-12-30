import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sections = {
  media: [
    "mediaType",
    "tmdbId",
    "status",
    "favourite",
    "rating",
    "title",
    "posterPath",
    "backdropPath",
  ],
  episodeWatches: ["tmdbShowId", "seasonNumber", "episodeNumber", "watchedAt"],
  movieWatches: ["id", "tmdbMovieId", "watchedAt"],
  settings: ["streamingCountry", "preferredProviders"],
};
function read(file) {
  const payload = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(payload.version, 1);
  const result = {};
  for (const [name, fields] of Object.entries(sections)) {
    const list = payload[name];
    assert(Array.isArray(list), name);
    result[name] = list.map((row) => JSON.stringify(fields.map((f) => row[f]))).sort();
    console.log(name, list.length);
  }
  for (const [list, kind, field] of [
    ["movieWatches", "movie", "tmdbMovieId"],
    ["episodeWatches", "tv", "tmdbShowId"],
  ]) {
    const ids = new Set(payload.media.filter((m) => m.mediaType === kind).map((m) => m.tmdbId));
    console.log(
      list,
      "without a library entry",
      payload[list].filter((row) => !ids.has(row[field])).length,
    );
  }
  return result;
}
const [source, after] = process.argv.slice(2);
const before = read(source);
if (after) {
  const migrated = read(after);
  for (const section of Object.keys(sections)) {
    if (JSON.stringify(before[section]) !== JSON.stringify(migrated[section]))
      throw Error(`Mismatch in ${section}. Stop the transition.`);
  }
  console.log("Tracking content matches.");
}
