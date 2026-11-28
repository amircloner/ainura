import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { HttpTypes, StoreTypes } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"

export const GET = async (
  req: MedusaRequest,
  res: MedusaResponse<HttpTypes.StoreStorefrontContentResponse>
) => {
  const store = req.scope.resolve(Modules.STORE)
  const { fields } = req.queryConfig
  const records = await store.listStorefrontPublications({
    page_type: ["global", "template"],
    is_active: true,
  })
  const global = records.find(
    (record) => record.page_type === "global" && record.slug === "global"
  )
  const templates = Object.fromEntries(
    records
      .filter((record) => record.page_type === "template")
      .map((record) => [
        record.slug.slice("template-".length),
        record.snapshot.config,
      ])
  )
  res.setHeader("Cache-Control", "no-store")
  res.json({
    ...(fields.includes("global")
      ? {
          global:
            (global?.snapshot.config as
              StoreTypes.StorefrontGlobalConfig | undefined) ?? null,
        }
      : {}),
    ...(fields.includes("templates") ? { templates } : {}),
  } as HttpTypes.StoreStorefrontContentResponse)
}
