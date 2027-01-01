import { model } from "@medusajs/framework/utils"
import MediaFolder from "./media-folder"

export default model
  .define("MediaAsset", {
    id: model.id({ prefix: "media" }).primaryKey(),
    upload_id: model.text().unique(),
    status: model.enum(["pending", "ready", "failed"]).default("pending"),
    object_key: model.text().unique().nullable(),
    url: model.text().nullable(),
    filename: model.text(),
    mime_type: model.text(),
    kind: model.enum(["image", "audio", "video", "pdf"]),
    size: model.number(),
    sha256: model.text(),
    title: model.text(),
    alt: model.text().default(""),
    description: model.text().default(""),
    tags: model.array().default([]),
    folder: model.belongsTo(() => MediaFolder).nullable(),
    trashed_at: model.dateTime().nullable(),
  })
  .indexes([{ on: ["status", "trashed_at", "created_at"] }])
