import type { HttpTypes } from "@medusajs/types"
import { blogUrl } from "../blog.ts"
import {
  buildBreadcrumbList,
  buildGraph,
  buildWebPageNode,
  type SchemaNode,
} from "./schemas.ts"
import {
  absoluteUrl,
  getSiteOrigin,
  resolveBrandName,
  safeImageUrl,
} from "./urls.ts"

export function blogBodyWordCount(doc?: HttpTypes.BlogDocument | null): number {
  if (!doc?.content?.length) return 0
  let words = 0
  const visit = (node: HttpTypes.BlogNode) => {
    if (node.type === "text" && node.text) {
      const matches = node.text.trim().split(/\s+/).filter(Boolean)
      words += matches.length
    }
    node.content?.forEach(visit)
  }
  doc.content.forEach(visit)
  return words
}

export function buildArticleGraph(input: {
  post: HttpTypes.StoreBlogPost
  path: string
  origin?: string
  brandName?: string | null
}): SchemaNode {
  const origin = input.origin ?? getSiteOrigin()
  const siteName = resolveBrandName(input.brandName)
  const { post } = input
  const url =
    post.seo?.canonical_url && blogUrl(post.seo.canonical_url)
      ? new URL(post.seo.canonical_url, origin).href
      : absoluteUrl(input.path, origin)
  const schemaType = post.seo?.schema_type ?? "BlogPosting"
  const image = safeImageUrl(post.seo?.og_image || post.cover_url, origin)
  const modified = post.updated_at || post.published_at
  const words = blogBodyWordCount(post.body)
  const keywords = [
    ...new Set(
      [post.seo?.focus_keyword, ...post.tags.map((t) => t.name)]
        .map((k) => k?.trim())
        .filter((k): k is string => Boolean(k))
    ),
  ]

  const breadcrumb = buildBreadcrumbList(
    [
      { name: "مجله", path: "/blog" },
      ...(post.categories[0]
        ? [
            {
              name: post.categories[0].name,
              path: `/blog/category/${encodeURIComponent(post.categories[0].slug)}`,
            },
          ]
        : []),
      { name: post.title },
    ],
    url,
    origin,
    siteName
  )

  const webPage = buildWebPageNode({
    url,
    origin,
    title: post.seo_title || post.title,
    description: post.seo_description || post.excerpt || post.title,
    breadcrumbId: breadcrumb["@id"] as string,
    primaryImageUrl: image,
    datePublished: post.published_at,
    dateModified: modified,
    mainEntityId: `${url}#article`,
  })

  const article: SchemaNode = {
    "@type": schemaType,
    "@id": `${url}#article`,
    headline: post.title,
    description: post.seo_description || post.excerpt || post.title,
    url,
    inLanguage: "fa-IR",
    datePublished: post.published_at,
    dateModified: modified,
    ...(words > 0 ? { wordCount: words } : {}),
    ...(post.categories.length
      ? { articleSection: post.categories.map((c) => c.name) }
      : {}),
    ...(keywords.length ? { keywords: keywords.join(", ") } : {}),
    ...(image
      ? {
          image: {
            "@type": "ImageObject",
            url: image,
            ...(post.seo?.og_image_alt || post.cover_alt
              ? { caption: post.seo?.og_image_alt || post.cover_alt }
              : {}),
          },
        }
      : {}),
    author: post.author_name?.trim()
      ? { "@type": "Person", name: post.author_name.trim() }
      : { "@id": `${origin}/#organization` },
    publisher: { "@id": `${origin}/#organization` },
    isPartOf: { "@id": `${origin}/#website` },
    mainEntityOfPage: { "@id": `${url}#webpage` },
    ...(schemaType === "NewsArticle"
      ? {
          copyrightYear: new Date(modified).getUTCFullYear() || undefined,
          copyrightHolder: { "@id": `${origin}/#organization` },
        }
      : {}),
  }

  return buildGraph(webPage, breadcrumb, article)
}
