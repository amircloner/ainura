import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { StorefrontSectionRenderer } from "@/components/catalog/storefront-section-renderer"
import { getStorefrontPage } from "@/lib/medusa"

export async function generateMetadata(): Promise<Metadata> {
  const page = await getStorefrontPage("home")
  if (page?.page_type !== "home") notFound()
  return {
    ...(page.config?.seo_title && { title: page.config.seo_title }),
    ...(page.config?.seo_description && { description: page.config.seo_description }),
  }
}

export default async function HomePage() {
  const page = await getStorefrontPage("home")
  if (page?.page_type !== "home") notFound()

  return (
    <main>
      <StorefrontSectionRenderer sections={page.sections} />
    </main>
  )
}
