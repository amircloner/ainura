import type { MetadataRoute } from "next"
import { getSiteOrigin } from "@/lib/seo"

export const dynamic = "force-dynamic"

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin()
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/cart",
          "/checkout",
          "/checkout/",
          "/account",
          "/profile",
          "/profile/",
          "/wishlist",
          "/api/",
        ],
      },
    ],
    sitemap: [`${origin}/sitemap.xml`, `${origin}/news-sitemap.xml`],
    host: origin,
  }
}
