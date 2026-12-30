#!/usr/bin/env bash
# Explicitly invoked only. No CI deployment.
set -euo pipefail
[[ ${2:-} == --authorized ]] || { echo 'Specify install or release followed by --authorized' >&2; exit 2; }
extra=()
if [[ ${3:-} == --off-device-backup-verified ]]; then
  extra=(--off-device-backup-verified)
elif [[ -n ${3:-} ]]; then
  echo "Unknown flag: $3" >&2
  exit 2
fi
cd "$(dirname "$0")/.."
case "${1:-}" in
  install) script=install; files=(pocketbase/cortex-pocketbase.service) ;;
  release)
    pnpm architecture
    pnpm lint
    pnpm test
    pnpm build
    pnpm e2e
    script=activate
    files=(dist pocketbase/pb_hooks pocketbase/pb_migrations)
    ;;
  *) exit 2 ;;
esac
target=nick@nickpi.local
stage=$(ssh "$target" 'mktemp -d /tmp/cortex-release.XXXXXXXX')
[[ $stage =~ ^/tmp/cortex-release\.[[:alnum:]]+$ ]]
trap 'ssh "$target" "rm -rf -- $stage"' EXIT
tar -cf - "scripts/$script.sh" "${files[@]}" | ssh "$target" "tar -xf - -C $stage"
ssh -t "$target" "cd $stage && sudo bash scripts/$script.sh --authorized ${extra[*]}"
