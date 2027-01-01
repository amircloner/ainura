import assert from "node:assert/strict"
import test from "node:test"
import type { HttpTypes } from "@medusajs/types"
import {
  absoluteUrl,
  blogBodyWordCount,
  buildArticleGraph,
  buildBlogMetadata,
  buildBreadcrumbList,
  buildCollectionGraph,
  buildItemListNode,
  buildNewsSitemapXml,
  buildProductGraph,
  buildProductMetadata,
  buildRobotsMeta,
  buildSiteGraph,
  detectGtinProperty,
  getSiteOrigin,
  hasCatalogFilters,
  isSelfCanonical,
  primaryVariant,
  safeImageUrl,
  schemaPrice,
  serializeJsonLd,
} from "../seo.ts"
import type { CatalogProduct, CatalogReview } from "../seed-data.ts"

const ORIGIN = "https://shop.example"

function sampleProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: "prod_1",
    handle: "کت-پشمی",
    title: "کت پشمی زمستانی",
    description: "کت گرم و خوش‌دوخت",
    category: { handle: "coats", name: "کت" },
    brand: {
      id: "brand_1",
      name: "برند الف",
      handle: "brand-a",
      logo_url: null,
      banner_url: null,
      description: null,
      is_featured: false,
      country: null,
    },
    tags: [{ id: "tag_1", value: "زمستانی", handle: "winter" }],
    images: ["/images/coat.webp"],
    variants: [
      {
        id: "var_1",
        color: "مشکی",
        size: "M",
        price: 250000,
        originalPrice: 300000,
        available: true,
        sku: "COAT-BLK-M",
        ean: "6260123456789",
      },
    ],
    metadata: { product_code: "KT-101" },
    currency: "irt",
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-10T10:00:00.000Z",
    material: "پشم",
    weight: 850,
    ...overrides,
  }
}

test("getSiteOrigin normalizes valid origins and rejects unsafe values", () => {
  assert.equal(getSiteOrigin("https://shop.example/some/path?x=1"), ORIGIN)
  assert.equal(getSiteOrigin("http://localhost:8000/"), "http://localhost:8000")
  assert.equal(getSiteOrigin("javascript:alert(1)"), "http://localhost:8000")
  assert.equal(getSiteOrigin("https://user:pass@shop.example"), "http://localhost:8000")
  assert.equal(getSiteOrigin(undefined), "http://localhost:8000")

  assert.equal(absoluteUrl("/products/coat", ORIGIN), `${ORIGIN}/products/coat`)
  assert.throws(() => absoluteUrl("//evil.com/x", ORIGIN), TypeError)
  assert.throws(() => absoluteUrl("/\\evil.com", ORIGIN), TypeError)

  assert.equal(isSelfCanonical(undefined, "/blog/post", ORIGIN), true)
  assert.equal(isSelfCanonical("/blog/post", "/blog/post", ORIGIN), true)
  assert.equal(isSelfCanonical(`${ORIGIN}/blog/post`, "/blog/post", ORIGIN), true)
  assert.equal(isSelfCanonical("https://other.example/post", "/blog/post", ORIGIN), false)
  assert.equal(isSelfCanonical("/blog/other", "/blog/post", ORIGIN), false)

  assert.equal(safeImageUrl("/logo.svg", ORIGIN), undefined)
  assert.equal(safeImageUrl("/logo.svg", ORIGIN, { allowSvg: true }), `${ORIGIN}/logo.svg`)
  assert.equal(safeImageUrl("https://cdn.example/page.html", ORIGIN), undefined)
  assert.equal(safeImageUrl("http://cdn.example/a.png", ORIGIN), undefined)
  assert.equal(safeImageUrl("http://127.0.0.1:9010/media/a.png", ORIGIN), "http://127.0.0.1:9010/media/a.png")
})

test("schemaPrice converts Toman (irt) to ISO 4217 IRR without emitting IRT", () => {
  assert.deepEqual(schemaPrice(250000, "irt"), { price: 2500000, priceCurrency: "IRR" })
  assert.deepEqual(schemaPrice(2500000, "irr"), { price: 2500000, priceCurrency: "IRR" })
  assert.deepEqual(schemaPrice(49.5, "eur"), { price: 49.5, priceCurrency: "EUR" })
})

