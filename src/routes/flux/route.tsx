import { createFileRoute } from "@tanstack/react-router";
import { Private } from "@/app/providers/Session";
import { FluxError, Layout } from "@/modules/flux";
export const Route = createFileRoute("/flux")({
  validateSearch: (s: Record<string, unknown>): { month?: string } => ({
    month:
      typeof s.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s.month) ? s.month : undefined,
  }),
  component: () => (
    <Private>
      <Layout />
    </Private>
  ),
  errorComponent: FluxError,
  pendingComponent: () => <main className="center">Opening FLUX…</main>,
});
