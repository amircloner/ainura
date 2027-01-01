import assert from "node:assert/strict"
import { test } from "node:test"
import type { AuthenticatedMedusaRequest } from "@medusajs/framework/http"
import { MedusaModule } from "@medusajs/framework/modules-sdk"
import { buildPolicies } from "@medusajs/framework/utils"
import { blogActor } from "./src/api/access"
import { BLOG_POLICIES } from "./src/types/rbac"
import { adminRules, commentBody, storePosts, storeTerms } from "./src/api/validators"
import { storeQuery } from "./src/api/store/blog/query-config"

function user(id: string, ...permissions: string[]) {
  return {
    auth_context: { actor_id: id, actor_type: "user" },
    rbac_context: { permissions },
  } as AuthenticatedMedusaRequest
}

test("fallback grants exact listed users only, never a secret key", async (t) => {
  t.mock.method(MedusaModule, "isInstalled", () => false)
  const env = process.env
  t.after(() => {
    process.env = env
  })
  process.env = { ...env, BLOG_ADMIN_USER_IDS: "", BLOG_AUTHOR_USER_IDS: "" }
  const outsider = await blogActor(user("a", "*:*"))
  assert(!Object.values(outsider.access).some(Boolean))
  process.env.BLOG_AUTHOR_USER_IDS = "a1, a2, "
  process.env.BLOG_ADMIN_USER_IDS = " admin "
  await assert.rejects(blogActor(user("a"), "read"), { type: "forbidden" })
  const author = await blogActor(user("a2"), "terms")
  assert.deepEqual(author.access, {
    read: true, create: true, update: true, delete: true, products: true,
    any: false, publish: false, taxonomy: false, comments: false,
  })
  const admin = await blogActor(user("admin"), "publish")
  assert(Object.values(admin.access).every(Boolean))
  const key = user("admin")
  key.auth_context.actor_type = "api-key"
  await assert.rejects(blogActor(key), { type: "forbidden" })
})

test("RBAC ignores env, permits either term reader, combines publication rights", async (t) => {
  t.mock.method(MedusaModule, "isInstalled", () => true)
  const env = process.env
  t.after(() => {
    process.env = env
  })
  process.env = { ...env, BLOG_ADMIN_USER_IDS: "a" }
  assert(!Object.values((await blogActor(user("a"))).access).some(Boolean))
  await assert.rejects(blogActor(user("a"), "terms"), { type: "forbidden" })
  const reader = await blogActor(user("a", "blog_post:read"), "terms")
  assert(!reader.access.taxonomy && !reader.access.products)
  const editor = await blogActor(user("a", "blog_taxonomy:update"), "terms")
  assert(!editor.access.read && editor.access.taxonomy)
  const publish = "blog_publication:update"
  await assert.rejects(blogActor(user("a", publish), "publish"), { type: "forbidden" })
  const publisher = await blogActor(user("a", publish, "blog_post:*"), "publish")
  assert(publisher.access.publish && !publisher.access.any)
  assert(Object.values((await blogActor(user("a", "*:*"))).access).every(Boolean))
})

test("only blog resources generate migration policies", () => {
  const keys = Object.values(BLOG_POLICIES).flatMap((entry) =>
    buildPolicies(entry).map((policy) => policy.key)
  )
  assert.deepEqual(keys.sort(), [
    "blog_comment:update", "blog_post:create", "blog_post:delete", "blog_post:read",
    "blog_post:update", "blog_post_any:update", "blog_publication:update", "blog_taxonomy:update",
  ])
})

test("store filters normalize slugs, parse false, reject expansion and malformed pages", () => {
  assert.deepEqual(storePosts.parse({ category: "كيف من", featured: "false" }), {
    category: "کیف-من", featured: false, limit: 20, offset: 0,
  })
  assert.deepEqual(storeTerms.parse({ slug: "news", limit: "1" }), {
    slug: "news", limit: 1, offset: 0,
  })
  assert(storePosts.safeParse({ fields: "title,tags.name", limit: "100" }).success)
  for (const query of [
    { fields: "owner_id,draft" }, { fields: "*categories" }, { fields: "body" },
    { limit: "101" }, { limit: "1e1" }, { limit: ["1"] }, { offset: "-1" },
    { offset: "2147483648" }, { owner_id: "a" }, { featured: "0" },
    { tag: "../private" }, { q: "q".repeat(241) },
  ]) assert(!storePosts.safeParse(query).success)
  assert(storeQuery.post.allowed.includes("body"))
  assert(!storeQuery.posts.allowed.includes("product_ids"))
  assert(!storeQuery.comments.allowed.includes("replies.customer_id"))
})

test("post actions require a version, chosen revision and zoned schedule where applicable", () => {
  const revision = { version: 1, revision_id: "rev_1" }
  assert(adminRules.publish.schema.safeParse({ ...revision, replace: true }).success)
  assert(adminRules.schedule.schema.safeParse({ ...revision, scheduled_at: "2027-01-02T09:00:00+03:30" }).success)
  assert(!adminRules.schedule.schema.safeParse({ ...revision, scheduled_at: "2027-01-02T09:00:00" }).success)
  for (const action of ["publish", "schedule", "restore-revision"] as const) {
    assert(!adminRules[action].schema.safeParse({ version: 1 }).success)
  }
  assert(!adminRules.unpublish.schema.safeParse(revision).success)
  assert(!adminRules.create.schema.safeParse({ owner_id: "a" }).success)
  assert(!adminRules.update.schema.safeParse({ version: "1" }).success)
  assert(!adminRules.update.schema.safeParse({ version: 1, actor: "a" }).success)
  assert(!adminRules["update-term"].schema.safeParse({}).success)
})

test("comment and moderation payloads cannot specify identity or combine actions", () => {
  assert.deepEqual(commentBody.parse({ body: " hello " }), { body: "hello" })
  for (const body of [" ", "x".repeat(2001), "\0", "<script>alert(1)</script>"]) {
    assert(!commentBody.safeParse({ body }).success)
  }
  assert(!commentBody.safeParse({ body: "a", customer_id: "other" }).success)
  const moderation = adminRules.moderate.schema
  assert(moderation.safeParse({ status: "rejected" }).success)
  assert(!moderation.safeParse({ status: "pending" }).success)
  assert(!moderation.safeParse({ status: "approved", body: "a" }).success)
})
