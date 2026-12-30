import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";

// Execute only the stateless access decision, without a network or a database.
type Handler = (e: unknown) => unknown;
function hook(name: string) {
  let handle: Handler = () => {
    throw Error("Missing callback");
  };
  const capture = (fn: Handler) => {
    handle = fn;
  };
  runInNewContext(readFileSync(`pocketbase/pb_hooks/${name}.pb.js`, "utf8"), {
    routerUse: capture,
    routerAdd: () => {},
    onRecordValidate: capture,
    UnauthorizedError: Error,
    BadRequestError: Error,
    $os: { dirFS: () => null },
  });
  return handle;
}
const request = (path: string, owner = false) => ({
  request: { url: { path }, method: "GET", header: { get: () => "text/html" } },
  auth: owner ? { collection: () => ({ name: "cortex_accounts" }), getBool: () => true } : null,
  hasSuperuserAuth: () => false,
  next: () => "continue",
  fileFS: () => "html",
});
it("protects custom routes and both modules, leaving account sign-in accessible", () => {
  const guard = hook("00_guard");
  for (const path of [
    "/api/watchdeck/export",
    "/api/tmdb/search",
    "/api/collections/media/records",
    "/api/collections/flux_expenses/records",
    "/api/cortex/ping",
  ]) {
    expect(() => guard(request(path))).toThrow("Sign in");
    expect(guard(request(path, true))).toBe("continue");
  }
  expect(guard(request("/api/collections/cortex_accounts/auth-with-password"))).toBe("continue");
});
it("reserves the API, administration console and missing assets", () => {
  const serve = hook("01_spa");
  for (const path of ["/api", "/api/unmatched", "/_/", "/assets/missing.js", "/sw.js"])
    expect(serve(request(path))).toBe("continue");
  for (const path of ["/frame/show/42", "/flux/insights", "/settings"])
    expect(serve(request(path))).toBe("html");
});
it("enforces integer cents and ordered revisions at the server boundary", () => {
  const validate = hook("30_flux");
  const first = {
    amount: 500,
    category: "Home",
    name: "Water",
    notes: "",
    start: "2026-02-01",
    effective: "2026-02-01",
    payment: "2026-02-12",
    end: "",
    recurrence: "Monthly",
    archived: false,
  };
  const check = (versions: unknown[], paidDates: string[] = []) =>
    validate({
      record: {
        getString: (name: string) => JSON.stringify(name === "versions" ? versions : paidDates),
      },
      next: () => true,
    });
  expect(check([first], ["2026-02-12"])).toBe(true);
  expect(() => check([first], ["2026-02-12", "2026-02-12"])).toThrow();
  expect(() => check([first, first])).toThrow();
  expect(() => check([{ ...first, amount: 0.1 }])).toThrow();
  expect(() => check([{ ...first, payment: "2026-02-29" }])).toThrow();
});
it("proxies /api in Vite only for a verified private HTTPS origin on 8093 with TLS enabled", () => {
  const config = readFileSync("vite.config.ts", "utf8");
  expect(config).toContain("open: false");
  expect(config).toContain("secure: true");
  expect(config).toContain("changeOrigin: true");
  expect(config).not.toMatch(/8090|8091|8094/);
  const patternMatch = config.match(/cortexOriginPattern\s*=\s*(\/.+\/);/);
  expect(patternMatch).toBeTruthy();
  const pattern = new RegExp(patternMatch?.[1].slice(1, -1) ?? "");
  expect(pattern.test("https://nickpi.tail1234.ts.net:8093")).toBe(true);
  for (const bad of [
    "",
    "http://127.0.0.1:8093",
    "https://nickpi.tail1234.ts.net:8090",
    "https://nickpi.tail1234.ts.net:8091",
    "https://nickpi.tail1234.ts.net:8094",
    "https://example.com:8093",
  ]) {
    expect(pattern.test(bad)).toBe(false);
  }
});
