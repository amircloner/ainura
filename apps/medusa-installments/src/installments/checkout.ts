import { timingSafeEqual } from "node:crypto"
import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { completeCartWorkflow, createPaymentCollectionForCartWorkflow, createPaymentSessionsWorkflow } from "@medusajs/medusa/core-flows"
import { INSTALLMENTS_MODULE } from "../modules/installments"
import type InstallmentsService from "../modules/installments/service"
import type { Attempt } from "../modules/installments/service"
import { loadCart, prepareCart, toRials, type Cart } from "./basket"
import { getGateway, httpsUrl, INSTALLMENT_PROVIDERS, installmentConfig } from "./config"
import type { Gateway } from "./gateways"
import { attemptLock, expireAttempt, paymentConflict, receiptHash, receiptToken } from "./provider"

type StoreAccess = { customerId?: string; salesChannels: string[] }
type StoreOption = { provider_id: string; title?: string; description?: string }
const gateways = Object.keys(INSTALLMENT_PROVIDERS) as Gateway[]
export const CLOSED_START_REQUEST = "The installment request has already ended"
const notFound = () => new MedusaError(MedusaError.Types.NOT_FOUND, "Installment payment not found")
const invalidPayment = () => new MedusaError(MedusaError.Types.INVALID_DATA, "Installment payment is not available for this cart")
const db = (scope: MedusaContainer) => scope.resolve<InstallmentsService>(INSTALLMENTS_MODULE)
const query = (scope: MedusaContainer) => scope.resolve(ContainerRegistrationKeys.QUERY)
const locking = (scope: MedusaContainer) => scope.resolve(Modules.LOCKING)

async function loadStoreCart(scope: MedusaContainer, id: string, access: StoreAccess) {
  const cart = await loadCart(scope, id)
  if (!cart?.sales_channel_id || !access.salesChannels.includes(cart.sales_channel_id) ||
    (cart.customer_id && cart.customer?.has_account !== false && cart.customer_id !== access.customerId)) throw notFound()
  return cart
}

async function eligible(scope: MedusaContainer, cart: Cart, gateway: Gateway, amount: number): Promise<StoreOption | undefined> {
  if (!installmentConfig(gateway)?.enabled) return
  if (cart.payment_collection?.payment_sessions?.some((session) => session.provider_id === "pp_zarinpal_zarinpal" && session.status === "pending")) return
  const providerId = INSTALLMENT_PROVIDERS[gateway]
  const { data: [link] } = await query(scope).graph({
    entity: "region_payment_provider",
    fields: ["payment_provider.is_enabled"],
    filters: { region_id: cart.region_id, payment_provider_id: providerId },
  })
  if (!link?.payment_provider?.is_enabled) return
  const result = await getGateway(gateway)?.eligible(amount)
  if (result?.eligible) return { provider_id: providerId, title: result.title, description: result.description }
}

export async function installmentOptions(scope: MedusaContainer, id: string, access: StoreAccess) {
  const cart = await loadStoreCart(scope, id, access)
  const options = await Promise.all(gateways.map(async (gateway) => {
    try { return await eligible(scope, cart, gateway, prepareCart(cart, gateway).basket.amount) }
    catch { return undefined }
  }))
  return options.filter((option): option is StoreOption => !!option)
}

function startResponse(attempt: Attempt) {
  if (!attempt.payment_url || attempt.state !== "pending" || Date.now() >= new Date(attempt.expires_at).getTime()) throw paymentConflict()
  const url = httpsUrl(attempt.payment_url)
  if (!installmentConfig(attempt.gateway)?.options.redirectOrigins.includes(url.origin)) throw paymentConflict()
  return { payment_url: url.href, receipt_id: attempt.receipt_id, receipt_token: receiptToken(attempt.receipt_id) }
}

