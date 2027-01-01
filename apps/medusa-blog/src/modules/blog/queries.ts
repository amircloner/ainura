import type { SqlEntityManager } from "@medusajs/framework/mikro-orm/postgresql"
import type { HttpTypes } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import { normalize } from "./validation"

export type DB = ReturnType<SqlEntityManager["getKnex"]>
export type Actor = { id: string; access?: HttpTypes.AdminBlogAccess }
export type Command = {
  action: string
  id?: string
  actor?: Actor
  kind?: HttpTypes.BlogTermKind
  input?: object
}
export const invalid = (message: string) => new MedusaError(MedusaError.Types.INVALID_DATA, message)
export const conflict = (message: string) => new MedusaError(MedusaError.Types.CONFLICT, message)
export const missing = () => new MedusaError(MedusaError.Types.NOT_FOUND, "Blog resource not found")
export function requireAccess(allowed: unknown): asserts allowed {
  if (!allowed) throw new MedusaError(MedusaError.Types.FORBIDDEN, "Blog access denied")
}

// Every public query uses this same DB-time snapshot *before* filtering or counting.
export function effective(db: DB) {
  return db("blog_post").whereNull("deleted_at").select(
    "id", "owner_id", "version", "trashed", "draft_id", "updated_at",
    db.raw(`case when scheduled_at <= now() then scheduled_id else published_id end as published_id,
      case when scheduled_at <= now() then scheduled_at else published_at end as published_at,
      case when scheduled_at > now() then scheduled_id end as scheduled_id,
      case when scheduled_at > now() then scheduled_at end as scheduled_at`)
  )
}

export function articles(db: DB, admin?: Actor) {
  const query = db.from(effective(db).as("p"))
    .join("blog_revision as r", admin ? "p.draft_id" : "p.published_id", "r.id")
    .whereRaw("p.id = r.post_id").whereNull("r.deleted_at")
  if (!admin) query.where("p.trashed", false)
  else if (!admin.access?.any) query.where("p.owner_id", admin.id)
  return query
}

export async function page(query: ReturnType<DB["queryBuilder"]>, { limit = 20, offset = 0 }: HttpTypes.BlogListParams) {
  const total = await query.clone().clearSelect().clearOrder().count("* as count").first() as { count?: string | number } | undefined
  const rows: any[] = await query.limit(limit).offset(offset)
  return { rows, count: Number(total?.count ?? 0), limit, offset }
}

// A revision can be in several descendants of one archive. Collapse it once per ancestor.
const ancestry = `with recursive tree as (
  select id, id as ancestor from blog_term where deleted_at is null
  union all
  select child.id, tree.ancestor from blog_term child join tree on child.parent_id = tree.id
  where child.deleted_at is null
) select distinct tree.ancestor, rt.revision_id from tree
  join blog_revision_term rt on rt.term_id = tree.id where rt.deleted_at is null`

const termFields = ["t.id", "t.name", "t.slug", "t.parent_id", "t.description", "t.is_default"]
export function terms(db: DB, admin?: Actor, filterIds?: string[]) {
  const posts = articles(db, admin).where("p.trashed", false).select("r.id")
  if (admin && !admin.access?.read) posts.whereRaw("false")
  const counts = db.from(db.raw(`(${ancestry}) as tree`)).whereIn("tree.revision_id", posts)
    .select("tree.ancestor", db.raw("count(*)::int as n")).groupBy("tree.ancestor")
  if (filterIds) counts.whereIn("tree.ancestor", filterIds)
  const query = db("blog_term as t").whereNull("t.deleted_at").leftJoin(counts.as("c"), "t.id", "c.ancestor")
    .select(...termFields, db.raw("coalesce(c.n, 0) as count"))
  if (filterIds) query.whereIn("t.id", filterIds)
  return query
}

export async function listTerms(db: DB, { kind, input, actor }: Command) {
  const { q, slug } = (input ?? {}) as HttpTypes.BlogTermParams
  const query = terms(db, actor).where("t.kind", kind!).orderBy(["t.normalized_name", "t.id"])
  if (q) query.whereRaw("strpos(t.normalized_name, ?) > 0", [normalize(q)])
  if (slug) query.where("t.slug", slug)
  const { rows, ...meta } = await page(query, input ?? {})
  return { terms: rows, ...meta }
}

type Revision = { id: string; content: HttpTypes.BlogContent; editor_id: string; created_at: string }

// The document never changes. Live taxonomy membership is projected from the revision pivot.
export async function revisions(db: DB, ids: string[], products = true) {
  const records: Revision[] = await db("blog_revision").whereIn("id", ids).whereNull("deleted_at")
  const links = await db("blog_revision_term as rt").join("blog_term as t", "rt.term_id", "t.id")
    .whereIn("rt.revision_id", ids).whereNull("t.deleted_at").whereNull("rt.deleted_at")
    .select("rt.revision_id", "t.id", "t.kind").orderBy("t.id")
  const result = new Map<string, HttpTypes.AdminBlogRevision>()
  for (const { id, editor_id, created_at, content } of records) {
    result.set(id, { ...content, id, editor_id, created_at, category_ids: [], tag_ids: [],
      product_ids: products ? content.product_ids : [] })
  }
  for (const link of links) {
    const revision = result.get(link.revision_id)!
    const field = link.kind === "categories" ? "category_ids" : "tag_ids"
    revision[field].push(link.id)
  }
  return result
}

