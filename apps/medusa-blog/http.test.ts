import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { test } from "node:test"
import { ContainerRegistrationKeys, generateJwtToken, Modules } from "@medusajs/framework/utils"
import load from "@medusajs/medusa/loaders/index"
import express from "express"

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
})

test("disposable Medusa blog lifecycle", async (t) => {
  assert.equal(process.env.NODE_ENV, "test")
  assert.equal(process.env.BLOG_DISPOSABLE_TEST, "1")
  const enabled = process.env.ENABLE_RBAC_MODULE === "true"
  const { app, container, shutdown } = await load({ directory: __dirname, expressApp: express() })
  const server = app.listen(0, "127.0.0.1")
  t.after(async () => {
    server.close()
    await shutdown()
  })
  await once(server, "listening")
  const address = server.address()
  assert(address && typeof address !== "string")
  const base = `http://127.0.0.1:${address.port}`
  const db = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  const token = (id: string, roles: string[], type = "user") => ({
    authorization: `Bearer ${generateJwtToken({
      actor_id: id, actor_type: type, auth_identity_id: randomUUID(),
      app_metadata: { [type]: id, roles },
    }, { secret: "blog-test-only", expiresIn: "5m" })}`,
  })
  const user = async (roles: string[]) => {
    const { id } = await container.resolve(Modules.USER).createUsers({ email: `${randomUUID()}@example.org` })
    if (enabled) {
      await container.resolve(Modules.RBAC).createRbacRoleAssignments(roles.map((role_id) => ({ role_id, reference: "user", reference_id: id })))
    }
    return { id, headers: token(id, roles) }
  }
  const role = async (key: string[]) => {
    if (!enabled) return []
    const rbac = container.resolve(Modules.RBAC)
    const { id } = await rbac.createRbacRoles({ name: randomUUID() })
    if (key.length) {
      const policies = await rbac.listRbacPolicies({ key })
      assert.equal(policies.length, key.length)
      await rbac.createRbacRolePolicies(policies.map((p) => ({ role_id: id, policy_id: p.id })))
    }
    return [id]
  }
  const admin = await user(["role_super_admin"])
  const writerRole = await role(["blog_post:read", "blog_post:create", "blog_post:update", "blog_post:delete"])
  const writer = await user(writerRole)
  const other = await user(writerRole)
  const outsider = await user(await role([]))
  process.env.BLOG_ADMIN_USER_IDS = enabled ? outsider.id : admin.id
  process.env.BLOG_AUTHOR_USER_IDS = `${writer.id}, ${other.id}`
  const [key] = await container.resolve(Modules.API_KEY).createApiKeys([{ title: "Blog test", type: "publishable", created_by: "test" }])
  const channel = await container.resolve(Modules.SALES_CHANNEL).createSalesChannels({ name: randomUUID() })
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  await link.create({ [Modules.API_KEY]: { publishable_key_id: key.id }, [Modules.SALES_CHANNEL]: { sales_channel_id: channel.id } })
  const store = { "x-publishable-api-key": key.token }
  const request = async (path: string, body?: object | "delete", status = 200, headers: Record<string, string> = admin.headers) => {
    const url = base + (path.startsWith("/store/") ? path : `/admin/blog${path}`)
    const res = await fetch(url, {
      method: body === "delete" ? "DELETE" : body ? "POST" : "GET",
      headers: { ...headers, "content-type": "application/json" },
      body: body && body !== "delete" ? JSON.stringify(body) : undefined,
    })
    const text = await res.text()
    assert.equal(res.status, status, `${path}: ${text.slice(0, 500)}`)
    if (path.endsWith("/preview") && status === 200) assert.match(res.headers.get("cache-control") ?? "", /no-store/)
    return JSON.parse(text)
  }
  const read = (path: string, status = 200) => request(`/store/blog${path}`, undefined, status, store)
  await request("/posts", undefined, 401, {})
  await request("/posts", undefined, 403, outsider.headers)
  assert.equal((await request("/access", undefined, 200, writer.headers)).access.publish, false)
  assert.equal((await request("/access")).access.publish, true)
  assert.equal(await db("blog_term").where({ is_default: true }).whereNull("deleted_at").count().first().then((row) => Number(row?.count)), 1)
  const suffix = randomUUID()
  const slug = `کفش-${suffix}`
  const next = `جدید-${suffix}`
  const { term: parent } = await request("/categories", { name: `والد ${suffix}` })
  const { term: child } = await request("/categories", { name: `فرزند ${suffix}`, parent_id: parent.id })
  await request(`/categories/${parent.id}`, { parent_id: child.id }, 400)
  const { term: tag } = await request("/tags", { name: `كيف ${suffix}` })
  await request("/tags", { name: `کیف‌${suffix}`, slug: `second-${suffix}` }, 409)
  await request("/posts", { category_ids: [tag.id] }, 400)
  await request("/posts", { owner_id: admin.id }, 400, writer.headers)
  await request("/posts", { body: { type: "doc", content: [{ type: "script" }] } }, 400)
  const { post } = await request("/posts", {
    title: `اول ${suffix}`, slug: `كفش ${suffix}`, body: doc("قديم"),
    category_ids: [parent.id, child.id], tag_ids: [tag.id], comments_open: true,
  }, 200, writer.headers)
  assert.equal(post.owner_id, writer.id)
  assert.equal(post.draft.slug, slug)
  const path = `/posts/${post.id}`
  for (const extra of ["", "/preview", "/revisions"]) await request(path + extra, undefined, 403, other.headers)
  assert.equal((await request("/posts", undefined, 200, other.headers)).count, 0)
  await request(`${path}/preview`, undefined, 200, writer.headers)
  await request(path, { version: post.version, owner_id: other.id }, 403, writer.headers)
  const publish = { version: post.version, revision_id: post.draft.id }
  await request(`${path}/publish`, publish, 403, writer.headers)
  await read(`/posts/${slug}`, 404)
  const first = (await request(`${path}/publish`, publish)).post
  await request(`${path}/trash`, { version: first.version }, 403, writer.headers)
  await read("/posts?fields=owner_id,draft", 400)
  assert.equal((await read(`/posts?category=${parent.slug}`)).count, 1)
  assert.equal((await read(`/categories?slug=${parent.slug}`)).terms[0].count, 1)
  assert.equal((await read(`/posts?tag=${tag.slug}`)).posts[0].body, undefined)
  const race = await Promise.all([writer, admin].map(({ headers }) => fetch(`${base}/admin/blog${path}`, {
    method: "POST", headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ version: first.version, title: "دوم", slug: next, body: doc(`زمان ${suffix}`), category_ids: [child.id] }),
  })))
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409])
  const second = (await request(path)).post
  const schedule = { revision_id: second.draft.id, scheduled_at: new Date(Date.now() + 3600000).toISOString() }
  const scheduled = (await request(`${path}/schedule`, { version: second.version, ...schedule })).post
  await request(`${path}/schedule`, { version: scheduled.version, ...schedule }, 409)
  const cancelled = (await request(`${path}/cancel-schedule`, { version: scheduled.version })).post
  assert.equal(cancelled.scheduled_id, null)
  const again = (await request(`${path}/schedule`, { version: cancelled.version, ...schedule })).post
  const third = (await request(path, { version: again.version, title: "خصوصی", body: doc(`نهان ${suffix}`) })).post
  const conflict = (await request("/posts", { title: "تصادف", slug: next, body: doc("متن") })).post
  await request(`/posts/${conflict.id}/publish`, { version: conflict.version, revision_id: conflict.draft.id }, 409)
  await request(`${path}/restore-revision`, { version: third.version, revision_id: conflict.draft.id }, 400)
  assert.equal((await read(`/posts/${slug}`)).post.title, post.draft.title)
  await read(`/posts/${next}`, 404)
  assert.equal((await read(`/posts?q=زمان%20${suffix}`)).count, 0)
  await db("blog_post").where({ id: post.id }).update({ scheduled_at: db.fn.now() })
  await read(`/posts/${slug}`, 404)
  assert.equal((await read(`/posts/${next}`)).post.title, "دوم")
  assert.equal((await read(`/posts?q=زمان%20${suffix}&category=${parent.slug}`)).count, 1)
  assert.equal((await read(`/posts?q=نهان%20${suffix}`)).count, 0)
  const later = (await request(`${path}/schedule`, { ...schedule, version: third.version, revision_id: third.draft.id })).post
  assert.equal(later.published_id, second.draft.id)
  const current = (await request(`${path}/cancel-schedule`, { version: later.version })).post
  assert.equal((await read(`/posts/${next}`)).post.title, "دوم")
  await request(`/categories/${child.id}`, "delete")
  await request(`/tags/${tag.id}`, "delete")
  const live = (await read(`/posts/${next}`)).post
  assert(live.categories[0].is_default)
  assert.deepEqual(live.tags, [])
  await request(`/categories/${live.categories[0].id}`, "delete", 400)
  const restored = (await request(`${path}/restore-revision`, { version: current.version, revision_id: first.draft.id })).post
  assert.notEqual(restored.draft.id, first.draft.id)
  assert.deepEqual(restored.draft.category_ids, [parent.id])
  assert.deepEqual(restored.draft.tag_ids, [])

  const customer = await container.resolve(Modules.CUSTOMER).createCustomers({ email: `${suffix}@example.org`, has_account: true })
  const auth = { ...store, ...token(customer.id, [], "customer") }
  const comments = `/posts/${next}/comments`
  const send = (status: number, headers = auth) => request(`/store/blog${comments}`, { body: "نظر عضو" }, status, headers)
  await request(`/store/blog${comments}`, { body: "مهمان" }, 401, store)
  assert.deepEqual(await send(200), { status: "pending" })
  await send(409)
  assert.equal((await read(comments)).count, 0)
  const pending = (await request(`/comments?post_id=${post.id}`)).comments[0]
  const moderate = `/comments/${pending.id}`
  await request(moderate, { body: "پاسخ" }, 400)
  await request(moderate, { status: "approved" }, 403, writer.headers)
  await request(moderate, { status: "approved" })
  await request(moderate, { body: "پاسخ" })
  const visible = await read(comments)
  assert.equal(visible.comments[0].replies.length, 1)
  assert(!JSON.stringify(visible).includes(customer.id))
  assert(!JSON.stringify(visible).includes("@example.org"))
  await request(moderate, { status: "rejected" })
  assert.equal((await read(comments)).count, 0)

  const products = container.resolve(Modules.PRODUCT)
  const ids = await Promise.all([0, 1, 2].map(async (i) => {
    const { id } = await products.createProducts({ title: `p${i}`, handle: randomUUID(), status: "published" })
    if (i !== 1) await link.create({ [Modules.PRODUCT]: { product_id: id }, [Modules.SALES_CHANNEL]: { sales_channel_id: channel.id } })
    return id
  }))
  const edited = (await request(path, { version: restored.version, product_ids: ids, category_ids: [], comments_open: false })).post
  const published = (await request(`${path}/publish`, { version: edited.version, revision_id: edited.draft.id })).post
  assert.deepEqual((await read(`/posts/${slug}`)).post.product_ids, [ids[0], ids[2]])
  assert((await read(`/posts/${slug}`)).post.categories[0].is_default)
  const trash = (await request(`${path}/trash`, { version: published.version })).post
  await read(`/posts/${slug}`, 404)
  await request(`${path}/restore`, { version: trash.version }, 403, other.headers)
  const back = (await request(`${path}/restore`, { version: trash.version })).post
  assert.equal(back.published_id, null)
  assert.equal(back.scheduled_id, null)
  assert((await request(`${path}/revisions`)).count >= 5)
  await read(`/posts/${slug}`, 404)

  // Comments closed rejects new submissions.
  const closedPost = (await request(path, { version: back.version, comments_open: false })).post
  await request(`${path}/publish`, { version: closedPost.version, revision_id: closedPost.draft.id })
  await request(`/store/blog/posts/${encodeURIComponent(slug)}/comments`, { body: "بسته" }, 400, auth)

  // Encoded Persian slug retrieval and strict ?fields= projection.
  const projected = await read(`/posts/${encodeURIComponent(slug)}?fields=title`)
  assert.deepEqual(Object.keys(projected.post), ["title"])

  // Auth-order checks prevent probing nonexistent user/product IDs.
  await request(path, { version: closedPost.version + 1, owner_id: "user_nonexistent" }, 403, writer.headers)
  await request(path, { version: closedPost.version + 1, owner_id: "user_nonexistent" }, 400, admin.headers)

  // Duplicate save does not create an extra revision or bump version.
  const beforeNoop = (await request(path)).post
  const revCountBefore = (await request(`${path}/revisions`)).count
  const afterNoop = (await request(path, { version: beforeNoop.version, title: beforeNoop.draft.title })).post
  assert.equal(afterNoop.version, beforeNoop.version)
  assert.equal((await request(`${path}/revisions`)).count, revCountBefore)

  // Past schedules are rejected; unpublish clears both published and scheduled pointers.
  await request(`${path}/schedule`, {
    version: afterNoop.version, revision_id: afterNoop.draft.id, scheduled_at: new Date(Date.now() - 60000).toISOString(),
  }, 400)
  const withFuture = (await request(`${path}/schedule`, {
    version: afterNoop.version, revision_id: afterNoop.draft.id, scheduled_at: new Date(Date.now() + 3600000).toISOString(),
  })).post
  const unpublishedBoth = (await request(`${path}/unpublish`, { version: withFuture.version })).post
  assert.equal(unpublishedBoth.published_id, null)
  assert.equal(unpublishedBoth.scheduled_id, null)

  // Author cannot trash a scheduled-only post without publish permission.
  const scheduledOnly = (await request(`${path}/schedule`, {
    version: unpublishedBoth.version, revision_id: unpublishedBoth.draft.id, scheduled_at: new Date(Date.now() + 3600000).toISOString(),
  })).post
  await request(`${path}/trash`, { version: scheduledOnly.version }, 403, writer.headers)

  // Draft product in the same sales channel is excluded from public post details.
  const draftProd = await products.createProducts({ title: "draft", handle: randomUUID(), status: "draft" })
  await link.create({ [Modules.PRODUCT]: { product_id: draftProd.id }, [Modules.SALES_CHANNEL]: { sales_channel_id: channel.id } })
  const withDraftProd = (await request(path, { version: scheduledOnly.version, product_ids: [ids[0], draftProd.id], comments_open: true })).post
  const publishedDraftProd = (await request(`${path}/publish`, { version: withDraftProd.version, revision_id: withDraftProd.draft.id, replace: true })).post
  assert.deepEqual((await read(`/posts/${encodeURIComponent(slug)}`)).post.product_ids, [ids[0]])

  // Persian-digit phone numbers are masked and rate limits return 429.
  const phoneCustomer = await container.resolve(Modules.CUSTOMER).createCustomers({
    email: `phone-${suffix}@example.org`, first_name: "۰۹۱۲۳۴۵۶۷۸۹", has_account: true,
  })
  const phoneAuth = { ...store, ...token(phoneCustomer.id, [], "customer") }
  await request(`/store/blog/posts/${encodeURIComponent(slug)}/comments`, { body: "نظر اول" }, 200, phoneAuth)
  await request(`/store/blog/posts/${encodeURIComponent(slug)}/comments`, { body: "نظر دوم سریع" }, 429, phoneAuth)
  const phoneComment = (await request(`/comments?post_id=${post.id}`)).comments.find((c: { body: string }) => c.body === "نظر اول")
  assert.equal(phoneComment.author_name, "مشتری")

  // Rank Math SEO metadata validation, public projection, and draft-edit timestamp isolation.
  await request(path, { version: publishedDraftProd.version, seo: { canonical_url: "//evil.com/x" } }, 400)
  await request(path, { version: publishedDraftProd.version, seo: { og_image: "/bad.svg" } }, 400)
  const seoSaved = (await request(path, {
    version: publishedDraftProd.version,
    seo: {
      focus_keyword: "کت پشمی",
      canonical_url: "https://shop.example/post",
      schema_type: "NewsArticle",
      robots_index: false,
      news_sitemap_noindex: true,
      og_image: "https://cdn.example/og.webp",
      twitter_image: "https://cdn.example/tw.webp",
    },
  })).post
  const publishedSeo = (await request(`${path}/publish`, { version: seoSaved.version, revision_id: seoSaved.draft.id, replace: true })).post
  const pubBeforeDraftEdit = (await read(`/posts/${encodeURIComponent(slug)}`)).post
  assert.deepEqual(pubBeforeDraftEdit.seo, {
    canonical_url: "https://shop.example/post",
    focus_keyword: "کت پشمی",
    news_sitemap_noindex: true,
    og_image: "https://cdn.example/og.webp",
    robots_index: false,
    schema_type: "NewsArticle",
    twitter_image: "https://cdn.example/tw.webp",
  })
  // Updating an unpublished draft must not bump the public post's updated_at.
  await new Promise((resolve) => setTimeout(resolve, 25))
  await request(path, { version: publishedSeo.version, excerpt: "Private unpublished edit" })
  const pubAfterDraftEdit = (await read(`/posts/${encodeURIComponent(slug)}`)).post
  assert.equal(pubAfterDraftEdit.updated_at, pubBeforeDraftEdit.updated_at)

  if (enabled) {
    // RBAC-only roles can access only their granted surface without blog_post:read.
    const taxUser = await user(await role(["blog_taxonomy:update"]))
    await request("/categories", undefined, 200, taxUser.headers)
    await request("/posts", undefined, 403, taxUser.headers)
    const modUser = await user(await role(["blog_comment:update"]))
    await request("/comments", undefined, 200, modUser.headers)
    await request("/posts", undefined, 403, modUser.headers)
    const noProdWriter = await user(await role(["blog_post:read", "blog_post:create", "blog_post:update"]))
    await request("/posts", { title: "No product access", product_ids: ["prod_nonexistent"] }, 403, noProdWriter.headers)
  }
})
