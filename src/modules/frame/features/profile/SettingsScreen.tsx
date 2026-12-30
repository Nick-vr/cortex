import { Download, Loader2, Search, Trash2, Upload } from "lucide-react";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { backendId, connected } from "@/core/pocketbase/client";
import { SecondaryHeader } from "@/modules/frame/components/AppHeader";
import { SecondaryScreen } from "@/modules/frame/components/ScreenShell";
import { SmartImage } from "@/modules/frame/components/SmartImage";
import { useSettings } from "@/modules/frame/hooks/useLibrary";
import { useOfflineStatus } from "@/modules/frame/hooks/useOfflineStatus";
import { useProviders } from "@/modules/frame/hooks/useTmdb";
import { useSaveSettings } from "@/modules/frame/hooks/useTracking";
import { clearPersistedCache, queryClient } from "@/modules/frame/lib/queryClient";
import { cn } from "@/modules/frame/lib/utils";
import {
  clearServerCache,
  exportData,
  importData,
} from "@/modules/frame/services/pocketbase/tracking";
import { logoUrl } from "@/modules/frame/services/tmdb/images";
import type { ExportPayload } from "@/modules/frame/types";

const APP_VERSION = "0.1.0";

const COUNTRIES = [
  { code: "BE", label: "Belgium" },
  { code: "NL", label: "Netherlands" },
  { code: "FR", label: "France" },
  { code: "DE", label: "Germany" },
  { code: "GB", label: "United Kingdom" },
  { code: "US", label: "United States" },
];

