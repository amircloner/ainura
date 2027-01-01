import type {
  CatalogProduct,
  CatalogReview,
  CatalogVariant,
  ReviewStats,
} from "../seed-data.ts"
import {
  buildBreadcrumbList,
  buildGraph,
  buildWebPageNode,
  type CrumbItem,
  type SchemaNode,
} from "./schemas.ts"
import {
  absoluteUrl,
  canonicalProductPath,
  detectGtinProperty,
  getSiteOrigin,
  resolveBrandName,
  safeImageUrl,
  schemaPrice,
} from "./urls.ts"

function buildOffer(
  variant: CatalogVariant,
  currency: string | undefined,
  url: string,
  origin: string
): SchemaNode {
  return {
    "@type": "Offer",
    ...schemaPrice(variant.price, currency),
    availability: variant.available
      ? "https://schema.org/InStock"
      : "https://schema.org/OutOfStock",
    itemCondition: "https://schema.org/NewCondition",
    url,
    seller: { "@id": `${origin}/#organization` },
  }
}

function buildRatedReviews(
  reviews: CatalogReview[],
  stats?: ReviewStats
): { aggregateRating?: SchemaNode; review?: SchemaNode[] } {
  const validReviews = reviews.filter(
    (entry) =>
      entry.rating != null &&
      Number.isFinite(entry.rating) &&
      entry.rating >= 1 &&
      entry.rating <= 5
  )
  const ratedFromDistribution = stats?.distribution
    ? Object.values(stats.distribution).reduce((sum, count) => sum + count, 0)
    : 0
  const ratingCount = validReviews.length || ratedFromDistribution
  const ratingValue = validReviews.length
    ? Math.round(
        (validReviews.reduce((sum, r) => sum + (r.rating ?? 0), 0) * 10) /
          validReviews.length
      ) / 10
    : (stats?.average_rating ?? 0)

  const aggregateRating =
    ratingCount > 0 && ratingValue > 0
      ? {
          "@type": "AggregateRating",
          ratingValue,
          reviewCount: ratingCount,
          ratingCount,
          bestRating: 5,
          worstRating: 1,
        }
      : undefined

  const reviewNodes = validReviews
    .filter((entry) => Boolean(entry.content?.trim() || entry.title?.trim()))
    .slice(0, 10)
    .map((entry): SchemaNode => {
      const pros = (entry.pros ?? []).map((p) => p.trim()).filter(Boolean)
      const cons = (entry.cons ?? []).map((c) => c.trim()).filter(Boolean)
      return {
        "@type": "Review",
        author: {
          "@type": "Person",
          name: entry.customer_name?.trim() || "کاربر خریدار",
        },
        ...(entry.created_at ? { datePublished: entry.created_at } : {}),
        ...(entry.title?.trim() ? { name: entry.title.trim() } : {}),
        reviewBody: entry.content?.trim() || entry.title?.trim(),
        reviewRating: {
          "@type": "Rating",
          ratingValue: entry.rating,
          bestRating: 5,
          worstRating: 1,
        },
        ...(pros.length
          ? {
              positiveNotes: {
                "@type": "ItemList",
                itemListElement: pros.map((name, i) => ({
                  "@type": "ListItem",
                  position: i + 1,
                  name,
                })),
              },
            }
          : {}),
        ...(cons.length
          ? {
              negativeNotes: {
                "@type": "ItemList",
                itemListElement: cons.map((name, i) => ({
                  "@type": "ListItem",
                  position: i + 1,
                  name,
                })),
              },
            }
          : {}),
      }
    })

  return {
    aggregateRating,
    review: reviewNodes.length ? reviewNodes : undefined,
  }
}

