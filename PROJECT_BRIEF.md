# CORTEX — Project brief

Build one private, mobile-first PWA for Nick. The home screen opens independent apps. FRAME tracks films and series. FLUX manages monthly expenses. Keep the launcher focused on choosing an app.

## Operating agreement — read before running commands

CORTEX has exactly one PocketBase instance, production on Nick’s Raspberry Pi 5. This supersedes any earlier instructions to provision additional instances. Preserve the current implementation and resume the active phase. Merge these decisions into AGENTS.md, scripts and documentation. Do not reset the project.

| Purpose | Target |
| --- | --- |
| Laptop | Vite frontend, frontend tooling and browser tests only |
| Raspberry Pi | nick@nickpi.local over SSH, verify host identity before use |
| CORTEX | cortex-pocketbase.service, proposed loopback port 8093, verify availability first |
| Program and release files | /opt/cortex-pocketbase/ |
| Persistent PocketBase data directory | /var/lib/cortex-pocketbase/ via explicit --dir |
| Private access | HTTPS over Tailscale, one verified origin for PWA and API |
| Existing services | Leave WatchDeck on 8090 and NickOS on 8091 untouched |

- Never install, download, initialize or start the PocketBase server on the laptop, in containers or in CI. The browser SDK is allowed. No dev, staging or test PocketBase. No separate production port 8094.
- In the repo, check package scripts, Vite plugins, IDE tasks and startup scripts. Remove CORTEX-specific automatic backend startup, installer links, dashboard launches, seeding and migrations. If a local server was previously started, identify it before stopping only that CORTEX-owned process. Never delete existing data or kill arbitrary processes.
- pnpm dev starts Vite only. No browser auto-open. The launcher, navigation and visual approval must work with no backend configuration. Never trigger PocketBase setup from a frontend route.
- For manual connected use, explicitly configure the verified private HTTPS origin in an untracked local environment file. Prefer a Vite /api proxy to that exact origin, with TLS verification enabled. Use same-origin /api in production. No fallback to a local PocketBase, WatchDeck or NickOS. Without configuration show an offline or disconnected state for data features.
- Connected laptop edits affect real production data. Make this clear in local connection settings. Do not queue demo actions for later replay. Automated tests use mocked HTTP, fixtures and isolated browser storage. Block real backend requests in tests. No production seeds, test records or automated writes.
- Prepare scripts and documentation locally. This brief does not authorize remote installation, service changes, production writes, migration, import or deployment. Obtain explicit authorization before those actions. User-initiated operations in the finished app are separate.
- Keep secrets, databases, exports and backups outside Git and public assets. Never bundle TMDB tokens, admin credentials or shared backend keys in the PWA.

## Architecture

One Git repository, root package.json, pnpm lockfile, application entry, build, deployment workflow, PWA manifest and service worker. Use a modular monolith with route-based lazy loading. No separate module packages, workspaces, microfrontends, iframes or independent deployments.

Use React, strict TypeScript, Vite, TanStack Router, Query and Form, Zod, Tailwind CSS v4, customized shadcn/ui primitives, Lucide, PocketBase JS SDK, IndexedDB, vite-plugin-pwa, Three.js, React Three Fiber, Drei and GSAP as needed. Use Biome, Vitest and Playwright. Keep compatible installed versions and verify version-specific APIs.

```text
src/
  app/                 launcher, navigation, settings, providers, module-registry.ts
  core/                auth, PocketBase client, query, offline, storage, PWA
  shared/              reusable UI, tokens, hooks, utilities, types
  modules/
    frame/             manifest.ts, index.ts, module-owned implementation
    flux/              manifest.ts, index.ts, module-owned implementation
  routes/              thin route adapters for /, /settings, /frame/*, /flux/*
  main.tsx
pocketbase/
  pb_hooks/
  pb_migrations/
public/
docs/
AGENTS.md
```

- Each module owns its pages, layout, navigation, components, features, business rules, queries, mutations, API services, schemas, types, assets, styles and tests. Create directories as needed.
- Modules may depend on core and shared. No imports between modules or from modules into app or routes. Shared must not import core or modules. Core may use neutral shared utilities. Shell and routes consume module public entry points only. Enforce boundaries and detect cycles in CI.
- Register typed metadata for id, name, route, order, enabled state, accent, launcher presentation and lazy 3D component. Keep heavy imports out of the registry. Adding a third module requires no edits to FRAME or FLUX. Provide a layout for additional modules without shrinking existing targets to unusable widths.
- Each module gets its own error boundary and loading state. Support deep links, refresh, browser and Android back, and a clear return to CORTEX. Keep launcher UI off module pages.

## Crystal launcher

Use the approved Crystal image when available. Render an OLED-black screen with a small widely spaced CORTEX wordmark at top left and a working settings control at top right. Below it, two equal full-height tappable columns, a subtle vertical divider, abundant negative space and aligned upward arrows above the names. Respect mobile safe areas. Leave system chrome to the device.

