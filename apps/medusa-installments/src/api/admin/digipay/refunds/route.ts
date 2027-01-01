import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import type { z } from "@medusajs/framework/zod"
import { createDigipayRefund } from "../../../../installments/digipay-operations"
import type { AdminCreateDigipayRefund } from "../middlewares"

export const POST = async (
  req: AuthenticatedMedusaRequest<z.infer<typeof AdminCreateDigipayRefund>>,
  res: MedusaResponse
) => {
  const body = req.validatedBody
  if (!body.attempt_id && !body.order_id) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Provide either attempt_id or order_id"
    )
  }
  const result = await createDigipayRefund(req.scope, {
    attemptId: body.attempt_id,
    orderId: body.order_id,
    amountRials: body.amount_rials,
    refundType: body.refund_type,
    customerName: body.customer_name,
    description: body.description,
    saleOrderId: body.sale_order_id,
    idempotencyKey: body.idempotency_key,
    actorId: req.auth_context?.actor_id,
  })
  res.setHeader("Cache-Control", "no-store")
  res.json(result)
}
