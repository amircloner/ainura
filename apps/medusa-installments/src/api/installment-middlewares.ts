import {
  validateAndTransformBody,
  type MiddlewareRoute,
} from "@medusajs/framework/http"
import { InstallmentReceipt, StartInstallment } from "../installments/http"
import { adminDigipayMiddlewares } from "./admin/digipay/middlewares"
import { adminInstallmentOperationMiddlewares } from "./admin/installments/middlewares"

export const installmentMiddlewares: MiddlewareRoute[] = [
  ...adminInstallmentOperationMiddlewares,
  ...adminDigipayMiddlewares,
  {
    matcher: "/store/carts/:id/installment-payment",
    methods: ["POST"],
    bodyParser: { sizeLimit: "2kb" },
    middlewares: [validateAndTransformBody(StartInstallment)],
  },
  {
    matcher: "/store/installments/status",
    methods: ["POST"],
    bodyParser: { sizeLimit: "2kb" },
    middlewares: [validateAndTransformBody(InstallmentReceipt)],
  },
  {
    matcher: "/payments/installments/:gateway/callback",
    methods: ["POST"],
    bodyParser: { sizeLimit: "8kb" },
    middlewares: [],
  },
]
