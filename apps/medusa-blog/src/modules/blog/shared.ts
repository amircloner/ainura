import type { HttpTypes } from "@medusajs/framework/types"
import { generateEntityId, MedusaError } from "@medusajs/framework/utils"
import { type Actor, conflict, type DB, invalid, missing } from "./queries"
import { normalize, plainText, slugify } from "./validation"

export type StoredContent = Omit<HttpTypes.BlogContent, "category_ids" | "tag_ids">

export type PostRow = {
  id: string
  owner_id: string
  version: number
  trashed: boolean
  draft_id: string
  published_id: string | null
  published_at: Date | string | null
  scheduled_id: string | null
  scheduled_at: Date | string | null
  updated_at: Date | string
  db_now: Date | string
}

export type TermRow = {
  id: string
  kind: HttpTypes.BlogTermKind
  name: string
  normalized_name: string
  slug: string
  description: string
  parent_id: string | null
  is_default: boolean
}

export type CommentRow = {
  id: string
  post_id: string
  parent_id: string | null
  customer_id: string | null
  body: string
  status: HttpTypes.AdminBlogComment["status"]
  created_at: Date | string
}

export const DEFAULT_CATEGORY_NAME = "دسته‌بندی‌نشده"

export const isUniqueError = (error: unknown) => {
  const err = error as { code?: string; cause?: { code?: string } } | null
  return err?.code === "23505" || err?.cause?.code === "23505"
}

export const searchText = (content: StoredContent) =>
  normalize(
    [content.title, content.excerpt, plainText(content.body)].join(" ")
  )

const SEO_STRING_KEYS = [
  "canonical_url",
  "focus_keyword",
  "og_description",
  "og_image",
  "og_image_alt",
  "og_title",
  "twitter_description",
  "twitter_image",
  "twitter_title",
] as const
const SEO_BOOL_KEYS = [
  "news_sitemap_noindex",
  "robots_follow",
  "robots_index",
  "robots_nosnippet",
] as const

export function normalizeSeo(
  seo?: HttpTypes.BlogSeoMeta | null
): HttpTypes.BlogSeoMeta | undefined {
  if (!seo || typeof seo !== "object") return undefined
  const raw: HttpTypes.BlogSeoMeta = {}
  for (const key of SEO_STRING_KEYS) {
    const val = seo[key]
    if (typeof val === "string" && val.trim()) raw[key] = val.trim()
  }
  for (const key of SEO_BOOL_KEYS) {
    if (typeof seo[key] === "boolean") raw[key] = seo[key]
  }
  if (
    seo.schema_type === "BlogPosting" ||
    seo.schema_type === "Article" ||
    seo.schema_type === "NewsArticle"
  ) {
    raw.schema_type = seo.schema_type
  }
  const sortedKeys = Object.keys(raw).sort() as (keyof HttpTypes.BlogSeoMeta)[]
  if (!sortedKeys.length) return undefined
  const out: Record<string, unknown> = {}
  for (const key of sortedKeys) out[key] = raw[key]
  return out as HttpTypes.BlogSeoMeta
}

export const canonicalContent = (
  content: StoredContent,
  categoryIds: string[],
  tagIds: string[]
) =>
  JSON.stringify({
    title: content.title,
    slug: content.slug,
    excerpt: content.excerpt,
    author_name: content.author_name,
    seo_title: content.seo_title,
    seo_description: content.seo_description,
    seo: normalizeSeo(content.seo) ?? null,
    cover_url: content.cover_url,
    cover_alt: content.cover_alt,
    body: content.body,
    featured: content.featured,
    comments_open: content.comments_open,
    product_ids: content.product_ids,
    category_ids: [...categoryIds].sort(),
    tag_ids: [...tagIds].sort(),
  })

export function hasBodyContent(body: HttpTypes.BlogDocument) {
  const visit = (node: HttpTypes.BlogNode): boolean => {
    if (node.type === "image" && Boolean(node.attrs?.src?.trim())) return true
    if (node.type === "text" && Boolean(node.text?.trim())) return true
    return Boolean(node.content?.some(visit))
  }
  return Array.isArray(body?.content) && body.content.some(visit)
}

export function defaultContent(
  input: Partial<HttpTypes.BlogContent>
): StoredContent {
  const title = input.title ?? ""
  const slug = input.slug ?? (title ? slugify(title) : "")
  const seo = normalizeSeo(input.seo)
  return {
    title,
    slug,
    excerpt: input.excerpt ?? "",
    author_name: input.author_name ?? "",
    seo_title: input.seo_title ?? "",
    seo_description: input.seo_description ?? "",
    ...(seo ? { seo } : {}),
    cover_url: input.cover_url ?? "",
    cover_alt: input.cover_alt ?? "",
    body: input.body ?? { type: "doc", content: [{ type: "paragraph" }] },
    featured: input.featured ?? false,
    comments_open: input.comments_open ?? true,
    product_ids: input.product_ids ?? [],
  }
}

export async function lockTaxonomy(db: DB) {
  await db.raw("select pg_advisory_xact_lock(hashtext('ainura_blog_taxonomy'))")
}

export async function seedDefaultCategory(db: DB) {
  await lockTaxonomy(db)
  const existing = await db("blog_term")
    .where({ is_default: true })
    .whereNull("deleted_at")
    .first("id")
  if (existing) return { id: existing.id }

  const slug = slugify(DEFAULT_CATEGORY_NAME)
  const bySlug = await db("blog_term")
    .where({ kind: "categories", slug })
    .whereNull("deleted_at")
    .first("id")
  if (bySlug) {
    await db("blog_term")
      .where({ id: bySlug.id })
      .update({ is_default: true, updated_at: db.fn.now() })
    return { id: bySlug.id }
  }

  const id = generateEntityId(undefined, "bterm")
  await db("blog_term").insert({
    id,
    kind: "categories",
    name: DEFAULT_CATEGORY_NAME,
    normalized_name: normalize(DEFAULT_CATEGORY_NAME),
    slug,
    description: "",
    parent_id: null,
    is_default: true,
  })
  return { id }
}

