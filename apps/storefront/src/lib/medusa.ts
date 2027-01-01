import Medusa from "@medusajs/js-sdk"
import type { HttpTypes, ProductFashionMetadata } from "@medusajs/types"
import { cache } from "react"
import { reviewStats } from "./format.ts"
import {
  allReviewPages,
  type ReviewFeedback,
  type ReviewVote,
} from "./review-feedback.ts"
import type {
  CatalogBrand,
  CatalogCategory,
  CatalogProduct,
  CatalogReview,
  CatalogTag,
  DynamicStorefrontPage,
  ReviewStats,
} from "./seed-data"

export * from "./format.ts"
export * from "./seed-data.ts"
export type { ReviewFeedback, ReviewVote } from "./review-feedback"

const backendUrl = process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL
const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
export const connected = Boolean(backendUrl && publishableKey)
export const tokenKey = "ainura-customer-token"
export const sdk = new Medusa({
  baseUrl: backendUrl || "http://localhost:9000",
  publishableKey,
  auth: { type: "jwt", jwtTokenStorageKey: tokenKey },
})

export const getRegion = cache(async () => {
  const { regions } = await sdk.client.fetch<HttpTypes.StoreRegionListResponse>(
    "/store/regions",
    {
      signal: AbortSignal.timeout(4000),
    }
  )
  const preferred = process.env.NEXT_PUBLIC_MEDUSA_REGION_ID
  const region = preferred
    ? regions.find(({ id }) => id === preferred)
    : (regions.find(({ currency_code }) => currency_code === "irr") ??
      regions[0])
  if (!region) throw new Error("منطقهٔ ارسال فروشگاه تنظیم نشده است.")
  return region
})

type Category = HttpTypes.StoreProductCategory
function categoryFrom(category?: Category | null, depth = 0): CatalogCategory {
  if (!category) return { handle: "all", name: "همه محصولات" }
  return {
    id: category.id,
    handle: category.handle,
    name: category.name,
    description: category.description || "",
    thumbnail: category.thumbnail ?? null,
    display_type: category.display_type ?? "default",
    rank: category.rank ?? 0,
    parent:
      category.parent_category && depth < 4
        ? categoryFrom(category.parent_category, depth + 1)
        : undefined,
  }
}

export const catalogFields =
  "+metadata,+updated_at,+material,+weight,+categories.id,+categories.handle,+categories.name,+categories.description,+categories.thumbnail,+categories.display_type,+categories.parent_category_id,+tags.id,+tags.value,+tags.handle,+tags.description,+variants.sku,+variants.barcode,+variants.ean,+variants.upc,+variants.manage_inventory,+variants.allow_backorder,+variants.calculated_price,+variants.inventory_quantity,+variants.options.option_id"

export function toCatalogProduct(
  product: HttpTypes.StoreProduct,
  currency?: string
): CatalogProduct {
  const metadata: ProductFashionMetadata = product.metadata ?? {}
  const categories = (product.categories ?? []).map((entry) =>
    categoryFrom(entry)
  )
  const primaryCategory =
    product.categories?.find((entry) => entry.parent_category_id) ??
    product.categories?.[0]
  const tags: CatalogTag[] = (product.tags ?? []).map((tag) => ({
    id: tag.id,
    value: tag.value,
    handle: tag.handle || tag.value,
    description: tag.description || "",
  }))
  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    description: product.description ?? "",
    category: categoryFrom(primaryCategory),
    categories,
    tags,
    brand: product.brand ?? null,
    images: [
      ...new Set(
        [
          product.thumbnail,
          ...(product.images ?? []).map(({ url }) => url),
        ].filter((url): url is string => Boolean(url))
      ),
    ],
    variants: (product.variants ?? [])
      .filter((variant) => variant.calculated_price?.calculated_amount != null)
      .map((variant) => {
        const optionValue = (pattern: RegExp) =>
          variant.options?.find((value) =>
            pattern.test(
              value.option?.title ??
                product.options?.find((option) => option.id === value.option_id)
                  ?.title ??
                ""
            )
          )?.value
        const price = variant.calculated_price?.calculated_amount ?? 0
        return {
          id: variant.id,
          price,
          originalPrice: variant.calculated_price?.original_amount ?? price,
          color: optionValue(/color|colour|رنگ/i) ?? "",
          size: optionValue(/size|سایز|اندازه/i) ?? "",
          sku: variant.sku ?? null,
          barcode: variant.barcode ?? null,
          ean: variant.ean ?? null,
          upc: variant.upc ?? null,
          available:
            variant.manage_inventory === false ||
            variant.allow_backorder === true ||
            (variant.inventory_quantity ?? 0) > 0,
        }
      }),
    metadata,
    currency,
    created_at: product.created_at ?? "",
    updated_at: product.updated_at ?? undefined,
    material: product.material ?? null,
    weight: typeof product.weight === "number" ? product.weight : null,
    featured: product.metadata?.featured === true,
    bestSeller: product.metadata?.best_seller === true,
  }
}

