import type { FileTypes } from "@medusajs/framework/types"
import { MedusaService } from "@medusajs/framework/utils"
import MediaAsset from "./models/media-asset"
import MediaFolder from "./models/media-folder"

export default class MediaLibraryService extends MedusaService({
  MediaAsset,
  MediaFolder,
}) {
  readonly storage: FileTypes.IFileProvider

  constructor(dependencies: { s3FileService: FileTypes.IFileProvider }) {
    super(...arguments)
    this.storage = dependencies.s3FileService
  }
}
