import { ExternalLink } from "lucide-react";
import { useSettings } from "@/modules/frame/hooks/useLibrary";
import { cn } from "@/modules/frame/lib/utils";
import { logoUrl } from "@/modules/frame/services/tmdb/images";
import type { Provider, ProviderSet } from "@/modules/frame/types";
import { SmartImage } from "./SmartImage";

function dedupeAndSort(list: Provider[], preferred: Set<number>): Provider[] {
  const seen = new Set<number>();
  const unique: Provider[] = [];
  for (const item of list) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    unique.push(item);
  }
  if (preferred.size === 0) return unique;
  return unique.sort((a, b) => Number(preferred.has(b.id)) - Number(preferred.has(a.id)));
}

/** Where I can stream, rent, or buy a title in my region, with preferred services first. */
export function ProviderRow({ providers }: { providers: ProviderSet }) {
  const { data: settings } = useSettings();
  const preferred = new Set(settings?.preferredProviders ?? []);

  const streaming = dedupeAndSort(
    [...(providers.flatrate ?? []), ...(providers.free ?? []), ...(providers.ads ?? [])],
    preferred,
  );
  const rentOrBuy = dedupeAndSort([...(providers.rent ?? []), ...(providers.buy ?? [])], preferred);

  if (!streaming.length && !rentOrBuy.length) return null;

  const primaryList = streaming.length ? streaming : rentOrBuy;
  const label = streaming.length
    ? `Streaming in ${providers.country}`
    : `Rent or buy in ${providers.country}`;

  return (
    <section className="px-4 pt-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-wider text-ink-mute">{label}</p>
        {providers.link && (
          <a
            href={providers.link}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-[11px] font-medium text-accent-hi"
          >
            JustWatch
            <ExternalLink size={11} />
          </a>
        )}
      </div>
      <div className="scroll-x mt-2.5 flex gap-2">
        {primaryList.map((provider) => {
          const isPreferred = preferred.has(provider.id);
          return (
            <div
              key={provider.id}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 ring-1",
                isPreferred
                  ? "bg-accent-soft ring-[color:var(--color-accent-line)]"
                  : "bg-card ring-line",
              )}
            >
              <SmartImage
                src={logoUrl(provider.logoPath)}
                alt={provider.name}
                rounded="rounded-full"
                className="h-6 w-6"
              />
              <span
                className={cn(
                  "whitespace-nowrap text-[12px] font-medium",
                  isPreferred ? "text-ink" : "text-ink-dim",
                )}
              >
                {provider.name}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
