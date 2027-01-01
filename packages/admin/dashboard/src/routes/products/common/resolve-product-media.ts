import { sdk } from "../../../lib/client"
import type { EditProductMediaSchemaType } from "../product-create/types"

export const resolveProductMedia = async (
  media: EditProductMediaSchemaType["media"]
) => {
  const files = media.filter((item) => item.file).map((item) => item.file)
  if (!files.length) {
    return media
  }

  const { files: uploaded } = await sdk.admin.upload.create({ files })
  let index = 0
  return media.map((item) =>
    item.file ? { ...item, url: uploaded[index++].url } : item
  )
}
