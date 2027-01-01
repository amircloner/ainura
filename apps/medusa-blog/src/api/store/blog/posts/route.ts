import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { blogWorkflow } from "../../../../workflows/blog"
import { parse, projectFields } from "../../../helpers"
import { storePosts } from "../../../validators"

export const GET = async (
  req: MedusaRequest,
  res: MedusaResponse<HttpTypes.StoreBlogPostListResponse>
) => {
  const input = parse(storePosts, req.query)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "store-posts", input },
  })
  res.setHeader("Cache-Control", "no-store")
  res.json({
    ...result,
    posts: input.fields
      ? result.posts.map((post: Record<string, unknown>) =>
          projectFields(post, input.fields)
        )
      : result.posts,
  })
}