export async function adminPosts(db: DB, actor: Actor, input: HttpTypes.AdminBlogPostParams, id?: string) {
  if (id) {
    const exists = await db("blog_post")
      .where({ id })
      .whereNull("deleted_at")
      .first<{ owner_id: string }>("owner_id")
    if (!exists) throw missing()
    if (!actor.access?.any && exists.owner_id !== actor.id) {
      throw new MedusaError(MedusaError.Types.FORBIDDEN, "Blog access denied")
    }
  }
  const query = articles(db, actor).select("p.*").orderBy("p.updated_at", "desc").orderBy("p.id", "desc")
  if (id) query.where("p.id", id)
  else {
    const { owner_id, status, q, category_id, tag_id } = input
    query.where("p.trashed", status === "trash")
    if (owner_id) query.where("p.owner_id", owner_id)
    if (q) query.whereRaw("strpos(r.search_text, ?) > 0", [normalize(q)])
    if (status === "published") query.whereNotNull("p.published_id")
    if (status === "scheduled") query.whereNotNull("p.scheduled_id")
    if (status === "changed") query.whereRaw("p.draft_id <> coalesce(p.published_id, p.scheduled_id)")
    if (status === "draft") query.whereNull("p.scheduled_id").whereNull("p.published_id")
    for (const term of [category_id, tag_id]) {
      if (term) query.whereRaw(`r.id in (select revision_id from (${ancestry}) a where ancestor = ?)`, [term])
    }
  }
  const { rows, ...meta } = await page(query, input)
  const drafts = await revisions(db, rows.map((row) => row.draft_id), actor.access!.products)
  const posts = rows.map(({ draft_id, ...post }) => ({ ...post, draft: drafts.get(draft_id) }))
  if (!id) return { posts, ...meta }
  if (!posts.length) throw missing()
  return { post: posts[0] }
}

export async function storePosts(db: DB, { id, input = {} }: Command) {
  const { q, category, tag, featured } = input as HttpTypes.StoreBlogPostParams
  const query = articles(db).select(
    "p.id",
    "p.published_at",
    db.raw("greatest(p.published_at, r.created_at) as updated_at"),
    "r.id as revision_id",
    id ? "r.content" : db.raw("r.content - 'body' - 'product_ids' as content")
  )
    .orderBy("p.published_at", "desc").orderBy("p.id", "desc")
  if (id) query.whereRaw("r.content->>'slug' = ?", [id])
  if (q) query.whereRaw("strpos(r.search_text, ?) > 0", [normalize(q)])
  if (featured !== undefined) query.whereRaw("(r.content->>'featured')::boolean = ?", [featured])
  for (const [kind, slug] of [["categories", category], ["tags", tag]] as const) {
    if (slug) query.whereRaw(`r.id in (select a.revision_id from (${ancestry}) a
      join blog_term t on a.ancestor = t.id where t.kind = ? and t.slug = ?)`, [kind, slug])
  }
  const { rows, ...meta } = await page(query, input)
  if (!rows.length) {
    if (id) throw missing()
    return { posts: [], ...meta }
  }
  const rawLinks: { revision_id: string; term_id: string }[] = await db("blog_revision_term as rt")
    .join("blog_term as t", "rt.term_id", "t.id")
    .whereNull("rt.deleted_at")
    .whereNull("t.deleted_at")
    .whereIn("rt.revision_id", rows.map((row) => row.revision_id))
    .select("rt.revision_id", "rt.term_id")
  const termIds = [...new Set(rawLinks.map((link) => link.term_id))]
  const termRows: (HttpTypes.BlogTerm & { kind: string })[] = termIds.length
    ? await terms(db, undefined, termIds).select("t.kind").orderBy(["t.name", "t.id"])
    : []
  const termById = new Map(termRows.map((term) => [term.id, term]))
  const links = rawLinks
    .map(({ revision_id, term_id }) => ({ revision_id, term: termById.get(term_id) }))
    .filter((entry): entry is { revision_id: string; term: HttpTypes.BlogTerm & { kind: string } } => Boolean(entry.term))
    .sort((a, b) => a.term.name.localeCompare(b.term.name) || a.term.id.localeCompare(b.term.id))
  const posts = rows.map((row) => {
    const c: HttpTypes.BlogContent = row.content
    const assigned = (kind: string) => links
      .filter((entry) => entry.revision_id === row.revision_id && entry.term.kind === kind)
      .map(({ term: { kind: _kind, ...term } }) => term)
    return {
      id: row.id, published_at: row.published_at, updated_at: row.updated_at, title: c.title, slug: c.slug, excerpt: c.excerpt,
      author_name: c.author_name, cover_url: c.cover_url, cover_alt: c.cover_alt, featured: c.featured,
      comments_open: c.comments_open, seo_title: c.seo_title, seo_description: c.seo_description,
      ...(c.seo ? { seo: c.seo } : {}),
      categories: assigned("categories"), tags: assigned("tags"),
      ...(id ? { body: c.body, product_ids: c.product_ids } : {}),
    }
  })
  return id ? { post: posts[0] } : { posts, ...meta }
}
