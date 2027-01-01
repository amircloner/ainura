import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { blogWorkflow } from "../../../../workflows/blog"
import { blogActor } from "../../../access"
import { parse } from "../../../helpers"
import { adminRules } from "../../../validators"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogCommentListResponse>
) => {
  const actor = await blogActor(req, "comments")
  const input = parse(adminRules.comments.schema, req.query)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "comments", actor, input },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}
