import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { HttpTypes } from "@medusajs/framework/types"
import { blogWorkflow } from "../../../../workflows/blog"
import { parse, parseKind, projectFields } from "../../../helpers"
import { storeTerms } from "../../../validators"

export const GET = async (
  req: MedusaRequest,
  res: MedusaResponse<HttpTypes.BlogTermListResponse>
) => {
  const kind = parseKind(req.params.kind)
  const input = parse(storeTerms, req.query)
  const { result } = await blogWorkflow(req.scope).run({
    input: { action: "store-terms", kind, input },
  })
  res.setHeader("Cache-Control", "no-store")
  res.json({
    ...result,
    terms: input.fields
      ? result.terms.map((term: Record<string, unknown>) =>
          projectFields(term, input.fields)
        )
      : result.terms,
  })
}
