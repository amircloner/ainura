import type { HttpTypes } from "@medusajs/types"
import type { Metadata } from "next"
import { blogUrl } from "../../lib/blog.ts"

export function blogMetadata(
  path: string,
  title: string,
  description: string,
  post?: Pick<HttpTypes.StoreBlogPostSummary, "cover_url" | "cover_alt" | "published_at">
): Metadata {
  const origin = process.env.STOREFRONT_URL || "http://localhost:8000"
  const url = new URL(path, origin).href
  const cover = blogUrl(post?.cover_url, true)
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      ...(post ? { type: "article", publishedTime: post.published_at } : { type: "website" }),
      title,
      description,
      url,
      locale: "fa_IR",
      images: cover ? [{ url: new URL(cover, origin).href, alt: post?.cover_alt }] : undefined,
    },
  }
}
