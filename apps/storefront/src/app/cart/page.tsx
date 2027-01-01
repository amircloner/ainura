import type { Metadata } from "next"
import { CartPageContents } from "@/components/commerce/cart"
import { NOINDEX_NOFOLLOW } from "@/lib/seo"
import "./cart.css"

export const metadata: Metadata = {
  title: "سبد خرید",
  robots: NOINDEX_NOFOLLOW,
}

export default function CartPage() {
  return (
    <main className="ds-cart-page">
      <CartPageContents />
    </main>
  )
}
