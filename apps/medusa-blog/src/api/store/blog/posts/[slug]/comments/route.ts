import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import { blogWorkflow, sanitizeComments } from "../../../../../../workflows/blog"
import { parse, parseSlug, projectFields } from "../../../../../helpers"
import { commentBody, storeComments } from "../../../../../validators"

export const GET = async (
  req: MedusaRequest,
  res: MedusaResponse<HttpTypes.StoreBlogCommentListResponse>
) => {
  const input = parse(storeComments, req.query)
  const slug = parseSlug(req.params.slug)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "store-comments", id: slug, input },
  })
  const comments = await sanitizeComments(req.scope, result.comments, false)
  res.setHeader("Cache-Control", "no-store")
  res.json({
    ...result,
    comments: input.fields
      ? comments.map((comment) =>
          projectFields(
            comment as unknown as Record<string, unknown>,
            input.fields
          )
        )
      : comments,
  })
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.StoreBlogCommentResponse>
) => {
  const actorId = req.auth_context?.actor_id
  if (!actorId || req.auth_context.actor_type !== "customer") {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Customer login required"
    )
  }
  const slug = parseSlug(req.params.slug)
  const input = parse(commentBody, req.body)
  try {
    const { result } = await blogWorkflow(req.scope).run({
      input: {
        action: "comment",
        id: slug,
        actor: { id: actorId },
        input,
      },
    })
    res.setHeader("Cache-Control", "no-store")
    res.json(result)
  } catch (error) {
    if (MedusaError.isMedusaError(error) && error.code === "rate_limited") {
      ;(res as MedusaResponse).status(429).json({
        type: error.type,
        message: error.message,
      })
      return
    }
    throw error
  }
}
