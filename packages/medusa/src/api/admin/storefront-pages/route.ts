import { createStorefrontPagesWorkflow } from "@medusajs/core-flows"
import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { HttpTypes } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { AdminCreateStorefrontPageType } from "./validators"
import { readDraft, withPublication } from "./draft"

export const GET = async (
  req: AuthenticatedMedusaRequest<HttpTypes.AdminStorefrontPageListParams>,
  res: MedusaResponse<HttpTypes.AdminStorefrontPageListResponse>
) => {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  const { data: pages, metadata } = await query.graph({
    entity: "storefront_page",
    filters: req.filterableFields,
    pagination: req.queryConfig.pagination,
    fields: [...new Set([...req.queryConfig.fields, "id", "draft_version"])],
  })

  res.json({
    storefront_pages: await withPublication(
      req,
      pages as HttpTypes.AdminStorefrontPage[]
    ),
    count: metadata!.count,
    offset: metadata!.skip,
    limit: metadata!.take,
  })
}

export const POST = async (
  req: AuthenticatedMedusaRequest<
    AdminCreateStorefrontPageType,
    HttpTypes.AdminStorefrontPageParams
  >,
  res: MedusaResponse<HttpTypes.AdminStorefrontPageResponse>
) => {
  const { result } = await createStorefrontPagesWorkflow(req.scope).run({
    input: { pages: [req.validatedBody] },
  })

  res.status(200).json(await readDraft(req, result[0].id))
}