test("detectGtinProperty maps valid numeric lengths only", () => {
  assert.deepEqual(detectGtinProperty({ barcode: "12345678" }), { key: "gtin8", value: "12345678" })
  assert.deepEqual(detectGtinProperty({ upc: "012345678905" }), { key: "gtin12", value: "012345678905" })
  assert.deepEqual(detectGtinProperty({ ean: "6260123456789" }), { key: "gtin13", value: "6260123456789" })
  assert.deepEqual(detectGtinProperty({ barcode: "00012345678905" }), { key: "gtin14", value: "00012345678905" })
  assert.equal(detectGtinProperty({ barcode: "ABC12345" }), null)
  assert.equal(detectGtinProperty({ barcode: "12345" }), null)
})

test("hasCatalogFilters and buildRobotsMeta match Rank Math directives", () => {
  assert.equal(hasCatalogFilters({}), false)
  assert.equal(hasCatalogFilters({ q: "   " }), false)
  assert.equal(hasCatalogFilters({ q: "کت" }), true)
  assert.equal(hasCatalogFilters({ brand: ["brand-a"] }), true)

  const indexable = buildRobotsMeta({ index: true, follow: true })
  assert.deepEqual(indexable, {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  })

  const noindex = buildRobotsMeta({ index: false, follow: false })
  assert.deepEqual(noindex, { index: false, follow: false })

  const nosnippet = buildRobotsMeta({ index: true, follow: true, nosnippet: true })
  assert.equal((nosnippet as { googleBot?: { "max-snippet"?: number } }).googleBot?.["max-snippet"], 0)
})

test("buildProductMetadata canonicalizes to /products/[handle] and pairs available variant price", () => {
  const product = sampleProduct({
    variants: [
      { id: "v_oos", color: "سفید", size: "S", price: 100000, originalPrice: 100000, available: false, sku: "OOS-1" },
      { id: "v_in", color: "مشکی", size: "M", price: 250000, originalPrice: 300000, available: true, sku: "COAT-BLK-M", ean: "6260123456789" },
    ],
  })
  assert.equal(primaryVariant(product)?.id, "v_in")
  const meta = buildProductMetadata(product, {
    origin: ORIGIN,
    brandName: "فروشگاه نمونه",
  })
  const expectedUrl = `${ORIGIN}/products/${encodeURIComponent(product.handle)}`
  assert.equal(meta.alternates?.canonical, expectedUrl)
  assert.equal((meta.other as Record<string, string>)["product:retailer_item_id"], "COAT-BLK-M")
  assert.equal((meta.other as Record<string, string>)["product:price:amount"], "2500000")
  assert.equal((meta.other as Record<string, string>)["product:price:currency"], "IRR")
  assert.equal((meta.other as Record<string, string>)["product:availability"], "instock")
  assert.equal((meta.other as Record<string, string>)["product:brand"], "برند الف")
  assert.equal(meta.openGraph?.locale, "fa_IR")
  assert.equal((meta.twitter as { card?: string })?.card, "summary_large_image")

  const missing = buildProductMetadata(undefined, { origin: ORIGIN })
  assert.deepEqual(missing.robots, { index: false, follow: false })
})

test("buildProductGraph emits Product for single variant and excludes unrated reviews", () => {
  const textOnlyReview: CatalogReview = {
    id: "rev_1",
    customer_name: "کاربر",
    rating: null,
    title: "سوال",
    content: "آیا سایز بزرگ دارد؟",
    pros: [],
    cons: [],
    is_recommended: false,
    verified_purchase: false,
    created_at: "2026-12-05T10:00:00.000Z",
  }
  const graph = buildProductGraph({
    product: sampleProduct(),
    reviews: [textOnlyReview],
    crumbs: [{ name: "کت", path: "/categories/coats" }],
    origin: ORIGIN,
    brandName: "فروشگاه نمونه",
  })
  const nodes = graph["@graph"] as Record<string, unknown>[]
  const productNode = nodes.find((node) => node["@type"] === "Product")!
  assert.equal(productNode.sku, "COAT-BLK-M")
  assert.equal(productNode.mpn, "KT-101")
  assert.equal(productNode.gtin13, "6260123456789")
  assert.equal(productNode.aggregateRating, undefined)
  assert.equal(productNode.review, undefined)
  const offers = productNode.offers as Record<string, unknown>
  assert.equal(offers.price, 2500000)
  assert.equal(offers.priceCurrency, "IRR")
  assert.equal(offers.availability, "https://schema.org/InStock")
})

