//
// Low-level TMDB access + response cache.
// The TMDB credential lives only here, read from the process environment
// (see watchdeck.service). It is never sent to the client.

const TMDB_BASE = "https://api.themoviedb.org/3";

// Cache lifetimes per kind of response. Trending/search move often, metadata
// barely moves, the genre/provider directories are effectively static.
const TTL = {
  search: 60 * 60, // 1h
  trending: 6 * 60 * 60, // 6h
  list: 6 * 60 * 60, // 6h
  discover: 6 * 60 * 60, // 6h
  detail: 24 * 60 * 60, // 24h
  season: 24 * 60 * 60, // 24h
  episodes: 12 * 60 * 60, // 12h
  static: 30 * 24 * 60 * 60, // 30d
};

function credentials() {
  return {
    token: $os.getenv("TMDB_TOKEN"), // v4 read access token (preferred)
    apiKey: $os.getenv("TMDB_API_KEY"), // v3 key (fallback)
  };
}

function buildUrl(path, params) {
  const { apiKey } = credentials();
  const query = [];
  const all = params || {};
  if (apiKey && !credentials().token) all.api_key = apiKey;
  for (const key of Object.keys(all)) {
    const value = all[key];
    if (value === undefined || value === null || value === "") continue;
    query.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(value)));
  }
  return TMDB_BASE + path + (query.length ? "?" + query.join("&") : "");
}

/**
 * Performs a GET against TMDB and returns the parsed JSON body.
 * Throws an ApiError carrying TMDB's status code so route handlers can bubble
 * a meaningful response.
 */
function tmdbGet(path, params) {
  const { token } = credentials();
  if (!token && !credentials().apiKey) {
    throw new ApiError(500, "TMDB credential is not configured on the server", {});
  }

  const headers = { Accept: "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;

  const res = $http.send({
    method: "GET",
    url: buildUrl(path, params),
    headers: headers,
    timeout: 20,
  });

  if (res.statusCode >= 400) {
    const message =
      (res.json && res.json.status_message) || "TMDB request failed";
    throw new ApiError(res.statusCode === 404 ? 404 : 502, message, {});
  }

  return res.json;
}

function nowString() {
  return new DateTime().string();
}

function expiryString(ttlSeconds) {
  // DateTime has no addSeconds binding, so go through epoch millis.
  const ms = new Date().getTime() + ttlSeconds * 1000;
  return new DateTime(new Date(ms).toISOString()).string();
}

function readCache(app, key, allowStale) {
  const filter = allowStale
    ? "cacheKey = {:key}"
    : "cacheKey = {:key} && expiresAt > {:now}";
  try {
    const rec = app.findFirstRecordByFilter("tmdb_cache", filter, {
      key: key,
      now: nowString(),
    });
    return rec ? rec.get("data") : null;
  } catch {
    return null; // not found
  }
}

function readCacheJson(app, key, allowStale) {
  const filter = allowStale
    ? "cacheKey = {:key}"
    : "cacheKey = {:key} && expiresAt > {:now}";
  try {
    const rec = app.findFirstRecordByFilter("tmdb_cache", filter, {
      key: key,
      now: nowString(),
    });
    if (!rec) return null;
    const raw = rec.getString("data");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null; // not found or invalid json
  }
}

function writeCache(app, key, data, ttlSeconds) {
  let rec = null;
  try {
    rec = app.findFirstRecordByFilter("tmdb_cache", "cacheKey = {:key}", {
      key: key,
    });
  } catch {
    rec = null;
  }
  if (!rec) {
    rec = new Record(app.findCollectionByNameOrId("tmdb_cache"));
    rec.set("cacheKey", key);
  }
  rec.set("data", data);
  rec.set("expiresAt", expiryString(ttlSeconds));
  app.save(rec);
}

/**
 * Cache-through helper.
 * On a producer error a stale entry is served when one exists, so the app keeps
 * working while TMDB is unreachable.
 */
function cached(app, key, ttlSeconds, producer) {
  const hit = readCache(app, key, false);
  if (hit !== null && hit !== undefined) return hit;

  try {
    const fresh = producer();
    try {
      writeCache(app, key, fresh, ttlSeconds);
    } catch (err) {
      $app.logger().warn("watchdeck: cache write failed", "key", key, "error", String(err));
    }
    return fresh;
  } catch (err) {
    const stale = readCache(app, key, true);
    if (stale !== null && stale !== undefined) {
      $app.logger().warn("watchdeck: serving stale cache", "key", key);
      return stale;
    }
    throw err;
  }
}

module.exports = { tmdbGet, cached, readCache, readCacheJson, writeCache, nowString, TTL };
