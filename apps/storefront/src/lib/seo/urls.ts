import { blogUrl } from "../blog.ts"
import type { CatalogProduct, CatalogVariant } from "../seed-data.ts"

export const DEFAULT_BRAND_NAME = "دیجی‌استایل"
export const DEFAULT_SITE_DESCRIPTION =
  "خرید اینترنتی جدیدترین مدل‌های لباس زنانه، مردانه و بچگانه، کیف و کفش، ساعت، اکسسوری و لوازم آرایشی با ضمانت اصالت کالا."
const DEFAULT_ORIGIN = "http://localhost:8000"
const CATALOG_FILTER_KEYS = [
  "q",
  "category",
  "tag",
  "brand",
  "size",
  "color",
  "min",
  "max",
  "stock",
  "sale",
  "sort",
]
const BLOCKED_IMAGE_EXT = /\.(?:html?|php|xml|json|js|mjs|css|txt|pdf|zip)$/i
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"])

export function getSiteOrigin(raw = process.env.STOREFRONT_URL): string {
  if (!raw || typeof raw !== "string") return DEFAULT_ORIGIN
  const trimmed = raw.trim()
  if (!/^https?:\/\//i.test(trimmed)) return DEFAULT_ORIGIN
  try {
    const parsed = new URL(trimmed)
    if (parsed.username || parsed.password) return DEFAULT_ORIGIN
    return parsed.origin
  } catch {
    return DEFAULT_ORIGIN
  }
}

export function resolveBrandName(name?: string | null): string {
  const trimmed = name?.trim()
  return trimmed || DEFAULT_BRAND_NAME
}

export function safeExternalUrl(value?: string | null): string | undefined {
  if (!value || typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (/[\s\\\x00-\x1f\x7f]/.test(trimmed)) return undefined
  if (!/^https:\/\//i.test(trimmed)) return undefined
  try {
    const parsed = new URL(trimmed)
    if (parsed.username || parsed.password) return undefined
    return parsed.href
  } catch {
    return undefined
  }
}

export function absoluteUrl(pathOrUrl: string, origin = getSiteOrigin()): string {
  const safe = blogUrl(pathOrUrl)
  if (safe) return new URL(safe, origin).href
  if (
    /^\/(?!\/)/.test(pathOrUrl) &&
    !/[\s\\\x00-\x1f\x7f]/.test(pathOrUrl)
  ) {
    return new URL(pathOrUrl, origin).href
  }
  throw new TypeError(`Invalid SEO path or URL: ${pathOrUrl}`)
}

export function isSelfCanonical(
  customCanonical: string | undefined | null,
  selfPath: string,
  origin = getSiteOrigin()
): boolean {
  if (!customCanonical?.trim()) return true
  const safe = blogUrl(customCanonical.trim())
  if (!safe) return true
  return new URL(safe, origin).href === absoluteUrl(selfPath, origin)
}

export function safeImageUrl(
  value?: string | null,
  origin = getSiteOrigin(),
  options: { allowSvg?: boolean } = {}
): string | undefined {
  if (!value || typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (/[\s\\\x00-\x1f\x7f]/.test(trimmed)) return undefined

  let parsed: URL
  if (/^\/(?!\/)/.test(trimmed)) {
    parsed = new URL(trimmed, origin)
  } else if (/^https?:\/\//i.test(trimmed)) {
    try {
      parsed = new URL(trimmed)
    } catch {
      return undefined
    }
    if (parsed.username || parsed.password) return undefined
    if (parsed.protocol === "http:" && !LOOPBACK_HOSTS.has(parsed.hostname)) {
      return undefined
    }
  } else {
    return undefined
  }

  if (BLOCKED_IMAGE_EXT.test(parsed.pathname)) return undefined
  if (!options.allowSvg && /\.svg$/i.test(parsed.pathname)) return undefined
  return parsed.href
}

export function canonicalProductPath(handle: string): string {
  return `/products/${encodeURIComponent(handle)}`
}

export function primaryVariant(
  product: Pick<CatalogProduct, "variants">
): CatalogVariant | undefined {
  return product.variants.find((variant) => variant.available) ?? product.variants[0]
}

export function hasCatalogFilters(
  params?: Record<string, string | string[] | undefined>
): boolean {
  if (!params) return false
  return CATALOG_FILTER_KEYS.some((key) => {
    const value = params[key]
    if (Array.isArray(value)) return value.some((item) => Boolean(item?.trim()))
    return Boolean(value?.trim())
  })
}

export function schemaPrice(
  amount: number,
  currency = "irt"
): { price: number; priceCurrency: string } {
  const code = currency.toLowerCase()
  const round = (n: number) => Math.round(n * 100) / 100
  if (code === "irt") return { price: round(amount * 10), priceCurrency: "IRR" }
  if (code === "irr") return { price: round(amount), priceCurrency: "IRR" }
  return { price: round(amount), priceCurrency: code.toUpperCase() }
}

export function detectGtinProperty(
  variant?: Pick<CatalogVariant, "barcode" | "ean" | "upc">
): { key: "gtin8" | "gtin12" | "gtin13" | "gtin14"; value: string } | null {
  if (!variant) return null
  const candidates = [variant.ean, variant.upc, variant.barcode]
  for (const raw of candidates) {
    const code = raw?.trim()
    if (!code || !/^\d+$/.test(code)) continue
    if (code.length === 8) return { key: "gtin8", value: code }
    if (code.length === 12) return { key: "gtin12", value: code }
    if (code.length === 13) return { key: "gtin13", value: code }
    if (code.length === 14) return { key: "gtin14", value: code }
  }
  return null
}
