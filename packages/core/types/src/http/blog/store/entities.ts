import type { BlogContent, BlogDocument, BlogTerm } from "../common"

/** A published post in an archive or search result, without its body or related products. */
export interface StoreBlogPostSummary extends Omit<
  BlogContent,
  "body" | "category_ids" | "tag_ids" | "product_ids"
> {
  id: string
  published_at: string
  updated_at?: string
  categories: BlogTerm[]
  tags: BlogTerm[]
}

/** The public revision of a post, without private draft or editor information. */
export interface StoreBlogPost extends StoreBlogPostSummary {
  body: BlogDocument
  /** Products visible in the current sales channel, in display order. */
  product_ids: string[]
}

/** A public comment and its replies, without customer identifiers. */
export interface StoreBlogComment {
  id: string
  body: string
  author_name: string
  created_at: string
  replies: StoreBlogComment[]
}
