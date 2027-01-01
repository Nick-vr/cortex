import { expect, type Page, test } from "@playwright/test";

const errors: string[] = [];
const expectedErrors = new Set<number>();
test.beforeEach(async ({ page, context }) => {
  errors.length = 0;
  expectedErrors.clear();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      ![...expectedErrors].some((code) => m.text().includes(`status of ${code}`))
    )
      errors.push(m.text());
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
type Entry = { key: string; revision: number; body: Record<string, unknown> | null };
function fluxFixture(legacy: Record<string, unknown>[] = []) {
  return {
    legacy,
    entries: new Map<string, Entry>(),
    operations: new Map<string, Entry[]>(),
    reject: 0,
  };
}
async function signIn(page: Page, path: string, flux = fluxFixture()) {
  const { entries: expenses } = flux;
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
    if (
      p === "/api/collections/flux_entries/records" ||
      p === "/api/collections/flux_expenses/records"
    ) {
      const items = p.includes("flux_entries") ? [...expenses.values()] : flux.legacy;
      return route.fulfill({
        json: { items, page: 1, perPage: 500, totalItems: items.length, totalPages: 1 },
      });
    }
    if (p.startsWith("/api/flux/operations")) {
      if (req.method() === "GET")
        return route.fulfill({
          json: { entries: flux.operations.get(p.split("/").at(-1) ?? "") ?? null },
        });
      const { id, changes } = req.postDataJSON() as { id: string; changes: Entry[] };
      writes.push(p);
      if (flux.reject)
        return route.fulfill({
          status: flux.reject,
          json: { message: "Fixture rejected the bill amount." },
        });
      const accepted = flux.operations.get(id);
      if (accepted) return route.fulfill({ json: { entries: accepted } });
      if (changes.some((change) => (expenses.get(change.key)?.revision ?? 0) !== change.revision))
        return route.fulfill({
          status: 409,
          json: { message: "Another device changed this record." },
        });
      const entries = changes.map((edit) => ({ ...edit, revision: edit.revision + 1 }));
      for (const entry of entries) expenses.set(entry.key, entry);
      flux.operations.set(id, entries);
      return route.fulfill({ json: { entries } });
    }
    const rows = p.includes("movie_watches")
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
  return { expenses, watches, writes, episodes, flux };
}
async function add(page: Page) {
  await page.getByRole("button", { name: "Add bill" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("Rail pass");
  await page.getByLabel("Amount (€)").fill("79,99");
  await page.getByLabel("Category", { exact: true }).fill("Transport");
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(
    page.locator(".payment-line .entry").filter({ hasText: "Rail pass" }).first(),
  ).toBeVisible();
}
function billFixture(
  name: string,
  amount: number,
  anchor: string,
  category = "Transport",
  recurrence = "Monthly",
  paidDates: string[] = [],
) {
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]/g, "-"),
    paidDates,
    versions: [
      {
        name,
        amount,
        category,
        recurrence,
        start: anchor,
        payment: anchor,
        effective: anchor,
        end: "",
        notes: "",
        archived: false,
      },
    ],
  };
}
test("monthly edits, payment history, chart fallback, archive and deletion confirmation", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-03-16T13:00:00+01:00"));
  const { expenses } = await signIn(page, "/flux?month=2026-03");
  await add(page);
  await expect.poll(() => expenses.size).toBe(1);
  const payment = page.getByRole("button", { name: /^Payment · Rail pass/ }).last();
  await payment.click();
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect
    .poll(() => [...expenses.values()].find((e) => e.body?.kind === "settlement")?.body?.closed)
    .toBe(true);
  await page.reload();
  await expect(page.locator(".payment-line").filter({ hasText: "Rail pass" }).last()).toContainText(
    "Paid",
  );
  await page.screenshot({ path: "test-results/flux-paid.png", animations: "disabled" });
  await page.getByLabel("Next month").click();
  await page.locator(".payment-line .entry").filter({ hasText: "Rail pass" }).last().click();
  await page.getByLabel("Amount (€)", { exact: true }).fill("85,25");
  await page.getByRole("button", { name: "Preview changes" }).click();
  await expect(page.getByText(/After ·/)).toContainText("255,75");
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(page.locator(".payment-line").filter({ hasText: "Rail pass" }).last()).toContainText(
    "85,25",
  );
  await page.getByLabel("Previous month").click();
  await expect(page.locator(".payment-line").filter({ hasText: "Rail pass" }).last()).toContainText(
    "79,99",
  );
  await page.getByRole("link", { name: "Insights" }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: /^Transport/ }).click();
  await expect(page.getByText(/contributing entries/)).toBeVisible();
  await page.screenshot({
    path: "test-results/insights.png",
    animations: "disabled",
    fullPage: true,
  });
  await page
    .locator("canvas")
    .evaluate((canvas) => canvas.dispatchEvent(new Event("webglcontextlost")));
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Transport/ })).toBeVisible();
  await page.getByRole("link", { name: "Bills" }).click();
  await page.getByLabel("Next month").click();
  await page.locator(".payment-line .entry").filter({ hasText: "Rail pass" }).click();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await page.getByRole("button", { name: "Archive bill", exact: true }).click();
  await expect(page.getByText(/Archived|ends/)).toBeVisible();
  await page.locator(".payment-line .entry").filter({ hasText: "Rail pass" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Edit bill" })).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete bill", exact: true }).click();
  await expect
    .poll(() => [...expenses.values()].find((e) => e.body?.kind === "schedule")?.body?.hidden)
    .toBe(true);
  expect(expenses.size).toBe(2);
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
  await expect(page.getByText("Full scheduled bill total")).toBeVisible();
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
    if (path === "/flux")
      await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    else await expect(page.locator(".screen-detail").first()).toBeVisible();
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
  await expect(page.getByText("Full scheduled bill total")).toBeVisible();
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

