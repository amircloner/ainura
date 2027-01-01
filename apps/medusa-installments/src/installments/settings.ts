import type { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import { INSTALLMENTS_MODULE } from "../modules/installments"
import type InstallmentsService from "../modules/installments/service"
import type { DigipaySettingRecord } from "../modules/installments/service"
import {
  DIGIPAY_DEFAULT_API_URL,
  DIGIPAY_DEFAULT_REDIRECT_ORIGINS,
  DIGIPAY_DEFAULT_VERSION,
  DIGIPAY_PURCHASE_TYPES,
  isDigipayPurchaseType,
  type DigipayProductType,
  type DigipayPurchaseType,
} from "./digipay-upg"
import { GatewayClient, type GatewayOptions } from "./gateways"
import { decryptSecret, encryptSecret, maskIdentifier } from "./secrets"
import { getGateway, httpsUrl, receiptSecret } from "./config"

const SINGLETON_KEY = "default"
const VERSION_RE = /^\d{4}-\d{2}-\d{2}$/
const CALLBACK_PATH = "/payments/installments/digipay/callback"
const DEFAULT_ALLOWED_TYPES: DigipayPurchaseType[] = [
  DIGIPAY_PURCHASE_TYPES.BNPL,
  DIGIPAY_PURCHASE_TYPES.CREDIT,
  DIGIPAY_PURCHASE_TYPES.WALLET,
]

type Resolver = Pick<MedusaContainer, "resolve">

export type DigipayRuntimeConfig = {
  enabled: boolean
  options: GatewayOptions
  maxPayableSeconds: number
  allowedPurchaseTypes: DigipayPurchaseType[]
  defaultProductType: DigipayProductType
  autoDeliveryOnFulfillment: boolean
  refundEnabled: boolean
  storefrontOrigin: string | null
  source: "database" | "env"
}

export type AdminDigipaySettingsDTO = {
  enabled: boolean
  api_url: string
  callback_url: string | null
  redirect_origins: string[]
  digipay_version: string
  max_payable_seconds: number
  allowed_purchase_types: DigipayPurchaseType[]
  default_product_type: DigipayProductType
  auto_delivery_on_fulfillment: boolean
  refund_enabled: boolean
  merchant_ready: boolean
  panel_refunds_approved: boolean
  storefront_origin: string | null
  client_id: string | null
  client_id_masked: string | null
  username: string | null
  username_masked: string | null
  has_client_secret: boolean
  has_password: boolean
  credential_source: "database" | "env" | "none"
  receipt_secret_configured: boolean
  last_tested_at: string | null
  last_test_status: string | null
  last_test_message: string | null
}

export type UpdateDigipaySettingsInput = {
  enabled?: boolean
  api_url?: string
  callback_url?: string | null
  redirect_origins?: string[]
  digipay_version?: string
  max_payable_seconds?: number
  allowed_purchase_types?: number[]
  default_product_type?: number
  auto_delivery_on_fulfillment?: boolean
  refund_enabled?: boolean
  merchant_ready?: boolean
  panel_refunds_approved?: boolean
  storefront_origin?: string | null
  client_id?: string | null
  client_secret?: string | null
  clear_client_secret?: boolean
  username?: string | null
  password?: string | null
  clear_password?: boolean
}

function normalizeOrigin(value: string): string {
  const url = httpsUrl(value.trim())
  if (url.pathname !== "/" || url.search) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Invalid HTTPS origin: ${value}`
    )
  }
  return url.origin
}

function normalizeCallbackUrl(value: string): string {
  const url = httpsUrl(value.trim())
  if (url.pathname !== CALLBACK_PATH || url.search) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Callback URL must be HTTPS with path ${CALLBACK_PATH}`
    )
  }
  return url.href
}

function normalizeApiUrl(value: string): string {
  const url = httpsUrl(value.trim())
  if (url.search) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "API URL must not contain query parameters"
    )
  }
  return url.href.replace(/\/+$/, "")
}

function normalizeAllowedTypes(raw: unknown): DigipayPurchaseType[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_ALLOWED_TYPES]
  }
  const unique = Array.from(new Set(raw)).filter(isDigipayPurchaseType)
  return unique.length ? unique : [...DEFAULT_ALLOWED_TYPES]
}

