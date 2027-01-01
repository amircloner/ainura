import { model } from "@medusajs/framework/utils"

export default model.define("BlogComment", {
  id: model.id({ prefix: "bcmt" }).primaryKey(),
  post_id: model.text(),
  parent_id: model.text().index().nullable(),
  customer_id: model.text().index().nullable(),
  body: model.text(),
  status: model.enum(["pending", "approved", "rejected"]).default("pending"),
}).indexes([{ on: ["post_id", "status", "created_at"] }])
