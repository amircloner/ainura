import type { Metadata } from "next"
import Link from "next/link"
import { tagsFrom } from "@/components/catalog/catalog"
import { Breadcrumbs } from "@/components/layout/ui"
import { JsonLd } from "@/components/seo/json-ld"
import { toPersian } from "@/lib/format"
import { getCatalog, getStorefrontContent, getTags } from "@/lib/medusa"
import {
  buildCollectionGraph,
  buildPageMetadata,
  getSiteOrigin,
  resolveBrandName,
} from "@/lib/seo"

export async function generateMetadata(): Promise<Metadata> {
  const content = await getStorefrontContent()
  const brandName = resolveBrandName(content.global?.brand_name)
  return buildPageMetadata({
    origin: getSiteOrigin(),
    brandName,
    path: "/tags",
    title: "برچسب‌های محصولات",
    description: `مرور محصولات بر اساس برچسب‌ها و استایل‌های محبوب در ${brandName}.`,
  })
}

export default async function TagsIndexPage() {
  const [products, dbTags, content] = await Promise.all([
    getCatalog(),
    getTags(),
    getStorefrontContent(),
  ])
  const brandName = resolveBrandName(content.global?.brand_name)

  const allTags = [
    ...new Map(
      [...tagsFrom(products), ...dbTags].map((tag) => [tag.handle, tag])
    ).values(),
  ].sort((a, b) => a.value.localeCompare(b.value, "fa"))

  const countFor = (handle: string, value: string) =>
    products.filter((product) =>
      (product.tags ?? []).some(
        (item) => item.handle === handle || item.value === value
      )
    ).length

  const collectionGraph = buildCollectionGraph({
    path: "/tags",
    title: "برچسب‌های محصولات",
    crumbs: [
      { name: "همه محصولات", path: "/products" },
      { name: "برچسب‌ها" },
    ],
    origin: getSiteOrigin(),
    brandName,
    items: allTags.map((tag) => ({
      name: `#${tag.value}`,
      path: `/tags/${encodeURIComponent(tag.handle)}`,
    })),
  })

  return (
    <main className="store-wrap store-page">
      <JsonLd data={collectionGraph} />
      <Breadcrumbs
        items={[
          { label: "همه محصولات", href: "/products" },
          { label: "برچسب‌ها" },
        ]}
      />
      <div className="store-catalog-intro">
        <div>
          <p className="store-overline">فروشگاه {brandName}</p>
          <h1>برچسب‌های محصولات</h1>
        </div>
      </div>
      {allTags.length > 0 ? (
        <div className="store-tag-cloud">
          {allTags.map((tag) => (
            <Link
              key={tag.id}
              href={`/tags/${encodeURIComponent(tag.handle)}`}
              className="store-tag-pill"
              title={tag.description || tag.value}
            >
              <span>#{tag.value}</span>
              <small>({toPersian(countFor(tag.handle, tag.value))})</small>
            </Link>
          ))}
        </div>
      ) : (
        <p className="store-muted">هنوز برچسبی ثبت نشده است.</p>
      )}
    </main>
  )
}
