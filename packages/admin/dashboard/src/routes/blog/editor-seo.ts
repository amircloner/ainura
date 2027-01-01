import type { HttpTypes } from "@medusajs/types"
import { blogImage, blogUrl } from "./editor-document"

const SEO_STRING_KEYS = [
  "canonical_url",
  "focus_keyword",
  "og_description",
  "og_image",
  "og_image_alt",
  "og_title",
  "twitter_description",
  "twitter_image",
  "twitter_title",
] as const

const SEO_BOOL_KEYS = [
  "news_sitemap_noindex",
  "robots_follow",
  "robots_index",
  "robots_nosnippet",
] as const

export function cleanSeo(
  seo?: HttpTypes.BlogSeoMeta
): HttpTypes.BlogSeoMeta | undefined {
  if (!seo) {
    return undefined
  }
  const raw: HttpTypes.BlogSeoMeta = {}
  for (const key of SEO_STRING_KEYS) {
    const val = seo[key]
    if (typeof val === "string" && val.trim()) {
      raw[key] = val.trim()
    }
  }
  for (const key of SEO_BOOL_KEYS) {
    if (typeof seo[key] === "boolean") {
      raw[key] = seo[key]
    }
  }
  if (seo.schema_type) {
    raw.schema_type = seo.schema_type
  }
  const sortedKeys = Object.keys(raw).sort() as (keyof HttpTypes.BlogSeoMeta)[]
  if (!sortedKeys.length) {
    return undefined
  }
  const next: Record<string, unknown> = {}
  for (const key of sortedKeys) {
    next[key] = raw[key]
  }
  return next as HttpTypes.BlogSeoMeta
}

export function validateSeoImages(seo?: HttpTypes.BlogSeoMeta): string | null {
  const canonical = seo?.canonical_url?.trim()
  if (canonical && !blogUrl(canonical)) {
    return "نشانی canonical باید مسیر داخلی یا لینک HTTPS معتبر باشد."
  }
  if (seo?.og_image?.trim() && !blogImage(seo.og_image.trim())) {
    return "نشانی تصویر Open Graph نامعتبر است."
  }
  if (seo?.twitter_image?.trim() && !blogImage(seo.twitter_image.trim())) {
    return "نشانی تصویر Twitter نامعتبر است."
  }
  return null
}

export function collectDocStats(doc: HttpTypes.BlogDocument) {
  const texts: string[] = []
  let headings = 0
  let links = 0
  let images = 0
  let imagesWithAlt = 0

  const visit = (node: HttpTypes.BlogNode) => {
    if (node.type === "heading") {
      headings++
    }
    if (node.type === "image") {
      images++
      if (node.attrs?.alt?.trim()) {
        imagesWithAlt++
      }
    }
    if (node.type === "text" && node.text) {
      texts.push(node.text)
      if (node.marks?.some((mark) => mark.type === "link")) {
        links++
      }
    }
    node.content?.forEach(visit)
  }
  doc.content.forEach(visit)
  const fullText = texts.join(" ")
  const wordCount = fullText.trim()
    ? fullText.trim().split(/\s+/).filter(Boolean).length
    : 0
  return { fullText, wordCount, headings, links, images, imagesWithAlt }
}

export const normSeoText = (value: string) =>
  value
    .normalize("NFKC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
