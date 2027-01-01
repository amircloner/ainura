import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20270101194140 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "digipay_setting" drop constraint if exists "digipay_setting_singleton_key_unique";`);
    this.addSql(`create table if not exists "digipay_setting" ("id" text not null, "singleton_key" text not null, "enabled" boolean not null default false, "api_url" text not null, "callback_url" text null, "redirect_origins" jsonb not null, "digipay_version" text not null, "max_payable_seconds" integer not null default 1800, "allowed_purchase_types" jsonb not null, "default_product_type" integer not null default 1, "auto_delivery_on_fulfillment" boolean not null default true, "refund_enabled" boolean not null default true, "merchant_ready" boolean not null default false, "panel_refunds_approved" boolean not null default false, "storefront_origin" text null, "client_id" text null, "client_secret_enc" text null, "username" text null, "password_enc" text null, "last_tested_at" timestamptz null, "last_test_status" text null, "last_test_message" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "digipay_setting_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_digipay_setting_singleton_key_unique" ON "digipay_setting" ("singleton_key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_digipay_setting_deleted_at" ON "digipay_setting" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "installment_operation" drop constraint if exists "installment_operation_kind_check";`);

    this.addSql(`alter table if exists "installment_attempt" add column if not exists "purchase_type" integer null, add column if not exists "payment_gateway" integer null, add column if not exists "rrn" text null, add column if not exists "credit_provider" text null, add column if not exists "repayment_option" integer null, add column if not exists "verify_details" jsonb null;`);

    this.addSql(`alter table if exists "installment_operation" add constraint "installment_operation_kind_check" check("kind" in ('cancel', 'reduce', 'deliver', 'refund'));`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "digipay_setting" cascade;`);

    this.addSql(`alter table if exists "installment_operation" drop constraint if exists "installment_operation_kind_check";`);

    this.addSql(`alter table if exists "installment_attempt" drop column if exists "purchase_type", drop column if exists "payment_gateway", drop column if exists "rrn", drop column if exists "credit_provider", drop column if exists "repayment_option", drop column if exists "verify_details";`);

    this.addSql(`alter table if exists "installment_operation" add constraint "installment_operation_kind_check" check("kind" in ('cancel', 'reduce', 'deliver'));`);
  }

}
