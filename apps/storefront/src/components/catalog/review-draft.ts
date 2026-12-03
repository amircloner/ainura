export const REVIEW_RATINGS = [5, 4, 3, 2, 1]
export const ANONYMOUS_REVIEW_NAME = "کاربر آینورا"

export function readReviewDraft(form: FormData, anonymous: boolean) {
  const content = String(form.get("content") ?? "").trim()
  if (!content) return null
  return {
    content,
    customer_name: anonymous ? ANONYMOUS_REVIEW_NAME : undefined,
  }
}
