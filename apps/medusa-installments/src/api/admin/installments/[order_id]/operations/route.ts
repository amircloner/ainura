import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import type { z } from "@medusajs/framework/zod"
import { runSnapppayOperation } from "../../../../../installments/operations"
import type { AdminInstallmentOperation } from "../../middlewares"

export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof AdminInstallmentOperation>>,
  res: MedusaResponse
) {
  if (!req.auth_context?.actor_id || req.validatedBody?.confirm !== true) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Explicit confirmation is required"
    )
  }
  if (!/^order_[A-Za-z0-9]{1,64}$/.test(req.params.order_id)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Invalid order ID")
  }
  const { action, idempotency_key } = req.validatedBody
  const result = await runSnapppayOperation(
    req.scope,
    req.params.order_id,
    req.auth_context.actor_id,
    action,
    idempotency_key.toLowerCase()
  )
  res.json(result)
}
