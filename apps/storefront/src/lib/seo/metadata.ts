import type { HttpTypes } from "@medusajs/types"
import type { Metadata } from "next"
import { blogUrl } from "../blog.ts"
import type { CatalogProduct } from "../seed-data.ts"
import {
  absoluteUrl,
  canonicalProductPath,
  getSiteOrigin,
  primaryVariant,
  resolveBrandName,
  safeImageUrl,
  schemaPrice,
} from "./urls.ts"

export type RobotsOptions = {
  index?: boolean
  follow?: boolean
  nosnippet?: boolean
  noarchive?: boolean
  noimageindex?: boolean
}

export function buildRobotsMeta(
  options: RobotsOptions = {}
): NonNullable<Metadata["robots"]> {
  const index = options.index !== false
  const follow = options.follow !== false
  if (!index) {
    return {
      index: false,
      follow,
      ...(options.noarchive ? { noarchive: true } : {}),
      ...(options.nosnippet ? { nosnippet: true } : {}),
      ...(options.noimageindex ? { noimageindex: true } : {}),
    }
  }
  return {
    index: true,
    follow,
    ...(options.noarchive ? { noarchive: true } : {}),
    ...(options.nosnippet ? { nosnippet: true } : {}),
    ...(options.noimageindex ? { noimageindex: true } : {}),
    googleBot: {
      index: true,
      follow,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": options.nosnippet ? 0 : -1,
    },
  }
}

export const NOINDEX_NOFOLLOW = buildRobotsMeta({ index: false, follow: false })

export type MetadataInput = {
  origin?: string
  brandName?: string | null
  path: string
  canonical?: string
  title: string
  absoluteTitle?: boolean
  description?: string | null
  keywords?: string[]
  image?: string | null
  imageAlt?: string
  allowSvgImage?: boolean
  type?: "website" | "article"
  article?: {
    publishedTime?: string
    modifiedTime?: string
    authors?: string[]
    section?: string
    tags?: string[]
  }
  ogTitle?: string
  ogDescription?: string
  ogImage?: string | null
  ogImageAlt?: string
  twitterTitle?: string
  twitterDescription?: string
  twitterImage?: string | null
  robots?: RobotsOptions
  googlebotNewsNoindex?: boolean
  other?: Record<string, string>
}

export function buildPageMetadata(input: MetadataInput): Metadata {
  const origin = input.origin ?? getSiteOrigin()
  const siteName = resolveBrandName(input.brandName)
  const canonical =
    (input.canonical && blogUrl(input.canonical)
      ? new URL(input.canonical, origin).href
      : undefined) ?? absoluteUrl(input.path, origin)
  const description = input.description?.trim() || undefined
  const ogTitle = input.ogTitle?.trim() || input.title
  const ogDescription = input.ogDescription?.trim() || description
  const imgOpts = { allowSvg: input.allowSvgImage }
  const ogImage = safeImageUrl(input.ogImage || input.image, origin, imgOpts)
  const ogAlt = input.ogImageAlt?.trim() || input.imageAlt || ogTitle
  const twitterTitle = input.twitterTitle?.trim() || ogTitle
  const twitterDescription = input.twitterDescription?.trim() || ogDescription
  const twitterImage = safeImageUrl(input.twitterImage || ogImage, origin, imgOpts)
  const keywords = [
    ...new Set((input.keywords ?? []).map((k) => k.trim()).filter(Boolean)),
  ]
  const other: Record<string, string> = { ...input.other }
  if (input.googlebotNewsNoindex) {
    other["Googlebot-News"] = "noindex"
  }

  return {
    title: input.absoluteTitle ? { absolute: input.title } : input.title,
    ...(description ? { description } : {}),
    ...(keywords.length ? { keywords } : {}),
    alternates: { canonical },
    robots: buildRobotsMeta(input.robots),
    openGraph: {
      ...(input.type === "article"
        ? {
            type: "article",
            ...(input.article?.publishedTime
              ? { publishedTime: input.article.publishedTime }
              : {}),
            ...(input.article?.modifiedTime
              ? { modifiedTime: input.article.modifiedTime }
              : {}),
            ...(input.article?.authors?.length
              ? { authors: input.article.authors }
              : {}),
            ...(input.article?.section
              ? { section: input.article.section }
              : {}),
            ...(input.article?.tags?.length ? { tags: input.article.tags } : {}),
          }
        : { type: "website" }),
      siteName,
      title: ogTitle,
      ...(ogDescription ? { description: ogDescription } : {}),
      url: canonical,
      locale: "fa_IR",
      ...(ogImage ? { images: [{ url: ogImage, alt: ogAlt }] } : {}),
    },
    twitter: {
      card: twitterImage ? "summary_large_image" : "summary",
      title: twitterTitle,
      ...(twitterDescription ? { description: twitterDescription } : {}),
      ...(twitterImage ? { images: [twitterImage] } : {}),
    },
    ...(Object.keys(other).length ? { other } : {}),
  }
}

