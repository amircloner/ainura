import { Heading, Text } from "@medusajs/ui"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { MarketingReportsResponse } from "../../../hooks/api/marketing-reports"
import { formatReportCount, formatReportMoney } from "../utils"

type CatalogTabProps = {
  report: MarketingReportsResponse
}

export const CatalogTab = ({ report }: CatalogTabProps) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || "fa"
  const currency = report.range.currency_code

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <section className="wc-metabox overflow-hidden xl:col-span-7">
        <div className="wc-metabox-header">
          <Heading level="h2" className="text-[14px] font-semibold">
            {t("marketingReports.catalog.topProducts")}
          </Heading>
        </div>

        {report.products.length === 0 ? (
          <div role="status" className="p-8 text-center">
            <Text size="small" className="text-ui-fg-subtle">
              {t("marketingReports.catalog.emptyProducts")}
            </Text>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-[13px]">
              <thead>
                <tr className="border-b border-ui-border-base bg-[var(--wc-surface-subtle)] text-[12px] text-ui-fg-subtle">
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("fields.product")}
                  </th>
                  <th className="px-4 py-2.5 text-start font-semibold">
                    SKU
                  </th>
                  <th className="px-4 py-2.5 text-end font-semibold">
                    {t("marketingReports.catalog.itemsSold")}
                  </th>
                  <th className="px-4 py-2.5 text-end font-semibold">
                    {t("marketingReports.common.orders")}
                  </th>
                  <th className="px-4 py-2.5 text-end font-semibold">
                    {t("marketingReports.kpis.netRevenue")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ui-border-base">
                {report.products.map((product) => (
                  <tr
                    key={product.product_id}
                    className="transition-colors hover:bg-[var(--wc-surface-subtle)]"
                  >
                    <td className="max-w-[220px] truncate px-4 py-3 font-medium">
                      {product.product_id.startsWith("item:") ? (
                        product.title
                      ) : (
                        <Link
                          to={`/products/${product.product_id}`}
                          className="text-ui-fg-interactive hover:underline"
                        >
                          {product.title}
                        </Link>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[12px] text-ui-fg-muted" dir="ltr">
                      {product.sku || "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end tabular-nums">
                      {formatReportCount(product.items_sold, lang)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end tabular-nums">
                      {formatReportCount(product.orders_count, lang)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end font-semibold text-ui-fg-base tabular-nums">
                      {formatReportMoney(product.net_revenue, currency, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="wc-metabox overflow-hidden xl:col-span-5">
        <div className="wc-metabox-header">
          <Heading level="h2" className="text-[14px] font-semibold">
            {t("marketingReports.catalog.topCategories")}
          </Heading>
        </div>

        {report.categories.length === 0 ? (
          <div role="status" className="p-8 text-center">
            <Text size="small" className="text-ui-fg-subtle">
              {t("marketingReports.catalog.emptyCategories")}
            </Text>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-[13px]">
              <thead>
                <tr className="border-b border-ui-border-base bg-[var(--wc-surface-subtle)] text-[12px] text-ui-fg-subtle">
                  <th className="px-4 py-2.5 text-start font-semibold">
                    {t("fields.category")}
                  </th>
                  <th className="px-4 py-2.5 text-end font-semibold">
                    {t("marketingReports.catalog.itemsSold")}
                  </th>
                  <th className="px-4 py-2.5 text-end font-semibold">
                    {t("marketingReports.kpis.netRevenue")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ui-border-base">
                {report.categories.map((cat) => (
                  <tr
                    key={cat.category_id}
                    className="transition-colors hover:bg-[var(--wc-surface-subtle)]"
                  >
                    <td className="max-w-[180px] truncate px-4 py-3 font-medium">
                      <Link
                        to={`/categories/${cat.category_id}`}
                        className="text-ui-fg-interactive hover:underline"
                      >
                        {cat.name}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end tabular-nums">
                      {formatReportCount(cat.items_sold, lang)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end font-semibold text-ui-fg-base tabular-nums">
                      {formatReportMoney(cat.net_revenue, currency, lang)}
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
