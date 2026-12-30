import type { MediaSummary } from "@/modules/frame/types";
import { PosterCard } from "./PosterCard";
import { SectionHeader } from "./SectionHeader";
import { SkeletonRow } from "./Skeletons";

export function HorizontalMediaRow({
  title,
  items,
  isLoading,
  to,
  search,
  emptyHint,
}: {
  title: string;
  items: MediaSummary[] | undefined;
  isLoading?: boolean;
  to?: string;
  search?: Record<string, unknown>;
  emptyHint?: string;
}) {
  if (!isLoading && (!items || items.length === 0)) {
    if (!emptyHint) return null;
    return (
      <section>
        <SectionHeader title={title} />
        <p className="px-4 text-[13px] text-ink-mute">{emptyHint}</p>
      </section>
    );
  }

  return (
    <section>
      <SectionHeader title={title} to={to} search={search} />
      {isLoading ? (
        <SkeletonRow />
      ) : (
        <div className="scroll-x flex gap-3 px-4 pb-1">
          {items?.map((item) => (
            <PosterCard key={`${item.mediaType}-${item.id}`} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}
