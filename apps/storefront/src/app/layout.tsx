import type { Metadata } from "next"
import { connection } from "next/server"
import type { ReactNode } from "react"
import { Footer } from "@/components/layout/footer"
import { Header } from "@/components/layout/header"
import { CartDrawer, CommerceNotice } from "@/components/commerce/cart"
import { JsonLd } from "@/components/seo/json-ld"
import { CommerceProvider } from "@/lib/commerce"
import {
  getBrands,
  getCatalog,
  getStorefrontColors,
  getStorefrontContent,
} from "@/lib/medusa"
import {
  buildRobotsMeta,
  buildSiteGraph,
  DEFAULT_SITE_DESCRIPTION,
  getSiteOrigin,
  resolveBrandName,
  safeImageUrl,
} from "@/lib/seo"
import "./globals.css"
import "./commerce.css"
import "./digistyle.css"
import "./pdp-header.css"

export async function generateMetadata(): Promise<Metadata> {
  const origin = getSiteOrigin()
  const content = await getStorefrontContent()
  const brandName = resolveBrandName(content.global?.brand_name)
  const description = content.global?.footer?.about?.trim() || DEFAULT_SITE_DESCRIPTION
  const logo = safeImageUrl(content.global?.logo, origin, { allowSvg: true })

  return {
    metadataBase: new URL(origin),
    title: {
      default: `فروشگاه اینترنتی مد و لباس ${brandName}`,
      template: `%s | ${brandName}`,
    },
    description,
    robots: buildRobotsMeta({ index: true, follow: true }),
    openGraph: {
      type: "website",
      siteName: brandName,
      locale: "fa_IR",
      title: `فروشگاه اینترنتی مد و لباس ${brandName}`,
      description,
      ...(logo ? { images: [{ url: logo, alt: brandName }] } : {}),
    },
    twitter: {
      card: logo ? "summary_large_image" : "summary",
      title: `فروشگاه اینترنتی مد و لباس ${brandName}`,
      description,
    },
  }
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode
}) {
  await connection()
  const [products, brands, colorMap, storefrontContent] = await Promise.all([
    getCatalog(),
    getBrands(),
    getStorefrontColors(),
    getStorefrontContent(),
  ])
  const siteGraph = buildSiteGraph({
    origin: getSiteOrigin(),
    brandName: storefrontContent.global?.brand_name,
    logo: storefrontContent.global?.logo,
    description: storefrontContent.global?.footer?.about ?? DEFAULT_SITE_DESCRIPTION,
    phoneHref: storefrontContent.global?.footer?.phone?.href,
    socials: storefrontContent.global?.footer?.socials,
  })
  return (
    <html
      lang="fa"
      dir="rtl"
      data-dds-style="sharp"
      data-dds-theme="fashion"
      data-dds-mode="light"
    >
      <body>
        <JsonLd data={siteGraph} />
        <CommerceProvider
          catalog={products}
          colorMap={colorMap}
          storefrontContent={storefrontContent}
          contentTime={Date.now()}
        >
          <Header products={products} brands={brands} />
          {children}
          <Footer />
          <CartDrawer />
          <CommerceNotice />
        </CommerceProvider>
      </body>
    </html>
  )
}
