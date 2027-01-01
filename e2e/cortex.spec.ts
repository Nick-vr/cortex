import { expect, type Page, test } from "@playwright/test";

const errors: string[] = [];
test.beforeEach(async ({ page, context }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:4179" && url.pathname === "/api/cortex/passkey/status")
      return route.fulfill({ json: { available: false } });
    if (
      !["http://127.0.0.1:4179", "http://127.0.0.1:5188"].includes(url.origin) ||
      url.pathname.startsWith("/api/")
    )
      return route.abort();
    return route.continue();
  });
});
test.afterEach(() => expect(errors).toEqual([]));
async function noWebgl(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (type: string, ...args: unknown[]) {
        if (type.startsWith("webgl")) return null;
        return Reflect.apply(original, this, [type, ...args]);
      },
    });
  });
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
async function postersReady(page: Page) {
  const covers = page.locator(".launch nav img");
  await expect(covers).toHaveCount(2);
  await covers.evaluateAll(async (images) => {
    await Promise.all(images.map((img) => (img as HTMLImageElement).decode()));
    await document.fonts.ready;
  });
  await expect(page.locator(".launch")).toHaveCSS("opacity", "1");
  await expect(page.locator("canvas")).toHaveCount(0);
}
test("Illustrated launcher sizes, touch targets, module isolation and reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const chunks: string[] = [];
  page.on("request", (req) => {
    if (req.resourceType() === "script") chunks.push(req.url());
  });
  await page.goto("/");
  await postersReady(page);
  expect(chunks.some((url) => /\/(frame|flux|Donut)-/.test(url))).toBe(false);
  for (const [width, height] of [
    [360, 800],
    [390, 844],
    [412, 915],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await noOverflow(page);
    for (const name of ["FRAME", "FLUX"]) {
      const box = await page.getByRole("link", { name }).boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(width >= height ? width / 2 : width);
      expect(box?.height).toBeGreaterThan(height * (width >= height ? 0.8 : 0.4));
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height + 1);
      const caption = await page.getByText(name, { exact: true }).boundingBox();
      expect(caption?.x).toBeGreaterThan(0);
      expect((caption?.x ?? 0) + (caption?.width ?? 0)).toBeLessThan(width);
    }
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await page.screenshot({ path: `test-results/launcher-${width}.png` });
  }
  await page.getByText("FRAME").click();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goBack();
  await expect(page.getByText("FRAME")).toBeVisible();
  await postersReady(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: "test-results/launcher-return.png" });
});
test("launcher without WebGL, browser back, settings and signed-out deep links", async ({
  page,
}) => {
  await noWebgl(page);
  await page.goto("/");
  await postersReady(page);
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.screenshot({ path: "test-results/fallback.png", animations: "disabled" });
  await page.getByText("FLUX").click();
  await expect(page.getByLabel("Password")).toBeVisible();
  await page.goBack();
  await page.getByLabel("Settings").click();
  await expect(page).toHaveURL(/settings$/);
  await expect(page.getByLabel("Email")).toBeVisible();
  await page.screenshot({ path: "test-results/account.png", animations: "disabled" });
  await page.goto("/frame/show/456?season=2");
  await expect(page.getByLabel("Email")).toBeVisible();
});
async function signIn(page: Page, path: string) {
  const expenses = new Map<string, Record<string, unknown>>();
  const watches = new Map<string, Record<string, unknown>>();
  const episodes = new Map<string, Record<string, unknown>>();
  const writes: string[] = [];
  const token = `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.fixture`;
  await page.route("**/api/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      p = url.pathname;
    if (p.endsWith("auth-with-password"))
      return route.fulfill({
        json: {
          token,
          record: {
            id: "fixture",
            collectionName: "cortex_accounts",
            email: "owner@example.com",
            owner: true,
          },
        },
      });
    if (p === "/api/cortex/passkey/status") return route.fulfill({ json: { available: true } });
    if (p === "/api/cortex/passkey/list") return route.fulfill({ json: { items: [] } });
    if (req.headers().authorization !== token) return route.fulfill({ status: 401, json: {} });
    if (p === "/api/cortex/ping") return route.fulfill({ json: { ok: true } });
    if (p === "/api/tmdb/tv/456")
      return route.fulfill({
        json: {
          id: 456,
          title: "Test series",
          genres: [],
          cast: [],
          recommendations: [],
          providers: { country: "BE" },
          seasons: [1, 2].map((seasonNumber) => ({
            seasonNumber,
            episodeCount: 1,
            name: `Season ${seasonNumber}`,
          })),
        },
      });
    if (p === "/api/tmdb/tv/456/episodes")
      return route.fulfill({
        json: {
          status: "Ended",
          episodes: [1, 2].map((seasonNumber) => ({
            seasonNumber,
            episodeNumber: 1,
            airDate: "2020-01-01",
            runtime: 50,
            name: `Chapter ${seasonNumber}`,
          })),
        },
      });
    if (p === "/api/tmdb/movie/999")
      return route.fulfill({
        json: {
          id: 999,
          title: "Test film",
          genres: [],
          cast: [],
          recommendations: [],
          providers: { country: "BE", flatrate: [{ id: 1, name: "Provider" }] },
        },
      });
    const rows = p.includes("flux_expenses")
      ? expenses
      : p.includes("movie_watches")
        ? watches
        : p.includes("episode_watches")
          ? episodes
          : new Map();
    if (req.method() !== "GET") {
      const id = p.split("/").at(-1) ?? "";
      writes.push(p);
      if (req.method() === "DELETE") {
        rows.delete(id);
        return route.fulfill({ status: 204 });
      }
      const body = req.postDataJSON();
      const record = { id: body.id ?? id, ...body };
      rows.set(record.id, record);
      return route.fulfill({ json: record });
    }
    const items = [...rows.values()];
    if (p.includes("/settings/"))
      items.push({ id: "s", streamingCountry: "BE", preferredProviders: [] });
    return route.fulfill({
      json: { items, page: 1, perPage: 500, totalItems: items.length, totalPages: 1 },
    });
  });
  await page.goto(path);
  await expect(page.getByRole("button", { name: "Unlock with fingerprint" })).toBeVisible();
  await page.getByLabel("Email").fill("owner@example.com");
  await page.getByLabel("Password").fill("browser-fixture");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("Email")).toHaveCount(0);
  return { expenses, watches, writes, episodes };
}
async function add(page: Page) {
  await page.getByRole("button", { name: "Add expense" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("Rail pass");
  await page.getByLabel("Amount (€)").fill("79,99");
  await page.getByLabel("Category", { exact: true }).fill("Transport");
  await page.getByText("Save expense").click();
  await expect(page.getByText("Rail pass")).toBeVisible();
}
test("monthly edits, analytics, archive and deletion confirmation", async ({ page }) => {
  const { expenses } = await signIn(page, "/flux?month=2026-03");
  await add(page);
  await expect.poll(() => expenses.size).toBe(1);
  const payment = page.getByRole("button", { name: /^Paid · Rail pass/ });
  await payment.click();
  await expect.poll(() => [...expenses.values()][0].paidDates).toEqual(["2026-03-01"]);
  await page.reload();
  await expect(payment).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: "test-results/flux-paid.png", animations: "disabled" });
  await page.getByLabel("Next month").click();
  await page.getByText("Rail pass").click();
  await page.getByLabel("Amount (€)").fill("85,25");
  await page.getByText("Save expense").click();
  await expect(page.locator("h1")).toContainText("85,25");
  await page.getByLabel("Previous month").click();
  await expect(page.locator("h1")).toContainText("79,99");
  await page.getByText("Insights").click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: /Transport/ }).click();
  await expect(page.getByText(/Rail pass/)).toBeVisible();
  await page.screenshot({
    path: "test-results/insights.png",
    animations: "disabled",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Schedules" }).click();
  await page.getByLabel("Next month").click();
  await page.getByText("Rail pass").click();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Archive", { exact: true }).click();
  await expect(page.getByText(/Archived/)).toBeVisible();
  await page.getByText("Rail pass").click();
  page.once("dialog", (d) => d.dismiss());
  await page.getByText("Delete").click();
  expect(expenses.size).toBe(1);
  page.once("dialog", (d) => d.accept());
  await page.getByText("Delete").click();
  await expect.poll(() => expenses.size).toBe(0);
});
test("installable shell, offline restart, both modules replay from launcher", async ({
  page,
  context,
}) => {
  await noWebgl(page);
  const { expenses, watches, writes } = await signIn(page, "/frame/movie/999");
  await expect(page.getByText("Streaming in BE")).toBeVisible();
  await expect
    .poll(
      () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.active),
      { timeout: 15000 },
    )
    .toBe(true);
  const manifest = await page.evaluate(async () => (await fetch("/manifest.webmanifest")).json());
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(["192x192", "512x512"]);
  await page.goto("/flux");
  await expect(page.getByText("Scheduled this month")).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByRole("status")).toContainText("Offline");
  await add(page);
  await expect(page.getByRole("status")).toContainText("1 pending");
  await page.goto("/frame/movie/999");
  await page.getByRole("button", { name: "Watch", exact: true }).click();
  await expect(page.getByRole("button", { name: "Watched", exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("3 changes");
  await page.goto("/");
  await expect(page.getByText("FLUX")).toBeVisible();
  await postersReady(page);
  expect(writes.length).toBe(0);
  await context.setOffline(false);
  await expect.poll(() => expenses.size).toBe(1);
  await expect.poll(() => watches.size).toBe(1);
  await expect.poll(() => writes.length).toBe(3);
  await page.reload();
  await expect(page.getByText("FLUX")).toBeVisible();
  expect(writes.length).toBe(3);
  expect(
    await page.evaluate(async () =>
      (await Promise.all((await caches.keys()).map(async (key) => (await caches.open(key)).keys())))
        .flat()
        .some((r) => new URL(r.url).pathname.startsWith("/api/")),
    ),
  ).toBe(false);
});
test("mobile FRAME and FLUX layouts", async ({ page }) => {
  await signIn(page, "/frame/movie/999");
  await expect(page.getByText("Streaming in BE")).toBeVisible();
  for (const path of ["/frame/movie/999", "/flux"]) {
    await page.goto(path);
    await expect(page.locator("main, .screen-detail").first()).toBeVisible();
    for (const [width, height] of [
      [360, 800],
      [390, 844],
      [412, 915],
      [768, 1024],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await noOverflow(page);
      await page.screenshot({
        animations: "disabled",
        path: `test-results/${path.split("/")[1]}-${width}.png`,
      });
    }
  }
});
test("FRAME tracks a season deep link and preserves episode progress on refresh", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const { episodes } = await signIn(page, "/frame/show/456?season=2");
  await expect(page.locator("p", { hasText: "Chapter 2" })).toBeVisible();
  await noOverflow(page);
  await page.getByRole("button", { name: "Mark as watched", exact: true }).click();
  await expect.poll(() => episodes.size).toBe(1);
  await expect(page.getByText("1/2 watched")).toBeVisible();
  await page.getByRole("tab", { name: "Season 1" }).click();
  await page.reload();
  await expect(page.locator("p", { hasText: "Chapter 1" })).toBeVisible();
  await expect(page.getByText("1/2 watched")).toBeVisible();
  await page.screenshot({ path: "test-results/episodes.png", animations: "disabled" });
});
test("browser connectivity alone cannot release queued changes", async ({ page }) => {
  const { expenses } = await signIn(page, "/flux");
  await expect(page.getByText("Scheduled this month")).toBeVisible();
  await page.route("**/api/cortex/ping", (route) => route.fulfill({ json: { ok: false } }));
  await page.reload();
  await expect(page.getByRole("status")).toContainText("Offline");
  expect(await page.evaluate(() => navigator.onLine)).toBe(true);
  await add(page);
  await expect(page.getByRole("status")).toContainText("1 pending");
  expect(expenses.size).toBe(0);
  await page.unroute("**/api/cortex/ping");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => expenses.size).toBe(1);
});

test("plain Vite startup and disconnected navigation make no API calls", async ({
  page,
  context,
}) => {
  const external: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith("/api/") || url.origin !== "http://127.0.0.1:5188")
      external.push(r.url());
  });
  await noWebgl(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:5188/");
  for (const name of ["Settings", "FRAME", "FLUX"]) {
    await page.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { name: "Disconnected" })).toBeVisible();
    await expect(page.locator("form")).toHaveCount(0);
    if (name === "Settings") await page.screenshot({ path: "test-results/disconnected.png" });
    await page.getByRole("link", { name: "CORTEX" }).click();
  }
  expect(context.pages().length).toBe(1);
  expect(external).toEqual([]);
});
