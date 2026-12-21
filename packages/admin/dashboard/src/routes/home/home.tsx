import { PlusMini } from "@medusajs/icons"
import { Button, Heading, Text } from "@medusajs/ui"
import { useEffect, useMemo } from "react"
import { useTranslation } from "react-i18next"
import { Link, useNavigate } from "react-router-dom"

import { useBrands } from "../../hooks/api/brands"
import { useProductCategories } from "../../hooks/api/categories"
import { useCustomers } from "../../hooks/api/customers"
import { useOrders } from "../../hooks/api/orders"
import { useProducts } from "../../hooks/api/products"
import { useReviews } from "../../hooks/api/reviews"
import { useStore } from "../../hooks/api/store"
import { useDate } from "../../hooks/use-date"
import {
  useCustomerPermissions,
  useOrderPermissions,
  useProductCategoryPermissions,
  useProductPermissions,
  useResourcePermissions,
  useStorePermissions,
} from "../../hooks/use-resource-permissions"
import { DEFAULT_LANDING_ROUTES } from "../../lib/permissions"
import { usePermissions } from "../../providers/permissions-provider"
import {
  AtAGlanceCard,
  buildAtAGlanceItems,
  buildQuickLinks,
} from "./components/at-a-glance-card"
import { DashboardKpis } from "./components/dashboard-kpis"
import { RecentOrdersCard } from "./components/recent-orders-card"
import { RecentReviewsCard } from "./components/recent-reviews-card"
import { SalesChartCard } from "./components/sales-chart-card"

const resolveStorefrontUrl = () => {
  if (typeof __STOREFRONT_URL__ === "string" && __STOREFRONT_URL__.trim()) {
    return __STOREFRONT_URL__.trim()
  }

  return "http://localhost:8000"
}

