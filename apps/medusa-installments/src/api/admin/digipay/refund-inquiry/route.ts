import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { directDigipayRefundInquiry } from "../../../../installments/digipay-operations"
import type { AdminDirectDigipayRefundInquiry } from "../middlewares"

export const POST = async (
  req: AuthenticatedMedusaRequest<
    z.infer<typeof AdminDirectDigipayRefundInquiry>
  >,
  res: MedusaResponse
) => {
  const { inquiry_id, refund_type } = req.validatedBody
  const inquiry = await directDigipayRefundInquiry(
    req.scope,
    inquiry_id,
    refund_type
  )
  res.setHeader("Cache-Control", "no-store")
  res.json({ inquiry })
}
