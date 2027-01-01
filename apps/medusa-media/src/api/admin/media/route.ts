import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import multer from "multer"
import { MAX_UPLOAD_BYTES, mediaFields } from "../../../media-upload"
import { parse, listSchema, uploadSchema } from "../../../media-validators"
import { mutateMediaWorkflow } from "../../../workflows/media"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminMediaListResponse>
) => {
  const { limit, offset, q, trash, folder_id, kind, mime_type, from, to, tag } =
    parse(listSchema, req.query)
  const db = req.scope.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  const query = db("media_asset")
    .where({ status: "ready" })
    .whereNull("deleted_at")
  if (trash === "true") query.whereNotNull("trashed_at")
  else query.whereNull("trashed_at")
  if (folder_id) query.where({ folder_id })
  if (kind) query.where({ kind })
  if (mime_type) query.whereIn("mime_type", mime_type)
  if (tag) query.whereRaw("? = ANY(tags)", [tag])
  if (from) query.where("created_at", ">=", from)
  if (to) query.where("created_at", "<=", to)
  if (q) {
    const search = `%${q.replace(/[\\%_]/g, "\\$&")}%`
    query.where((sub) =>
      sub
        .whereILike("title", search)
        .orWhereILike("filename", search)
        .orWhereILike("alt", search)
        .orWhereILike("description", search)
    )
  }
  const [media, [total], folders] = await Promise.all([
    query
      .clone()
      .select(...mediaFields)
      .orderBy("created_at", "desc")
      .orderBy("id")
      .limit(limit)
      .offset(offset),
    query.count("* as count"),
    db("media_folder")
      .select("id", "name")
      .whereNull("deleted_at")
      .orderBy("name"),
  ])
  res.json({ media, count: Number(total.count), limit, offset, folders })
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const dir = await mkdtemp(join(tmpdir(), "media-upload-"))
  try {
    const upload = multer({
      dest: dir,
      defParamCharset: "utf8",
      limits: {
        fileSize: MAX_UPLOAD_BYTES + 1,
        files: 1,
        fields: 2,
        fieldSize: 128,
        parts: 4,
      },
    }).single("file")
    await new Promise<void>((resolve, reject) =>
      upload(req, res, (error) => {
        if (error)
          reject(
            new MedusaError(
              MedusaError.Types.INVALID_DATA,
              "Invalid or oversized media upload"
            )
          )
        else resolve()
      })
    )
    if (!req.file)
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "A file is required"
      )
    const { result } = await mutateMediaWorkflow(req.scope).run({
      input: {
        type: "upload",
        data: {
          ...parse(uploadSchema, req.body),
          filename: req.file.originalname,
          path: req.file.path,
          mime_type: req.file.mimetype,
        },
      },
    })
    res.json(result)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
