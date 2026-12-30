# Backup and restore

Run only on nickpi with explicit authorization. Never substitute WatchDeck paths. Check every device for pending writes before any maintenance. A server snapshot cannot contain a device's unsynced queue.

Every activation inspects pending migrations, stops the service and verifies a full snapshot before applying migrations. Snapshots are under /var/backups/cortex-pocketbase/<UTC timestamp>/ with data.tar, SHA256SUMS and, after first install, previous-release. When pending migrations affect an existing database, copy `data.tar` and `SHA256SUMS` to separate protected off-device storage, verify `sha256sum -c SHA256SUMS` and `tar -tf data.tar` there, and only then re-run activation with `--off-device-backup-verified`. Preserve matching release directories. Keep encrypted off-device copies of backups, the unit, the pinned binary and the environment file in separate protected storage. Confirm free space and test archive integrity regularly. Never commit them.

## Before imports or independent maintenance

Use a privileged shell on the Pi. Stop on any error. Keep the service stopped until verification completes.

```sh
set -eu
umask 077
snapshot=/var/backups/cortex-pocketbase/$(date -u +%Y%m%dT%H%M%SZ)
mkdir -m 700 "$snapshot"
systemctl stop cortex-pocketbase.service
readlink -f /opt/cortex-pocketbase/current > "$snapshot/previous-release"
tar -C /var/lib -cf "$snapshot/data.tar" cortex-pocketbase
tar -C /var/lib -df "$snapshot/data.tar"
(cd "$snapshot" && sha256sum data.tar > SHA256SUMS && sha256sum -c SHA256SUMS)
systemctl start cortex-pocketbase.service
```

## Rollback

1. Pause device edits and close clients without clearing storage. Record newer changes and obtain approval before restoring older data. Stop cortex-pocketbase.service. Retain the failed release and take a separate snapshot of the current data.
2. Verify the chosen archive using `sha256sum -c SHA256SUMS` in its directory. Inspect `tar -tf data.tar` for the expected cortex-pocketbase/ root. Confirm previous-release points to the correct existing release and the binary matches.
3. Rename the stopped data directory to a unique recovery path. Extract the verified archive under /var/lib as root, preserving ownership and permissions. Point /opt/cortex-pocketbase/current at the matching previous release using a temporary symlink and atomic rename. Never run down migrations. For a failed first install with no prior release, leave the service stopped.
4. Start the service. Check logs, health, sign-in, authorization, record counts, saved relationships and FLUX totals. Reconcile any changes made after the snapshot before resuming synchronization. Retain both snapshots until verified.
