import { createRouter, RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { Session } from "@/app/providers/Session";
import { routeTree } from "./routeTree.gen";
import "@fontsource-variable/manrope";
import "./app/base.css";

const router = createRouter({
  routeTree,
  scrollRestoration: true,
  defaultPendingMs: 180,
  defaultPendingMinMs: 80,
  defaultErrorComponent: () => (
    <main className="center">
      Unable to open this page.<a href="/">Return to CORTEX</a>
    </main>
  ),
});
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
const element = document.getElementById("root");
if (element)
  createRoot(element).render(
    <Session>
      <RouterProvider router={router} />
    </Session>,
  );
