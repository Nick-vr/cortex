import { createFileRoute } from "@tanstack/react-router";
import { ShowDetailScreen } from "@/modules/frame";
export const Route = createFileRoute("/frame/show/$showId")({
  validateSearch: (s: Record<string, unknown>): { season?: number } => ({
    season: Number.isInteger(Number(s.season)) ? Number(s.season) : undefined,
  }),
  component: ShowDetailScreen,
});
