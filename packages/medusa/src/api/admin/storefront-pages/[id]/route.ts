import {
  deleteStorefrontPagesWorkflow,
  updateStorefrontPagesWorkflow,
} from "@medusajs/core-flows"
import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { HttpTypes } from "@medusajs/framework/types"
import { AdminUpdateStorefrontPageType } from "../validators"
import { readDraft } from "../draft"

export const GET = async (
  req: AuthenticatedMedusaRequest<HttpTypes.AdminStorefrontPageParams>,
  res: MedusaResponse<HttpTypes.AdminStorefrontPageResponse>
) => {
  res.json(await readDraft(req, req.params.id))
}

export const POST = async (
  req: AuthenticatedMedusaRequest<
    AdminUpdateStorefrontPageType,
    HttpTypes.AdminStorefrontPageParams
  >,
  res: MedusaResponse<HttpTypes.AdminStorefrontPageResponse>
) => {
  await updateStorefrontPagesWorkflow(req.scope).run({
    input: {
      pages: [{ id: req.params.id, ...req.validatedBody }],
    },
  })

  res.json(await readDraft(req, req.params.id))
}

export const DELETE = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminStorefrontPageDeleteResponse>
) => {
  await deleteStorefrontPagesWorkflow(req.scope).run({
    input: { ids: [req.params.id] },
  })

  res.status(200).json({
    id: req.params.id,
    object: "storefront_page",
    deleted: true,
  })
}
