import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import type { z } from "@medusajs/framework/zod"
import { triggerDigipayDeliveryForAttempt } from "../../../../../../installments/digipay-operations"
import type { AdminTriggerDigipayDelivery } from "../../../middlewares"

export const POST = async (
  req: AuthenticatedMedusaRequest<z.infer<typeof AdminTriggerDigipayDelivery>>,
  res: MedusaResponse
) => {
  const id = req.params.id
  if (!/^insatt_[A-Za-z0-9]{1,64}$/.test(id)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Invalid attempt ID")
  }
  const body = req.validatedBody
  const operation = await triggerDigipayDeliveryForAttempt(req.scope, id, {
    invoiceNumber: body?.invoice_number,
    deliveryDate: body?.delivery_date,
    products: body?.products,
  })
  res.setHeader("Cache-Control", "no-store")
  res.json({ operation })
}
