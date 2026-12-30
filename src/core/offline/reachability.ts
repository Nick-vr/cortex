import { onlineManager } from "@tanstack/react-query";
import { pingServer, setTransportFailureHandler } from "@/core/pocketbase/client";

/**
 * "Online" for this app means *the Pi answers*, not that the phone has a
 * network. On mobile data with Tailscale down the browser still reports
 * navigator.onLine === true, and without this the write queue would fail
 * instead of parking until the server comes back.
 */

const ONLINE_INTERVAL = 60_000;
const OFFLINE_INTERVAL = 15_000;

let timer: ReturnType<typeof setTimeout> | undefined;
let probing: Promise<boolean> | null = null;
let started = false;

/**
 * Anything that talks to the Pi calls this when a request dies at the transport
 * level. Flipping the shared state offline immediately is what makes TanStack
 * *pause* a failing write instead of burning through retries -- and all pending
 * mutations get persisted, so this is what allows a queued change to survive an
 * app restart.
 */
export function reportNetworkFailure(): void {
  if (onlineManager.isOnline()) onlineManager.setOnline(false);
  schedule();
}

export function errorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

/** True for errors that mean "the server did not answer", not "it said no". */
export function isTransportError(error: unknown): boolean {
  if (error instanceof TypeError) return true; // fetch() itself failed
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (error && typeof error === "object" && (error as { name?: string }).name === "AbortError") {
    return true;
  }
  const status = errorStatus(error);
  return status === 0; // PocketBase SDK reports network failures as status 0
}

/** True for deterministic 4xx client errors (except 408/429) that should not retry. */
export function isClientError(error: unknown): boolean {
  const status = errorStatus(error);
  if (status === undefined) return false;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** Checks the server once and updates the shared online state. */
export async function probeNow(): Promise<boolean> {
  if (!navigator.onLine) {
    reportNetworkFailure();
    return false;
  }
  if (probing) return probing;
  probing = (async () => {
    try {
      const reachable = (await pingServer()) && navigator.onLine;
      onlineManager.setOnline(reachable);
      return reachable;
    } finally {
      probing = null;
      schedule();
    }
  })();
  return probing;
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(
    () => void probeNow(),
    onlineManager.isOnline() ? ONLINE_INTERVAL : OFFLINE_INTERVAL,
  );
}

const onVisibilityChange = () => {
  if (document.visibilityState === "visible") void probeNow();
};
const onOnline = () => void probeNow();
const onOffline = () => onlineManager.setOnline(false);

export function startReachabilityWatch(): Promise<boolean> {
  setTransportFailureHandler(reportNetworkFailure);

  if (!started) {
    started = true;
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
  }

  return probeNow();
}

export function stopReachabilityWatch(): void {
  clearTimeout(timer);
  if (started) {
    started = false;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
  }
}