const loadCatalog = cache(async () => {
  const region = await getRegion()
  const page = async (offset: number) =>
    sdk.client.fetch<HttpTypes.StoreProductListResponse>("/store/products", {
      query: { region_id: region.id, fields: catalogFields, limit: 50, offset },
      signal: AbortSignal.timeout(4000),
    })
  const first = await page(0)
  const rest = await Promise.all(
    Array.from(
      { length: Math.max(0, Math.ceil(first.count / 50) - 1) },
      (_, i) => page((i + 1) * 50)
    )
  )
  const categories = await sdk.client
    .fetch<HttpTypes.StoreProductCategoryListResponse>(
      "/store/product-categories",
      {
        query: {
          limit: 200,
          fields:
            "id,handle,name,description,thumbnail,display_type,rank,parent_category_id",
        },
        signal: AbortSignal.timeout(4000),
      }
    )
    .then(
      (result) => result.product_categories,
      () => []
    )
  const byId = new Map(categories.map((entry) => [entry.id, entry]))
  function withParents(category: Category, depth = 0): Category {
    const parent = byId.get(category.parent_category_id ?? "")
    return parent && depth < 4
      ? { ...category, parent_category: withParents(parent, depth + 1) }
      : category
  }
  return [first, ...rest].flatMap(({ products }) =>
    products.map((product) =>
      toCatalogProduct(
        {
          ...product,
          categories: product.categories?.map((entry) =>
            withParents(byId.get(entry.id) ?? entry)
          ),
        },
        region.currency_code
      )
    )
  )
})

export const getCatalog = cache(async (): Promise<CatalogProduct[]> => {
  if (!connected) return []
  try {
    return await loadCatalog()
  } catch {
    return []
  }
})

export const getProduct = cache(async (rawHandle: string) => {
  const decoded = (() => {
    try {
      return decodeURIComponent(rawHandle)
    } catch {
      return rawHandle
    }
  })()
  const lower = decoded.toLowerCase()
  const idPrefix = decoded.match(/^(\d+)(?:-|$)/)?.[1]
  const catalog = await getCatalog()
  return (
    catalog.find((product) => product.handle === decoded) ??
    catalog.find((product) => product.handle.toLowerCase() === lower) ??
    catalog.find((product) => product.id === decoded) ??
    (idPrefix
      ? catalog.find(
          (product) =>
            product.handle.startsWith(`${idPrefix}-`) ||
            product.handle === idPrefix ||
            String((product.metadata as Record<string, unknown>)?.digistyle_id) ===
              idPrefix
        )
      : undefined)
  )
})

export const getBrands = cache(async (): Promise<CatalogBrand[]> => {
  if (!connected) return []
  try {
    const { brands } = await sdk.client.fetch<HttpTypes.StoreBrandListResponse>(
      "/store/brands",
      {
        query: { limit: 100 },
        signal: AbortSignal.timeout(4000),
      }
    )
    return brands
  } catch {
    return []
  }
})

export const getCategories = cache(async (): Promise<CatalogCategory[]> => {
  if (!connected) return []
  try {
    const { product_categories } =
      await sdk.client.fetch<HttpTypes.StoreProductCategoryListResponse>(
        "/store/product-categories",
        {
          query: {
            limit: 200,
            fields:
              "id,handle,name,description,thumbnail,display_type,rank,parent_category_id",
          },
          signal: AbortSignal.timeout(4000),
        }
      )
    const byId = new Map(product_categories.map((entry) => [entry.id, entry]))
    const withParents = (entry: Category, depth = 0): Category => {
      const parent = byId.get(entry.parent_category_id ?? "")
      return parent && depth < 4
        ? { ...entry, parent_category: withParents(parent, depth + 1) }
        : entry
    }
    return product_categories
      .map((entry) => categoryFrom(withParents(entry)))
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
  } catch {
    return []
  }
})

export const getTags = cache(async (): Promise<CatalogTag[]> => {
  if (!connected) return []
  try {
    const { product_tags } =
      await sdk.client.fetch<HttpTypes.StoreProductTagListResponse>(
        "/store/product-tags",
        {
          query: {
            limit: 200,
            fields: "id,value,handle,description",
          },
          signal: AbortSignal.timeout(4000),
        }
      )
    return product_tags.map((tag) => ({
      id: tag.id,
      value: tag.value,
      handle: tag.handle || tag.value,
      description: tag.description || "",
    }))
  } catch {
    return []
  }
})

