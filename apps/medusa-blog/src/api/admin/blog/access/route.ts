import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { blogActor } from "../../../access"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.AdminBlogAccessResponse>
) => {
  const { access } = await blogActor(req)
  res.setHeader("Cache-Control", "no-store, private")
  res.json({ access })
}