export async function startInstallment(scope: MedusaContainer, id: string, access: StoreAccess, providerId: string, requestKey: string) {
  const gateway = gateways.find((name) => INSTALLMENT_PROVIDERS[name] === providerId)
  if (!gateway) throw invalidPayment()
  const store = db(scope)
  return locking(scope).execute(`installment-start:${id}`, async () => {
    let cart = await loadStoreCart(scope, id, access)
    const prepared = prepareCart(cart, gateway)
    if (!installmentConfig(gateway)?.enabled) throw invalidPayment()

    const existing = await locking(scope).execute(attemptLock(id), async () => {
      const [active] = await store.listInstallmentAttempts({ active_cart_id: id }, { take: 1 })
      if (!active || await expireAttempt(store, active)) return undefined
      if (active.gateway !== gateway || active.fingerprint !== prepared.fingerprint ||
        !cart.payment_collection?.payment_sessions?.some((session) => session.id === active.payment_session_id)) throw paymentConflict()
      return active
    }, { timeout: 2 })
    if (existing) return startResponse(existing)
    const [replay] = await store.listInstallmentAttempts({ cart_id: id, request_key: requestKey }, { take: 1 })
    if (replay) throw new MedusaError(MedusaError.Types.CONFLICT, CLOSED_START_REQUEST)
    if (!await eligible(scope, cart, gateway, prepared.basket.amount)) throw invalidPayment()

    if (!cart.payment_collection) await createPaymentCollectionForCartWorkflow(scope).run({ input: { cart_id: id } })
    cart = await loadStoreCart(scope, id, access)
    const collection = cart.payment_collection
    if (!collection || collection.currency_code !== cart.currency_code ||
      toRials(collection.raw_amount, collection.currency_code) !== prepared.basket.amount ||
      prepareCart(cart, gateway).fingerprint !== prepared.fingerprint) throw paymentConflict()

    const { result } = await createPaymentSessionsWorkflow(scope).run({ input: {
      payment_collection_id: collection.id,
      provider_id: providerId,
      customer_id: access.customerId,
      context: { installment_start: { fingerprint: prepared.fingerprint, cartId: id, collectionId: collection.id, requestKey } },
    } })
    const [attempt] = await store.listInstallmentAttempts({ payment_session_id: result.id, gateway }, { take: 1 })
    const fresh = await loadStoreCart(scope, id, access)
    if (!attempt || fresh.payment_collection?.id !== collection.id || !fresh.payment_collection.payment_sessions?.some((session) => session.id === result.id) ||
      prepareCart(fresh, gateway).fingerprint !== attempt.fingerprint) throw paymentConflict()
    return startResponse(attempt)
  }, { timeout: 3 })
}

export async function validateInstallmentCart(scope: MedusaContainer, cartId: string, sessions: { id: string; provider_id: string }[], workflowRequestId?: string) {
  const expected = workflowRequestId?.startsWith("installment:") ? workflowRequestId.slice("installment:".length) : undefined
  const [session] = sessions.filter(({ provider_id }) => gateways.some((gateway) => INSTALLMENT_PROVIDERS[gateway] === provider_id))
  if (!session) {
    if (expected) throw paymentConflict()
    if (!gateways.some((gateway) => installmentConfig(gateway))) return
    await locking(scope).execute(attemptLock(cartId), async () => {
      const store = db(scope)
      const [active] = await store.listInstallmentAttempts({ active_cart_id: cartId }, { take: 1 })
      if (active && !await expireAttempt(store, active)) throw paymentConflict()
    }, { timeout: 2 })
    return
  }
  const [attempt] = await db(scope).listInstallmentAttempts({ payment_session_id: session.id }, { take: 1 })
  if (attempt?.state === "placed" && attempt.cart_id === cartId && (!expected || expected === attempt.id)) return
  const cart = await loadCart(scope, cartId)
  const current = cart?.payment_collection?.payment_sessions
  if (!attempt || attempt.id !== expected || !cart || attempt.cart_id !== cart.id || session.provider_id !== INSTALLMENT_PROVIDERS[attempt.gateway] ||
    !["ready", "verifying", "verified"].includes(attempt.state) || !attempt.callback_at ||
    current?.length !== 1 || current[0].id !== session.id || current[0].currency_code !== attempt.currency_code ||
    cart.currency_code !== attempt.currency_code || cart.payment_collection?.id !== attempt.payment_collection_id ||
    cart.payment_collection.currency_code !== attempt.currency_code ||
    toRials(cart.payment_collection.raw_amount, attempt.currency_code) !== toRials(attempt.amount, "irr") ||
    toRials(current[0].raw_amount, attempt.currency_code) !== toRials(attempt.amount, "irr") ||
    prepareCart(cart, attempt.gateway).fingerprint !== attempt.fingerprint) throw paymentConflict()
}

export type PaymentCallback = { reference: string; amount: number; trackingCode?: string; accepted: boolean }

export function parseCallback(gateway: Gateway, body: unknown): PaymentCallback | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return
  const { transactionId, providerId, state, result, amount, trackingCode, type } = body as Record<string, unknown>
  const reference = gateway === "snapppay" ? transactionId : providerId
  const value = typeof amount === "string" && /^\d{1,16}$/.test(amount) ? Number(amount) : amount
  if (typeof reference !== "string" || !/^A[a-f0-9]{32}$/.test(reference) || typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) return
  if (gateway === "snapppay" && (state === "OK" || state === "FAILED")) return { reference, amount: value, accepted: state === "OK" }
  if (gateway === "digipay" && (type === 13 || type === "13") && (result === "SUCCESS" || result === "FAILURE") &&
    typeof trackingCode === "string" && /^\d{1,64}$/.test(trackingCode)) {
    return { reference, amount: value, trackingCode, accepted: result === "SUCCESS" }
  }
}

