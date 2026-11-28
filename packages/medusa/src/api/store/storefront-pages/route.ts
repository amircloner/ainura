import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { HttpTypes } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { publicPage, publicPageTypes } from "./publication"

export const GET = async (
  req: MedusaRequest<HttpTypes.StoreStorefrontPageListParams>,
  res: MedusaResponse<HttpTypes.StoreStorefrontPageListResponse>
) => {
  const store = req.scope.resolve(Modules.STORE)
  const { slug, page_type } =
    req.filterableFields as HttpTypes.StoreStorefrontPageListParams
  const { skip = 0, take = 50, order } = req.queryConfig.pagination
  const [pages, count] = await store.listAndCountStorefrontPublications(
    { slug, page_type: page_type ?? publicPageTypes, is_active: true },
    { skip, take, order: order ?? { slug: "ASC" } }
  )

  res.setHeader("Cache-Control", "no-store")
  res.json({
    storefront_pages: pages.map((page) =>
      publicPage(page, req.queryConfig.fields)
    ),
    count,
    offset: skip,
    limit: take,
  })
}
