import { model } from "@medusajs/framework/utils"

export default model.define("BlogRevision", {
  id: model.id({ prefix: "brev" }).primaryKey(),
  post_id: model.text().index(),
  editor_id: model.text(),
  content: model.json(),
  search_text: model.text(),
})
