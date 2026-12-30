import { createFileRoute } from "@tanstack/react-router";
import { SearchScreen } from "@/modules/frame";
export const Route = createFileRoute("/frame/search")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({
    q: typeof s.q === "string" ? s.q : undefined,
  }),
  component: SearchScreen,
});
