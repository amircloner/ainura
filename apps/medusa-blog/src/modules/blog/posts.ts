import type { HttpTypes } from "@medusajs/framework/types"
import { generateEntityId, MedusaError } from "@medusajs/framework/utils"
import {
  type Actor,
  adminPosts,
  conflict,
  type DB,
  invalid,
  missing,
  page,
  requireAccess,
  revisions,
} from "./queries"
import {
  attachDefaultRevisionCategory,
  canonicalContent,
  defaultContent,
  hasBodyContent,
  insertRevision,
  liveRevisionTerms,
  lockPost,
  normalizeSeo,
  type StoredContent,
  syncSlugs,
  validateTermIds,
} from "./shared"
import { slugSchema } from "./validation"

function validatePublishable(content: StoredContent) {
  if (!content.title.trim()) {
    throw invalid("Post title is required before publishing")
  }
  if (!slugSchema.safeParse(content.slug).success) {
    throw invalid("A valid post slug is required before publishing")
  }
  if (!hasBodyContent(content.body)) {
    throw invalid("Post body cannot be empty when publishing")
  }
  if (content.cover_url && !content.cover_alt.trim()) {
    throw invalid("Alternative text is required when a cover image is set")
  }
}

export async function assertCanUpdatePost(
  db: DB,
  actor: Actor,
  id: string,
  input: HttpTypes.AdminUpdateBlogPost
) {
  requireAccess(actor.access?.update)
  const post = await db("blog_post")
    .where({ id })
    .whereNull("deleted_at")
    .first<{ id: string; owner_id: string; version: number }>(
      "id",
      "owner_id",
      "version"
    )
  if (!post) throw missing()
  if (!actor.access?.any && post.owner_id !== actor.id) {
    throw new MedusaError(MedusaError.Types.FORBIDDEN, "Blog access denied")
  }
  if (input.owner_id !== undefined && input.owner_id !== post.owner_id) {
    requireAccess(actor.access?.any)
  }
  if (input.product_ids !== undefined && !actor.access?.products) {
    throw new MedusaError(
      MedusaError.Types.FORBIDDEN,
      "Product read permission required to change related products"
    )
  }
  if (post.version !== input.version) {
    throw conflict("Post was modified by another request. Reload and retry.")
  }
  return { ok: true }
}

export async function createPost(
  db: DB,
  actor: Actor,
  input: HttpTypes.AdminCreateBlogPost
) {
  if (input.product_ids !== undefined && !actor.access?.products) {
    throw new MedusaError(
      MedusaError.Types.FORBIDDEN,
      "Product read permission required to assign related products"
    )
  }
  const categoryIds = input.category_ids ?? []
  const tagIds = input.tag_ids ?? []
  await validateTermIds(db, "categories", categoryIds)
  await validateTermIds(db, "tags", tagIds)

  const postId = generateEntityId(undefined, "blog")
  const content = defaultContent(input)
  const draftId = await insertRevision(
    db,
    postId,
    actor.id,
    content,
    categoryIds,
    tagIds
  )
  await db("blog_post").insert({
    id: postId,
    owner_id: actor.id,
    version: 1,
    draft_id: draftId,
    trashed: false,
  })
  return await adminPosts(db, actor, {}, postId)
}

export async function updatePost(
  db: DB,
  actor: Actor,
  id: string,
  input: HttpTypes.AdminUpdateBlogPost
) {
  const post = await lockPost(db, id, actor)
  if (input.owner_id !== undefined && input.owner_id !== post.owner_id) {
    requireAccess(actor.access?.any)
  }
  if (input.product_ids !== undefined && !actor.access?.products) {
    throw new MedusaError(
      MedusaError.Types.FORBIDDEN,
      "Product read permission required to change related products"
    )
  }
  if (post.version !== input.version) {
    throw conflict("Post was modified by another request. Reload and retry.")
  }

  const currentRow = await db("blog_revision")
    .where({ id: post.draft_id, post_id: post.id })
    .whereNull("deleted_at")
    .first<{ content: StoredContent }>("content")
  if (!currentRow) throw missing()

  const currentTerms = await liveRevisionTerms(db, post.draft_id)
  const nextCategoryIds = input.category_ids ?? currentTerms.category_ids
  const nextTagIds = input.tag_ids ?? currentTerms.tag_ids
  if (input.category_ids !== undefined) {
    await validateTermIds(db, "categories", nextCategoryIds)
  }
  if (input.tag_ids !== undefined) {
    await validateTermIds(db, "tags", nextTagIds)
  }

  const base = defaultContent(currentRow.content)
  // Full replacement: omitting a field inside `seo` clears it back to its default.
  const seo = input.seo !== undefined ? normalizeSeo(input.seo) : base.seo
  const next: StoredContent = {
    title: input.title ?? base.title,
    slug: input.slug ?? base.slug,
    excerpt: input.excerpt ?? base.excerpt,
    author_name: input.author_name ?? base.author_name,
    seo_title: input.seo_title ?? base.seo_title,
    seo_description: input.seo_description ?? base.seo_description,
    ...(seo ? { seo } : {}),
    cover_url: input.cover_url ?? base.cover_url,
    cover_alt: input.cover_alt ?? base.cover_alt,
    body: input.body ?? base.body,
    featured: input.featured ?? base.featured,
    comments_open: input.comments_open ?? base.comments_open,
    product_ids: input.product_ids ?? base.product_ids,
  }

  const contentChanged =
    canonicalContent(base, currentTerms.category_ids, currentTerms.tag_ids) !==
    canonicalContent(next, nextCategoryIds, nextTagIds)
  const ownerChanged =
    input.owner_id !== undefined && input.owner_id !== post.owner_id

  if (!contentChanged && !ownerChanged) {
    return await adminPosts(db, actor, {}, post.id)
  }

  const draftId = contentChanged
    ? await insertRevision(
        db,
        post.id,
        actor.id,
        next,
        nextCategoryIds,
        nextTagIds
      )
    : post.draft_id

  await db("blog_post")
    .where({ id: post.id })
    .update({
      draft_id: draftId,
      owner_id: input.owner_id ?? post.owner_id,
      version: post.version + 1,
      updated_at: db.fn.now(),
    })

  return await adminPosts(db, actor, {}, post.id)
}

