import type { Metadata } from "next"
import { ProductPageView } from "@/components/catalog/product-page-view"
import { getProduct, getStorefrontContent } from "@/lib/medusa"
import { buildProductMetadata, getSiteOrigin } from "@/lib/seo"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const [product, content] = await Promise.all([
    getProduct(slug),
    getStorefrontContent(),
  ])
  return buildProductMetadata(product, {
    origin: getSiteOrigin(),
    brandName: content.global?.brand_name,
  })
}

export default async function DigistyleProductPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  return <ProductPageView handle={slug} />
}
