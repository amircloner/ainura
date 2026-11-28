import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { StorefrontSectionRenderer } from "@/components/catalog/storefront-section-renderer"
import { Breadcrumbs } from "@/components/layout/ui"
import { getStorefrontPage } from "@/lib/medusa"

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await getStorefrontPage((await params).slug)
  if (page?.page_type !== "content") notFound()
  return {
    title: page.config?.seo_title ?? page.title,
    description: page.config?.seo_description ?? page.subtitle ?? undefined,
  }
}

export default async function ContentPage({ params }: Props) {
  const page = await getStorefrontPage((await params).slug)
  if (page?.page_type !== "content") notFound()

  return (
    <main className="store-wrap store-page">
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
