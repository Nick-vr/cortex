import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { Update } from "@/core/pwa/Update";
export const Route = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <Update />
    </>
  ),
  notFoundComponent: () => (
    <main className="center">
      Page unavailable <Link to="/">Return to CORTEX</Link>
    </main>
  ),
});