function normalizeProductType(raw: unknown): DigipayProductType {
  if (raw === 1 || raw === 2 || raw === 3 || raw === 4) {
    return raw
  }
  return 1
}

function readEnvFallback() {
  const get = (key: string) => process.env[`DIGIPAY_${key}`]?.trim() || ""
  const redirectRaw = get("REDIRECT_ORIGINS")
  const redirectOrigins = redirectRaw
    ? redirectRaw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : [...DIGIPAY_DEFAULT_REDIRECT_ORIGINS]
  const maxPayableRaw = Number(get("MAX_PAYABLE_SECONDS"))
  const allowedRaw = get("ALLOWED_PURCHASE_TYPES")
  const allowedPurchaseTypes = allowedRaw
    ? normalizeAllowedTypes(allowedRaw.split(",").map((v) => Number(v.trim())))
    : [...DEFAULT_ALLOWED_TYPES]
  return {
    enabled: get("ENABLED") === "true",
    api_url: get("API_URL") || DIGIPAY_DEFAULT_API_URL,
    callback_url: get("CALLBACK_URL") || null,
    redirect_origins: redirectOrigins,
    digipay_version: get("VERSION") || DIGIPAY_DEFAULT_VERSION,
    max_payable_seconds:
      Number.isSafeInteger(maxPayableRaw) &&
      maxPayableRaw >= 60 &&
      maxPayableRaw <= 86400
        ? maxPayableRaw
        : 1800,
    allowed_purchase_types: allowedPurchaseTypes,
    default_product_type: normalizeProductType(
      Number(get("DEFAULT_PRODUCT_TYPE"))
    ),
    auto_delivery_on_fulfillment: get("AUTO_DELIVERY") !== "false",
    refund_enabled: get("REFUND_ENABLED") !== "false",
    merchant_ready: get("MERCHANT_READY") === "true",
    panel_refunds_approved: get("PANEL_REFUNDS_APPROVED") === "true",
    storefront_origin:
      process.env.INSTALLMENTS_STOREFRONT_ORIGIN?.trim() || null,
    client_id: get("CLIENT_ID") || null,
    client_secret: get("CLIENT_SECRET") || null,
    username: get("USERNAME") || null,
    password: get("PASSWORD") || null,
  }
}

function hasReceiptSecret(): boolean {
  try {
    receiptSecret()
    return true
  } catch {
    return false
  }
}

async function loadRecord(
  container: Resolver
): Promise<DigipaySettingRecord | undefined> {
  const service = container.resolve<InstallmentsService>(INSTALLMENTS_MODULE)
  if (!service || typeof service.listDigipaySettings !== "function") {
    return undefined
  }
  const [record] = await service.listDigipaySettings(
    { singleton_key: SINGLETON_KEY },
    { take: 1 }
  )
  return record
}

export async function getAdminDigipaySettings(
  container: Resolver
): Promise<AdminDigipaySettingsDTO> {
  const record = await loadRecord(container)
  const env = readEnvFallback()

  const hasDbSecret = Boolean(record?.client_secret_enc)
  const hasDbPassword = Boolean(record?.password_enc)
  const hasDbCreds = Boolean(
    record?.client_id && hasDbSecret && record?.username && hasDbPassword
  )
  const hasEnvCreds = Boolean(
    env.client_id && env.client_secret && env.username && env.password
  )

  const clientId = record?.client_id ?? env.client_id
  const username = record?.username ?? env.username
  const redirectOrigins = Array.isArray(record?.redirect_origins)
    ? (record.redirect_origins as unknown[]).filter(
        (item): item is string => typeof item === "string" && item.length > 0
      )
    : env.redirect_origins

  return {
    enabled: record ? record.enabled : env.enabled,
    api_url: record?.api_url ?? env.api_url,
    callback_url: record?.callback_url ?? env.callback_url,
    redirect_origins: redirectOrigins.length
      ? redirectOrigins
      : [...DIGIPAY_DEFAULT_REDIRECT_ORIGINS],
    digipay_version: record?.digipay_version ?? env.digipay_version,
    max_payable_seconds:
      record?.max_payable_seconds ?? env.max_payable_seconds,
    allowed_purchase_types: record
      ? normalizeAllowedTypes(record.allowed_purchase_types)
      : env.allowed_purchase_types,
    default_product_type: record
      ? normalizeProductType(record.default_product_type)
      : env.default_product_type,
    auto_delivery_on_fulfillment: record
      ? record.auto_delivery_on_fulfillment
      : env.auto_delivery_on_fulfillment,
    refund_enabled: record ? record.refund_enabled : env.refund_enabled,
    merchant_ready: record ? record.merchant_ready : env.merchant_ready,
    panel_refunds_approved: record
      ? record.panel_refunds_approved
      : env.panel_refunds_approved,
    storefront_origin: record?.storefront_origin ?? env.storefront_origin,
    client_id: clientId,
    client_id_masked: maskIdentifier(clientId),
    username,
    username_masked: maskIdentifier(username),
    has_client_secret: hasDbSecret || Boolean(env.client_secret),
    has_password: hasDbPassword || Boolean(env.password),
    credential_source: hasDbCreds
      ? "database"
      : hasEnvCreds
        ? "env"
        : "none",
    receipt_secret_configured: hasReceiptSecret(),
    last_tested_at: record?.last_tested_at
      ? new Date(record.last_tested_at).toISOString()
      : null,
    last_test_status: record?.last_test_status ?? null,
    last_test_message: record?.last_test_message ?? null,
  }
}

