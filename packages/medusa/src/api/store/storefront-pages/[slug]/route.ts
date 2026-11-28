import { MedusaResponse } from "@medusajs/framework/http"
import { HttpTypes } from "@medusajs/framework/types"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import type { RequestWithContext } from "../../products/helpers"
import { hydrateStorefrontSections } from "../helpers"
import { publicPage, publicPageTypes } from "../publication"

export const GET = async (
  req: RequestWithContext<HttpTypes.StoreStorefrontPageParams>,
  res: MedusaResponse<HttpTypes.StoreStorefrontPageResponse>
) => {
  const store = req.scope.resolve(Modules.STORE)
  const slug = req.params.slug.trim().toLowerCase()
  const [page] = await store.listStorefrontPublications(
    { slug, page_type: publicPageTypes, is_active: true },
    { take: 1 }
  )
  if (!page) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Storefront page with slug: ${slug} was not found`
    )
  }

  const fields = req.queryConfig.fields
  const storefront_page = publicPage(page, fields)
  if (fields.some((field) => field.startsWith("sections."))) {
    storefront_page.sections = await hydrateStorefrontSections(
      req,
      page.page_id,
      page.snapshot.sections
    )
  }
  res.setHeader("Cache-Control", "no-store")
  res.json({ storefront_page })
}
