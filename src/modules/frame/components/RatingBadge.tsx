import { Star } from "lucide-react";
import { cn, formatScore } from "@/modules/frame/lib/utils";

/** TMDB score. The personal rating is shown separately, never merged with it. */
export function RatingBadge({
  score,
  className,
  label,
}: {
  score: number | null | undefined;
  className?: string;
  label?: string;
}) {
  if (!score) return null;
  return (
    <span
      className={cn("inline-flex items-center gap-1 text-[12px] font-semibold text-ink", className)}
    >
      <Star size={12} className="fill-warn text-warn" />
      {formatScore(score)}
      {label && <span className="font-medium text-ink-mute">{label}</span>}
    </span>
  );
}
