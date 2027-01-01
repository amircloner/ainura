import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { CatalogPage } from "@/components/catalog/catalog-page"
import { JsonLd } from "@/components/seo/json-ld"
import { getBrands, getCatalog, getStorefrontContent } from "@/lib/medusa"
import {
  buildCollectionGraph,
  buildPageMetadata,
  canonicalProductPath,
  getSiteOrigin,
  hasCatalogFilters,
  NOINDEX_NOFOLLOW,
  primaryVariant,
  resolveBrandName,
} from "@/lib/seo"

type Props = {
  params: Promise<{ handle: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function decodeHandle(raw: string) {
  try {
    return decodeURIComponent(raw)
  } catch {
    notFound()
  }
}

async function resolveBrand(rawHandle: string) {
  const [brands, products, content] = await Promise.all([
    getBrands(),
    getCatalog(),
    getStorefrontContent(),
  ])
  const handle = decodeHandle(rawHandle).toLowerCase()
  const brand =
    brands.find((item) => item.handle.toLowerCase() === handle) ??
    products.find((product) => product.brand?.handle.toLowerCase() === handle)
      ?.brand
  return { brands, products, brand, content }
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const [{ handle: rawHandle }, query] = await Promise.all([params, searchParams])
  const { brand, content } = await resolveBrand(rawHandle)
  if (!brand) return { title: "برند یافت نشد", robots: NOINDEX_NOFOLLOW }
  const brandName = resolveBrandName(content.global?.brand_name)
  return buildPageMetadata({
    origin: getSiteOrigin(),
    brandName,
    path: `/brands/${encodeURIComponent(brand.handle)}`,
    title: `برند ${brand.name}`,
    description:
      brand.description ||
      `خرید اینترنتی محصولات اصل برند ${brand.name} در فروشگاه ${brandName}.`,
    image: brand.banner_url ?? brand.logo_url,
    imageAlt: brand.name,
    robots: { index: !hasCatalogFilters(query), follow: true },
  })
}

export default async function BrandPage({ params }: Props) {
  const { handle: rawHandle } = await params
  const { products, brand, content } = await resolveBrand(rawHandle)

  if (!brand) notFound()

  const matched = products.filter(
    (product) =>
      product.brand?.handle.toLowerCase() === brand.handle.toLowerCase()
  )
  const collectionGraph = buildCollectionGraph({
    path: `/brands/${encodeURIComponent(brand.handle)}`,
    title: `برند ${brand.name}`,
    description: brand.description,
    image: brand.banner_url ?? brand.logo_url,
    crumbs: [{ name: "همه محصولات", path: "/products" }, { name: brand.name }],
    origin: getSiteOrigin(),
    brandName: content.global?.brand_name,
    items: matched.slice(0, 30).map((product) => {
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
      <CatalogPage
        title={brand.name}
        description={brand.description ?? undefined}
        image={brand.banner_url ?? brand.logo_url}
        crumbs={[
          { label: "همه محصولات", href: "/products" },
          { label: brand.name },
        ]}
        products={matched}
      />
    </>
  )
}
