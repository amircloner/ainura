import { GatewayClient, type Gateway, type GatewayOptions } from "./gateways"

export const INSTALLMENT_PROVIDERS = {
  snapppay: "pp_snapppay_snapppay",
  digipay: "pp_digipay_digipay",
} as const

export function httpsUrl(value: string) {
  const url = new URL(value)
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new Error("Installment URLs must be HTTPS without credentials or fragments")
  }
  return url
}

function origin(value: string) {
  const url = httpsUrl(value)
  if (url.pathname !== "/" || url.search) throw new Error("Expected an HTTPS origin")
  return url.origin
}

export function installmentConfig(gateway: Gateway) {
  const prefix = gateway.toUpperCase()
  const get = (key: string) => process.env[`${prefix}_${key}`]?.trim()
  const required = (key: string) => {
    const value = get(key)
    if (!value) throw new Error(`Set ${prefix}_${key}`)
    return value
  }
  const enabled = get("ENABLED") === "true"
  if (!enabled && !get("CLIENT_ID")) return

  const callbackUrl = httpsUrl(required("CALLBACK_URL"))
  if (callbackUrl.pathname !== `/payments/installments/${gateway}/callback` || callbackUrl.search) {
    throw new Error(`Invalid ${prefix}_CALLBACK_URL path`)
  }
  const apiUrl = httpsUrl(get("API_URL") ?? (gateway === "digipay"
    ? "https://api.mydigipay.com/digipay/api"
    : required("API_URL")))
  if (apiUrl.search) throw new Error(`Invalid ${prefix}_API_URL`)
  const maxPayableSeconds = Number(get("MAX_PAYABLE_SECONDS"))
  if (enabled && (!Number.isSafeInteger(maxPayableSeconds) || maxPayableSeconds < 60 || maxPayableSeconds > 86400)) {
    throw new Error(`Set ${prefix}_MAX_PAYABLE_SECONDS to the merchant-confirmed maximum time to pay`)
  }
  const options: GatewayOptions = {
    clientId: required("CLIENT_ID"),
    clientSecret: required("CLIENT_SECRET"),
    username: required("USERNAME"),
    password: required("PASSWORD"),
    apiUrl: apiUrl.href.replace(/\/$/, ""),
    callbackUrl: callbackUrl.href,
    redirectOrigins: required("REDIRECT_ORIGINS").split(",").map((value) => origin(value.trim())),
    ...(gateway === "digipay" ? { version: required("VERSION") } : { forceInstallment: get("FORCE_INSTALLMENT") === "true" }),
  }
  if (enabled) {
    if (get("MERCHANT_READY") !== "true" || (gateway === "digipay" && get("PANEL_REFUNDS_APPROVED") !== "true")) {
      throw new Error(`Confirm ${prefix} merchant testing and refund operations before enabling checkout`)
    }
    receiptSecret()
    storefrontOrigin()
  }
  return { enabled, options, maxPayableSeconds }
}

export function getGateway(gateway: Gateway) {
  const config = installmentConfig(gateway)
  return config && new GatewayClient(gateway, config.options)
}

export function receiptSecret() {
  const secret = process.env.INSTALLMENTS_RECEIPT_SECRET
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) throw new Error("Set INSTALLMENTS_RECEIPT_SECRET to 32 random bytes in hex")
  return Buffer.from(secret, "hex")
}

export function storefrontOrigin() {
  return origin(process.env.INSTALLMENTS_STOREFRONT_ORIGIN ?? "")
}