test("long ledgers, filters and Android-style back at five viewport sizes", async ({ page }) => {
  await page.addInitScript(() => {
    let shifts = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!entry.hadRecentInput) shifts += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
    Object.defineProperty(window, "fluxLayoutShift", { get: () => shifts });
  });
  await page.clock.setFixedTime(new Date("2026-03-16T13:00:00+01:00"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const records = [
    billFixture("Housing", 98000, "2026-01-03", "Home", "Monthly", [
      "2026-01-03",
      "2026-02-03",
      "2026-03-03",
    ]),
    billFixture("Rail pass", 7999, "2026-01-15"),
    billFixture("Insurance", 73500, "2026-03-20", "Car", "Yearly"),
    ...Array.from({ length: 34 }, (_, i) =>
      billFixture(
        `Subscription ${i + 1}`,
        699 + i * 100,
        `2026-03-${String((i % 28) + 1).padStart(2, "0")}`,
        "Subscriptions",
      ),
    ),
  ];
  await signIn(page, "/flux?month=2026-03", fluxFixture(records));
  await expect(page.getByText(/earlier overdue/)).toBeVisible();
  expect(await page.evaluate(() => Number(Reflect.get(window, "fluxLayoutShift")))).toBeLessThan(
    0.25,
  );
  expect(
    await page.evaluate(() =>
      performance.getEntriesByType("resource").some((entry) => entry.name.includes("/Donut-")),
    ),
  ).toBe(false);
  await page.getByLabel("Payment filters").click();
  await page.getByLabel("Payment category").selectOption({ label: "Transport" });
  await expect(page.getByText("Filtered subtotal", { exact: false })).toContainText("79,99");
  await page.getByLabel("Payment filters").click();
  await expect(page.getByRole("button", { name: "Transport ×" })).toBeVisible();
  await page.getByLabel("Search payments").fill("no such bill");
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.getByText("Full scheduled bill total")).toBeVisible();
  for (const [width, height] of [
    [360, 800],
    [390, 844],
    [412, 915],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await noOverflow(page);
    for (const label of ["Record spending", "Previous month", "Next month", "Add bill"]) {
      const box = await page.getByRole("button", { name: label, exact: true }).boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    await page.screenshot({
      path: `test-results/flux-ledger-${width}.png`,
      animations: "disabled",
    });
  }
  await page.getByRole("link", { name: "Bills" }).click();
  await expect(page).toHaveURL(/month=2026-03/);
  await expect(page.getByText(/Next renewal 20 Mar 2026/)).toBeVisible();
  await page.screenshot({ path: "test-results/flux-expenses-1440.png", animations: "disabled" });
  await page.locator(".payment-line .entry").filter({ hasText: "Rail pass" }).click();
  await page.getByLabel("Amount (€)", { exact: true }).fill("1.234,56");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Edit bill" })).toBeVisible();
  await page.evaluate(() => history.back());
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/flux\/schedules/);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
});

test("rejected and conflicting bill drafts are retained independently after reload", async ({
  page,
}) => {
  expectedErrors.add(400);
  expectedErrors.add(409);
  await page.clock.setFixedTime(new Date("2026-03-16T13:00:00+01:00"));
  const state = fluxFixture([billFixture("Rail pass", 7999, "2026-03-15")]);
  await signIn(page, "/flux/schedules?month=2026-03", state);
  const edit = async (value: string) => {
    await page.locator(".payment-line .entry").filter({ hasText: "Rail pass" }).last().click();
    await page.getByLabel("Amount (€)", { exact: true }).fill(value);
    await page.getByRole("button", { name: "Preview changes" }).click();
  };
  state.reject = 400;
  await edit("109,00");
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Changes to review" })).toBeVisible();
  await page.reload();
  const review = page.getByRole("region", { name: "Saved drafts" });
  await review.locator("summary").click();
  await expect(review).toContainText("Fixture rejected the bill amount");
  await expect(review).toContainText("109,00");
  await expect(review).toContainText("79,99");
  state.reject = 0;
  await review.getByRole("button", { name: "Correct bill" }).click();
  await expect(page.getByLabel("Amount (€)", { exact: true })).toHaveValue("109,00");
  await page.getByLabel("Amount (€)", { exact: true }).fill("89,00");
  await page.getByRole("button", { name: "Preview changes" }).click();
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(review).toHaveCount(0);
  await edit("99,00");
  const remote = state.entries.get("rail-pass");
  if (!remote?.body) throw Error("Missing mock schedule");
  const versions = remote.body.versions as { amount: number }[];
  state.entries.set("rail-pass", {
    ...remote,
    revision: remote.revision + 1,
    body: { ...remote.body, versions: versions.map((v) => ({ ...v, amount: 9200 })) },
  });
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await review.locator("summary").click();
  await expect(review).toContainText("Another device changed this record");
  await expect(review).toContainText("99,00");
  await expect(review).toContainText("92,00");
  await page.screenshot({ path: "test-results/flux-conflict.png", animations: "disabled" });
});

test("fresh setup, spending, reserve, goals and private restore", async ({ page, context }) => {
  await page.clock.setFixedTime(new Date("2026-03-16T13:00:00+01:00"));
  const state = fluxFixture([billFixture("Insurance", 73500, "2026-07-16", "Car", "Yearly")]);
  await signIn(page, "/flux/planning?month=2026-03", state);
  await page.getByRole("button", { name: "Set balance" }).click();
  await page.getByLabel("Spendable balance (€)", { exact: true }).fill("2.340,00");
  await page.getByLabel("Minimum cash floor (€)").fill("400");
  await page.getByRole("button", { name: "Save balance" }).click();
  await page.getByRole("button", { name: "Add income" }).click();
  await page.getByLabel("Income name").fill("Net pay");
  await page.getByLabel("Net amount (€)").fill("2530");
  await page.getByLabel("First payday").fill("2026-03-27");
  await page.getByRole("button", { name: "Save income" }).click();
  await expect(page.getByRole("heading", { name: "12-month cash forecast" })).toBeVisible();
  await page.getByRole("button", { name: "Add goal" }).click();
  await page.getByLabel("Goal name").fill("Bike");
  await page.getByLabel("Target (€)").fill("920");
  await page.getByLabel("Deadline").fill("2026-09-10");
  await page.getByRole("button", { name: "Save goal" }).click();
  await expect(page.getByRole("progressbar", { name: "Bike progress" })).toBeVisible();
  await page.getByRole("link", { name: "Bills" }).click();
  await page.getByRole("button", { name: "Add reserve" }).click();
  await page
    .getByRole("combobox", { name: "Bill", exact: true })
    .selectOption({ label: "Insurance" });
  await page.getByLabel("Already reserved (€)").fill("140");
  await page.getByRole("button", { name: "Save reserve" }).click();
  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Record spending" }).click();
  await page.getByLabel("Description").fill("Market");
  await page.getByLabel("Amount (€)", { exact: true }).fill("57,25");
  await page.getByLabel("Category", { exact: true }).fill("Groceries");
  await page.getByRole("button", { name: "Save spending" }).click();
  await expect(page.getByRole("heading", { name: "Recorded spending" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Market/ })).toBeVisible();
  await expect.poll(() => state.entries.size).toBe(5);
  await page.getByRole("link", { name: "Planning", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Savings goals" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Flexible limits" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Recent transfers" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What-if scenarios" })).toHaveCount(0);
  await page.screenshot({
    path: "test-results/flux-planning.png",
    animations: "disabled",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Insights" }).click();
  const exporting = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON", exact: true }).click();
  const path = await (await exporting).path();
  if (!path) throw Error("Missing test download");
  await context.setOffline(true);
  await expect(page.getByRole("status")).toContainText("Offline");
  await page.getByText("Check a JSON restore offline").click();
  await page.getByLabel("FLUX JSON file").setInputFiles(path);
  await expect(page.getByText(/1 bills · 0 settlements · 1 goals/)).toBeVisible();
  expect(state.entries.size).toBe(5);
});

test("restores a legacy paid-date queue from the launcher without overwriting newer terms", async ({
  page,
}) => {
  const prior = billFixture("Rail pass", 7999, "2026-01-15", "Transport", "Monthly", [
    "2026-02-15",
  ]);
  const remote = {
    ...prior,
    versions: [...prior.versions, { ...prior.versions[0], amount: 9000, effective: "2026-04-15" }],
  };
  const fixture = fluxFixture([remote]);
  await page.clock.setFixedTime(new Date("2026-03-16T13:00:00+01:00"));
  await signIn(page, "/flux?month=2026-03", fixture);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.evaluate(
    async ({ prior }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open("keyval-store");
        open.onupgradeneeded = () => open.result.createObjectStore("keyval");
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction("keyval", "readwrite");
          const change = {
            id: prior.id,
            value: { ...prior, paidDates: [...prior.paidDates, "2026-03-15"] },
          };
          transaction.objectStore("keyval").put(
            {
              mutations: [
                {
                  mutationKey: ["flux", "expenses"],
                  scope: { id: "personal" },
                  state: {
                    context: { previous: [prior] },
                    error: null,
                    failureCount: 0,
                    failureReason: null,
                    isPaused: true,
                    status: "pending",
                    variables: change,
                    submittedAt: Date.now(),
                  },
                },
              ],
              queries: [],
            },
            `cortex:${location.origin}:fixture:state`,
          );
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
      } finally {
        db.close();
      }
    },
    { prior },
  );
  await page.goto("/");
  await postersReady(page);
  await expect.poll(() => fixture.entries.get("l:rail-pass:2026-03-15")?.body?.paid).toBe(true);
  expect(fixture.legacy[0]).toEqual(remote);
  await page.goto("/flux?month=2026-03");
  await expect(page.locator(".payment-line").filter({ hasText: "Rail pass" }).last()).toContainText(
    "Paid · legacy",
  );
});

test("two isolated offline clients replay independent FLUX writes in either order", async ({
  browser,
}) => {
  for (const paymentFirst of [true, false]) {
    const fixture = fluxFixture([
      billFixture("Rail pass", 7999, "2026-01-15", "Transport", "Monthly", ["2026-02-15"]),
    ]);
    const contexts = await Promise.all(
      [0, 1].map(() =>
        browser.newContext({
          baseURL: "http://127.0.0.1:4179",
          viewport: { width: 390, height: 844 },
          locale: "en-GB",
        }),
      ),
    );
    try {
      for (const context of contexts)
        await context.route("**/*", (route) => {
          const url = new URL(route.request().url());
          return url.origin === "http://127.0.0.1:4179" && !url.pathname.startsWith("/api/")
            ? route.continue()
            : route.abort();
        });
      const [payer, editor] = await Promise.all(contexts.map((context) => context.newPage()));
      for (const page of [payer, editor]) {
        page.on("pageerror", (e) => errors.push(e.message));
        await page.clock.setFixedTime(new Date("2026-03-16T13:00:00+01:00"));
      }
      await Promise.all([
        signIn(payer, "/flux?month=2026-03", fixture),
        signIn(editor, "/flux/schedules?month=2026-04", fixture),
      ]);
      await expect(
        payer.getByRole("button", { name: "Payment · Rail pass · 2026-03-15" }),
      ).toBeVisible();
      await expect(
        editor.locator(".payment-line .entry").filter({ hasText: "Rail pass" }),
      ).toBeVisible();
      await Promise.all(contexts.map((context) => context.setOffline(true)));
      await payer.getByRole("button", { name: "Payment · Rail pass · 2026-03-15" }).click();
      await payer.getByRole("button", { name: "Record payment" }).click();
      await editor.locator(".payment-line .entry").filter({ hasText: "Rail pass" }).click();
      await editor.getByLabel("Amount (€)", { exact: true }).fill("90");
      await editor.getByRole("button", { name: "Preview changes" }).click();
      await editor.getByRole("button", { name: "Save bill", exact: true }).click();
      await expect(payer.getByRole("status")).toContainText("1 pending");
      await expect(editor.getByRole("status")).toContainText("1 pending");
      expect(fixture.entries.size).toBe(0);
      for (const index of paymentFirst ? [0, 1] : [1, 0]) {
        await contexts[index].setOffline(false);
        await expect
          .poll(() => fixture.entries.has(index === 0 ? "p:rail-pass:2" : "rail-pass"))
          .toBe(true);
      }
      expect(fixture.operations.size).toBe(2);
      expect(fixture.legacy[0].paidDates).toEqual(["2026-02-15"]);
      expect(fixture.entries.get("rail-pass")?.body?.versions).toMatchObject([
        {},
        { amount: 9000, effective: "2026-04-15" },
      ]);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  }
});

test("previews a mapped CSV batch and saves only confirmed non-duplicate bills", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-03-16T13:00:00+01:00"));
  const state = fluxFixture([billFixture("Rail pass", 7999, "2026-01-15")]);
  await signIn(page, "/flux/schedules?month=2026-03", state);
  await page.getByRole("button", { name: "CSV", exact: true }).click();
  await page.getByLabel("CSV file").setInputFiles({
    name: "bills.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "bill;amount;category;recurrence;payment\nRail pass;79,99;Transport;Monthly;2026-03-15\nWater;83,19;Home;Quarterly;2026-03-22\nInsurance;1.234,56;Home;Yearly;2026-04-04",
    ),
  });
  const modal = page.getByRole("dialog", { name: "Preview bills from CSV" });
  await modal.getByRole("combobox", { name: "name", exact: true }).selectOption({ label: "bill" });
  await modal.getByRole("button", { name: "Preview rows" }).click();
  await expect(modal.getByText("2 ready · 1 duplicates · 0 invalid")).toBeVisible();
  expect(state.entries.size).toBe(0);
  await modal.getByRole("button", { name: "Confirm bills" }).click();
  await page.getByRole("button", { name: "Import bills", exact: true }).click();
  await expect.poll(() => state.entries.size).toBe(2);
  expect(state.operations.size).toBe(1);
});

