import type { HttpTypes } from "@medusajs/types"
import {
  absoluteUrl,
  getSiteOrigin,
  isSelfCanonical,
  resolveBrandName,
} from "./urls.ts"

export const NEWS_MAX_AGE_MS = 48 * 60 * 60 * 1000

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

export function buildNewsSitemapXml(input: {
  posts: HttpTypes.StoreBlogPostSummary[]
  origin?: string
  publicationName?: string | null
  now?: number
}): string {
  const origin = input.origin ?? getSiteOrigin()
  const name = escapeXml(resolveBrandName(input.publicationName))
  const now = input.now ?? Date.now()
  const cutoff = now - NEWS_MAX_AGE_MS

  const entries = input.posts
    .filter((post) => {
      if (post.seo?.robots_index === false || post.seo?.news_sitemap_noindex) {
        return false
      }
      const path = `/blog/${encodeURIComponent(post.slug)}`
      if (!isSelfCanonical(post.seo?.canonical_url, path, origin)) return false
      const publishedMs = Date.parse(post.published_at)
      return (
        Number.isFinite(publishedMs) &&
        publishedMs >= cutoff &&
        publishedMs <= now + 60_000
      )
    })
    .slice(0, 1000)
    .map((post) => {
      const loc = escapeXml(
        absoluteUrl(`/blog/${encodeURIComponent(post.slug)}`, origin)
      )
      const pubDate = escapeXml(new Date(post.published_at).toISOString())
      const title = escapeXml(post.title)
      return [
        "  <url>",
        `    <loc>${loc}</loc>`,
        "    <news:news>",
        "      <news:publication>",
        `        <news:name>${name}</news:name>`,
        "        <news:language>fa</news:language>",
        "      </news:publication>",
        `      <news:publication_date>${pubDate}</news:publication_date>`,
        `      <news:title>${title}</news:title>`,
        "    </news:news>",
        "  </url>",
      ].join("\n")
    })

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    ...entries,
    "</urlset>",
  ].join("\n")
}
