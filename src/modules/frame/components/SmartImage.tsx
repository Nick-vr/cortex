import { useState } from "react";
import { cn } from "@/modules/frame/lib/utils";

/**
 * Lazy image with a shimmering placeholder and a soft fade-in. Poster grids
 * scroll past dozens of these, so the placeholder has to hold the exact layout
 * space to avoid reflow.
 */
export function SmartImage({
  src,
  alt,
  className,
  imgClassName,
  rounded = "rounded-[14px]",
  eager = false,
}: {
  src: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  rounded?: string;
  eager?: boolean;
}) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const loaded = Boolean(src) && loadedSrc === src;
  const failed = Boolean(src) && failedSrc === src;
  const showImage = Boolean(src) && !failed;
  const showShimmer = showImage && !loaded;

  return (
    <div className={cn("relative overflow-hidden bg-card", rounded, className)}>
      {showShimmer && (
        <div className="absolute inset-0 overflow-hidden bg-card-hi">
          <div
            className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.06] to-transparent"
            style={{ animation: "wd-shimmer 1.4s infinite" }}
          />
        </div>
      )}

      {showImage && src ? (
        <img
          key={src}
          src={src}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
          className={cn(
            "h-full w-full object-cover transition-opacity duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)]",
            loaded ? "opacity-100" : "opacity-0",
            imgClassName,
          )}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-card-hi text-ink-mute">
          <span className="px-2 text-center text-[10px] leading-tight opacity-70">
            {src ? alt.slice(0, 24) : null}
          </span>
        </div>
      )}
    </div>
  );
}
