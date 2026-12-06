import {
  authorize,
  type MiddlewareRoute,
  validateAndTransformBody,
} from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"

export const AdminInstallmentOperation = z.strictObject({
  confirm: z.literal(true),
  action: z.enum(["cancel", "reduce"]),
  idempotency_key: z.string().uuid(),
})

export const adminInstallmentOperationMiddlewares: MiddlewareRoute[] = [
  {
    matcher: "/admin/installments/:order_id/operations",
    methods: ["POST"],
    middlewares: [
      authorize([
        { resource: "order", operation: "read" },
        { resource: "order", operation: "update" },
        { resource: "payment", operation: "read" },
        { resource: "refund", operation: "create" },
      ]),
      validateAndTransformBody(AdminInstallmentOperation),
    ],
  },
]
