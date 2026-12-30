/** Shapes returned by the PocketBase TMDB proxy (already normalised server-side). */

export type MediaType = "movie" | "tv";

export type MediaStatus = "watching" | "completed" | "watchlist" | "paused" | "dropped";

export interface MediaSummary {
  id: number;
  mediaType: MediaType;
  title: string;
  originalTitle: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  date: string | null;
  year: number | null;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  genreIds: number[];
}

export interface Paged<T> {
  page: number;
  totalPages: number;
  totalResults: number;
  items: T[];
}

export interface Genre {
  id: number;
  name: string;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
}

export interface Provider {
  id: number;
  name: string;
  logoPath: string | null;
}

export interface ProviderSet {
  country: string;
  link: string | null;
  flatrate: Provider[];
  free?: Provider[];
  ads?: Provider[];
  rent: Provider[];
  buy: Provider[];
}

export interface Episode {
  id: number;
  seasonNumber: number;
  episodeNumber: number;
  name: string;
  overview: string;
  stillPath: string | null;
  airDate: string | null;
  runtime: number | null;
  voteAverage: number;
}

/** Slim episode used by the flat per-show list that drives progress. */
export interface FlatEpisode {
  seasonNumber: number;
  episodeNumber: number;
  name: string;
  overview: string;
  stillPath: string | null;
  airDate: string | null;
  runtime: number | null;
}

export interface ShowEpisodes {
  showId: number;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  status: string;
  episodeRunTime: number | null;
  episodes: FlatEpisode[];
}

export interface SeasonSummary {
  id: number;
  seasonNumber: number;
  name: string;
  episodeCount: number;
  posterPath: string | null;
  airDate: string | null;
  overview: string;
}

export interface SeasonDetail {
  showId: number;
  id: number;
  seasonNumber: number;
  name: string;
  overview: string;
  posterPath: string | null;
  airDate: string | null;
  episodes: Episode[];
}

export interface ShowDetail {
  id: number;
  mediaType: "tv";
  title: string;
  originalTitle: string;
  tagline: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  firstAirDate: string | null;
  lastAirDate: string | null;
  year: number | null;
  endYear: number | null;
  status: string;
  inProduction: boolean;
  voteAverage: number;
  voteCount: number;
  genres: Genre[];
  networks: { id: number; name: string; logoPath: string | null }[];
  episodeRunTime: number | null;
  numberOfSeasons: number;
  numberOfEpisodes: number;
  seasons: SeasonSummary[];
  nextEpisodeToAir: Episode | null;
  lastEpisodeToAir: Episode | null;
  cast: CastMember[];
  providers: ProviderSet;
  recommendations: MediaSummary[];
  similar: MediaSummary[];
}

export interface MovieDetail {
  id: number;
  mediaType: "movie";
  title: string;
  originalTitle: string;
  tagline: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  year: number | null;
  runtime: number | null;
  status: string;
  voteAverage: number;
  voteCount: number;
  genres: Genre[];
  certification: string | null;
  cast: CastMember[];
  providers: ProviderSet;
  recommendations: MediaSummary[];
  similar: MediaSummary[];
}

/** PocketBase records. */

export interface MediaRecord {
  id: string;
  tmdbId: number;
  mediaType: MediaType;
  status: MediaStatus;
  favourite: boolean;
  rating: number | null;
  title: string;
  posterPath: string;
  backdropPath: string;
  created: string;
  updated: string;
}

export interface EpisodeWatchRecord {
  id: string;
  tmdbShowId: number;
  seasonNumber: number;
  episodeNumber: number;
  watchedAt: string;
  created: string;
  updated: string;
}

export interface MovieWatchRecord {
  id: string;
  tmdbMovieId: number;
  watchedAt: string;
  created: string;
  updated: string;
}

export interface SettingsRecord {
  id: string;
  streamingCountry: string;
  preferredProviders: number[];
  pocketbaseUrl: string;
  created: string;
  updated: string;
}

export interface ExportPayload {
  version: number;
  exportedAt: string;
  media: MediaRecord[];
  episodeWatches: EpisodeWatchRecord[];
  movieWatches: MovieWatchRecord[];
  settings: SettingsRecord[];
}
