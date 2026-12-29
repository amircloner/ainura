import { authorize, MiddlewareRoute } from "@medusajs/framework/http"
import { PolicyOperation } from "@medusajs/framework/utils"
import { validateAndTransformQuery } from "@medusajs/framework"
import { AdminGetMarketingReportsParams } from "./validators"

export const adminMarketingReportsRoutesMiddlewares: MiddlewareRoute[] = [
  {
    method: ["GET"],
    matcher: "/admin/marketing-reports",
    middlewares: [
      authorize([
        {
          resource: "order",
          operation: PolicyOperation.read,
        },
        {
          resource: "promotion",
          operation: PolicyOperation.read,
        },
      ]),
      validateAndTransformQuery(AdminGetMarketingReportsParams, {}),
    ],
  },
]
