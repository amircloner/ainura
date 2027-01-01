import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261229185352 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "media_asset" drop constraint if exists "media_asset_object_key_unique";`);
    this.addSql(`alter table if exists "media_asset" drop constraint if exists "media_asset_upload_id_unique";`);
    this.addSql(`alter table if exists "media_folder" drop constraint if exists "media_folder_name_unique";`);
    this.addSql(`create table if not exists "media_folder" ("id" text not null, "name" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "media_folder_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_media_folder_name_unique" ON "media_folder" ("name") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_media_folder_deleted_at" ON "media_folder" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "media_asset" ("id" text not null, "upload_id" text not null, "status" text check ("status" in ('pending', 'ready', 'failed')) not null default 'pending', "object_key" text null, "url" text null, "filename" text not null, "mime_type" text not null, "kind" text check ("kind" in ('image', 'audio', 'video', 'pdf')) not null, "size" integer not null, "sha256" text not null, "title" text not null, "alt" text not null default '', "description" text not null default '', "tags" text[] not null default '{}', "folder_id" text null, "trashed_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "media_asset_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_media_asset_upload_id_unique" ON "media_asset" ("upload_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_media_asset_object_key_unique" ON "media_asset" ("object_key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_media_asset_folder_id" ON "media_asset" ("folder_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_media_asset_deleted_at" ON "media_asset" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_media_asset_status_trashed_at_created_at" ON "media_asset" ("status", "trashed_at", "created_at") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "media_asset" add constraint "media_asset_folder_id_foreign" foreign key ("folder_id") references "media_folder" ("id") on update cascade on delete set null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "media_asset" drop constraint if exists "media_asset_folder_id_foreign";`);

    this.addSql(`drop table if exists "media_folder" cascade;`);

    this.addSql(`drop table if exists "media_asset" cascade;`);
  }

}
