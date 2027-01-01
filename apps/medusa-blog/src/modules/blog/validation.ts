import type { HttpTypes } from "@medusajs/framework/types"
import { z } from "@medusajs/framework/zod"

export const normalize = (value: string) => value.normalize("NFKC")
  .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c]+/gu, " ").trim().toLowerCase()

export const slugify = (text: string) => normalize(text)
  .replace(/[^a-z0-9آ-غف-ی۰-۹٠-٩ءئؤأإ]+/gu, "-").replace(/^-+|-+$/g, "")

const string = (max: number) => z.string().trim().max(max).regex(/^[^\0]*$/)
export const slugSchema = string(240).transform(normalize)
  .pipe(z.string().regex(/^[a-z0-9آ-غف-ی۰-۹٠-٩ءئؤأإ -]+$/u))
  .transform(slugify).pipe(z.string().min(1).max(180))

export const termSchema = z.strictObject({
  name: string(120).min(1), slug: slugSchema.optional(),
  description: string(1000).optional(), parent_id: string(128).min(1).nullable().optional(),
  is_default: z.boolean().optional(),
})

const url = string(2048).refine((value) => {
  if (/[\s\\\u0000-\u001f\u007f]/u.test(value)) return false
  if (/^\/(?!\/)/.test(value)) return true
  if (!/^https:\/\//i.test(value) || !URL.canParse(value)) return false
  const parsed = new URL(value)
  return !parsed.username && !parsed.password
}, "Expected an internal path or HTTPS URL")
const image = url.refine((value) => {
  const pathname = new URL(value, "https://store.invalid").pathname
  return /\.(?:png|jpe?g|webp|gif|avif)$/i.test(pathname)
}, "Invalid image URL")
const mark = z.union([
  z.strictObject({ type: z.enum(["bold", "italic"]) }),
  z.strictObject({ type: z.literal("link"), attrs: z.strictObject({ href: url }) }),
])
const inline = z.union([
  z.strictObject({ type: z.literal("hardBreak") }),
  z.strictObject({ type: z.literal("text"), text: z.string().min(1).regex(/^[^\0]*$/),
    marks: z.array(mark).max(3).refine((m) => new Set(m.map((a) => a.type)).size === m.length).optional() }),
])
const paragraph = z.strictObject({ type: z.literal("paragraph"), content: z.array(inline).optional() })
const item = z.strictObject({ type: z.literal("listItem"), content: z.tuple([paragraph], z.lazy(() => block)) })
const block: z.ZodType<HttpTypes.BlogNode> = z.discriminatedUnion("type", [
  paragraph,
  z.strictObject({ type: z.literal("heading"), attrs: z.strictObject({ level: z.union([z.literal(2), z.literal(3), z.literal(4)]) }), content: z.array(inline).optional() }),
  z.strictObject({ type: z.literal("blockquote"), content: z.array(z.lazy(() => block)).min(1) }),
  z.strictObject({ type: z.literal("bulletList"), content: z.array(item).min(1) }),
  z.strictObject({ type: z.literal("orderedList"), content: z.array(item).min(1), attrs: z.strictObject({ start: z.number().int().min(1).max(100000) }).optional() }),
  z.strictObject({ type: z.literal("image"), attrs: z.strictObject({ src: image, alt: string(300).min(1) }) }),
])

// Bound recursion before Zod descends into lists or quotes.
const document = z.unknown().refine((value) => {
  let nodes = 0
  function bounded(node: unknown, depth: number): boolean {
    if (++nodes > 5000 || depth > 16) return false
    if (!node || typeof node !== "object" || !("content" in node)) return true
    return Array.isArray(node.content) && node.content.every((child) => bounded(child, depth + 1))
  }
  return bounded(value, 0) && Buffer.byteLength(JSON.stringify(value) ?? "") <= 262144
}, "Document too large or deeply nested").pipe(z.strictObject({ type: z.literal("doc"), content: z.array(block).min(1) }))

const optionalUrl = z.union([z.literal(""), url])
const optionalImage = z.union([z.literal(""), image])

export const seoSchema = z.strictObject({
  focus_keyword: string(120),
  canonical_url: optionalUrl,
  robots_index: z.boolean(),
  robots_follow: z.boolean(),
  robots_nosnippet: z.boolean(),
  news_sitemap_noindex: z.boolean(),
  schema_type: z.enum(["BlogPosting", "Article", "NewsArticle"]),
  og_title: string(240),
  og_description: string(500),
  og_image: optionalImage,
  og_image_alt: string(300),
  twitter_title: string(240),
  twitter_description: string(500),
  twitter_image: optionalImage,
}).partial()

const ids = (max: number) => z.array(string(128).min(1)).max(max).refine((list) => new Set(list).size === list.length)
export const contentSchema = z.strictObject({
  title: string(240), slug: slugSchema, excerpt: string(1200), body: document,
  cover_url: optionalImage, cover_alt: string(300), author_name: string(100),
  seo_title: string(240), seo_description: string(500), seo: seoSchema,
  category_ids: ids(100), tag_ids: ids(100), product_ids: ids(40),
  featured: z.boolean(), comments_open: z.boolean(),
}).partial()

export function plainText(node: HttpTypes.BlogDocument | HttpTypes.BlogNode): string {
  if (node.type === "text") return node.text ?? ""
  if (node.type === "hardBreak") return " "
  return node.content?.map(plainText).join(["paragraph", "heading"].includes(node.type) ? "" : " ") ?? ""
}
