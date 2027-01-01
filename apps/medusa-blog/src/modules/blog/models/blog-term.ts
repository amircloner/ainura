import { model } from "@medusajs/framework/utils"

export default model.define("BlogTerm", {
  id: model.id({ prefix: "bterm" }).primaryKey(),
  kind: model.enum(["categories", "tags"]),
  name: model.text(),
  normalized_name: model.text(),
  slug: model.text(),
  description: model.text().default(""),
  parent_id: model.text().nullable(),
  is_default: model.boolean().default(false),
}).indexes([
  { on: ["kind", "slug"], unique: true },
  { on: ["normalized_name"], unique: true, where: "kind = 'tags' AND deleted_at IS NULL" },
  { on: ["is_default"], unique: true, where: "is_default = true AND deleted_at IS NULL" },
])
