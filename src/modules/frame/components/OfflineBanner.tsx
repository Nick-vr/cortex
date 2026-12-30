import { CloudOff, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { probeNow } from "@/core/offline/reachability";
import { useOfflineStatus } from "@/modules/frame/hooks/useOfflineStatus";
import { queryClient } from "@/modules/frame/lib/queryClient";

/**
 * Compact status pill shown only when the Pi is unreachable (or writes are
 * queued). Sits cleanly above the bottom bar without pushing screen layouts.
 */
export function OfflineBanner({ hasBottomTabs }: { hasBottomTabs: boolean }) {
  const { isOnline, pendingCount } = useOfflineStatus();
  const [probing, setProbing] = useState(false);

  if (isOnline && pendingCount === 0) return null;

  async function retry() {
    if (probing) return;
    setProbing(true);
    try {
      const ok = await probeNow();
      if (ok) void queryClient.resumePausedMutations();
    } finally {
      setProbing(false);
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4"
      style={{
        bottom: hasBottomTabs
          ? "calc(var(--tab-bar-height) + var(--safe-bottom) + 0.625rem)"
          : "calc(var(--safe-bottom) + 0.75rem)",
      }}
    >
      <button
        type="button"
        onClick={retry}
        disabled={probing}
        className="press pointer-events-auto flex max-w-[460px] items-center gap-2 rounded-full bg-raised/95 px-3.5 py-2 text-[11.5px] font-medium text-ink shadow-[var(--shadow-card)] ring-1 ring-warn/35 backdrop-blur-xl"
      >
        {!isOnline ? (
          <CloudOff size={14} className="shrink-0 text-warn" />
        ) : (
          <Loader2 size={14} className="shrink-0 animate-spin text-accent-hi" />
        )}
        <span className="truncate text-ink-dim">
          {!isOnline
            ? pendingCount > 0
              ? `Offline · ${pendingCount} change${pendingCount === 1 ? "" : "s"} queued`
              : "Offline · showing cached data"
            : `Syncing ${pendingCount} change${pendingCount === 1 ? "" : "s"}…`}
        </span>
        {!isOnline && (
          <span className="ml-1 flex shrink-0 items-center gap-1 font-semibold text-warn">
            {probing ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            Retry
          </span>
        )}
      </button>
    </div>
  );
}