export async function resolveDigipayRuntimeConfig(
  container: Resolver
): Promise<DigipayRuntimeConfig | undefined> {
  const record = await loadRecord(container)
  const env = readEnvFallback()

  const clientId = record?.client_id?.trim() || env.client_id
  const clientSecret =
    (record?.client_secret_enc
      ? decryptSecret(record.client_secret_enc)
      : null) || env.client_secret
  const username = record?.username?.trim() || env.username
  const password =
    (record?.password_enc ? decryptSecret(record.password_enc) : null) ||
    env.password

  const callbackRaw = record?.callback_url?.trim() || env.callback_url
  if (!clientId || !clientSecret || !username || !password || !callbackRaw) {
    return undefined
  }

  const apiUrl = normalizeApiUrl(record?.api_url?.trim() || env.api_url)
  const callbackUrl = normalizeCallbackUrl(callbackRaw)
  const version = record?.digipay_version?.trim() || env.digipay_version
  if (!VERSION_RE.test(version)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid Digipay-Version format (expected yyyy-MM-dd)"
    )
  }

  const rawOrigins = Array.isArray(record?.redirect_origins)
    ? (record.redirect_origins as unknown[]).filter(
        (item): item is string => typeof item === "string" && item.trim().length > 0
      )
    : env.redirect_origins
  const redirectOrigins = (
    rawOrigins.length ? rawOrigins : [...DIGIPAY_DEFAULT_REDIRECT_ORIGINS]
  ).map(normalizeOrigin)

  const maxPayableSeconds =
    record?.max_payable_seconds ?? env.max_payable_seconds
  const allowedPurchaseTypes = record
    ? normalizeAllowedTypes(record.allowed_purchase_types)
    : env.allowed_purchase_types
  const defaultProductType = record
    ? normalizeProductType(record.default_product_type)
    : env.default_product_type
  const storefrontRaw =
    record?.storefront_origin?.trim() || env.storefront_origin
  const storefrontOrigin = storefrontRaw ? normalizeOrigin(storefrontRaw) : null

  const merchantReady = record ? record.merchant_ready : env.merchant_ready
  const panelRefundsApproved = record
    ? record.panel_refunds_approved
    : env.panel_refunds_approved
  const refundEnabled = record ? record.refund_enabled : env.refund_enabled
  const requestedEnabled = record ? record.enabled : env.enabled

  const enabled = Boolean(
    requestedEnabled &&
      merchantReady &&
      (refundEnabled || panelRefundsApproved) &&
      hasReceiptSecret() &&
      storefrontOrigin &&
      Number.isSafeInteger(maxPayableSeconds) &&
      maxPayableSeconds >= 60 &&
      maxPayableSeconds <= 86400
  )

  return {
    enabled,
    options: {
      clientId,
      clientSecret,
      username,
      password,
      apiUrl,
      callbackUrl,
      redirectOrigins,
      version,
      cacheTokens: true,
    },
    maxPayableSeconds,
    allowedPurchaseTypes,
    defaultProductType,
    autoDeliveryOnFulfillment: record
      ? record.auto_delivery_on_fulfillment
      : env.auto_delivery_on_fulfillment,
    refundEnabled,
    storefrontOrigin,
    source: record ? "database" : "env",
  }
}

