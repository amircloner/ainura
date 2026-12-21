import type { HttpTypes } from "@medusajs/types"
import { Heading, Text } from "@medusajs/ui"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { formatDashboardCount, formatDashboardMoney } from "../utils"

type SalesChartCardProps = {
  orders: HttpTypes.AdminOrder[]
  currencyCode: string
  isLoading: boolean
}

type DayBucket = {
  key: string
  label: string
  total: number
  count: number
}

const getDayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`

export const SalesChartCard = ({
  orders,
  currencyCode,
  isLoading,
}: SalesChartCardProps) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"
  const locale = lang.startsWith("fa") ? "fa-IR" : lang

  const buckets = useMemo<DayBucket[]>(() => {
    const formatter = new Intl.DateTimeFormat(locale, {
      month: "numeric",
      day: "numeric",
    })
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const map = new Map<string, DayBucket>()
    const days: DayBucket[] = []

    for (let offset = 6; offset >= 0; offset--) {
      const date = new Date(today)
      date.setDate(today.getDate() - offset)
      const key = getDayKey(date)
      const bucket: DayBucket = {
        key,
        label: formatter.format(date),
        total: 0,
        count: 0,
      }
      map.set(key, bucket)
      days.push(bucket)
    }

    for (const order of orders) {
      if (order.status === "canceled") {
        continue
      }

      const orderDate = new Date(order.created_at)
      if (isNaN(orderDate.getTime())) {
        continue
      }

      const bucket = map.get(getDayKey(orderDate))
      if (bucket) {
        bucket.total += order.total ?? 0
        bucket.count += 1
      }
    }

    return days
  }, [orders, locale])

  const maxTotal = Math.max(...buckets.map((bucket) => bucket.total), 0)
  const totalWeekOrders = buckets.reduce((sum, b) => sum + b.count, 0)
  const totalWeekSales = buckets.reduce((sum, b) => sum + b.total, 0)

  return (
    <section className="wc-metabox overflow-hidden">
      <div className="wc-metabox-header flex flex-wrap items-center justify-between gap-2">
        <div>
          <Heading level="h2" className="text-[14px] font-semibold">
            {t("dashboardHome.salesChart.title")}
          </Heading>
          <Text size="xsmall" className="text-ui-fg-muted">
            {t("dashboardHome.salesChart.subtitle", {
              formattedOrders: formatDashboardCount(totalWeekOrders, lang),
              formattedSales: formatDashboardMoney(
                totalWeekSales,
                currencyCode,
                lang
              ),
            })}
          </Text>
        </div>
      </div>

      <div className="p-4">
        {isLoading ? (
          <div className="h-[150px] animate-pulse rounded-[3px] bg-[var(--wc-surface-subtle)]" />
        ) : totalWeekOrders === 0 ? (
          <div
            role="status"
            className="flex h-[150px] flex-col items-center justify-center rounded-[3px] border border-dashed border-ui-border-base bg-[var(--wc-surface-subtle)] p-4 text-center"
          >
            <Text size="small" weight="plus" className="text-ui-fg-subtle">
              {t("dashboardHome.salesChart.emptyTitle")}
            </Text>
            <Text size="xsmall" className="mt-1 text-ui-fg-muted">
              {t("dashboardHome.salesChart.emptyDescription")}
            </Text>
          </div>
        ) : (
          <div
            className="grid h-[156px] grid-cols-7 items-end gap-2 pt-4"
            role="list"
            aria-label={t("dashboardHome.salesChart.title")}
          >
            {buckets.map((bucket) => {
              const heightPercent =
                maxTotal > 0 ? Math.max((bucket.total / maxTotal) * 100, bucket.count > 0 ? 10 : 0) : 0
              const tooltip = `${bucket.label} — ${formatDashboardMoney(
                bucket.total,
                currencyCode,
                lang
              )} (${formatDashboardCount(bucket.count, lang)})`

              return (
                <div
                  key={bucket.key}
                  role="listitem"
                  className="flex h-full flex-col items-center justify-end gap-1.5"
                  title={tooltip}
                  aria-label={tooltip}
                >
                  <div className="flex w-full flex-1 items-end justify-center rounded-t-[2px] bg-[var(--wc-surface-subtle)] px-1">
                    <div
                      className="w-full max-w-[34px] rounded-t-[2px] bg-[var(--wc-primary)] transition-all hover:bg-[var(--wc-brand)]"
                      style={{ height: `${heightPercent}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-ui-fg-muted tabular-nums">
                    {bucket.label}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
