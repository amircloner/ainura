"use client"

import Link from "next/link"
import { WishlistLine } from "@/components/commerce/wishlist-line"
import { EditorialLinks } from "@/components/layout/ui"
import { useCommerce, useStorefrontTemplate } from "@/lib/commerce"

export default function WishlistPage() {
  const { ready, wishlist } = useCommerce()
  const copy = useStorefrontTemplate("wishlist")
  return (
    <main className="commerce-page">
      <h1>{copy.heading}</h1>
      {copy.description && <p>{copy.description}</p>}
      {!ready ? (
        <p>در حال بارگذاری…</p>
      ) : wishlist.length ? (
        <div className="commerce-stack">
          {wishlist.map((product) => (
            <WishlistLine key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="commerce-panel">
          {copy.empty_image && <img src={copy.empty_image} alt="" width={120} height={120} />}
          {copy.empty_title && <h2>{copy.empty_title}</h2>}
          {copy.empty_description && <p>{copy.empty_description}</p>}
          <Link href="/products">مرور محصولات</Link>
        </div>
      )}
      <EditorialLinks links={copy.help_links} />
    </main>
  )
}
