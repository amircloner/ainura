import { model } from "@medusajs/framework/utils"
import StorefrontSection from "./storefront-section"

export const storefrontPageTypes = [
  "home",
  "landing",
  "content",
  "global",
  "template",
] as const

const StorefrontPage = model
  .define("StorefrontPage", {
    id: model.id({ prefix: "sfpage" }).primaryKey(),
    slug: model.text(),
    title: model.text().searchable().translatable(),
    subtitle: model.text().searchable().translatable().nullable(),
    page_type: model.enum([...storefrontPageTypes]).default("landing"),
    is_active: model.boolean().default(true),
    config: model.json().default({}),
    draft_version: model.number().default(1),
    metadata: model.json().nullable(),
    sections: model.hasMany(() => StorefrontSection, {
      mappedBy: "page",
    }),
  })
  .cascades({
    delete: ["sections"],
  })
  .indexes([
    {
      name: "IDX_storefront_page_slug_unique",
      on: ["slug"],
      unique: true,
      where: "deleted_at IS NULL",
    },
  ])

export default StorefrontPage
