import assert from "node:assert/strict"
import test from "node:test"
import { renderToStaticMarkup } from "react-dom/server"
import type { HttpTypes } from "@medusajs/types"
import {
  blogPath,
  blogQuery,
  blogSlug,
  blogUrl,
  commentReturn,
  pageUrl,
  relatedProducts,
} from "../blog.ts"
import { renderBlogDocument } from "../blog-document.ts"

test("Persian slugs round-trip once through posts, archives, search and login", () => {
  const slug = "مد-زمستانی"
  const encoded = encodeURIComponent(slug)
  assert.equal(blogSlug(slug), slug)
  assert.equal(blogSlug(encoded), slug)
  assert.equal(blogPath(slug), `/blog/${encoded}`)
  assert.equal(blogPath(slug, "tags"), `/blog/tag/${encoded}`)
  const path = blogPath(slug, "categories")
  assert.equal(path, `/blog/category/${encoded}`)
  const query = blogQuery({ q: "  کت & کیف ", page: "2" })
  assert.deepEqual(query, { q: "کت & کیف", page: 2 })
  const url = new URL(pageUrl(path, query), "http://127.0.0.1")
  assert.equal(url.pathname, path)
  assert.equal(url.searchParams.get("q"), query.q)
  assert.equal(url.searchParams.get("page"), "2")
  assert.equal(pageUrl(path, { q: "", page: 1 }), path)
  assert.equal(commentReturn(`/blog/${encoded}#comments`), true)
})

test("rejects invalid paths, login redirects and ambiguous query parameters", () => {
  for (const bad of ["", "..", "%2F", "a%5Cb", "%252F", "%ZZ", "a?b", "x".repeat(181)]) {
    assert.equal(blogSlug(bad), null)
    assert.equal(commentReturn(`/blog/${bad}#comments`), false)
  }
  assert.equal(commentReturn("//example.org/blog/post#comments"), false)
  for (const page of ["0", "-2", "1.5", "1e4", "9999999999999999", ["2", "3"]]) {
    assert.deepEqual(blogQuery({ page, q: ["a", "b"] }), { q: "", page: 1 })
  }
})

test("renders approved structure, marks, image alt and ordered list start", () => {
  const html = renderToStaticMarkup(renderBlogDocument({
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "مد" }] },
      { type: "blockquote", content: [{ type: "paragraph", content: [
        { type: "text", text: "کت", marks: [
          { type: "bold" }, { type: "italic" }, { type: "link", attrs: { href: "/products" } },
        ] },
        { type: "hardBreak" },
      ] }] },
      { type: "orderedList", attrs: { start: 4 }, content: [{ type: "listItem", content: [{ type: "paragraph" }] }] },
      { type: "bulletList", content: [{ type: "listItem" }] },
      { type: "image", attrs: { src: "/coat.webp", alt: "کت" } },
    ],
  }))
  for (const expected of ["<h3>مد</h3>", "<blockquote><p>", "<strong>", "<em>", 'href="/products"', "<br/>", '<ol start="4"><li>', "<ul><li>", 'src="/coat.webp"', 'alt="کت"']) {
    assert.ok(html.includes(expected), expected)
  }
})

test("never renders supplied HTML, unknown tags, unsafe URLs or unsupported images", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,test", "//bad.org", "/\\bad.org", "/\n/bad.org", "https:///bad.org", "https://a@b.org", "http://bad.org"]) {
    assert.equal(blogUrl(url), undefined)
  }
  assert.equal(blogUrl("/bad.svg", true), undefined)
  const src = "https://images.example/file.JPG?width=320"
  assert.equal(blogUrl(src, true), src)
  const html = renderToStaticMarkup(renderBlogDocument({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "<script>", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] },
      { type: "image", attrs: { src: "data:image/svg+xml,bad" } },
      { type: "script" } as unknown as HttpTypes.BlogNode,
    ],
  }))
  assert.equal(html, "<p>&lt;script&gt;</p>")
})

test("related products preserve editorial order, excluding missing or unpriced items", () => {
  const catalog = ["a", "b", "c"].map((id) => ({
    id, handle: id, title: id, description: "", category: { handle: "all", name: "" },
    brand: null, images: [], metadata: {}, created_at: "",
    variants: id === "b" ? [] : [{ id, price: 0, originalPrice: 0, available: true, color: "", size: "" }],
  }))
  assert.deepEqual(relatedProducts(["c", "b", "missing", "a"], catalog), [catalog[2], catalog[0]])
  assert.deepEqual(relatedProducts(["a"], []), [])
})