export async function handleCallback(scope: MedusaContainer, gateway: Gateway, callback: PaymentCallback) {
  const store = db(scope)
  const [attempt] = await store.listInstallmentAttempts({ gateway, merchant_reference: callback.reference }, { take: 1 })
  if (!attempt || callback.amount !== toRials(attempt.amount, "irr")) return

  const run = await locking(scope).execute(attemptLock(attempt.cart_id), async () => {
    const current = await store.retrieveInstallmentAttempt(attempt.id)
    if (!callback.accepted || (current.tracking_code && current.tracking_code !== callback.trackingCode)) return false
    if (current.state !== "pending") return false
    await store.updateInstallmentAttempts({ id: current.id, state: "ready", callback_at: new Date(), tracking_code: callback.trackingCode ?? null })
    return true
  }, { timeout: 2 })
  if (run) {
    await completeInstallment(scope, attempt.id).catch(() => {
      scope.resolve(ContainerRegistrationKeys.LOGGER).warn(`Installment completion interrupted: ${attempt.receipt_id}`)
    })
  }
  return attempt.receipt_id
}

async function placedOrder(scope: MedusaContainer, attempt: Attempt) {
  const { data: [link] } = await query(scope).graph({ entity: "order_cart", fields: ["order_id"], filters: { cart_id: attempt.cart_id } })
  if (!link?.order_id) return
  const { data: [payment] } = await query(scope).graph({
    entity: "payment", fields: ["id", "captured_at", "canceled_at", "provider_id", "raw_amount", "currency_code", "data"],
    filters: { payment_session_id: attempt.payment_session_id, payment_collection_id: attempt.payment_collection_id },
  })
  if (!payment?.captured_at || payment.canceled_at || payment.provider_id !== INSTALLMENT_PROVIDERS[attempt.gateway] || payment.currency_code !== attempt.currency_code ||
    payment.data?.attempt_id !== attempt.id || toRials(payment.raw_amount, payment.currency_code) !== toRials(attempt.amount, "irr")) return
  const { data: [order] } = await query(scope).graph({ entity: "order", fields: ["id", "display_id"], filters: { id: link.order_id } })
  return order
}

export async function completeInstallment(scope: MedusaContainer, attemptId: string) {
  const store = db(scope)
  const attempt = await store.retrieveInstallmentAttempt(attemptId)
  return locking(scope).execute(`installment-complete:${attempt.id}`, async () => {
    const current = await store.retrieveInstallmentAttempt(attempt.id)
    if (!["ready", "verifying", "verified"].includes(current.state)) return
    let order = await placedOrder(scope, current)
    if (!order && current.recovery_count < 3 && current.callback_at && Date.now() - new Date(current.callback_at).getTime() < 170_000) {
      await store.updateInstallmentAttempts({ id: current.id, recovery_count: current.recovery_count + 1 })
      await completeCartWorkflow(scope).run({ input: { id: current.cart_id }, context: { requestId: `installment:${current.id}` }, logOnError: false }).catch(() => undefined)
      order = await placedOrder(scope, current)
    }
    if (order) {
      await store.updateInstallmentAttempts({ id: current.id, state: "placed", order_id: order.id, confirmation: String(order.display_id ?? order.id), active_cart_id: null })
      return
    }
    const latest = await store.retrieveInstallmentAttempt(current.id)
    if (["ready", "verifying", "verified"].includes(latest.state) && (latest.recovery_count >= 3 || !latest.callback_at || Date.now() - new Date(latest.callback_at).getTime() >= 170_000)) {
      await store.updateInstallmentAttempts({ id: latest.id, state: "review" })
      scope.resolve(ContainerRegistrationKeys.LOGGER).warn(`Installment payment requires reconciliation: ${latest.receipt_id}`)
    }
  }, { timeout: 2 })
}

export async function installmentStatus(scope: MedusaContainer, receiptId: string, token: string) {
  const [attempt] = await db(scope).listInstallmentAttempts({ receipt_id: receiptId }, { take: 1 })
  const expected = Buffer.from(attempt?.receipt_hash ?? "", "hex")
  const actual = Buffer.from(receiptHash(token), "hex")
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw notFound()
  if (attempt.state === "placed" && attempt.confirmation) return { status: "placed", confirmation: attempt.confirmation }
  if (attempt.state === "failed" || attempt.state === "review") return { status: attempt.state }
  return { status: "pending" }
}
