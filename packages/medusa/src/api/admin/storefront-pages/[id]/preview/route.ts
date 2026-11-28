import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { readDraft } from "../../draft"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminStorefrontPageResponse>
) => {
  res.setHeader("Cache-Control", "private, no-store")
  res.json(await readDraft(req, req.params.id))
}
