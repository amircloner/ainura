import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { testDigipayConnection } from "../../../../installments/digipay-operations"

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const result = await testDigipayConnection(req.scope)
  res.setHeader("Cache-Control", "no-store")
  res.json({ result })
}
