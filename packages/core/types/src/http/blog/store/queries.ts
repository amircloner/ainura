import type { BlogListParams } from "../common"

/** Filter published posts by category slug, tag slug or featured state. */
export interface StoreBlogPostParams extends BlogListParams {
  category?: string
  tag?: string
  featured?: boolean
}
