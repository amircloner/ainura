import type { MedusaResponse } from "@medusajs/framework/http"
import type { MedusaStoreRequest } from "@medusajs/framework/types"
import { installmentOptions } from "../../../../../installments/checkout"
import { storeAccess } from "../../../../../installments/http"

export async function GET(req: MedusaStoreRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  res.json({ options: await installmentOptions(req.scope, req.params.id, storeAccess(req)) })
}
