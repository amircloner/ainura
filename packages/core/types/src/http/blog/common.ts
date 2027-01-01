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

/** Schema.org article subtype aligned with Rank Math SEO. */
export type BlogSchemaType = "BlogPosting" | "Article" | "NewsArticle"

/**
 * Optional Rank Math-style per-post SEO, social, and robots directives stored in revision JSON.
 * Updating `seo` on a post replaces the entire `seo` object so omitted optional flags revert to defaults.
 */
export interface BlogSeoMeta {
  focus_keyword?: string
  canonical_url?: string
  robots_index?: boolean
  robots_follow?: boolean
  robots_nosnippet?: boolean
  news_sitemap_noindex?: boolean
  schema_type?: BlogSchemaType
  og_title?: string
  og_description?: string
  og_image?: string
  og_image_alt?: string
  twitter_title?: string
  twitter_description?: string
  twitter_image?: string
}

/** Editable content captured together in a blog post revision. */
export interface BlogContent {
  title: string
  slug: string
  excerpt: string
  author_name: string
  seo_title: string
  seo_description: string
  seo?: BlogSeoMeta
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
