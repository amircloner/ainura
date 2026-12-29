export type ReportInterval = "day" | "week" | "month"

export type RawOrderAdjustment = {
  code?: string | null
  amount?: number | string | null
  promotion_id?: string | null
}

export type RawOrderLineItem = {
  id?: string
  product_id?: string | null
  product_title?: string | null
  title?: string | null
  variant_sku?: string | null
  quantity?: number | string | null
  unit_price?: number | string | null
  subtotal?: number | string | null
  total?: number | string | null
  discount_total?: number | string | null
  adjustments?: RawOrderAdjustment[] | null
}

export type RawOrderShippingMethod = {
  adjustments?: RawOrderAdjustment[] | null
}

export type RawOrderPromotion = {
  id?: string
  code?: string | null
  campaign_id?: string | null
}

export type RawReportOrder = {
  id: string
  display_id?: number | null
  status?: string | null
  currency_code: string
  created_at: string | Date
  customer_id?: string | null
  email?: string | null
  metadata?: Record<string, unknown> | null
  total?: number | string | null
  subtotal?: number | string | null
  item_subtotal?: number | string | null
  discount_total?: number | string | null
  tax_total?: number | string | null
  shipping_total?: number | string | null
  summary?: {
    refunded_total?: number | string | null
    current_order_total?: number | string | null
  } | null
  items?: RawOrderLineItem[] | null
  shipping_methods?: RawOrderShippingMethod[] | null
  promotions?: RawOrderPromotion[] | null
}

export type RawReportPromotion = {
  id: string
  code: string
  status?: string | null
  type?: string | null
  is_automatic?: boolean | null
  limit?: number | string | null
  used?: number | string | null
  campaign_id?: string | null
  campaign?: {
    id: string
    name: string
    campaign_identifier?: string | null
    starts_at?: string | Date | null
    ends_at?: string | Date | null
  } | null
}

export type RawReportCampaign = {
  id: string
  name: string
  campaign_identifier?: string | null
  description?: string | null
  starts_at?: string | Date | null
  ends_at?: string | Date | null
  budget?: {
    type?: string | null
    limit?: number | string | null
    used?: number | string | null
    currency_code?: string | null
  } | null
  promotions?: Array<{ id: string; code?: string | null }> | null
}

export type RawReportProduct = {
  id: string
  title?: string | null
  categories?: Array<{ id: string; name?: string | null }> | null
}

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

const toNumber = (value: unknown): number => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0
  }

  if (typeof value === "string") {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }

  return 0
}

const round2 = (value: number): number => Math.round(value * 100) / 100

const startOfUtcDay = (date: Date): Date =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))

const endOfUtcDay = (date: Date): Date =>
  new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      23,
      59,
      59,
      999
    )
  )

const parseBoundaryDate = (
  input: string | undefined,
  boundary: "start" | "end",
  fallback: Date
): Date => {
  if (!input) {
    return fallback
  }

  const trimmed = input.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00.000Z`)
    if (!Number.isNaN(parsed.getTime())) {
      return boundary === "start" ? startOfUtcDay(parsed) : endOfUtcDay(parsed)
    }
  }

  const parsed = new Date(trimmed)
  if (!Number.isNaN(parsed.getTime())) {
    return parsed
  }

  return fallback
}

export const resolveReportDateRange = ({
  after,
  before,
  now = new Date(),
}: {
  after?: string
  before?: string
  now?: Date
}) => {
  const defaultBefore = endOfUtcDay(now)
  const defaultAfter = startOfUtcDay(
    new Date(defaultBefore.getTime() - 29 * 24 * 60 * 60 * 1000)
  )

  let start = parseBoundaryDate(after, "start", defaultAfter)
  let end = parseBoundaryDate(before, "end", defaultBefore)

  if (start.getTime() > end.getTime()) {
    const temp = start
    start = startOfUtcDay(end)
    end = endOfUtcDay(temp)
  }

  const durationMs = Math.max(end.getTime() - start.getTime() + 1, 86_400_000)
  const previousBefore = new Date(start.getTime() - 1)
  const previousAfter = new Date(previousBefore.getTime() - durationMs + 1)

  return {
    after: start,
    before: end,
    previousAfter,
    previousBefore,
  }
}

const formatIsoDay = (date: Date): string =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
    date.getUTCDate()
  ).padStart(2, "0")}`

export const getBucketKey = (date: Date, interval: ReportInterval): string => {
  const normalized = startOfUtcDay(date)

  if (interval === "month") {
    return `${normalized.getUTCFullYear()}-${String(
      normalized.getUTCMonth() + 1
    ).padStart(2, "0")}-01`
  }

  if (interval === "week") {
    // Match WooCommerce/Iranian retail week clarity: ISO Monday start in UTC
    const day = normalized.getUTCDay()
    const diff = day === 0 ? -6 : 1 - day
    normalized.setUTCDate(normalized.getUTCDate() + diff)
    return formatIsoDay(normalized)
  }

  return formatIsoDay(normalized)
}

const buildEmptyIntervalBuckets = (
  after: Date,
  before: Date,
  interval: ReportInterval
): Map<string, MarketingIntervalRow> => {
  const buckets = new Map<string, MarketingIntervalRow>()
  const cursor = startOfUtcDay(after)
  const end = startOfUtcDay(before)

  let guard = 0
  while (cursor.getTime() <= end.getTime() && guard < 1500) {
    const key = getBucketKey(cursor, interval)
    if (!buckets.has(key)) {
      buckets.set(key, {
        date: key,
        gross_sales: 0,
        net_revenue: 0,
        total_sales: 0,
        orders_count: 0,
        coupons_discount: 0,
        discounted_orders_count: 0,
        num_items_sold: 0,
        shipping: 0,
        taxes: 0,
        refunds: 0,
      })
    }

    if (interval === "month") {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1)
    } else if (interval === "week") {
      cursor.setUTCDate(cursor.getUTCDate() + 7)
    } else {
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }
    guard += 1
  }

  return buckets
}