export const Home = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { getFullDate } = useDate()
  const { hasPermission, isLoading: isPermissionsLoading } = usePermissions()

  const { canRead: canReadOrders } = useOrderPermissions()
  const { canRead: canReadProducts, canCreate: canCreateProducts } =
    useProductPermissions()
  const { canRead: canReadCategories } = useProductCategoryPermissions()
  const { canRead: canReadCustomers } = useCustomerPermissions()
  const { canRead: canReadStore } = useStorePermissions()
  const { canRead: canReadBrands } = useResourcePermissions("product_brand")
  const { canRead: canReadReviews } = useResourcePermissions("product_review")
  const { canRead: canReadStorefrontPages } =
    useResourcePermissions("storefront_page")

  const canViewDashboard =
    canReadOrders ||
    canReadProducts ||
    canReadCustomers ||
    canReadBrands ||
    canReadReviews ||
    canReadStore

  const fallbackDestination = useMemo(() => {
    const accessible = DEFAULT_LANDING_ROUTES.find((route) =>
      hasPermission(route.permission)
    )

    return accessible?.to ?? "/settings/profile"
  }, [hasPermission])

  useEffect(() => {
    if (isPermissionsLoading || canViewDashboard) {
      return
    }

    navigate(fallbackDestination, { replace: true })
  }, [isPermissionsLoading, canViewDashboard, fallbackDestination, navigate])

  const { store } = useStore(undefined, {
    enabled: !isPermissionsLoading && canReadStore,
  })

  const {
    orders = [],
    count: ordersCount = 0,
    isPending: isOrdersPending,
    isError: isOrdersError,
    refetch: refetchOrders,
  } = useOrders(
    {
      limit: 50,
      offset: 0,
      order: "-created_at",
      fields:
        "id,display_id,custom_display_id,status,payment_status,fulfillment_status,total,currency_code,created_at,email,*customer,*shipping_address",
    },
    { enabled: !isPermissionsLoading && canReadOrders }
  )

  const { count: productsCount = 0, isPending: isProductsPending } =
    useProducts(
      { limit: 1, offset: 0, status: ["published"], fields: "id" },
      { enabled: !isPermissionsLoading && canReadProducts }
    )

  const { count: categoriesCount = 0 } = useProductCategories(
    { limit: 1, offset: 0, fields: "id" },
    { enabled: !isPermissionsLoading && canReadCategories }
  )

  const { count: brandsCount = 0 } = useBrands(
    { limit: 1, offset: 0 },
    { enabled: !isPermissionsLoading && canReadBrands }
  )

  const { count: customersCount = 0, isPending: isCustomersPending } =
    useCustomers(
      { limit: 1, offset: 0, fields: "id" },
      { enabled: !isPermissionsLoading && canReadCustomers }
    )

  const {
    reviews = [],
    isPending: isReviewsPending,
    isError: isReviewsError,
  } = useReviews(
    { limit: 5, offset: 0 },
    { enabled: !isPermissionsLoading && canReadReviews }
  )

  const { count: pendingReviewsCount = 0 } = useReviews(
    { limit: 1, offset: 0, status: "pending" },
    { enabled: !isPermissionsLoading && canReadReviews }
  )

  const defaultCurrency = useMemo(() => {
    const storeDefault = store?.supported_currencies?.find((c) => c.is_default)
    return storeDefault?.currency_code || orders[0]?.currency_code || "irt"
  }, [store, orders])

  const { revenueAmount, pendingOrdersCount } = useMemo(() => {
    let revenue = 0
    let pending = 0

    for (const order of orders) {
      if (order.status === "pending") {
        pending += 1
      }

      if (
        order.status !== "canceled" &&
        order.currency_code?.toLowerCase() === defaultCurrency.toLowerCase()
      ) {
        revenue += order.total ?? 0
      }
    }

    return { revenueAmount: revenue, pendingOrdersCount: pending }
  }, [orders, defaultCurrency])

  const atAGlanceItems = buildAtAGlanceItems({
    t,
    canReadOrders,
    canReadProducts,
    canReadCategories,
    canReadBrands,
    canReadCustomers,
    canReadReviews,
    ordersCount,
    productsCount,
    categoriesCount,
    brandsCount,
    customersCount,
    pendingReviewsCount,
  })

  const quickLinks = buildQuickLinks({
    t,
    canCreateProducts,
    canReadOrders,
    canReadCategories,
    canReadStorefrontPages,
    canReadReviews,
    canReadStore,
  })

  if (isPermissionsLoading || !canViewDashboard) {
    return <div />
  }

  const storeName = store?.name || t("app.nav.main.store")
  const storefrontUrl = resolveStorefrontUrl()
  const isKpisLoading =
    (canReadOrders && isOrdersPending) ||
    (canReadProducts && isProductsPending) ||
    (canReadCustomers && isCustomersPending)

  return (
    <div className="flex w-full flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Heading level="h1" className="text-[22px] font-bold text-ui-fg-base">
            {t("dashboardHome.title", { store: storeName })}
          </Heading>
          <Text size="small" className="mt-0.5 text-ui-fg-subtle">
            {t("dashboardHome.subtitle", {
              date: getFullDate({ date: new Date() }),
            })}
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={storefrontUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center rounded-[3px] border border-[var(--wc-surface-border-strong)] bg-ui-bg-base px-3 text-[12.5px] font-medium text-ui-fg-base transition-colors hover:border-[var(--wc-primary)] hover:text-ui-fg-interactive"
          >
            {t("app.nav.main.visitStore")}
          </a>
          {canCreateProducts && (
            <Button size="small" asChild>
              <Link to="/products/create">
                <PlusMini />
                {t("dashboardHome.quickActions.addProduct")}
              </Link>
            </Button>
          )}
        </div>
      </header>

      <DashboardKpis
        isLoading={isKpisLoading}
        canReadOrders={canReadOrders}
        canReadProducts={canReadProducts}
        canReadCustomers={canReadCustomers}
        canReadReviews={canReadReviews}
        revenueAmount={revenueAmount}
        currencyCode={defaultCurrency}
        ordersCount={ordersCount}
        pendingOrdersCount={pendingOrdersCount}
        isRevenueSampled={ordersCount > orders.length}
        productsCount={productsCount}
        customersCount={customersCount}
        pendingReviewsCount={pendingReviewsCount}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-8">
          {canReadOrders && (
            <SalesChartCard
              orders={orders}
              currencyCode={defaultCurrency}
              isLoading={isOrdersPending}
            />
          )}
          {canReadOrders && (
            <RecentOrdersCard
              orders={orders}
              isLoading={isOrdersPending}
              isError={isOrdersError}
              onRetry={() => refetchOrders()}
            />
          )}
          {!canReadOrders && canReadReviews && (
            <RecentReviewsCard
              reviews={reviews}
              isLoading={isReviewsPending}
              isError={isReviewsError}
            />
          )}
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4">
          <AtAGlanceCard items={atAGlanceItems} quickLinks={quickLinks} />
          {canReadOrders && canReadReviews && (
            <RecentReviewsCard
              reviews={reviews}
              isLoading={isReviewsPending}
              isError={isReviewsError}
            />
          )}
        </div>
      </div>
    </div>
  )
}
