import type { HttpTypes } from "@medusajs/types"
import { getLocaleAmount } from "../../lib/money-amount-helpers"

export const formatDashboardCount = (value: number, language: string) => {
  const locale = language.startsWith("fa") ? "fa-IR" : language

  return new Intl.NumberFormat(locale).format(value)
}

export const formatDashboardMoney = (
  amount: number,
  currencyCode: string,
  language: string
) => {
  if (language.startsWith("fa")) {
    const upper = currencyCode.toUpperCase()
    const formatted = new Intl.NumberFormat("fa-IR", {
      maximumFractionDigits: upper === "IRT" || upper === "IRR" ? 0 : 2,
    }).format(amount)

    if (upper === "IRT") {
      return `${formatted} تومان`
    }

    if (upper === "IRR") {
      return `${formatted} ریال`
    }
  }

  return getLocaleAmount(amount, currencyCode)
}

export const getOrderCustomerName = (order: HttpTypes.AdminOrder) => {
  const customer = order.customer
  const fullName = [customer?.first_name, customer?.last_name]
    .filter(Boolean)
    .join(" ")

  if (fullName) {
    return fullName
  }

  const shippingName = [
    order.shipping_address?.first_name,
    order.shipping_address?.last_name,
  ]
    .filter(Boolean)
    .join(" ")

  if (shippingName) {
    return shippingName
  }

  return order.email || "-"
}

export const getWcOrderStatusClass = (
  order: HttpTypes.AdminOrder
): string => {
  if (order.status === "canceled") {
    return "wc-status-failed"
  }

  if (order.status === "completed") {
    return "wc-status-completed"
  }

  if (
    order.payment_status === "captured" ||
    order.fulfillment_status === "shipped" ||
    order.fulfillment_status === "delivered"
  ) {
    return "wc-status-processing"
  }

  if (
    order.payment_status === "refunded" ||
    order.payment_status === "canceled"
  ) {
    return "wc-status-failed"
  }

  return "wc-status-pending"
}

export type WcOrderStatusKey =
  | "orders.status.canceled"
  | "orders.status.completed"
  | "orders.payment.status.refunded"
  | "orders.payment.status.captured"
  | "orders.payment.status.awaiting"
  | "orders.payment.status.authorized"
  | "orders.status.pending"

export const getWcOrderStatusKey = (
  order: HttpTypes.AdminOrder
): WcOrderStatusKey => {
  if (order.status === "canceled") {
    return "orders.status.canceled"
  }

  if (order.status === "completed") {
    return "orders.status.completed"
  }

  if (order.payment_status === "refunded") {
    return "orders.payment.status.refunded"
  }

  if (order.payment_status === "captured") {
    return "orders.payment.status.captured"
  }

  if (order.payment_status === "awaiting") {
    return "orders.payment.status.awaiting"
  }

  if (order.payment_status === "authorized") {
    return "orders.payment.status.authorized"
  }

  return "orders.status.pending"
}
