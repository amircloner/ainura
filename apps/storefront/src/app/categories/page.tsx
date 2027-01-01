import type { Metadata } from "next"
import Link from "next/link"
import {
  categoriesFrom,
  productCategories,
} from "@/components/catalog/catalog"
import { Breadcrumbs, Media } from "@/components/layout/ui"
import { JsonLd } from "@/components/seo/json-ld"
import { toPersian } from "@/lib/format"
import { getCatalog, getCategories, getStorefrontContent } from "@/lib/medusa"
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
    path: "/categories",
    title: "دسته‌بندی محصولات",
    description: `مرور تمام دسته‌بندی‌های پوشاک، کیف و کفش و اکسسوری در فروشگاه ${brandName}.`,
  })
}

export default async function CategoriesIndexPage() {
  const [products, dbCategories, content] = await Promise.all([
    getCatalog(),
    getCategories(),
    getStorefrontContent(),
  ])
  const brandName = resolveBrandName(content.global?.brand_name)

  const allCategories = [
    ...new Map(
      [...categoriesFrom(products), ...dbCategories].map((item) => [
        item.handle,
        item,
      ])
    ).values(),
  ].filter((cat) => cat.handle !== "all")

  const countFor = (handle: string) =>
    products.filter((product) =>
      productCategories(product).some((cat) => cat.handle === handle)
    ).length

  const topLevel = allCategories.filter((cat) => !cat.parent)
  const list = topLevel.length > 0 ? topLevel : allCategories
  const collectionGraph = buildCollectionGraph({
    path: "/categories",
    title: "دسته‌بندی محصولات",
    crumbs: [
      { name: "همه محصولات", path: "/products" },
      { name: "دسته‌بندی‌ها" },
    ],
    origin: getSiteOrigin(),
    brandName,
    items: list.map((category) => ({
      name: category.name,
      path: `/categories/${encodeURIComponent(category.handle)}`,
    })),
  })

  return (
    <main className="store-wrap store-page">
      <JsonLd data={collectionGraph} />
      <Breadcrumbs
        items={[
          { label: "همه محصولات", href: "/products" },
          { label: "دسته‌بندی‌ها" },
        ]}
      />
      <div className="store-catalog-intro">
        <div>
          <p className="store-overline">فروشگاه {brandName}</p>
          <h1>دسته‌بندی محصولات</h1>
        </div>
      </div>
      <div className="store-subcategories-grid">
        {list.map((category) => {
          const children = allCategories.filter(
            (child) => child.parent?.handle === category.handle
          )
          return (
            <div key={category.handle} className="store-subcategory-card">
              <Link
                href={`/categories/${encodeURIComponent(category.handle)}`}
                className="store-subcategory-link"
              >
                <div className="store-subcategory-thumb">
                  {category.thumbnail ? (
                    <Media src={category.thumbnail} alt={category.name} />
                  ) : (
                    <span>{category.name.slice(0, 1)}</span>
                  )}
                </div>
                <div className="store-subcategory-info">
                  <strong>{category.name}</strong>
                  {category.description && (
                    <p className="store-muted">{category.description}</p>
                  )}
                  <small>{toPersian(countFor(category.handle))} کالا</small>
                </div>
              </Link>
              {children.length > 0 && (
                <div className="store-subcategory-children">
                  {children.map((child) => (
                    <Link
                      key={child.handle}
                      href={`/categories/${encodeURIComponent(child.handle)}`}
                    >
                      {child.name} ({toPersian(countFor(child.handle))})
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </main>
  )
}
