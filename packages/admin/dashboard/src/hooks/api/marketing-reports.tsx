import { FetchError } from "@medusajs/js-sdk"
import { QueryKey, UseQueryOptions, useQuery } from "@tanstack/react-query"
import { sdk } from "../../lib/client"
import { queryKeysFactory } from "../../lib/query-key-factory"

export type ReportInterval = "day" | "week" | "month"

export type MarketingTotals = {
  gross_sales: number
  net_revenue: number
  total_sales: number
  orders_count: number
  num_items_sold: number
  avg_order_value: number
  avg_items_per_order: number
  coupons_discount: number
  discounted_orders_count: number
  unique_coupons_count: number
  discount_rate: number
  refunds: number
  shipping: number
  taxes: number
  total_customers: number
  new_customers: number
  returning_customers: number
}

export type MarketingIntervalRow = {
  date: string
  gross_sales: number
  net_revenue: number
  total_sales: number
  orders_count: number
  coupons_discount: number
  discounted_orders_count: number
  num_items_sold: number
  shipping: number
  taxes: number
  refunds: number
}

export type CouponReportRow = {
  promotion_id: string | null
  code: string
  status: string | null
  type: string | null
  is_automatic: boolean
  campaign_id: string | null
  campaign_name: string | null
  orders_count: number
  discount_amount: number
  attributed_revenue: number
  limit: number | null
  total_used: number
  usage_rate: number | null
}

export type CampaignReportRow = {
  id: string
  name: string
  campaign_identifier: string | null
  starts_at: string | null
  ends_at: string | null
  promotions_count: number
  orders_count: number
  discount_amount: number
  attributed_revenue: number
  budget_type: string | null
  budget_limit: number | null
  budget_used: number
  budget_currency_code: string | null
}

export type ProductReportRow = {
  product_id: string
  title: string
  sku: string | null
  items_sold: number
  orders_count: number
  net_revenue: number
  discount_amount: number
}

export type CategoryReportRow = {
  category_id: string
  name: string
  items_sold: number
  orders_count: number
  net_revenue: number
  products_count: number
}

export type AttributionReportRow = {
  key: string
  source: string
  medium: string
  campaign: string
  source_type: string
  orders_count: number
  revenue: number
  avg_order_value: number
}

export type MarketingReportsResponse = {
  range: {
    after: string
    before: string
    previous_after: string
    previous_before: string
    interval: ReportInterval
    currency_code: string
    include_canceled: boolean
  }
  available_currencies: string[]
  totals: MarketingTotals
  previous_totals: MarketingTotals | null
  deltas: Record<keyof MarketingTotals, number | null> | null
  intervals: MarketingIntervalRow[]
  coupons: CouponReportRow[]
  campaigns: CampaignReportRow[]
  products: ProductReportRow[]
  categories: CategoryReportRow[]
  attribution: AttributionReportRow[]
  has_tracked_attribution: boolean
  customer_segments: {
    new_customers: { count: number; orders_count: number; revenue: number }
    returning_customers: {
      count: number
      orders_count: number
      revenue: number
    }
  }
  meta: {
    sampled: boolean
    max_orders: number
  }
}

export type MarketingReportsParams = {
  after?: string
  before?: string
  interval?: ReportInterval
  currency_code?: string
  include_canceled?: boolean
  compare?: boolean
}

const MARKETING_REPORTS_QUERY_KEY = "marketing_reports" as const
export const marketingReportsQueryKeys = queryKeysFactory(
  MARKETING_REPORTS_QUERY_KEY
)

export const useMarketingReports = (
  query?: MarketingReportsParams,
  options?: Omit<
    UseQueryOptions<
      MarketingReportsResponse,
      FetchError,
      MarketingReportsResponse,
      QueryKey
    >,
    "queryKey" | "queryFn"
  >
) => {
  const { data, ...rest } = useQuery({
    queryKey: marketingReportsQueryKeys.list(query),
    queryFn: () =>
      sdk.client.fetch<MarketingReportsResponse>("/admin/marketing-reports", {
        query,
      }),
    ...options,
  })

  return { report: data, ...rest }
}
