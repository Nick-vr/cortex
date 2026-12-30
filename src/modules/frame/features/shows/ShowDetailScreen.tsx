import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Check, Ellipsis, Heart, ListPlus, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { DetailHeader } from "@/modules/frame/components/AppHeader";
import { CastRow } from "@/modules/frame/components/CastRow";
import { EpisodeRow } from "@/modules/frame/components/EpisodeRow";
import { HorizontalMediaRow } from "@/modules/frame/components/HorizontalMediaRow";
import { ActionPill, MediaActions } from "@/modules/frame/components/MediaActions";
import { MediaHero } from "@/modules/frame/components/MediaHero";
import { ProgressBar } from "@/modules/frame/components/ProgressBar";
import { ProviderRow } from "@/modules/frame/components/ProviderRow";
import { RatingSheet } from "@/modules/frame/components/RatingSheet";
import { DetailScreen } from "@/modules/frame/components/ScreenShell";
import { SeasonTabs } from "@/modules/frame/components/SeasonTabs";
import { Sheet, SheetButton } from "@/modules/frame/components/Sheet";
import { Shimmer, SkeletonListItem } from "@/modules/frame/components/Skeletons";
import { ErrorState } from "@/modules/frame/components/States";
import {
  computeProgress,
  hasAired,
  isSeriesComplete,
  unwatchedBefore,
  unwatchedInSeason,
  watchedKeysFor,
  watchKey,
} from "@/modules/frame/features/episodes/progress";
import { useEpisodeWatches, useMediaEntry, watchesForShow } from "@/modules/frame/hooks/useLibrary";
import { useShowDetail, useShowEpisodes } from "@/modules/frame/hooks/useTmdb";
import {
  buildMediaPatch,
  STATUS_LABELS,
  useMarkEpisode,
  useMarkEpisodes,
  useRemoveMedia,
  useUnmarkEpisode,
  useUnmarkEpisodesByKey,
  useUpdateEpisodeWatch,
  useUpsertMedia,
} from "@/modules/frame/hooks/useTracking";
import {
  cn,
  episodeCode,
  formatDate,
  formatRuntime,
  fromLocalDateInput,
  localDateInputValue,
  yearRange,
} from "@/modules/frame/lib/utils";
import type { FlatEpisode, MediaStatus } from "@/modules/frame/types";

const SHOW_STATUSES: MediaStatus[] = ["watching", "watchlist", "paused", "dropped", "completed"];