export function buildProductGraph(input: {
  product: CatalogProduct
  reviews?: CatalogReview[]
  stats?: ReviewStats
  crumbs: CrumbItem[]
  origin?: string
  brandName?: string | null
}): SchemaNode {
  const origin = input.origin ?? getSiteOrigin()
  const siteName = resolveBrandName(input.brandName)
  const { product } = input
  const path = canonicalProductPath(product.handle)
  const url = absoluteUrl(path, origin)
  const images = product.images
    .map((img) => safeImageUrl(img, origin))
    .filter((img): img is string => Boolean(img))
  const categoryTrail = input.crumbs.map((c) => c.name).filter(Boolean)
  const { aggregateRating, review } = buildRatedReviews(
    input.reviews ?? [],
    input.stats
  )
  const brand = product.brand
    ? {
        "@type": "Brand",
        name: product.brand.name,
        url: absoluteUrl(
          `/brands/${encodeURIComponent(product.brand.handle)}`,
          origin
        ),
      }
    : undefined

  const sharedProduct: SchemaNode = {
    name: product.title,
    url,
    ...(product.description?.trim()
      ? { description: product.description.trim() }
      : {}),
    ...(images.length ? { image: images } : {}),
    ...(brand ? { brand } : {}),
    manufacturer: { "@id": `${origin}/#organization` },
    ...(categoryTrail.length ? { category: categoryTrail.join(" > ") } : {}),
    ...(product.material?.trim() ? { material: product.material.trim() } : {}),
    ...(product.weight && product.weight > 0
      ? {
          weight: {
            "@type": "QuantitativeValue",
            value: product.weight,
            unitCode: "GRM",
          },
        }
      : {}),
    ...(aggregateRating ? { aggregateRating } : {}),
    ...(review ? { review } : {}),
  }

  let entity: SchemaNode
  if (product.variants.length > 1) {
    const distinctColors = new Set(
      product.variants.map((v) => v.color.trim()).filter(Boolean)
    )
    const distinctSizes = new Set(
      product.variants.map((v) => v.size.trim()).filter(Boolean)
    )
    const variesBy: string[] = []
    if (distinctColors.size > 1) variesBy.push("https://schema.org/color")
    if (distinctSizes.size > 1) variesBy.push("https://schema.org/size")

    const groupId =
      product.metadata.product_code ||
      product.variants.find((v) => v.sku)?.sku ||
      product.id

    entity = {
      ...sharedProduct,
      "@type": "ProductGroup",
      "@id": `${url}#product-group`,
      productGroupID: groupId,
      ...(variesBy.length ? { variesBy } : {}),
      hasVariant: product.variants.map((variant) => {
        const gtin = detectGtinProperty(variant)
        const attrs = [variant.color, variant.size].filter(Boolean).join(" - ")
        return {
          "@type": "Product",
          name: attrs ? `${product.title} (${attrs})` : product.title,
          sku: variant.sku || variant.id,
          ...(gtin ? { [gtin.key]: gtin.value } : {}),
          ...(variant.color ? { color: variant.color } : {}),
          ...(variant.size ? { size: variant.size } : {}),
          ...(images[0] ? { image: images[0] } : {}),
          offers: buildOffer(variant, product.currency, url, origin),
        }
      }),
    }
  } else {
    const only = product.variants[0]
    const gtin = detectGtinProperty(only)
    entity = {
      ...sharedProduct,
      "@type": "Product",
      "@id": `${url}#product`,
      ...(only?.sku || product.metadata.product_code
        ? { sku: only?.sku || product.metadata.product_code }
        : {}),
      ...(product.metadata.product_code
        ? { mpn: product.metadata.product_code }
        : {}),
      ...(gtin ? { [gtin.key]: gtin.value } : {}),
      ...(only?.color ? { color: only.color } : {}),
      ...(only?.size ? { size: only.size } : {}),
      ...(only ? { offers: buildOffer(only, product.currency, url, origin) } : {}),
    }
  }

  const breadcrumb = buildBreadcrumbList(
    [...input.crumbs, { name: product.title }],
    url,
    origin,
    siteName
  )
  const webPage = buildWebPageNode({
    url,
    origin,
    title: product.title,
    description: product.description,
    breadcrumbId: breadcrumb["@id"] as string,
    primaryImageUrl: images[0],
    datePublished: product.created_at || undefined,
    dateModified: product.updated_at || product.created_at || undefined,
    mainEntityId: entity["@id"] as string,
  })

  return buildGraph(webPage, breadcrumb, entity)
}
