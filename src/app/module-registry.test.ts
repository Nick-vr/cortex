import { expect, it } from "vitest";
import { modules } from "./module-registry";

it("registers unique launcher targets with distinct cover illustrations", () => {
  expect(modules.map((m) => m.id)).toEqual(expect.arrayContaining(["frame", "flux"]));
  expect(new Set(modules.map((m) => m.base)).size).toBe(modules.length);
  expect(new Set(modules.map((m) => m.poster)).size).toBe(modules.length);
  for (const m of modules) expect(m.base).toBe(`/${m.id}`);
});
