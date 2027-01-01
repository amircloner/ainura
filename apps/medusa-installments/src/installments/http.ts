import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { MedusaStoreRequest } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { z } from "@medusajs/framework/zod"
import { handleCallback, parseCallback } from "./checkout"
import { installmentConfig, storefrontOrigin } from "./config"
import type { Gateway } from "./gateways"
import { resolveDigipayRuntimeConfig } from "./settings"

export const StartInstallment = z
  .object({
    provider_id: z.enum(["pp_snapppay_snapppay", "pp_digipay_digipay"]),
    idempotency_key: z.uuid(),
  })
  .strict()
export const InstallmentReceipt = z
  .object({
    receipt_id: z.uuid(),
    receipt_token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  })
  .strict()

export const storeAccess = (req: MedusaStoreRequest) => ({
  customerId: req.auth_context?.actor_id,
  salesChannels: req.publishable_key_context?.sales_channel_ids ?? [],
})

export async function paymentReturn(
  gateway: Gateway,
  req: MedusaRequest,
  res: MedusaResponse
) {
  const digiConfig =
    gateway === "digipay"
      ? await resolveDigipayRuntimeConfig(req.scope).catch(() => undefined)
      : undefined
  const activeConfig =
    gateway === "digipay" ? digiConfig : installmentConfig(gateway)
  if (!activeConfig) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "Installment gateway not found"
    )
  }
  const returnOrigin =
    (gateway === "digipay" && digiConfig?.storefrontOrigin) ||
    storefrontOrigin()
  const url = new URL("/checkout/installment-return", returnOrigin)
  if (req.method === "POST") {
    if (!req.is(["application/json", "application/x-www-form-urlencoded"])) {
      res.status(415).end()
      return
    }
    const callback =
      gateway === "digipay"
        ? parseCallback(gateway, req.body, digiConfig?.allowedPurchaseTypes)
        : parseCallback(gateway, req.body)
    if (callback) {
      try {
        const receipt = await handleCallback(req.scope, gateway, callback)
        if (receipt) url.searchParams.set("receipt", receipt)
      } catch {
        req.scope
          .resolve(ContainerRegistrationKeys.LOGGER)
          .warn(`Installment callback processing interrupted (${gateway})`)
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
