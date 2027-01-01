import { getRecentBlogPostsForNewsSitemap, getStorefrontContent } from "@/lib/medusa"
import {
  buildNewsSitemapXml,
  getSiteOrigin,
  NEWS_MAX_AGE_MS,
  resolveBrandName,
} from "@/lib/seo"

export const dynamic = "force-dynamic"

export async function GET() {
  const [posts, content] = await Promise.all([
    getRecentBlogPostsForNewsSitemap(NEWS_MAX_AGE_MS),
    getStorefrontContent(),
  ])
  const xml = buildNewsSitemapXml({
    posts,
    origin: getSiteOrigin(),
    publicationName: resolveBrandName(content.global?.brand_name),
  })
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
    },
  })
}
