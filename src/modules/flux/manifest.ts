import type { ModuleManifest } from "@/shared/types/module";
import poster from "./assets/euro.webp";
export const flux = {
  id: "flux",
  name: "FLUX",
  base: "/flux",
  accent: "#ffaf4e",
  poster,
  register: async () => {
    (await import("./lib/mutations")).registerMutationDefaults();
  },
  enabled: true,
  order: 2,
} as const satisfies ModuleManifest;
