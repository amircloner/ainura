import { CatalogPage } from "@/components/catalog/catalog-page"
import { getCatalog } from "@/lib/medusa"
import { STOREFRONT_TEMPLATE_BOOTSTRAP } from "@/lib/storefront-bootstrap"

const title = STOREFRONT_TEMPLATE_BOOTSTRAP.catalog.heading ?? "همه محصولات"
export const metadata = { title }

export default async function ProductsPage() {
  return <CatalogPage title={title} editableTitle products={await getCatalog()} />
}