const getCustomerKey = (order: RawReportOrder): string | null => {
  if (order.customer_id) {
    return `id:${order.customer_id}`
  }

  if (order.email) {
    return `email:${order.email.trim().toLowerCase()}`
  }

  return null
}

const readMetadataString = (
  metadata: Record<string, unknown> | null | undefined,
  keys: string[]
): string => {
  if (!metadata || typeof metadata !== "object") {
    return ""
  }

  const nested =
    metadata.attribution && typeof metadata.attribution === "object"
      ? (metadata.attribution as Record<string, unknown>)
      : null

  for (const key of keys) {
    const value = metadata[key] ?? nested?.[key]
    if (typeof value === "string" && value.trim()) {
      return value.trim()
    }
  }

  return ""
}

const extractOrderAttribution = (order: RawReportOrder) => {
  const source = readMetadataString(order.metadata, [
    "utm_source",
    "source",
    "_wc_order_attribution_utm_source",
  ])
  const medium = readMetadataString(order.metadata, [
    "utm_medium",
    "medium",
    "_wc_order_attribution_utm_medium",
  ])
  const campaign = readMetadataString(order.metadata, [
    "utm_campaign",
    "campaign",
    "_wc_order_attribution_utm_campaign",
  ])
  const sourceType = readMetadataString(order.metadata, [
    "source_type",
    "_wc_order_attribution_source_type",
  ])
  const referrer = readMetadataString(order.metadata, [
    "referrer",
    "_wc_order_attribution_referrer",
  ])

  const hasTrackedData = Boolean(
    source || medium || campaign || sourceType || referrer
  )

  return {
    source: source || (referrer ? referrer : "direct"),
    medium: medium || "none",
    campaign: campaign || "-",
    source_type: sourceType || (hasTrackedData ? "referral" : "direct"),
    hasTrackedData,
  }
}

const extractOrderAmounts = (order: RawReportOrder) => {
  const items = order.items ?? []
  const computedItemSubtotal = items.reduce((sum, item) => {
    const qty = toNumber(item.quantity)
    const unit = toNumber(item.unit_price)
    const itemSub = item.subtotal != null ? toNumber(item.subtotal) : qty * unit
    return sum + itemSub
  }, 0)

  const total = toNumber(order.total ?? order.summary?.current_order_total)
  const itemSubtotal =
    order.item_subtotal != null
      ? toNumber(order.item_subtotal)
      : order.subtotal != null
        ? toNumber(order.subtotal)
        : computedItemSubtotal
  const discount = toNumber(order.discount_total)
  const tax = toNumber(order.tax_total)
  const shipping = toNumber(order.shipping_total)
  const refunds = toNumber(order.summary?.refunded_total)
  const grossSales = itemSubtotal > 0 ? itemSubtotal : total + discount - shipping - tax
  const totalSales = Math.max(0, total - refunds)
  const netRevenue = Math.max(0, total - tax - shipping - refunds)
  const numItemsSold = items.reduce((sum, item) => sum + toNumber(item.quantity), 0)

  return {
    total,
    grossSales,
    totalSales,
    netRevenue,
    discount,
    tax,
    shipping,
    refunds,
    numItemsSold,
  }
}

