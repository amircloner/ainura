import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { blogWorkflow } from "../../../../../../workflows/blog"
import { blogActor } from "../../../../../access"
import { parse, parseId } from "../../../../../helpers"
import { adminRules } from "../../../../../validators"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogRevisionListResponse>
) => {
  const actor = await blogActor(req, "read")
  const input = parse(adminRules.revisions.schema, req.query)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "revisions", id: parseId(req.params.id), actor, input },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}
