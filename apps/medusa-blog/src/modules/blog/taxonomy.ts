import type { HttpTypes } from "@medusajs/framework/types"
import { generateEntityId } from "@medusajs/framework/utils"
import { conflict, type DB, invalid, missing, terms } from "./queries"
import {
  ensureDefaultCategory,
  isUniqueError,
  lockTaxonomy,
  type TermRow,
} from "./shared"
import { normalize, slugify, slugSchema } from "./validation"

async function validateParentCategory(
  db: DB,
  parentId: string,
  selfId?: string
) {
  if (selfId && parentId === selfId) {
    throw invalid("A category cannot be its own parent")
  }
  const visited = new Set<string>(selfId ? [selfId] : [])
  let current: string | null = parentId
  while (current) {
    if (visited.has(current)) {
      throw invalid("Category hierarchy cannot contain cycles")
    }
    visited.add(current)
    const row: { parent_id: string | null } | undefined = await db("blog_term")
      .where({ id: current, kind: "categories" })
      .whereNull("deleted_at")
      .first("parent_id")
    if (!row) throw invalid("Parent category not found")
    current = row.parent_id
  }
}

async function fetchTermWithCount(
  db: DB,
  id: string,
  kind: HttpTypes.BlogTermKind
) {
  const row = await terms(
    db,
    {
      id: "",
      access: {
        read: true,
        create: false,
        update: false,
        delete: false,
        any: true,
        publish: false,
        taxonomy: true,
        comments: false,
        products: false,
      },
    },
    [id]
  )
    .where({ "t.kind": kind })
    .first<HttpTypes.BlogTerm>()
  if (!row) throw missing()
  return row
}

export async function createTerm(
  db: DB,
  kind: HttpTypes.BlogTermKind,
  input: HttpTypes.AdminCreateBlogTerm
) {
  await lockTaxonomy(db)
  if (kind === "tags" && input.parent_id != null) {
    throw invalid("Tags cannot have a parent")
  }
  if (kind === "tags" && input.is_default) {
    throw invalid("Tags cannot be marked as default")
  }
  if (kind === "categories" && input.parent_id) {
    await validateParentCategory(db, input.parent_id)
  }
  const slug = input.slug ?? slugify(input.name)
  if (!slug || !slugSchema.safeParse(slug).success) {
    throw invalid("A valid slug could not be generated from the term name")
  }

  const id = generateEntityId(undefined, "bterm")
  if (kind === "categories" && input.is_default) {
    await db("blog_term")
      .where({ is_default: true })
      .whereNull("deleted_at")
      .update({ is_default: false, updated_at: db.fn.now() })
  }
  try {
    await db("blog_term").insert({
      id,
      kind,
      name: input.name,
      normalized_name: normalize(input.name),
      slug,
      description: input.description ?? "",
      parent_id: kind === "categories" ? (input.parent_id ?? null) : null,
      is_default: kind === "categories" ? Boolean(input.is_default) : false,
    })
  } catch (error) {
    if (isUniqueError(error)) {
      throw conflict(
        `A ${kind === "tags" ? "tag" : "category"} with this name or slug already exists`
      )
    }
    throw error
  }
  return { term: await fetchTermWithCount(db, id, kind) }
}

export async function updateTerm(
  db: DB,
  kind: HttpTypes.BlogTermKind,
  id: string,
  input: HttpTypes.AdminUpdateBlogTerm
) {
  await lockTaxonomy(db)
  const existing = await db("blog_term")
    .where({ id, kind })
    .whereNull("deleted_at")
    .first<TermRow>()
  if (!existing) throw missing()

  if (kind === "tags" && input.parent_id != null) {
    throw invalid("Tags cannot have a parent")
  }
  if (kind === "tags" && input.is_default) {
    throw invalid("Tags cannot be marked as default")
  }
  if (kind === "categories" && input.parent_id) {
    await validateParentCategory(db, input.parent_id, id)
  }
  if (input.is_default === false && existing.is_default) {
    throw invalid("Choose another default category before unsetting this one")
  }
  if (input.slug !== undefined && !slugSchema.safeParse(input.slug).success) {
    throw invalid("Invalid slug")
  }

  if (kind === "categories" && input.is_default && !existing.is_default) {
    await db("blog_term")
      .where({ is_default: true })
      .whereNull("deleted_at")
      .update({ is_default: false, updated_at: db.fn.now() })
  }

  const patch: Record<string, unknown> = { updated_at: db.fn.now() }
  if (input.name !== undefined) {
    patch.name = input.name
    patch.normalized_name = normalize(input.name)
  }
  if (input.slug !== undefined) patch.slug = input.slug
  if (input.description !== undefined) patch.description = input.description
  if (kind === "categories" && input.parent_id !== undefined) {
    patch.parent_id = input.parent_id
  }
  if (kind === "categories" && input.is_default !== undefined) {
    patch.is_default = input.is_default
  }

  try {
    await db("blog_term").where({ id }).update(patch)
  } catch (error) {
    if (isUniqueError(error)) {
      throw conflict(
        `A ${kind === "tags" ? "tag" : "category"} with this name or slug already exists`
      )
    }
    throw error
  }
  return { term: await fetchTermWithCount(db, id, kind) }
}

export async function deleteTerm(
  db: DB,
  kind: HttpTypes.BlogTermKind,
  id: string
) {
  await lockTaxonomy(db)
  const existing = await db("blog_term")
    .where({ id, kind })
    .whereNull("deleted_at")
    .first<TermRow>()
  if (!existing) throw missing()
  if (existing.is_default) {
    throw invalid(
      "Choose a replacement default category before deleting this category"
    )
  }

  if (kind === "categories") {
    const fallbackId = await ensureDefaultCategory(db)
    await db("blog_term")
      .where({ parent_id: id, kind: "categories" })
      .whereNull("deleted_at")
      .update({ parent_id: existing.parent_id, updated_at: db.fn.now() })

    const affected: { revision_id: string }[] = await db("blog_revision_term")
      .where({ term_id: id })
      .whereNull("deleted_at")
      .select("revision_id")

    await db("blog_revision_term")
      .where({ term_id: id })
      .whereNull("deleted_at")
      .update({ deleted_at: db.fn.now(), updated_at: db.fn.now() })

    if (affected.length) {
      const revIds = affected.map((row) => row.revision_id)
      const remaining = new Set(
        (
          await db("blog_revision_term as rt")
            .join("blog_term as t", "rt.term_id", "t.id")
            .whereIn("rt.revision_id", revIds)
            .where("t.kind", "categories")
            .whereNull("rt.deleted_at")
            .whereNull("t.deleted_at")
            .distinct("rt.revision_id")
        ).map((row: { revision_id: string }) => row.revision_id)
      )
      for (const revId of revIds.filter((value) => !remaining.has(value))) {
        await db.raw(
          `insert into "blog_revision_term" ("id", "revision_id", "term_id")
           values (?, ?, ?)
           on conflict ("revision_id", "term_id") where deleted_at is null do nothing`,
          [generateEntityId(undefined, "brt"), revId, fallbackId]
        )
      }
    }
  } else {
    await db("blog_revision_term")
      .where({ term_id: id })
      .whereNull("deleted_at")
      .update({ deleted_at: db.fn.now(), updated_at: db.fn.now() })
  }

  await db("blog_term")
    .where({ id })
    .update({ deleted_at: db.fn.now(), updated_at: db.fn.now() })

  return { id, deleted: true as const }
}
