import { MutationCache, QueryClient } from "@tanstack/react-query";
import { errorStatus, isClientError, reportNetworkFailure } from "../offline/reachability";
import { ownsSession, pb } from "../pocketbase/client";
export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onMutate: () => {
      if (import.meta.env.DEV) throw Error("Development is read-only");
    },
    onError: () => window.dispatchEvent(new Event("cortex:rejected")),
  }),
  defaultOptions: {
    queries: {
      staleTime: 300000,
      gcTime: 20 * 86400000,
      refetchOnWindowFocus: false,
      retry: (count, e) => !isClientError(e) && count < 2,
    },
    mutations: {
      scope: { id: "personal" },
      networkMode: "online",
      gcTime: 60000,
      retry: (_, e) => {
        if (errorStatus(e) === 401) {
          if (ownsSession()) pb.authStore.clear();
          reportNetworkFailure();
          return true;
        }
        if (isClientError(e)) return false;
        reportNetworkFailure();
        return true;
      },
      retryDelay: 1000,
    },
  },
});
