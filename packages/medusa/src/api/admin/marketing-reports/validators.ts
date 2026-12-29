import { z } from "@medusajs/framework/zod"

export const AdminMarketingReportsInterval = z.enum(["day", "week", "month"])

export const AdminGetMarketingReportsParams = z.object({
  after: z.string().optional(),
  before: z.string().optional(),
  interval: AdminMarketingReportsInterval.default("day"),
  currency_code: z.string().min(2).max(10).optional(),
  include_canceled: z
    .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
    .optional()
    .transform((val) => val === true || val === "true" || val === "1"),
  compare: z
    .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
    .optional()
    .transform((val) => {
      if (val === undefined) {
        return true
      }

      return val === true || val === "true" || val === "1"
    }),
})

export type AdminGetMarketingReportsQuery = z.infer<
  typeof AdminGetMarketingReportsParams
>
