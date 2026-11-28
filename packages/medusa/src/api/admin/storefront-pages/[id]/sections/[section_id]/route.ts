import {
  deleteStorefrontSectionsWorkflow,
  updateStorefrontSectionsWorkflow,
} from "@medusajs/core-flows"
import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { HttpTypes } from "@medusajs/framework/types"
import { AdminUpdateStorefrontSectionType } from "../../../validators"

export const POST = async (
  req: AuthenticatedMedusaRequest<AdminUpdateStorefrontSectionType>,
  res: MedusaResponse<HttpTypes.AdminStorefrontSectionResponse>
) => {
  const { result } = await updateStorefrontSectionsWorkflow(req.scope).run({
    input: {
      page_id: req.params.id,
      sections: [{ id: req.params.section_id, ...req.validatedBody }],
    },
  })

  res.status(200).json({
    storefront_section:
      result[0] as unknown as HttpTypes.AdminStorefrontSection,
  })
}

export const DELETE = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminStorefrontSectionDeleteResponse>
) => {
  await deleteStorefrontSectionsWorkflow(req.scope).run({
    input: { page_id: req.params.id, ids: [req.params.section_id] },
  })

  res.status(200).json({
    id: req.params.section_id,
    object: "storefront_section",
    deleted: true,
  })
}
