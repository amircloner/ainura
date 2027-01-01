import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { blogWorkflow } from "../../../../../workflows/blog"
import { blogActor } from "../../../../access"
import { parse, parseId } from "../../../../helpers"
import { adminRules } from "../../../../validators"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogPostResponse>
) => {
  const actor = await blogActor(req, "read")
  parse(adminRules.retrieve.schema, req.query)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "retrieve", id: parseId(req.params.id), actor },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogPostResponse>
) => {
  const actor = await blogActor(req, "update")
  const input = parse(adminRules.update.schema, req.body)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "update", id: parseId(req.params.id), actor, input },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}
