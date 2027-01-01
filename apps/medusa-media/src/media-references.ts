import type { Knex } from "@medusajs/framework/mikro-orm/knex"
import type { HttpTypes, MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

const page = [
  "logo",
  "announcement.desktop_image",
  "announcement.mobile_image",
  "navigation.*.images.*.image",
  "footer.badges.*.image",
  "empty_image",
]
const section = [
  "slides.*.desktop_image",
  "slides.*.mobile_image",
  "banners.*.desktop_image",
  "banners.*.mobile_image",
  "items.*.image",
  "brand_items.*.image",
]

// Variant gallery assignments point to image.id; only the image row owns a URL.
const fields = [
  ["product", "thumbnail", "product", "r.title"],
  ["image", "url", "product", "parent.title"],
  ["product_variant", "thumbnail", "product", "parent.title"],
  ["product_category", "thumbnail", "product_category", "r.name"],
  ["product_brand", "logo_url", "product_brand", "r.name"],
  ["product_brand", "banner_url", "product_brand", "r.name"],
  ["storefront_page", "config", "storefront_page", "r.title", page],
  ["storefront_section", "config", "storefront_page", "parent.title", section],
  [
    "storefront_publication",
    "snapshot",
    "storefront_page",
    "r.title",
    [
      ...page.map((path) => `config.${path}`),
      ...section.map((path) => `sections.*.config.${path}`),
    ],
  ],
] as const

export type MediaReference = {
  table: string
  id: string
  column: string
  path: string[]
  version: string
  url: string
  usage: HttpTypes.AdminMediaUsage
}

// One statement/snapshot for the whole selection, including inactive drafts and
// publications. Never search arbitrary metadata, hrefs, text or order history.
export async function mediaReferences(db: Knex, urls?: string[]) {
  if (urls?.length === 0) return []
  const wanted = urls && new Set(urls)
  const rows = await db.unionAll(
    fields.map(([table, column, resource, label, paths], index) => {
      const owner =
        table === resource
          ? "r.id"
          : resource === "product"
            ? "r.product_id"
            : "r.page_id"
      const query = db({ r: table })
        .select(
          "r.id",
          { owner, label },
          db.raw(
            "?::int as field, r.xmin::text as version, to_jsonb(??) as value",
            [index, `r.${column}`]
          )
        )
        .whereNull("r.deleted_at")
        .whereNotNull(`r.${column}`)
      if (label === "parent.title") {
        query
          .join({ parent: resource }, "parent.id", owner)
          .whereNull("parent.deleted_at")
      }
      if (urls && !paths)
        query.whereRaw("?? = any(?::text[])", [`r.${column}`, urls])
      return query
    })
  )

  const refs: MediaReference[] = []
  for (const { id, owner, label, version, field, value } of rows) {
    const [table, column, resource, , paths] = fields[field]
    const suffix = !paths
      ? ""
      : column === "snapshot"
        ? " (publication)"
        : " (draft)"
    const usage = { resource, id: owner, label: label + suffix }
    function visit(node: unknown, keys: string[], path: string[]) {
      if (!keys.length) {
        if (typeof node === "string" && node && (!wanted || wanted.has(node))) {
          refs.push({ table, id, column, path, version, url: node, usage })
        }
        return
      }
      const [key, ...rest] = keys
      if (key === "*") {
        if (Array.isArray(node))
          node.forEach((v, i) => visit(v, rest, [...path, String(i)]))
      } else if (node && typeof node === "object" && !Array.isArray(node)) {
        visit((node as Record<string, unknown>)[key], rest, [...path, key])
      }
    }
    if (paths) paths.forEach((path) => visit(value, path.split("."), []))
    else visit(value, [], [])
  }
  return refs
}

// Only trash needs private, immutable blog references. Never turn these into
// API usage records or writable migration slots, even for trashed posts.
export async function usedMediaUrls(db: Knex, urls: string[]) {
  const used = new Set((await mediaReferences(db, urls)).map((ref) => ref.url))
  const remaining = urls.filter((url) => !used.has(url))
  if (!remaining.length) return used
  const { rows } = await db.raw("select to_regclass('blog_revision') as blog")
  if (!rows[0].blog) return used

  const matches = await db.raw(
    `select distinct url from blog_revision r
     cross join lateral (
       with recursive nodes(node) as (
         select r.content->'body'
         union all
         select child from nodes,
         jsonb_array_elements(
           case when jsonb_typeof(node->'content') = 'array' then node->'content' else '[]'::jsonb end
         ) child
       )
       select r.content->>'cover_url' as url
       union all
       select r.content#>>'{seo,og_image}'
       union all
       select r.content#>>'{seo,twitter_image}'
       union all
       select node#>>'{attrs,src}' from nodes where node->>'type' = 'image'
     ) images where url = any(?::text[])`,
    [remaining]
  )
  for (const { url } of matches.rows) used.add(url)
  return used
}

export async function findMediaUsage(
  container: MedusaContainer,
  urls: string[]
): Promise<Map<string, HttpTypes.AdminMediaUsage[]>> {
  const db = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  const result = new Map<string, HttpTypes.AdminMediaUsage[]>()
  const seen = new Set<string>()
  for (const { url, usage } of await mediaReferences(db, urls)) {
    const key = JSON.stringify([url, usage.resource, usage.id, usage.label])
    if (seen.has(key)) continue
    seen.add(key)
    const usages = result.get(url) ?? []
    usages.push(usage)
    result.set(url, usages)
  }
  return result
}
