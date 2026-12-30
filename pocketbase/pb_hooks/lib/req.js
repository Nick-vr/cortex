//
// Request helpers.
//
// NB: PocketBase evaluates route handlers in a pooled goja runtime, so anything
// a handler needs must be require()d *inside* the handler -- file-level
// declarations in a .pb.js are not visible there. Hence every shared helper
// lives in a module under lib/.

function query(e, name, fallback) {
  const value = e.request.url.query().get(name);
  return value === "" || value === null || value === undefined ? fallback : value;
}

/** Streaming region: explicit ?country=, else the settings record, else BE. */
function region(app, e) {
  const explicit = query(e, "country", "");
  if (explicit) return String(explicit).toUpperCase();
  try {
    const rec = app.findFirstRecordByFilter("settings", "id != ''");
    return rec.getString("streamingCountry") || "BE";
  } catch {
    return "BE";
  }
}

function mediaTypeOf(e, fallback) {
  const type = query(e, "type", fallback);
  return type === "movie" || type === "tv" ? type : fallback;
}

function intParam(e, name, fallback, min, max) {
  const value = Math.floor(Number(query(e, name, fallback)));
  if (isNaN(value)) return fallback;
  const low = min !== undefined ? min : 1;
  const clampedLow = value < low ? low : value;
  return max !== undefined && clampedLow > max ? max : clampedLow;
}

module.exports = { query, region, mediaTypeOf, intParam };
