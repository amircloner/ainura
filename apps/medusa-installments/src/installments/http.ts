import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { MedusaStoreRequest } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { z } from "@medusajs/framework/zod"
import { installmentConfig, storefrontOrigin } from "./config"
import { handleCallback, parseCallback } from "./checkout"
import type { Gateway } from "./gateways"

export const StartInstallment = z.object({ provider_id: z.enum(["pp_snapppay_snapppay", "pp_digipay_digipay"]), idempotency_key: z.uuid() }).strict()
export const InstallmentReceipt = z.object({ receipt_id: z.uuid(), receipt_token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict()

export const storeAccess = (req: MedusaStoreRequest) => ({
  customerId: req.auth_context?.actor_id,
  salesChannels: req.publishable_key_context?.sales_channel_ids ?? [],
})

export async function paymentReturn(gateway: Gateway, req: MedusaRequest, res: MedusaResponse) {
  if (!installmentConfig(gateway)) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Installment gateway not found")
  const url = new URL("/checkout/installment-return", storefrontOrigin())
  if (req.method === "POST") {
    if (!req.is(["application/json", "application/x-www-form-urlencoded"])) {
      res.status(415).end()
      return
    }
    const callback = parseCallback(gateway, req.body)
    if (callback) {
      try {
        const receipt = await handleCallback(req.scope, gateway, callback)
        if (receipt) url.searchParams.set("receipt", receipt)
      } catch {
        req.scope.resolve(ContainerRegistrationKeys.LOGGER).warn(`Installment callback processing interrupted (${gateway})`)
        res.setHeader("Cache-Control", "no-store")
        res.status(503).end()
        return
      }
    }
  }
  res.setHeader("Cache-Control", "no-store")
  res.setHeader("Referrer-Policy", "no-referrer")
  res.redirect(303, url.href)
}