export function ShowDetailScreen() {
  const { showId } = useParams({ from: "/frame/show/$showId" });
  const search = useSearch({ from: "/frame/show/$showId" }) as { season?: number };
  const navigate = useNavigate();
  const id = Number(showId);
  const validId = Number.isInteger(id) && id > 0;

  const { data: show, isLoading, isError, refetch } = useShowDetail(validId ? id : 0);
  const {
    data: episodeData,
    isLoading: episodesLoading,
    isError: episodesError,
    refetch: refetchEpisodes,
  } = useShowEpisodes(validId ? id : 0);
  const { data: watches } = useEpisodeWatches();
  const entry = useMediaEntry(id, "tv");

  const upsertMedia = useUpsertMedia();
  const removeMedia = useRemoveMedia();
  const markEpisode = useMarkEpisode();
  const unmarkEpisode = useUnmarkEpisode();
  const markEpisodes = useMarkEpisodes();
  const unmarkEpisodesByKey = useUnmarkEpisodesByKey();
  const updateEpisodeWatch = useUpdateEpisodeWatch();

  const [bulkSheet, setBulkSheet] = useState(false);
  const [statusSheet, setStatusSheet] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [activeEpisode, setActiveEpisode] = useState<FlatEpisode | null>(null);
  const [seasonSelection, setSeasonSelection] = useState<{
    showId: number;
    season: number;
  } | null>(null);

  const showWatches = useMemo(() => watchesForShow(watches, id), [watches, id]);
  const watchedKeys = useMemo(() => watchedKeysFor(id, watches ?? []), [id, watches]);
  const progress = useMemo(
    () => computeProgress(episodeData, watchedKeys),
    [episodeData, watchedKeys],
  );

  const seasons = useMemo(
    () =>
      (show?.seasons ?? [])
        .filter((s) => s.episodeCount > 0)
        .sort((a, b) => a.seasonNumber - b.seasonNumber),
    [show],
  );

  const defaultSeason =
    search.season ??
    progress.next?.seasonNumber ??
    seasons.find((s) => s.seasonNumber > 0)?.seasonNumber ??
    seasons[0]?.seasonNumber ??
    1;
  const selectedSeason = seasonSelection?.showId === id ? seasonSelection.season : null;
  const activeSeason = selectedSeason ?? defaultSeason;

  const seasonEpisodes = useMemo(
    () => (episodeData?.episodes ?? []).filter((e) => e.seasonNumber === activeSeason),
    [episodeData, activeSeason],
  );

  const unwatchedSeasonEpisodes = useMemo(
    () => (episodeData ? unwatchedInSeason(episodeData.episodes, activeSeason, watchedKeys) : []),
    [episodeData, activeSeason, watchedKeys],
  );

  const watchedSeasonEpisodes = useMemo(
    () =>
      seasonEpisodes.filter((ep) => watchedKeys.has(watchKey(ep.seasonNumber, ep.episodeNumber))),
    [seasonEpisodes, watchedKeys],
  );

  const seasonRuntime = seasonEpisodes.reduce(
    (total, ep) => total + (ep.runtime || episodeData?.episodeRunTime || 0),
    0,
  );

  const target = show
    ? {
        tmdbId: id,
        mediaType: "tv" as const,
        title: show.title,
        posterPath: show.posterPath,
        backdropPath: show.backdropPath,
      }
    : null;

  const activeEpisodeKey = activeEpisode
    ? watchKey(activeEpisode.seasonNumber, activeEpisode.episodeNumber)
    : null;
  const activeEpisodeWatched = activeEpisodeKey ? watchedKeys.has(activeEpisodeKey) : false;
  const activeEpisodeRecord = activeEpisode
    ? showWatches.find(
        (w) =>
          w.seasonNumber === activeEpisode.seasonNumber &&
          w.episodeNumber === activeEpisode.episodeNumber,
      )
    : undefined;
  const previousUnwatched = useMemo(() => {
    if (!activeEpisode || !episodeData || activeEpisode.seasonNumber <= 0) return [];
    return unwatchedBefore(episodeData.episodes, activeEpisode, watchedKeys);
  }, [activeEpisode, episodeData, watchedKeys]);

  function setStatus(status: MediaStatus) {
    if (!target) return;
    upsertMedia.mutate(buildMediaPatch(target, { status }));
  }

  function handlePrimaryStatusClick() {
    if (!target) return;
    if (
      entry?.status === "completed" ||
      entry?.status === "paused" ||
      entry?.status === "dropped"
    ) {
      setStatusSheet(true);
      return;
    }
    if (entry?.status === "watching") {
      setStatusSheet(true);
      return;
    }
    setStatus("watching");
  }

  function handleWatchlistClick() {
    if (!target) return;
    if (entry?.status === "watchlist") {
      setStatusSheet(true);
      return;
    }
    setStatus("watchlist");
  }

  function toggleFavourite() {
    if (!target) return;
    upsertMedia.mutate(
      buildMediaPatch(target, {
        favourite: !entry?.favourite,
        status: entry?.status ?? "watchlist",
      }),
    );
  }

  function toggleEpisode(episode: FlatEpisode) {
    const key = watchKey(episode.seasonNumber, episode.episodeNumber);
    const isWatched = watchedKeys.has(key);

    if (isWatched) {
      unmarkEpisode.mutate({
        showId: id,
        seasonNumber: episode.seasonNumber,
        episodeNumber: episode.episodeNumber,
      });

      // Unchecking any regular episode reopens a completed series.
      if (target && entry?.status === "completed" && episode.seasonNumber > 0) {
        upsertMedia.mutate(buildMediaPatch(target, { status: "watching" }));
      }
      return;
    }

    markEpisode.mutate({
      showId: id,
      seasonNumber: episode.seasonNumber,
      episodeNumber: episode.episodeNumber,
    });

    const nextWatchedKeys = new Set(watchedKeys).add(key);
    const nextStatus = isSeriesComplete(episodeData, nextWatchedKeys) ? "completed" : "watching";

    // The final checkmark completes a finished series; ongoing shows remain
    // Watching even when the viewer is fully caught up.
    if (target && entry?.status !== nextStatus) {
      upsertMedia.mutate(buildMediaPatch(target, { status: nextStatus }));
    }
  }

  function confirmMarkSeason() {
    if (!episodeData || unwatchedSeasonEpisodes.length === 0) {
      setBulkSheet(false);
      return;
    }

    markEpisodes.mutate({ showId: id, episodes: unwatchedSeasonEpisodes });

    const nextWatchedKeys = new Set(watchedKeys);
    for (const episode of unwatchedSeasonEpisodes) {
      nextWatchedKeys.add(watchKey(episode.seasonNumber, episode.episodeNumber));
    }
    const nextStatus = isSeriesComplete(episodeData, nextWatchedKeys) ? "completed" : "watching";

    if (target && entry?.status !== nextStatus) {
      upsertMedia.mutate(buildMediaPatch(target, { status: nextStatus }));
    }

    setBulkSheet(false);
  }

  function confirmUnmarkSeason() {
    if (watchedSeasonEpisodes.length === 0) {
      setBulkSheet(false);
      return;
    }

    unmarkEpisodesByKey.mutate({
      showId: id,
      episodes: watchedSeasonEpisodes.map((ep) => ({
        seasonNumber: ep.seasonNumber,
        episodeNumber: ep.episodeNumber,
      })),
    });

    if (target && entry?.status === "completed" && activeSeason > 0) {
      upsertMedia.mutate(buildMediaPatch(target, { status: "watching" }));
    }

    setBulkSheet(false);
  }

  function markPreviousAndCurrent(episode: FlatEpisode) {
    if (!episodeData) return;
    const toMark = [...previousUnwatched];
    if (!activeEpisodeWatched && hasAired(episode)) {
      toMark.push(episode);
    }
    if (toMark.length === 0) return;

    markEpisodes.mutate({ showId: id, episodes: toMark });

    const nextWatchedKeys = new Set(watchedKeys);
    for (const ep of toMark) {
      nextWatchedKeys.add(watchKey(ep.seasonNumber, ep.episodeNumber));
    }
    const nextStatus = isSeriesComplete(episodeData, nextWatchedKeys) ? "completed" : "watching";

    if (target && entry?.status !== nextStatus) {
      upsertMedia.mutate(buildMediaPatch(target, { status: nextStatus }));
    }
    setActiveEpisode(null);
  }

  if (!validId || isError) {
    return (
      <DetailScreen>
        <DetailHeader />
        <div className="pt-[calc(var(--safe-top)+4.5rem)]">
          <ErrorState
            title={validId ? "Could not load this series" : "Invalid series link"}
            description={
              validId
                ? "The Pi may be unreachable. Cached data will be used when available."
                : "This show ID is not valid."
            }
            onRetry={validId ? () => refetch() : undefined}
          />
        </div>
      </DetailScreen>
    );
  }

  if (isLoading || !show) {
    return (
      <DetailScreen>
        <DetailHeader />
        <Shimmer className="detail-hero-art aspect-[16/10] w-full rounded-none" />
        <div className="space-y-3 p-4">
          <Shimmer className="h-6 w-2/3" />
          <Shimmer className="h-3 w-1/3" />
          <SkeletonListItem />
          <SkeletonListItem />
        </div>
      </DetailScreen>
    );
  }

  const primaryLabel =
    entry?.status === "completed" || entry?.status === "paused" || entry?.status === "dropped"
      ? STATUS_LABELS[entry.status]
      : "Watching";
  const primaryActive =
    entry?.status === "watching" ||
    entry?.status === "completed" ||
    entry?.status === "paused" ||
    entry?.status === "dropped";

  const hasBulkActions = unwatchedSeasonEpisodes.length > 0 || watchedSeasonEpisodes.length > 0;

  return (
    <DetailScreen>
      <DetailHeader title={show.title} />
      <MediaHero
        title={show.title}
        backdropPath={show.backdropPath}
        posterPath={show.posterPath}
        meta={yearRange(show.year, show.endYear, show.inProduction)}
        genres={show.genres.map((g) => g.name).join(" • ")}
        score={show.voteAverage}
      />

      <MediaActions>
        <ActionPill
          icon={Check}
          label={primaryLabel}
          active={primaryActive}
          onClick={handlePrimaryStatusClick}
          className="flex-1"
        />
        <ActionPill
          icon={ListPlus}
          label="Watchlist"
          active={entry?.status === "watchlist"}
          onClick={handleWatchlistClick}
          className="flex-1"
        />
        <ActionPill
          icon={Heart}
          label="Favourite"
          iconOnly
          active={entry?.favourite}
          onClick={toggleFavourite}
        />
        <ActionPill
          icon={Ellipsis}
          label="More status options"
          iconOnly
          onClick={() => setStatusSheet(true)}
        />
      </MediaActions>

      <div className="px-4 pt-3">
        <button
          type="button"
          onClick={() => setRatingOpen(true)}
          className="press flex w-full items-center justify-between rounded-[14px] bg-card px-4 py-3 ring-1 ring-line"
        >
          <span className="flex items-center gap-2 text-[13px] font-medium text-ink-dim">
            <Star
              size={15}
              className={cn(entry?.rating ? "fill-accent-hi text-accent-hi" : "text-ink-mute")}
            />
            My rating
          </span>
          <span className="text-[13px] font-semibold text-ink">
            {entry?.rating ? `${entry.rating}/10` : "Rate"}
          </span>
        </button>
      </div>

      {progress.totalAired > 0 && (
        <div className="px-4 pt-4">
          <div className="flex items-center justify-between text-[12px] font-medium text-ink-mute">
            <span>
              {progress.watchedAired}/{progress.totalAired} watched
            </span>
            <span className="text-accent-hi">{progress.percent}%</span>
          </div>
          <ProgressBar value={progress.ratio} className="mt-2" />
        </div>
      )}

      {show.overview && (
        <p className="px-4 pt-4 text-[13px] leading-relaxed text-ink-dim">{show.overview}</p>
      )}

      <ProviderRow providers={show.providers} />

      {seasons.length > 0 && (
        <>
          <SeasonTabs
            seasons={seasons}
            selected={activeSeason}
            onSelect={(season) => {
              setSeasonSelection({ showId: id, season });
              navigate({
                to: "/frame/show/$showId",
                params: { showId },
                search: { season },
                replace: true,
              });
            }}
          />

          <div className="flex items-center justify-between px-4 pb-3">
            <span className="text-[13px] font-medium text-ink-dim">
              {seasonEpisodes.length} Episode{seasonEpisodes.length === 1 ? "" : "s"}
            </span>
            <div className="flex items-center gap-3">
              {seasonRuntime > 0 && (
                <span className="text-[12px] text-ink-mute">{formatRuntime(seasonRuntime)}</span>
              )}
              {hasBulkActions && (
                <button
                  type="button"
                  onClick={() => setBulkSheet(true)}
                  className="press text-[12px] font-semibold text-accent-hi"
                >
                  {unwatchedSeasonEpisodes.length > 0 ? "Mark season" : "Season watched"}
                </button>
              )}
            </div>
          </div>

          {episodesError && !episodeData ? (
            <div className="mx-4 rounded-[16px] bg-card p-4 ring-1 ring-line">
              <p className="text-[13px] font-medium text-ink-dim">
                Could not load episodes for this series.
              </p>
              <button
                type="button"
                onClick={() => refetchEpisodes()}
                className="press mt-2.5 rounded-full bg-accent px-4 py-2 text-[12px] font-semibold text-white"
              >
                Retry episodes
              </button>
            </div>
          ) : episodesLoading && !episodeData ? (
            <div className="px-4">
              <SkeletonListItem />
              <SkeletonListItem />
            </div>
          ) : seasonEpisodes.length === 0 ? (
            <p className="px-4 py-4 text-[13px] text-ink-mute">
              No episodes listed for {activeSeason === 0 ? "Specials" : `Season ${activeSeason}`}.
            </p>
          ) : (
            seasonEpisodes.map((episode) => {
              const key = watchKey(episode.seasonNumber, episode.episodeNumber);
              const isNext =
                progress.next?.seasonNumber === episode.seasonNumber &&
                progress.next?.episodeNumber === episode.episodeNumber;

              return (
                <EpisodeRow
                  key={key}
                  episode={episode}
                  watched={watchedKeys.has(key)}
                  isNext={isNext}
                  aired={hasAired(episode)}
                  onToggle={() => toggleEpisode(episode)}
                  onSelect={() => setActiveEpisode(episode)}
                />
              );
            })
          )}
        </>
      )}

      <CastRow cast={show.cast} />

      <HorizontalMediaRow title="More like this" items={show.recommendations} />

      <Sheet
        open={bulkSheet}
        onClose={() => setBulkSheet(false)}
        title={activeSeason === 0 ? "Specials" : `Season ${activeSeason}`}
      >
        <p className="pb-2 text-[13px] leading-relaxed text-ink-mute">
          {unwatchedSeasonEpisodes.length > 0
            ? `${unwatchedSeasonEpisodes.length} aired episode${
                unwatchedSeasonEpisodes.length === 1 ? "" : "s"
              } left to mark in ${activeSeason === 0 ? "Specials" : `Season ${activeSeason}`}.`
            : `All aired episodes of ${
                activeSeason === 0 ? "Specials" : `Season ${activeSeason}`
              } are marked watched.`}
        </p>
        {unwatchedSeasonEpisodes.length > 0 && (
          <SheetButton
            label={`Mark ${unwatchedSeasonEpisodes.length} episode${
              unwatchedSeasonEpisodes.length === 1 ? "" : "s"
            } watched`}
            variant="primary"
            onClick={confirmMarkSeason}
          />
        )}
        {watchedSeasonEpisodes.length > 0 && (
          <SheetButton
            label={`Unmark ${watchedSeasonEpisodes.length} watched episode${
              watchedSeasonEpisodes.length === 1 ? "" : "s"
            }`}
            variant="danger"
            onClick={confirmUnmarkSeason}
          />
        )}
        <SheetButton label="Cancel" onClick={() => setBulkSheet(false)} />
      </Sheet>

      <Sheet open={statusSheet} onClose={() => setStatusSheet(false)} title="Library status">
        <div className="space-y-2">
          {SHOW_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setStatus(status);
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
              removeMedia.mutate({ id: entry.id, tmdbId: id, mediaType: "tv" });
              setStatusSheet(false);
            }}
          />
        )}
      </Sheet>

      <Sheet
        open={activeEpisode !== null}
        onClose={() => setActiveEpisode(null)}
        title={
          activeEpisode
            ? `${episodeCode(activeEpisode.seasonNumber, activeEpisode.episodeNumber)} · ${
                activeEpisode.name
              }`
            : undefined
        }
      >
        {activeEpisode && (
          <>
            <p className="text-[12px] text-ink-mute">
              {[
                formatRuntime(activeEpisode.runtime || episodeData?.episodeRunTime),
                activeEpisode.airDate
                  ? hasAired(activeEpisode)
                    ? `Aired ${formatDate(activeEpisode.airDate)}`
                    : `Airs ${formatDate(activeEpisode.airDate)}`
                  : "Air date TBA",
              ]
                .filter(Boolean)
                .join(" • ")}
            </p>
            {activeEpisode.overview ? (
              <p className="mt-2.5 pb-2 text-[13px] leading-relaxed text-ink-dim">
                {activeEpisode.overview}
              </p>
            ) : (
              <p className="mt-2.5 pb-2 text-[12.5px] italic text-ink-mute">
                No synopsis available.
              </p>
            )}

            {activeEpisodeWatched && activeEpisodeRecord && (
              <div className="mb-2 mt-1">
                <label
                  htmlFor="watched-date"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-ink-mute"
                >
                  Watched on
                </label>
                <input
                  id="watched-date"
                  type="date"
                  value={localDateInputValue(activeEpisodeRecord.watchedAt)}
                  onChange={(event) => {
                    const iso = fromLocalDateInput(event.target.value);
                    if (!iso) return;
                    updateEpisodeWatch.mutate({
                      id: activeEpisodeRecord.id,
                      watchedAt: iso,
                      showId: id,
                      seasonNumber: activeEpisode.seasonNumber,
                      episodeNumber: activeEpisode.episodeNumber,
                    });
                  }}
                  className="w-full rounded-[14px] bg-card px-4 py-3 text-[14px] text-ink outline-none ring-1 ring-line [color-scheme:dark]"
                />
              </div>
            )}

            {(hasAired(activeEpisode) || activeEpisodeWatched) && (
              <SheetButton
                label={activeEpisodeWatched ? "Mark as unwatched" : "Mark as watched"}
                variant={activeEpisodeWatched ? "danger" : "primary"}
                onClick={() => {
                  toggleEpisode(activeEpisode);
                  setActiveEpisode(null);
                }}
              />
            )}

            {previousUnwatched.length > 0 && (
              <SheetButton
                label={
                  activeEpisodeWatched
                    ? `Mark ${previousUnwatched.length} previous episode${
                        previousUnwatched.length === 1 ? "" : "s"
                      } watched`
                    : `Mark this & ${previousUnwatched.length} previous watched`
                }
                onClick={() => markPreviousAndCurrent(activeEpisode)}
              />
            )}
          </>
        )}
      </Sheet>

      <RatingSheet
        open={ratingOpen}
        current={entry?.rating ?? null}
        onClose={() => setRatingOpen(false)}
        onSelect={(rating) => {
          if (target) {
            upsertMedia.mutate(
              buildMediaPatch(target, {
                rating,
                status: entry?.status ?? "watching",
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
    </DetailScreen>
  );
}
