import { profileUrl } from "@/modules/frame/services/tmdb/images";
import type { CastMember } from "@/modules/frame/types";
import { SectionHeader } from "./SectionHeader";
import { SmartImage } from "./SmartImage";

export function CastRow({ cast }: { cast: CastMember[] }) {
  if (!cast.length) return null;

  return (
    <section>
      <SectionHeader title="Cast" />
      <div className="scroll-x flex gap-3 px-4">
        {cast.slice(0, 15).map((person) => (
          <div key={person.id} className="w-[84px] shrink-0">
            <SmartImage
              src={profileUrl(person.profilePath)}
              alt={person.name}
              rounded="rounded-[12px]"
              className="aspect-[2/3] w-full ring-1 ring-white/[0.06]"
            />
            <p className="mt-1.5 line-clamp-2 text-[11.5px] font-medium leading-tight text-ink">
              {person.name}
            </p>
            {person.character && (
              <p className="mt-0.5 line-clamp-1 text-[10.5px] text-ink-mute">{person.character}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
