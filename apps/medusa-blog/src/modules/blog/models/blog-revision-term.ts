import { model } from "@medusajs/framework/utils"

export default model.define("BlogRevisionTerm", {
  id: model.id({ prefix: "brt" }).primaryKey(),
  revision_id: model.text(),
  term_id: model.text().index(),
}).indexes([{ on: ["revision_id", "term_id"], unique: true }])
