import { model } from "@medusajs/framework/utils"

// Current and future publications share one namespace, even across posts.
export default model.define("BlogSlug", {
  id: model.id({ prefix: "bslug" }).primaryKey(),
  post_id: model.text().index(),
  slug: model.text().unique(),
})
