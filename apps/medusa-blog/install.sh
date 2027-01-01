#!/bin/sh
# Install the blog module into a stopped Medusa host. Default is dry-run preflight.
set -efu
source_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
target=${1:?target Medusa project required}
mode=${2:-}
if [ -n "$mode" ] && [ "$mode" != --apply ]; then
  printf 'Unknown flag: %s (expected --apply)\n' "$mode" >&2
  exit 1
fi
cd "$target"

# Refuse targets that have incompatible Medusa or media-library versions.
patch_file=$(node -e '
  const fs = require("node:fs")
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"))
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }
  for (const name of ["@medusajs/framework", "@medusajs/medusa"]) {
    if (!deps[name]) {
      console.error(`Missing required dependency: ${name}`)
      process.exit(1)
    }
  }
  const hasMediaRef = fs.existsSync("src/media-references.ts")
  const hasMediaConfig =
    fs.existsSync("medusa-config.ts") &&
    fs.readFileSync("medusa-config.ts", "utf8").includes("mediaLibraryModule")
  if (hasMediaRef) {
    const src = fs.readFileSync("src/media-references.ts", "utf8")
    if (!src.includes("usedMediaUrls") || !src.includes("blog_revision")) {
      console.error("Incompatible media library: update src/media-references.ts with blog_revision protection before installing blog.")
      process.exit(1)
    }
  } else if (hasMediaConfig) {
    console.error("Incompatible media library: src/media-references.ts is missing.")
    process.exit(1)
  }
  process.stdout.write(hasMediaConfig ? "app-config.patch" : "app-config-no-media.patch")
')

git apply --check "$source_dir/$patch_file"
files=$(cd "$source_dir" && find src -type f ! -path 'src/api/middlewares.ts' \( -name '*.ts' -o -name '.snapshot-*.json' \) -print)
for file in $files; do
  if [ -e "$file" ] || [ -L "$file" ]; then
    printf 'Already exists; merge manually: %s\n' "$file" >&2
    exit 1
  fi
done

if [ "$mode" != --apply ]; then
  printf '%s\n' 'Blog preflight passed. No changes.'
  exit 0
fi

for file in $files; do
  mkdir -p "$(dirname -- "$file")"
  cp "$source_dir/$file" "$file"
done
git apply "$source_dir/$patch_file"
printf '%s\n' 'Blog installed. Run medusa db:migrate, configure BLOG_ADMIN_USER_IDS / BLOG_AUTHOR_USER_IDS (or RBAC policies), then rebuild. Optional navigation script: apps/medusa-blog/setup-navigation.ts.'
