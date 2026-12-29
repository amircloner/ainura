import { getOrdersListWorkflow } from "@medusajs/core-flows"
import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  remoteQueryObjectFromString,
} from "@medusajs/framework/utils"
import {
  buildMarketingReports,
  resolveReportDateRange,
  type MarketingReportsResponse,
  type RawReportCampaign,
  type RawReportOrder,
  type RawReportProduct,
  type RawReportPromotion,
} from "./aggregate"
import type { AdminGetMarketingReportsQuery } from "./validators"

const MAX_ORDERS = 2000
const PAGE_SIZE = 500

const ORDER_REPORT_FIELDS = [
  "id",
  "display_id",
  "status",
  "currency_code",
  "created_at",
  "customer_id",
  "email",
  "metadata",
  "total",
  "subtotal",
  "item_subtotal",
  "discount_total",
  "tax_total",
  "shipping_total",
  "summary",
  "items.id",
  "items.product_id",
  "items.product_title",
  "items.title",
  "items.variant_sku",
  "items.quantity",
  "items.unit_price",
  "items.subtotal",
  "items.discount_total",
  "items.adjustments.code",
  "items.adjustments.amount",
  "items.adjustments.promotion_id",
  "shipping_methods.adjustments.code",
  "shipping_methods.adjustments.amount",
  "shipping_methods.adjustments.promotion_id",
  "promotions.id",
  "promotions.code",
  "promotions.campaign_id",
]

const PRIOR_ORDER_FIELDS = ["id", "customer_id", "email", "status"]

const fetchOrdersPaginated = async (
  scope: AuthenticatedMedusaRequest["scope"],
  filters: Record<string, unknown>,
  fields: string[],
  maxRows: number
): Promise<{ rows: RawReportOrder[]; sampled: boolean }> => {
  const workflow = getOrdersListWorkflow(scope)
  const collected: RawReportOrder[] = []
  let skip = 0
  let sampled = false

  while (collected.length < maxRows) {
    const take = Math.min(PAGE_SIZE, maxRows - collected.length)
    const { result } = await workflow.run({
      input: {
        fields,
        variables: {
          filters: {
            is_draft_order: false,
            ...filters,
          },
          skip,
          take,
          order: { created_at: "DESC" },
        },
      },
    })

    const { rows = [], metadata } = result as {
      rows: RawReportOrder[]
      metadata?: { count?: number }
    }

    collected.push(...rows)
    skip += rows.length

    const totalCount = metadata?.count ?? collected.length
    if (rows.length < take || skip >= totalCount) {
      break
    }

    if (collected.length >= maxRows && skip < totalCount) {
      sampled = true
      break
    }
  }

  return { rows: collected, sampled }
}

export const GET = async (
  req: AuthenticatedMedusaRequest<AdminGetMarketingReportsQuery>,
  res: MedusaResponse<MarketingReportsResponse>
) => {
  const validated = req.validatedQuery as AdminGetMarketingReportsQuery
  const range = resolveReportDateRange({
    after: validated.after,
    before: validated.before,
  })

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const remoteQuery = req.scope.resolve(ContainerRegistrationKeys.REMOTE_QUERY)

  const [
    storeResult,
    windowResult,
    priorResult,
    promotionsResult,
    campaignsResult,
  ] = await Promise.all([
    query.graph({
      entity: "store",
      fields: [
        "supported_currencies.currency_code",
        "supported_currencies.is_default",
      ],
    }),
    fetchOrdersPaginated(
      req.scope,
      {
        created_at: {
          $gte: range.previousAfter.toISOString(),
          $lte: range.before.toISOString(),
        },
      },
      ORDER_REPORT_FIELDS,
      MAX_ORDERS
    ),
    fetchOrdersPaginated(
      req.scope,
      {
        created_at: {
          $lt: range.previousAfter.toISOString(),
        },
      },
      PRIOR_ORDER_FIELDS,
      MAX_ORDERS
    ),
    remoteQuery(
      remoteQueryObjectFromString({
        entryPoint: "promotion",
        variables: { skip: 0, take: 500 },
        fields: [
          "id",
          "code",
          "status",
          "type",
          "is_automatic",
          "limit",
          "used",
          "campaign_id",
          "campaign.id",
          "campaign.name",
          "campaign.campaign_identifier",
          "campaign.starts_at",
          "campaign.ends_at",
        ],
      })
    ),
    remoteQuery(
      remoteQueryObjectFromString({
        entryPoint: "campaign",
        variables: { skip: 0, take: 200 },
        fields: [
          "id",
          "name",
          "campaign_identifier",
          "description",
          "starts_at",
          "ends_at",
          "budget.type",
          "budget.limit",
          "budget.used",
          "budget.currency_code",
          "promotions.id",
          "promotions.code",
        ],
      })
    ),
  ])

  const store = (storeResult.data?.[0] ?? null) as {
    supported_currencies?: Array<{
      currency_code?: string
      is_default?: boolean
    }>
  } | null
  const defaultCurrency =
    store?.supported_currencies?.find((c) => c.is_default)?.currency_code ||
    undefined

  const productIds = new Set<string>()
  for (const order of windowResult.rows) {
    for (const item of order.items ?? []) {
      if (item.product_id) {
        productIds.add(item.product_id)
      }
    }
  }

  let products: RawReportProduct[] = []
  if (productIds.size > 0) {
    const productResult = await query.graph({
      entity: "product",
      fields: ["id", "title", "categories.id", "categories.name"],
      filters: { id: [...productIds] },
    })
    products = (productResult.data ?? []) as RawReportProduct[]
  }

  const priorCustomerKeys = new Set<string>()
  for (const order of priorResult.rows) {
    if (!validated.include_canceled && order.status === "canceled") {
      continue
    }
    if (order.customer_id) {
      priorCustomerKeys.add(`id:${order.customer_id}`)
    } else if (order.email) {
      priorCustomerKeys.add(`email:${order.email.trim().toLowerCase()}`)
    }
  }

  const report = buildMarketingReports({
    ordersInWindow: windowResult.rows,
    priorCustomerKeys,
    promotions: ((promotionsResult as { rows?: RawReportPromotion[] }).rows ??
      []) as RawReportPromotion[],
    campaigns: ((campaignsResult as { rows?: RawReportCampaign[] }).rows ??
      []) as RawReportCampaign[],
    products,
    after: range.after,
    before: range.before,
    previousAfter: range.previousAfter,
    previousBefore: range.previousBefore,
    interval: validated.interval,
    requestedCurrency: validated.currency_code,
    defaultCurrency,
    includeCanceled: validated.include_canceled,
    compare: validated.compare,
    sampled: windowResult.sampled,
    maxOrders: MAX_ORDERS,
  })

  res.status(200).json(report)
}
