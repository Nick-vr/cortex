import { type DehydratedState, dehydrate, hydrate, onlineManager } from "@tanstack/react-query";
import { get, set } from "idb-keyval";
import { backendId } from "../pocketbase/client";
import { queryClient } from "../query/client";
import { startReachabilityWatch } from "./reachability";

let saving = Promise.resolve();
export function flush() {
  return saving;
}
export async function restore(id: string, register: (key: string) => Promise<void>) {
  onlineManager.setEventListener(() => () => {});
  onlineManager.setOnline(false);
  const key = `cortex:${backendId}:${id}:state`;
  const snapshot = await get<DehydratedState>(key);
  if (snapshot) {
    const modules = new Set(snapshot.mutations.map((m) => String(m.mutationKey?.[0])));
    await Promise.all([...modules].map(register));
    for (const m of snapshot.mutations) m.state.isPaused = true;
    hydrate(queryClient, snapshot);
  }
  function save() {
    const data = dehydrate(queryClient, {
      shouldDehydrateMutation: (m) => m.state.status === "pending",
      shouldDehydrateQuery: (q) => q.state.data !== undefined,
    });
    saving = set(key, data).catch(() => {
      window.dispatchEvent(new Event("cortex:storage"));
    });
  }
  queryClient.getMutationCache().subscribe((e) => {
    if (e.type === "updated" || e.type === "removed") save();
  });
  queryClient.getQueryCache().subscribe((e) => {
    if (e.type === "removed" || (e.type === "updated" && e.action.type === "success")) save();
  });
  void startReachabilityWatch().then((ok) => {
    if (ok) void queryClient.resumePausedMutations();
  });
}
