import assert from "node:assert/strict"
import test from "node:test"
import { demoDeliveryDays, demoShippingOptions } from "../checkout.ts"
import {
  cartPriceBreakdown,
  formatPrice,
  reviewStats,
  toPersian,
} from "../format.ts"
import type { CatalogReview } from "../seed-data.ts"

test("formatPrice formats Toman and converts Rial values to Toman", () => {
  assert.equal(formatPrice(1_690_000), "۱٬۶۹۰٬۰۰۰ تومان")
  assert.equal(formatPrice(16_900_000, "irr"), "۱٬۶۹۰٬۰۰۰ تومان")
  assert.equal(toPersian("36 - 41"), "۳۶ - ۴۱")
})

test("cart summary combines sale and coupon savings without changing subtotal", () => {
  const lines = [
    { quantity: 2, variant: { originalPrice: 100, price: 80 } },
    { quantity: 1, variant: { originalPrice: 20, price: 30 } },
  ]
  assert.deepEqual(cartPriceBreakdown(lines, 190, 15), {
    beforeDiscount: 230,
    savings: 55,
  })
})

test("demo shipping quotes and dates distinguish standard from next-day express", () => {
  assert.deepEqual(
    demoShippingOptions(2_499_999).map(({ amount }) => amount),
    [85_000, 145_000]
  )
  assert.deepEqual(
    demoShippingOptions(2_500_000).map(({ amount }) => amount),
    [0, 145_000]
  )
  const start = Date.UTC(2026, 10, 28, 21, 30)
  const standard = demoDeliveryDays(start, false)
  assert.equal(standard.length, 8)
  assert.equal(standard[0].toISOString(), "2026-12-01T21:30:00.000Z")
  assert.deepEqual(demoDeliveryDays(start, true), [
    new Date("2026-11-29T21:30:00.000Z"),
  ])
})

test("reviewStats computes rating distribution and recommendation rate", () => {
  const sampleReviews: CatalogReview[] = [
    {
      id: "rev_1",
      customer_name: "نگین",
      rating: 5,
      title: "عالی",
      content: "دوخت تمیز",
      pros: [],
      cons: [],
      is_recommended: true,
      verified_purchase: true,
      created_at: "2026-11-10T10:00:00.000Z",
    },
    {
      id: "rev_2",
      customer_name: "مریم",
      rating: 4,
      title: "خوب",
      content: "تنخور مناسب",
      pros: [],
      cons: [],
      is_recommended: true,
      verified_purchase: true,
      created_at: "2026-11-04T14:30:00.000Z",
    },
  ]
  const stats = reviewStats("prod_22797531", sampleReviews)
  assert.equal(stats.total_count, 2)
  assert.equal(stats.average_rating, 4.5)
  assert.equal(stats.distribution[5], 1)
  assert.equal(stats.distribution[4], 1)
  assert.equal(stats.recommendation_percentage, 100)
  const withTextOnly = reviewStats("prod_22797531", [
    ...sampleReviews,
    { ...sampleReviews[0], id: "rev_3", rating: null, is_recommended: false },
  ])
  assert.deepEqual(withTextOnly, { ...stats, total_count: 3 })
})
