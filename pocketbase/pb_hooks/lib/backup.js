//
// Export/import of the personal tracking data. TMDB metadata is deliberately
// left out: it can always be refetched, the watch history cannot.

const EXPORT_VERSION = 1;
const VALID_MEDIA_TYPES = ["movie", "tv"];
const VALID_STATUSES = ["watching", "completed", "watchlist", "paused", "dropped"];

function dump(app, collection, sort) {
  const records = app.findRecordsByFilter(collection, "id != ''", sort, 0, 0);
  return records.map((r) => {
    const obj = JSON.parse(JSON.stringify(r));
    delete obj.collectionId;
    delete obj.collectionName;
    delete obj.expand;
    return obj;
  });
}

function buildExport(app) {
  return {
    version: EXPORT_VERSION,
    exportedAt: new DateTime().string(),
    media: dump(app, "media", "-updated"),
    episodeWatches: dump(app, "episode_watches", "-watchedAt"),
    movieWatches: dump(app, "movie_watches", "-watchedAt"),
    settings: dump(app, "settings", "created"),
  };
}

function findOrNew(app, collection, filter, params) {
  try {
    return app.findFirstRecordByFilter(collection, filter, params);
  } catch {
    return new Record(app.findCollectionByNameOrId(collection));
  }
}

/** Idempotent restore: rows are matched on their natural key, never duplicated. */
function applyImport(app, body) {
  const counts = { media: 0, episodeWatches: 0, movieWatches: 0, settings: 0 };

  for (const item of body.media || []) {
    if (
      !item ||
      !item.tmdbId ||
      VALID_MEDIA_TYPES.indexOf(item.mediaType) === -1 ||
      VALID_STATUSES.indexOf(item.status) === -1
    ) {
      throw new BadRequestError("Invalid media entry in backup payload");
    }
    const rec = findOrNew(app, "media", "tmdbId = {:id} && mediaType = {:type}", {
      id: item.tmdbId,
      type: item.mediaType,
    });
    rec.load({
      tmdbId: item.tmdbId,
      mediaType: item.mediaType,
      status: item.status,
      favourite: !!item.favourite,
      rating: item.rating || null,
      title: item.title || "",
      posterPath: item.posterPath || "",
      backdropPath: item.backdropPath || "",
    });
    app.save(rec);
    counts.media++;
  }

  for (const item of body.episodeWatches || []) {
    if (
      !item ||
      !item.tmdbShowId ||
      item.seasonNumber === undefined ||
      item.episodeNumber === undefined ||
      !item.watchedAt
    ) {
      throw new BadRequestError("Invalid episode watch entry in backup payload");
    }
    const rec = findOrNew(
      app,
      "episode_watches",
      "tmdbShowId = {:show} && seasonNumber = {:season} && episodeNumber = {:episode}",
      { show: item.tmdbShowId, season: item.seasonNumber, episode: item.episodeNumber }
    );
    rec.load({
      tmdbShowId: item.tmdbShowId,
      seasonNumber: item.seasonNumber,
      episodeNumber: item.episodeNumber,
      watchedAt: item.watchedAt,
    });
    app.save(rec);
    counts.episodeWatches++;
  }

  for (const item of body.movieWatches || []) {
    if (!item || !item.tmdbMovieId || !item.watchedAt) {
      throw new BadRequestError("Invalid movie watch entry in backup payload");
    }
    // Two rewatches may share a timestamp. Preserve the source ID on import.
    if (!/^[a-z0-9]{15}$/.test(item.id || "")) {
      throw new BadRequestError("Invalid movie watch ID")
    }
    const rec = findOrNew(app, "movie_watches", "id = {:id}", {id:item.id});
    if (rec.isNew()) rec.set("id",item.id)
    else if (rec.getInt("tmdbMovieId") !== item.tmdbMovieId) throw new BadRequestError("Movie watch ID conflict")
    rec.load({ tmdbMovieId: item.tmdbMovieId, watchedAt: item.watchedAt });
    app.save(rec);
    counts.movieWatches++;
  }

  // Restore single-row app settings (streaming country & preferred providers).
  if (Array.isArray(body.settings) && body.settings.length > 0) {
    const incoming = body.settings[0];
    if (incoming && typeof incoming === "object") {
      const rec = findOrNew(app, "settings", "id != ''", {});
      const country =
        typeof incoming.streamingCountry === "string" &&
        incoming.streamingCountry.length === 2
          ? incoming.streamingCountry.toUpperCase()
          : rec.getString("streamingCountry") || "BE";
      const preferred = Array.isArray(incoming.preferredProviders)
        ? incoming.preferredProviders
        : [];
      rec.load({
        streamingCountry: country,
        preferredProviders: preferred,
        pocketbaseUrl:
          typeof incoming.pocketbaseUrl === "string"
            ? incoming.pocketbaseUrl
            : rec.getString("pocketbaseUrl") || "",
      });
      app.save(rec);
      counts.settings++;
    }
  }

  return counts;
}

module.exports = { EXPORT_VERSION, buildExport, applyImport };
