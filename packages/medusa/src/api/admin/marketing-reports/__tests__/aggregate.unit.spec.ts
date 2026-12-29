import {
  buildMarketingReports,
  resolveReportDateRange,
  type RawReportCampaign,
  type RawReportOrder,
  type RawReportProduct,
  type RawReportPromotion,
} from "../aggregate"

describe("marketing reports aggregation", () => {
  const after = new Date("2026-12-01T00:00:00.000Z")
  const before = new Date("2026-12-03T23:59:59.999Z")
  const previousAfter = new Date("2026-11-28T00:00:00.000Z")
  const previousBefore = new Date("2026-11-30T23:59:59.999Z")

  const campaigns: RawReportCampaign[] = [
    {
      id: "camp_winter",
      name: "جشنواره زمستانی",
      campaign_identifier: "winter-2026",
      starts_at: "2026-12-01T00:00:00.000Z",
      ends_at: "2026-12-30T00:00:00.000Z",
      budget: {
        type: "spend",
        limit: 5_000_000,
        used: 300_000,
        currency_code: "irt",
      },
      promotions: [{ id: "promo_1", code: "WINTER20" }],
    },
  ]

  const promotions: RawReportPromotion[] = [
    {
      id: "promo_1",
      code: "WINTER20",
      status: "active",
      type: "standard",
      is_automatic: false,
      limit: 100,
      used: 2,
      campaign_id: "camp_winter",
      campaign: {
        id: "camp_winter",
        name: "جشنواره زمستانی",
        campaign_identifier: "winter-2026",
      },
    },
    {
      id: "promo_unused",
      code: "WELCOME10",
      status: "active",
      type: "standard",
      is_automatic: false,
      limit: 50,
      used: 0,
      campaign_id: null,
    },
  ]

  const products: RawReportProduct[] = [
    {
      id: "prod_coat",
      title: "پالتو پشمی",
      categories: [{ id: "cat_outer", name: "پالتو و کاپشن" }],
    },
    {
      id: "prod_scarf",
      title: "شال بافت",
      categories: [{ id: "cat_acc", name: "اکسسوری" }],
    },
  ]

  const ordersInWindow: RawReportOrder[] = [
    {
      id: "ord_prev",
      display_id: 1,
      status: "completed",
      currency_code: "irt",
      created_at: "2026-11-29T10:00:00.000Z",
      customer_id: "cus_1",
      total: 1_000_000,
      item_subtotal: 950_000,
      discount_total: 0,
      tax_total: 0,
      shipping_total: 50_000,
      items: [
        {
          id: "li_prev",
          product_id: "prod_scarf",
          product_title: "شال بافت",
          quantity: 1,
          unit_price: 950_000,
          subtotal: 950_000,
          discount_total: 0,
        },
      ],
    },
    {
      id: "ord_1",
      display_id: 2,
      status: "completed",
      currency_code: "irt",
      created_at: "2026-12-01T12:00:00.000Z",
      customer_id: "cus_1",
      metadata: {
        utm_source: "instagram",
        utm_medium: "social",
        utm_campaign: "winter_story",
        source_type: "utm",
      },
      total: 1_850_000,
      item_subtotal: 2_000_000,
      discount_total: 200_000,
      tax_total: 0,
      shipping_total: 50_000,
      summary: { refunded_total: 0 },
      items: [
        {
          id: "li_1",
          product_id: "prod_coat",
          product_title: "پالتو پشمی",
          variant_sku: "COAT-01",
          quantity: 1,
          unit_price: 2_000_000,
          subtotal: 2_000_000,
          discount_total: 200_000,
          adjustments: [
            {
              code: "WINTER20",
              amount: 200_000,
              promotion_id: "promo_1",
            },
          ],
        },
      ],
    },
    {
      id: "ord_2",
      display_id: 3,
      status: "pending",
      currency_code: "irt",
      created_at: "2026-12-03T15:00:00.000Z",
      customer_id: "cus_2",
      total: 900_000,
      item_subtotal: 1_000_000,
      discount_total: 100_000,
      tax_total: 0,
      shipping_total: 0,
      summary: { refunded_total: 100_000 },
      items: [
        {
          id: "li_2",
          product_id: "prod_scarf",
          product_title: "شال بافت",
          quantity: 2,
          unit_price: 500_000,
          subtotal: 1_000_000,
          discount_total: 100_000,
          adjustments: [
            {
              code: "WINTER20",
              amount: 100_000,
              promotion_id: "promo_1",
            },
          ],
        },
      ],
    },
    {
      id: "ord_canceled",
      display_id: 4,
      status: "canceled",
      currency_code: "irt",
      created_at: "2026-12-02T10:00:00.000Z",
      customer_id: "cus_3",
      total: 500_000,
      item_subtotal: 500_000,
      discount_total: 0,
      tax_total: 0,
      shipping_total: 0,
      items: [],
    },
  ]

  it("computes WooCommerce-style totals, deltas, zero-filled intervals, coupons, campaigns, products, categories, segments, and attribution", () => {
    const result = buildMarketingReports({
      ordersInWindow,
      priorCustomerKeys: new Set(),
      promotions,
      campaigns,
      products,
      after,
      before,
      previousAfter,
      previousBefore,
      interval: "day",
      defaultCurrency: "irt",
      includeCanceled: false,
      compare: true,
    })

    expect(result.totals.orders_count).toBe(2)
    expect(result.totals.gross_sales).toBe(3_000_000)
    expect(result.totals.coupons_discount).toBe(300_000)
    expect(result.totals.discounted_orders_count).toBe(2)
    expect(result.totals.unique_coupons_count).toBe(1)
    expect(result.totals.refunds).toBe(100_000)
    expect(result.totals.total_sales).toBe(2_650_000)
    expect(result.totals.net_revenue).toBe(2_600_000)
    expect(result.totals.avg_order_value).toBe(1_325_000)
    expect(result.totals.num_items_sold).toBe(3)
    expect(result.totals.returning_customers).toBe(1)
    expect(result.totals.new_customers).toBe(1)
    expect(result.totals.discount_rate).toBe(10)

    // Previous period comparison (1_000_000 -> 2_650_000 = +165%)
    expect(result.deltas?.total_sales).toBe(165)

    // Day 2026-12-02 is zero-filled because canceled order was excluded
    expect(result.intervals.map((i) => i.date)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ])
    expect(result.intervals[1].orders_count).toBe(0)

    // Coupons include used + unused store promotions
    const winterCoupon = result.coupons.find((c) => c.code === "WINTER20")
    expect(winterCoupon?.orders_count).toBe(2)
    expect(winterCoupon?.discount_amount).toBe(300_000)
    expect(winterCoupon?.attributed_revenue).toBe(2_650_000)
    expect(winterCoupon?.usage_rate).toBe(2)
    expect(result.coupons.some((c) => c.code === "WELCOME10")).toBe(true)

    // Campaigns
    expect(result.campaigns[0].id).toBe("camp_winter")
    expect(result.campaigns[0].orders_count).toBe(2)
    expect(result.campaigns[0].discount_amount).toBe(300_000)

    // Products & Categories
    expect(result.products[0].product_id).toBe("prod_coat")
    expect(result.products[0].net_revenue).toBe(1_800_000)
    expect(result.categories.find((c) => c.category_id === "cat_outer")?.net_revenue).toBe(
      1_800_000
    )

    // Attribution
    expect(result.has_tracked_attribution).toBe(true)
    expect(result.attribution[0].source).toBe("instagram")
    expect(result.attribution[0].medium).toBe("social")
    expect(result.attribution.find((a) => a.source === "direct")?.orders_count).toBe(1)
  })

  it("includes canceled orders when includeCanceled is true and resolves swapped date ranges", () => {
    const range = resolveReportDateRange({
      after: "2026-12-03",
      before: "2026-12-01",
    })
    expect(range.after.toISOString()).toBe("2026-12-01T00:00:00.000Z")
    expect(range.before.toISOString()).toBe("2026-12-03T23:59:59.999Z")

    const result = buildMarketingReports({
      ordersInWindow,
      priorCustomerKeys: new Set(),
      promotions,
      campaigns,
      products,
      after,
      before,
      previousAfter,
      previousBefore,
      interval: "day",
      defaultCurrency: "irt",
      includeCanceled: true,
      compare: false,
    })

    expect(result.totals.orders_count).toBe(3)
    expect(result.previous_totals).toBeNull()
    expect(result.deltas).toBeNull()
  })
})
