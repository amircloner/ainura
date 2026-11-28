import type { HttpTypes, StoreTypes } from "@medusajs/types"

export const PAGE_TYPES = {
  home: "صفحهٔ اصلی",
  landing: "لندینگ",
  content: "صفحهٔ محتوایی",
  global: "محتوای سراسری",
  template: "قالب",
} satisfies Record<StoreTypes.StorefrontPageType, string>

export const TEMPLATE_LABELS = {
  catalog: "فهرست کالا",
  product: "صفحهٔ محصول",
  wishlist: "علاقه‌مندی‌ها",
  cart: "سبد خرید",
  shipping: "ارسال",
  payment: "پرداخت",
  confirmation: "تأیید سفارش",
  account: "ورود و حساب",
  profile: "پروفایل",
} satisfies Record<StoreTypes.StorefrontTemplateKey, string>

export function pagePath(
  page: Pick<HttpTypes.AdminStorefrontPage, "page_type" | "slug">
) {
  switch (page.page_type) {
    case "home":
      return "/"
    case "landing":
      return `/landings/${page.slug}`
    case "content":
      return `/pages/${page.slug}`
    default:
      return page.slug
  }
}

export function publicationStatus({
  draft_version,
  published_version,
}: Pick<HttpTypes.AdminStorefrontPage, "draft_version" | "published_version">) {
  return published_version == null
    ? "unpublished"
    : published_version === draft_version
      ? "published"
      : "changed"
}

export const PUBLICATION_STATUS = {
  unpublished: { label: "منتشر نشده", color: "grey" },
  published: { label: "منتشر شده", color: "green" },
  changed: { label: "دارای تغییر منتشرنشده", color: "orange" },
} as const

export function isPreviewImageUrl(value: string) {
  if (/[\\\u0000-\u001f\u007f<>]/.test(value)) {
    return false
  }

  if (value.startsWith("/") && !value.startsWith("//")) {
    return true
  }

  if (!/^https?:\/\//i.test(value)) {
    return false
  }

  try {
    const url = new URL(value)
    return (
      !url.username &&
      !url.password &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    )
  } catch {
    return false
  }
}
