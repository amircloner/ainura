import { model } from "@medusajs/framework/utils"

export default model.define("MediaFolder", {
  id: model.id({ prefix: "mfolder" }).primaryKey(),
  name: model.text().unique(),
})
