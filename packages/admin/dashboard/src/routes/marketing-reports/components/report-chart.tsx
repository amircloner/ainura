import { Heading, Text, clx } from "@medusajs/ui"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import type {
  MarketingIntervalRow,
  ReportInterval,
} from "../../../hooks/api/marketing-reports"
import {
  formatBucketDate,
  formatReportCount,
  formatReportMoney,
} from "../utils"

type ChartMetric = "net_revenue" | "orders_count" | "coupons_discount" | "num_items_sold"

type ReportChartProps = {
  intervals: MarketingIntervalRow[]
  interval: ReportInterval
  currencyCode: string
  isLoading: boolean
}

const METRICS: Array<{
  key: ChartMetric
  labelKey:
    | "marketingReports.chart.metrics.netRevenue"
    | "marketingReports.chart.metrics.ordersCount"
    | "marketingReports.chart.metrics.couponsDiscount"
    | "marketingReports.chart.metrics.itemsSold"
  isCurrency: boolean
  barClass: string
}> = [
  {
    key: "net_revenue",
    labelKey: "marketingReports.chart.metrics.netRevenue",
    isCurrency: true,
    barClass: "bg-[var(--wc-primary)] hover:bg-[var(--wc-brand)]",
  },
  {
    key: "orders_count",
    labelKey: "marketingReports.chart.metrics.ordersCount",
    isCurrency: false,
    barClass: "bg-[var(--wc-brand)] hover:bg-[var(--wc-primary)]",
  },
  {
    key: "coupons_discount",
    labelKey: "marketingReports.chart.metrics.couponsDiscount",
    isCurrency: true,
    barClass: "bg-[#d69e2e] hover:bg-[#b7791f]",
  },
  {
    key: "num_items_sold",
    labelKey: "marketingReports.chart.metrics.itemsSold",
    isCurrency: false,
    barClass: "bg-[#2f855a] hover:bg-[#276749]",
  },
]

export const ReportChart = ({
  intervals,
  interval,
  currencyCode,
  isLoading,
}: ReportChartProps) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"
  const [metric, setMetric] = useState<ChartMetric>("net_revenue")

  const activeMetric = METRICS.find((m) => m.key === metric) ?? METRICS[0]

  const { maxVal, totalVal, visibleRows } = useMemo(() => {
    const sliced = intervals.length > 36 ? intervals.slice(-36) : intervals
    const max = Math.max(...sliced.map((row) => row[metric] ?? 0), 0)
    const total = intervals.reduce((sum, row) => sum + (row[metric] ?? 0), 0)
    return { maxVal: max, totalVal: total, visibleRows: sliced }
  }, [intervals, metric])

  const formatMetric = (val: number) =>
    activeMetric.isCurrency
      ? formatReportMoney(val, currencyCode, lang)
      : formatReportCount(val, lang)

  const labelStep = Math.max(1, Math.ceil(visibleRows.length / 8))

  return (
    <section className="wc-metabox overflow-hidden">
      <div className="wc-metabox-header flex flex-wrap items-center justify-between gap-3">
        <div>
          <Heading level="h2" className="text-[14px] font-semibold">
            {t("marketingReports.chart.title")}
          </Heading>
          <Text size="xsmall" className="mt-0.5 text-ui-fg-muted tabular-nums">
            {t("marketingReports.chart.total", {
              value: formatMetric(totalVal),
            })}
          </Text>
        </div>

        <div
          role="tablist"
          aria-label={t("marketingReports.chart.metricSelector")}
          className="flex flex-wrap gap-1"
        >
          {METRICS.map((item) => {
            const isActive = item.key === metric
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setMetric(item.key)}
                className={clx(
                  "rounded-[3px] border px-2.5 py-1 text-[12px] font-medium transition-colors",
                  isActive
                    ? "border-[var(--wc-primary)] bg-[var(--wc-primary)] text-white"
                    : "border-ui-border-base bg-ui-bg-base text-ui-fg-subtle hover:border-[var(--wc-primary)] hover:text-ui-fg-interactive"
                )}
              >
                {t(item.labelKey)}
              </button>
            )
          })}
        </div>
      </div>

      <div className="p-4">
        {isLoading ? (
          <div className="h-[220px] animate-pulse rounded-[3px] bg-[var(--wc-surface-subtle)]" />
        ) : totalVal === 0 ? (
          <div
            role="status"
            className="flex h-[220px] flex-col items-center justify-center rounded-[3px] border border-dashed border-ui-border-base bg-[var(--wc-surface-subtle)] p-6 text-center"
          >
            <Text size="small" weight="plus" className="text-ui-fg-subtle">
              {t("marketingReports.chart.emptyTitle")}
            </Text>
            <Text size="xsmall" className="mt-1 text-ui-fg-muted">
              {t("marketingReports.chart.emptyDescription")}
            </Text>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div
              className="flex h-[220px] min-w-[320px] items-end gap-1.5 pt-6"
              role="list"
              aria-label={t(activeMetric.labelKey)}
            >
              {visibleRows.map((row, index) => {
                const value = row[metric] ?? 0
                const heightPct =
                  maxVal > 0
                    ? value > 0
                      ? Math.max((value / maxVal) * 100, 6)
                      : 0
                    : 0
                const label = formatBucketDate(row.date, interval, lang)
                const tooltip = `${label} — ${formatMetric(value)}`

                return (
                  <div
                    key={row.date}
                    role="listitem"
                    title={tooltip}
                    aria-label={tooltip}
                    className="flex h-full min-w-[14px] flex-1 flex-col items-center justify-end gap-1.5"
                  >
                    <div className="flex w-full flex-1 items-end justify-center rounded-t-[2px] bg-[var(--wc-surface-subtle)]">
                      <div
                        className={clx(
                          "w-full max-w-[32px] rounded-t-[2px] transition-all",
                          activeMetric.barClass
                        )}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="h-4 whitespace-nowrap text-[10px] text-ui-fg-muted tabular-nums">
                      {index % labelStep === 0 || index === visibleRows.length - 1
                        ? label
                        : ""}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
