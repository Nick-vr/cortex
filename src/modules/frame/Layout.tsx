import { useBlocker } from "@tanstack/react-router";
import { registerMutationDefaults } from "./lib/mutations";
import { closeTopOverlay } from "./lib/overlay";
import "./frame.css";
import { type ErrorComponentProps, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { BottomNavigation } from "@/modules/frame/components/BottomNavigation";
import { OfflineBanner } from "@/modules/frame/components/OfflineBanner";
import { ErrorState } from "@/modules/frame/components/States";

/** Primary tabs stay available on root and media-detail screens. */
registerMutationDefaults();
const TAB_ROUTES = [
  "/frame",
  "/frame/discover",
  "/frame/library",
  "/frame/calendar",
  "/frame/profile",
];

export function FrameLayout() {
  useBlocker({
    shouldBlockFn: ({ action }) => action === "BACK" && closeTopOverlay(),
    enableBeforeUnload: false,
  });
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const showTabs =
    TAB_ROUTES.includes(pathname) ||
    pathname.startsWith("/frame/show/") ||
    pathname.startsWith("/frame/movie/");

  return (
    <div className="frame-shell min-h-dvh w-full bg-base text-ink">
      <div className="mx-auto min-h-dvh max-w-[520px] bg-base">
        <Outlet />
        <OfflineBanner hasBottomTabs={showTabs} />
        {showTabs && <BottomNavigation />}
      </div>
    </div>
  );
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : "An unexpected error occurred while rendering this screen.";
  return (
    <div className="screen-root flex flex-col items-center justify-center px-4">
      <ErrorState title="Something went wrong" description={message} onRetry={() => reset()} />
      <Link
        to="/"
        className="press mt-1 rounded-full bg-card px-5 py-2.5 text-[13px] font-semibold text-ink-dim ring-1 ring-line"
      >
        Back to CORTEX
      </Link>
    </div>
  );
}
