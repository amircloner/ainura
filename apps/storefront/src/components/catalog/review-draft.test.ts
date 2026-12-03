import assert from "node:assert/strict"
import test from "node:test"
import { ANONYMOUS_REVIEW_NAME, readReviewDraft } from "./review-draft.ts"

test("text-only reviews omit ratings and do not imply a recommendation", () => {
  const form = new FormData()
  form.set("content", "  ")
  assert.equal(readReviewDraft(form, false), null)
  form.set("content", "  متن دیدگاه  ")
  const draft = readReviewDraft(form, false)
  assert.deepEqual(draft, {
    customer_name: undefined,
    content: "متن دیدگاه",
  })
  assert.equal(
    readReviewDraft(form, true)?.customer_name,
    ANONYMOUS_REVIEW_NAME
  )
})
