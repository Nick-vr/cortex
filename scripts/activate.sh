#!/usr/bin/env bash
# Run only on nickpi with an explicitly approved release.
set -euo pipefail
[[ ${1:-} == --authorized && $EUID == 0 && $(hostname -s) == nickpi && $(uname -m) == aarch64 ]] || exit 2
off_device_verified=0
if [[ ${2:-} == --off-device-backup-verified ]]; then
  off_device_verified=1
elif [[ -n ${2:-} ]]; then
  echo "Unknown flag: $2" >&2
  exit 2
fi
grep -aq 'Raspberry Pi 5' /proc/device-tree/model
cd "$(dirname "$0")/.."
base=/opt/cortex-pocketbase
data=/var/lib/cortex-pocketbase
unit=cortex-pocketbase.service
exec 9>/run/cortex-release.lock
flock -n 9
[[ -s dist/index.html && -s dist/sw.js && -d $data && -f pocketbase/pb_hooks/00_guard.pb.js ]]
[[ $("$base/pocketbase" --version) == 'pocketbase version 0.39.11' ]]
grep -q '^TMDB_TOKEN=.' /etc/cortex-pocketbase.env
has_db=0
pending=""
if [[ -f $data/data.db ]]; then
  has_db=1
  pending=$(python3 - "$data/data.db" pocketbase/pb_migrations <<'PY'
import glob, os, sqlite3, sys
db_path, mig_dir = sys.argv[1], sys.argv[2]
conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
applied = {row[0] for row in conn.execute("SELECT file FROM _migrations")}
conn.close()
files = sorted(os.path.basename(p) for p in glob.glob(os.path.join(mig_dir, "*.js")))
for name in files:
    if name not in applied:
        print(name)
PY
)
else
  pending=$(ls -1 pocketbase/pb_migrations/*.js 2>/dev/null | xargs -r -n1 basename | sort || true)
fi
if [[ -n $pending ]]; then
  echo "Pending migrations:"
  printf '  %s\n' $pending
else
  echo "No pending migrations."
fi
stamp=$(date -u +%Y%m%dT%H%M%SZ)
release=$base/releases/$stamp
backup=/var/backups/cortex-pocketbase/$stamp
install -d -m 0755 "$release"
cp -R dist "$release/pb_public"
cp -R pocketbase/pb_hooks pocketbase/pb_migrations "$release/"
chown -R root:root "$release"
chmod -R u=rwX,go=rX "$release"
umask 077
install -d -m 0700 "$backup"
if [[ -L $base/current ]]; then readlink -f "$base/current" > "$backup/previous-release"; fi
systemctl stop "$unit"
listeners=$(ss -H -ltn '( src 127.0.0.1 or src 0.0.0.0 or src [::1] or src [::] ) and sport = :8093')
[[ -z $listeners ]] || { echo "TCP 8093 conflict. Service stopped." >&2; exit 1; }
tar -C /var/lib -cf "$backup/data.tar" cortex-pocketbase
tar -C /var/lib -df "$backup/data.tar"
(cd "$backup" && sha256sum data.tar > SHA256SUMS && sha256sum -c SHA256SUMS)
echo "Backup verified at $backup. On failure keep service stopped and follow docs/BACKUP_RESTORE.md."
if [[ $has_db -eq 1 && -n $pending && $off_device_verified -eq 0 ]]; then
  rm -rf -- "$release"
  if [[ -L $base/current ]]; then systemctl start "$unit"; fi
  echo "Refusing to apply migrations to existing data without a verified off-device backup." >&2
  echo "Copy $backup/data.tar and $backup/SHA256SUMS off-device, verify sha256sum -c SHA256SUMS, then re-run with --off-device-backup-verified." >&2
  exit 3
fi
cd "$release"
sudo -u cortex-pocketbase -- "$base/pocketbase" migrate up --dir="$data" --hooksDir=pb_hooks --migrationsDir=pb_migrations --automigrate=false
ln -s "$release" "$base/next-$stamp"
mv -Tf "$base/next-$stamp" "$base/current"
systemctl enable --now "$unit"
curl -fsS --retry 8 --retry-connrefused --retry-delay 1 http://127.0.0.1:8093/api/health
echo "Activated $release on loopback. Verify before enabling Tailscale Serve."