test("SDK reads stay uncached, promote one post, and distinguish missing from unavailable", async (t) => {
  const origin = "http://127.0.0.1:44173"
  process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL = origin
  process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY = "pk_blog_fixture"
  const slug = "مد-زمستانی"
  const posts = [{ id: "latest" }, { id: "pick", slug }]
  let featured = [posts[1]]
  const requests: URL[] = []
  t.mock.method(globalThis, "fetch", async (input: string | URL, init: RequestInit) => {
    const url = new URL(input)
    requests.push(url)
    assert.equal(url.origin, origin)
    assert.equal(init.cache, "no-store")
    const params = url.searchParams
    if (url.pathname === "/store/blog/posts") {
      const pick = params.get("featured") === "true"
      if (pick) assert.equal(params.get("limit"), "1")
      return Response.json({ posts: pick ? featured : posts, count: 10, limit: 9, offset: 0 })
    }
    if (url.pathname === "/store/blog/categories") {
      assert.equal(params.get("slug"), slug)
      return Response.json({ terms: [{ slug }] })
    }
    if (url.pathname === `/store/blog/posts/${encodeURIComponent(slug)}`) {
      return Response.json({ post: posts[1] })
    }
    if (url.pathname === `/store/blog/posts/${encodeURIComponent(slug)}/comments`) {
      assert.equal(params.get("offset"), "20")
      return Response.json({ comments: [{ body: "نظر", replies: [{ body: "پاسخ" }] }] })
    }
    return Response.json({ message: "error" }, { status: url.pathname.endsWith("/missing") ? 404 : 503 })
  })
  const { getBlogPosts, getBlogPost, getBlogTerm, getBlogComments } = await import("../medusa.ts")
  const first = await getBlogPosts(1, "")
  assert.deepEqual(first.lead, posts[1])
  assert.deepEqual(first.posts, [posts[0]])
  assert.equal(first.count, 10)
  featured = []
  assert.deepEqual((await getBlogPosts(1, "")).lead, posts[0])
  const filtered = await getBlogPosts(2, "کت", "categories", slug)
  assert.equal(filtered.lead, undefined)
  const params = requests.at(-1)!.searchParams
  assert.equal(params.get("category"), slug)
  assert.equal(params.get("q"), "کت")
  assert.equal(params.get("offset"), "9")
  assert.deepEqual(await getBlogTerm("categories", slug), { slug })
  assert.deepEqual(await getBlogPost(slug), posts[1])
  assert.equal((await getBlogComments(slug, 2)).comments[0].replies[0].body, "پاسخ")
  await assert.rejects(getBlogComments("unavailable", 1))
  assert.equal(await getBlogPost("missing"), null)
  await assert.rejects(getBlogPost("unavailable"))
})

test("comments submit plain text only, rejecting blank and oversized bodies", async (t) => {
  process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL = "http://127.0.0.1:44173"
  process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY = "pk_blog_fixture"
  const fetch = t.mock.method(globalThis, "fetch", async (input: string | URL, init: RequestInit) => {
    assert.equal(String(input), "http://127.0.0.1:44173/store/blog/posts/post/comments")
    assert.equal(init.method, "POST")
    assert.deepEqual(JSON.parse(String(init.body)), { body: "نظر من" })
    return Response.json({ status: "pending" })
  })
  const { submitBlogComment } = await import("../medusa.ts")
  await assert.rejects(submitBlogComment("post", "   "))
  await assert.rejects(submitBlogComment("post", "x".repeat(2001)))
  assert.deepEqual(await submitBlogComment("post", "  نظر من  "), { status: "pending" })
  assert.equal(fetch.mock.callCount(), 1)
})

test("SEO metadata uses the configured storefront origin, not request hosts or unsafe covers", async () => {
  const origin = "http://127.0.0.1:44174"
  process.env.STOREFRONT_URL = origin
  const { blogMetadata } = await import("../../app/blog/metadata.ts")
  const path = blogPath("مد")
  const post = { cover_url: "/coat.jpg", cover_alt: "کت", published_at: "2027-01-01T00:00:00Z" }
  const result = blogMetadata(path, "مد", "کت", post)
  assert.equal(result.alternates?.canonical, origin + path)
  assert.equal(result.openGraph?.url, origin + path)
  assert.deepEqual(result.openGraph?.images, [{ url: origin + "/coat.jpg", alt: "کت" }])
  assert.equal(blogMetadata(path, "مد", "کت", { ...post, cover_url: "//bad.org/x.jpg" }).openGraph?.images, undefined)
})
