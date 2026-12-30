import type { ModuleManifest } from "@/shared/types/module";
import { Still } from "./assets/Still";
export const frame = {
  id: "frame",
  name: "FRAME",
  base: "/frame",
  accent: "#70dcf5",
  presentation: Still,
  model: () => import("./assets/Model"),
  register: async () => {
    (await import("./lib/mutations")).registerMutationDefaults();
  },
  enabled: true,
  order: 1,
} as const satisfies ModuleManifest;
