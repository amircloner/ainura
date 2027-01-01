import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { listAdminDigipayTransactions } from "../../../../installments/digipay-operations"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const state =
    typeof req.query.state === "string" ? req.query.state : undefined
  const q = typeof req.query.q === "string" ? req.query.q : undefined
  const limit =
    typeof req.query.limit === "string" ? Number(req.query.limit) : undefined
  const offset =
    typeof req.query.offset === "string" ? Number(req.query.offset) : undefined

  const result = await listAdminDigipayTransactions(req.scope, {
    state,
    q,
    limit: Number.isFinite(limit) ? limit : undefined,
    offset: Number.isFinite(offset) ? offset : undefined,
  })
  res.setHeader("Cache-Control", "no-store")
  res.json(result)
}
