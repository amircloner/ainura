import type { Metadata } from "next"
import { CatalogPage } from "@/components/catalog/catalog-page"
import { JsonLd } from "@/components/seo/json-ld"
import { getCatalog, getStorefrontContent } from "@/lib/medusa"
import {
  buildCollectionGraph,
  buildPageMetadata,
  canonicalProductPath,
  getSiteOrigin,
  hasCatalogFilters,
  primaryVariant,
} from "@/lib/seo"
import { STOREFRONT_TEMPLATE_BOOTSTRAP } from "@/lib/storefront-bootstrap"

const defaultTitle = STOREFRONT_TEMPLATE_BOOTSTRAP.catalog.heading ?? "همه محصولات"

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [params, content] = await Promise.all([
    searchParams,
    getStorefrontContent(),
  ])
  const heading = content.templates.catalog?.heading?.trim() || defaultTitle
  const description =
    content.templates.catalog?.description?.trim() ||
    "مشاهده و خرید آنلاین تمام محصولات پوشاک، کیف و کفش و اکسسوری با امکان فیلتر بر اساس دسته‌بندی، برند، سایز و رنگ."
  const filtered = hasCatalogFilters(params)
  const query = typeof params.q === "string" ? params.q.trim() : ""

  return buildPageMetadata({
    origin: getSiteOrigin(),
    brandName: content.global?.brand_name,
    path: "/products",
    title: query ? `نتایج جستجو برای «${query}»` : heading,
    description,
    robots: { index: !filtered, follow: true },
  })
}

export default async function ProductsPage() {
  const [products, content] = await Promise.all([
    getCatalog(),
    getStorefrontContent(),
  ])
  const title = content.templates.catalog?.heading?.trim() || defaultTitle
  const collectionGraph = buildCollectionGraph({
    path: "/products",
    title,
    description: content.templates.catalog?.description,
    crumbs: [{ name: title }],
    origin: getSiteOrigin(),
    brandName: content.global?.brand_name,
    items: products.slice(0, 30).map((product) => {
      const offer = primaryVariant(product)
      return {
        name: product.title,
        path: canonicalProductPath(product.handle),
        type: "Product",
        image: product.images[0],
        price: offer?.price,
        currency: product.currency,
        available: offer?.available,
      }
    }),
  })

  return (
    <>
      <JsonLd data={collectionGraph} />
      <CatalogPage title={defaultTitle} editableTitle products={products} />
    </>
  )
}