export const getStorefrontPage = cache(
  async (slug: string): Promise<DynamicStorefrontPage | null> => {
    if (!connected) throw new Error("Storefront content is unavailable")
    const region = await getRegion().catch(() => undefined)
    try {
      const { storefront_page } = await sdk.client.fetch<HttpTypes.StoreStorefrontPageResponse>(
        `/store/storefront-pages/${encodeURIComponent(slug)}`,
        {
          cache: "no-store",
          query: region && { region_id: region.id },
          signal: AbortSignal.timeout(4000),
        }
      )
      return {
        ...storefront_page,
        sections: (storefront_page.sections ?? []).map((section) => ({
          ...section,
          products: section.products?.map((p) =>
            toCatalogProduct(p, region?.currency_code)
          ),
          tabs: section.tabs?.map((tab) => ({
            title: tab.title,
            href: tab.href,
            products: tab.products.map((p) =>
              toCatalogProduct(p, region?.currency_code)
            ),
          })),
        })),
      }
    } catch (error) {
      if ((error as { status?: number } | null)?.status === 404) return null
      throw new Error("Storefront content is unavailable", { cause: error })
    }
  }
)

async function fetchAllPages<T>(
  load: (offset: number, limit: number) => Promise<{ items: T[]; count: number }>,
  options: { limit?: number; max?: number; stopWhen?: (items: T[]) => boolean } = {}
): Promise<T[]> {
  const limit = options.limit ?? 100
  const max = options.max ?? 1000
  const first = await load(0, limit)
  const items = [...first.items]
  if (options.stopWhen?.(first.items) || items.length >= Math.min(first.count, max)) {
    return items.slice(0, max)
  }
  const offsets: number[] = []
  for (let offset = limit; offset < Math.min(first.count, max); offset += limit) {
    offsets.push(offset)
  }
  if (!options.stopWhen) {
    const pages = await Promise.all(offsets.map((offset) => load(offset, limit)))
    for (const page of pages) items.push(...page.items)
    return items.slice(0, max)
  }
  for (const offset of offsets) {
    const next = await load(offset, limit)
    items.push(...next.items)
    if (!next.items.length || options.stopWhen(next.items)) break
  }
  return items.slice(0, max)
}

export const getStorefrontPages = cache(
  async (): Promise<HttpTypes.StoreStorefrontPage[]> => {
    if (!connected) return []
    try {
      return await fetchAllPages(
        async (offset, limit) => {
          const result = await sdk.client.fetch<HttpTypes.StoreStorefrontPageListResponse>(
            "/store/storefront-pages",
            {
              cache: "no-store",
              query: { limit, offset },
              signal: AbortSignal.timeout(4000),
            }
          )
          return { items: result.storefront_pages, count: result.count }
        },
        { max: 500 }
      )
    } catch {
      return []
    }
  }
)

export const getStorefrontContent = cache(
  async (): Promise<HttpTypes.StoreStorefrontContentResponse> => {
    if (connected) {
      try {
        return await sdk.client.fetch<HttpTypes.StoreStorefrontContentResponse>(
          "/store/storefront-content",
          { cache: "no-store", signal: AbortSignal.timeout(4000) }
        )
      } catch {
        // Optional content must not block checkout or account access.
      }
    }
    return { global: null, templates: {} }
  }
)

export const getStorefrontColors = cache(
  async (): Promise<Record<string, string>> => {
    if (!connected) return {}
    try {
      const { storefront_colors } = await sdk.store.storefrontColor.list()
      return Object.fromEntries(
        storefront_colors.map((c) => [c.name, c.hex_code])
      )
    } catch {
      return {}
    }
  }
)

function storeBlog() {
  if (!connected) throw new Error("Blog is unavailable")
  return sdk.store.blog
}

// Store blog GETs use no-store in the SDK. Primitive keys share reads only
// within the current React request, including generateMetadata.
async function withBlogTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Blog request timed out")), 4000)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export const getBlogPosts = cache(
  async (page: number, q: string, kind?: HttpTypes.BlogTermKind, slug?: string) => {
    const limit = 9
    const blog = storeBlog()
    const [result, featured] = await Promise.all([
      withBlogTimeout(blog.list({
        limit,
        offset: (page - 1) * limit,
        q: q || undefined,
        category: kind === "categories" ? slug : undefined,
        tag: kind === "tags" ? slug : undefined,
      })),
      page === 1 && !q && !kind
        ? withBlogTimeout(blog.list({ featured: true, limit: 1 }))
        : null,
    ])
    const lead = featured ? featured.posts[0] ?? result.posts[0] : undefined
    return { ...result, lead, posts: result.posts.filter((post) => post.id !== lead?.id) }
  }
)