export async function resolveDigipayGateway(
  container: Resolver
): Promise<{ client: GatewayClient; config?: DigipayRuntimeConfig } | undefined> {
  const record = await loadRecord(container)
  if (!record) {
    const envClient = getGateway("digipay")
    if (!envClient) {
      return undefined
    }
    const config = await resolveDigipayRuntimeConfig(container).catch(
      () => undefined
    )
    return { client: envClient, config }
  }
  const config = await resolveDigipayRuntimeConfig(container)
  if (!config) {
    return undefined
  }
  return { client: new GatewayClient("digipay", config.options), config }
}

export async function saveAdminDigipaySettings(
  container: Resolver,
  input: UpdateDigipaySettingsInput
): Promise<AdminDigipaySettingsDTO> {
  const service = container.resolve<InstallmentsService>(INSTALLMENTS_MODULE)
  const existing = await loadRecord(container)
  const env = readEnvFallback()

  const apiUrl = normalizeApiUrl(
    input.api_url ?? existing?.api_url ?? env.api_url
  )
  const callbackRaw =
    input.callback_url !== undefined
      ? input.callback_url
      : (existing?.callback_url ?? env.callback_url)
  const callbackUrl =
    callbackRaw && callbackRaw.trim()
      ? normalizeCallbackUrl(callbackRaw)
      : null

  const storefrontRaw =
    input.storefront_origin !== undefined
      ? input.storefront_origin
      : (existing?.storefront_origin ?? env.storefront_origin)
  const storefrontOrigin =
    storefrontRaw && storefrontRaw.trim()
      ? normalizeOrigin(storefrontRaw)
      : null

  const version = (
    input.digipay_version ??
    existing?.digipay_version ??
    env.digipay_version
  ).trim()
  if (!VERSION_RE.test(version)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Digipay-Version must match yyyy-MM-dd (e.g. 2022-02-02)"
    )
  }

  const maxPayableSeconds =
    input.max_payable_seconds ??
    existing?.max_payable_seconds ??
    env.max_payable_seconds
  if (
    !Number.isSafeInteger(maxPayableSeconds) ||
    maxPayableSeconds < 60 ||
    maxPayableSeconds > 86400
  ) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "max_payable_seconds must be an integer between 60 and 86400"
    )
  }

  const rawOrigins =
    input.redirect_origins !== undefined
      ? input.redirect_origins
      : Array.isArray(existing?.redirect_origins)
        ? (existing.redirect_origins as string[])
        : env.redirect_origins
  const redirectOrigins = (
    rawOrigins.length ? rawOrigins : [...DIGIPAY_DEFAULT_REDIRECT_ORIGINS]
  ).map(normalizeOrigin)

  const allowedPurchaseTypes =
    input.allowed_purchase_types !== undefined
      ? input.allowed_purchase_types.filter(isDigipayPurchaseType)
      : existing
        ? normalizeAllowedTypes(existing.allowed_purchase_types)
        : env.allowed_purchase_types
  if (!allowedPurchaseTypes.length) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Select at least one UPG purchase type (5, 11, 13, or 24)"
    )
  }

  const defaultProductType =
    input.default_product_type !== undefined
      ? input.default_product_type
      : existing
        ? existing.default_product_type
        : env.default_product_type
  if (![1, 2, 3, 4].includes(defaultProductType)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "default_product_type must be 1, 2, 3, or 4"
    )
  }

  const clientIdRaw =
    input.client_id !== undefined
      ? input.client_id
      : (existing?.client_id ?? null)
  const clientId = clientIdRaw && clientIdRaw.trim() ? clientIdRaw.trim() : null
  if (clientId?.includes(":")) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "client_id must not contain ':'"
    )
  }

  const usernameRaw =
    input.username !== undefined
      ? input.username
      : (existing?.username ?? null)
  const username = usernameRaw && usernameRaw.trim() ? usernameRaw.trim() : null

  let clientSecretEnc = existing?.client_secret_enc ?? null
  if (input.clear_client_secret) {
    clientSecretEnc = null
  } else if (input.client_secret && input.client_secret.trim()) {
    clientSecretEnc = encryptSecret(input.client_secret.trim())
  }

  let passwordEnc = existing?.password_enc ?? null
  if (input.clear_password) {
    passwordEnc = null
  } else if (input.password && input.password.trim()) {
    passwordEnc = encryptSecret(input.password.trim())
  }

  const enabled = input.enabled ?? existing?.enabled ?? env.enabled
  const merchantReady =
    input.merchant_ready ?? existing?.merchant_ready ?? env.merchant_ready
  const panelRefundsApproved =
    input.panel_refunds_approved ??
    existing?.panel_refunds_approved ??
    env.panel_refunds_approved
  const refundEnabled =
    input.refund_enabled ?? existing?.refund_enabled ?? env.refund_enabled
  const autoDelivery =
    input.auto_delivery_on_fulfillment ??
    existing?.auto_delivery_on_fulfillment ??
    env.auto_delivery_on_fulfillment

  if (enabled) {
    const effectiveClientId = clientId || env.client_id
    const effectiveSecret = Boolean(clientSecretEnc || env.client_secret)
    const effectiveUsername = username || env.username
    const effectivePassword = Boolean(passwordEnc || env.password)
    if (
      !effectiveClientId ||
      !effectiveSecret ||
      !effectiveUsername ||
      !effectivePassword
    ) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Complete OAuth credentials (client_id, client_secret, username, password) before enabling DigiPay"
      )
    }
    if (!callbackUrl) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Set a valid HTTPS callback URL before enabling DigiPay"
      )
    }
    if (!storefrontOrigin) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Set a valid HTTPS storefront origin before enabling DigiPay"
      )
    }
    if (!merchantReady) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Confirm merchant testing readiness before enabling DigiPay"
      )
    }
    if (!refundEnabled && !panelRefundsApproved) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Enable Refund API or confirm panel refunds approval before enabling DigiPay"
      )
    }
    if (!hasReceiptSecret()) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Server env INSTALLMENTS_RECEIPT_SECRET (64 hex chars) must be set before enabling DigiPay"
      )
    }
  }

  const data = {
    singleton_key: SINGLETON_KEY,
    enabled,
    api_url: apiUrl,
    callback_url: callbackUrl,
    redirect_origins: redirectOrigins as unknown as Record<string, unknown>,
    digipay_version: version,
    max_payable_seconds: maxPayableSeconds,
    allowed_purchase_types: allowedPurchaseTypes as unknown as Record<
      string,
      unknown
    >,
    default_product_type: defaultProductType,
    auto_delivery_on_fulfillment: autoDelivery,
    refund_enabled: refundEnabled,
    merchant_ready: merchantReady,
    panel_refunds_approved: panelRefundsApproved,
    storefront_origin: storefrontOrigin,
    client_id: clientId,
    client_secret_enc: clientSecretEnc,
    username,
    password_enc: passwordEnc,
  }

  if (existing) {
    await service.updateDigipaySettings({ id: existing.id, ...data })
  } else {
    await service.createDigipaySettings(data)
  }

  return getAdminDigipaySettings(container)
}