export async function ensureDefaultCategory(db: DB): Promise<string> {
  const existing = await db("blog_term")
    .where({ is_default: true, kind: "categories" })
    .whereNull("deleted_at")
    .first("id")
  if (existing) return existing.id
  return (await seedDefaultCategory(db)).id
}

export async function validateTermIds(
  db: DB,
  kind: HttpTypes.BlogTermKind,
  ids: string[]
) {
  if (!ids.length) return
  const rows = await db("blog_term")
    .where({ kind })
    .whereIn("id", ids)
    .whereNull("deleted_at")
    .select("id")
  if (rows.length !== ids.length) {
    throw invalid(`One or more ${kind} IDs are invalid or deleted`)
  }
}

export async function insertRevision(
  db: DB,
  postId: string,
  editorId: string,
  content: StoredContent,
  categoryIds: string[],
  tagIds: string[]
) {
  const id = generateEntityId(undefined, "brev")
  await db("blog_revision").insert({
    id,
    post_id: postId,
    editor_id: editorId,
    content: JSON.stringify(content),
    search_text: searchText(content),
  })
  const termIds = [...new Set([...categoryIds, ...tagIds])]
  if (termIds.length) {
    await db("blog_revision_term").insert(
      termIds.map((term_id) => ({
        id: generateEntityId(undefined, "brt"),
        revision_id: id,
        term_id,
      }))
    )
  }
  return id
}

export async function syncSlugs(
  db: DB,
  postId: string,
  revisionIds: (string | null)[]
) {
  const active = [...new Set(revisionIds.filter(Boolean) as string[])]
  const slugs = active.length
    ? [
        ...new Set(
          (
            await db("blog_revision")
              .whereIn("id", active)
              .where({ post_id: postId })
              .whereNull("deleted_at")
              .select(db.raw("content->>'slug' as slug"))
          )
            .map((row: { slug?: string }) => row.slug?.trim() ?? "")
            .filter(Boolean)
        ),
      ]
    : []

  if (!slugs.length) {
    await db("blog_slug").where({ post_id: postId }).del()
    return
  }

  await db("blog_slug")
    .where({ post_id: postId })
    .whereNotIn("slug", slugs)
    .del()

  const owned = new Set(
    (
      await db("blog_slug")
        .where({ post_id: postId })
        .whereNull("deleted_at")
        .select("slug")
    ).map((row: { slug: string }) => row.slug)
  )

  for (const slug of slugs) {
    if (owned.has(slug)) continue
    try {
      await db("blog_slug").insert({
        id: generateEntityId(undefined, "bslug"),
        post_id: postId,
        slug,
      })
    } catch (error) {
      if (isUniqueError(error)) {
        throw conflict(`Slug "${slug}" is already in use by another post`)
      }
      throw error
    }
  }
}

export async function lockPost(
  db: DB,
  id: string,
  actor: Actor
): Promise<PostRow> {
  const post: PostRow | undefined = await db("blog_post")
    .where({ id })
    .whereNull("deleted_at")
    .select("*", db.raw("now() as db_now"))
    .forUpdate()
    .first()
  if (!post) throw missing()
  if (!actor.access?.any && post.owner_id !== actor.id) {
    throw new MedusaError(MedusaError.Types.FORBIDDEN, "Blog access denied")
  }
  if (
    post.scheduled_id &&
    post.scheduled_at &&
    new Date(post.scheduled_at).getTime() <= new Date(post.db_now).getTime()
  ) {
    // Materialize due schedules before mutating so later cancels never revive an older revision.
    post.published_id = post.scheduled_id
    post.published_at = post.scheduled_at
    post.scheduled_id = null
    post.scheduled_at = null
    await db("blog_post").where({ id: post.id }).update({
      published_id: post.published_id,
      published_at: post.published_at,
      scheduled_id: null,
      scheduled_at: null,
    })
    await syncSlugs(db, post.id, [post.published_id])
  }
  return post
}

export async function liveRevisionTerms(db: DB, revisionId: string) {
  const rows: { id: string; kind: HttpTypes.BlogTermKind }[] = await db(
    "blog_revision_term as rt"
  )
    .join("blog_term as t", "rt.term_id", "t.id")
    .where({ "rt.revision_id": revisionId })
    .whereNull("rt.deleted_at")
    .whereNull("t.deleted_at")
    .select("t.id", "t.kind")
    .orderBy("t.id")
  return {
    category_ids: rows.filter((r) => r.kind === "categories").map((r) => r.id),
    tag_ids: rows.filter((r) => r.kind === "tags").map((r) => r.id),
  }
}

export async function attachDefaultRevisionCategory(
  db: DB,
  revisionId: string
) {
  const liveTerms = await liveRevisionTerms(db, revisionId)
  if (liveTerms.category_ids.length) return
  await lockTaxonomy(db)
  const fallback = await ensureDefaultCategory(db)
  await db.raw(
    `insert into "blog_revision_term" ("id", "revision_id", "term_id")
     values (?, ?, ?)
     on conflict ("revision_id", "term_id") where deleted_at is null do nothing`,
    [generateEntityId(undefined, "brt"), revisionId, fallback]
  )
}
