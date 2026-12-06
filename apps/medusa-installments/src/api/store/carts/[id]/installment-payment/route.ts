import type { MedusaResponse } from "@medusajs/framework/http"
import type { MedusaStoreRequest } from "@medusajs/framework/types"
import type { z } from "@medusajs/framework/zod"
import { CLOSED_START_REQUEST, startInstallment } from "../../../../../installments/checkout"
import { type StartInstallment, storeAccess } from "../../../../../installments/http"

export async function POST(req: MedusaStoreRequest<z.infer<typeof StartInstallment>>, res: MedusaResponse) {
  const { provider_id, idempotency_key } = req.validatedBody
  res.setHeader("Cache-Control", "no-store")
  try {
    res.json(await startInstallment(req.scope, req.params.id, storeAccess(req), provider_id, idempotency_key))
  } catch (error) {
    if (!(error instanceof Error) || error.message !== CLOSED_START_REQUEST) throw error
    res.status(410).json({ message: CLOSED_START_REQUEST })
  }
}
