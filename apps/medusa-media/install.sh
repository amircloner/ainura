#!/bin/sh
# Install into a stopped host. Never merge over existing application files.
set -efu
source_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
cd "${1:?target Medusa project required}"
git apply --check "$source_dir/app-config.patch"
files=$(cd "$source_dir" && find src -type f ! -path 'src/api/middlewares.ts' \( -name '*.ts' -o -name '.snapshot-*.json' \) -print)
for file in $files; do
  if [ -e "$file" ] || [ -L "$file" ]; then
    printf 'Already exists; merge manually: %s\n' "$file" >&2
    exit 1
  fi
done
if [ "${2:-}" != --apply ]; then
  printf '%s\n' 'Media preflight passed. No changes.'
  exit 0
fi
for file in $files; do
  mkdir -p "$(dirname -- "$file")"
  cp "$source_dir/$file" "$file"
done
git apply "$source_dir/app-config.patch"
printf '%s\n' 'Configure SILO_* on the server, run pnpm install and pnpm medusa db:migrate, then rebuild. Existing files were not moved.'
