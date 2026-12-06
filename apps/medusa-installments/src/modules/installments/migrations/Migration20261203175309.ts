import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261203175309 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "installment_operation" drop constraint if exists "installment_operation_active_attempt_id_unique";`);
    this.addSql(`alter table if exists "installment_operation" drop constraint if exists "installment_operation_key_unique";`);
    this.addSql(`alter table if exists "installment_attempt" drop constraint if exists "installment_attempt_order_id_unique";`);
    this.addSql(`alter table if exists "installment_attempt" drop constraint if exists "installment_attempt_active_cart_id_unique";`);
    this.addSql(`alter table if exists "installment_attempt" drop constraint if exists "installment_attempt_cart_id_request_key_unique";`);
    this.addSql(`alter table if exists "installment_attempt" drop constraint if exists "installment_attempt_gateway_merchant_reference_unique";`);
    this.addSql(`alter table if exists "installment_attempt" drop constraint if exists "installment_attempt_receipt_id_unique";`);
    this.addSql(`alter table if exists "installment_attempt" drop constraint if exists "installment_attempt_payment_session_id_unique";`);
    this.addSql(`create table if not exists "installment_attempt" ("id" text not null, "gateway" text check ("gateway" in ('snapppay', 'digipay')) not null, "cart_id" text not null, "active_cart_id" text null, "payment_collection_id" text not null, "payment_session_id" text not null, "merchant_reference" text not null, "provider_reference" text null, "payment_url" text null, "tracking_code" text null, "receipt_id" text not null, "receipt_hash" text not null, "request_key" text not null, "state" text check ("state" in ('starting', 'pending', 'ready', 'verifying', 'verified', 'placed', 'failed', 'review')) not null, "currency_code" text not null, "amount" numeric not null, "basket" jsonb not null, "fingerprint" text not null, "expires_at" timestamptz not null, "callback_at" timestamptz null, "recovery_count" integer not null default 0, "order_id" text null, "confirmation" text null, "raw_amount" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "installment_attempt_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_installment_attempt_cart_id" ON "installment_attempt" ("cart_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_installment_attempt_payment_session_id_unique" ON "installment_attempt" ("payment_session_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_installment_attempt_receipt_id_unique" ON "installment_attempt" ("receipt_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_installment_attempt_state" ON "installment_attempt" ("state") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_installment_attempt_deleted_at" ON "installment_attempt" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_installment_attempt_gateway_merchant_reference_unique" ON "installment_attempt" ("gateway", "merchant_reference") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_installment_attempt_cart_id_request_key_unique" ON "installment_attempt" ("cart_id", "request_key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_installment_attempt_active_cart_id_unique" ON "installment_attempt" ("active_cart_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_installment_attempt_order_id_unique" ON "installment_attempt" ("order_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "installment_operation" ("id" text not null, "key" text not null, "attempt_id" text not null, "active_attempt_id" text null, "kind" text check ("kind" in ('cancel', 'reduce', 'deliver')) not null, "state" text check ("state" in ('pending', 'submitted', 'review', 'gateway_applied', 'completed')) not null, "payload" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "installment_operation_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_installment_operation_key_unique" ON "installment_operation" ("key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_installment_operation_attempt_id" ON "installment_operation" ("attempt_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_installment_operation_state" ON "installment_operation" ("state") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_installment_operation_deleted_at" ON "installment_operation" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_installment_operation_active_attempt_id_unique" ON "installment_operation" ("active_attempt_id") WHERE deleted_at IS NULL;`);
  }

}
