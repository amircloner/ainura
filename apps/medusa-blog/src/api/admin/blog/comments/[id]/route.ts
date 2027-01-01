import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { blogWorkflow } from "../../../../../workflows/blog"
import { blogActor } from "../../../../access"
import { parse, parseId } from "../../../../helpers"
import { adminRules } from "../../../../validators"

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogCommentResponse>
) => {
  const actor = await blogActor(req, "comments")
  const input = parse(adminRules.moderate.schema, req.body)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "moderate", id: parseId(req.params.id), actor, input },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}
