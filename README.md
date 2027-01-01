# CORTEX

A personal installable SPA. The illustrated launcher opens FRAME for films and TV or FLUX for expenses and planning. Settings holds a single PocketBase account.

## Local frontend

Use Node 26 and pnpm 12.15.0. Plain `pnpm dev` runs Vite only with no backend configured; the launcher works immediately and data screens show a disconnected state without making API calls. For manual connected use over Tailscale, set `VITE_CORTEX_ORIGIN` in the ignored `.env.local` to the Pi's full HTTPS MagicDNS origin on port 8093. Vite proxies same-origin `/api` requests to that exact origin with TLS verification enabled. The development client remains read-only and blocks writes to production, including imports and cache maintenance. Sign-in requires the authorized production installation to exist.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://127.0.0.1:5173 (Vite does not auto-open a browser). Only the Vite frontend runs here. Production serves the SPA and `/api` from the same HTTPS origin. Never start a second backend.

## Check the project

```sh
pnpm architecture
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm e2e
```

The build produces one dist directory. Browser tests use a fresh local preview of that build and intercept API requests with in-memory fixtures. Screenshots go to test-results. CI has no deployment step.

See [Architecture](docs/ARCHITECTURE.md), [FLUX ledger and planning](docs/FLUX.md), [Adding a module](docs/ADDING_A_MODULE.md), [Design](docs/DESIGN_SYSTEM.md), [Deployment](docs/DEPLOYMENT.md), [Backup and restore](docs/BACKUP_RESTORE.md), and [WatchDeck transition](docs/WATCHDECK_MIGRATION.md).