const collectOrderCouponAdjustments = (order: RawReportOrder) => {
  const byKey = new Map<
    string,
    { code: string; promotion_id: string | null; amount: number }
  >()

  const addAdjustment = (adj: RawOrderAdjustment) => {
    const code = adj.code?.trim()
    if (!code && !adj.promotion_id) {
      return
    }

    const key = adj.promotion_id || `code:${code!.toLowerCase()}`
    const existing = byKey.get(key)
    const amount = toNumber(adj.amount)

    if (existing) {
      existing.amount += amount
      if (!existing.promotion_id && adj.promotion_id) {
        existing.promotion_id = adj.promotion_id
      }
    } else {
      byKey.set(key, {
        code: code || adj.promotion_id!,
        promotion_id: adj.promotion_id ?? null,
        amount,
      })
    }
  }

  for (const item of order.items ?? []) {
    for (const adj of item.adjustments ?? []) {
      addAdjustment(adj)
    }
  }

  for (const sm of order.shipping_methods ?? []) {
    for (const adj of sm.adjustments ?? []) {
      addAdjustment(adj)
    }
  }

  // Fallback to order.promotions if order carries promotion links without itemized adjustments
  for (const promo of order.promotions ?? []) {
    if (!promo.code && !promo.id) {
      continue
    }

    const key = promo.id || `code:${promo.code!.toLowerCase()}`
    if (!byKey.has(key)) {
      byKey.set(key, {
        code: promo.code || promo.id!,
        promotion_id: promo.id ?? null,
        amount: 0,
      })
    }
  }

  return [...byKey.values()]
}

const summarizeOrders = (
  orders: RawReportOrder[],
  priorCustomerKeys: Set<string>
): {
  totals: MarketingTotals
  usedCouponKeys: Set<string>
  newCustomers: { count: number; orders_count: number; revenue: number }
  returningCustomers: { count: number; orders_count: number; revenue: number }
} => {
  let grossSales = 0
  let netRevenue = 0
  let totalSales = 0
  let numItemsSold = 0
  let couponsDiscount = 0
  let discountedOrdersCount = 0
  let refunds = 0
  let shipping = 0
  let taxes = 0

  const usedCouponKeys = new Set<string>()
  const seenCustomers = new Set<string>()
  const newCustomerSet = new Set<string>()
  const returningCustomerSet = new Set<string>()
  const newCustomers = { count: 0, orders_count: 0, revenue: 0 }
  const returningCustomers = { count: 0, orders_count: 0, revenue: 0 }

  // Process chronologically so repeat purchases within the period are categorized accurately
  const sorted = [...orders].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  )

  for (const order of sorted) {
    const amounts = extractOrderAmounts(order)
    grossSales += amounts.grossSales
    netRevenue += amounts.netRevenue
    totalSales += amounts.totalSales
    numItemsSold += amounts.numItemsSold
    couponsDiscount += amounts.discount
    refunds += amounts.refunds
    shipping += amounts.shipping
    taxes += amounts.tax

    const adjustments = collectOrderCouponAdjustments(order)
    if (amounts.discount > 0 || adjustments.length > 0) {
      discountedOrdersCount += 1
    }

    for (const adj of adjustments) {
      usedCouponKeys.add(adj.code.toLowerCase())
    }

    const customerKey = getCustomerKey(order)
    if (customerKey) {
      const isReturning =
        priorCustomerKeys.has(customerKey) || seenCustomers.has(customerKey)
      seenCustomers.add(customerKey)

      if (isReturning) {
        returningCustomerSet.add(customerKey)
        returningCustomers.orders_count += 1
        returningCustomers.revenue += amounts.totalSales
      } else {
        newCustomerSet.add(customerKey)
        newCustomers.orders_count += 1
        newCustomers.revenue += amounts.totalSales
      }
    }
  }

  // A customer who made their first and second order in the same period belongs to returning in summary totals
  for (const key of returningCustomerSet) {
    newCustomerSet.delete(key)
  }

  const ordersCount = orders.length
  const totalCustomers = seenCustomers.size
  newCustomers.count = newCustomerSet.size
  newCustomers.revenue = round2(newCustomers.revenue)
  returningCustomers.count = returningCustomerSet.size
  returningCustomers.revenue = round2(returningCustomers.revenue)

  return {
    totals: {
      gross_sales: round2(grossSales),
      net_revenue: round2(netRevenue),
      total_sales: round2(totalSales),
      orders_count: ordersCount,
      num_items_sold: numItemsSold,
      avg_order_value: ordersCount > 0 ? round2(totalSales / ordersCount) : 0,
      avg_items_per_order:
        ordersCount > 0 ? round2(numItemsSold / ordersCount) : 0,
      coupons_discount: round2(couponsDiscount),
      discounted_orders_count: discountedOrdersCount,
      unique_coupons_count: usedCouponKeys.size,
      discount_rate:
        grossSales > 0 ? round2((couponsDiscount / grossSales) * 100) : 0,
      refunds: round2(refunds),
      shipping: round2(shipping),
      taxes: round2(taxes),
      total_customers: totalCustomers,
      new_customers: newCustomerSet.size,
      returning_customers: returningCustomerSet.size,
    },
    usedCouponKeys,
    newCustomers,
    returningCustomers,
  }
}

