import type { HttpTypes } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { mediaReferences } from "../media-references"
import { mediaFields, uploadMedia, type MediaUpload } from "../media-upload"
import type MediaLibraryService from "../modules/media-library/service"

type MediaAction =
  | { type: "upload"; data: MediaUpload }
  | { type: "folder"; data: HttpTypes.AdminCreateMediaFolder }
  | { type: "update"; id: string; data: HttpTypes.AdminUpdateMedia }
  | { type: "batch"; data: HttpTypes.AdminMediaBatch }

type MediaResponse =
  | HttpTypes.AdminMediaResponse
  | HttpTypes.AdminMediaFolderResponse
  | HttpTypes.AdminMediaBatchResponse

const mutateMediaStep = createStep(
  "mutate-public-media",
  async (input: MediaAction, { container }) => {
    const service = container.resolve<MediaLibraryService>("mediaLibrary")
    const db = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
    if (input.type === "folder") {
      const { id, name } = await service.createMediaFolders(input.data)
      return new StepResponse<MediaResponse>({ folder: { id, name } })
    }
    if (input.data.folder_id)
      await service.retrieveMediaFolder(input.data.folder_id)
    if (input.type === "upload") {
      return new StepResponse<MediaResponse>({
        media: await uploadMedia(container, input.data),
      })
    }
    if (input.type === "update") {
      const [media] = await db("media_asset")
        .where({ id: input.id, status: "ready" })
        .whereNull("deleted_at")
        .whereNull("trashed_at")
        .update({ ...input.data, updated_at: db.fn.now() })
        .returning(mediaFields)
      if (!media)
        throw new MedusaError(MedusaError.Types.NOT_FOUND, "Media not found")
      return new StepResponse<MediaResponse>({ media })
    }
    const { action, ids, folder_id } = input.data
    const results = await db.transaction(async (trx) => {
      const query = trx("media_asset")
        .where({ status: "ready" })
        .whereNull("deleted_at")
        .whereIn("id", ids)
      if (action === "restore") query.whereNotNull("trashed_at")
      else query.whereNull("trashed_at")
      const assets: { id: string; url: string }[] = await query
        .select("id", "url")
        .orderBy("id")
        .forUpdate()
      const used =
        action === "trash"
          ? new Set(
              (
                await mediaReferences(
                  trx,
                  assets.map((item) => item.url)
                )
              ).map((ref) => ref.url)
            )
          : new Set()
      const changes: HttpTypes.AdminMediaBatchResponse["results"] = ids.map(
        (id) => {
          const item = assets.find((asset) => asset.id === id)
          return {
            id,
            status: !item ? "not_found" : used.has(item.url) ? "in_use" : "ok",
          }
        }
      )
      const allowed = changes
        .filter((change) => change.status === "ok")
        .map(({ id }) => id)
      if (allowed.length) {
        await trx("media_asset")
          .whereIn("id", allowed)
          .update({
            ...(action === "move"
              ? { folder_id }
              : { trashed_at: action === "trash" ? trx.fn.now() : null }),
            updated_at: trx.fn.now(),
          })
      }
      return changes
    })
    return new StepResponse<MediaResponse>({ results })
  }
)

export const mutateMediaWorkflow = createWorkflow(
  "mutate-public-media-workflow",
  function (input: MediaAction) {
    return new WorkflowResponse(mutateMediaStep(input))
  }
)
