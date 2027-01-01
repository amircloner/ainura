import type { HttpTypes, MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  generateEntityId,
  MedusaError,
} from "@medusajs/framework/utils"
import { createHash } from "node:crypto"
import { constants, createReadStream } from "node:fs"
import { open } from "node:fs/promises"
import { extname } from "node:path"
import { pipeline } from "node:stream/promises"
import type MediaLibraryService from "./modules/media-library/service"

const limits = { image: 12, audio: 64, pdf: 32, video: 256 }
export const MAX_UPLOAD_BYTES = limits.video * 1024 ** 2
const invalidFile = () =>
  new MedusaError(
    MedusaError.Types.INVALID_DATA,
    "Invalid media type, name or size"
  )

function format(header: Buffer, ext: string) {
  const starts = (value: string, offset = 0) =>
    header.toString("latin1", offset, offset + value.length) === value
  if ([".jpg", ".jpeg"].includes(ext) && starts("\xff\xd8\xff"))
    return "image/jpeg"
  if (ext === ".png" && starts("\x89PNG\r\n\x1a\n") && starts("IHDR", 12))
    return "image/png"
  if (ext === ".webp" && starts("RIFF") && starts("WEBPVP8", 8))
    return "image/webp"
  if (ext === ".gif" && (starts("GIF89a") || starts("GIF87a")))
    return "image/gif"
  if (starts("ftyp", 4)) {
    const brand = header.toString("latin1", 8, 12)
    if (ext === ".avif" && ["avif", "avis"].includes(brand)) return "image/avif"
    if (
      ext === ".mp4" &&
      /^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash)$/.test(brand)
    )
      return "video/mp4"
  }
  if (
    ext === ".mp3" &&
    (starts("ID3") || (header[0] === 255 && (header[1] & 230) === 226))
  )
    return "audio/mpeg"
  if (ext === ".pdf" && starts("%PDF-")) return "application/pdf"
  throw invalidFile()
}

export async function inspectMedia(
  path: string,
  filename: string,
  mimeType?: string,
  migrationImage?: Buffer[]
) {
  if (filename.length > 255 || /[\\/\x00-\x1f\x7f]/.test(filename))
    throw invalidFile()
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const { size } = await file.stat()
    const header = Buffer.alloc(32)
    const { bytesRead } = await file.read(header, 0, header.length, 0)
    if (bytesRead < 16) throw invalidFile()
    const mime_type = format(header, extname(filename).toLowerCase())
    const kind =
      mime_type === "application/pdf"
        ? "pdf"
        : mime_type === "audio/mpeg"
          ? "audio"
          : mime_type === "video/mp4"
            ? "video"
            : "image"
    if (
      (migrationImage && kind !== "image") ||
      (mimeType !== undefined && mimeType !== mime_type) ||
      size > limits[kind] * 1024 ** 2
    )
      throw invalidFile()
    const hash = createHash("sha256")
    for await (const chunk of file.createReadStream({
      start: 0,
      end: size - 1,
    })) {
      hash.update(chunk)
      migrationImage?.push(chunk)
    }
    return { size, sha256: hash.digest("hex"), mime_type, kind } as const
  } finally {
    await file.close()
  }
}

class MissingObject extends Error {}

