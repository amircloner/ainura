import type { MedusaRequest } from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import { defaultAdminStorefrontPageFields } from "./query-config"

export async function withPublication(
  req: Pick<MedusaRequest, "scope">,
  pages: HttpTypes.AdminStorefrontPage[]
) {
  const ids = pages.map(({ id }) => id).filter(Boolean)
  const records = ids.length
    ? await req.scope
        .resolve(Modules.STORE)
        .listStorefrontPublications({ page_id: ids, is_active: true })
    : []
  const published = new Map(records.map((record) => [record.page_id, record]))
  return pages.map((page) => {
    const record = published.get(page.id)
    return {
      ...page,
      published_version: record?.draft_version ?? null,
      published_at: record ? new Date(record.published_at).toISOString() : null,
      sections: [...(page.sections ?? [])].sort(
        (a, b) => a.rank - b.rank || a.id.localeCompare(b.id)
      ),
    }
  })
}

export async function readDraft(
  req: Pick<MedusaRequest, "scope" | "queryConfig">,
  id: string
) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "storefront_page",
    filters: { id },
    fields: [
      ...new Set([
        ...(req.queryConfig?.fields ?? defaultAdminStorefrontPageFields),
        "id",
        "draft_version",
      ]),
    ],
  })
  if (!data.length) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Storefront page with id: ${id} was not found`
    )
  }
  const [storefront_page] = await withPublication(
    req,
    data as HttpTypes.AdminStorefrontPage[]
  )
  return { storefront_page }
}
