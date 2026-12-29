import { Heading, InlineTip, Text } from "@medusajs/ui"
import { useTranslation } from "react-i18next"
import type { MarketingReportsResponse } from "../../../hooks/api/marketing-reports"
import {
  formatReportCount,
  formatReportMoney,
  formatReportPercent,
} from "../utils"

type AttributionTabProps = {
  report: MarketingReportsResponse
  compact?: boolean
}

export const CustomerSegmentsCard = ({
  report,
}: {
  report: MarketingReportsResponse
}) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"
  const currency = report.range.currency_code
  const newSeg = report.customer_segments.new_customers
  const retSeg = report.customer_segments.returning_customers
  const totalCount = newSeg.count + retSeg.count
  const newPct = totalCount > 0 ? (newSeg.count / totalCount) * 100 : 0
  const retPct = totalCount > 0 ? (retSeg.count / totalCount) * 100 : 0

  return (
    <section className="wc-metabox overflow-hidden">
      <div className="wc-metabox-header">
        <Heading level="h2" className="text-[14px] font-semibold">
          {t("marketingReports.segments.title")}
        </Heading>
      </div>
      <div className="flex flex-col gap-4 p-4">
        <div className="h-3 w-full overflow-hidden rounded-[3px] bg-[var(--wc-surface-subtle)] flex">
          <div
            className="h-full bg-[var(--wc-primary)] transition-all"
            style={{ width: `${newPct}%` }}
            title={t("marketingReports.segments.newCustomers")}
          />
          <div
            className="h-full bg-[var(--wc-brand)] transition-all"
            style={{ width: `${retPct}%` }}
            title={t("marketingReports.segments.returningCustomers")}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-[3px] border border-ui-border-base p-3">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-[var(--wc-primary)]" />
              <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
                {t("marketingReports.segments.newCustomers")}
              </Text>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
              <span className="text-[17px] font-bold text-ui-fg-base">
                {formatReportCount(newSeg.count, lang)}
              </span>
              <span className="text-[12px] text-ui-fg-muted">
                {formatReportPercent(newPct, lang)}
              </span>
            </div>
            <Text size="xsmall" className="mt-1 text-ui-fg-muted tabular-nums">
              {formatReportMoney(newSeg.revenue, currency, lang)}
            </Text>
          </div>

          <div className="rounded-[3px] border border-ui-border-base p-3">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-[var(--wc-brand)]" />
              <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
                {t("marketingReports.segments.returningCustomers")}
              </Text>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
              <span className="text-[17px] font-bold text-ui-fg-base">
                {formatReportCount(retSeg.count, lang)}
              </span>
              <span className="text-[12px] text-ui-fg-muted">
                {formatReportPercent(retPct, lang)}
              </span>
            </div>
            <Text size="xsmall" className="mt-1 text-ui-fg-muted tabular-nums">
              {formatReportMoney(retSeg.revenue, currency, lang)}
            </Text>
          </div>
        </div>
      </div>
    </section>
  )
}

export const AttributionTab = ({
  report,
  compact = false,
}: AttributionTabProps) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"
  const currency = report.range.currency_code
  const rows = compact ? report.attribution.slice(0, 5) : report.attribution

  return (
    <div className="flex flex-col gap-4">
      {!report.has_tracked_attribution && (
        <InlineTip label={t("general.tip")}>
          {t("marketingReports.attribution.trackingHint")}
        </InlineTip>
      )}

      <section className="wc-metabox overflow-hidden">
        <div className="wc-metabox-header">
          <Heading level="h2" className="text-[14px] font-semibold">
            {t("marketingReports.attribution.title")}
          </Heading>
        </div>

        {rows.length === 0 ? (
          <div role="status" className="p-8 text-center">
            <Text size="small" className="text-ui-fg-subtle">
              {t("marketingReports.attribution.empty")}
            </Text>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-[13px]">
              <thead>
                <tr className="border-b border-ui-border-base bg-[var(--wc-surface-subtle)] text-[12px] text-ui-fg-subtle">
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("marketingReports.attribution.source")}
                  </th>
                  {!compact && (
                    <>
                      <th className="px-4 py-2.5 text-start font-semibold">
                        {t("marketingReports.attribution.medium")}
                      </th>
                      <th className="px-4 py-2.5 text-start font-semibold">
                        {t("marketingReports.attribution.campaign")}
                      </th>
                    </>
                  )}
                  <th className="px-4 py-2.5 text-end font-semibold">
                    {t("marketingReports.common.orders")}
                  </th>
                  <th className="px-4 py-2.5 text-end font-semibold">
                    {t("marketingReports.kpis.totalSales")}
                  </th>
                  {!compact && (
                    <th className="px-4 py-2.5 text-end font-semibold">
                      {t("marketingReports.kpis.avgOrderValue")}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-ui-border-base">
                {rows.map((row) => (
                  <tr
                    key={row.key}
                    className="transition-colors hover:bg-[var(--wc-surface-subtle)]"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-medium">
                      {row.source === "direct"
                        ? t("marketingReports.attribution.direct")
                        : row.source}
                    </td>
                    {!compact && (
                      <>
                        <td className="whitespace-nowrap px-4 py-3 text-ui-fg-subtle">
                          {row.medium === "none" ? "—" : row.medium}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-ui-fg-subtle">
                          {row.campaign}
                        </td>
                      </>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 text-end tabular-nums">
                      {formatReportCount(row.orders_count, lang)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end font-semibold text-ui-fg-base tabular-nums">
                      {formatReportMoney(row.revenue, currency, lang)}
                    </td>
                    {!compact && (
                      <td className="whitespace-nowrap px-4 py-3 text-end text-ui-fg-subtle tabular-nums">
                        {formatReportMoney(row.avg_order_value, currency, lang)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
