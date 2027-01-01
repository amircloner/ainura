import type { HttpTypes } from "@medusajs/types"
import type { CatalogProduct } from "./seed-data"

export function blogSlug(segment: string) {
  try {
    const slug = decodeURIComponent(segment)
    return slug.length <= 180 && /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(slug)
      ? slug
      : null
  } catch {
    return null
  }
}

export function blogPath(slug: string, kind?: HttpTypes.BlogTermKind) {
  const prefix = kind === "categories" ? "category/" : kind === "tags" ? "tag/" : ""
  return `/blog/${prefix}${encodeURIComponent(slug)}`
}

export function commentReturn(path: string) {
  const segment = /^\/blog\/([^/]+)#comments$/.exec(path)?.[1]
  return !!segment && !!blogSlug(segment)
}

export type BlogSearch = Record<string, string | string[] | undefined>

export function blogQuery({ q, page }: BlogSearch) {
  const n = typeof page === "string" && /^\d+$/.test(page) ? Number(page) : 1
  return {
    q: typeof q === "string" ? q.trim().slice(0, 240) : "",
    page: n >= 1 && (n - 1) * 20 <= 2147483647 ? n : 1,
  }
}

export function pageUrl(path: string, { q, page }: ReturnType<typeof blogQuery>) {
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (page > 1) params.set("page", String(page))
  return params.size ? `${path}?${params}` : path
}

export function blogUrl(value?: string, image = false) {
  if (
    typeof value !== "string" ||
    /[\s\\\x00-\x1f\x7f]/.test(value) ||
    !/^(?:\/(?!\/)|https:\/\/[^/])/i.test(value)
  ) return
  try {
    const url = new URL(value, "https://store.invalid")
    if (url.username || url.password) return
    if (image && !/\.(?:jpe?g|png|webp|avif|gif)$/i.test(url.pathname)) return
    return value
  } catch {
    return
  }
}

export function relatedProducts(ids: string[], catalog: CatalogProduct[]) {
  const byId = new Map(catalog.map((product) => [product.id, product]))
  return ids.flatMap((id) => {
    const product = byId.get(id)
    return product?.variants.length ? [product] : []
  })
}
