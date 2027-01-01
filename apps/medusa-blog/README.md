# Ainura Blog Module (`apps/medusa-blog`)

Standalone Persian magazine/blog module for Medusa (`/admin/blog/*`, `/store/blog/*`). No WordPress required.

## Safety & Scope

- `medusa-config.ts` in this directory is a **disposable test host only** (`NODE_ENV=test BLOG_DISPOSABLE_TEST=1`).
- Never point it at production or store data.
- `install.sh` defaults to a dry-run preflight check and refuses to overwrite existing files or apply against an incompatible host/media-library version.

## Environment Variables (without RBAC)

When `@medusajs/medusa/rbac` is **not** installed, access is controlled strictly by server-side allowlists (empty list means no access):

- `BLOG_ADMIN_USER_IDS`: comma-separated admin user IDs with full blog permissions (including publishing, scheduling, taxonomy, comments, and managing any author's posts).
- `BLOG_AUTHOR_USER_IDS`: comma-separated admin user IDs allowed to manage only their own posts and read products.

When RBAC **is** installed, those env vars are ignored completely and the following policies (registered by `src/migration-scripts/create-blog-rbac-policies.ts`) apply:

- `blog_post`: `read`, `create`, `update`, `delete`
- `blog_post_any`: `update`
- `blog_publication`: `update` (required alongside `blog_post:update` for publish/schedule/unpublish/cancel-schedule and alongside `blog_post:delete` to trash published/scheduled posts)
- `blog_taxonomy`: `update`
- `blog_comment`: `update`

Creating policies does not assign them to any role automatically.

## Preflight & Install (test host inside this repo)

```sh
./apps/medusa-blog/install.sh <target-test-host>          # preflight only
./apps/medusa-blog/install.sh <target-test-host> --apply  # copy new files + apply patch
```

Then run `medusa db:migrate` (runs the module migration, creates RBAC policies when RBAC is installed, and idempotently seeds the default category `دسته‌بندی‌نشده`).

## Optional Storefront Navigation

`setup-navigation.ts` appends `{ title: "مجله", slug: "blog", href: "/blog" }` to the `global` draft navigation **once**, only when passed the reviewed `draft_version`. It never publishes the draft automatically.

## Rollback

Remove `blogModule()` from `medusa-config.ts` and `...blogMiddlewares` from `src/api/middlewares.ts`, then rebuild. Database tables, revisions, and uploaded media files are preserved.

## Migrations

Never write or edit migrations by hand. Generate from this directory:

```sh
NODE_ENV=test BLOG_DISPOSABLE_TEST=1 ../../node_modules/.bin/medusa db:generate blog
NODE_ENV=test BLOG_DISPOSABLE_TEST=1 ../../node_modules/.bin/medusa db:migrate
```