export async function verifyPublicMedia(
  url: string,
  size: number,
  sha256: string
) {
  const base = process.env.SILO_FILE_URL?.replace(/\/+$/, "")
  const target = new URL(url)
  if (
    !base ||
    !target.href.startsWith(`${base}/media/`) ||
    target.search ||
    target.hash ||
    /%2f|%5c/i.test(url)
  ) {
    throw new Error("Unexpected public media URL")
  }
  const response = await fetch(target, {
    redirect: "error",
    signal: AbortSignal.timeout(120_000),
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    if (response.status === 404) throw new MissingObject()
    throw new Error("Media is not publicly readable")
  }
  const hash = createHash("sha256")
  let bytes = 0
  for await (const chunk of response.body) {
    bytes += chunk.length
    if (bytes > size) throw new Error("Unexpected media size")
    hash.update(chunk)
  }
  if (bytes !== size || hash.digest("hex") !== sha256)
    throw new Error("Media verification failed")
}

export const mediaFields = [
  "id",
  "url",
  "filename",
  "mime_type",
  "size",
  "kind",
  "title",
  "alt",
  "description",
  "tags",
  "folder_id",
  "trashed_at",
  "created_at",
  "updated_at",
]

export type MediaUpload = {
  path: string
  filename: string
  upload_id: string
  folder_id?: string
  mime_type?: string
  expected_sha256?: string
}

export async function uploadMedia(
  container: MedusaContainer,
  input: MediaUpload
): Promise<HttpTypes.AdminMedia> {
  const { filename, upload_id, folder_id, path } = input
  const { storage } = container.resolve<MediaLibraryService>("mediaLibrary")
  const db = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  // Only legacy images (max 12 MiB) come from mutable source paths. Send
  // the exact bytes checked against the manifest, not a second file read.
  const migrationImage: Buffer[] | undefined = input.expected_sha256
    ? []
    : undefined
  const info = await inspectMedia(
    path,
    filename,
    input.mime_type,
    migrationImage
  )
  if (input.expected_sha256 && info.sha256 !== input.expected_sha256)
    throw invalidFile()
  const conflict = () =>
    new MedusaError(
      MedusaError.Types.CONFLICT,
      "Upload already in progress or ID reused"
    )
  const [created] = await db("media_asset")
    .insert({
      id: generateEntityId(undefined, "media"),
      upload_id,
      filename,
      folder_id: folder_id ?? null,
      title: filename.slice(0, 240),
      ...info,
    })
    .onConflict(db.raw("(upload_id) where deleted_at is null"))
    .ignore()
    .returning("id")
  const row = () =>
    db("media_asset").where({ upload_id }).whereNull("deleted_at")
  let previous: string | null = null
  if (!created) {
    const asset = await row().first()
    if (
      !asset ||
      asset.sha256 !== info.sha256 ||
      asset.filename !== filename ||
      asset.trashed_at
    )
      throw conflict()
    if (asset.status === "ready") return row().first(...mediaFields)
    // Lease expired attempts after a crash. Never overwrite another writer's key.
    const [claimed] = await row()
      .where((q) =>
        q
          .where("status", "failed")
          .orWhere((pending) =>
            pending
              .where("status", "pending")
              .where("updated_at", "<", db.raw("now() - interval '15 minutes'"))
          )
      )
      .update({ status: "pending", updated_at: db.fn.now() })
      .returning("url")
    if (!claimed) throw conflict()
    previous = claimed.url
  }
  let key = previous
  const attempt = () => row().where({ status: "pending", url: key })
  try {
    if (previous) {
      try {
        await verifyPublicMedia(previous, info.size, info.sha256)
      } catch (error) {
        if (!(error instanceof MissingObject)) throw error
        previous = null
      }
    }
    if (!previous) {
      const { writeStream, promise, fileKey, url } =
        await storage.getUploadStream({
          filename: `asset${extname(filename).toLowerCase()}`,
          mimeType: info.mime_type,
          access: "public",
        })
      // The provider starts immediately, but no bytes flow until the key is durable.
      const transfer = async () => {
        const saved = await attempt().update({
          object_key: fileKey,
          url,
          updated_at: db.fn.now(),
        })
        if (!saved) throw conflict()
        key = url
        await pipeline(
          migrationImage ?? createReadStream(path, { end: info.size - 1 }),
          writeStream,
          { signal: AbortSignal.timeout(600_000) }
        )
      }
      try {
        await Promise.all([promise, transfer()])
      } catch (error) {
        writeStream.destroy()
        throw error
      }
      await verifyPublicMedia(url, info.size, info.sha256)
    }
    const [media] = await attempt()
      .update({ status: "ready", updated_at: db.fn.now() })
      .returning(mediaFields)
    if (!media) throw conflict()
    return media
  } catch (error) {
    await attempt().update({ status: "failed", updated_at: db.fn.now() })
    if (error instanceof MedusaError) throw error
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Media storage or verification failed. Retry this upload."
    )
  }
}
