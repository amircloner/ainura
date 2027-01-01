import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20270101141207 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "blog_term" drop constraint if exists "blog_term_is_default_unique";`);
    this.addSql(`alter table if exists "blog_term" drop constraint if exists "blog_term_normalized_name_unique";`);
    this.addSql(`alter table if exists "blog_term" drop constraint if exists "blog_term_kind_slug_unique";`);
    this.addSql(`alter table if exists "blog_slug" drop constraint if exists "blog_slug_slug_unique";`);
    this.addSql(`alter table if exists "blog_revision_term" drop constraint if exists "blog_revision_term_revision_id_term_id_unique";`);
    this.addSql(`create table if not exists "blog_comment" ("id" text not null, "post_id" text not null, "parent_id" text null, "customer_id" text null, "body" text not null, "status" text check ("status" in ('pending', 'approved', 'rejected')) not null default 'pending', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "blog_comment_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_comment_parent_id" ON "blog_comment" ("parent_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_comment_customer_id" ON "blog_comment" ("customer_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_comment_deleted_at" ON "blog_comment" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_comment_post_id_status_created_at" ON "blog_comment" ("post_id", "status", "created_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "blog_post" ("id" text not null, "owner_id" text not null, "version" integer not null default 1, "draft_id" text not null, "published_id" text null, "published_at" timestamptz null, "scheduled_id" text null, "scheduled_at" timestamptz null, "trashed" boolean not null default false, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "blog_post_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_post_owner_id" ON "blog_post" ("owner_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_post_deleted_at" ON "blog_post" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "blog_revision" ("id" text not null, "post_id" text not null, "editor_id" text not null, "content" jsonb not null, "search_text" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "blog_revision_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_revision_post_id" ON "blog_revision" ("post_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_revision_deleted_at" ON "blog_revision" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "blog_revision_term" ("id" text not null, "revision_id" text not null, "term_id" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "blog_revision_term_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_revision_term_term_id" ON "blog_revision_term" ("term_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_revision_term_deleted_at" ON "blog_revision_term" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_revision_term_revision_id_term_id_unique" ON "blog_revision_term" ("revision_id", "term_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "blog_slug" ("id" text not null, "post_id" text not null, "slug" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "blog_slug_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_slug_post_id" ON "blog_slug" ("post_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_slug_slug_unique" ON "blog_slug" ("slug") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_slug_deleted_at" ON "blog_slug" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "blog_term" ("id" text not null, "kind" text check ("kind" in ('categories', 'tags')) not null, "name" text not null, "normalized_name" text not null, "slug" text not null, "description" text not null default '', "parent_id" text null, "is_default" boolean not null default false, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "blog_term_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_term_deleted_at" ON "blog_term" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_term_kind_slug_unique" ON "blog_term" ("kind", "slug") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_term_normalized_name_unique" ON "blog_term" ("normalized_name") WHERE kind = 'tags' AND deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_term_is_default_unique" ON "blog_term" ("is_default") WHERE is_default = true AND deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "blog_comment" cascade;`);

    this.addSql(`drop table if exists "blog_post" cascade;`);

    this.addSql(`drop table if exists "blog_revision" cascade;`);

    this.addSql(`drop table if exists "blog_revision_term" cascade;`);

    this.addSql(`drop table if exists "blog_slug" cascade;`);

    this.addSql(`drop table if exists "blog_term" cascade;`);
  }

}
