#!/bin/sh
# Run only in an approved, stopped checkout of the external ainura-app.
# Usage: sh /path/to/apps/medusa-zarinpal/install.sh /path/to/ainura-app [--apply]
set -eu
src=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
cd "${1:?target Medusa project required}"
git apply --check "$src/app-config.patch"
for path in src/zarinpal-config.ts src/modules/zarinpal/index.ts src/scripts/enable-zarinpal.ts; do
  if test -e "$path"; then printf 'Already exists; merge manually: %s\n' "$path" >&2; exit 1; fi
done
if [ "${2:-}" != '--apply' ]; then printf '%s\n' 'Preflight passed; no changes.'; exit 0; fi
mkdir -p src/modules/zarinpal src/scripts
cp "$src/src/modules/zarinpal/index.ts" src/modules/zarinpal/
cp "$src/src/zarinpal-config.ts" src/
cp "$src/src/scripts/enable-zarinpal.ts" src/scripts/
git apply "$src/app-config.patch"
printf '%s\n' 'Installed. Set ZARINPAL_MERCHANT_ID, ZARINPAL_SANDBOX and ZARINPAL_CALLBACK_URL in .env,' 'then run: pnpm medusa exec ./src/scripts/enable-zarinpal.ts'
