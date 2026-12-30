//
// TMDB proxy. The app never talks to TMDB directly; every response here is
// normalised and cached in the tmdb_cache collection.
//
// NB: handlers run in a pooled goja runtime, so each one require()s what it
// needs -- file-level helpers would not be in scope.

routerAdd("GET", "/api/tmdb/search", (e) => {
  const { tmdbGet, cached, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { normalizeMediaList } = require(`${__hooks}/lib/normalize.js`);
  const { query, intParam } = require(`${__hooks}/lib/req.js`);

  const q = String(query(e, "q", "")).trim();
  if (!q) return e.json(200, { page: 1, totalPages: 0, totalResults: 0, items: [] });

  const type = query(e, "type", "multi"); // multi | movie | tv
  const page = intParam(e, "page", 1, 1, 500);
  const path =
    type === "movie" ? "/search/movie" : type === "tv" ? "/search/tv" : "/search/multi";

  const data = cached(e.app, `search:${type}:${page}:${q.toLowerCase()}`, TTL.search, () =>
    normalizeMediaList(
      tmdbGet(path, { query: q, page: page, include_adult: false }),
      type === "multi" ? null : type
    )
  );

  e.json(200, data);
});

routerAdd("GET", "/api/tmdb/trending", (e) => {
  const { tmdbGet, cached, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { normalizeMediaList } = require(`${__hooks}/lib/normalize.js`);
  const { query } = require(`${__hooks}/lib/req.js`);

  const window = query(e, "window", "week") === "day" ? "day" : "week";
  const type = query(e, "type", "all");
  const scope = type === "movie" || type === "tv" ? type : "all";

  const data = cached(e.app, `trending:${scope}:${window}`, TTL.trending, () =>
    normalizeMediaList(
      tmdbGet(`/trending/${scope}/${window}`, {}),
      scope === "all" ? null : scope
    )
  );

  e.json(200, data);
});

// kind: popular | top_rated | upcoming | now_playing (movie)
//       popular | top_rated | airing_today | on_the_air (tv)
routerAdd("GET", "/api/tmdb/list/{kind}", (e) => {
  const { tmdbGet, cached, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { normalizeMediaList } = require(`${__hooks}/lib/normalize.js`);
  const { mediaTypeOf, intParam } = require(`${__hooks}/lib/req.js`);

  const kind = e.request.pathValue("kind");
  const type = mediaTypeOf(e, "movie");
  const page = intParam(e, "page", 1, 1, 500);

  const allowed = {
    movie: ["popular", "top_rated", "upcoming", "now_playing"],
    tv: ["popular", "top_rated", "airing_today", "on_the_air"],
  };
  if (allowed[type].indexOf(kind) === -1) {
    throw new BadRequestError(`Unsupported ${type} list: ${kind}`);
  }

  const data = cached(e.app, `list:${type}:${kind}:${page}`, TTL.list, () =>
    normalizeMediaList(tmdbGet(`/${type}/${kind}`, { page: page }), type)
  );

  e.json(200, data);
});

routerAdd("GET", "/api/tmdb/discover", (e) => {
  const { tmdbGet, cached, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { normalizeMediaList } = require(`${__hooks}/lib/normalize.js`);
  const { query, region, mediaTypeOf, intParam } = require(`${__hooks}/lib/req.js`);

  const type = mediaTypeOf(e, "movie");
  const page = intParam(e, "page", 1, 1, 500);
  const genre = query(e, "genre", "");
  const year = query(e, "year", "");
  const minRating = query(e, "minRating", "");
  const provider = query(e, "provider", "");
  const sort = query(e, "sort", "popularity.desc");
  const country = region(e.app, e);

  const params = {
    page: page,
    sort_by: sort,
    with_genres: genre,
    "vote_average.gte": minRating,
    // Without a vote floor a rating filter surfaces obscure one-vote titles.
    "vote_count.gte": minRating ? 50 : "",
    with_watch_providers: provider,
    watch_region: provider ? country : "",
    include_adult: false,
  };
  if (year) {
    if (type === "movie") params.primary_release_year = year;
    else params.first_air_date_year = year;
  }

  const key = `discover:${type}:${page}:${genre}:${year}:${minRating}:${provider}:${sort}:${country}`;
  const data = cached(e.app, key, TTL.discover, () =>
    normalizeMediaList(tmdbGet(`/discover/${type}`, params), type)
  );

  e.json(200, data);
});

routerAdd("GET", "/api/tmdb/movie/{id}", (e) => {
  const { tmdbGet, cached, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { normalizeMovie } = require(`${__hooks}/lib/normalize.js`);
  const { region } = require(`${__hooks}/lib/req.js`);

  const id = Number(e.request.pathValue("id"));
  if (!id) throw new BadRequestError("Invalid movie id");
  const country = region(e.app, e);

  const data = cached(e.app, `movie:${id}:${country}`, TTL.detail, () =>
    normalizeMovie(
      tmdbGet(`/movie/${id}`, {
        append_to_response:
          "credits,watch/providers,recommendations,similar,release_dates",
      }),
      country
    )
  );

  e.json(200, data);
});

routerAdd("GET", "/api/tmdb/tv/{id}", (e) => {
  const { tmdbGet, cached, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { normalizeShow } = require(`${__hooks}/lib/normalize.js`);
  const { region } = require(`${__hooks}/lib/req.js`);

  const id = Number(e.request.pathValue("id"));
  if (!id) throw new BadRequestError("Invalid show id");
  const country = region(e.app, e);

  const data = cached(e.app, `tv:${id}:${country}`, TTL.detail, () =>
    normalizeShow(
      tmdbGet(`/tv/${id}`, {
        append_to_response:
          "aggregate_credits,watch/providers,recommendations,similar,external_ids",
      }),
      country
    )
  );

  e.json(200, data);
});

routerAdd("GET", "/api/tmdb/tv/{id}/season/{season}", (e) => {
  const { tmdbGet, cached, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { normalizeSeason } = require(`${__hooks}/lib/normalize.js`);

  const id = Number(e.request.pathValue("id"));
  const season = Number(e.request.pathValue("season"));
  if (!id || isNaN(season)) throw new BadRequestError("Invalid show or season");

  const data = cached(e.app, `season:${id}:${season}`, TTL.season, () =>
    normalizeSeason(tmdbGet(`/tv/${id}/season/${season}`, {}), id)
  );

  e.json(200, data);
});

// Every episode of a show in airing order, in one round-trip. Drives
// next-episode calculation, library progress and the calendar.
routerAdd("GET", "/api/tmdb/tv/{id}/episodes", (e) => {
  const { tmdbGet, readCache, readCacheJson, writeCache, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { normalizeSeason } = require(`${__hooks}/lib/normalize.js`);

  const id = Number(e.request.pathValue("id"));
  if (!id) throw new BadRequestError("Invalid show id");

  const cacheKey = `episodes:${id}`;
  const hit = readCache(e.app, cacheKey, false);
  if (hit !== null && hit !== undefined) {
    return e.json(200, hit);
  }

  try {
    const show = tmdbGet(`/tv/${id}`, {});
    const seasons = (show.seasons || [])
      .map((s) => s.season_number)
      .sort((a, b) => a - b);

    const episodes = [];
    let hadRegularSeasonError = false;

    for (const seasonNumber of seasons) {
      const seasonKey = `season:${id}:${seasonNumber}`;
      let season = readCacheJson(e.app, seasonKey, false);
      if (!season) {
        try {
          season = normalizeSeason(tmdbGet(`/tv/${id}/season/${seasonNumber}`, {}), id);
          try {
            writeCache(e.app, seasonKey, season, TTL.season);
          } catch (err) {
            $app.logger().warn("watchdeck: season cache write failed", "key", seasonKey, "error", String(err));
          }
        } catch {
          season = readCacheJson(e.app, seasonKey, true);
          if (!season) {
            if (seasonNumber > 0) hadRegularSeasonError = true;
            continue; // a missing season must not break the whole show
          }
        }
      }
      for (const ep of (season && season.episodes) || []) {
        episodes.push({
          seasonNumber: ep.seasonNumber,
          episodeNumber: ep.episodeNumber,
          name: ep.name || "",
          overview: ep.overview || "",
          stillPath: ep.stillPath || null,
          airDate: ep.airDate || null,
          runtime: ep.runtime || null,
        });
      }
    }

    episodes.sort((a, b) =>
      a.seasonNumber === b.seasonNumber
        ? a.episodeNumber - b.episodeNumber
        : a.seasonNumber - b.seasonNumber
    );

    const fallbackRuntime =
      (show.episode_run_time && show.episode_run_time[0]) ||
      (show.last_episode_to_air && show.last_episode_to_air.runtime) ||
      (episodes.find((ep) => ep.runtime && ep.runtime > 0) || {}).runtime ||
      null;

    const payload = {
      showId: id,
      title: show.name || "",
      posterPath: show.poster_path || null,
      backdropPath: show.backdrop_path || null,
      status: show.status || "",
      episodeRunTime: fallbackRuntime,
      episodes: episodes,
    };

    // Never cache an incomplete episode list for 12 hours; use a brief 5-minute
    // TTL if any regular season failed so the next retry heals automatically.
    try {
      writeCache(
        e.app,
        cacheKey,
        payload,
        hadRegularSeasonError ? 5 * 60 : TTL.episodes
      );
    } catch (err) {
      $app.logger().warn("watchdeck: cache write failed", "key", cacheKey, "error", String(err));
    }

    return e.json(200, payload);
  } catch (err) {
    const stale = readCache(e.app, cacheKey, true);
    if (stale !== null && stale !== undefined) {
      $app.logger().warn("watchdeck: serving stale cache", "key", cacheKey);
      return e.json(200, stale);
    }
    throw err;
  }
});

routerAdd("GET", "/api/tmdb/genres", (e) => {
  const { tmdbGet, cached, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { mediaTypeOf } = require(`${__hooks}/lib/req.js`);

  const type = mediaTypeOf(e, "movie");
  const data = cached(e.app, `genres:${type}`, TTL.static, () => ({
    items: (tmdbGet(`/genre/${type}/list`, {}).genres || []).map((g) => ({
      id: g.id,
      name: g.name,
    })),
  }));

  e.json(200, data);
});

routerAdd("GET", "/api/tmdb/providers", (e) => {
  const { tmdbGet, cached, TTL } = require(`${__hooks}/lib/tmdb.js`);
  const { mediaTypeOf, region } = require(`${__hooks}/lib/req.js`);

  const type = mediaTypeOf(e, "movie");
  const country = region(e.app, e);

  const data = cached(e.app, `providers:v2:${type}:${country}`, TTL.static, () => ({
    country: country,
    items: (tmdbGet(`/watch/providers/${type}`, { watch_region: country }).results || [])
      .map((p) => ({
        id: p.provider_id,
        name: p.provider_name,
        logoPath: p.logo_path || null,
        priority: (() => {
          const regional = p.display_priorities && p.display_priorities[country];
          return regional !== undefined && regional !== null
            ? regional
            : p.display_priority !== undefined && p.display_priority !== null
              ? p.display_priority
              : 999;
        })(),
      }))
      .sort((a, b) => a.priority - b.priority),
  }));

  e.json(200, data);
});
