import { flux } from "@/modules/flux/manifest";
import { frame } from "@/modules/frame/manifest";
export const modules = [frame, flux].filter((m) => m.enabled).sort((a, b) => a.order - b.order);
if (new Set(modules.map((m) => m.id)).size !== modules.length) throw Error("Duplicate module ID");
