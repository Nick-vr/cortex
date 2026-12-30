import type { ComponentType, MutableRefObject } from "react";
export interface ModelProps {
  motion: MutableRefObject<{ press: number; enter: number }>;
  reduced: boolean;
}
export interface ModuleManifest {
  id: string;
  name: string;
  base: `/${string}`;
  accent: string;
  presentation: ComponentType;
  model: () => Promise<{ default: ComponentType<ModelProps> }>;
  register: () => Promise<void>;
  enabled: boolean;
  order: number;
}
