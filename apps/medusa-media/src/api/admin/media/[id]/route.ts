import { isGranted } from "@medusajs/framework"
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaModule } from "@medusajs/framework/modules-sdk"
import type { HttpTypes } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import { findMediaUsage } from "../../../../media-references"
import { mediaFields } from "../../../../media-upload"
import { mediaId, parse, updateSchema } from "../../../../media-validators"
import { mutateMediaWorkflow } from "../../../../workflows/media"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminMediaDetailResponse>
) => {
  const id = parse(mediaId, req.params.id)
  const db = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  const media = await db("media_asset")
    .where({ id, status: "ready" })
    .whereNull("deleted_at")
    .first(...mediaFields)
  if (!media)
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Media not found")
  const references = await findMediaUsage(req.scope, [media.url])
  const permissions = new Set(req.rbac_context?.permissions)
  const restricted = MedusaModule.isInstalled(Modules.RBAC)
  const usage = (references.get(media.url) ?? []).filter(
    ({ resource }) => !restricted || isGranted(permissions, resource, "read")
  )
  res.json({ media, usage })
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const { result } = await mutateMediaWorkflow(req.scope).run({
    input: {
      type: "update",
      id: parse(mediaId, req.params.id),
      data: parse(updateSchema, req.body),
    },
  })
  res.json(result)
}