export const getBlogTerm = cache(async (kind: HttpTypes.BlogTermKind, slug: string) => {
  const { terms } = await withBlogTimeout(storeBlog().listTerms(kind, { slug, limit: 1 }))
  return terms[0] ?? null
})

export const getBlogPost = cache(async (slug: string) => {
  try {
    return (await withBlogTimeout(storeBlog().retrieve(slug))).post
  } catch (error) {
    if (error instanceof Error && "status" in error && error.status === 404) return null
    throw error
  }
})

export const getBlogComments = cache(async (slug: string, page: number) => {
  const limit = 20
  return withBlogTimeout(storeBlog().listComments(slug, { limit, offset: (page - 1) * limit }))
})

export const getAllBlogPostsForSitemap = cache(
  async (max = 1000): Promise<HttpTypes.StoreBlogPostSummary[]> => {
    if (!connected) return []
    try {
      const blog = storeBlog()
      return await fetchAllPages(
        async (offset, limit) => {
          const res = await withBlogTimeout(blog.list({ limit, offset }))
          return { items: res.posts, count: res.count }
        },
        { max }
      )
    } catch {
      return []
    }
  }
)

export const getRecentBlogPostsForNewsSitemap = cache(
  async (maxAgeMs = 48 * 60 * 60 * 1000, max = 1000): Promise<HttpTypes.StoreBlogPostSummary[]> => {
    if (!connected) return []
    const cutoff = Date.now() - maxAgeMs
    try {
      const blog = storeBlog()
      return await fetchAllPages(
        async (offset, limit) => {
          const res = await withBlogTimeout(blog.list({ limit, offset }))
          return { items: res.posts, count: res.count }
        },
        {
          max,
          // storePosts sorts newest-first; stop paging once a row falls behind the 48h window.
          stopWhen: (rows) =>
            rows.some((post) => {
              const ms = Date.parse(post.published_at)
              return !Number.isFinite(ms) || ms < cutoff
            }),
        }
      )
    } catch {
      return []
    }
  }
)

export const getAllBlogTermsForSitemap = cache(
  async (kind: HttpTypes.BlogTermKind, max = 500): Promise<HttpTypes.BlogTerm[]> => {
    if (!connected) return []
    try {
      const blog = storeBlog()
      return await fetchAllPages(
        async (offset, limit) => {
          const res = await withBlogTimeout(blog.listTerms(kind, { limit, offset }))
          return { items: res.terms, count: res.count }
        },
        { max }
      )
    } catch {
      return []
    }
  }
)

export async function submitBlogComment(slug: string, text: string) {
  const body = text.trim()
  if (!body || body.length > 2000) throw new Error("Invalid comment")
  return storeBlog().comment(slug, { body })
}

export async function getReviews(
  productId: string
): Promise<{ reviews: CatalogReview[]; stats: ReviewStats }> {
  if (!connected) {
    return { reviews: [], stats: reviewStats(productId, []) }
  }
  try {
    const { reviews, stats } = await allReviewPages((offset) =>
      sdk.client.fetch<HttpTypes.StoreProductReviewListResponse>(
        `/store/products/${encodeURIComponent(productId)}/reviews`,
        {
          query: { limit: 100, offset, order: "-id" },
          signal: AbortSignal.timeout(4000),
        }
      )
    )
    return { reviews, stats: stats ?? reviewStats(productId, reviews) }
  } catch {
    return { reviews: [], stats: reviewStats(productId, []) }
  }
}

export function submitReview(
  productId: string,
  input: HttpTypes.StoreCreateProductReview
) {
  return sdk.store.review.create(productId, input)
}

async function feedbackRequest(
  productId: string,
  body?: { review_id: string; vote: ReviewVote | null }
) {
  const token = await sdk.client.getToken()
  const result = await fetch(
    `/api/review-feedback/${encodeURIComponent(productId)}`,
    {
      method: body ? "PUT" : "GET",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      cache: "no-store",
      body: body ? JSON.stringify(body) : undefined,
    }
  )
  if (!result.ok)
    throw new Error(`Review feedback request failed (${result.status})`)
  return result.json()
}

export function getReviewFeedback(
  productId: string
): Promise<Record<string, ReviewFeedback>> {
  return feedbackRequest(productId)
}

export function setReviewFeedback(
  productId: string,
  reviewId: string,
  vote: ReviewVote | null
): Promise<ReviewFeedback> {
  return feedbackRequest(productId, { review_id: reviewId, vote })
}
