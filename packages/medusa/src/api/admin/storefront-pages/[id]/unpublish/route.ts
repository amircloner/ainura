import { unpublishStorefrontPageWorkflow } from "@medusajs/core-flows"
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { readDraft } from "../../draft"

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminStorefrontPageResponse>
) => {
  await unpublishStorefrontPageWorkflow(req.scope).run({
    input: { id: req.params.id },
  })
  res.json(await readDraft(req, req.params.id))
}
