import { cn } from "@/modules/frame/lib/utils";

export function ProgressBar({
  value,
  className,
  height = "h-1.5",
}: {
  /** 0-1 */
  value: number;
  className?: string;
  height?: string;
}) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cn("w-full overflow-hidden rounded-full bg-white/10", height, className)}
    >
      <div
        className="h-full rounded-full bg-gradient-to-r from-accent-lo to-accent-hi transition-[width] duration-[250ms] ease-[cubic-bezier(0.22,0.61,0.36,1)]"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
