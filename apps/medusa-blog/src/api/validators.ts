import type { HttpTypes } from "@medusajs/framework/types"
import { z } from "@medusajs/framework/zod"
import { contentSchema, slugSchema, termSchema } from "../modules/blog/validation"
import { storeQuery } from "./store/blog/query-config"

export const blogId = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
export const emptyQuery = z.strictObject({})
const integer = z.string().regex(/^\d+$/).transform(Number)
const fields = z.string().min(1).max(2048)
const list = z.strictObject({
  limit: integer.pipe(z.int().min(1).max(100)).default(20),
  offset: integer.pipe(z.int().min(0).max(2147483647)).default(0),
  q: z.string().trim().max(240).regex(/^[^\0]*$/).optional(),
  fields: fields.optional(),
})
const terms = list.extend({ slug: slugSchema.optional() })

// Medusa drops unknown fields. Fail closed instead of returning a misleading partial result.
function publicFields({ allowed }: { allowed: string[] }) {
  return fields.refine((value) => value.split(",").every((field) =>
    allowed.includes(field.replace(/^[+ -]/, ""))
  ), "Invalid blog field").optional()
}

export const storePosts = list.extend({
  fields: publicFields(storeQuery.posts),
  category: slugSchema.optional(),
  tag: slugSchema.optional(),
  featured: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
})
export const storePost = z.strictObject({ fields: publicFields(storeQuery.post) })
export const storeTerms = terms.extend({ fields: publicFields(storeQuery.terms) })
export const storeComments = list.extend({ fields: publicFields(storeQuery.comments) })
export const commentBody = z.strictObject({
  body: z.string().trim().min(1).max(2000).refine(
    (value) => !/[\x00-\x08\x0b\x0c\x0e-\x1f]|<\/?[a-z!][^>]*>/i.test(value),
    "Expected plain text"
  ),
})

const version = z.int().positive()
const versioned = z.strictObject({ version })
const revision = versioned.extend({ revision_id: blogId })
const publish = revision.extend({ replace: z.boolean().optional() })
const schedule = publish.extend({
  scheduled_at: z.iso.datetime({ offset: true }).transform((s) => new Date(s).toISOString()),
})
export const postActions = {
  publish: { policy: "publish", schema: publish },
  schedule: { policy: "publish", schema: schedule },
  unpublish: { policy: "publish", schema: versioned },
  "cancel-schedule": { policy: "publish", schema: versioned },
  trash: { policy: "delete", schema: versioned },
  restore: { policy: "update", schema: versioned },
  "restore-revision": { policy: "update", schema: revision },
} as const satisfies Record<HttpTypes.AdminBlogAction, { policy: string; schema: z.ZodType }>

export const adminRules = {
  ...postActions,
  list: {
    policy: "read",
    schema: list.extend({
      owner_id: blogId.optional(),
      category_id: blogId.optional(),
      tag_id: blogId.optional(),
      status: z.enum(["draft", "published", "scheduled", "trash", "changed"]).optional(),
    }),
  },
  retrieve: { policy: "read", schema: emptyQuery },
  preview: { policy: "read", schema: emptyQuery },
  revisions: { policy: "read", schema: list },
  create: { policy: "create", schema: contentSchema },
  update: { policy: "update", schema: contentSchema.extend({ version, owner_id: blogId.optional() }) },
  terms: { policy: "terms", schema: terms },
  "create-term": { policy: "taxonomy", schema: termSchema },
  "update-term": {
    policy: "taxonomy",
    schema: termSchema.partial().refine((value) => Object.keys(value).length > 0, "Empty term update"),
  },
  "delete-term": { policy: "taxonomy", schema: emptyQuery },
  comments: {
    policy: "comments",
    schema: list.extend({
      status: z.enum(["pending", "approved", "rejected"]).optional(),
      post_id: blogId.optional(),
    }),
  },
  moderate: {
    policy: "comments",
    schema: z.union([commentBody, z.strictObject({ status: z.enum(["approved", "rejected"]) })]),
  },
} as const
