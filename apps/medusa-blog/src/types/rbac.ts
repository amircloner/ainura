export const BLOG_POLICIES = {
  read: { resource: "blog_post", operation: "read" },
  create: { resource: "blog_post", operation: "create" },
  update: { resource: "blog_post", operation: "update" },
  delete: { resource: "blog_post", operation: "delete" },
  any: { resource: "blog_post_any", operation: "update" },
  publish: { resource: "blog_publication", operation: "update" },
  taxonomy: { resource: "blog_taxonomy", operation: "update" },
  comments: { resource: "blog_comment", operation: "update" },
} as const

declare module "@medusajs/types" {
  interface PolicyResourceRegistry {
    blog_post: "blog_post"
    blog_post_any: "blog_post_any"
    blog_publication: "blog_publication"
    blog_taxonomy: "blog_taxonomy"
    blog_comment: "blog_comment"
  }
}
