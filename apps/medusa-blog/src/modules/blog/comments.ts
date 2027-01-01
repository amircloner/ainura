import type { HttpTypes } from "@medusajs/framework/types"
import { generateEntityId, MedusaError } from "@medusajs/framework/utils"
import {
  type Actor,
  articles,
  conflict,
  type DB,
  invalid,
  missing,
  page,
} from "./queries"
import type { CommentRow, StoredContent } from "./shared"
import { normalize } from "./validation"

const commentFields = [
  "id",
  "post_id",
  "parent_id",
  "customer_id",
  "body",
  "status",
  "created_at",
] as const

export async function listStoreComments(
  db: DB,
  slug: string,
  input: HttpTypes.BlogListParams
) {
  const post = await articles(db)
    .whereRaw("r.content->>'slug' = ?", [slug])
    .first<{ id: string }>("p.id")
  if (!post) throw missing()

  const query = db("blog_comment")
    .where({ post_id: post.id, status: "approved" })
    .whereNull("parent_id")
    .whereNull("deleted_at")
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .select(...commentFields)
  const { rows, ...meta } = await page(query, input)
  const top = rows as CommentRow[]
  const replies: CommentRow[] = top.length
    ? await db("blog_comment")
        .whereIn(
          "parent_id",
          top.map((item) => item.id)
        )
        .where({ post_id: post.id, status: "approved" })
        .whereNull("deleted_at")
        .orderBy("created_at", "asc")
        .orderBy("id", "asc")
        .select(...commentFields)
    : []
  return {
    comments: top.map((comment) => ({
      ...comment,
      replies: replies.filter((reply) => reply.parent_id === comment.id),
    })),
    ...meta,
  }
}

export async function createComment(
  db: DB,
  slug: string,
  actor: Actor,
  input: HttpTypes.StoreCreateBlogComment
) {
  const post = await articles(db)
    .whereRaw("r.content->>'slug' = ?", [slug])
    .first<{ id: string; content: StoredContent }>("p.id", "r.content")
  if (!post) throw missing()
  if (!post.content.comments_open) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Comments are closed for this post"
    )
  }

  await db.raw("select pg_advisory_xact_lock(hashtext(?))", [
    `ainura_blog_comment:${actor.id}`,
  ])

  const duplicate = await db("blog_comment")
    .where({ post_id: post.id, customer_id: actor.id, body: input.body })
    .whereNull("deleted_at")
    .whereRaw("created_at >= now() - interval '24 hours'")
    .first("id")
  if (duplicate) {
    throw conflict("You already submitted this comment recently")
  }

  const recent = await db("blog_comment")
    .where({ customer_id: actor.id })
    .whereNull("deleted_at")
    .whereRaw("created_at >= now() - interval '10 minutes'")
    .select(
      db.raw("count(*)::int as n"),
      db.raw("max(created_at) as last_at"),
      db.raw("now() as db_now")
    )
    .first<{ n: number; last_at: Date | null; db_now: Date }>()

  if (
    recent &&
    (recent.n >= 5 ||
      (recent.last_at &&
        new Date(recent.db_now).getTime() -
          new Date(recent.last_at).getTime() <
          15000))
  ) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Please wait before submitting another comment",
      "rate_limited"
    )
  }

  await db("blog_comment").insert({
    id: generateEntityId(undefined, "bcmt"),
    post_id: post.id,
    parent_id: null,
    customer_id: actor.id,
    body: input.body,
    status: "pending",
  })
  return { status: "pending" as const }
}

export async function listAdminComments(
  db: DB,
  input: HttpTypes.AdminBlogCommentParams
) {
  const query = db("blog_comment")
    .whereNull("parent_id")
    .whereNull("deleted_at")
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .select(...commentFields)
  if (input.post_id) query.where({ post_id: input.post_id })
  if (input.status) query.where({ status: input.status })
  if (input.q) {
    // Normalize Arabic/Persian letters and ZWNJ on both sides for consistent search.
    const needle = normalize(input.q)
    if (needle) {
      query.whereRaw(
        "strpos(lower(regexp_replace(replace(replace(replace(body, 'ي', 'ی'), 'ى', 'ی'), 'ك', 'ک'), '[\\s\\u200c]+', ' ', 'g')), ?) > 0",
        [needle]
      )
    }
  }
  const { rows, ...meta } = await page(query, input)
  const top = rows as CommentRow[]
  const replies: CommentRow[] = top.length
    ? await db("blog_comment")
        .whereIn(
          "parent_id",
          top.map((item) => item.id)
        )
        .whereNull("deleted_at")
        .orderBy("created_at", "asc")
        .orderBy("id", "asc")
        .select(...commentFields)
    : []
  return {
    comments: top.map((comment) => ({
      ...comment,
      replies: replies.filter((reply) => reply.parent_id === comment.id),
    })),
    ...meta,
  }
}

export async function moderateComment(
  db: DB,
  id: string,
  input: HttpTypes.AdminModerateBlogComment
) {
  const target: CommentRow | undefined = await db("blog_comment")
    .where({ id })
    .whereNull("deleted_at")
    .forUpdate()
    .first(...commentFields)
  if (!target) throw missing()

  if ("body" in input) {
    if (target.parent_id || target.status !== "approved") {
      throw invalid("Replies are only allowed under approved top-level comments")
    }
    const replyId = generateEntityId(undefined, "bcmt")
    await db("blog_comment").insert({
      id: replyId,
      post_id: target.post_id,
      parent_id: target.id,
      customer_id: null,
      body: input.body,
      status: "approved",
    })
    const reply = await db("blog_comment")
      .where({ id: replyId })
      .first<CommentRow>(...commentFields)
    return { comment: { ...reply!, replies: [] } }
  }

  await db("blog_comment")
    .where({ id: target.id })
    .update({ status: input.status, updated_at: db.fn.now() })
  const replies: CommentRow[] = await db("blog_comment")
    .where({ parent_id: target.id })
    .whereNull("deleted_at")
    .orderBy("created_at", "asc")
    .orderBy("id", "asc")
    .select(...commentFields)
  return { comment: { ...target, status: input.status, replies } }
}