test("buildProductGraph emits ProductGroup for multi-variant products with real ratings", () => {
  const ratedReview: CatalogReview = {
    id: "rev_2",
    customer_name: "سارا",
    rating: 5,
    title: "عالی",
    content: "کیفیت دوخت بسیار خوب است.",
    pros: ["گرم", "خوش‌دوخت"],
    cons: [],
    is_recommended: true,
    verified_purchase: true,
    created_at: "2026-12-06T10:00:00.000Z",
  }
  const textOnly: CatalogReview = { ...ratedReview, id: "rev_3", rating: null }
  const product = sampleProduct({
    variants: [
      { id: "v1", color: "مشکی", size: "M", price: 250000, originalPrice: 250000, available: true, sku: "S-1" },
      { id: "v2", color: "سرمه‌ای", size: "M", price: 260000, originalPrice: 260000, available: false, sku: "S-2" },
    ],
  })
  const graph = buildProductGraph({
    product,
    reviews: [ratedReview, textOnly],
    crumbs: [{ name: "کت", path: "/categories/coats" }],
    origin: ORIGIN,
    brandName: "فروشگاه نمونه",
  })
  const nodes = graph["@graph"] as Record<string, unknown>[]
  const group = nodes.find((node) => node["@type"] === "ProductGroup")!
  assert.equal(group.productGroupID, "KT-101")
  assert.deepEqual(group.variesBy, ["https://schema.org/color"])
  assert.equal((group.hasVariant as unknown[]).length, 2)
  assert.equal(((group.aggregateRating as Record<string, unknown>).ratingCount), 1)
  assert.equal((group.review as unknown[]).length, 1)
})

test("buildArticleGraph, buildBlogMetadata, site graph, breadcrumbs, and item list", () => {
  const post: HttpTypes.StoreBlogPost = {
    id: "blog_1",
    title: "راهنمای انتخاب کت",
    slug: "راهنمای-انتخاب-کت",
    excerpt: "خلاصه مقاله",
    author_name: "مریم",
    seo_title: "بهترین کت زمستانی",
    seo_description: "توضیح سئو",
    seo: {
      focus_keyword: "کت زمستانی",
      canonical_url: "javascript:alert(1)",
      robots_index: true,
      robots_follow: false,
      robots_nosnippet: true,
      news_sitemap_noindex: true,
      schema_type: "NewsArticle",
      og_image: "/media/og.webp",
      og_image_alt: "کاور OG",
    },
    cover_url: "/media/cover.webp",
    cover_alt: "کاور",
    featured: false,
    comments_open: true,
    published_at: "2027-01-01T10:00:00.000Z",
    updated_at: "2027-01-01T12:00:00.000Z",
    categories: [{ id: "c1", name: "مد", slug: "مد", description: "", parent_id: null, is_default: false, count: 1 }],
    tags: [{ id: "t1", name: "زمستان", slug: "زمستان", description: "", parent_id: null, is_default: false, count: 1 }],
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "انتخاب کت مناسب برای هوای سرد زمستان" }] }],
    },
    product_ids: [],
  }

  const meta = buildBlogMetadata(`/blog/${encodeURIComponent(post.slug)}`, post.seo_title, post.seo_description, post, { origin: ORIGIN })
  assert.equal(meta.alternates?.canonical, `${ORIGIN}/blog/${encodeURIComponent(post.slug)}`)
  assert.deepEqual(meta.robots, {
    index: true,
    follow: false,
    nosnippet: true,
    googleBot: {
      index: true,
      follow: false,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": 0,
    },
  })
  assert.equal((meta.other as Record<string, string>)["Googlebot-News"], "noindex")
  assert.deepEqual(meta.keywords, ["کت زمستانی", "زمستان"])

  const graph = buildArticleGraph({ post, path: `/blog/${encodeURIComponent(post.slug)}`, origin: ORIGIN, brandName: "دیجی‌استایل" })
  const article = (graph["@graph"] as Record<string, unknown>[]).find((n) => n["@type"] === "NewsArticle")!
  assert.equal(article.wordCount, blogBodyWordCount(post.body))
  assert.equal(article.copyrightYear, 2027)
  assert.deepEqual(article.author, { "@type": "Person", name: "مریم" })

  const site = buildSiteGraph({
    origin: ORIGIN,
    brandName: "دیجی‌استایل",
    logo: "/logo.svg",
    phoneHref: "tel:02161930300",
    socials: [{ href: "https://instagram.com/example" }, { href: "javascript:bad()" }],
  })
  const org = (site["@graph"] as Record<string, unknown>[]).find((n) => n["@type"] === "Organization")!
  assert.deepEqual(org.sameAs, ["https://instagram.com/example"])
  assert.equal((org.contactPoint as Record<string, unknown>).telephone, "02161930300")

  const crumb = buildBreadcrumbList([{ name: "مجله", path: "/blog" }], `${ORIGIN}/blog`, ORIGIN, "دیجی‌استایل")
  assert.equal((crumb.itemListElement as unknown[]).length, 2)

  const list = buildItemListNode({ url: `${ORIGIN}/products`, name: "محصولات", origin: ORIGIN, items: [{ name: "کت", path: "/products/coat", type: "Product", price: 1000, currency: "irt", available: true }] })!
  assert.equal(list.numberOfItems, 1)

  const collection = buildCollectionGraph({
    path: "/blog",
    title: "مجله",
    crumbs: [{ name: "مجله" }],
    origin: ORIGIN,
    brandName: "دیجی‌استایل",
    items: [{ name: "مقاله نمونه", path: "/blog/sample" }],
  })
  const colList = (collection["@graph"] as Record<string, unknown>[]).find((n) => n["@type"] === "ItemList")!
  assert.deepEqual(colList.itemListElement, [
    { "@type": "ListItem", position: 1, name: "مقاله نمونه", url: `${ORIGIN}/blog/sample` },
  ])
})

