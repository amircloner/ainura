import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { StorefrontSectionRenderer } from "@/components/catalog/storefront-section-renderer"
import { Breadcrumbs } from "@/components/layout/ui"
import { JsonLd } from "@/components/seo/json-ld"
import { getStorefrontContent, getStorefrontPage } from "@/lib/medusa"
import {
  absoluteUrl,
  buildBreadcrumbList,
  buildGraph,
  buildPageMetadata,
  buildWebPageNode,
  getSiteOrigin,
  resolveBrandName,
} from "@/lib/seo"

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [page, content] = await Promise.all([
    getStorefrontPage((await params).slug),
    getStorefrontContent(),
  ])
  if (page?.page_type !== "content") notFound()
  return buildPageMetadata({
    origin: getSiteOrigin(),
    brandName: content.global?.brand_name,
    path: `/pages/${encodeURIComponent(page.slug)}`,
    title: page.config?.seo_title ?? page.title,
    description: page.config?.seo_description ?? page.subtitle ?? undefined,
  })
}

export default async function ContentPage({ params }: Props) {
  const [page, content] = await Promise.all([
    getStorefrontPage((await params).slug),
    getStorefrontContent(),
  ])
  if (page?.page_type !== "content") notFound()
  const origin = getSiteOrigin()
  const brandName = resolveBrandName(content.global?.brand_name)
  const url = absoluteUrl(`/pages/${encodeURIComponent(page.slug)}`, origin)
  const breadcrumb = buildBreadcrumbList([{ name: page.title }], url, origin, brandName)
  const webPage = buildWebPageNode({
    url,
    origin,
    title: page.config?.seo_title ?? page.title,
    description: page.config?.seo_description ?? page.subtitle,
    breadcrumbId: breadcrumb["@id"] as string,
  })

  return (
    <main className="store-wrap store-page">
      <JsonLd data={buildGraph(webPage, breadcrumb)} />
      <Breadcrumbs items={[{ label: page.title }]} />
      <header className="store-catalog-intro">
        <div>
          <h1>{page.title}</h1>
          {page.subtitle && <p>{page.subtitle}</p>}
        </div>
      </header>
      <StorefrontSectionRenderer sections={page.sections} />
    </main>
  )
}
