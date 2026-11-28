import { reorderStorefrontSectionsWorkflow } from "@medusajs/core-flows"
import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { HttpTypes } from "@medusajs/framework/types"
import { readDraft } from "../../../draft"
import { AdminReorderStorefrontSectionsType } from "../../../validators"

export const POST = async (
  req: AuthenticatedMedusaRequest<AdminReorderStorefrontSectionsType>,
  res: MedusaResponse<HttpTypes.AdminStorefrontPageResponse>
) => {
  await reorderStorefrontSectionsWorkflow(req.scope).run({
    input: {
      page_id: req.params.id,
      section_ids: req.validatedBody.section_ids,
    },
  })

  res.json(await readDraft(req, req.params.id))
}
