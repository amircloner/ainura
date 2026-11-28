import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261128171002 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "storefront_publication" drop constraint if exists "storefront_publication_active_slug_unique";`);
    this.addSql(`alter table if exists "storefront_publication" drop constraint if exists "storefront_publication_page_unique";`);
    this.addSql(`create table if not exists "storefront_publication" ("id" text not null, "page_id" text not null, "slug" text not null, "title" text not null, "subtitle" text null, "page_type" text check ("page_type" in ('home', 'landing', 'content', 'global', 'template')) not null, "draft_version" integer not null, "published_at" timestamptz not null, "is_active" boolean not null default true, "snapshot" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "storefront_publication_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_storefront_publication_deleted_at" ON "storefront_publication" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_storefront_publication_page_unique" ON "storefront_publication" ("page_id");`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_storefront_publication_active_slug_unique" ON "storefront_publication" ("slug") WHERE deleted_at IS NULL AND is_active = true;`);

    this.addSql(`alter table if exists "storefront_page" drop constraint if exists "storefront_page_page_type_check";`);

    this.addSql(`alter table if exists "storefront_section" drop constraint if exists "storefront_section_type_check";`);

    this.addSql(`alter table if exists "storefront_page" add column if not exists "config" jsonb not null default '{}', add column if not exists "draft_version" integer not null default 1;`);
    this.addSql(`alter table if exists "storefront_page" add constraint "storefront_page_page_type_check" check("page_type" in ('home', 'landing', 'content', 'global', 'template'));`);

    this.addSql(`alter table if exists "storefront_section" add constraint "storefront_section_type_check" check("type" in ('hero_banner', 'category_row', 'brand_marquee', 'amazing_carousel', 'tab_carousel', 'simple_carousel', 'two_banner', 'four_banner', 'trust_badges', 'rich_text', 'image'));`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "storefront_publication" cascade;`);

    this.addSql(`alter table if exists "storefront_page" drop constraint if exists "storefront_page_page_type_check";`);

    this.addSql(`alter table if exists "storefront_section" drop constraint if exists "storefront_section_type_check";`);

    this.addSql(`alter table if exists "storefront_page" drop column if exists "config", drop column if exists "draft_version";`);

    this.addSql(`alter table if exists "storefront_page" add constraint "storefront_page_page_type_check" check("page_type" in ('home', 'landing'));`);

    this.addSql(`alter table if exists "storefront_section" add constraint "storefront_section_type_check" check("type" in ('hero_banner', 'category_row', 'brand_marquee', 'amazing_carousel', 'tab_carousel', 'simple_carousel', 'two_banner', 'four_banner', 'trust_badges'));`);
  }

}
