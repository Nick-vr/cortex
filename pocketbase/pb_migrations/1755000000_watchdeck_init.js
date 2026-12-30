// Compatible WatchDeck schema. Keep collections locked until account rules are in place.
migrate(
  (app) => {


    const autodates = [
      { type: "autodate", name: "created", onCreate: true, onUpdate: false },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ];

    // --- media -------------------------------------------------------------
    app.save(
      new Collection({
        type: "base",
        name: "media",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { type: "number", name: "tmdbId", required: true, onlyInt: true },
          {
            type: "select",
            name: "mediaType",
            required: true,
            maxSelect: 1,
            values: ["movie", "tv"],
          },
          {
            type: "select",
            name: "status",
            required: true,
            maxSelect: 1,
            values: ["watching", "completed", "watchlist", "paused", "dropped"],
          },
          { type: "bool", name: "favourite" },
          { type: "number", name: "rating", onlyInt: true, min: 1, max: 10 },
          // Denormalised TMDB bits so the library renders offline without a
          // metadata round-trip.
          { type: "text", name: "title", max: 300 },
          { type: "text", name: "posterPath", max: 300 },
          { type: "text", name: "backdropPath", max: 300 },
          ...autodates,
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_media_tmdb ON media (tmdbId, mediaType)",
          "CREATE INDEX idx_media_status ON media (status)",
        ],
      })
    );

    // --- episode_watches ---------------------------------------------------
    app.save(
      new Collection({
        type: "base",
        name: "episode_watches",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { type: "number", name: "tmdbShowId", required: true, onlyInt: true },
          // Not "required": season 0 (specials) and episode numbering start at 0
          // in a few TMDB entries, and PocketBase treats 0 as empty.
          { type: "number", name: "seasonNumber", onlyInt: true, min: 0 },
          { type: "number", name: "episodeNumber", onlyInt: true, min: 0 },
          { type: "date", name: "watchedAt", required: true },
          ...autodates,
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_episode_watch_unique ON episode_watches (tmdbShowId, seasonNumber, episodeNumber)",
          "CREATE INDEX idx_episode_watch_show ON episode_watches (tmdbShowId)",
          "CREATE INDEX idx_episode_watch_date ON episode_watches (watchedAt)",
        ],
      })
    );

    // --- movie_watches -----------------------------------------------------
    // Deliberately no unique index: one row per viewing so rewatches stack up.
    app.save(
      new Collection({
        type: "base",
        name: "movie_watches",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { type: "number", name: "tmdbMovieId", required: true, onlyInt: true },
          { type: "date", name: "watchedAt", required: true },
          ...autodates,
        ],
        indexes: [
          "CREATE INDEX idx_movie_watch_movie ON movie_watches (tmdbMovieId)",
          "CREATE INDEX idx_movie_watch_date ON movie_watches (watchedAt)",
        ],
      })
    );

    // --- settings ----------------------------------------------------------
    const settings = new Collection({
      type: "base",
      name: "settings",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: "text", name: "streamingCountry", max: 2 },
        { type: "json", name: "preferredProviders", maxSize: 20000 },
        { type: "text", name: "pocketbaseUrl", max: 300 },
        ...autodates,
      ],
    });
    app.save(settings);

    // Seed the single settings record.
    const seed = new Record(settings);
    seed.set("streamingCountry", "BE");
    seed.set("preferredProviders", []);
    seed.set("pocketbaseUrl", "");
    app.save(seed);

    // --- tmdb_cache --------------------------------------------------------
    // Hooks-only: no API rules, so it is unreachable from the client.
    app.save(
      new Collection({
        type: "base",
        name: "tmdb_cache",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { type: "text", name: "cacheKey", required: true, max: 500 },
          { type: "json", name: "data", maxSize: 20000000 },
          { type: "date", name: "expiresAt", required: true },
          ...autodates,
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_cache_key ON tmdb_cache (cacheKey)",
          "CREATE INDEX idx_cache_expires ON tmdb_cache (expiresAt)",
        ],
      })
    );
  },
  () => { throw new Error("Restore the verified backup to roll back.") }
);
