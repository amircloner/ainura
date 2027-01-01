import type { HttpTypes } from "@medusajs/types"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ProductRail } from "@/components/catalog/product-card"
import { Breadcrumbs } from "@/components/layout/ui"
import { JsonLd } from "@/components/seo/json-ld"
import { blogPath, blogQuery, blogSlug, blogUrl, relatedProducts, type BlogSearch } from "@/lib/blog"
import { renderBlogDocument } from "@/lib/blog-document"
import { getBlogComments, getBlogPost, getCatalog, getStorefrontContent } from "@/lib/medusa"
import { formatPersianDate } from "@/lib/profile"
import { buildArticleGraph, buildBlogMetadata, getSiteOrigin } from "@/lib/seo"
import { Byline, Pagination } from "../shared"
import { CommentForm } from "./comment-form"
import styles from "../blog.module.css"

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<BlogSearch> }

async function article(params: Props["params"]) {
  const slug = blogSlug((await params).slug)
  if (!slug) notFound()
  const post = await getBlogPost(slug)
  if (!post) notFound()
  return post
}

export async function generateMetadata({ params }: Props) {
  const [post, content] = await Promise.all([
    article(params),
    getStorefrontContent(),
  ])
  return buildBlogMetadata(
    blogPath(post.slug),
    post.seo_title || post.title,
    post.seo_description || post.excerpt || post.title,
    post,
    { brandName: content.global?.brand_name }
  )
}

function Terms({ kind, terms }: { kind: HttpTypes.BlogTermKind; terms: HttpTypes.BlogTerm[] }) {
  if (!terms.length) return null
  const label = kind === "categories" ? "دسته‌ها" : "برچسب‌ها"
  return (
    <nav aria-label={label} className="flex flex-wrap gap-x-4 gap-y-2 text-sm leading-8">
      <strong>{label}:</strong>
      {terms.map((term) => (
        <Link key={term.id} href={blogPath(term.slug, kind)} className="underline underline-offset-4 hover:text-(--store-accent)">
          {term.name}
        </Link>
      ))}
    </nav>
  )
}

function Comments({ comments }: { comments: HttpTypes.StoreBlogComment[] }) {
  return (
    <ol className="divide-y divide-(--store-line)">
      {comments.map((comment) => (
        <li key={comment.id} className="py-5">
          <div className="flex flex-wrap items-baseline gap-x-4">
            <strong><bdi>{comment.author_name}</bdi></strong>
            <time className="text-sm text-(--ds-grey-700)" dateTime={comment.created_at}>{formatPersianDate(comment.created_at)}</time>
          </div>
          <p className="mt-2 leading-8 whitespace-pre-wrap">{comment.body}</p>
          {comment.replies.length > 0 && (
            <div className="mt-4 border-s-2 border-(--store-accent) bg-(--ds-neutral-50) px-5">
              <Comments comments={comment.replies} />
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

export default async function ArticlePage({ params, searchParams }: Props) {
  const post = await article(params)
  const path = blogPath(post.slug)
  const cover = blogUrl(post.cover_url, true)
  const { page } = blogQuery(await searchParams)
  const [thread, catalog, content] = await Promise.all([
    getBlogComments(post.slug, page).catch(() => null),
    post.product_ids.length ? getCatalog() : [],
    getStorefrontContent(),
  ])
  const products = relatedProducts(post.product_ids, catalog)
  const articleGraph = buildArticleGraph({
    post,
    path,
    origin: getSiteOrigin(),
    brandName: content.global?.brand_name,
  })

  return (
    <main className="store-wrap store-page wrap-anywhere">
      <JsonLd data={articleGraph} />
      <Breadcrumbs items={[{ label: "مجله", href: "/blog" }, { label: post.title }]} />
      <article>
        <header className="mx-auto grid max-w-3xl gap-4 py-6">
          <Terms kind="categories" terms={post.categories} />
          <h1 className="text-3xl leading-relaxed font-extrabold sm:text-4xl">{post.title}</h1>
          <Byline post={post} />
          {post.excerpt && <p className="text-lg leading-9">{post.excerpt}</p>}
        </header>
        {cover && <img className="mx-auto max-h-[75vh] w-full max-w-5xl object-contain" src={cover} alt={post.cover_alt} />}
        <div className="mx-auto mb-10 max-w-3xl">
          <div className={styles.body}>{renderBlogDocument(post.body)}</div>
          <Terms kind="tags" terms={post.tags} />
        </div>
      </article>
      {!!products.length && <ProductRail title="محصولات مرتبط" products={products} />}
      <section id="comments" aria-labelledby="comments-title" className="mx-auto mt-10 max-w-3xl scroll-mt-28 border-t border-(--store-line) pt-6">
        <h2 id="comments-title" className="mb-5 text-2xl font-bold">دیدگاه‌ها</h2>
        {post.comments_open ? <CommentForm key={post.id} slug={post.slug} /> : <p>ارسال دیدگاه برای این نوشته بسته است.</p>}
        {thread ? (
          <>
            {thread.comments.length ? <Comments comments={thread.comments} /> : <p className="my-6">در این صفحه دیدگاهی منتشر نشده است.</p>}
            <Pagination path={path} page={page} count={thread.count} limit={thread.limit} comments />
          </>
        ) : (
          <form action={`${path}#comments`} method="get" className="mt-6">
            <p role="alert">دریافت دیدگاه‌ها ممکن نشد.</p>
            <input type="hidden" name="page" value={page} />
            <button type="submit" className="store-button store-outline">تلاش دوباره</button>
          </form>
        )}
      </section>
    </main>
  )
}
