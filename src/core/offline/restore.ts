import { type DehydratedState, dehydrate, hydrate, onlineManager } from "@tanstack/react-query";
import { get, set } from "idb-keyval";
import { backendId, bindSession } from "../pocketbase/client";
import { queryClient } from "../query/client";
import { startReachabilityWatch } from "./reachability";

let saving: Promise<boolean> = Promise.resolve(true);
let resave: (() => void) | undefined;

export async function flush() {
  let pending = saving;
  let ok = await pending;
  if (!ok && pending === saving && resave) {
    resave();
    pending = saving;
    ok = await pending;
  }
  while (pending !== saving) {
    pending = saving;
    ok = await pending;
  }
  if (!ok) throw Error("Local storage is unavailable. Keep this window open and try again.");
}

export async function restore(id: string, register: (key: string) => Promise<void>) {
  bindSession(id);
  onlineManager.setEventListener(() => () => {});
  onlineManager.setOnline(false);
  const key = `cortex:${backendId}:${id}:state`;
  const snapshot = await get<DehydratedState>(key);
  if (snapshot) {
    const modules = new Set(snapshot.mutations.map((m) => String(m.mutationKey?.[0])));
    for (const q of snapshot.queries) {
      const data = q.state.data;
      if (q.meta?.retainLocally && (!Array.isArray(data) || data.length))
        modules.add(String(q.queryKey[0]));
    }
    await Promise.all([...modules].map(register));
    for (const m of snapshot.mutations) m.state.isPaused = true;
    hydrate(queryClient, snapshot);
  }
  function save() {
    const data = dehydrate(queryClient, {
      shouldDehydrateMutation: (m) => m.state.status === "pending",
      shouldDehydrateQuery: (q) => q.state.data !== undefined,
    });
    saving = saving.then(async () => {
      try {
        await set(key, data);
        return true;
      } catch {
        window.dispatchEvent(new Event("cortex:storage"));
        return false;
      }
    });
  }
  resave = save;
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
