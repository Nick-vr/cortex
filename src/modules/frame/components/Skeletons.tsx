import { cn } from "@/modules/frame/lib/utils";

export function Shimmer({ className }: { className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-card-hi", className)}>
      <div
        className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.06] to-transparent"
        style={{ animation: "wd-shimmer 1.4s infinite" }}
      />
    </div>
  );
}

export function SkeletonPoster() {
  return (
    <div className="w-[124px] shrink-0">
      <Shimmer className="aspect-[2/3] w-full rounded-[14px]" />
      <Shimmer className="mt-2 h-3 w-4/5" />
      <Shimmer className="mt-1.5 h-2.5 w-2/5" />
    </div>
  );
}

export function SkeletonRow({ count = 4 }: { count?: number }) {
  return (
    <div className="flex gap-3 overflow-hidden px-4">
      {Array.from({ length: count }, (_, i) => `skeleton-${i}`).map((id) => (
        <SkeletonPoster key={id} />
      ))}
    </div>
  );
}

export function SkeletonHero() {
  return (
    <div className="px-4">
      <Shimmer className="aspect-[16/10] w-full rounded-[20px]" />
    </div>
  );
}

export function SkeletonListItem() {
  return (
    <div className="flex gap-3 px-4 py-3">
      <Shimmer className="h-[96px] w-[64px] rounded-[12px]" />
      <div className="flex-1 space-y-2 py-2">
        <Shimmer className="h-3.5 w-2/3" />
        <Shimmer className="h-2.5 w-1/3" />
        <Shimmer className="h-1.5 w-full rounded-full" />
      </div>
    </div>
  );
}
