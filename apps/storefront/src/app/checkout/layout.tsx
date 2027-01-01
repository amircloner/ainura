import type { Metadata } from "next"
import type { ReactNode } from "react"
import { NOINDEX_NOFOLLOW } from "@/lib/seo"

export const metadata: Metadata = {
  title: "تکمیل خرید",
  robots: NOINDEX_NOFOLLOW,
}

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return children
}
