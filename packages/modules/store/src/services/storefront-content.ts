import type { StoreTypes } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import { z } from "@medusajs/framework/zod"
import { storefrontPageTypes } from "../models/storefront-page"

export const invalidStorefrontData = (message: string) =>
  new MedusaError(MedusaError.Types.INVALID_DATA, message)

const plainText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => !/<\/?[a-z!][^>]*>/i.test(value), "HTML is not allowed")
const title = plainText(240).refine(Boolean, "Text is required")
const text = plainText(10_000)
const rank = z.number().int().min(0).max(2_147_483_647)

const url = (kind: "link" | "image" | "contact") =>
  z
    .string()
    .trim()
    .min(1)
    .max(2048)
    .refine((value) => {
      if (/[\\\u0000-\u001f\u007f<>]/.test(value) || value.startsWith("//")) {
        return false
      }
      if (value.startsWith("/")) {
        return true
      }
      if (
        kind === "contact" &&
        /^(tel:\+?[0-9(). -]+|mailto:[^\s@]+@[^\s@]+)$/i.test(value)
      ) {
        return true
      }
      if (!/^https?:\/\//i.test(value)) {
        return false
      }
      try {
        const parsed = new URL(value)
        return (
          !parsed.username &&
          !parsed.password &&
          (parsed.protocol === "https:" ||
            (kind === "image" &&
              process.env.NODE_ENV !== "production" &&
              ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)))
        )
      } catch {
        return false
      }
    }, "Use a site-relative or HTTPS URL")

const href = url("link")
const image = url("image")
const optionalUrl = (schema: typeof href) =>
  z
    .literal("")
    .transform(() => undefined)
    .or(schema)
    .optional()
const link = z.object({ title, href })
const tile = z.object({ title, image, href: optionalUrl(href) })
const dateTime = z.string().datetime({ offset: true, local: true })

const announcement = z
  .object({
    enabled: z.boolean(),
    text: plainText(500).optional(),
    desktop_image: optionalUrl(image),
    mobile_image: optionalUrl(image),
    href: optionalUrl(href),
    alt: plainText(240).optional(),
    placements: z
      .array(z.enum(["storefront", "product", "cart", "checkout"]))
      .max(4)
      .optional(),
    starts_at: dateTime.optional(),
    ends_at: dateTime.optional(),
  })
  .refine(
    (value) => !(value.desktop_image || value.mobile_image) || value.alt,
    "Announcement images require alternate text"
  )
  .refine(
    (value) =>
      !value.starts_at ||
      !value.ends_at ||
      Date.parse(value.starts_at) < Date.parse(value.ends_at),
    "Announcement must end after it starts"
  )

const globalConfig = z.object({
  brand_name: title.optional(),
  logo: optionalUrl(image),
  announcement: announcement.optional(),
  navigation: z
    .array(
      link.extend({
        slug: z
          .string()
          .min(1)
          .max(120)
          .regex(/^[a-z0-9-]+$/),
        groups: z
          .array(
            z.object({
              heading: title,
              href: optionalUrl(href),
              links: z.array(link).max(50),
            })
          )
          .max(30)
          .optional(),
        images: z.array(tile).max(20).optional(),
      })
    )
    .max(30)
    .optional(),
  popular_searches: z.array(link).max(30).optional(),
  footer: z
    .object({
      about: text.optional(),
      support: plainText(500).optional(),
      phone: z.object({ title, href: url("contact") }).optional(),
      copyright: plainText(500).optional(),
      groups: z
        .array(z.object({ title, links: z.array(link).max(30) }))
        .max(20)
        .optional(),
      socials: z.array(link).max(20).optional(),
      badges: z.array(tile).max(20).optional(),
    })
    .optional(),
})

const templateConfig = z
  .object({
    heading: plainText(240).optional(),
    description: text.optional(),
    empty_title: plainText(240).optional(),
    empty_description: text.optional(),
    empty_image: optionalUrl(image),
    help_links: z.array(link).max(20).optional(),
  })
  .refine(
    (value) => !value.empty_image || value.empty_title,
    "An empty state image requires a title"
  )

const editorialConfig = z.object({
  seo_title: plainText(240).optional(),
  seo_description: plainText(500).optional(),
})