const computeDelta = (current: number, previous: number): number | null => {
  if (previous === 0) {
    return current === 0 ? 0 : null
  }

  return round2(((current - previous) / Math.abs(previous)) * 100)
}

export const buildMarketingReports = ({
  ordersInWindow,
  priorCustomerKeys,
  promotions,
  campaigns,
  products,
  after,
  before,
  previousAfter,
  previousBefore,
  interval,
  requestedCurrency,
  defaultCurrency,
  includeCanceled,
  compare,
  sampled = false,
  maxOrders = 2000,
}: {
  ordersInWindow: RawReportOrder[]
  priorCustomerKeys: Set<string>
  promotions: RawReportPromotion[]
  campaigns: RawReportCampaign[]
  products: RawReportProduct[]
  after: Date
  before: Date
  previousAfter: Date
  previousBefore: Date
  interval: ReportInterval
  requestedCurrency?: string
  defaultCurrency?: string
  includeCanceled: boolean
  compare: boolean
  sampled?: boolean
  maxOrders?: number
}): MarketingReportsResponse => {
  const statusEligible = includeCanceled
    ? ordersInWindow
    : ordersInWindow.filter((o) => o.status !== "canceled")

  const currencySet = new Set<string>()
  for (const order of statusEligible) {
    if (order.currency_code) {
      currencySet.add(order.currency_code.toLowerCase())
    }
  }
  if (defaultCurrency) {
    currencySet.add(defaultCurrency.toLowerCase())
  }
  const availableCurrencies = [...currencySet].sort()

  const currencyCode = (
    requestedCurrency ||
    defaultCurrency ||
    availableCurrencies[0] ||
    "irt"
  ).toLowerCase()

  const currencyFiltered = statusEligible.filter(
    (o) => o.currency_code?.toLowerCase() === currencyCode
  )

  const currentOrders: RawReportOrder[] = []
  const previousOrders: RawReportOrder[] = []
  const currentPriorCustomers = new Set<string>(priorCustomerKeys)

  for (const order of currencyFiltered) {
    const ts = new Date(order.created_at).getTime()
    if (ts >= after.getTime() && ts <= before.getTime()) {
      currentOrders.push(order)
    } else if (
      ts >= previousAfter.getTime() &&
      ts <= previousBefore.getTime()
    ) {
      previousOrders.push(order)
      const ck = getCustomerKey(order)
      if (ck) {
        currentPriorCustomers.add(ck)
      }
    }
  }

  const currentSummary = summarizeOrders(currentOrders, currentPriorCustomers)
  const previousSummary = compare
    ? summarizeOrders(previousOrders, priorCustomerKeys)
    : null

  const deltas = previousSummary
    ? (Object.keys(currentSummary.totals) as Array<keyof MarketingTotals>).reduce(
        (acc, key) => {
          acc[key] = computeDelta(
            currentSummary.totals[key],
            previousSummary.totals[key]
          )
          return acc
        },
        {} as Record<keyof MarketingTotals, number | null>
      )
    : null

  // Zero-filled time-series intervals
  const buckets = buildEmptyIntervalBuckets(after, before, interval)
  for (const order of currentOrders) {
    const key = getBucketKey(new Date(order.created_at), interval)
    const bucket = buckets.get(key)
    if (!bucket) {
      continue
    }

    const amounts = extractOrderAmounts(order)
    const adjustments = collectOrderCouponAdjustments(order)

    bucket.gross_sales = round2(bucket.gross_sales + amounts.grossSales)
    bucket.net_revenue = round2(bucket.net_revenue + amounts.netRevenue)
    bucket.total_sales = round2(bucket.total_sales + amounts.totalSales)
    bucket.orders_count += 1
    bucket.coupons_discount = round2(bucket.coupons_discount + amounts.discount)
    if (amounts.discount > 0 || adjustments.length > 0) {
      bucket.discounted_orders_count += 1
    }
    bucket.num_items_sold += amounts.numItemsSold
    bucket.shipping = round2(bucket.shipping + amounts.shipping)
    bucket.taxes = round2(bucket.taxes + amounts.tax)
    bucket.refunds = round2(bucket.refunds + amounts.refunds)
  }

  // Promotion lookup maps
  const promoById = new Map<string, RawReportPromotion>()
  const promoByCode = new Map<string, RawReportPromotion>()
  for (const promo of promotions) {
    promoById.set(promo.id, promo)
    if (promo.code) {
      promoByCode.set(promo.code.toLowerCase(), promo)
    }
  }

  const couponMap = new Map<
    string,
    {
      promotion_id: string | null
      code: string
      status: string | null
      type: string | null
      is_automatic: boolean
      campaign_id: string | null
      campaign_name: string | null
      orderIds: Set<string>
      discount_amount: number
      attributed_revenue: number
      limit: number | null
      total_used: number
    }
  >()

  // Seed store promotions so coupons with zero redemptions still show up
  for (const promo of promotions) {
    const key = promo.id
    couponMap.set(key, {
      promotion_id: promo.id,
      code: promo.code,
      status: promo.status ?? null,
      type: promo.type ?? null,
      is_automatic: Boolean(promo.is_automatic),
      campaign_id: promo.campaign_id ?? promo.campaign?.id ?? null,
      campaign_name: promo.campaign?.name ?? null,
      orderIds: new Set(),
      discount_amount: 0,
      attributed_revenue: 0,
      limit: promo.limit != null ? toNumber(promo.limit) : null,
      total_used: toNumber(promo.used),
    })
  }

  const campaignStatsMap = new Map<
    string,
    {
      orderIds: Set<string>
      discount_amount: number
      attributed_revenue: number
    }
  >()

  for (const campaign of campaigns) {
    campaignStatsMap.set(campaign.id, {
      orderIds: new Set(),
      discount_amount: 0,
      attributed_revenue: 0,
    })
  }

  // Product / category / attribution maps
  const productInfoMap = new Map<string, RawReportProduct>()
  const categoryProductCounts = new Map<string, number>()
  const categoryNames = new Map<string, string>()

  for (const product of products) {
    productInfoMap.set(product.id, product)
    for (const cat of product.categories ?? []) {
      categoryNames.set(cat.id, cat.name || cat.id)
      categoryProductCounts.set(
        cat.id,
        (categoryProductCounts.get(cat.id) ?? 0) + 1
      )
    }
  }

  const productStatsMap = new Map<
    string,
    {
      product_id: string
      title: string
      sku: string | null
      items_sold: number
      orderIds: Set<string>
      net_revenue: number
      discount_amount: number
    }
  >()

  const categoryStatsMap = new Map<
    string,
    {
      category_id: string
      name: string
      items_sold: number
      orderIds: Set<string>
      net_revenue: number
    }
  >()

  const attributionMap = new Map<
    string,
    {
      key: string
      source: string
      medium: string
      campaign: string
      source_type: string
      orders_count: number
      revenue: number
    }
  >()

  let hasTrackedAttribution = false

  for (const order of currentOrders) {
    const amounts = extractOrderAmounts(order)
    const adjustments = collectOrderCouponAdjustments(order)
    const orderCampaignIds = new Set<string>()

    for (const adj of adjustments) {
      const matchedPromo =
        (adj.promotion_id && promoById.get(adj.promotion_id)) ||
        promoByCode.get(adj.code.toLowerCase()) ||
        null

      const key = matchedPromo?.id || `code:${adj.code.toLowerCase()}`
      let entry = couponMap.get(key)
      if (!entry) {
        entry = {
          promotion_id: matchedPromo?.id ?? adj.promotion_id ?? null,
          code: matchedPromo?.code ?? adj.code,
          status: matchedPromo?.status ?? null,
          type: matchedPromo?.type ?? null,
          is_automatic: Boolean(matchedPromo?.is_automatic),
          campaign_id: matchedPromo?.campaign_id ?? matchedPromo?.campaign?.id ?? null,
          campaign_name: matchedPromo?.campaign?.name ?? null,
          orderIds: new Set(),
          discount_amount: 0,
          attributed_revenue: 0,
          limit: matchedPromo?.limit != null ? toNumber(matchedPromo.limit) : null,
          total_used: toNumber(matchedPromo?.used),
        }
        couponMap.set(key, entry)
      }

      const isNewOrderForCoupon = !entry.orderIds.has(order.id)
      entry.orderIds.add(order.id)
      entry.discount_amount += adj.amount
      if (isNewOrderForCoupon) {
        entry.attributed_revenue += amounts.totalSales
      }

      if (entry.campaign_id) {
        orderCampaignIds.add(entry.campaign_id)
        let campEntry = campaignStatsMap.get(entry.campaign_id)
        if (!campEntry) {
          campEntry = {
            orderIds: new Set(),
            discount_amount: 0,
            attributed_revenue: 0,
          }
          campaignStatsMap.set(entry.campaign_id, campEntry)
        }
        campEntry.discount_amount += adj.amount
      }
    }

    for (const campaignId of orderCampaignIds) {
      const campEntry = campaignStatsMap.get(campaignId)
      if (campEntry && !campEntry.orderIds.has(order.id)) {
        campEntry.orderIds.add(order.id)
        campEntry.attributed_revenue += amounts.totalSales
      }
    }

    // Products & Categories
    for (const item of order.items ?? []) {
      const productId = item.product_id || `item:${item.title || item.id || "unknown"}`
      const qty = toNumber(item.quantity)
      const itemSub =
        item.subtotal != null
          ? toNumber(item.subtotal)
          : qty * toNumber(item.unit_price)
      const itemDiscount = toNumber(item.discount_total)
      const itemNet = Math.max(0, itemSub - itemDiscount)
      const title =
        item.product_title ||
        productInfoMap.get(productId)?.title ||
        item.title ||
        productId

      let prodEntry = productStatsMap.get(productId)
      if (!prodEntry) {
        prodEntry = {
          product_id: productId,
          title,
          sku: item.variant_sku ?? null,
          items_sold: 0,
          orderIds: new Set(),
          net_revenue: 0,
          discount_amount: 0,
        }
        productStatsMap.set(productId, prodEntry)
      }
      prodEntry.items_sold += qty
      prodEntry.orderIds.add(order.id)
      prodEntry.net_revenue += itemNet
      prodEntry.discount_amount += itemDiscount

      const cats = productInfoMap.get(productId)?.categories ?? []
      for (const cat of cats) {
        let catEntry = categoryStatsMap.get(cat.id)
        if (!catEntry) {
          catEntry = {
            category_id: cat.id,
            name: cat.name || categoryNames.get(cat.id) || cat.id,
            items_sold: 0,
            orderIds: new Set(),
            net_revenue: 0,
          }
          categoryStatsMap.set(cat.id, catEntry)
        }
        catEntry.items_sold += qty
        catEntry.orderIds.add(order.id)
        catEntry.net_revenue += itemNet
      }
    }

    // Order Attribution
    const attr = extractOrderAttribution(order)
    if (attr.hasTrackedData) {
      hasTrackedAttribution = true
    }

    const attrKey = `${attr.source}|${attr.medium}|${attr.campaign}|${attr.source_type}`
    let attrEntry = attributionMap.get(attrKey)
    if (!attrEntry) {
      attrEntry = {
        key: attrKey,
        source: attr.source,
        medium: attr.medium,
        campaign: attr.campaign,
        source_type: attr.source_type,
        orders_count: 0,
        revenue: 0,
      }
      attributionMap.set(attrKey, attrEntry)
    }
    attrEntry.orders_count += 1
    attrEntry.revenue += amounts.totalSales
  }

  const coupons: CouponReportRow[] = [...couponMap.values()]
    .map((entry) => ({
      promotion_id: entry.promotion_id,
      code: entry.code,
      status: entry.status,
      type: entry.type,
      is_automatic: entry.is_automatic,
      campaign_id: entry.campaign_id,
      campaign_name: entry.campaign_name,
      orders_count: entry.orderIds.size,
      discount_amount: round2(entry.discount_amount),
      attributed_revenue: round2(entry.attributed_revenue),
      limit: entry.limit,
      total_used: entry.total_used,
      usage_rate:
        entry.limit && entry.limit > 0
          ? round2((entry.total_used / entry.limit) * 100)
          : null,
    }))
    .sort(
      (a, b) =>
        b.discount_amount - a.discount_amount ||
        b.orders_count - a.orders_count ||
        a.code.localeCompare(b.code)
    )

  const campaignRows: CampaignReportRow[] = campaigns
    .map((campaign) => {
      const stats = campaignStatsMap.get(campaign.id)
      const promoCount =
        campaign.promotions?.length ??
        promotions.filter((p) => p.campaign_id === campaign.id).length

      return {
        id: campaign.id,
        name: campaign.name,
        campaign_identifier: campaign.campaign_identifier ?? null,
        starts_at: campaign.starts_at
          ? new Date(campaign.starts_at).toISOString()
          : null,
        ends_at: campaign.ends_at
          ? new Date(campaign.ends_at).toISOString()
          : null,
        promotions_count: promoCount,
        orders_count: stats?.orderIds.size ?? 0,
        discount_amount: round2(stats?.discount_amount ?? 0),
        attributed_revenue: round2(stats?.attributed_revenue ?? 0),
        budget_type: campaign.budget?.type ?? null,
        budget_limit:
          campaign.budget?.limit != null
            ? toNumber(campaign.budget.limit)
            : null,
        budget_used: round2(toNumber(campaign.budget?.used)),
        budget_currency_code: campaign.budget?.currency_code ?? null,
      }
    })
    .sort(
      (a, b) =>
        b.attributed_revenue - a.attributed_revenue ||
        b.discount_amount - a.discount_amount ||
        a.name.localeCompare(b.name)
    )

  const productRows: ProductReportRow[] = [...productStatsMap.values()]
    .map((entry) => ({
      product_id: entry.product_id,
      title: entry.title,
      sku: entry.sku,
      items_sold: entry.items_sold,
      orders_count: entry.orderIds.size,
      net_revenue: round2(entry.net_revenue),
      discount_amount: round2(entry.discount_amount),
    }))
    .sort(
      (a, b) => b.net_revenue - a.net_revenue || b.items_sold - a.items_sold
    )
    .slice(0, 50)

  const categoryRows: CategoryReportRow[] = [...categoryStatsMap.values()]
    .map((entry) => ({
      category_id: entry.category_id,
      name: entry.name,
      items_sold: entry.items_sold,
      orders_count: entry.orderIds.size,
      net_revenue: round2(entry.net_revenue),
      products_count: categoryProductCounts.get(entry.category_id) ?? 0,
    }))
    .sort(
      (a, b) => b.net_revenue - a.net_revenue || b.items_sold - a.items_sold
    )

  const attributionRows: AttributionReportRow[] = [...attributionMap.values()]
    .map((entry) => ({
      ...entry,
      revenue: round2(entry.revenue),
      avg_order_value:
        entry.orders_count > 0 ? round2(entry.revenue / entry.orders_count) : 0,
    }))
    .sort(
      (a, b) => b.revenue - a.revenue || b.orders_count - a.orders_count
    )

  return {
    range: {
      after: after.toISOString(),
      before: before.toISOString(),
      previous_after: previousAfter.toISOString(),
      previous_before: previousBefore.toISOString(),
      interval,
      currency_code: currencyCode,
      include_canceled: includeCanceled,
    },
    available_currencies: availableCurrencies,
    totals: currentSummary.totals,
    previous_totals: previousSummary?.totals ?? null,
    deltas,
    intervals: [...buckets.values()].sort((a, b) => a.date.localeCompare(b.date)),
    coupons,
    campaigns: campaignRows,
    products: productRows,
    categories: categoryRows,
    attribution: attributionRows,
    has_tracked_attribution: hasTrackedAttribution,
    customer_segments: {
      new_customers: currentSummary.newCustomers,
      returning_customers: currentSummary.returningCustomers,
    },
    meta: {
      sampled,
      max_orders: maxOrders,
    },
  }
}
