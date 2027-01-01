import type { BlogListResponse } from "../common"
import type {
  StoreBlogComment,
  StoreBlogPost,
  StoreBlogPostSummary,
} from "./entities"

/** A page of published post summaries. */
export interface StoreBlogPostListResponse extends BlogListResponse {
  posts: StoreBlogPostSummary[]
}

/** A published post retrieved by slug. */
export interface StoreBlogPostResponse {
  post: StoreBlogPost
}

/** A page of approved comments and their replies. */
export interface StoreBlogCommentListResponse extends BlogListResponse {
  comments: StoreBlogComment[]
}

/** A customer submission awaits moderation and is not public yet. */
export interface StoreBlogCommentResponse {
  status: "pending"
}
