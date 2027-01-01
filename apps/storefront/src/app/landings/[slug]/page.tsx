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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const [page, content] = await Promise.all([
    getStorefrontPage(slug),
    getStorefrontContent(),
  ])
  if (page?.page_type !== "landing") notFound()
  const brandName = resolveBrandName(content.global?.brand_name)
  return buildPageMetadata({
    origin: getSiteOrigin(),
    brandName,
    path: `/landings/${encodeURIComponent(page.slug)}`,
    title: page.config?.seo_title ?? page.title,
    description:
      page.config?.seo_description ??
      page.subtitle ??
      `${page.title} در فروشگاه اینترنتی ${brandName}`,
  })
}

export default async function LandingPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const [page, content] = await Promise.all([
    getStorefrontPage(slug),
    getStorefrontContent(),
  ])
  if (page?.page_type !== "landing") notFound()
  const origin = getSiteOrigin()
  const brandName = resolveBrandName(content.global?.brand_name)
  const url = absoluteUrl(`/landings/${encodeURIComponent(page.slug)}`, origin)
  const breadcrumb = buildBreadcrumbList([{ name: page.title }], url, origin, brandName)
  const webPage = buildWebPageNode({
    url,
    origin,
    type: "CollectionPage",
    title: page.config?.seo_title ?? page.title,
    description: page.config?.seo_description ?? page.subtitle,
    breadcrumbId: breadcrumb["@id"] as string,
  })

  const anchorSections = page.sections.filter(
    (s) =>
      ((s.type === "simple_carousel" || s.type === "amazing_carousel")
        ? !!s.products?.length
        : s.type === "tab_carousel" && s.tabs?.some((tab) => tab.products.length)) &&
      s.title
  )

  return (
    <main>
      <JsonLd data={buildGraph(webPage, breadcrumb)} />
      <div className="ds-landing-hero">
        <Breadcrumbs items={[{ label: page.title }]} />
        <div className="ds-landing-head">
          <div>
            <h1>{page.title}</h1>
            {page.subtitle && <p>{page.subtitle}</p>}
          </div>
        </div>
        {anchorSections.length > 1 && (
          <nav className="ds-landing-pills" aria-label={`بخش‌های ${page.title}`}>
            {anchorSections.map((section) => (
              <a
                key={section.id}
                href={`#section-${section.id}`}
                className="ds-landing-pill"
              >
                {section.title}
              </a>
            ))}
          </nav>
        )}
      </div>

      <div style={{ paddingTop: 20 }}>
        <StorefrontSectionRenderer sections={page.sections} />
      </div>
    </main>
  )
}
