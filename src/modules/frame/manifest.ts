import type { ModuleManifest } from "@/shared/types/module";
import poster from "./assets/cinema.webp";
export const frame = {
  id: "frame",
  name: "FRAME",
  base: "/frame",
  accent: "#70dcf5",
  poster,
  register: async () => {
    (await import("./lib/mutations")).registerMutationDefaults();
  },
  enabled: true,
  order: 1,
} as const satisfies ModuleManifest;
