import type { BlogContent } from "../common"

/** Initial draft content. The server assigns the post owner. */
export type AdminCreateBlogPost = Partial<BlogContent>

/** A partial draft edit against the last known post version. */
export type AdminUpdateBlogPost = Partial<BlogContent> & {
  version: number
  owner_id?: string
}

/** Publication, trash and revision operations available on a post. */
export type AdminBlogAction =
  | "publish"
  | "unpublish"
  | "schedule"
  | "cancel-schedule"
  | "trash"
  | "restore"
  | "restore-revision"

/**
 * Inputs for a version-checked post action.
 *
 * @example
 * const schedule: HttpTypes.AdminBlogActionPayload = {
 *   version: 3,
 *   revision_id: "rev_2",
 *   scheduled_at: "2027-01-02T05:30:00Z",
 * }
 */
export interface AdminBlogActionPayload {
  version: number
  revision_id?: string
  /** Publication time as an ISO 8601 timestamp. */
  scheduled_at?: string
  /** Confirm replacement of an existing schedule. */
  replace?: boolean
}

/** Create a blog category or tag. Only categories can have a parent. */
export interface AdminCreateBlogTerm {
  name: string
  slug?: string
  description?: string
  parent_id?: string | null
  is_default?: boolean
}

/** Edit a term. Set `parent_id` to null to move a category to the root. */
export type AdminUpdateBlogTerm = Partial<AdminCreateBlogTerm>

/** Approve or reject a comment, or reply to an approved comment. */
export type AdminModerateBlogComment =
  { status: "approved" | "rejected" } | { body: string }
