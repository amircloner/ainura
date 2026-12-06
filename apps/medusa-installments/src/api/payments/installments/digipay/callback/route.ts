import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { paymentReturn } from "../../../../../installments/http"

export const AUTHENTICATE = false
export const CORS = false

export const POST = (req: MedusaRequest, res: MedusaResponse) => paymentReturn("digipay", req, res)
export const GET = POST
