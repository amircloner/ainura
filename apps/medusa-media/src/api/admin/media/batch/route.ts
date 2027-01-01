import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { batchSchema, parse } from "../../../../media-validators"
import { mutateMediaWorkflow } from "../../../../workflows/media"

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const { result } = await mutateMediaWorkflow(req.scope).run({
    input: { type: "batch", data: parse(batchSchema, req.body) },
  })
  res.json(result)
}