test("serializeJsonLd escapes script-breaking characters and buildNewsSitemapXml filters/escapes properly", () => {
  const escaped = serializeJsonLd({ title: "</script><img onerror=1>&\u2028\u2029" })
  assert.ok(!escaped.includes("<"))
  assert.ok(!escaped.includes(">"))
  assert.ok(escaped.includes("\\u003c/script\\u003e"))
  assert.ok(escaped.includes("\\u0026"))

  const now = Date.parse("2027-01-01T12:00:00.000Z")
  const base = {
    excerpt: "",
    author_name: "",
    seo_title: "",
    seo_description: "",
    cover_url: "",
    cover_alt: "",
    featured: false,
    comments_open: true,
    categories: [],
    tags: [],
  }
  const xml = buildNewsSitemapXml({
    origin: ORIGIN,
    publicationName: "دیجی & استایل",
    now,
    posts: [
      { ...base, id: "1", title: "خبر <تازه>", slug: "خبر-تازه", published_at: "2027-01-01T10:00:00.000Z" },
      { ...base, id: "2", title: "قدیمی", slug: "قدیمی", published_at: "2026-12-28T10:00:00.000Z" },
      { ...base, id: "3", title: "noindex", slug: "noindex", published_at: "2027-01-01T11:00:00.000Z", seo: { robots_index: false } },
      { ...base, id: "4", title: "news-excluded", slug: "news-excluded", published_at: "2027-01-01T11:00:00.000Z", seo: { news_sitemap_noindex: true } },
      { ...base, id: "5", title: "external-canonical", slug: "external-canonical", published_at: "2027-01-01T11:00:00.000Z", seo: { canonical_url: "https://other.example/post" } },
    ],
  })
  assert.ok(xml.includes("<news:name>دیجی &amp; استایل</news:name>"))
  assert.ok(xml.includes("<news:title>خبر &lt;تازه&gt;</news:title>"))
  assert.ok(!xml.includes("قدیمی"))
  assert.ok(!xml.includes("noindex"))
  assert.ok(!xml.includes("news-excluded"))
  assert.ok(!xml.includes("external-canonical"))
})
