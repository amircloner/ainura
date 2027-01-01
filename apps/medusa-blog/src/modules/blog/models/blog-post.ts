import { model } from "@medusajs/framework/utils"

export default model.define("BlogPost", {
  id: model.id({ prefix: "blog" }).primaryKey(),
  owner_id: model.text().index(),
  version: model.number().default(1),
  draft_id: model.text(),
  published_id: model.text().nullable(),
  published_at: model.dateTime().nullable(),
  scheduled_id: model.text().nullable(),
  scheduled_at: model.dateTime().nullable(),
  trashed: model.boolean().default(false),
})
