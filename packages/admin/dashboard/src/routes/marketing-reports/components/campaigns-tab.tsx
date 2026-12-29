import { Button, Heading, Text } from "@medusajs/ui"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { MarketingReportsResponse } from "../../../hooks/api/marketing-reports"
import { useDate } from "../../../hooks/use-date"
import {
  formatReportCount,
  formatReportMoney,
  formatReportPercent,
} from "../utils"

type CampaignsTabProps = {
  report: MarketingReportsResponse
}

export const CampaignsTab = ({ report }: CampaignsTabProps) => {
  const { t, i18n } = useTranslation()
  const { getFullDate } = useDate()
  const lang = i18n.language || "fa"
  const currency = report.range.currency_code

  return (
    <section className="wc-metabox overflow-hidden">
      <div className="wc-metabox-header flex flex-wrap items-center justify-between gap-2">
        <Heading level="h2" className="text-[14px] font-semibold">
          {t("marketingReports.campaigns.title")}
        </Heading>
        <Button size="small" asChild>
          <Link to="/campaigns/create">
            {t("marketingReports.campaigns.createCampaign")}
          </Link>
        </Button>
      </div>

      {report.campaigns.length === 0 ? (
        <div role="status" className="p-8 text-center">
          <Text size="small" weight="plus" className="text-ui-fg-base">
            {t("marketingReports.campaigns.emptyTitle")}
          </Text>
          <Text size="xsmall" className="mt-1 text-ui-fg-subtle">
            {t("marketingReports.campaigns.emptyDescription")}
          </Text>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-[13px]">
            <thead>
              <tr className="border-b border-ui-border-base bg-[var(--wc-surface-subtle)] text-[12px] text-ui-fg-subtle">
                <th className="px-4 py-2.5 text-start font-semibold">
                  {t("fields.name")}
                </th>
                <th className="px-4 py-2.5 text-start font-semibold">
                  {t("marketingReports.campaigns.schedule")}
                </th>
                <th className="px-4 py-2.5 text-end font-semibold">
                  {t("marketingReports.campaigns.promotionsCount")}
                </th>
                <th className="px-4 py-2.5 text-end font-semibold">
                  {t("marketingReports.common.orders")}
                </th>
                <th className="px-4 py-2.5 text-end font-semibold">
                  {t("marketingReports.coupons.discountAmount")}
                </th>
                <th className="px-4 py-2.5 text-end font-semibold">
                  {t("marketingReports.coupons.attributedRevenue")}
                </th>
                <th className="px-4 py-2.5 text-start font-semibold">
                  {t("marketingReports.campaigns.budget")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ui-border-base">
              {report.campaigns.map((campaign) => {
                const budgetRatio =
                  campaign.budget_limit && campaign.budget_limit > 0
                    ? Math.min(
                        100,
                        (campaign.budget_used / campaign.budget_limit) * 100
                      )
                    : null

                return (
                  <tr
                    key={campaign.id}
                    className="transition-colors hover:bg-[var(--wc-surface-subtle)]"
                  >
                    <td className="px-4 py-3">
                      <Link
                        to={`/campaigns/${campaign.id}`}
                        className="font-semibold text-ui-fg-interactive hover:underline"
                      >
                        {campaign.name}
                      </Link>
                      {campaign.campaign_identifier && (
                        <div
                          className="text-[11px] text-ui-fg-muted"
                          dir="ltr"
                        >
                          {campaign.campaign_identifier}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[12px] text-ui-fg-subtle">
                      {campaign.starts_at
                        ? getFullDate({ date: campaign.starts_at })
                        : "—"}
                      {campaign.ends_at
                        ? ` ← ${getFullDate({ date: campaign.ends_at })}`
                        : ""}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end tabular-nums">
                      {formatReportCount(campaign.promotions_count, lang)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end tabular-nums">
                      {formatReportCount(campaign.orders_count, lang)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end tabular-nums">
                      {formatReportMoney(
                        campaign.discount_amount,
                        currency,
                        lang
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end font-semibold text-ui-fg-base tabular-nums">
                      {formatReportMoney(
                        campaign.attributed_revenue,
                        currency,
                        lang
                      )}
                    </td>
                    <td className="min-w-[160px] px-4 py-3">
                      {campaign.budget_limit != null ? (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-[11px] text-ui-fg-subtle tabular-nums">
                            <span>
                              {campaign.budget_type === "spend"
                                ? formatReportMoney(
                                    campaign.budget_used,
                                    campaign.budget_currency_code || currency,
                                    lang
                                  )
                                : formatReportCount(campaign.budget_used, lang)}
                            </span>
                            {budgetRatio != null && (
                              <span>{formatReportPercent(budgetRatio, lang)}</span>
                            )}
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wc-surface-border)]">
                            <div
                              className="h-full rounded-full bg-[var(--wc-brand)]"
                              style={{ width: `${budgetRatio ?? 0}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-ui-fg-muted">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
