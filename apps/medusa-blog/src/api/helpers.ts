import type { HttpTypes } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import type { z } from "@medusajs/framework/zod"
import { slugSchema } from "../modules/blog/validation"
import { blogId } from "./validators"

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      result.error.issues[0]?.message ?? "Invalid blog request"
    )
  }
  return result.data
}

export function parseId(raw: string): string {
  return parse(blogId, raw)
}

export function parseSlug(raw: string): string {
  let decoded: string
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Blog resource not found")
  }
  const result = slugSchema.safeParse(decoded)
  if (!result.success) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Blog resource not found")
  }
  return result.data
}

export function parseKind(raw: string): HttpTypes.BlogTermKind {
  if (raw === "categories" || raw === "tags") return raw
  throw new MedusaError(MedusaError.Types.NOT_FOUND, "Blog resource not found")
}

const hasOwn = (obj: object, key: string) =>
  Object.prototype.hasOwnProperty.call(obj, key)

function setNested(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
  parts: string[]
) {
  const [head, ...rest] = parts
  if (!hasOwn(source, head)) return
  const value = source[head]
  if (!rest.length) {
    target[head] = value
    return
  }
  if (Array.isArray(value)) {
    const existing = Array.isArray(target[head])
      ? (target[head] as Record<string, unknown>[])
      : value.map(() => ({}))
    value.forEach((item, index) => {
      if (item && typeof item === "object") {
        setNested(
          existing[index],
          item as Record<string, unknown>,
          rest
        )
      }
    })
    target[head] = existing
  } else if (value && typeof value === "object") {
    const next =
      target[head] && typeof target[head] === "object"
        ? (target[head] as Record<string, unknown>)
        : {}
    setNested(next, value as Record<string, unknown>, rest)
    target[head] = next
  }
}

function removeNested(target: Record<string, unknown>, parts: string[]) {
  const [head, ...rest] = parts
  if (!hasOwn(target, head)) return
  if (!rest.length) {
    delete target[head]
    return
  }
  const value = target[head]
  if (Array.isArray(value)) {
    value.forEach((item) => {
      if (item && typeof item === "object") {
        removeNested(item as Record<string, unknown>, rest)
      }
    })
  } else if (value && typeof value === "object") {
    removeNested(value as Record<string, unknown>, rest)
  }
}

export function projectFields<T extends Record<string, unknown>>(
  record: T,
  fields?: string
): Partial<T> {
  if (!fields) return record
  const tokens = fields
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
  if (!tokens.length) return record
  const includes = tokens.filter((token) => !token.startsWith("-"))
  const excludes = tokens.filter((token) => token.startsWith("-"))
  const onlyExcludes = includes.every((token) => token.startsWith("+"))
  const out: Record<string, unknown> =
    includes.length && !onlyExcludes ? {} : structuredClone(record)
  for (const token of includes) {
    const key = token.replace(/^\+/, "")
    setNested(out, record, key.split("."))
  }
  for (const token of excludes) {
    removeNested(out, token.slice(1).split("."))
  }
  return out as Partial<T>
}
