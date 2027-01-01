import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { inquireDigipayRefundOperation } from "../../../../../../installments/digipay-operations"

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const id = req.params.id
  if (!/^insop_[A-Za-z0-9]{1,64}$/.test(id)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid operation ID"
    )
  }
  const result = await inquireDigipayRefundOperation(req.scope, id)
  res.setHeader("Cache-Control", "no-store")
  res.json(result)
}
