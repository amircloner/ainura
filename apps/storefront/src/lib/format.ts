export const toPersian = (value: string | number) =>
  String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)])

export const latinDigits = (value: string) =>
  value.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15))

export function formatPrice(amount: number, currency = "irt") {
  const code = currency.toLowerCase()
  const format = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 })
  if (code === "irr" || code === "irt") {
    return `${format.format(code === "irr" ? amount / 10 : amount)} تومان`
  }
  return `${format.format(amount)} ${code.toUpperCase()}`
}

export function cartPriceBreakdown(
  lines: {
    quantity: number
    variant: { originalPrice: number; price: number }
  }[],
  subtotal: number,
  discount: number
) {
  const saleSavings = lines.reduce(
    (sum, { quantity, variant }) =>
      sum + Math.max(0, variant.originalPrice - variant.price) * quantity,
    0
  )
  return {
    beforeDiscount: subtotal + saleSavings,
    savings: discount + saleSavings,
  }
}

export function reviewStats<
  T extends { rating: number | null; is_recommended?: boolean },
>(product_id: string, reviews: T[]) {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  let sum = 0
  let rated = 0
  let recommended = 0
  for (const review of reviews) {
    if (review.rating != null && review.rating in distribution) {
      distribution[review.rating as keyof typeof distribution]++
      sum += review.rating
      rated++
      recommended += Number(review.is_recommended === true)
    }
  }
  return {
    product_id,
    average_rating: rated ? Math.round((sum * 10) / rated) / 10 : 0,
    total_count: reviews.length,
    recommendation_percentage: rated
      ? Math.round((recommended * 100) / rated)
      : 0,
    distribution,
  }
}
