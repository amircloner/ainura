import { CartPageContents } from "@/components/commerce/cart"
import "./cart.css"

export const metadata = { title: "سبد خرید" }

export default function CartPage() {
  return (
    <main className="ds-cart-page">
      <CartPageContents />
    </main>
  )
}
