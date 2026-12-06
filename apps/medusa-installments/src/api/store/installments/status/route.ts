import type { MedusaResponse } from "@medusajs/framework/http"
import type { MedusaStoreRequest } from "@medusajs/framework/types"
import type { z } from "@medusajs/framework/zod"
import { installmentStatus } from "../../../../installments/checkout"
import type { InstallmentReceipt } from "../../../../installments/http"

export async function POST(req: MedusaStoreRequest<z.infer<typeof InstallmentReceipt>>, res: MedusaResponse) {
  const { receipt_id, receipt_token } = req.validatedBody
  res.setHeader("Cache-Control", "no-store")
  res.json(await installmentStatus(req.scope, receipt_id, receipt_token))
}
