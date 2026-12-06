import type { HttpTypes } from "@medusajs/types"

export const ZARINPAL = "pp_zarinpal_zarinpal"
export const SNAPPPAY = "pp_snapppay_snapppay"
export const DIGIPAY = "pp_digipay_digipay"

export type PaymentOption = { id: string; name: string; description?: string }
export type InstallmentOption = {
  provider_id: string
  title?: string
  description?: string
}
export type InstallmentStatus = {
  status: "pending" | "placed" | "failed" | "review"
  confirmation?: string
}

export const placedMessage =
  "پرداخت شما ثبت شد. سفارش را از «سفارش‌های من» دنبال کنید."

const names: Record<string, string> = {
  [ZARINPAL]: "پرداخت آنلاین زرین‌پال",
  pp_system_default: "پرداخت دستی / هنگام تحویل",
  [SNAPPPAY]: "پرداخت اقساطی اسنپ‌پی",
  [DIGIPAY]: "پرداخت اقساطی دیجی‌پی",
}

export const paymentMethodName = (id: string) =>
  Object.hasOwn(names, id) ? names[id] : undefined

export const isInstallmentProvider = (id: string) =>
  id === SNAPPPAY || id === DIGIPAY

export const paymentMethods = (ids: string[]): PaymentOption[] =>
  Object.keys(names)
    .filter((id) => !isInstallmentProvider(id) && ids.includes(id))
    .map((id) => ({ id, name: names[id] }))

export function installmentPaymentOptions(options: InstallmentOption[]) {
  return [SNAPPPAY, DIGIPAY].flatMap<PaymentOption>((id) => {
    const option = options.find((entry) => entry?.provider_id === id)
    if (!option) return []
    return [
      {
        id,
        name:
          typeof option.title === "string" && option.title
            ? option.title
            : names[id],
        description:
          typeof option.description === "string" ? option.description : undefined,
      },
    ]
  })
}

// The backend checks the configured gateway origin; the browser refuses unsafe URLs.
export function installmentGatewayUrl(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^https:\/\/[^/]/i.test(value) ||
    /[\s\\]/.test(value)
  ) return
  try {
    const url = new URL(value)
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href
  } catch {
    return undefined
  }
}

export const installmentReceiptKey = (id: string) => `ainura-installment:${id}`

export function readInstallmentReceipt(
  id: string,
  storage?: Pick<Storage, "getItem">
): { cartId: string; token: string } | undefined {
  if (!id) return
  try {
    const receipt = JSON.parse(
      (storage ?? sessionStorage).getItem(installmentReceiptKey(id)) ?? "null"
    )
    if (
      typeof receipt?.cartId === "string" &&
      receipt.cartId &&
      typeof receipt.token === "string" &&
      receipt.token
    ) return receipt
  } catch {
    return undefined
  }
}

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
