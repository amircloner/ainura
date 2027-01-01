import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import { blogWorkflow } from "../../../../../../workflows/blog"
import { blogActor } from "../../../../../access"
import { parse, parseId } from "../../../../../helpers"
import { postActions } from "../../../../../validators"

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogPostResponse>
) => {
  const action = req.params.action as HttpTypes.AdminBlogAction
  const rule = postActions[action]
  if (!rule) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "Blog action not found"
    )
  }
  const actor = await blogActor(req, rule.policy)
  const input = parse(rule.schema, req.body)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action, id: parseId(req.params.id), actor, input },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}
