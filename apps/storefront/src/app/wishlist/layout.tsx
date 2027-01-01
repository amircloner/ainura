import type { Metadata } from "next"
import type { ReactNode } from "react"
import { NOINDEX_NOFOLLOW } from "@/lib/seo"

export const metadata: Metadata = {
  title: "لیست علاقه‌مندی‌ها",
  robots: NOINDEX_NOFOLLOW,
}

export default function WishlistLayout({ children }: { children: ReactNode }) {
  return children
}
