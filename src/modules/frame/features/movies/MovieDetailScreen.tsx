import { useParams } from "@tanstack/react-router";
import { Check, Ellipsis, Heart, ListPlus, Star, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { DetailHeader } from "@/modules/frame/components/AppHeader";
import { CastRow } from "@/modules/frame/components/CastRow";
import { HorizontalMediaRow } from "@/modules/frame/components/HorizontalMediaRow";
import { ActionPill, MediaActions } from "@/modules/frame/components/MediaActions";
import { MediaHero } from "@/modules/frame/components/MediaHero";
import { ProviderRow } from "@/modules/frame/components/ProviderRow";
import { RatingSheet } from "@/modules/frame/components/RatingSheet";
import { DetailScreen } from "@/modules/frame/components/ScreenShell";
import { Sheet, SheetButton } from "@/modules/frame/components/Sheet";
import { Shimmer } from "@/modules/frame/components/Skeletons";
import { ErrorState } from "@/modules/frame/components/States";
import { useMediaEntry, useMovieWatches, watchesForMovie } from "@/modules/frame/hooks/useLibrary";
import { useMovieDetail } from "@/modules/frame/hooks/useTmdb";
import {
  buildMediaPatch,
  STATUS_LABELS,
  useAddMovieWatch,
  useRemoveMedia,
  useRemoveMovieWatch,
  useUpdateMovieWatch,
  useUpsertMedia,
} from "@/modules/frame/hooks/useTracking";
import {
  cn,
  formatDate,
  formatRuntime,
  formatScore,
  fromLocalDateInput,
  localDateInputValue,
  toDate,
} from "@/modules/frame/lib/utils";
import type { MediaStatus } from "@/modules/frame/types";

const MOVIE_STATUSES: MediaStatus[] = ["watchlist", "completed", "paused", "dropped"];

export function MovieDetailScreen() {
  const { movieId } = useParams({ from: "/frame/movie/$movieId" });
  const id = Number(movieId);
  const validId = Number.isInteger(id) && id > 0;

  const { data: movie, isLoading, isError, refetch } = useMovieDetail(validId ? id : 0);
  const { data: movieWatches } = useMovieWatches();
  const entry = useMediaEntry(id, "movie");

  const upsertMedia = useUpsertMedia();
  const removeMedia = useRemoveMedia();
  const addWatch = useAddMovieWatch();
  const updateWatch = useUpdateMovieWatch();
  const removeWatch = useRemoveMovieWatch();

  const [ratingOpen, setRatingOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [statusSheet, setStatusSheet] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const watches = useMemo(
    () =>
      [...watchesForMovie(movieWatches, id)].sort(
        (a, b) => (toDate(b.watchedAt)?.getTime() ?? 0) - (toDate(a.watchedAt)?.getTime() ?? 0),
      ),
    [movieWatches, id],
  );
  const watched = watches.length > 0;

  const target = movie
    ? {
        tmdbId: id,
        mediaType: "movie" as const,
        title: movie.title,
        posterPath: movie.posterPath,
        backdropPath: movie.backdropPath,
      }
    : null;

  function toggleWatched() {
    if (!target) return;
    if (!watched) {
      addWatch.mutate({ movieId: id });
      upsertMedia.mutate(buildMediaPatch(target, { status: "completed" }));
    } else {
      // Already watched: offer the history sheet instead of silently wiping it.
      setHistoryOpen(true);
    }
  }

  function handleWatchlistClick() {
    if (!target) return;
    if (entry?.status === "watchlist") {
      if (!watched && !entry.favourite && !entry.rating) {
        removeMedia.mutate({ id: entry.id, tmdbId: id, mediaType: "movie" });
      } else {
        setStatusSheet(true);
      }
      return;
    }
    if (watched) {
      // Already watched: open status sheet instead of silently creating a conflicting Watchlist state.
      setStatusSheet(true);
      return;
    }
    upsertMedia.mutate(buildMediaPatch(target, { status: "watchlist" }));
  }

  function handleDeleteWatch(watchId: string) {
    removeWatch.mutate({ id: watchId });
    // If removing the final viewing, revert "completed" so Library stays accurate.
    if (watches.length <= 1 && target && entry?.status === "completed") {
      upsertMedia.mutate(buildMediaPatch(target, { status: "watchlist" }));
    }
  }

  if (!validId || isError) {
    return (
      <DetailScreen>
        <DetailHeader />
        <div className="pt-[calc(var(--safe-top)+4.5rem)]">
          <ErrorState
            title={validId ? "Could not load this film" : "Invalid movie link"}
            description={validId ? "The Pi may be unreachable." : "This movie ID is not valid."}
            onRetry={validId ? () => refetch() : undefined}
          />
        </div>
      </DetailScreen>
    );
  }

  if (isLoading || !movie) {
    return (
      <DetailScreen>
        <DetailHeader />
        <Shimmer className="detail-hero-art aspect-[16/10] w-full rounded-none" />
        <div className="space-y-3 p-4">
          <Shimmer className="h-6 w-2/3" />
          <Shimmer className="h-3 w-1/3" />
          <Shimmer className="h-24 w-full" />
        </div>
      </DetailScreen>
    );
  }

  const meta = [
    movie.year ? String(movie.year) : "",
    formatRuntime(movie.runtime),
    movie.certification ?? "",
  ]
    .filter(Boolean)
    .join(" • ");

  return (
    <DetailScreen>
      <DetailHeader title={movie.title} />
      <MediaHero
        title={movie.title}
        backdropPath={movie.backdropPath}
        posterPath={movie.posterPath}
        meta={meta}
        genres={movie.genres.map((g) => g.name).join(" • ")}
        score={movie.voteAverage}
      />

      <MediaActions>
        <ActionPill
          icon={Check}
          label={watched ? "Watched" : "Watch"}
          active={watched}
          onClick={toggleWatched}
          className="flex-1"
        />
        <ActionPill
          icon={ListPlus}
          label="Watchlist"
          active={!watched && entry?.status === "watchlist"}
          onClick={handleWatchlistClick}
          className="flex-1"
        />
        <ActionPill
          icon={Heart}
          label="Favourite"
          iconOnly
          active={entry?.favourite}
          onClick={() =>
            target &&
            upsertMedia.mutate(
              buildMediaPatch(target, {
                favourite: !entry?.favourite,
                status: entry?.status ?? (watched ? "completed" : "watchlist"),
              }),
            )
          }
        />
        <ActionPill
          icon={Ellipsis}
          label="More status options"
          iconOnly
          onClick={() => setStatusSheet(true)}
        />
      </MediaActions>

      <div className="grid grid-cols-2 gap-3 px-4 pt-4">
        <div className="rounded-[16px] bg-card p-3.5 ring-1 ring-line">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-mute">TMDB</p>
          <p className="mt-1 text-[22px] font-bold text-ink">{formatScore(movie.voteAverage)}</p>
        </div>
        <button
          type="button"
          onClick={() => setRatingOpen(true)}
          className="press rounded-[16px] bg-card p-3.5 text-left ring-1 ring-line"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-mute">
            My rating
          </p>
          <p
            className={cn(
              "mt-1 flex items-center gap-1.5 text-[22px] font-bold",
              entry?.rating ? "text-accent-hi" : "text-ink-mute",
            )}
          >
            <Star
              size={16}
              className={entry?.rating ? "fill-accent-hi text-accent-hi" : "text-ink-mute"}
            />
            {entry?.rating ?? "–"}
          </p>
        </button>
      </div>

      {watched && (
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          className="press mx-4 mt-3 flex w-[calc(100%-2rem)] items-center justify-between rounded-[14px] bg-accent-soft px-4 py-3 ring-1 ring-[color:var(--color-accent-line)]"
        >
          <span className="text-[13px] font-medium text-ink-dim">
            Watched {watches.length > 1 ? `${watches.length} times` : ""}
          </span>
          <span className="text-[13px] font-semibold text-accent-hi">
            {formatDate(watches[0]?.watchedAt)}
          </span>
        </button>
      )}

      {movie.overview && (
        <p className="px-4 pt-4 text-[13px] leading-relaxed text-ink-dim">{movie.overview}</p>
      )}

      <ProviderRow providers={movie.providers} />
      <CastRow cast={movie.cast} />
      <HorizontalMediaRow title="More like this" items={movie.recommendations} />

      <RatingSheet
        open={ratingOpen}
        current={entry?.rating ?? null}
        onClose={() => setRatingOpen(false)}
        onSelect={(rating) => {
          if (target) {
            upsertMedia.mutate(
              buildMediaPatch(target, {
                rating,
                status: entry?.status ?? (watched ? "completed" : "watchlist"),
              }),
            );
          }
          setRatingOpen(false);
        }}
        onClear={() => {
          if (target) {
            upsertMedia.mutate(buildMediaPatch(target, { rating: null }));
          }
          setRatingOpen(false);
        }}
      />

      <Sheet open={statusSheet} onClose={() => setStatusSheet(false)} title="Library status">
        <div className="space-y-2">
          {MOVIE_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                if (target) {
                  upsertMedia.mutate(buildMediaPatch(target, { status }));
                }
                setStatusSheet(false);
              }}
              className={cn(
                "press w-full rounded-[14px] px-4 py-3.5 text-left text-[14px] font-semibold",
                entry?.status === status
                  ? "bg-accent text-white"
                  : "bg-card text-ink-dim ring-1 ring-line",
              )}
            >
              {STATUS_LABELS[status]}
            </button>
          ))}
        </div>
        {entry && (
          <SheetButton
            label="Remove from library"
            variant="danger"
            onClick={() => {
              removeMedia.mutate({ id: entry.id, tmdbId: id, mediaType: "movie" });
              setStatusSheet(false);
            }}
          />
        )}
      </Sheet>

      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="Watch history">
        {watches.length === 0 ? (
          <p className="pb-2 text-[13px] text-ink-mute">No viewings logged yet.</p>
        ) : (
          watches.map((watch) => (
            <div
              key={watch.id}
              className="mb-2 flex items-center gap-2 rounded-[14px] bg-card px-3 py-2.5 ring-1 ring-line"
            >
              <input
                type="date"
                value={localDateInputValue(watch.watchedAt)}
                onChange={(e) => {
                  const iso = fromLocalDateInput(e.target.value);
                  if (!iso) return;
                  setEditing(watch.id);
                  updateWatch.mutate({ id: watch.id, watchedAt: iso });
                }}
                className={cn(
                  "flex-1 bg-transparent text-[13px] text-ink outline-none [color-scheme:dark]",
                  editing === watch.id && "text-accent-hi",
                )}
              />
              <button
                type="button"
                onClick={() => handleDeleteWatch(watch.id)}
                aria-label="Delete watch"
                className="press flex h-11 w-11 items-center justify-center rounded-full bg-card-hi"
              >
                <Trash2 size={15} className="text-bad" />
              </button>
            </div>
          ))
        )}
        <SheetButton
          label="Log another viewing"
          variant="primary"
          onClick={() => {
            addWatch.mutate({ movieId: id });
            if (target && entry?.status !== "completed") {
              upsertMedia.mutate(buildMediaPatch(target, { status: "completed" }));
            }
          }}
        />
        <SheetButton label="Done" onClick={() => setHistoryOpen(false)} />
      </Sheet>
    </DetailScreen>
  );
}
