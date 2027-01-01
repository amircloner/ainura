/** A node in the blog editor's restricted Tiptap JSON format. */
export interface BlogNode {
  type:
    | "paragraph"
    | "heading"
    | "blockquote"
    | "bulletList"
    | "orderedList"
    | "listItem"
    | "text"
    | "hardBreak"
    | "image"
  attrs?: {
    level?: 2 | 3 | 4
    start?: number
    src?: string
    alt?: string
  }
  text?: string
  marks?: {
    type: "bold" | "italic" | "link"
    attrs?: { href: string }
  }[]
  content?: BlogNode[]
}

/**
 * A post body as structured JSON, not HTML.
 *
 * @example
 * const body: HttpTypes.BlogDocument = {
 *   type: "doc",
 *   content: [{ type: "paragraph", content: [{ type: "text", text: "News" }] }],
 * }
 */
export interface BlogDocument {
  type: "doc"
  content: BlogNode[]
}

/** Editable content captured together in a blog post revision. */
export interface BlogContent {
  title: string
  slug: string
  excerpt: string
  author_name: string
  seo_title: string
  seo_description: string
  cover_url: string
  cover_alt: string
  body: BlogDocument
  featured: boolean
  /** Closing comments prevents new submissions, not reading approved comments. */
  comments_open: boolean
  category_ids: string[]
  tag_ids: string[]
  /** Related product IDs in display order. */
  product_ids: string[]
}

/** The two blog taxonomies, independent of product categories and tags. */
export type BlogTermKind = "categories" | "tags"

/** A category or tag and the number of posts visible in its archive. */
export interface BlogTerm {
  id: string
  name: string
  slug: string
  description: string
  /** Null for tags and top-level categories. */
  parent_id: string | null
  is_default: boolean
  count: number
}

/** Pagination, search and field selection for blog lists. */
export interface BlogListParams {
  limit?: number
  offset?: number
  q?: string
  fields?: string
}

/** Find categories or tags by their exact slug or by search text. */
export interface BlogTermParams extends BlogListParams {
  slug?: string
}

/** Pagination metadata shared by blog lists. */
export interface BlogListResponse {
  limit: number
  offset: number
  /** Total matches before pagination. */
  count: number
}

/** A page of categories or tags. */
export interface BlogTermListResponse extends BlogListResponse {
  terms: BlogTerm[]
}
