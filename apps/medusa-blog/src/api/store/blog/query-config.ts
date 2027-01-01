import {
  buildAllowedFields,
  prefixAllowedFields,
} from "@medusajs/medusa/api/store/utils/allowed-fields"

const terms = ["id", "name", "slug", "description", "parent_id", "is_default", "count"]
const summary = [
  "id", "title", "slug", "excerpt", "author_name", "seo_title", "seo_description",
  "cover_url", "cover_alt", "featured", "comments_open", "published_at",
  ...prefixAllowedFields("categories", terms),
  ...prefixAllowedFields("tags", terms),
]
const comment = ["id", "body", "author_name", "created_at"]

function config(defaults: string[], isList = true) {
  return { defaults, allowed: buildAllowedFields(defaults), isList, defaultLimit: 20 }
}

export const storeQuery = {
  posts: config(summary),
  post: config([...summary, "body", "product_ids"], false),
  terms: config(terms),
  comments: config([...comment, ...prefixAllowedFields("replies", comment), "replies.replies.id"]),
  comment: config(["status"], false),
}
