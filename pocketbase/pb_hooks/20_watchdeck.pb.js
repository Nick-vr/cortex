//
// WatchDeck-specific endpoints: data ownership and housekeeping.

routerAdd("GET", "/api/watchdeck/export", (e) => {
  const { buildExport } = require(`${__hooks}/lib/backup.js`);
  const payload = buildExport(e.app);
  e.response.header().set(
    "Content-Disposition",
    `attachment; filename="watchdeck-export-${payload.exportedAt.slice(0, 10)}.json"`
  );
  e.json(200, payload);
});

routerAdd("POST", "/api/watchdeck/import", (e) => {
  const { EXPORT_VERSION, applyImport } = require(`${__hooks}/lib/backup.js`);

  const body = e.requestInfo().body;
  if (!body || body.version !== EXPORT_VERSION || !["media","episodeWatches","movieWatches","settings"].every(k => Array.isArray(body[k]))) {
    throw new BadRequestError("Unsupported or missing export version");
  }

  let counts;
  e.app.runInTransaction((tx) => {
    counts = applyImport(tx, body);
  });

  e.json(200, { ok: true, imported: counts });
});

// Settings -> Clear cache
routerAdd("POST", "/api/watchdeck/cache/clear", (e) => {
  const records = e.app.findRecordsByFilter("tmdb_cache", "id != ''", "", 0, 0);
  for (const rec of records) e.app.delete(rec);
  e.json(200, { ok: true, cleared: records.length });
});

// Cheap reachability probe used by the app to decide online/offline.
routerAdd("GET", "/api/watchdeck/ping", (e) => {
  e.json(200, { ok: true, server: "watchdeck", time: new DateTime().string() });
});

// Nightly cleanup so tmdb_cache cannot grow without bound. Keeps expired rows
// for 14 extra days so stale-cache fallback still works during TMDB outages.
cronAdd("watchdeck_cache_gc", "0 4 * * *", () => {
  const cutoffMs = new Date().getTime() - 14 * 24 * 60 * 60 * 1000;
  const cutoff = new DateTime(new Date(cutoffMs).toISOString()).string();
  const expired = $app.findRecordsByFilter(
    "tmdb_cache",
    "expiresAt < {:cutoff}",
    "",
    0,
    0,
    { cutoff: cutoff }
  );
  for (const rec of expired) $app.delete(rec);
  $app.logger().info("watchdeck: cache gc", "removed", expired.length);
});
