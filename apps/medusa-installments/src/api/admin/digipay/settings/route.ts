import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  getAdminDigipaySettings,
  saveAdminDigipaySettings,
} from "../../../../installments/settings"
import type { AdminUpdateDigipaySettings } from "../middlewares"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const settings = await getAdminDigipaySettings(req.scope)
  res.setHeader("Cache-Control", "no-store")
  res.json({ settings })
}

export const POST = async (
  req: AuthenticatedMedusaRequest<z.infer<typeof AdminUpdateDigipaySettings>>,
  res: MedusaResponse
) => {
  const settings = await saveAdminDigipaySettings(req.scope, req.validatedBody)
  res.setHeader("Cache-Control", "no-store")
  res.json({ settings })
}
