import {
  CurrencyDollar,
  ReceiptPercent,
  ShoppingCart,
  Tag,
  Users,
} from "@medusajs/icons"
import { Text, clx } from "@medusajs/ui"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Skeleton } from "../../../components/common/skeleton"
import type { MarketingReportsResponse } from "../../../hooks/api/marketing-reports"
import {
  formatReportCount,
  formatReportMoney,
  formatReportPercent,
} from "../utils"

type ReportKpisProps = {
  report?: MarketingReportsResponse
  isLoading: boolean
}

type DeltaBadgeProps = {
  delta: number | null | undefined
  language: string
  invertTone?: boolean
}

const DeltaBadge = ({ delta, language, invertTone = false }: DeltaBadgeProps) => {
  if (delta === undefined || delta === null) {
    return (
      <span className="wc-status-pill wc-status-neutral text-[11px]">—</span>
    )
  }

  if (delta === 0) {
    return (
      <span className="wc-status-pill wc-status-neutral text-[11px] tabular-nums">
        {formatReportPercent(0, language)}
      </span>
    )
  }

  const isPositive = delta > 0
  const isGood = invertTone ? !isPositive : isPositive

  return (
    <span
      className={clx(
        "wc-status-pill text-[11px] tabular-nums",
        isGood ? "wc-status-processing" : "wc-status-failed"
      )}
    >
      <span aria-hidden="true">{isPositive ? "↑" : "↓"}</span>
      {formatReportPercent(Math.abs(delta), language)}
    </span>
  )
}

type IndicatorCardProps = {
  label: string
  value: string
  delta?: number | null
  invertTone?: boolean
  icon: ReactNode
  accentClass: string
  isLoading: boolean
}

const IndicatorCard = ({
  label,
  value,
  delta,
  invertTone,
  icon,
  accentClass,
  isLoading,
  language,
}: IndicatorCardProps & { language: string }) => (
  <div className="wc-metabox flex flex-col justify-between gap-2.5 p-4">
    <div className="flex items-start justify-between gap-2">
      <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
        {label}
      </Text>
      <span
        className={clx(
          "flex size-8 shrink-0 items-center justify-center rounded-[4px]",
          accentClass
        )}
      >
        {icon}
      </span>
    </div>
    {isLoading ? (
      <Skeleton className="h-7 w-28" />
    ) : (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[19px] font-bold leading-tight text-ui-fg-base tabular-nums">
          {value}
        </span>
        <DeltaBadge delta={delta} language={language} invertTone={invertTone} />
      </div>
    )}
  </div>
)

export const ReportKpis = ({ report, isLoading }: ReportKpisProps) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"
  const currency = report?.range.currency_code || "irt"
  const totals = report?.totals
  const deltas = report?.deltas

  return (
    <section
      aria-label={t("marketingReports.kpis.ariaLabel")}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
    >
      <IndicatorCard
        label={t("marketingReports.kpis.netRevenue")}
        value={formatReportMoney(totals?.net_revenue ?? 0, currency, lang)}
        delta={deltas?.net_revenue}
        icon={<CurrencyDollar className="size-4" />}
        accentClass="bg-[var(--wc-brand-soft)] text-[var(--wc-brand-fg)]"
        isLoading={isLoading}
        language={lang}
      />
      <IndicatorCard
        label={t("marketingReports.kpis.totalSales")}
        value={formatReportMoney(totals?.total_sales ?? 0, currency, lang)}
        delta={deltas?.total_sales}
        icon={<CurrencyDollar className="size-4" />}
        accentClass="bg-[var(--wc-primary-soft)] text-[var(--wc-primary-soft-fg)]"
        isLoading={isLoading}
        language={lang}
      />
      <IndicatorCard
        label={t("marketingReports.kpis.ordersCount")}
        value={formatReportCount(totals?.orders_count ?? 0, lang)}
        delta={deltas?.orders_count}
        icon={<ShoppingCart className="size-4" />}
        accentClass="bg-[var(--wc-status-completed-bg)] text-[var(--wc-status-completed-fg)]"
        isLoading={isLoading}
        language={lang}
      />
      <IndicatorCard
        label={t("marketingReports.kpis.avgOrderValue")}
        value={formatReportMoney(totals?.avg_order_value ?? 0, currency, lang)}
        delta={deltas?.avg_order_value}
        icon={<Tag className="size-4" />}
        accentClass="bg-[var(--wc-status-processing-bg)] text-[var(--wc-status-processing-fg)]"
        isLoading={isLoading}
        language={lang}
      />
      <IndicatorCard
        label={t("marketingReports.kpis.couponsDiscount")}
        value={formatReportMoney(totals?.coupons_discount ?? 0, currency, lang)}
        delta={deltas?.coupons_discount}
        invertTone
        icon={<ReceiptPercent className="size-4" />}
        accentClass="bg-[var(--wc-status-pending-bg)] text-[var(--wc-status-pending-fg)]"
        isLoading={isLoading}
        language={lang}
      />
      <IndicatorCard
        label={t("marketingReports.kpis.discountRate")}
        value={formatReportPercent(totals?.discount_rate ?? 0, lang)}
        delta={deltas?.discount_rate}
        invertTone
        icon={<Users className="size-4" />}
        accentClass="bg-[var(--wc-status-neutral-bg)] text-[var(--wc-status-neutral-fg)]"
        isLoading={isLoading}
        language={lang}
      />
    </section>
  )
}
