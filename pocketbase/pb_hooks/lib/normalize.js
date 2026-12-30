//
// TMDB payloads are wide and inconsistent between endpoints. Everything the app
// consumes goes through here so the client only ever sees one shape per concept.

function pickYear(date) {
  return date && date.length >= 4 ? Number(date.slice(0, 4)) : null;
}

function normalizeMedia(raw, fallbackType) {
  if (!raw) return null;
  const mediaType = raw.media_type === "movie" || raw.media_type === "tv"
    ? raw.media_type
    : fallbackType || (raw.title ? "movie" : "tv");
  const date = mediaType === "movie" ? raw.release_date : raw.first_air_date;
  return {
    id: raw.id,
    mediaType: mediaType,
    title: raw.title || raw.name || "",
    originalTitle: raw.original_title || raw.original_name || "",
    overview: raw.overview || "",
    posterPath: raw.poster_path || null,
    backdropPath: raw.backdrop_path || null,
    date: date || null,
    year: pickYear(date),
    voteAverage: raw.vote_average || 0,
    voteCount: raw.vote_count || 0,
    popularity: raw.popularity || 0,
    genreIds: raw.genre_ids || (raw.genres || []).map((g) => g.id),
  };
}

function normalizeMediaList(raw, fallbackType) {
  const items = (raw && raw.results ? raw.results : []) || [];
  return {
    page: (raw && raw.page) || 1,
    totalPages: (raw && raw.total_pages) || 1,
    totalResults: (raw && raw.total_results) || 0,
    items: items
      .filter((item) => item && item.media_type !== "person")
      .map((item) => normalizeMedia(item, fallbackType))
      .filter(Boolean),
  };
}

function normalizeCast(credits) {
  const cast = (credits && credits.cast) || [];
  return cast.slice(0, 20).map((person) => ({
    id: person.id,
    name: person.name,
    character:
      person.character ||
      (person.roles && person.roles.length ? person.roles[0].character : ""),
    profilePath: person.profile_path || null,
  }));
}

function normalizeProviders(providersRaw, country) {
  const results = (providersRaw && providersRaw.results) || {};
  const region = results[country] || null;
  if (!region) {
    return {
      country: country,
      link: null,
      flatrate: [],
      free: [],
      ads: [],
      rent: [],
      buy: [],
    };
  }
  const map = (list) =>
    (list || []).map((p) => ({
      id: p.provider_id,
      name: p.provider_name,
      logoPath: p.logo_path || null,
    }));
  return {
    country: country,
    link: region.link || null,
    flatrate: map(region.flatrate),
    free: map(region.free),
    ads: map(region.ads),
    rent: map(region.rent),
    buy: map(region.buy),
  };
}

function normalizeEpisode(raw, seasonNumber) {
  if (!raw) return null;
  return {
    id: raw.id,
    seasonNumber: raw.season_number !== undefined ? raw.season_number : seasonNumber,
    episodeNumber: raw.episode_number,
    name: raw.name || "",
    overview: raw.overview || "",
    stillPath: raw.still_path || null,
    airDate: raw.air_date || null,
    runtime: raw.runtime || null,
    voteAverage: raw.vote_average || 0,
  };
}

function normalizeSeason(raw, showId) {
  return {
    showId: showId,
    id: raw.id,
    seasonNumber: raw.season_number,
    name: raw.name || "",
    overview: raw.overview || "",
    posterPath: raw.poster_path || null,
    airDate: raw.air_date || null,
    episodes: (raw.episodes || [])
      .map((ep) => normalizeEpisode(ep, raw.season_number))
      .filter(Boolean),
  };
}

function normalizeShow(raw, country) {
  return {
    id: raw.id,
    mediaType: "tv",
    title: raw.name || "",
    originalTitle: raw.original_name || "",
    tagline: raw.tagline || "",
    overview: raw.overview || "",
    posterPath: raw.poster_path || null,
    backdropPath: raw.backdrop_path || null,
    firstAirDate: raw.first_air_date || null,
    lastAirDate: raw.last_air_date || null,
    year: pickYear(raw.first_air_date),
    endYear: raw.status === "Ended" || raw.status === "Canceled"
      ? pickYear(raw.last_air_date)
      : null,
    status: raw.status || "",
    inProduction: !!raw.in_production,
    voteAverage: raw.vote_average || 0,
    voteCount: raw.vote_count || 0,
    genres: (raw.genres || []).map((g) => ({ id: g.id, name: g.name })),
    networks: (raw.networks || []).map((n) => ({
      id: n.id,
      name: n.name,
      logoPath: n.logo_path || null,
    })),
    episodeRunTime:
      (raw.episode_run_time && raw.episode_run_time[0]) ||
      (raw.last_episode_to_air && raw.last_episode_to_air.runtime) ||
      null,
    numberOfSeasons: raw.number_of_seasons || 0,
    numberOfEpisodes: raw.number_of_episodes || 0,
    seasons: (raw.seasons || []).map((s) => ({
      id: s.id,
      seasonNumber: s.season_number,
      name: s.name,
      episodeCount: s.episode_count || 0,
      posterPath: s.poster_path || null,
      airDate: s.air_date || null,
      overview: s.overview || "",
    })),
    nextEpisodeToAir: normalizeEpisode(raw.next_episode_to_air),
    lastEpisodeToAir: normalizeEpisode(raw.last_episode_to_air),
    cast: normalizeCast(raw.aggregate_credits || raw.credits),
    providers: normalizeProviders(raw["watch/providers"], country),
    recommendations: normalizeMediaList(raw.recommendations, "tv").items.slice(0, 20),
    similar: normalizeMediaList(raw.similar, "tv").items.slice(0, 20),
  };
}

function certificationFor(releaseDates, country) {
  const results = (releaseDates && releaseDates.results) || [];
  const entry = results.filter((r) => r.iso_3166_1 === country)[0] ||
    results.filter((r) => r.iso_3166_1 === "US")[0];
  if (!entry) return null;
  const rated = (entry.release_dates || []).filter((r) => r.certification)[0];
  return rated ? rated.certification : null;
}

function normalizeMovie(raw, country) {
  return {
    id: raw.id,
    mediaType: "movie",
    title: raw.title || "",
    originalTitle: raw.original_title || "",
    tagline: raw.tagline || "",
    overview: raw.overview || "",
    posterPath: raw.poster_path || null,
    backdropPath: raw.backdrop_path || null,
    releaseDate: raw.release_date || null,
    year: pickYear(raw.release_date),
    runtime: raw.runtime || null,
    status: raw.status || "",
    voteAverage: raw.vote_average || 0,
    voteCount: raw.vote_count || 0,
    genres: (raw.genres || []).map((g) => ({ id: g.id, name: g.name })),
    certification: certificationFor(raw.release_dates, country),
    cast: normalizeCast(raw.credits),
    providers: normalizeProviders(raw["watch/providers"], country),
    recommendations: normalizeMediaList(raw.recommendations, "movie").items.slice(0, 20),
    similar: normalizeMediaList(raw.similar, "movie").items.slice(0, 20),
  };
}

module.exports = {
  normalizeMedia,
  normalizeMediaList,
  normalizeShow,
  normalizeMovie,
  normalizeSeason,
  normalizeEpisode,
  normalizeProviders,
  normalizeCast,
};
