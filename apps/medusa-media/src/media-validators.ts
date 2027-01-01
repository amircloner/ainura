import { z } from "@medusajs/framework/zod"
import { MedusaError } from "@medusajs/framework/utils"

const text = (length: number) =>
  z
    .string()
    .trim()
    .max(length)
    .refine((value) => !value.includes("\0"))
const folderId = z.string().regex(/^mfolder_[a-zA-Z0-9]{1,64}$/)
export const mediaId = z.string().regex(/^media_[a-zA-Z0-9]{1,64}$/)
const tag = text(50).min(1)
const date = z.iso.datetime({ offset: true })
export const listSchema = z.strictObject({
  q: text(128).optional(),
  kind: z.enum(["image", "video", "audio", "pdf"]).optional(),
  from: date.optional(),
  to: date.optional(),
  folder_id: folderId.optional(),
  tag: tag.optional(),
  trash: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).max(2147483647).default(0),
  mime_type: z.array(text(80)).min(1).max(16).optional(),
})
export const uploadSchema = z.strictObject({
  upload_id: z.uuid(),
  folder_id: folderId.optional(),
})
export const folderSchema = z.strictObject({ name: text(80).min(1) })
export const updateSchema = z
  .strictObject({
    title: text(240).optional(),
    description: text(2000).optional(),
    alt: text(240).optional(),
    tags: z
      .array(tag)
      .max(20)
      .transform((tags) => [...new Set(tags)])
      .optional(),
    folder_id: folderId.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0)
export const batchSchema = z
  .strictObject({
    ids: z.array(mediaId).min(1).max(100),
    action: z.enum(["trash", "restore", "move"]),
    folder_id: folderId.nullable().optional(),
  })
  .refine((data) => (data.action === "move") === (data.folder_id !== undefined))

export function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data)
  if (!parsed.success) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Invalid media request: ${parsed.error.issues[0].path.join(".") || parsed.error.issues[0].code}`
    )
  }
  return parsed.data
}
