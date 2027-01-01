import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { blogWorkflow } from "../../../../workflows/blog"
import { blogActor } from "../../../access"
import { parse, parseKind } from "../../../helpers"
import { adminRules } from "../../../validators"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.BlogTermListResponse>
) => {
  const kind = parseKind(req.params.kind)
  const actor = await blogActor(req, "terms")
  const input = parse(adminRules.terms.schema, req.query)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "terms", kind, actor, input },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogTermResponse>
) => {
  const kind = parseKind(req.params.kind)
  const actor = await blogActor(req, "taxonomy")
  const input = parse(adminRules["create-term"].schema, req.body)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "create-term", kind, actor, input },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}
