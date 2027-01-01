import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { folderSchema, parse } from "../../../../media-validators"
import { mutateMediaWorkflow } from "../../../../workflows/media"

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const { result } = await mutateMediaWorkflow(req.scope).run({
    input: { type: "folder", data: parse(folderSchema, req.body) },
  })
  res.json(result)
}
