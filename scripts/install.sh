#!/usr/bin/env bash
# First installation on the Pi only. Never replace an existing binary or service.
set -euo pipefail
[[ ${1:-} == --authorized && $EUID == 0 && $(hostname -s) == nickpi && $(uname -m) == aarch64 ]] || exit 2
grep -aq 'Raspberry Pi 5' /proc/device-tree/model
cd "$(dirname "$0")/.."
base=/opt/cortex-pocketbase
data=/var/lib/cortex-pocketbase
unit=cortex-pocketbase.service
for path in "$base" "$data" /etc/cortex-pocketbase.env "/etc/systemd/system/$unit"; do
  [[ ! -e "$path" ]] || { echo "Already exists: $path" >&2; exit 1; }
done
listeners=$(ss -H -ltn 'sport = :8093')
serve=$(tailscale serve status --json)
[[ -z $listeners && $serve != *8093* ]] || { echo "8093 in use" >&2; exit 1; }
host=$(tailscale status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')
[[ $host =~ ^nickpi\.[a-z0-9.-]+\.ts\.net$ ]]
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
curl -fsSL https://github.com/pocketbase/pocketbase/releases/download/v0.39.11/pocketbase_0.39.11_linux_arm64.zip -o "$tmp/pb.zip"
echo "8c785618840df7ebba795fdf4eba33a5fed64ac5307ad8023b955b4ebb82048b  $tmp/pb.zip" | sha256sum -c -
unzip -q "$tmp/pb.zip" pocketbase -d "$tmp"
useradd --system --user-group --home-dir "$data" --no-create-home --shell /usr/sbin/nologin cortex-pocketbase
install -d -m 0755 "$base/releases"
install -d -o cortex-pocketbase -g cortex-pocketbase -m 0700 "$data"
install -m 0755 "$tmp/pocketbase" "$base/pocketbase"
install -m 0644 "pocketbase/$unit" "/etc/systemd/system/$unit"
umask 077
printf 'CORTEX_HOST=%s\nTMDB_TOKEN=\n' "$host" > /etc/cortex-pocketbase.env
systemctl daemon-reload
echo 'Installation prepared. Configure the environment file and authorize the first release separately.'
