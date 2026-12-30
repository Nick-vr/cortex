import type { ModuleManifest } from "@/shared/types/module";
import { Still } from "./assets/Still";
export const flux = {
  id: "flux",
  name: "FLUX",
  base: "/flux",
  accent: "#ffaf4e",
  presentation: Still,
  model: () => import("./assets/Model"),
  register: async () => {
    (await import("./lib/mutations")).registerMutationDefaults();
  },
  enabled: true,
  order: 2,
} as const satisfies ModuleManifest;
