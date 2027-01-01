export interface ModuleManifest {
  id: string;
  name: string;
  base: `/${string}`;
  accent: string;
  poster: string;
  register: () => Promise<void>;
  enabled: boolean;
  order: number;
}