export async function listRevisions(
  db: DB,
  actor: Actor,
  id: string,
  input: HttpTypes.BlogListParams
) {
  const post = await db("blog_post")
    .where({ id })
    .whereNull("deleted_at")
    .first<{ id: string; owner_id: string }>("id", "owner_id")
  if (!post) throw missing()
  if (!actor.access?.any && post.owner_id !== actor.id) {
    throw new MedusaError(MedusaError.Types.FORBIDDEN, "Blog access denied")
  }
  const query = db("blog_revision")
    .where({ post_id: post.id })
    .whereNull("deleted_at")
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .select("id")
  const { rows, ...meta } = await page(query, input)
  const map = await revisions(
    db,
    rows.map((row: { id: string }) => row.id),
    actor.access?.products ?? false
  )
  return {
    revisions: rows.map((row: { id: string }) => map.get(row.id)!),
    ...meta,
  }
}

export async function postAction(
  db: DB,
  actor: Actor,
  id: string,
  action: HttpTypes.AdminBlogAction,
  input: HttpTypes.AdminBlogActionPayload
) {
  if (
    ["publish", "schedule", "unpublish", "cancel-schedule"].includes(action)
  ) {
    requireAccess(actor.access?.publish)
  } else if (action === "trash") {
    requireAccess(actor.access?.delete)
  } else {
    requireAccess(actor.access?.update)
  }

  const post = await lockPost(db, id, actor)
  if (post.version !== input.version) {
    throw conflict("Post was modified by another request. Reload and retry.")
  }

  if (action === "trash" || action === "restore" || action === "unpublish") {
    if (action === "trash" && (post.published_id || post.scheduled_id)) {
      requireAccess(actor.access?.publish)
    }
    if (action === "restore" && !post.trashed) {
      throw invalid("Only trashed posts can be restored")
    }
    await db("blog_post")
      .where({ id: post.id })
      .update({
        ...(action !== "unpublish" && { trashed: action === "trash" }),
        published_id: null,
        published_at: null,
        scheduled_id: null,
        scheduled_at: null,
        version: post.version + 1,
        updated_at: db.fn.now(),
      })
    await syncSlugs(db, post.id, [])
    return await adminPosts(db, actor, {}, post.id)
  }

  if (action === "cancel-schedule") {
    await db("blog_post").where({ id: post.id }).update({
      scheduled_id: null,
      scheduled_at: null,
      version: post.version + 1,
      updated_at: db.fn.now(),
    })
    await syncSlugs(db, post.id, [post.published_id])
    return await adminPosts(db, actor, {}, post.id)
  }

  if (post.trashed) {
    throw invalid("Restore the post from trash before performing this action")
  }

  const revision = await db("blog_revision")
    .where({ id: input.revision_id!, post_id: post.id })
    .whereNull("deleted_at")
    .first<{ id: string; content: StoredContent }>("id", "content")
  if (!revision) {
    throw invalid("Revision does not belong to this post")
  }

  if (action === "restore-revision") {
    const liveTerms = await liveRevisionTerms(db, revision.id)
    const draftId = await insertRevision(
      db,
      post.id,
      actor.id,
      defaultContent(revision.content),
      liveTerms.category_ids,
      liveTerms.tag_ids
    )
    await db("blog_post").where({ id: post.id }).update({
      draft_id: draftId,
      version: post.version + 1,
      updated_at: db.fn.now(),
    })
    return await adminPosts(db, actor, {}, post.id)
  }

  validatePublishable(defaultContent(revision.content))
  if (post.scheduled_id && !input.replace) {
    throw conflict(
      "A scheduled revision already exists. Confirm replacement to continue."
    )
  }
  if (action === "schedule") {
    const target = new Date(input.scheduled_at!)
    if (
      !Number.isFinite(target.getTime()) ||
      target.getTime() <= new Date(post.db_now).getTime()
    ) {
      throw invalid("Scheduled time must be in the future")
    }
  }

  await attachDefaultRevisionCategory(db, revision.id)

  if (action === "publish") {
    await syncSlugs(db, post.id, [revision.id])
    await db("blog_post").where({ id: post.id }).update({
      published_id: revision.id,
      published_at: post.db_now,
      scheduled_id: null,
      scheduled_at: null,
      version: post.version + 1,
      updated_at: db.fn.now(),
    })
  } else {
    await syncSlugs(db, post.id, [post.published_id, revision.id])
    await db("blog_post").where({ id: post.id }).update({
      scheduled_id: revision.id,
      scheduled_at: input.scheduled_at!,
      version: post.version + 1,
      updated_at: db.fn.now(),
    })
  }
  return await adminPosts(db, actor, {}, post.id)
}
