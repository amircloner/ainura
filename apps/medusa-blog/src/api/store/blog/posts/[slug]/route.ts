import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { listVisibleProducts } from "@medusajs/medusa/api/store/utils/visible-products"
import { blogWorkflow } from "../../../../../workflows/blog"
import { parse, parseSlug, projectFields } from "../../../../helpers"
import { storePost } from "../../../../validators"

function wantsProductIds(fields?: string) {
  if (!fields) return true
  const tokens = fields
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
  if (!tokens.length) return true
  const includes = tokens.filter((token) => !token.startsWith("-"))
  const onlyExcludes = includes.every((token) => token.startsWith("+"))
  if (tokens.includes("-product_ids")) return false
  if (onlyExcludes) return true
  return includes.some((token) => token.replace(/^\+/, "") === "product_ids")
}

export const GET = async (
  req: MedusaRequest,
  res: MedusaResponse<HttpTypes.StoreBlogPostResponse>
) => {
  const input = parse(storePost, req.query)
  const slug = parseSlug(req.params.slug)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "store-post", id: slug, input },
  })
  const post = result.post as HttpTypes.StoreBlogPost
  if (post.product_ids?.length && wantsProductIds(input.fields)) {
    const visible = new Set(
      (
        await listVisibleProducts(req, { id: post.product_ids }, ["id"]).catch(
          () => []
        )
      ).map((product) => product.id)
    )
    post.product_ids = post.product_ids.filter((id) => visible.has(id))
  }
  res.setHeader("Cache-Control", "no-store")
  res.json({
    post: input.fields
      ? (projectFields(
          post as unknown as Record<string, unknown>,
          input.fields
        ) as unknown as HttpTypes.StoreBlogPost)
      : post,
  })
}
