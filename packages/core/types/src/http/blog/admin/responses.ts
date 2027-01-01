import type { BlogListResponse, BlogTerm } from "../common"
import type {
  AdminBlogAccess,
  AdminBlogComment,
  AdminBlogPost,
  AdminBlogRevision,
} from "./entities"

/** The current user's blog permissions. */
export interface AdminBlogAccessResponse {
  access: AdminBlogAccess
}

/** A post returned by a read, draft edit, preview or action. */
export interface AdminBlogPostResponse {
  post: AdminBlogPost
}

/** A page of posts the current user can access. */
export interface AdminBlogPostListResponse extends BlogListResponse {
  posts: AdminBlogPost[]
}

/** A page of saved revisions for one post. */
export interface AdminBlogRevisionListResponse extends BlogListResponse {
  revisions: AdminBlogRevision[]
}

/** The created or updated category or tag. */
export interface AdminBlogTermResponse {
  term: BlogTerm
}

/** Confirmation that the category or tag was deleted. */
export interface AdminBlogTermDeleteResponse {
  id: string
  deleted: true
}

/** A page of comments for moderation. */
export interface AdminBlogCommentListResponse extends BlogListResponse {
  comments: AdminBlogComment[]
}

/** The result of moderating or replying to a comment. */
export interface AdminBlogCommentResponse {
  comment: AdminBlogComment
}
