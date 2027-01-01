import type { HttpTypes } from "@medusajs/types"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import Medusa from "../index.js"

const baseUrl = "https://example.com"
const sdk = new Medusa({ baseUrl, publishableKey: "pk_blog" })
const server = setupServer(http.all("*", () => HttpResponse.error()))
const headers = { "x-request-id": "blog" }
const slug = "مجله-بهار"
const page = { limit: 5, offset: 0, count: 0 }
const body: HttpTypes.BlogDocument = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Spring", marks: [{ type: "bold" }] }],
    },
  ],
}

describe("blog", () => {
  beforeAll(() => server.listen())
  beforeEach(() => {
    jest.spyOn(globalThis, "fetch")
  })
  afterEach(() => {
    jest.restoreAllMocks()
    server.resetHandlers()
  })
  afterAll(() => server.close())

  // MSW reconstructs the request with the default cache mode.
  function expectNoStore() {
    expect(fetch).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ cache: "no-store" })
    )
  }

  let request: Request
  function respond(path: string, response: object, status = 200) {
    server.use(
      http.all(`${baseUrl}${path}`, (args) => {
        request = args.request
        return HttpResponse.json(response, { status })
      })
    )
  }

  it("lists public summaries without dropping false, zero or slug filters", async () => {
    const query: HttpTypes.StoreBlogPostParams = {
      q: "A & B",
      category: slug,
      tag: "news",
      featured: false,
      limit: 5,
      offset: 0,
      fields: "id,title",
    }
    const result: HttpTypes.StoreBlogPostListResponse = { ...page, posts: [] }
    respond("/store/blog/posts", result)
    expect(await sdk.store.blog.list(query, headers)).toEqual(result)
    expect(request.method).toBe("GET")
    expectNoStore()
    expect(request.headers.get("x-publishable-api-key")).toBe("pk_blog")
    expect(request.headers.get("x-request-id")).toBe("blog")
    expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
      ...query,
      featured: "false",
      limit: "5",
      offset: "0",
    })
  })

  it("encodes a raw slug once for details, replies and comment submission", async () => {
    const path = `/store/blog/posts/${encodeURIComponent(slug)}`
    const post = { slug, body, product_ids: ["prod_1"] }
    respond(path, { post })
    expect(await sdk.store.blog.retrieve(slug)).toEqual({ post })
    expect(request.method).toBe("GET")
    expectNoStore()

    const comments = { ...page, comments: [] }
    respond(`${path}/comments`, comments)
    expect(await sdk.store.blog.listComments(slug, { limit: 5 })).toEqual(
      comments
    )
    expect(request.method).toBe("GET")
    expectNoStore()
    expect(new URL(request.url).searchParams.get("limit")).toBe("5")

    respond(`${path}/comments`, { status: "pending" })
    const comment = { body: "Thanks!" }
    const result = await sdk.store.blog.comment(slug, comment, headers)
    expect(result).toEqual({ status: "pending" })
    expect(request.method).toBe("POST")
    expect(request.headers.get("x-request-id")).toBe("blog")
    expect(await request.json()).toEqual(comment)
  })

  it("propagates a rejected customer comment", async () => {
    respond("/store/blog/posts/news/comments", { message: "Sign in" }, 401)
    await expect(
      sdk.store.blog.comment("news", { body: "Hi" })
    ).rejects.toMatchObject({
      status: 401,
      message: "Sign in",
    })
  })

  it("reads the current editor's capabilities, posts, private preview and history", async () => {
    const blog = sdk.admin.blog
    respond("/admin/blog/access", { access: { publish: false } })
    expect(await blog.access(headers)).toEqual({ access: { publish: false } })
    expect(request.headers.get("x-request-id")).toBe("blog")
    expect(request.method).toBe("GET")

    const query: HttpTypes.AdminBlogPostParams = {
      owner_id: "user_1",
      category_id: "cat_1",
      tag_id: "tag_1",
      status: "changed",
    }
    const post = { id: "post_1", version: 3 }
    const path = `/admin/blog/posts/${post.id}`
    respond("/admin/blog/posts", { ...page, posts: [post], count: 1 })
    expect((await blog.list(query)).posts).toEqual([post])
    expect(request.method).toBe("GET")
    expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual(query)

    respond(path, { post })
    expect(await blog.retrieve(post.id)).toEqual({ post })
    expect(request.method).toBe("GET")
    respond(`${path}/preview`, { post })
    expect(await blog.preview(post.id)).toEqual({ post })
    expect(request.method).toBe("GET")
    expectNoStore()

    const revisions = { ...page, revisions: [] }
    respond(`${path}/revisions`, revisions)
    expect(await blog.listRevisions(post.id, { offset: 0 })).toEqual(revisions)
    expect(request.method).toBe("GET")
    expect(new URL(request.url).searchParams.get("offset")).toBe("0")
  })

  it("creates a draft and sends a versioned partial update", async () => {
    const draft: Partial<HttpTypes.BlogContent> = { slug, body }
    const post = { id: "post_1", version: 1, draft }
    respond("/admin/blog/posts", { post })
    expect(await sdk.admin.blog.create(draft)).toEqual({ post })
    expect(request.method).toBe("POST")
    expect(await request.json()).toEqual(draft)

    const update = { version: 1, owner_id: "user_2", featured: false }
    respond(`/admin/blog/posts/${post.id}`, { post })
    expect(await sdk.admin.blog.update(post.id, update)).toEqual({ post })
    expect(request.method).toBe("POST")
    expect(await request.json()).toEqual(update)
  })

  it("schedules a specific revision and surfaces version conflicts", async () => {
    const input = {
      version: 3,
      revision_id: "rev_2",
      scheduled_at: "2027-01-02T05:30:00Z",
      replace: true,
    }
    const post = { id: "post_1", version: 4, scheduled_id: input.revision_id }
    respond(`/admin/blog/posts/${post.id}/schedule`, { post })
    expect(
      await sdk.admin.blog.action(post.id, "schedule", input, headers)
    ).toEqual({ post })
    expect(request.method).toBe("POST")
    expect(request.headers.get("x-request-id")).toBe("blog")
    expect(await request.json()).toEqual(input)

    respond(
      `/admin/blog/posts/${post.id}/restore-revision`,
      { message: "Stale" },
      409
    )
    await expect(
      sdk.admin.blog.action(post.id, "restore-revision", {
        version: 3,
        revision_id: "rev_1",
      })
    ).rejects.toMatchObject({ status: 409, message: "Stale" })
  })

  it.each(["store", "admin"] as const)(
    "filters %s terms by slug",
    async (scope) => {
      const result = { ...page, terms: [] }
      respond(`/${scope}/blog/tags`, result)
      expect(await sdk[scope].blog.listTerms("tags", { slug })).toEqual(result)
      expect(request.method).toBe("GET")
      if (scope === "store") {
        expectNoStore()
      }
      expect(new URL(request.url).searchParams.get("slug")).toBe(slug)
    }
  )

  it("creates, moves and deletes a category", async () => {
    const blog = sdk.admin.blog
    const path = "/admin/blog/categories"
    const input = { name: "News", parent_id: "cat_1" }
    const term = { ...input, id: "cat_2" }
    respond(path, { term })
    expect(await blog.createTerm("categories", input)).toEqual({ term })
    expect(request.method).toBe("POST")
    expect(await request.json()).toEqual(input)

    const update = { parent_id: null }
    const moved = { term: { ...term, ...update } }
    respond(`${path}/${term.id}`, moved)
    expect(await blog.updateTerm("categories", term.id, update)).toEqual(moved)
    expect(request.method).toBe("POST")
    expect(await request.json()).toEqual(update)

    const deleted = { id: term.id, deleted: true }
    respond(`${path}/${term.id}`, deleted)
    expect(await blog.deleteTerm("categories", term.id)).toEqual(deleted)
    expect(request.method).toBe("DELETE")
  })

  it("filters the moderation queue, approves and replies", async () => {
    const blog = sdk.admin.blog
    const path = "/admin/blog/comments"
    const query = { post_id: "post_1", status: "pending" } as const
    const comment = { ...query, id: "comment_1" }
    respond(path, { ...page, comments: [comment], count: 1 })
    expect((await blog.listComments(query)).comments).toEqual([comment])
    expect(request.method).toBe("GET")
    expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual(query)

    for (const input of [
      { status: "approved" },
      { body: "Welcome!" },
    ] as const) {
      respond(`${path}/${comment.id}`, { comment })
      expect(await blog.moderate(comment.id, input)).toEqual({ comment })
      expect(request.method).toBe("POST")
      expect(await request.json()).toEqual(input)
    }
  })
})
