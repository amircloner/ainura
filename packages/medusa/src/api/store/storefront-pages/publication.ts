import type { HttpTypes, StoreTypes } from "@medusajs/framework/types"

export const publicPageTypes: StoreTypes.StorefrontPageType[] = [
  "home",
  "landing",
  "content",
]

export function publicPage(
  record: StoreTypes.StorefrontPublicationDTO,
  fields: string[]
): HttpTypes.StoreStorefrontPage {
  const { page_id, slug, title, subtitle, page_type } = record
  const config = record.snapshot.config as StoreTypes.StorefrontEditorialConfig
  const data = {
    id: page_id,
    slug,
    title,
    subtitle,
    page_type,
    config: {
      seo_title: config.seo_title,
      seo_description: config.seo_description,
    },
  }
  return Object.fromEntries(
    Object.entries(data).filter(([field]) => fields.includes(field))
  ) as unknown as HttpTypes.StoreStorefrontPage
}
