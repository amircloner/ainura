import type { HttpTypes } from "@medusajs/types"
import Link from "next/link"
import { pageUrl } from "@/lib/blog"
import { formatPersianDate } from "@/lib/profile"

export function Byline({ post }: { post: HttpTypes.StoreBlogPostSummary }) {
  return (
    <p className="flex flex-wrap gap-x-4 text-sm text-(--ds-grey-700)">
      {post.author_name && <bdi>{post.author_name}</bdi>}
      <time dateTime={post.published_at}>{formatPersianDate(post.published_at)}</time>
    </p>
  )
}

export function Pagination({ path, q = "", page, count, limit, comments }: {
  path: string
  q?: string
  page: number
  count: number
  limit: number
  comments?: boolean
}) {
  const pages = Math.ceil(count / limit)
  if (page === 1 && pages <= 1) return null
  const href = (page: number) => pageUrl(path, { q, page }) + (comments ? "#comments" : "")
  return (
    <nav className="my-8 flex flex-wrap items-center justify-center gap-4 text-sm" aria-label={comments ? "صفحه‌های دیدگاه‌ها" : "صفحه‌های مجله"}>
      {page > 1 && <Link className="store-button store-outline" rel="prev" href={href(Math.max(1, Math.min(page - 1, pages)))}>قبلی</Link>}
      {page <= pages && <span aria-current="page">صفحهٔ {page.toLocaleString("fa-IR")} از {pages.toLocaleString("fa-IR")}</span>}
      {page < pages && <Link className="store-button store-outline" rel="next" href={href(page + 1)}>بعدی</Link>}
    </nav>
  )
}
