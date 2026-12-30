import { Link, useNavigate } from "@tanstack/react-router";
import { History as HistoryIcon, Trash2 } from "lucide-react";
import { useState } from "react";
import { SecondaryHeader } from "@/modules/frame/components/AppHeader";
import { SecondaryScreen } from "@/modules/frame/components/ScreenShell";
import { Sheet, SheetButton } from "@/modules/frame/components/Sheet";
import { SkeletonListItem } from "@/modules/frame/components/Skeletons";
import { SmartImage } from "@/modules/frame/components/SmartImage";
import { EmptyState } from "@/modules/frame/components/States";
import { useMediaLibrary, useMovieWatches } from "@/modules/frame/hooks/useLibrary";
import {
  buildMediaPatch,
  useRemoveMovieWatch,
  useUnmarkEpisode,
  useUpdateEpisodeWatch,
  useUpdateMovieWatch,
  useUpsertMedia,
} from "@/modules/frame/hooks/useTracking";
import { fromLocalDateInput, localDateInputValue } from "@/modules/frame/lib/utils";
import { posterUrl } from "@/modules/frame/services/tmdb/images";
import { type HistoryEntry, useHistory } from "./useHistory";

const PAGE_SIZE = 100;

/** Chronological history with correction: change the date or drop the entry. */
export function HistoryScreen() {
  const navigate = useNavigate();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { groups, hasMore, total, isLoading } = useHistory(limit);
  const { data: media } = useMediaLibrary();
  const { data: movieWatches } = useMovieWatches();

  const [selected, setSelected] = useState<HistoryEntry | null>(null);
  const [dateDraft, setDateDraft] = useState("");

  const updateEpisode = useUpdateEpisodeWatch();
  const updateMovie = useUpdateMovieWatch();
  const unmarkEpisode = useUnmarkEpisode();
  const removeMovie = useRemoveMovieWatch();
  const upsertMedia = useUpsertMedia();

  function openEntry(entry: HistoryEntry) {
    setSelected(entry);
    setDateDraft(localDateInputValue(entry.watchedAt));
  }

  function changeDate(entry: HistoryEntry, value: string) {
    setDateDraft(value);
    const watchedAt = fromLocalDateInput(value);
    if (!watchedAt) return;
    if (entry.kind === "episode") {
      updateEpisode.mutate({
        id: entry.id,
        watchedAt,
        showId: entry.tmdbId,
        seasonNumber: entry.seasonNumber,
        episodeNumber: entry.episodeNumber,
      });
    } else {
      updateMovie.mutate({ id: entry.id, watchedAt });
    }
  }

  function removeEntry(entry: HistoryEntry) {
    if (entry.kind === "episode") {
      if (entry.seasonNumber !== undefined && entry.episodeNumber !== undefined) {
        unmarkEpisode.mutate({
          showId: entry.tmdbId,
          seasonNumber: entry.seasonNumber,
          episodeNumber: entry.episodeNumber,
        });
      }
      // Unmarking a regular episode reopens a completed show.
      const mediaEntry = (media ?? []).find(
        (m) => m.mediaType === "tv" && m.tmdbId === entry.tmdbId,
      );
      if (mediaEntry && mediaEntry.status === "completed" && (entry.seasonNumber ?? 0) > 0) {
        upsertMedia.mutate(
          buildMediaPatch(
            {
              tmdbId: mediaEntry.tmdbId,
              mediaType: "tv",
              title: mediaEntry.title,
              posterPath: mediaEntry.posterPath || null,
              backdropPath: mediaEntry.backdropPath || null,
            },
            { status: "watching" },
          ),
        );
      }
    } else {
      removeMovie.mutate({ id: entry.id });
      const remaining = (movieWatches ?? []).filter(
        (w) => w.tmdbMovieId === entry.tmdbId && w.id !== entry.id,
      );
      const mediaEntry = (media ?? []).find(
        (m) => m.mediaType === "movie" && m.tmdbId === entry.tmdbId,
      );
      if (remaining.length === 0 && mediaEntry?.status === "completed") {
        upsertMedia.mutate(
          buildMediaPatch(
            {
              tmdbId: mediaEntry.tmdbId,
              mediaType: "movie",
              title: mediaEntry.title,
              posterPath: mediaEntry.posterPath || null,
              backdropPath: mediaEntry.backdropPath || null,
            },
            { status: "watchlist" },
          ),
        );
      }
    }
    setSelected(null);
  }

  function openDetail(entry: HistoryEntry) {
    setSelected(null);
    if (entry.kind === "episode") {
      void navigate({
        to: "/frame/show/$showId",
        params: { showId: String(entry.tmdbId) },
        search: entry.seasonNumber !== undefined ? { season: entry.seasonNumber } : {},
      });
    } else {
      void navigate({
        to: "/frame/movie/$movieId",
        params: { movieId: String(entry.tmdbId) },
      });
    }
  }

  return (
    <SecondaryScreen>
      <SecondaryHeader title="Watch history" fallback="/frame/profile" />

      {isLoading ? (
        <>
          <SkeletonListItem />
          <SkeletonListItem />
        </>
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon size={22} />}
          title="No history yet"
          description="Episodes and films you mark watched show up here, newest first."
          action={
            <Link
              to="/frame/discover"
              className="press rounded-full bg-accent px-5 py-2.5 text-[13px] font-semibold text-white"
            >
              Find something to watch
            </Link>
          }
        />
      ) : (
        <>
          {groups.map((group) => (
            <section key={group.label} className="pt-4">
              <h2 className="px-4 pb-2 text-[12px] font-semibold uppercase tracking-wider text-ink-mute">
                {group.label}
              </h2>
              {group.entries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => openEntry(entry)}
                  className="press flex w-full items-center gap-3 px-4 py-2 text-left"
                >
                  <SmartImage
                    src={posterUrl(entry.posterPath, "w154")}
                    alt={entry.title}
                    rounded="rounded-[10px]"
                    className="h-[66px] w-[44px] shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block line-clamp-1 text-[14px] font-semibold text-ink">
                      {entry.title}
                    </span>
                    <span className="block line-clamp-1 text-[12px] text-ink-mute">
                      {entry.subtitle}
                    </span>
                  </span>
                  <span className="text-[11px] text-ink-mute">
                    {entry.watchedAt.toLocaleTimeString("en-GB", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </button>
              ))}
            </section>
          ))}

          {hasMore && (
            <div className="px-4 pt-5">
              <button
                type="button"
                onClick={() => setLimit((prev) => prev + PAGE_SIZE)}
                className="press w-full rounded-[14px] bg-card px-4 py-3 text-[13px] font-semibold text-accent-hi ring-1 ring-line"
              >
                Load older history ({total - limit} more)
              </button>
            </div>
          )}
        </>
      )}

      <Sheet open={selected !== null} onClose={() => setSelected(null)} title={selected?.title}>
        {selected && (
          <>
            <p className="pb-3 text-[13px] text-ink-mute">{selected.subtitle}</p>
            <label
              htmlFor="watched-date"
              className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-ink-mute"
            >
              Watched on
            </label>
            <input
              id="watched-date"
              type="date"
              value={dateDraft}
              onChange={(e) => changeDate(selected, e.target.value)}
              className="w-full rounded-[14px] bg-card px-4 py-3 text-[14px] text-ink outline-none ring-1 ring-line [color-scheme:dark]"
            />
            <SheetButton
              label={selected.kind === "episode" ? "Open series" : "Open movie"}
              onClick={() => openDetail(selected)}
            />
            <SheetButton
              label="Remove from history"
              variant="danger"
              onClick={() => removeEntry(selected)}
            />
            <SheetButton label="Done" onClick={() => setSelected(null)} />
          </>
        )}
      </Sheet>

      {selected === null && groups.length > 0 && (
        <p className="px-4 pt-6 text-center text-[11.5px] text-ink-mute">
          <Trash2 size={12} className="mr-1 inline" />
          Tap an entry to correct its date or remove it.
        </p>
      )}
    </SecondaryScreen>
  );
}
