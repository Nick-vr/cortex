import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { pendingMutationCount } from "@/modules/frame/lib/mutations";
import { queryClient } from "@/modules/frame/lib/queryClient";

function subscribeOnline(onStoreChange: () => void) {
  return onlineManager.subscribe(onStoreChange);
}

function getOnlineSnapshot() {
  return onlineManager.isOnline();
}

function subscribePending(onStoreChange: () => void) {
  return queryClient.getMutationCache().subscribe(onStoreChange);
}

/** Reactive online state and queued-write count for status banners & Settings. */
export function useOfflineStatus() {
  const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot);
  const pendingCount = useSyncExternalStore(subscribePending, pendingMutationCount);
  return { isOnline, pendingCount };
}
