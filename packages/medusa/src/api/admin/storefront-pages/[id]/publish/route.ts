import { publishStorefrontPageWorkflow } from "@medusajs/core-flows"
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { readDraft } from "../../draft"

export const POST = async (
  req: AuthenticatedMedusaRequest<HttpTypes.AdminPublishStorefrontPage>,
  res: MedusaResponse<HttpTypes.AdminStorefrontPageResponse>
) => {
  await publishStorefrontPageWorkflow(req.scope).run({
    input: {
      id: req.params.id,
      draft_version: req.validatedBody.draft_version,
    },
  })
  res.json(await readDraft(req, req.params.id))
}
