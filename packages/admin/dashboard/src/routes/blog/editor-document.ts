import type { HttpTypes } from "@medusajs/types"
import Blockquote from "@tiptap/extension-blockquote"
import Bold from "@tiptap/extension-bold"
import Document from "@tiptap/extension-document"
import HardBreak from "@tiptap/extension-hard-break"
import Heading from "@tiptap/extension-heading"
import Image from "@tiptap/extension-image"
import Italic from "@tiptap/extension-italic"
import Link from "@tiptap/extension-link"
import { BulletList, ListItem, ListKeymap, OrderedList } from "@tiptap/extension-list"
import Paragraph from "@tiptap/extension-paragraph"
import Text from "@tiptap/extension-text"
import { UndoRedo } from "@tiptap/extensions"
import { z } from "zod"
import { isPreviewImageUrl } from "../storefront-pages/editorial"

export function blogUrl(url: string) {
  return /^(?:\/|https:\/\/[^/])/i.test(url) && !/\s/.test(url) && isPreviewImageUrl(url)
}

export function blogImage(url: string) {
  return blogUrl(url) && /\.(?:jpe?g|png|webp|avif|gif)$/i.test(new URL(url, "https://store.invalid").pathname)
}

export const blogExtensions = [
  Document, Paragraph, Text, HardBreak, Blockquote, Bold, Italic, UndoRedo,
  Heading.configure({ levels: [2, 3, 4] }),
  BulletList, OrderedList, ListItem, ListKeymap,
  Link.extend({ addAttributes: () => ({ href: { default: null } }) }).configure({
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    isAllowedUri: blogUrl,
  }),
  // Only the media dialog can insert an image. Pasted HTML and Markdown cannot.
  Image.extend({ parseHTML: () => [], addInputRules: () => [] }).configure({
    HTMLAttributes: { referrerpolicy: "no-referrer" },
  }),
]

// Project editor JSON onto the wire format, excluding Tiptap's HTML attributes.
const mark = z.discriminatedUnion("type", [
  z.object({ type: z.enum(["bold", "italic"]) }),
  z.object({ type: z.literal("link"), attrs: z.object({ href: z.string().refine(blogUrl) }) }),
])
const content = z.lazy(() => z.array(node)).optional()
const node: z.ZodType<HttpTypes.BlogNode> = z.discriminatedUnion("type", [
  z.object({ type: z.enum(["paragraph", "blockquote", "bulletList", "listItem"]), content }),
  z.object({ type: z.literal("heading"), attrs: z.object({ level: z.literal([2, 3, 4]) }), content }),
  z.object({ type: z.literal("orderedList"), attrs: z.object({ start: z.int() }).optional(), content }),
  z.object({ type: z.literal("text"), text: z.string(), marks: z.array(mark).optional() }),
  z.object({ type: z.literal("hardBreak") }),
  z.object({ type: z.literal("image"), attrs: z.object({
    src: z.string().refine(blogImage), alt: z.string().trim().min(1).max(300),
  }) }),
])

const documentSchema = z.object({ type: z.literal("doc"), content: z.array(node) })

export function blogDocument(value: unknown): HttpTypes.BlogDocument {
  const parsed = documentSchema.safeParse(value)
  if (!parsed.success) throw new Error("متن، پیوندها و توضیح تصاویر را بررسی کنید.")
  return parsed.data
}

export function blogSlug(title: string) {
  return title
    .normalize("NFKC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s\u200c]+/gu, " ")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9آ-غف-ی۰-۹٠-٩ءئؤأإ]+/gu, "-")
    .slice(0, 180)
    .replace(/^-+|-+$/g, "")
}

const tehran = new Intl.DateTimeFormat("en", { timeZone: "Asia/Tehran", timeZoneName: "longOffset" })

export function scheduleInstant(local: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return
  const wall = new Date(local + "Z")
  if (!Number.isFinite(+wall) || wall.toISOString().slice(0, 16) !== local) return
  const offset = tehran.formatToParts(wall).find((part) => part.type === "timeZoneName")?.value.slice(3)
  if (offset) return new Date(local + offset).toISOString()
}
