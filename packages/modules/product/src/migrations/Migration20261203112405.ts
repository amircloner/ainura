import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261203112405 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "product_review" alter column "rating" type integer using ("rating"::integer);`);
    this.addSql(`alter table if exists "product_review" alter column "rating" drop not null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "product_review" alter column "rating" type integer using ("rating"::integer);`);
    this.addSql(`alter table if exists "product_review" alter column "rating" set not null;`);
  }

}
