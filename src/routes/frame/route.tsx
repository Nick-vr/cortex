import { createFileRoute } from "@tanstack/react-router";
import { Private } from "@/app/providers/Session";
import { FrameLayout, RouteError } from "@/modules/frame";
export const Route = createFileRoute("/frame")({
  component: () => (
    <Private>
      <FrameLayout />
    </Private>
  ),
  errorComponent: RouteError,
  pendingComponent: () => <main className="center">Opening FRAME…</main>,
});
