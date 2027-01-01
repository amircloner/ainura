import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { StorefrontSectionRenderer } from "@/components/catalog/storefront-section-renderer"
import { JsonLd } from "@/components/seo/json-ld"
import { getStorefrontContent, getStorefrontPage } from "@/lib/medusa"
import {
  absoluteUrl,
  buildGraph,
  buildPageMetadata,
  buildWebPageNode,
  DEFAULT_SITE_DESCRIPTION,
  getSiteOrigin,
  resolveBrandName,
} from "@/lib/seo"

export async function generateMetadata(): Promise<Metadata> {
  const [page, content] = await Promise.all([
    getStorefrontPage("home"),
    getStorefrontContent(),
  ])
  if (page?.page_type !== "home") notFound()
  const brandName = resolveBrandName(content.global?.brand_name)
  const title = page.config?.seo_title?.trim() || `فروشگاه اینترنتی مد و لباس ${brandName}`
  const description =
    page.config?.seo_description?.trim() ||
    content.global?.footer?.about?.trim() ||
    DEFAULT_SITE_DESCRIPTION

  return buildPageMetadata({
    origin: getSiteOrigin(),
    brandName,
    path: "/",
    title,
    absoluteTitle: true,
    description,
    image: content.global?.logo,
    imageAlt: brandName,
    allowSvgImage: true,
  })
}

export default async function HomePage() {
  const [page, content] = await Promise.all([
    getStorefrontPage("home"),
    getStorefrontContent(),
  ])
  if (page?.page_type !== "home") notFound()
  const origin = getSiteOrigin()
  const brandName = resolveBrandName(content.global?.brand_name)
  const url = absoluteUrl("/", origin)
  const title = page.config?.seo_title?.trim() || `فروشگاه اینترنتی مد و لباس ${brandName}`
  const description =
    page.config?.seo_description?.trim() ||
    content.global?.footer?.about?.trim() ||
    DEFAULT_SITE_DESCRIPTION
  const graph = buildGraph(
    buildWebPageNode({
      url,
      origin,
      title,
      description,
      primaryImageUrl: content.global?.logo,
      allowSvgImage: true,
    })
  )

  return (
    <main>
      <JsonLd data={graph} />
      <StorefrontSectionRenderer sections={page.sections} />
    </main>
  )
}