export function SettingsScreen() {
  const { data: settings } = useSettings();
  const saveSettings = useSaveSettings();
  const { pendingCount } = useOfflineStatus();
  const { data: tvProviders } = useProviders("tv", settings?.streamingCountry);
  const { data: movieProviders } = useProviders("movie", settings?.streamingCountry);

  const [busy, setBusy] = useState<null | "export" | "import" | "cache">(null);
  const [message, setMessage] = useState<string | null>(null);
  const [providerSearch, setProviderSearch] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);

  const providers = useMemo(() => {
    const byId = new Map(
      [...(tvProviders?.items ?? []), ...(movieProviders?.items ?? [])].map((provider) => [
        provider.id,
        provider,
      ]),
    );
    return Array.from(byId.values());
  }, [tvProviders, movieProviders]);
  const visibleProviders = providers.filter((provider) =>
    provider.name.toLowerCase().includes(providerSearch.trim().toLowerCase()),
  );

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [message]);

  function toggleProvider(id: number) {
    if (!settings) return;
    const current = settings.preferredProviders ?? [];
    const next = current.includes(id) ? current.filter((p) => p !== id) : [...current, id];
    saveSettings.mutate({ id: settings.id, patch: { preferredProviders: next } });
  }

  async function handleExport() {
    setBusy("export");
    try {
      const payload = await exportData();
      const json = JSON.stringify(payload, null, 2);
      const fileName = `watchdeck-export-${payload.exportedAt.slice(0, 10)}.json`;

      const blob = new Blob([json], { type: "application/json" });
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = fileName;
      anchor.click();
      URL.revokeObjectURL(href);
      setMessage("Export downloaded");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!window.confirm("Merge this backup into your library?")) return;
    setBusy("import");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ExportPayload>;
      if (parsed.version !== 1 || !Array.isArray(parsed.media)) {
        throw new Error("Invalid WatchDeck backup file.");
      }
      const res = await importData(parsed as ExportPayload);
      await queryClient.invalidateQueries();
      const total =
        (res.imported.media ?? 0) +
        (res.imported.episodeWatches ?? 0) +
        (res.imported.movieWatches ?? 0);
      setMessage(`Restored ${total} records from backup`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Import failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleClearCache() {
    setBusy("cache");
    try {
      await clearPersistedCache();
      let serverCleared = true;
      try {
        await clearServerCache();
      } catch {
        serverCleared = false;
      }
      setMessage(
        serverCleared
          ? pendingCount > 0
            ? "Cache cleared (queued offline writes kept)"
            : "Local & server cache cleared"
          : "Local cache cleared (server unreachable)",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <SecondaryScreen>
      <SecondaryHeader title="Settings" fallback="/frame/profile" />

      <Section title="Streaming region">
        <div className="flex flex-wrap gap-2">
          {COUNTRIES.map((country) => (
            <button
              key={country.code}
              type="button"
              onClick={() =>
                settings &&
                saveSettings.mutate({
                  id: settings.id,
                  patch: { streamingCountry: country.code },
                })
              }
              className={cn(
                "press min-h-11 rounded-full px-3.5 text-[12px] font-semibold transition-colors duration-150",
                settings?.streamingCountry === country.code
                  ? "bg-accent text-white"
                  : "bg-card text-ink-dim ring-1 ring-line",
              )}
            >
              {country.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Preferred providers">
        <label className="mb-3 flex items-center gap-2 rounded-[14px] bg-card px-3.5 py-2.5 ring-1 ring-line focus-within:ring-[color:var(--color-accent-line)]">
          <Search size={15} className="shrink-0 text-ink-mute" />
          <input
            value={providerSearch}
            onChange={(event) => setProviderSearch(event.target.value)}
            placeholder="Find a provider"
            aria-label="Find a provider"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-mute"
          />
        </label>
        <div className="scroll-x flex gap-2.5 pb-1">
          {visibleProviders.map((provider) => {
            const active = settings?.preferredProviders?.includes(provider.id);
            return (
              <button
                key={provider.id}
                type="button"
                aria-pressed={Boolean(active)}
                onClick={() => toggleProvider(provider.id)}
                className="press flex shrink-0 flex-col items-center gap-1.5"
              >
                <SmartImage
                  src={logoUrl(provider.logoPath, "w154")}
                  alt={provider.name}
                  rounded="rounded-[14px]"
                  className={cn(
                    "h-[48px] w-[48px] ring-1",
                    active ? "ring-2 ring-[color:var(--color-accent)]" : "ring-line",
                  )}
                />
                <span className="w-[58px] text-center text-[10px] leading-tight text-ink-mute line-clamp-2">
                  {provider.name}
                </span>
              </button>
            );
          })}
        </div>
        {visibleProviders.length === 0 && (tvProviders || movieProviders) && (
          <p className="py-3 text-center text-[12px] text-ink-mute">
            No providers match “{providerSearch.trim()}”.
          </p>
        )}
      </Section>

      <Section title="Data">
        <button
          type="button"
          onClick={handleExport}
          disabled={busy !== null}
          className="press mb-2 flex w-full items-center gap-3 rounded-[14px] bg-card px-4 py-3.5 ring-1 ring-line disabled:opacity-50"
        >
          {busy === "export" ? (
            <Loader2 size={17} className="animate-spin text-accent-hi" />
          ) : (
            <Download size={17} className="text-accent-hi" />
          )}
          <span className="flex-1 text-left text-[14px] font-semibold text-ink">
            Export my data (JSON)
          </span>
        </button>

        <input
          ref={importInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => importInputRef.current?.click()}
          disabled={busy !== null || pendingCount > 0 || import.meta.env.DEV}
          className="press mb-2 flex w-full items-center gap-3 rounded-[14px] bg-card px-4 py-3.5 ring-1 ring-line disabled:opacity-50"
        >
          {busy === "import" ? (
            <Loader2 size={17} className="animate-spin text-accent-hi" />
          ) : (
            <Upload size={17} className="text-accent-hi" />
          )}
          <span className="flex-1 text-left text-[14px] font-semibold text-ink">
            Import backup (JSON)
          </span>
        </button>

        <button
          type="button"
          onClick={handleClearCache}
          disabled={busy !== null || import.meta.env.DEV}
          className="press flex w-full items-center gap-3 rounded-[14px] bg-card px-4 py-3.5 ring-1 ring-line disabled:opacity-50"
        >
          {busy === "cache" ? (
            <Loader2 size={17} className="animate-spin text-ink-mute" />
          ) : (
            <Trash2 size={17} className="text-ink-mute" />
          )}
          <span className="flex-1 text-left text-[14px] font-semibold text-ink">
            Clear local & server cache
          </span>
        </button>

        <p className="mt-2 text-[11.5px] leading-relaxed text-ink-mute">
          Your tracking data stays on the Pi. Clearing the cache only drops TMDB metadata, which is
          refetched on demand (queued offline changes are kept).
        </p>
      </Section>

      <Section title="About">
        <div className="rounded-[14px] bg-card px-4 py-3.5 ring-1 ring-line">
          <Row label="Version" value={APP_VERSION} />
          <Row label="Server" value={connected ? new URL(backendId).host : "Disconnected"} />
        </div>
      </Section>

      {message && (
        <div
          role="status"
          className="fixed bottom-[calc(var(--safe-bottom)+1rem)] left-[max(1rem,var(--safe-left))] right-[max(1rem,var(--safe-right))] z-50 mx-auto max-w-[488px] rounded-[14px] bg-card-hi px-4 py-3 text-center text-[13px] text-ink shadow-[var(--shadow-card)] ring-1 ring-line fade-in"
        >
          {message}
        </div>
      )}
    </SecondaryScreen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="px-4 pt-5">
      <h2 className="pb-2.5 text-[12px] font-semibold uppercase tracking-wider text-ink-mute">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-[13px] text-ink-mute">{label}</span>
      <span className="max-w-[60%] truncate text-[13px] font-medium text-ink">{value}</span>
    </div>
  );
}
