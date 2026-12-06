#!/bin/sh
# Install into a stopped Medusa application. Preflight by default.
set -eu
source_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
cd "${1:?target Medusa project required}"
git apply --check "$source_dir/app-config.patch"
files=$(cd "$source_dir/src" && find . -type f ! -path '*/__tests__/*' -print)
printf '%s\n' "$files" | while IFS= read -r file; do
  if [ -e "src/$file" ]; then
    printf 'Already exists; merge manually: src/%s\n' "$file" >&2
    exit 1
  fi
done
if [ "${2:-}" != --apply ]; then
  printf '%s\n' 'Preflight passed; no changes.'
  exit 0
fi
printf '%s\n' "$files" | while IFS= read -r file; do
  mkdir -p "src/$(dirname -- "$file")"
  cp "$source_dir/src/$file" "src/$file"
done
git apply "$source_dir/app-config.patch"
printf '%s\n' 'Installed with new payments disabled. Run pnpm medusa db:migrate before starting.'
