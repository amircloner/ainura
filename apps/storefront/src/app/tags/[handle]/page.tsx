import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { tagsFrom } from "@/components/catalog/catalog"
import { CatalogPage } from "@/components/catalog/catalog-page"
import { JsonLd } from "@/components/seo/json-ld"
import { getCatalog, getStorefrontContent, getTags } from "@/lib/medusa"
import {
  buildCollectionGraph,
  buildPageMetadata,
  canonicalProductPath,
  getSiteOrigin,
  hasCatalogFilters,
  NOINDEX_NOFOLLOW,
  primaryVariant,
  resolveBrandName,
} from "@/lib/seo"

type Props = {
  params: Promise<{ handle: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function decodeHandle(raw: string) {
  try {
    return decodeURIComponent(raw)
  } catch {
    notFound()
  }
}

async function resolveTag(rawHandle: string) {
  const [products, dbTags, content] = await Promise.all([
    getCatalog(),
    getTags(),
    getStorefrontContent(),
  ])
  const handle = decodeHandle(rawHandle)
  const allTags = [
    ...new Map(
      [...tagsFrom(products), ...dbTags].map((tag) => [tag.handle, tag])
    ).values(),
  ]
  const tag = allTags.find(
    (item) => item.handle === handle || item.value === handle || item.id === handle
  )
  return { products, tag, content }
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const [{ handle: rawHandle }, query] = await Promise.all([params, searchParams])
  const { tag, content } = await resolveTag(rawHandle)
  if (!tag) return { title: "برچسب یافت نشد", robots: NOINDEX_NOFOLLOW }
  const brandName = resolveBrandName(content.global?.brand_name)
  return buildPageMetadata({
    origin: getSiteOrigin(),
    brandName,
    path: `/tags/${encodeURIComponent(tag.handle)}`,
    title: `#${tag.value}`,
    description:
      tag.description || `مشاهده و خرید محصولات با برچسب ${tag.value} در ${brandName}.`,
    robots: { index: !hasCatalogFilters(query), follow: true },
  })
}

export default async function TagPage({ params }: Props) {
  const { handle: rawHandle } = await params
  const { products, tag, content } = await resolveTag(rawHandle)
  if (!tag) notFound()

  const matched = products.filter((product) =>
    (product.tags ?? []).some(
      (item) =>
        item.id === tag.id ||
        item.handle === tag.handle ||
        item.value === tag.value
    )
  )

  const crumbs = [
    { label: "همه محصولات", href: "/products" },
    { label: "برچسب‌ها", href: "/tags" },
    { label: `#${tag.value}` },
  ]
  const collectionGraph = buildCollectionGraph({
    path: `/tags/${encodeURIComponent(tag.handle)}`,
    title: `#${tag.value}`,
    description: tag.description,
    crumbs: crumbs.map(({ label, href }) => ({ name: label, path: href })),
    origin: getSiteOrigin(),
    brandName: content.global?.brand_name,
    items: matched.slice(0, 30).map((product) => {
      const offer = primaryVariant(product)
      return {
        name: product.title,
        path: canonicalProductPath(product.handle),
        type: "Product",
        image: product.images[0],
        price: offer?.price,
        currency: product.currency,
        available: offer?.available,
      }
    }),
  })

  return (
    <>
      <JsonLd data={collectionGraph} />
      <CatalogPage
        title={`#${tag.value}`}
        description={tag.description}
        crumbs={crumbs}
        products={matched}
      />
    </>
  )
}