export function buildProductMetadata(
  product: CatalogProduct | undefined,
  options: { origin?: string; brandName?: string | null } = {}
): Metadata {
  const origin = options.origin ?? getSiteOrigin()
  const siteName = resolveBrandName(options.brandName)
  if (!product) {
    return {
      title: "محصول یافت نشد",
      robots: NOINDEX_NOFOLLOW,
    }
  }
  const path = canonicalProductPath(product.handle)
  const offerVariant = primaryVariant(product)
  const other: Record<string, string> = {}
  const retailerId = offerVariant?.sku || product.metadata.product_code
  if (retailerId) other["product:retailer_item_id"] = retailerId
  if (offerVariant) {
    const priced = schemaPrice(offerVariant.price, product.currency)
    other["product:price:amount"] = String(priced.price)
    other["product:price:currency"] = priced.priceCurrency
    other["product:availability"] = offerVariant.available ? "instock" : "oos"
  }
  if (product.brand?.name) other["product:brand"] = product.brand.name

  const categoryName =
    product.category?.handle !== "all" ? product.category?.name : ""
  const description =
    product.description?.trim() ||
    `خرید اینترنتی ${product.title}${product.brand?.name ? ` از برند ${product.brand.name}` : ""}${categoryName ? ` در دستهٔ ${categoryName}` : ""} با ضمانت اصالت کالا در ${siteName}.`

  return buildPageMetadata({
    origin,
    brandName: siteName,
    path,
    title: product.title,
    description,
    image: product.images[0],
    imageAlt: product.title,
    keywords: [
      product.title,
      product.brand?.name ?? "",
      categoryName,
      ...(product.tags ?? []).map((tag) => tag.value),
    ],
    other,
  })
}

export type BlogMetadataPost = Pick<
  HttpTypes.StoreBlogPostSummary,
  "cover_url" | "cover_alt" | "published_at"
> &
  Partial<
    Pick<
      HttpTypes.StoreBlogPostSummary,
      "updated_at" | "author_name" | "categories" | "tags" | "seo"
    >
  >

export function buildBlogMetadata(
  path: string,
  title: string,
  description: string,
  post?: BlogMetadataPost,
  options: {
    origin?: string
    brandName?: string | null
    noindex?: boolean
  } = {}
): Metadata {
  const origin = options.origin ?? getSiteOrigin()
  const seo = post?.seo
  const robots: RobotsOptions = {
    index: options.noindex ? false : seo?.robots_index !== false,
    follow: seo?.robots_follow !== false,
    nosnippet: seo?.robots_nosnippet === true,
  }
  const tags = post?.tags ?? []
  const categories = post?.categories ?? []
  const keywords = [
    seo?.focus_keyword ?? "",
    ...tags.map((tag) => tag.name),
  ].filter(Boolean)

  return buildPageMetadata({
    origin,
    brandName: options.brandName,
    path,
    canonical: seo?.canonical_url,
    title,
    description,
    keywords,
    image: post?.cover_url,
    imageAlt: post?.cover_alt || title,
    type: post ? "article" : "website",
    article: post
      ? {
          publishedTime: post.published_at,
          modifiedTime: post.updated_at || post.published_at,
          authors: post.author_name ? [post.author_name] : undefined,
          section: categories[0]?.name,
          tags: tags.map((tag) => tag.name),
        }
      : undefined,
    ogTitle: seo?.og_title,
    ogDescription: seo?.og_description,
    ogImage: seo?.og_image,
    ogImageAlt: seo?.og_image_alt,
    twitterTitle: seo?.twitter_title,
    twitterDescription: seo?.twitter_description,
    twitterImage: seo?.twitter_image,
    robots,
    googlebotNewsNoindex: Boolean(post && seo?.news_sitemap_noindex),
  })
}