const banner = z.object({
  desktop_image: image,
  mobile_image: optionalUrl(image),
  href: href.default("/products"),
  alt: title,
})
const productId = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[\w-]+$/)
const source = z.object({
  mode: z.enum(["manual", "filter", "hybrid"]).default("hybrid"),
  product_ids: z.array(productId).max(48).optional(),
  category_id: productId.nullish(),
  brand_id: productId.nullish(),
  collection_id: productId.nullish(),
  on_sale: z.boolean().optional(),
  sort: z.enum(["newest", "discount", "price_asc", "price_desc"]).optional(),
  limit: z.number().int().min(1).max(48).optional(),
})
const tiles = z.object({ items: z.array(tile).max(48).optional() })
const carousel = z.object({ source: source.optional() })
const sectionConfigs = {
  hero_banner: z.object({ slides: z.array(banner).max(20).optional() }),
  category_row: tiles,
  brand_marquee: z.object({
    reverse: z.boolean().optional(),
    // Imported brand rows use the linked brand name as the image label.
    brand_items: z
      .array(z.object({ image, href, alt: plainText(240).optional() }))
      .max(48)
      .optional(),
  }),
  amazing_carousel: carousel.extend({ end_date_time: dateTime.nullish() }),
  tab_carousel: z.object({
    tabs: z
      .array(z.object({ title, href: optionalUrl(href), source }))
      .max(20)
      .optional(),
  }),
  simple_carousel: carousel,
  two_banner: z.object({ banners: z.array(banner).max(2).optional() }),
  four_banner: z.object({ banners: z.array(banner).max(4).optional() }),
  trust_badges: tiles,
  rich_text: z.object({ text: text.optional() }),
  image: z.object({
    banners: z
      .array(banner.extend({ href: z.literal("").or(href).default("") }))
      .max(1)
      .optional(),
  }),
} satisfies Record<
  StoreTypes.StorefrontSectionType,
  z.ZodType<StoreTypes.StorefrontSectionConfig>
>

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw invalidStorefrontData(
      `${issue.path.join(".") || "config"}: ${issue.message}`
    )
  }
  return result.data
}

const templateSlugs = new Set<`template-${StoreTypes.StorefrontTemplateKey}`>([
  "template-catalog",
  "template-product",
  "template-wishlist",
  "template-cart",
  "template-shipping",
  "template-payment",
  "template-confirmation",
  "template-account",
  "template-profile",
])

export function storefrontPageFields(
  page: Pick<
    StoreTypes.StorefrontPageDTO,
    "slug" | "title" | "subtitle" | "page_type" | "config"
  >
) {
  const { slug, config } = page
  const page_type = parse(z.enum(storefrontPageTypes), page.page_type)
  if (
    typeof slug !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
    slug.length > 120 ||
    (slug === "home") !== (page_type === "home") ||
    (slug === "global") !== (page_type === "global") ||
    templateSlugs.has(
      slug as `template-${StoreTypes.StorefrontTemplateKey}`
    ) !==
      (page_type === "template")
  ) {
    throw invalidStorefrontData("Invalid or reserved storefront page slug")
  }
  const schema: z.ZodType<StoreTypes.StorefrontPageConfig> =
    page_type === "global"
      ? globalConfig
      : page_type === "template"
        ? templateConfig
        : editorialConfig

  return {
    slug,
    page_type,
    title: parse(title, page.title),
    subtitle: parse(plainText(500).nullish(), page.subtitle),
    config: parse(schema, config === undefined ? {} : config),
  }
}

export function storefrontSectionFields(
  section: Pick<
    StoreTypes.StorefrontSectionDTO,
    "type" | "title" | "href" | "rank"
  > & { config?: StoreTypes.StorefrontSectionConfig }
) {
  const schema = sectionConfigs[section.type]
  if (!Object.prototype.hasOwnProperty.call(sectionConfigs, section.type)) {
    throw invalidStorefrontData("Invalid storefront section type")
  }
  return {
    type: section.type,
    title: parse(plainText(240).nullish(), section.title),
    href: parse(href.nullish(), section.href),
    rank: parse(rank, section.rank),
    config: parse<StoreTypes.StorefrontSectionConfig>(
      schema,
      section.config === undefined ? {} : section.config
    ),
  }
}
