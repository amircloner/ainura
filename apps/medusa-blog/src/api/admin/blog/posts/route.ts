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
  res: MedusaResponse<HttpTypes.AdminBlogPostListResponse>
) => {
  const actor = await blogActor(req, "read")
  const input = parse(adminRules.list.schema, req.query)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "list", actor, input },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogPostResponse>
) => {
  const actor = await blogActor(req, "create")
  const input = parse(adminRules.create.schema, req.body)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "create", actor, input },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}
