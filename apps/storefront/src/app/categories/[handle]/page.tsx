import type { Metadata } from "next"
import { notFound } from "next/navigation"
import {
  categoriesFrom,
  categoryTrail,
  productCategories,
} from "@/components/catalog/catalog"
import { CatalogPage } from "@/components/catalog/catalog-page"
import { JsonLd } from "@/components/seo/json-ld"
import { getCatalog, getCategories, getStorefrontContent } from "@/lib/medusa"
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

async function resolveCategory(rawHandle: string) {
  const [products, dbCategories, content] = await Promise.all([
    getCatalog(),
    getCategories(),
    getStorefrontContent(),
  ])
  const handle = decodeHandle(rawHandle)
  const allCategories = [
    ...new Map(
      [...categoriesFrom(products), ...dbCategories].map((item) => [
        item.handle,
        item,
      ])
    ).values(),
  ]
  const category = allCategories.find((item) => item.handle === handle)
  return { handle, products, allCategories, category, content }
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const [{ handle: rawHandle }, query] = await Promise.all([params, searchParams])
  const { handle, category, content } = await resolveCategory(rawHandle)
  if (!category) return { title: "دسته‌بندی یافت نشد", robots: NOINDEX_NOFOLLOW }
  const brandName = resolveBrandName(content.global?.brand_name)
  return buildPageMetadata({
    origin: getSiteOrigin(),
    brandName,
    path: `/categories/${encodeURIComponent(handle)}`,
    title: category.name,
    description:
      category.description ||
      `خرید اینترنتی جدیدترین مدل‌های ${category.name} با ضمانت اصالت کالا در ${brandName}.`,
    image: category.thumbnail,
    imageAlt: category.name,
    robots: { index: !hasCatalogFilters(query), follow: true },
  })
}

export default async function CategoryPage({ params }: Props) {
  const { handle: rawHandle } = await params
  const { handle, products, allCategories, category, content } =
    await resolveCategory(rawHandle)
  if (!category) notFound()

  const matched = products.filter((product) =>
    productCategories(product).some((item) => item.handle === handle)
  )

  const directChildren = allCategories
    .filter((item) => item.parent?.handle === handle)
    .map((sub) => ({
      ...sub,
      count: products.filter((product) =>
        productCategories(product).some((cat) => cat.handle === sub.handle)
      ).length,
    }))

  const displayType = category.display_type ?? "default"
  const showSubcategories =
    displayType === "subcategories" ||
    displayType === "both" ||
    (displayType === "default" && directChildren.length > 0)
  const showProducts =
    displayType === "products" ||
    displayType === "both" ||
    displayType === "default" ||
    directChildren.length === 0

  const crumbs = [
    { label: "همه محصولات", href: "/products" },
    { label: "دسته‌بندی‌ها", href: "/categories" },
    ...categoryTrail(category).map((item) => ({
      label: item.name,
      href:
        item.handle === handle
          ? undefined
          : `/categories/${encodeURIComponent(item.handle)}`,
    })),
  ]

  const collectionGraph = buildCollectionGraph({
    path: `/categories/${encodeURIComponent(handle)}`,
    title: category.name,
    description: category.description,
    image: category.thumbnail,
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
        title={category.name}
        description={category.description}
        image={category.thumbnail}
        crumbs={crumbs}
        products={matched}
        subcategories={showSubcategories ? directChildren : undefined}
        showProducts={showProducts}
      />
    </>
  )
}
