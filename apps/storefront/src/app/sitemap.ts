import type { MetadataRoute } from "next"
import { blogPath } from "@/lib/blog"
import {
  getAllBlogPostsForSitemap,
  getAllBlogTermsForSitemap,
  getBrands,
  getCatalog,
  getCategories,
  getStorefrontPages,
  getTags,
} from "@/lib/medusa"
import {
  absoluteUrl,
  canonicalProductPath,
  getSiteOrigin,
  isSelfCanonical,
  safeImageUrl,
} from "@/lib/seo"

export const dynamic = "force-dynamic"

function validDate(value?: string | null): Date | undefined {
  if (!value) return undefined
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time) : undefined
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteOrigin()
  const [
    products,
    categories,
    tags,
    brands,
    pages,
    blogPosts,
    blogCategories,
    blogTags,
  ] = await Promise.all([
    getCatalog(),
    getCategories(),
    getTags(),
    getBrands(),
    getStorefrontPages(),
    getAllBlogPostsForSitemap(),
    getAllBlogTermsForSitemap("categories"),
    getAllBlogTermsForSitemap("tags"),
  ])

  const entries: MetadataRoute.Sitemap = [
    {
      url: absoluteUrl("/", origin),
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: absoluteUrl("/products", origin),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/categories", origin),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: absoluteUrl("/tags", origin),
      changeFrequency: "weekly",
      priority: 0.5,
    },
    {
      url: absoluteUrl("/blog", origin),
      changeFrequency: "daily",
      priority: 0.8,
    },
  ]

  const seen = new Set(entries.map((entry) => entry.url))
  const push = (item: MetadataRoute.Sitemap[number]) => {
    if (seen.has(item.url)) return
    seen.add(item.url)
    entries.push(item)
  }

  for (const product of products) {
    const images = product.images
      .map((img) => safeImageUrl(img, origin))
      .filter((img): img is string => Boolean(img))
    push({
      url: absoluteUrl(canonicalProductPath(product.handle), origin),
      lastModified: validDate(product.updated_at || product.created_at),
      changeFrequency: "weekly",
      priority: 0.8,
      ...(images.length ? { images } : {}),
    })
  }

  for (const category of categories) {
    if (!category.handle || category.handle === "all") continue
    push({
      url: absoluteUrl(`/categories/${encodeURIComponent(category.handle)}`, origin),
      changeFrequency: "weekly",
      priority: 0.7,
    })
  }

  for (const tag of tags) {
    if (!tag.handle) continue
    push({
      url: absoluteUrl(`/tags/${encodeURIComponent(tag.handle)}`, origin),
      changeFrequency: "weekly",
      priority: 0.5,
    })
  }

  for (const brand of brands) {
    if (!brand.handle) continue
    push({
      url: absoluteUrl(`/brands/${encodeURIComponent(brand.handle)}`, origin),
      changeFrequency: "weekly",
      priority: 0.6,
    })
  }

  for (const page of pages) {
    if (!page.slug) continue
    if (page.page_type === "landing") {
      push({
        url: absoluteUrl(`/landings/${encodeURIComponent(page.slug)}`, origin),
        changeFrequency: "weekly",
        priority: 0.7,
      })
    } else if (page.page_type === "content") {
      push({
        url: absoluteUrl(`/pages/${encodeURIComponent(page.slug)}`, origin),
        changeFrequency: "monthly",
        priority: 0.6,
      })
    }
  }

  for (const post of blogPosts) {
    if (post.seo?.robots_index === false) continue
    const path = blogPath(post.slug)
    if (!isSelfCanonical(post.seo?.canonical_url, path, origin)) continue
    const image = safeImageUrl(post.seo?.og_image || post.cover_url, origin)
    push({
      url: absoluteUrl(path, origin),
      lastModified: validDate(post.updated_at || post.published_at),
      changeFrequency: "weekly",
      priority: 0.7,
      ...(image ? { images: [image] } : {}),
    })
  }

  for (const term of blogCategories) {
    if (!term.count) continue
    push({
      url: absoluteUrl(blogPath(term.slug, "categories"), origin),
      changeFrequency: "weekly",
      priority: 0.6,
    })
  }

  for (const term of blogTags) {
    if (!term.count) continue
    push({
      url: absoluteUrl(blogPath(term.slug, "tags"), origin),
      changeFrequency: "weekly",
      priority: 0.5,
    })
  }

  return entries
}
