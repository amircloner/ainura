import { model } from "@medusajs/framework/utils"
import { storefrontPageTypes } from "./storefront-page"

const StorefrontPublication = model
  .define("StorefrontPublication", {
    id: model.id({ prefix: "sfpub" }).primaryKey(),
    page_id: model.text(),
    slug: model.text(),
    title: model.text().searchable(),
    subtitle: model.text().searchable().nullable(),
    page_type: model.enum([...storefrontPageTypes]),
    draft_version: model.number(),
    published_at: model.dateTime(),
    is_active: model.boolean().default(true),
    snapshot: model.json(),
  })
  .indexes([
    {
      name: "IDX_storefront_publication_page_unique",
      on: ["page_id"],
      unique: true,
      where: null,
    },
    {
      name: "IDX_storefront_publication_active_slug_unique",
      on: ["slug"],
      unique: true,
      where: "deleted_at IS NULL AND is_active = true",
    },
  ])

export default StorefrontPublication
