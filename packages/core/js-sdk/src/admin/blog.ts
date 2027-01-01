import type { HttpTypes } from "@medusajs/types"
import type { Client } from "../client.js"
import type { ClientHeaders } from "../types.js"

/** Manage posts, categories, tags and comments with the optional blog module. */
export class Blog {
  constructor(private client: Client) {}

  /**
   * Retrieve the current admin user's blog capabilities.
   *
   * @example
   * const { access } = await sdk.admin.blog.access()
   */
  async access(headers?: ClientHeaders) {
    return this.client.fetch<HttpTypes.AdminBlogAccessResponse>(
      "/admin/blog/access",
      { headers, cache: "no-store" }
    )
  }

  /**
   * List posts visible to the current user, optionally filtered by editorial state.
   *
   * @example
   * const { posts, count } = await sdk.admin.blog.list({ status: "scheduled" })
   */
  async list(query?: HttpTypes.AdminBlogPostParams, headers?: ClientHeaders) {
    return this.client.fetch<HttpTypes.AdminBlogPostListResponse>(
      "/admin/blog/posts",
      { query, headers, cache: "no-store" }
    )
  }

  /**
   * Retrieve a post's draft, version and publication state by ID.
   *
   * @example
   * const { post } = await sdk.admin.blog.retrieve("post_123")
   */
  async retrieve(id: string, headers?: ClientHeaders) {
    return this.client.fetch<HttpTypes.AdminBlogPostResponse>(
      `/admin/blog/posts/${encodeURIComponent(id)}`,
      { headers, cache: "no-store" }
    )
  }

  /**
   * Create an unpublished draft owned by the current user.
   *
   * @example
   * const { post } = await sdk.admin.blog.create({ title: "Spring guide" })
   */
  async create(body: HttpTypes.AdminCreateBlogPost, headers?: ClientHeaders) {
    return this.client.fetch<HttpTypes.AdminBlogPostResponse>(
      "/admin/blog/posts",
      { method: "POST", body, headers }
    )
  }

  /**
   * Save draft changes against the last known version without publishing them.
   *
   * @example
   * const { post } = await sdk.admin.blog.update("post_123", { version: 2, featured: true })
   */
  async update(
    id: string,
    body: HttpTypes.AdminUpdateBlogPost,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminBlogPostResponse>(
      `/admin/blog/posts/${encodeURIComponent(id)}`,
      { method: "POST", body, headers }
    )
  }

  /**
   * Retrieve the saved draft for a private, uncached preview.
   *
   * @example
   * const { post } = await sdk.admin.blog.preview("post_123")
   */
  async preview(id: string, headers?: ClientHeaders) {
    return this.client.fetch<HttpTypes.AdminBlogPostResponse>(
      `/admin/blog/posts/${encodeURIComponent(id)}/preview`,
      { headers, cache: "no-store" }
    )
  }

  /**
   * List a post's saved revisions.
   *
   * @example
   * const { revisions } = await sdk.admin.blog.listRevisions("post_123", { limit: 10 })
   */
  async listRevisions(
    id: string,
    query?: HttpTypes.BlogListParams,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminBlogRevisionListResponse>(
      `/admin/blog/posts/${encodeURIComponent(id)}/revisions`,
      { query, headers, cache: "no-store" }
    )
  }

  /**
   * Change publication or trash state, or restore a revision as a new draft.
   * Supply the current post version and explicitly confirm schedule replacement.
   *
   * @example
   * const { post } = await sdk.admin.blog.action("post_123", "schedule", {
   *   version: 3,
   *   revision_id: "rev_2",
   *   scheduled_at: "2027-01-02T05:30:00Z",
   * })
   */
  async action(
    id: string,
    action: HttpTypes.AdminBlogAction,
    body: HttpTypes.AdminBlogActionPayload,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminBlogPostResponse>(
      `/admin/blog/posts/${encodeURIComponent(id)}/${action}`,
      { method: "POST", body, headers }
    )
  }

  /**
   * List categories or tags, optionally by slug.
   *
   * @example
   * const { terms } = await sdk.admin.blog.listTerms("categories", { slug: "news" })
   */
  async listTerms(
    kind: HttpTypes.BlogTermKind,
    query?: HttpTypes.BlogTermParams,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.BlogTermListResponse>(
      `/admin/blog/${kind}`,
      { query, headers, cache: "no-store" }
    )
  }

  /**
   * Create a blog category or tag. Only categories can have a parent.
   *
   * @example
   * const { term } = await sdk.admin.blog.createTerm("tags", { name: "Spring" })
   */
  async createTerm(
    kind: HttpTypes.BlogTermKind,
    body: HttpTypes.AdminCreateBlogTerm,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminBlogTermResponse>(
      `/admin/blog/${kind}`,
      { method: "POST", body, headers }
    )
  }

  /**
   * Update a category or tag across the blog, including published archives.
   *
   * @example
   * const { term } = await sdk.admin.blog.updateTerm("categories", "cat_123", { parent_id: null })
   */
  async updateTerm(
    kind: HttpTypes.BlogTermKind,
    id: string,
    body: HttpTypes.AdminUpdateBlogTerm,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminBlogTermResponse>(
      `/admin/blog/${kind}/${encodeURIComponent(id)}`,
      { method: "POST", body, headers }
    )
  }

  /**
   * Delete a category or tag. Choose a replacement before deleting a default category.
   *
   * @example
   * const { deleted } = await sdk.admin.blog.deleteTerm("tags", "tag_123")
   */
  async deleteTerm(
    kind: HttpTypes.BlogTermKind,
    id: string,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminBlogTermDeleteResponse>(
      `/admin/blog/${kind}/${encodeURIComponent(id)}`,
      { method: "DELETE", headers }
    )
  }

  /**
   * List comments by post or moderation status.
   *
   * @example
   * const { comments } = await sdk.admin.blog.listComments({ status: "pending" })
   */
  async listComments(
    query?: HttpTypes.AdminBlogCommentParams,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminBlogCommentListResponse>(
      "/admin/blog/comments",
      { query, headers, cache: "no-store" }
    )
  }

  /**
   * Approve or reject a comment, or reply to an approved comment.
   *
   * @example
   * await sdk.admin.blog.moderate("comment_123", { status: "approved" })
   * await sdk.admin.blog.moderate("comment_123", { body: "Thanks for reading!" })
   */
  async moderate(
    id: string,
    body: HttpTypes.AdminModerateBlogComment,
    headers?: ClientHeaders
  ) {
    return this.client.fetch<HttpTypes.AdminBlogCommentResponse>(
      `/admin/blog/comments/${encodeURIComponent(id)}`,
      { method: "POST", body, headers }
    )
  }
}
