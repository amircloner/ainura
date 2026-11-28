import type { HttpTypes } from "@medusajs/types"

export const ZARINPAL = "pp_zarinpal_zarinpal"

export const placedMessage =
  "پرداخت شما ثبت شد. سفارش را از «سفارش‌های من» دنبال کنید."

const names: Record<string, string> = {
  [ZARINPAL]: "پرداخت آنلاین زرین‌پال",
  pp_system_default: "پرداخت دستی / هنگام تحویل",
}

export const paymentMethodName = (id: string) => names[id]

export const paymentMethods = (ids: string[]) =>
  Object.keys(names)
    .filter((id) => ids.includes(id))
    .map((id) => ({ id, name: names[id] }))

// An earlier gateway payment whose return page never ran: same amount, still pending.
export const unsettledZarinpalSession = (cart: HttpTypes.StoreCart) =>
  cart.payment_collection?.payment_sessions?.find(
    (session) =>
      session.provider_id === ZARINPAL &&
      String(session.status) === "pending" &&
      Number(session.amount) === Number(cart.total)
  )

export const gatewayUrl = (collection: HttpTypes.StorePaymentCollection) => {
  const url = collection.payment_sessions?.find(
    (session) => session.provider_id === ZARINPAL
  )?.data?.payment_url
  return typeof url === "string" && url.startsWith("https://")
    ? url
    : undefined
}
