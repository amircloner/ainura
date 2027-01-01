import {
  authorize,
  type MiddlewareRoute,
  validateAndTransformBody,
} from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"

export const AdminUpdateDigipaySettings = z.strictObject({
  enabled: z.boolean().optional(),
  api_url: z.string().url().optional(),
  callback_url: z.string().url().nullable().or(z.literal("")).optional(),
  redirect_origins: z.array(z.string().min(1)).max(20).optional(),
  digipay_version: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected yyyy-MM-dd")
    .optional(),
  max_payable_seconds: z.number().int().min(60).max(86400).optional(),
  allowed_purchase_types: z
    .array(z.union([z.literal(5), z.literal(11), z.literal(13), z.literal(24)]))
    .min(1)
    .max(4)
    .optional(),
  default_product_type: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])
    .optional(),
  auto_delivery_on_fulfillment: z.boolean().optional(),
  refund_enabled: z.boolean().optional(),
  merchant_ready: z.boolean().optional(),
  panel_refunds_approved: z.boolean().optional(),
  storefront_origin: z.string().url().nullable().or(z.literal("")).optional(),
  client_id: z.string().max(255).nullable().optional(),
  client_secret: z.string().max(512).nullable().optional(),
  clear_client_secret: z.boolean().optional(),
  username: z.string().max(255).nullable().optional(),
  password: z.string().max(512).nullable().optional(),
  clear_password: z.boolean().optional(),
})

export const AdminCreateDigipayRefund = z.strictObject({
  attempt_id: z.string().min(1).max(128).optional(),
  order_id: z.string().min(1).max(128).optional(),
  amount_rials: z.number().int().positive().optional(),
  refund_type: z
    .union([z.literal(0), z.literal(5), z.literal(11), z.literal(13)])
    .optional(),
  customer_name: z.string().max(200).optional(),
  description: z.string().max(500).optional(),
  sale_order_id: z.string().max(100).optional(),
  idempotency_key: z.string().uuid().optional(),
})

export const AdminDirectDigipayRefundInquiry = z.strictObject({
  inquiry_id: z.string().trim().min(1).max(128),
  refund_type: z.union([
    z.literal(0),
    z.literal(5),
    z.literal(11),
    z.literal(13),
  ]),
})

export const AdminTriggerDigipayDelivery = z.strictObject({
  invoice_number: z.string().trim().min(1).max(128).optional(),
  delivery_date: z.number().int().positive().optional(),
  products: z.array(z.string().trim().min(1).max(300)).min(1).max(100).optional(),
})

export const adminDigipayMiddlewares: MiddlewareRoute[] = [
  {
    matcher: "/admin/digipay/settings",
    methods: ["GET"],
    middlewares: [authorize([{ resource: "store", operation: "read" }])],
  },
  {
    matcher: "/admin/digipay/settings",
    methods: ["POST"],
    middlewares: [
      authorize([{ resource: "store", operation: "update" }]),
      validateAndTransformBody(AdminUpdateDigipaySettings),
    ],
  },
  {
    matcher: "/admin/digipay/test-connection",
    methods: ["POST"],
    middlewares: [authorize([{ resource: "store", operation: "update" }])],
  },
  {
    matcher: "/admin/digipay/transactions",
    methods: ["GET"],
    middlewares: [authorize([{ resource: "payment", operation: "read" }])],
  },
  {
    matcher: "/admin/digipay/attempts/:id/deliver",
    methods: ["POST"],
    middlewares: [
      authorize([
        { resource: "order", operation: "update" },
        { resource: "payment", operation: "read" },
      ]),
      validateAndTransformBody(AdminTriggerDigipayDelivery),
    ],
  },
  {
    matcher: "/admin/digipay/refunds",
    methods: ["POST"],
    middlewares: [
      authorize([
        { resource: "payment", operation: "read" },
        { resource: "refund", operation: "create" },
      ]),
      validateAndTransformBody(AdminCreateDigipayRefund),
    ],
  },
  {
    matcher: "/admin/digipay/refunds/:id/inquiry",
    methods: ["POST"],
    middlewares: [authorize([{ resource: "payment", operation: "read" }])],
  },
  {
    matcher: "/admin/digipay/refund-inquiry",
    methods: ["POST"],
    middlewares: [
      authorize([{ resource: "payment", operation: "read" }]),
      validateAndTransformBody(AdminDirectDigipayRefundInquiry),
    ],
  },
]
