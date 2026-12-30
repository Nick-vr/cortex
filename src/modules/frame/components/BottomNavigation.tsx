import { Link, useRouterState } from "@tanstack/react-router";
import { CalendarDays, Compass, Home, Library, User } from "lucide-react";
import { useEffect } from "react";
import { cn } from "@/modules/frame/lib/utils";

const ITEMS = [
  { to: "/frame", label: "Home", icon: Home },
  { to: "/frame/discover", label: "Discover", icon: Compass },
  { to: "/frame/library", label: "Library", icon: Library },
  { to: "/frame/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/frame/profile", label: "Me", icon: User },
] as const;

/** Fixed bottom bar, sitting above the Android gesture area. */
export function BottomNavigation() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const rootRoute = ITEMS.find(({ to }) =>
    to === "/frame" ? pathname === "/frame" : pathname.startsWith(to),
  )?.to;
  let lastRoot: (typeof ITEMS)[number]["to"] = "/frame/discover";
  try {
    lastRoot =
      (sessionStorage.getItem("cortex.frame.lastRootTab") as (typeof ITEMS)[number]["to"]) ||
      "/frame/discover";
  } catch {
    /* storage can be unavailable in restricted webviews */
  }

  useEffect(() => {
    if (!rootRoute) return;
    try {
      sessionStorage.setItem("cortex.frame.lastRootTab", rootRoute);
    } catch {
      /* storage can be unavailable in restricted webviews */
    }
  }, [rootRoute]);

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-raised/95 backdrop-blur-xl"
    >
      <div className="mx-auto flex max-w-[520px] items-stretch justify-between pl-[max(0.5rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))] pt-1.5">
        {ITEMS.map(({ to, label, icon: Icon }) => {
          const active = rootRoute ? to === rootRoute : to === lastRoot;
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className="group flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1"
            >
              <Icon
                size={21}
                strokeWidth={active ? 2.4 : 1.9}
                className={cn(
                  "transition-colors duration-150",
                  active ? "text-accent-hi" : "text-ink-mute",
                )}
              />
              <span
                className={cn(
                  "text-[10px] font-medium transition-colors duration-150",
                  active ? "text-accent-hi" : "text-ink-mute",
                )}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
      <div className="pb-safe" />
    </nav>
  );
}
