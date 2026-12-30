const BASE = "https://image.tmdb.org/t/p";

/**
 * Mobile-appropriate image sizes. Loading originals on a 400px-wide screen
 * wastes bandwidth on a Tailscale link and stalls the first paint.
 */
export const posterUrl = (
  path: string | null | undefined,
  size: "w154" | "w185" | "w342" | "w500" = "w342",
) => (path ? `${BASE}/${size}${path}` : null);

export const backdropUrl = (
  path: string | null | undefined,
  size: "w300" | "w780" | "w1280" = "w780",
) => (path ? `${BASE}/${size}${path}` : null);

export const stillUrl = (path: string | null | undefined, size: "w185" | "w300" = "w300") =>
  path ? `${BASE}/${size}${path}` : null;

export const profileUrl = (path: string | null | undefined, size: "w185" = "w185") =>
  path ? `${BASE}/${size}${path}` : null;

export const logoUrl = (path: string | null | undefined, size: "w92" | "w154" = "w92") =>
  path ? `${BASE}/${size}${path}` : null;
