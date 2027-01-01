import { QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { reportNetworkFailure } from "@/core/offline/reachability";
import { flush, restore } from "@/core/offline/restore";
import { backendId, isConfigured, pb } from "@/core/pocketbase/client";
import { queryClient } from "@/core/query/client";
import { modules } from "../module-registry";
import { Account } from "../settings/Account";
export function Session({ children }: { children: ReactNode }) {
  const [ready, set] = useState(false);
  const [error, warn] = useState("");
  const [locked, setLocked] = useState(false);
  const restart = useCallback(async () => {
    try {
      await flush();
      location.reload();
    } catch {
      warn("Storage unavailable. Keep this window open and retry saving.");
    }
  }, []);
  useEffect(() => {
    const id = pb.authStore.record?.id;
    if (!isConfigured() || !id) {
      set(true);
      return;
    }
    const failed = () => warn("Storage unavailable. Keep this window open until synced.");
    const rejected = () =>
      warn(
        import.meta.env.DEV
          ? "Development is read-only. Changes were not saved."
          : "Server rejected a change. Check your data before retrying.",
      );
    window.addEventListener("cortex:storage", failed);
    window.addEventListener("cortex:rejected", rejected);
    pb.authStore.onChange((_, user) => {
      if (user?.id !== id || !isConfigured()) {
        reportNetworkFailure();
        setLocked(true);
        void restart();
      }
    });
    async function start() {
      await restore(String(id), async (key) => {
        const mod = modules.find((m) => m.id === key);
        if (!mod) throw Error("Missing module for pending changes");
        await mod.register();
      });
      set(true);
    }
    // One writer per browser profile keeps old snapshots from overwriting newer writes.
    void navigator.locks
      .request(`cortex:${backendId}:${id}`, { ifAvailable: true }, async (lock) => {
        if (!lock) {
          warn("CORTEX is open in another tab. Close it and reload.");
          return;
        }
        await start();
        await new Promise<void>((resolve) =>
          window.addEventListener("pagehide", () => resolve(), { once: true }),
        );
      })
      .catch(() => warn("Could not restore local changes. Reload to try again."));
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) location.reload();
    });
  }, [restart]);
  if (locked)
    return (
      <main className="center">
        {error || "Session ended. Saving pending changes…"}
        <button type="button" onClick={restart}>
          Save and reopen
        </button>
      </main>
    );
  if (!ready) return <main className="center">{error || "Opening…"}</main>;
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {error && (
        <aside role="alert" className="update">
          {error}
          <button type="button" onClick={() => warn("")}>
            Close
          </button>
        </aside>
      )}
    </QueryClientProvider>
  );
}
export function Private({ children }: { children: ReactNode }) {
  return isConfigured() ? children : <Account />;
}