FRAME has four upright thin bevelled glass panels with dark cyan edges. FLUX has four suspended amber glass discs at subtly different angles. Render real procedural 3D geometry with controlled studio reflections. Use one shared WebGL canvas where feasible and accessible DOM links over the full tap areas. Keep labels readable and navigation usable before WebGL loads.

Float subtly at rest. On selection, separate the panels or align and spread the discs, then move into the selected app. Reverse on return. Aim for 350–600 ms without blocking navigation. Support reduced motion, keyboard input, touch and a polished non-WebGL fallback. Cap pixel density, adapt quality, pause hidden scenes and free GPU resources on exit. Target smooth 60 fps on capable phones.

Avoid filler copy, dashboard widgets, badges, fake statuses, decorative controls, gratuitous glow and default component-library styling.

## FRAME — preserve WatchDeck

Inspect https://github.com/Nick-vr/watchDeck as a read-only source. Reuse tested domain logic, tests and TMDB proxy behavior. If access is missing, record the gap and continue unrelated work. Never substitute another project or alter the original repo.

Preserve search, discovery, recommendations, Belgian streaming availability, movie and series tracking, Continue Watching, next-episode and season logic, bulk actions, watchlists, favourites, rewatches, ratings, history, calendar, statistics, settings and export. Adapt Capacitor functionality to browser APIs. Preserve offline tracking through restarts and reconnection.

Retain compatible collection names where practical. The existing Android client uses a shared key and separate local storage. Before any authorized cutover, sync pending Android writes, verify an external backup and export, plan an owner-aware import into CORTEX and compare record counts, relationships and sample watch histories. Use a dry-run validator on export files. Do not assume the PWA can read the APK’s storage. Keep the old service available and unchanged. Avoid concurrent edits during cutover.

## FLUX — monthly costs

Support adding, editing, archiving recurring costs and deleting with confirmation. Include categories, filters, search, sorting, month navigation, payment dates, start and optional end dates, notes and active state. Support one-time, weekly, monthly, quarterly and annual schedules.

Store integer euro cents, format for nl-BE, and use Europe/Brussels calendar dates. Handle leap years and short months without recurring date drift. Preserve past amounts when changing future occurrences. Distinguish scheduled, paid and normalized monthly costs. Prevent duplicate occurrences.

Show selected-month totals, one-time costs, recurring commitments, annual estimates, category breakdowns, upcoming payments, historical trends and monthly comparisons. Use amber accents, interactive segmented 3D charts and bars with exact values and accessible alternatives. Use real data or an honest empty state.

## Shared backend and offline behavior

Use one regular PocketBase account for all modules. Disable public registration. Enforce ownership and authorization on collections, custom routes, imports and exports. Keep TMDB credentials server-side. The legacy WatchDeck key must never grant access to FLUX. Prefix new collections with flux_ or cortex_ as appropriate. Scope legacy hooks explicitly. Check PocketBase version compatibility before reusing them. Keep hooks and migrations under version control. No automatic server upgrades.

Use an installable manifest, icons, standalone mode, offline shell and safe updates. Namespace query keys, persisted data and queues by module, user and backend. Keep private API responses out of generic service-worker caches. Isolate pending writes across sign-outs and preserve them during updates and cleanup. Restore replay handlers before resuming writes, even when the module has not reopened. Check actual backend reachability and handle conflicts, authentication failures and retries without duplicate writes.

## Release and verification

Prepare one repeatable Pi release workflow for frontend assets, hooks and migrations. Serve built assets through pb_public, with SPA fallback only for navigation and never for /api, /_/ or missing assets. Keep data and secrets outside release replacement paths. Verify the private HTTPS address and access controls before connecting. No public exposure.

Inspect pending migrations before server startup or restart. Before any authorized migration, verify a restorable off-device backup, document rollback for code and data, and stop if recovery is uncertain. Validate schema and data transformations offline with fixtures and exported files. Report any live behavior that remains unverified.

Run type checking, Biome, architecture checks, Vitest, production build and targeted Playwright journeys. Inspect rendered screenshots at 360×800, 390×844, 412×915, tablet and desktop. Check navigation, touch targets, overflow, settings, reduced motion, WebGL failure, offline reload, queued writes and expense calculations. Verify that dev startup opens no installer and tests cannot contact production.

Keep README.md, AGENTS.md and concise docs for architecture, module creation, design, deployment, backup and restore, and WatchDeck migration aligned.

## Delivery sequence

0. Audit current work, existing WatchDeck sources and local startup behavior.
1. Establish the shell, architecture checks, registry, routes and PWA foundation.
2. Finish the Crystal launcher, settings and navigation to minimal module entry pages.
3. Integrate FRAME and preserve WatchDeck behavior.
4. Implement FLUX and its analytics.
5. Verify shared authentication, offline behavior and backend integration.
6. Complete regression checks and prepare the release.

Respect the current task scope. If working on the initial launcher milestone, stop after phase 2 for visual review. Report screenshots, checks actually run and outstanding issues. Updating this brief does not restart completed phases or authorize a deployment.
