import type { HttpTypes } from "@medusajs/types"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Breadcrumbs } from "@/components/layout/ui"
import { JsonLd } from "@/components/seo/json-ld"
import { blogPath, blogQuery, blogSlug, blogUrl, pageUrl, type BlogSearch } from "@/lib/blog"
import { getBlogPosts, getBlogTerm, getStorefrontContent } from "@/lib/medusa"
import {
  buildBlogMetadata,
  buildCollectionGraph,
  getSiteOrigin,
} from "@/lib/seo"
import { Byline, Pagination } from "./shared"
import styles from "./blog.module.css"

export type IndexProps = { searchParams: Promise<BlogSearch> }
export type TermProps = IndexProps & { params: Promise<{ slug: string }> }
type ArchiveProps = IndexProps & ({ kind?: never } | (TermProps & { kind: HttpTypes.BlogTermKind }))

async function archiveInfo(props: ArchiveProps) {
  const query = blogQuery(await props.searchParams)
  if (!props.kind) return { query, title: "مجله", path: "/blog" }
  const slug = blogSlug((await props.params).slug)
  if (!slug) notFound()
  const term = await getBlogTerm(props.kind, slug)
  if (!term) notFound()
  const title = `${props.kind === "categories" ? "دسته" : "برچسب"}: ${term.name}`
  return { query, title, path: blogPath(term.slug, props.kind), term }
}

export async function archiveMetadata(props: ArchiveProps) {
  const [{ query, title, path, term }, content] = await Promise.all([
    archiveInfo(props),
    getStorefrontContent(),
  ])
  return buildBlogMetadata(
    query.q ? path : pageUrl(path, query),
    query.q ? `جستجوی «${query.q}» در ${title}` : title,
    term?.description || `تازه‌ترین نوشته‌های ${title} دربارهٔ مد، پوشاک و استایل`,
    undefined,
    { brandName: content.global?.brand_name, noindex: Boolean(query.q) }
  )
}

function Story({ post, lead }: { post: HttpTypes.StoreBlogPostSummary; lead?: boolean }) {
  const cover = blogUrl(post.cover_url, true)
  return (
    <article>
      <Link href={blogPath(post.slug)} className={lead ? styles.lead : styles.story}>
        {cover && <img src={cover} alt={post.cover_alt} loading={lead ? "eager" : "lazy"} />}
        <div className="grid content-center gap-3">
          {lead && <span className="text-sm font-bold text-(--store-accent)">{post.featured ? "انتخاب سردبیر" : "تازه‌ترین نوشته"}</span>}
          <h2 className="font-extrabold">{post.title}</h2>
          <Byline post={post} />
          {post.excerpt && <p className="line-clamp-3 leading-8">{post.excerpt}</p>}
          {lead && <span className="mt-2 font-bold underline underline-offset-8">خواندن مطلب</span>}
        </div>
      </Link>
    </article>
  )
}

export async function BlogArchive(props: ArchiveProps) {
  const [{ query, title, path, term }, content] = await Promise.all([
    archiveInfo(props),
    getStorefrontContent(),
  ])
  const { q, page } = query
  const { lead, posts, count, limit } = await getBlogPosts(page, q, props.kind, term?.slug)
  const visiblePosts = [...(lead ? [lead] : []), ...posts]
  const collectionGraph = buildCollectionGraph({
    path: query.q ? path : pageUrl(path, query),
    title,
    description:
      term?.description || `تازه‌ترین نوشته‌های ${title} دربارهٔ مد، پوشاک و استایل`,
    crumbs: term ? [{ name: "مجله", path: "/blog" }, { name: title }] : [{ name: title }],
    origin: getSiteOrigin(),
    brandName: content.global?.brand_name,
    items: visiblePosts.map((post) => ({
      name: post.title,
      path: blogPath(post.slug),
    })),
  })
  return (
    <main className="store-wrap store-page wrap-anywhere">
      <JsonLd data={collectionGraph} />
      <Breadcrumbs items={term ? [{ label: "مجله", href: "/blog" }, { label: title }] : [{ label: title }]} />
      <header className="mb-6 flex flex-wrap items-center justify-between gap-5 border-b border-(--store-ink) pb-5">
        <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
        <form className="store-search-form" role="search" action={path} method="get">
          <input type="search" name="q" maxLength={240} defaultValue={q} aria-label="جستجو در مجله" placeholder="جستجو در مجله" />
          <button type="submit" className="store-button">جستجو</button>
        </form>
      </header>
      {term?.description && <p className="mb-6 leading-8">{term.description}</p>}
      {q && (
        <p className="mb-6" role="status">
          {count.toLocaleString("fa-IR")} نوشته برای «<bdi>{q}</bdi>»
          <Link href={path} className="ms-4 underline">پاک کردن جستجو</Link>
        </p>
      )}
      {lead && <Story post={lead} lead />}
      {posts.length > 0 ? (
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => <Story key={post.id} post={post} />)}
        </div>
      ) : !lead && (
        <p className="store-empty" role="status">{q ? "نوشته‌ای با این عبارت پیدا نشد." : "در این صفحه نوشته‌ای منتشر نشده است."}</p>
      )}
      <Pagination path={path} q={q} page={page} count={count} limit={limit} />
    </main>
  )
}
