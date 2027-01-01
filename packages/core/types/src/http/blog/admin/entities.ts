import type { BlogContent } from "../common"
import type { StoreBlogComment } from "../store/entities"

/** Blog capabilities of the current admin user. */
export interface AdminBlogAccess {
  read: boolean
  create: boolean
  update: boolean
  delete: boolean
  /** Whether access extends to posts owned by other users. */
  any: boolean
  publish: boolean
  taxonomy: boolean
  comments: boolean
  products: boolean
}

/** A saved snapshot, including the user who edited it. */
export interface AdminBlogRevision extends BlogContent {
  id: string
  created_at: string
  editor_id: string
}

/** A post's current draft and its independently selected public and scheduled revisions. */
export interface AdminBlogPost {
  id: string
  owner_id: string
  updated_at: string
  /** Supply this version when updating the post or applying an action. */
  version: number
  trashed: boolean
  draft: AdminBlogRevision
  published_id: string | null
  scheduled_id: string | null
  scheduled_at: string | null
  published_at: string | null
}

/** A comment in the admin moderation queue. */
export interface AdminBlogComment extends StoreBlogComment {
  post_id: string
  status: "pending" | "approved" | "rejected"
}
