import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { blogWorkflow } from "../../../../../workflows/blog"
import { blogActor } from "../../../../access"
import { parse, parseId, parseKind } from "../../../../helpers"
import { adminRules } from "../../../../validators"

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogTermResponse>
) => {
  const kind = parseKind(req.params.kind)
  const actor = await blogActor(req, "taxonomy")
  const input = parse(adminRules["update-term"].schema, req.body)
  const { result } = await blogWorkflow(req.scope).run({
    input: {
      action: "update-term",
      kind,
      id: parseId(req.params.id),
      actor,
      input,
    },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}

export const DELETE = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogTermDeleteResponse>
) => {
  const kind = parseKind(req.params.kind)
  const actor = await blogActor(req, "taxonomy")
  parse(adminRules["delete-term"].schema, req.query)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "delete-term", kind, id: parseId(req.params.id), actor },
  })
  res.setHeader("Cache-Control", "no-store, private")
  res.json(result)
}
