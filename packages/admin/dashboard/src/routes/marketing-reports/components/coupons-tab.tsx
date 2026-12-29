import { Button, Heading, Text, clx } from "@medusajs/ui"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { MarketingReportsResponse } from "../../../hooks/api/marketing-reports"
import {
  exportCouponsCsv,
  formatReportCount,
  formatReportMoney,
  formatReportPercent,
} from "../utils"

type CouponsTabProps = {
  report: MarketingReportsResponse
}

const getStatusClass = (status: string | null) => {
  if (status === "active") {
    return "wc-status-processing"
  }
  if (status === "inactive") {
    return "wc-status-failed"
  }
  return "wc-status-neutral"
}

export const CouponsTab = ({ report }: CouponsTabProps) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"
  const currency = report.range.currency_code

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="wc-metabox p-4">
          <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
            {t("marketingReports.coupons.totalDiscount")}
          </Text>
          <div className="mt-1 text-[19px] font-bold text-ui-fg-base tabular-nums">
            {formatReportMoney(report.totals.coupons_discount, currency, lang)}
          </div>
        </div>
        <div className="wc-metabox p-4">
          <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
            {t("marketingReports.coupons.discountedOrders")}
          </Text>
          <div className="mt-1 text-[19px] font-bold text-ui-fg-base tabular-nums">
            {formatReportCount(report.totals.discounted_orders_count, lang)}
          </div>
        </div>
        <div className="wc-metabox p-4">
          <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
            {t("marketingReports.coupons.uniqueUsed")}
          </Text>
          <div className="mt-1 text-[19px] font-bold text-ui-fg-base tabular-nums">
            {formatReportCount(report.totals.unique_coupons_count, lang)}
          </div>
        </div>
      </div>

      <section className="wc-metabox overflow-hidden">
        <div className="wc-metabox-header flex flex-wrap items-center justify-between gap-2">
          <Heading level="h2" className="text-[14px] font-semibold">
            {t("marketingReports.coupons.tableTitle")}
          </Heading>
          <div className="flex items-center gap-2">
            <Button
              size="small"
              variant="secondary"
              disabled={report.coupons.length === 0}
              onClick={() => exportCouponsCsv(report, report.coupons)}
            >
              {t("marketingReports.actions.exportCsv")}
            </Button>
            <Button size="small" asChild>
              <Link to="/promotions/create">
                {t("marketingReports.coupons.createCoupon")}
              </Link>
            </Button>
          </div>
        </div>

        {report.coupons.length === 0 ? (
          <div role="status" className="p-8 text-center">
            <Text size="small" weight="plus" className="text-ui-fg-base">
              {t("marketingReports.coupons.emptyTitle")}
            </Text>
            <Text size="xsmall" className="mt-1 text-ui-fg-subtle">
              {t("marketingReports.coupons.emptyDescription")}
            </Text>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-[13px]">
              <thead>
                <tr className="border-b border-ui-border-base bg-[var(--wc-surface-subtle)] text-[12px] text-ui-fg-subtle">
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("marketingReports.coupons.code")}
                  </th>
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("fields.status")}
                  </th>
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("marketingReports.coupons.campaign")}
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
                  <th className="px-4 py-2.5 text-end font-semibold">
                    {t("marketingReports.coupons.usage")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ui-border-base">
                {report.coupons.map((coupon) => (
                  <tr
                    key={coupon.promotion_id || coupon.code}
                    className="transition-colors hover:bg-[var(--wc-surface-subtle)]"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-semibold">
                      {coupon.promotion_id ? (
                        <Link
                          to={`/promotions/${coupon.promotion_id}`}
                          className="text-ui-fg-interactive hover:underline"
                          dir="ltr"
                        >
                          {coupon.code}
                        </Link>
                      ) : (
                        <span dir="ltr">{coupon.code}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={clx(
                          "wc-status-pill",
                          getStatusClass(coupon.status)
                        )}
                      >
                        {coupon.status === "active"
                          ? t("marketingReports.status.active")
                          : coupon.status === "inactive"
                            ? t("marketingReports.status.inactive")
                            : t("marketingReports.status.draft")}
                      </span>
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-3 text-ui-fg-subtle">
                      {coupon.campaign_id && coupon.campaign_name ? (
                        <Link
                          to={`/campaigns/${coupon.campaign_id}`}
                          className="text-ui-fg-interactive hover:underline"
                        >
                          {coupon.campaign_name}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end tabular-nums">
                      {formatReportCount(coupon.orders_count, lang)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end font-medium text-ui-fg-base tabular-nums">
                      {formatReportMoney(coupon.discount_amount, currency, lang)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end font-medium text-ui-fg-base tabular-nums">
                      {formatReportMoney(
                        coupon.attributed_revenue,
                        currency,
                        lang
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end text-ui-fg-subtle tabular-nums">
                      {formatReportCount(coupon.total_used, lang)}
                      {coupon.limit != null
                        ? ` / ${formatReportCount(coupon.limit, lang)}`
                        : ""}
                      {coupon.usage_rate != null && (
                        <span className="ms-1.5 text-[11px] text-ui-fg-muted">
                          ({formatReportPercent(coupon.usage_rate, lang)})
                        </span>
                      )}
                    </td>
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
