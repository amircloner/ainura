import type { BlogListParams } from "../common"
import type { AdminBlogComment } from "./entities"

/** Filter posts by owner, taxonomy IDs and editorial state. */
export interface AdminBlogPostParams extends BlogListParams {
  owner_id?: string
  category_id?: string
  tag_id?: string
  /** `changed` finds posts with unpublished changes. */
  status?: "draft" | "published" | "scheduled" | "trash" | "changed"
}

/** Filter the moderation queue by post and review status. */
export interface AdminBlogCommentParams extends BlogListParams {
  post_id?: string
  status?: AdminBlogComment["status"]
}
