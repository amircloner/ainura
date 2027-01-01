import { notFound } from "next/navigation"
import { categoryTrail, productCategories } from "@/components/catalog/catalog"
import { ProductRail } from "@/components/catalog/product-card"
import { ProductDetail } from "@/components/catalog/product-detail"
import { Reviews } from "@/components/catalog/reviews"
import { Breadcrumbs, EditorialLinks } from "@/components/layout/ui"
import { JsonLd } from "@/components/seo/json-ld"
import { getCatalog, getProduct, getReviews, getStorefrontContent } from "@/lib/medusa"
import { buildProductGraph, getSiteOrigin, resolveBrandName } from "@/lib/seo"
import { STOREFRONT_TEMPLATE_BOOTSTRAP } from "@/lib/storefront-bootstrap"

export async function ProductPageView({ handle }: { handle: string }) {
  const product = await getProduct(handle)
  if (!product) notFound()

  const [{ reviews, stats }, products, { global, templates }] = await Promise.all([
    getReviews(product.id),
    getCatalog(),
    getStorefrontContent(),
  ])
  const copy = { ...STOREFRONT_TEMPLATE_BOOTSTRAP.product, ...templates.product }
  const brandName = resolveBrandName(global?.brand_name)

  const byId = new Map(products.map((item) => [item.id, item]))
  const explicitRecs = (product.metadata.recommended_product_ids ?? [])
    .map((id) => byId.get(id))
    .filter((item): item is NonNullable<typeof item> =>
      Boolean(item && item.id !== product.id)
    )

  const productCategoryHandles = new Set(
    productCategories(product).map((item) => item.handle)
  )
  const productTagHandles = new Set(
    (product.tags ?? []).map((tag) => tag.handle)
  )

  const fallbackRelated = products
    .filter(
      (item) =>
        item.id !== product.id &&
        (productCategories(item).some((cat) =>
          productCategoryHandles.has(cat.handle)
        ) ||
          (item.tags ?? []).some((tag) => productTagHandles.has(tag.handle)) ||
          (product.brand && item.brand?.id === product.brand.id))
    )
    .slice(0, 12)

  const related = [
    ...new Map(
      [...explicitRecs, ...fallbackRelated].map((item) => [item.id, item])
    ).values(),
  ].slice(0, 12)

  const crumbs = categoryTrail(product.category).map((category) => ({
    label: category.name,
    href: `/categories/${encodeURIComponent(category.handle)}`,
  }))
  const productGraph = buildProductGraph({
    product,
    reviews,
    stats,
    crumbs: crumbs.map(({ label, href }) => ({ name: label, path: href })),
    origin: getSiteOrigin(),
    brandName,
  })

  return (
    <main className="ds-product-page">
      <JsonLd data={productGraph} />
      <div className="ds-pdp-wrap">
        <Breadcrumbs items={crumbs} homeLabel={brandName} />
        <ProductDetail key={product.id} product={product} stats={stats} />
        {copy.description && <p className="ds-editorial-section">{copy.description}</p>}
        <EditorialLinks links={copy.help_links} />
      </div>

      {related.length > 0 && (
        <section id="related" aria-label={copy.heading}>
          <ProductRail title={copy.heading ?? ""} products={related} />
        </section>
      )}
      {!related.length && (copy.empty_title || copy.empty_description || copy.empty_image) && (
        <section className="ds-pdp-wrap ds-editorial-section">
          {copy.empty_image && <img src={copy.empty_image} alt="" width={120} height={120} />}
          {copy.empty_title && <h2>{copy.empty_title}</h2>}
          {copy.empty_description && <p>{copy.empty_description}</p>}
        </section>
      )}
      <div className="ds-pdp-wrap">
        <section className="ds-pdp-section" id="reviews">
          <h2>{stats.average_rating > 0 ? "امتیاز و دیدگاه کاربران" : "دیدگاه‌ها"}</h2>
          <Reviews
            key={product.id}
            productId={product.id}
            productHandle={product.handle}
            productTitle={product.title}
            productImage={product.images[0]}
            demo={product.demo}
            reviews={reviews}
            stats={stats}
          />
        </section>
      </div>
    </main>
  )
}
