import type { HttpTypes } from "@medusajs/types"
import { Heading, Text, clx } from "@medusajs/ui"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { Skeleton } from "../../../components/common/skeleton"
import { useDate } from "../../../hooks/use-date"
import {
  formatDashboardMoney,
  getOrderCustomerName,
  getWcOrderStatusClass,
  getWcOrderStatusKey,
} from "../utils"

type RecentOrdersCardProps = {
  orders: HttpTypes.AdminOrder[]
  isLoading: boolean
  isError: boolean
  onRetry?: () => void
}

export const RecentOrdersCard = ({
  orders,
  isLoading,
  isError,
  onRetry,
}: RecentOrdersCardProps) => {
  const { t, i18n } = useTranslation()
  const { getFullDate } = useDate()
  const lang = i18n.language || "fa"

  const displayedOrders = orders.slice(0, 8)

  return (
    <section className="wc-metabox overflow-hidden">
      <div className="wc-metabox-header flex items-center justify-between gap-3">
        <Heading level="h2" className="text-[14px] font-semibold">
          {t("dashboardHome.recentOrders.title")}
        </Heading>
        <Link
          to="/orders"
          className="text-[12px] font-medium text-ui-fg-interactive hover:underline"
        >
          {t("dashboardHome.actions.viewAll")}
        </Link>
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-busy="true"
          className="flex flex-col gap-3 p-4"
        >
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-9 w-full" />
          ))}
        </div>
      ) : isError ? (
        <div role="alert" className="flex flex-col items-center gap-2 p-8 text-center">
          <Text size="small" className="text-ui-fg-subtle">
            {t("dashboardHome.errors.ordersLoadFailed")}
          </Text>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="text-[12px] font-medium text-ui-fg-interactive hover:underline"
            >
              {t("dashboardHome.actions.retry")}
            </button>
          )}
        </div>
      ) : displayedOrders.length === 0 ? (
        <div role="status" className="p-8 text-center">
          <Text size="small" weight="plus" className="text-ui-fg-base">
            {t("dashboardHome.recentOrders.emptyTitle")}
          </Text>
          <Text size="xsmall" className="mt-1 text-ui-fg-subtle">
            {t("dashboardHome.recentOrders.emptyDescription")}
          </Text>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-[13px]">
            <thead>
              <tr className="border-b border-ui-border-base bg-[var(--wc-surface-subtle)] text-[12px] text-ui-fg-subtle">
                <th className="px-4 py-2.5 text-start font-semibold">
                  {t("dashboardHome.recentOrders.orderNumber")}
                </th>
                <th className="px-4 py-2.5 text-start font-semibold">
                  {t("fields.customer")}
                </th>
                <th className="px-4 py-2.5 text-start font-semibold">
                  {t("fields.date")}
                </th>
                <th className="px-4 py-2.5 text-start font-semibold">
                  {t("fields.status")}
                </th>
                <th className="px-4 py-2.5 text-end font-semibold">
                  {t("fields.total")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ui-border-base">
              {displayedOrders.map((order) => {
                const orderCode = order.custom_display_id || `#${order.display_id}`

                return (
                  <tr
                    key={order.id}
                    className="transition-colors hover:bg-[var(--wc-surface-subtle)]"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums">
                      <Link
                        to={`/orders/${order.id}`}
                        className="text-ui-fg-interactive hover:underline"
                      >
                        {orderCode}
                      </Link>
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-3 text-ui-fg-base">
                      {getOrderCustomerName(order)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ui-fg-subtle">
                      {getFullDate({ date: order.created_at })}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={clx(
                          "wc-status-pill",
                          getWcOrderStatusClass(order)
                        )}
                      >
                        {t(getWcOrderStatusKey(order))}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-end font-medium text-ui-fg-base tabular-nums">
                      {formatDashboardMoney(
                        order.total ?? 0,
                        order.currency_code,
                        lang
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
