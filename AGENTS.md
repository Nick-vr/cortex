# Working on CORTEX

Read PROJECT_BRIEF.md and docs/ARCHITECTURE.md before changing the product.
Use one root pnpm install and one React SPA. Keep TypeScript strict. Use the
generated router tree, thin file routes, lazy module pages and lightweight manifests.
Keep new code close to its feature. Prefer accessible HTML controls and test mobile
layouts, reduced motion and WebGL loss.

- App and routes can consume module index and manifest exports only.
- Each module owns its screens, domain, navigation, queries, validation, writes,
  assets, tests and tokens. No module imports another module, app or routes.
- Core owns the PocketBase client, persistence and connectivity. It can import
  framework-independent shared utilities and types only. Shared has no upstream imports.
- Never discard or silently expire pending writes. Register replay handlers before hydration.
- Run pnpm architecture, pnpm lint, pnpm test, pnpm build and pnpm e2e.
  Inspect rendered screenshots before claiming visual correctness.

## Production only

There is exactly one CORTEX PocketBase, on Raspberry Pi 5 at nick@nickpi.local.
All modules use it. Port 8093 must be checked before installation. The unit is
cortex-pocketbase.service. Software lives under /opt/cortex-pocketbase/ and data
under /var/lib/cortex-pocketbase/. Use Tailscale only. Never change WatchDeck.

Never install or run PocketBase on a laptop. Never create a development, staging
or testing backend. Local development runs Vite only (no browser auto-open),
starts disconnected when `VITE_CORTEX_ORIGIN` is unset, and proxies `/api` over
HTTPS with TLS verification enabled when explicitly configured to the verified
production origin. Keep development read-only. Use browser request fixtures
and pure test data. Never target production with destructive automated tests.
Never commit secrets, exports, backups or databases.

Keep migration and hook sources in pocketbase/. No automatic upgrades. Do not
install, deploy, publish, migrate or import without explicit authorization. Stop the
service, inspect pending migrations and verify a restorable off-device backup
before migrations. Require separate approval for destructive changes. Preserve the
existing release and all pending device writes. Follow docs/DEPLOYMENT.md and
docs/BACKUP_RESTORE.md.
