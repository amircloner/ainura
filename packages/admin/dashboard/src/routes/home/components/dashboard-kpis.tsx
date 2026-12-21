import {
  ChatBubble,
  Clock,
  CurrencyDollar,
  ShoppingBag,
  Users,
} from "@medusajs/icons"
import { Text, clx } from "@medusajs/ui"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { Skeleton } from "../../../components/common/skeleton"
import { formatDashboardCount, formatDashboardMoney } from "../utils"

type DashboardKpisProps = {
  isLoading: boolean
  canReadOrders: boolean
  canReadProducts: boolean
  canReadCustomers: boolean
  canReadReviews: boolean
  revenueAmount: number
  currencyCode: string
  ordersCount: number
  pendingOrdersCount: number
  isRevenueSampled: boolean
  productsCount: number
  customersCount: number
  pendingReviewsCount: number
}

type KpiCardProps = {
  label: string
  value: string
  hint?: string
  icon: ReactNode
  accentClass: string
  to?: string
  isLoading: boolean
}

const KpiCard = ({
  label,
  value,
  hint,
  icon,
  accentClass,
  to,
  isLoading,
}: KpiCardProps) => {
  const body = (
    <div
      className={clx(
        "wc-metabox flex h-full items-start justify-between gap-3 p-4 transition-colors",
        to && "hover:border-[var(--wc-primary)]"
      )}
    >
      <div className="min-w-0 flex-1">
        <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
          {label}
        </Text>
        {isLoading ? (
          <Skeleton className="mt-2 h-7 w-24" />
        ) : (
          <div className="mt-1.5 text-[20px] font-bold leading-tight text-ui-fg-base tabular-nums">
            {value}
          </div>
        )}
        {hint && !isLoading && (
          <Text size="xsmall" className="mt-1 truncate text-ui-fg-muted">
            {hint}
          </Text>
        )}
      </div>
      <div
        className={clx(
          "flex size-9 shrink-0 items-center justify-center rounded-[4px]",
          accentClass
        )}
      >
        {icon}
      </div>
    </div>
  )

  if (to) {
    return (
      <Link
        to={to}
        className="block rounded-[4px] outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--wc-primary)]"
      >
        {body}
      </Link>
    )
  }

  return body
}

export const DashboardKpis = ({
  isLoading,
  canReadOrders,
  canReadProducts,
  canReadCustomers,
  canReadReviews,
  revenueAmount,
  currencyCode,
  ordersCount,
  pendingOrdersCount,
  isRevenueSampled,
  productsCount,
  customersCount,
  pendingReviewsCount,
}: DashboardKpisProps) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"

  return (
    <section
      aria-label={t("dashboardHome.kpis.ariaLabel")}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {canReadOrders && (
        <KpiCard
          label={t("dashboardHome.kpis.revenue")}
          value={formatDashboardMoney(revenueAmount, currencyCode, lang)}
          hint={
            isRevenueSampled
              ? t("dashboardHome.kpis.revenueSampledHint")
              : t("dashboardHome.kpis.ordersTotalHint", {
                  count: ordersCount,
                  formattedCount: formatDashboardCount(ordersCount, lang),
                })
          }
          icon={<CurrencyDollar className="size-5" />}
          accentClass="bg-[var(--wc-brand-soft)] text-[var(--wc-brand-fg)]"
          to="/orders"
          isLoading={isLoading}
        />
      )}

      {canReadOrders && (
        <KpiCard
          label={t("dashboardHome.kpis.pendingOrders")}
          value={formatDashboardCount(pendingOrdersCount, lang)}
          hint={t("dashboardHome.kpis.allOrdersCount", {
            formattedCount: formatDashboardCount(ordersCount, lang),
          })}
          icon={<Clock className="size-5" />}
          accentClass="bg-[var(--wc-status-pending-bg)] text-[var(--wc-status-pending-fg)]"
          to="/orders"
          isLoading={isLoading}
        />
      )}

      {canReadProducts && (
        <KpiCard
          label={t("dashboardHome.kpis.publishedProducts")}
          value={formatDashboardCount(productsCount, lang)}
          hint={t("dashboardHome.kpis.manageCatalogHint")}
          icon={<ShoppingBag className="size-5" />}
          accentClass="bg-[var(--wc-primary-soft)] text-[var(--wc-primary-soft-fg)]"
          to="/products"
          isLoading={isLoading}
        />
      )}

      {canReadCustomers ? (
        <KpiCard
          label={t("dashboardHome.kpis.customers")}
          value={formatDashboardCount(customersCount, lang)}
          hint={
            canReadReviews
              ? t("dashboardHome.kpis.pendingReviewsHint", {
                  formattedCount: formatDashboardCount(
                    pendingReviewsCount,
                    lang
                  ),
                })
              : undefined
          }
          icon={<Users className="size-5" />}
          accentClass="bg-[var(--wc-status-processing-bg)] text-[var(--wc-status-processing-fg)]"
          to="/customers"
          isLoading={isLoading}
        />
      ) : canReadReviews ? (
        <KpiCard
          label={t("dashboardHome.kpis.pendingReviews")}
          value={formatDashboardCount(pendingReviewsCount, lang)}
          hint={t("dashboardHome.kpis.moderateReviewsHint")}
          icon={<ChatBubble className="size-5" />}
          accentClass="bg-[var(--wc-status-pending-bg)] text-[var(--wc-status-pending-fg)]"
          to="/reviews"
          isLoading={isLoading}
        />
      ) : null}
    </section>
  )
}
