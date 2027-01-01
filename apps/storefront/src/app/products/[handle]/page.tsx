import type { Metadata } from "next"
import { ProductPageView } from "@/components/catalog/product-page-view"
import { getProduct, getStorefrontContent } from "@/lib/medusa"
import { buildProductMetadata, getSiteOrigin } from "@/lib/seo"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>
}): Promise<Metadata> {
  const { handle } = await params
  const [product, content] = await Promise.all([
    getProduct(handle),
    getStorefrontContent(),
  ])
  return buildProductMetadata(product, {
    origin: getSiteOrigin(),
    brandName: content.global?.brand_name,
  })
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ handle: string }>
}) {
  const { handle } = await params
  return <ProductPageView handle={handle} />
}
