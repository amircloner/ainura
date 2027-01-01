import {
  buildAllowedFields,
  prefixAllowedFields,
} from "@medusajs/medusa/api/store/utils/allowed-fields"

const terms = ["id", "name", "slug", "description", "parent_id", "is_default", "count"]
const seoFields = [
  "focus_keyword",
  "canonical_url",
  "robots_index",
  "robots_follow",
  "robots_nosnippet",
  "news_sitemap_noindex",
  "schema_type",
  "og_title",
  "og_description",
  "og_image",
  "og_image_alt",
  "twitter_title",
  "twitter_description",
  "twitter_image",
]
const summary = [
  "id", "title", "slug", "excerpt", "author_name", "seo_title", "seo_description",
  "seo", "cover_url", "cover_alt", "featured", "comments_open", "published_at", "updated_at",
  ...prefixAllowedFields("categories", terms),
  ...prefixAllowedFields("tags", terms),
]
const comment = ["id", "body", "author_name", "created_at"]

function config(defaults: string[], isList = true, extraAllowed: string[] = []) {
  return { defaults, allowed: buildAllowedFields(defaults, extraAllowed), isList, defaultLimit: 20 }
}

const allowedSeo = prefixAllowedFields("seo", seoFields)

export const storeQuery = {
  posts: config(summary, true, allowedSeo),
  post: config([...summary, "body", "product_ids"], false, allowedSeo),
  terms: config(terms),
  comments: config([...comment, ...prefixAllowedFields("replies", comment), "replies.replies.id"]),
  comment: config(["status"], false),
}
