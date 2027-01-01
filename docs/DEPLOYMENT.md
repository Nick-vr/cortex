# Production deployment

Only run these commands after explicit authorization. There is one CORTEX PocketBase, on nick@nickpi.local. Do not copy WatchDeck's database, stop its service, change its keys or repoint its clients. The laptop runs Vite and builds the release. All PocketBase commands below run on the Pi.

## First installation

1. Confirm the Pi 5 is ARM64, Tailscale is connected, HTTPS is enabled and tailnet policy restricts port 8093 to the owner's devices. Check `ss -H -ltn 'sport = :8093'` and `tailscale serve status`. Stop if either claims the port. On the Pi, provide sudo, curl, unzip, sha256sum, tar, flock, Python 3 and systemd.
2. With installation authorized, run `scripts/deploy.sh install --authorized` in the repository. This stages only the installer and unit. The installer refuses an occupied port or existing paths. It downloads the ARM64 PocketBase 0.39.11 release on the Pi, checks the pinned SHA-256, creates a restricted service user, and installs the binary in /opt/cortex-pocketbase/. It leaves the service stopped.
3. On the Pi, use `sudoedit /etc/cortex-pocketbase.env` to set TMDB_TOKEN. Retain the CORTEX_HOST MagicDNS name. This root-only file stays outside Git. Never put the token in Vite variables.

## Release

Review the hooks and migrations, confirm devices have synced and approve the release. Use `scripts/deploy.sh release --authorized` locally. This runs frontend checks, uploads only dist, hooks, migrations and the activation script, then asks sudo to activate on the Pi. No other environment or backend is started. Any failure requires inspection before proceeding.

Activation inspects pending migrations against `/var/lib/cortex-pocketbase/data.db`, stages an immutable timestamped directory under /opt/cortex-pocketbase/releases, stops cortex-pocketbase.service, verifies port availability, archives /var/lib/cortex-pocketbase/, compares the archive with the stopped directory and records a checksum. The first snapshot may be empty. When existing data has pending migrations, activation restarts the unchanged service and stops after verifying the local snapshot unless `--off-device-backup-verified` is explicitly passed after copying and checking the backup off-device. Once cleared, it applies migrations as the service user, switches the current symlink and starts the service. Version mismatch stops the release. Upgrading PocketBase or changing the installed unit is a separate reviewed operation.

The binary listens only on 127.0.0.1:8093. The global SPA fallback is disabled. A hook routes HTML deep links to pb_public/index.html while excluding assets, /api and /_. Verify with `systemctl status cortex-pocketbase.service` and `curl -fsS http://127.0.0.1:8093/api/health` on the Pi.

## Initial account and private HTTPS

Before publishing the first release, open an SSH tunnel with `ssh -N -L 8093:127.0.0.1:8093 nick@nickpi.local`. Use the one-time setup path from the Pi's private service journal on http://127.0.0.1:8093 to initialize the admin account. Never share setup links. In the admin UI create one regular cortex_accounts record with email, a strong unique password and owner enabled. Public registration is locked. Close the tunnel.

After authorization for private publication, run `sudo tailscale serve --bg --https=8093 http://127.0.0.1:8093` on the Pi. Keep Funnel off. Use the resulting https://nickpi.<tailnet>.ts.net:8093 origin for the PWA and for `VITE_CORTEX_ORIGIN` (which Vite proxies via same-origin `/api` with TLS verification enabled). Keep the same HTTPS origin for all releases to preserve the installed app's IndexedDB.

Check unauthenticated access to /api/watchdeck/export, /api/tmdb/search and /api/collections/flux_expenses/records returns 401. Confirm /_/ loads the admin UI, a nested route refresh opens sign-in, and a regular account can read private data. Check the service worker and install prompt on Android. Do not make test writes against production. Use [the transition plan](WATCHDECK_MIGRATION.md) for personal history and [backup procedures](BACKUP_RESTORE.md) for rollback.

When the FLUX ledger migration is pending, follow the [FLUX rollout checklist](FLUX.md#authorized-rollout-checklist). It covers device queues, legacy counts, private endpoint checks and rollback with accepted operations.