export async function recordDigipayConnectionTest(
  container: Resolver,
  result: { ok: boolean; message: string }
): Promise<void> {
  const service = container.resolve<InstallmentsService>(INSTALLMENTS_MODULE)
  const existing = await loadRecord(container)
  const env = readEnvFallback()
  const patch = {
    last_tested_at: new Date(),
    last_test_status: result.ok ? "ok" : "failed",
    last_test_message: result.message.slice(0, 500),
  }
  if (existing) {
    await service.updateDigipaySettings({ id: existing.id, ...patch })
    return
  }
  await service.createDigipaySettings({
    singleton_key: SINGLETON_KEY,
    enabled: env.enabled,
    api_url: env.api_url,
    callback_url: env.callback_url,
    redirect_origins: env.redirect_origins as unknown as Record<
      string,
      unknown
    >,
    digipay_version: env.digipay_version,
    max_payable_seconds: env.max_payable_seconds,
    allowed_purchase_types: env.allowed_purchase_types as unknown as Record<
      string,
      unknown
    >,
    default_product_type: env.default_product_type,
    auto_delivery_on_fulfillment: env.auto_delivery_on_fulfillment,
    refund_enabled: env.refund_enabled,
    merchant_ready: env.merchant_ready,
    panel_refunds_approved: env.panel_refunds_approved,
    storefront_origin: env.storefront_origin,
    client_id: null,
    client_secret_enc: null,
    username: null,
    password_enc: null,
    ...patch,
  })
}
