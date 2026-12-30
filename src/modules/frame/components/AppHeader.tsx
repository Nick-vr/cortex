import { useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { cn } from "@/modules/frame/lib/utils";

type FallbackRoute = "/frame" | "/frame/discover" | "/frame/profile";

function useBackOrFallback(fallback: FallbackRoute) {
  const router = useRouter();
  const navigate = useNavigate();

  return () => {
    if (router.history.canGoBack()) router.history.back();
    else navigate({ to: fallback });
  };
}

export function BackButton({
  fallback,
  className,
}: {
  fallback: FallbackRoute;
  className?: string;
}) {
  const goBack = useBackOrFallback(fallback);
  return (
    <button
      type="button"
      onClick={goBack}
      aria-label="Back"
      className={cn(
        "press flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
        className,
      )}
    >
      <ChevronLeft size={22} />
    </button>
  );
}

export function SecondaryHeader({
  title,
  fallback,
  children,
  footer,
}: {
  title?: string;
  fallback: FallbackRoute;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <header className="secondary-header">
      <div className="flex min-h-14 items-center gap-2 px-screen py-1.5">
        <BackButton fallback={fallback} className="text-ink-dim" />
        {children ?? (
          <h1 className="min-w-0 flex-1 truncate text-[20px] font-bold tracking-[-0.02em] text-ink">
            {title}
          </h1>
        )}
      </div>
      {footer}
    </header>
  );
}

/** Sticky detail chrome: transparent over art, contextual after scrolling. */
export function DetailHeader({ title }: { title?: string }) {
  const [condensed, setCondensed] = useState(false);

  useEffect(() => {
    const update = () => setCondensed(window.scrollY > 180);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header
      data-condensed={condensed || undefined}
      className={cn(
        "detail-header",
        condensed &&
          "border-line bg-base/92 shadow-[0_8px_24px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl",
      )}
    >
      <div className="flex h-14 items-center gap-2 px-screen">
        <BackButton
          fallback="/frame/discover"
          className={cn(
            "text-ink transition-colors",
            condensed ? "bg-card/80 ring-1 ring-line" : "bg-black/45 backdrop-blur-md",
          )}
        />
        <p
          className={cn(
            "min-w-0 flex-1 truncate text-[15px] font-semibold text-ink transition-opacity duration-150",
            condensed && title ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        >
          {title}
        </p>
      </div>
    </header>
  );
}