test("replays an accepted operation after its response is lost without duplicating a bill", async ({
  page,
}) => {
  const state = fluxFixture();
  const { writes } = await signIn(page, "/flux", state);
  const observer = (message: import("@playwright/test").ConsoleMessage) => {
    if (message.text().includes("net::ERR_FAILED")) {
      const index = errors.indexOf(message.text());
      if (index >= 0) errors.splice(index, 1);
    }
  };
  page.on("console", observer);
  await page.route(
    "**/api/flux/operations",
    async (route) => {
      const { id, changes } = route.request().postDataJSON() as { id: string; changes: Entry[] };
      const entries = changes.map((edit) => ({ ...edit, revision: edit.revision + 1 }));
      for (const entry of entries) state.entries.set(entry.key, entry);
      state.operations.set(id, entries);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await add(page);
  await expect(page.getByRole("status")).toContainText("Offline · 1 pending");
  expect(state.operations.size).toBe(1);
  await page.goto("/");
  await postersReady(page);
  await expect.poll(() => writes.length).toBe(1);
  expect(state.entries.size).toBe(1);
  expect(state.operations.size).toBe(1);
  await page.getByRole("link", { name: "FLUX", exact: true }).click();
  await expect(
    page.locator(".payment-line .entry").filter({ hasText: "Rail pass" }).last(),
  ).toBeVisible();
});

test("earlier-month bills, future-month spending dates, emergency transfers and goal reordering", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-03-16T13:00:00+01:00"));
  const state = fluxFixture();
  await signIn(page, "/flux?month=2026-03", state);
  // New bill due earlier in the month saves in 1 tap (no hidden start-date trap).
  await page.getByRole("button", { name: "Add bill" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("Water");
  await page.getByLabel("Amount (€)", { exact: true }).fill("42,50");
  await page.getByRole("button", { name: "Housing", exact: true }).click();
  await page.getByLabel("Due date", { exact: true }).fill("2026-03-10");
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(
    page.locator(".payment-line .entry").filter({ hasText: "Water" }).first(),
  ).toBeVisible();
  // Navigating to next month and recording spending defaults booked date to today (not future).
  await page.getByLabel("Next month").click();
  await page.getByRole("button", { name: "Record spending" }).click();
  await page.getByLabel("Description", { exact: true }).fill("Coffee");
  await page.getByLabel("Amount (€)", { exact: true }).fill("4,50");
  await page.getByRole("button", { name: "Food", exact: true }).click();
  await page.getByRole("button", { name: "Save spending" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Planning hides the month switcher, allows direct emergency transfer with optional label, and reorders goals.
  await page.getByRole("link", { name: "Planning", exact: true }).click();
  await expect(page.getByText("Live from today")).toBeVisible();
  await page.getByRole("button", { name: "Transfer", exact: true }).first().click();
  await page.getByLabel("Transfer amount (€)").fill("250");
  await page.getByRole("button", { name: "Save transfer" }).click();
  await expect(page.getByText("Deposit · Emergency cash")).toBeVisible();
  for (const [label, target, deadline] of [
    ["Holiday", "1200", "2026-08-01"],
    ["Laptop", "1800", "2026-12-01"],
  ] as const) {
    await page.getByRole("button", { name: "Add goal" }).click();
    await page.getByLabel("Goal name").fill(label);
    await page.getByLabel("Target (€)").fill(target);
    await page.getByLabel("Deadline").fill(deadline);
    await page.getByRole("button", { name: "Save goal" }).click();
  }
  await page.getByRole("button", { name: "Move Laptop up" }).click();
  await expect
    .poll(() =>
      [...state.entries.values()]
        .filter((e) => e.body?.kind === "goal")
        .sort((a, b) => Number(a.body?.priority) - Number(b.body?.priority))
        .map((e) => e.body?.label),
    )
    .toEqual(["Laptop", "Holiday"]);
});
